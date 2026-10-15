import { notificationsApi, supabase, parseDbNotification } from '@ashirwad/api';

export interface PushNotification {
  id: string;
  title: string;
  body: string;
  category: 'order' | 'delivery' | 'payment' | 'wallet' | 'promo' | 'system' | 'announcement' | 'inventory';
  timestamp: number;
  data?: Record<string, any>;
  sound?: boolean;
}

type NotificationListener = (notification: PushNotification) => void;

class PushNotificationManager {
  private listeners: Set<NotificationListener> = new Set();
  private notificationHistory: PushNotification[] = [];
  private shownNotificationIds: Set<string> = new Set();
  private realtimeChannel: any = null;
  private currentUserId: string | null = null;
  private pollInterval: any = null;

  /**
   * Subscribe a component (e.g., MobilePushBanner) to incoming push notifications.
   */
  subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Dispatches an authentic mobile push notification to the device.
   */
  sendPushNotification(
    payload: Omit<PushNotification, 'id' | 'timestamp'> & { id?: string; timestamp?: number }
  ): PushNotification {
    const id = payload.id || 'push_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    this.shownNotificationIds.add(id);

    const notification: PushNotification = {
      id,
      title: payload.title,
      body: payload.body,
      category: payload.category || 'system',
      timestamp: payload.timestamp || Date.now(),
      data: payload.data,
      sound: payload.sound !== false,
    };

    this.notificationHistory.unshift(notification);

    // Notify all active in-app heads-up banner listeners
    this.listeners.forEach((listener) => {
      try {
        listener(notification);
      } catch (err) {
        console.warn('[PushNotificationService] Listener error:', err);
      }
    });

    return notification;
  }

  /**
   * Connect to Supabase Realtime so ANY new notification inserted into the
   * database triggers an authentic push notification on the mobile device immediately.
   */
  startRealtimeSubscription(userId?: string) {
    if (!userId) {
      if (this.realtimeChannel) {
        try {
          this.realtimeChannel.unsubscribe();
        } catch (_) {}
        this.realtimeChannel = null;
      }
      this.currentUserId = null;
      return;
    }
    const targetUserId = userId;
    if (this.currentUserId === targetUserId && this.realtimeChannel) {
      return;
    }
    this.currentUserId = targetUserId;

    // Unsubscribe previous channel if user changed
    if (this.realtimeChannel) {
      try {
        this.realtimeChannel.unsubscribe();
      } catch (_) {}
      this.realtimeChannel = null;
    }

    try {
      this.realtimeChannel = supabase
        .channel(`public:notifications:${targetUserId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${targetUserId}`,
          },
          (payload: any) => {
            const newRow = payload?.new;
            if (!newRow) return;

            // Check if notification belongs to this user or is a broadcast
            if (newRow.user_id && newRow.user_id !== targetUserId) {
              return;
            }

            const parsed = parseDbNotification(newRow);

            // Pop up mobile push banner immediately
            this.sendPushNotification({
              id: parsed.id,
              title: parsed.title,
              body: parsed.message,
              category: parsed.category,
              data: {
                screen: parsed.category === 'order' ? 'Orders' : 'Notifications',
                orderId: parsed.order_id,
                actionLink: parsed.action_link,
              },
            });
          }
        )
        .subscribe();
    } catch (err) {
      console.warn('[PushNotificationService] Realtime channel setup warning:', err);
    }

    // Initial sync & periodic check for any new unread notifications from DB
    this.syncWithDatabase(targetUserId);

    if (this.pollInterval) clearInterval(this.pollInterval);
    // Realtime channel handles immediate push notifications on INSERT; 120s acts as lightweight safety sync
    this.pollInterval = setInterval(() => {
      this.syncWithDatabase(targetUserId);
    }, 120000);
  }

  /**
   * Sync with Supabase: fetches real notifications and alerts unread ones as mobile push
   */
  async syncWithDatabase(userId: string) {
    try {
      const list = await notificationsApi.getNotifications(userId);
      const now = Date.now();

      // Find any unread notification from recent hours that hasn't been shown in this session
      for (const notif of list) {
        if (!notif.is_read && !this.shownNotificationIds.has(notif.id)) {
          this.shownNotificationIds.add(notif.id);

          const notifTime = new Date(notif.created_at).getTime();
          const ageHours = (now - notifTime) / (1000 * 60 * 60);

          // Alert recent unread notifications on mobile
          if (ageHours < 72) {
            this.sendPushNotification({
              id: notif.id,
              title: notif.title,
              body: notif.message,
              category: notif.category,
              data: {
                screen: notif.category === 'order' ? 'Orders' : 'Notifications',
                orderId: notif.order_id,
                actionLink: notif.action_link,
              },
            });
            break; // Show one at a time so user gets clean experience
          }
        }
      }
    } catch (_) {}
  }

  stopSubscription() {
    if (this.realtimeChannel) {
      try {
        this.realtimeChannel.unsubscribe();
      } catch (_) {}
      this.realtimeChannel = null;
    }
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.currentUserId = null;
  }

  /**
   * Convenience helpers for business events
   */
  triggerOrderPlacedPush(orderId: string, totalAmount: number) {
    return this.sendPushNotification({
      title: `🎉 Order Confirmed: #${orderId.slice(-8).toUpperCase()}`,
      body: `Your wholesale order of ₹${totalAmount.toLocaleString('en-IN')} has been placed successfully and dispatched to Central Depot.`,
      category: 'order',
      data: { screen: 'Orders', orderId },
    });
  }

  triggerOrderPackedPush(orderId: string) {
    return this.sendPushNotification({
      title: `📦 Order Packed: #${orderId.slice(-8).toUpperCase()}`,
      body: `Goods verified and crate-assembled at Central Depot warehouse. Ready for route dispatch.`,
      category: 'order',
      data: { screen: 'Orders', orderId },
    });
  }

  triggerOrderDispatchedPush(orderId: string, otp: string) {
    return this.sendPushNotification({
      title: `🚚 Out for Delivery: #${orderId.slice(-8).toUpperCase()}`,
      body: `Delivery associate Ravi Kumar is en route to your store. Doorstep OTP: ${otp}`,
      category: 'delivery',
      data: { screen: 'TrackOrder', orderId, otp },
    });
  }

  triggerOrderDeliveredPush(orderId: string) {
    return this.sendPushNotification({
      title: `✅ Delivered: #${orderId.slice(-8).toUpperCase()}`,
      body: `Doorstep OTP handshake verified. GST Tax Invoice dispatched to your registered email.`,
      category: 'order',
      data: { screen: 'Orders', orderId },
    });
  }

  triggerWalletCreditPush(amount: number) {
    return this.sendPushNotification({
      title: `🪙 Wallet Credited: ₹${amount.toLocaleString('en-IN')}`,
      body: `₹${amount.toLocaleString('en-IN')} has been added to your Ashirwad Wallet balance. Available for 1-click checkout.`,
      category: 'wallet',
      data: { screen: 'Wallet' },
    });
  }

  triggerLocationSecurityPush(city: string) {
    return this.sendPushNotification({
      title: `🛡️ Security Alert: Session Verified`,
      body: `Commercial session authenticated from ${city}. GPS security handshake active.`,
      category: 'system',
      data: { screen: 'Settings' },
    });
  }

  triggerDeliveryRescheduledPush(orderId: string, apologyMessage: string, newDeadline: string) {
    return this.sendPushNotification({
      title: `⏳ Delivery Rescheduled: #${orderId.slice(-8).toUpperCase()}`,
      body: apologyMessage,
      category: 'delivery',
      data: { screen: 'TrackOrder', orderId, newDeadline },
    });
  }
}

export const pushNotificationService = new PushNotificationManager();
