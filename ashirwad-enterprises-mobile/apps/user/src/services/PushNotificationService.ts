import { Platform, AppState, NativeModules, DeviceEventEmitter } from 'react-native';
import {
  notificationsApi,
  supabase,
  parseDbNotification,
  setAuthTokens,
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  API_BASE_URL,
} from '@ashirwad/api';
import { safeStore, SECURE_KEY_SESSION_TOKEN } from '@ashirwad/auth';

// Dynamic native module resolution so Jest / Web / Simulator never crash
let Notifications: typeof import('expo-notifications') | null = null;
let BackgroundFetch: typeof import('expo-background-fetch') | null = null;
let TaskManager: typeof import('expo-task-manager') | null = null;
let Constants: any = null;

try {
  Notifications = require('expo-notifications');
} catch (_) {}
try {
  BackgroundFetch = require('expo-background-fetch');
} catch (_) {}
try {
  TaskManager = require('expo-task-manager');
} catch (_) {}
try {
  Constants = require('expo-constants');
} catch (_) {}

export const PREF_KEY_PUSH_ENABLED = 'pref_push_enabled';
export const PREF_KEY_SOUND_ENABLED = 'pref_sound_enabled';
const STORE_KEY_ACTIVE_PUSH_USER = 'ashirwad_push_user_id';
const STORE_KEY_DELIVERED_IDS = 'ashirwad_delivered_notif_ids_v1';
const ANDROID_CHANNEL_ID = 'ashirwad_alerts';
export const BACKGROUND_NOTIFICATION_TASK = 'ASHIRWAD_BG_NOTIFICATION_SYNC';

export interface PushNotification {
  id: string;
  title: string;
  body: string;
  category:
    | 'order'
    | 'delivery'
    | 'payment'
    | 'wallet'
    | 'promo'
    | 'system'
    | 'announcement'
    | 'inventory'
    | 'account';
  timestamp: number;
  data?: Record<string, any>;
  sound?: boolean;
}

type NotificationListener = (notification: PushNotification) => void;
type NotificationTapListener = (data: Record<string, any>) => void;

// Configure how iOS/Android presents notifications delivered while foregrounded
if (Notifications && typeof Notifications.setNotificationHandler === 'function') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => {
        const pushAllowed = await readPushPreference();
        const soundAllowed = await readSoundPreference();
        return {
          shouldShowAlert: pushAllowed,
          shouldPlaySound: pushAllowed && soundAllowed,
          shouldSetBadge: pushAllowed,
        };
      },
    });
  } catch (_) {}
}

async function readPushPreference(): Promise<boolean> {
  try {
    const val = await safeStore.getItemAsync(PREF_KEY_PUSH_ENABLED);
    // Default ON until user explicitly disables Push Notifications in App Settings
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

async function readSoundPreference(): Promise<boolean> {
  try {
    const val = await safeStore.getItemAsync(PREF_KEY_SOUND_ENABLED);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

async function loadPersistedDeliveredIds(): Promise<Set<string>> {
  try {
    const raw = await safeStore.getItemAsync(STORE_KEY_DELIVERED_IDS);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

async function savePersistedDeliveredIds(ids: Set<string>): Promise<void> {
  try {
    const trimmed = Array.from(ids).slice(-120);
    await safeStore.setItemAsync(STORE_KEY_DELIVERED_IDS, JSON.stringify(trimmed));
  } catch (_) {}
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android' || !Notifications) return;
  try {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Ashirwad Order & Alert Notifications',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 220, 140, 220],
      lightColor: '#FF671F',
      enableVibrate: true,
      enableLights: true,
      showBadge: true,
    });
  } catch (_) {}
}

async function scheduleNativeSystemNotification(
  notification: PushNotification
): Promise<boolean> {
  if (Platform.OS === 'web' || !Notifications) return false;
  try {
    const pushAllowed = await readPushPreference();
    if (!pushAllowed) return false;

    const perm = await Notifications.getPermissionsAsync();
    if (perm?.status !== 'granted') return false;

    await ensureAndroidChannel();
    const soundAllowed = (await readSoundPreference()) && notification.sound !== false;

    await Notifications.scheduleNotificationAsync({
      identifier: notification.id,
      content: {
        title: notification.title,
        body: notification.body,
        data: {
          ...(notification.data || {}),
          notificationId: notification.id,
          category: notification.category,
        },
        sound: soundAllowed ? 'default' : undefined,
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
      },
      trigger: null,
    });
    return true;
  } catch (err) {
    console.warn('[PushNotificationService] Failed to schedule OS notification:', err);
    return false;
  }
}

const AndroidBgPush = Platform.OS === 'android' ? NativeModules?.AshirwadBgPush : null;

async function hydrateHeadlessAuthToken(): Promise<string> {
  try {
    let token = await safeStore.getItemAsync(SECURE_KEY_SESSION_TOKEN);
    if (!token) {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      token = data?.session?.access_token || '';
    }
    if (token) {
      setAuthTokens({ userToken: token });
      return token;
    }
  } catch (_) {}
  return '';
}

async function syncAndroidBgPushConfig(options?: {
  userId?: string | null;
  pushEnabled?: boolean;
  soundEnabled?: boolean;
  deliveredIds?: string[];
}): Promise<void> {
  if (Platform.OS !== 'android' || !AndroidBgPush?.configure) return;
  try {
    const uid =
      options?.userId !== undefined
        ? (options.userId || '')
        : ((await safeStore.getItemAsync(STORE_KEY_ACTIVE_PUSH_USER)) || '');
    const pushEnabled =
      options?.pushEnabled !== undefined ? options.pushEnabled : await readPushPreference();
    const soundEnabled =
      options?.soundEnabled !== undefined ? options.soundEnabled : await readSoundPreference();
    const accessToken = uid ? await hydrateHeadlessAuthToken() : '';
    const deliveredSet = await loadPersistedDeliveredIds();
    const delivered = Array.from(
      new Set([...Array.from(deliveredSet), ...(options?.deliveredIds || [])])
    ).slice(-160);

    AndroidBgPush.configure({
      userId: uid,
      accessToken,
      pushEnabled,
      soundEnabled,
      supabaseUrl: SUPABASE_URL,
      supabaseAnonKey: SUPABASE_ANON_KEY,
      apiBaseUrl: API_BASE_URL,
      deliveredIds: delivered,
    });
  } catch (_) {}
}

// Register top-level headless background task for closed/suspended notification delivery
if (
  Platform.OS !== 'web' &&
  TaskManager &&
  typeof TaskManager.defineTask === 'function' &&
  !TaskManager.isTaskDefined(BACKGROUND_NOTIFICATION_TASK)
) {
  try {
    TaskManager.defineTask(BACKGROUND_NOTIFICATION_TASK, async () => {
      try {
        const pushAllowed = await readPushPreference();
        if (!pushAllowed) {
          return BackgroundFetch?.BackgroundFetchResult?.NoData ?? 1;
        }

        const uid = await safeStore.getItemAsync(STORE_KEY_ACTIVE_PUSH_USER);
        if (!uid) {
          return BackgroundFetch?.BackgroundFetchResult?.NoData ?? 1;
        }

        await hydrateHeadlessAuthToken();
        const list = await notificationsApi.getNotifications(uid, true);
        if (!Array.isArray(list) || list.length === 0) {
          return BackgroundFetch?.BackgroundFetchResult?.NoData ?? 1;
        }

        const deliveredIds = await loadPersistedDeliveredIds();
        const now = Date.now();
        let deliveredCount = 0;

        for (const notif of list) {
          if (!notif?.id || notif.is_read || deliveredIds.has(notif.id)) continue;

          const ageHours = (now - new Date(notif.created_at).getTime()) / (1000 * 60 * 60);
          if (ageHours >= 72) continue;

          deliveredIds.add(notif.id);
          const sent = await scheduleNativeSystemNotification({
            id: notif.id,
            title: notif.title || 'Ashirwad Connect',
            body: notif.message || '',
            category: notif.category || 'system',
            timestamp: new Date(notif.created_at).getTime() || now,
            data: {
              screen: notif.category === 'order' ? 'Orders' : 'Notifications',
              orderId: notif.order_id,
              actionLink: notif.action_link,
            },
            sound: true,
          });
          if (sent) deliveredCount += 1;
          // Avoid flooding notification shade in one wakeup
          if (deliveredCount >= 3) break;
        }

        if (deliveredCount > 0) {
          await savePersistedDeliveredIds(deliveredIds);
          if (Platform.OS === 'android') {
            AndroidBgPush?.markDeliveredIds?.(Array.from(deliveredIds).slice(-20));
          }
          return BackgroundFetch?.BackgroundFetchResult?.NewData ?? 2;
        }
        return BackgroundFetch?.BackgroundFetchResult?.NoData ?? 1;
      } catch (err) {
        console.warn('[PushNotificationService] Background task error:', err);
        return BackgroundFetch?.BackgroundFetchResult?.Failed ?? 3;
      }
    });
  } catch (_) {}
}

class PushNotificationManager {
  private listeners: Set<NotificationListener> = new Set();
  private notificationHistory: PushNotification[] = [];
  private shownNotificationIds: Set<string> = new Set();
  private hydratedIds = false;
  private realtimeChannel: any = null;
  private currentUserId: string | null = null;
  private pollInterval: any = null;
  private registeredExpoToken: string | null = null;

  private async ensureDeliveredIdsLoaded(): Promise<Set<string>> {
    if (!this.hydratedIds) {
      const stored = await loadPersistedDeliveredIds();
      stored.forEach((id) => this.shownNotificationIds.add(id));
      this.hydratedIds = true;
    }
    return this.shownNotificationIds;
  }

  subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Listen for user taps on native iOS Notification Center / Android notification shade alerts
   * (handles both warm foreground/background taps AND cold launch from closed state).
   */
  subscribeNotificationTaps(handler: NotificationTapListener): () => void {
    if (Platform.OS === 'web' || !Notifications) return () => {};

    let active = true;
    try {
      if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
        Notifications.getLastNotificationResponseAsync()
          .then((resp) => {
            if (!active || !resp?.notification?.request?.content?.data) return;
            handler(resp.notification.request.content.data as Record<string, any>);
          })
          .catch(() => {});
      }
    } catch (_) {}

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (!active) return;
      const data = response?.notification?.request?.content?.data;
      if (data) handler(data as Record<string, any>);
    });

    let androidTapSub: any = null;
    if (Platform.OS === 'android') {
      AndroidBgPush?.consumeInitialNotificationTap?.()
        ?.then((tapData: any) => {
          if (active && tapData) handler(tapData as Record<string, any>);
        })
        ?.catch(() => {});
      androidTapSub = DeviceEventEmitter.addListener('AshirwadBgNotificationTap', (tapData: any) => {
        if (active && tapData) handler(tapData as Record<string, any>);
      });
    }

    return () => {
      active = false;
      try {
        sub?.remove?.();
      } catch (_) {}
      try {
        androidTapSub?.remove?.();
      } catch (_) {}
    };
  }

  async isPushEnabled(): Promise<boolean> {
    return readPushPreference();
  }

  /**
   * Check / request OS notification permission + channel + background fetch + remote token.
   */
  async ensureOsPermissionsAndBackgroundSync(
    userId?: string,
    promptIfNeeded = true
  ): Promise<boolean> {
    if (Platform.OS === 'web' || !Notifications) return false;

    const prefEnabled = await readPushPreference();
    if (!prefEnabled) return false;

    await ensureAndroidChannel();

    let perm = await Notifications.getPermissionsAsync();
    let granted = perm?.status === 'granted' || Boolean((perm as any)?.ios?.status === 3 || (perm as any)?.ios?.status === 2);

    if (!granted && promptIfNeeded && perm?.canAskAgain !== false) {
      perm = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
      granted =
        perm?.status === 'granted' ||
        Boolean((perm as any)?.ios?.status === 3 || (perm as any)?.ios?.status === 2);
    }

    if (!granted) return false;

    // Register periodic Background Fetch task so missed notifications arrive even when suspended/closed
    if (
      BackgroundFetch &&
      TaskManager &&
      typeof BackgroundFetch.registerTaskAsync === 'function'
    ) {
      try {
        const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_NOTIFICATION_TASK);
        if (!isRegistered) {
          await BackgroundFetch.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK, {
            minimumInterval: 15 * 60, // 15 min minimum OS interval
            stopOnTerminate: false, // Continue across app termination on Android
            startOnBoot: true,
          });
        }
      } catch (err) {
        console.warn('[PushNotificationService] BackgroundFetch register note:', err);
      }
    }

    // Best-effort remote push token sync (requires APNs entitlement on iOS paid team or FCM on Android)
    if (userId) {
      await this.syncPushTokenWithBackend(userId, true).catch(() => {});
    }
    if (Platform.OS === 'android') {
      await syncAndroidBgPushConfig({ userId: userId ?? this.currentUserId, pushEnabled: true });
    }

    return true;
  }

  /**
   * Persist sound preference and keep Android background notifier in sync.
   */
  async setSoundEnabled(enabled: boolean): Promise<void> {
    await safeStore.setItemAsync(PREF_KEY_SOUND_ENABLED, enabled ? 'true' : 'false');
    if (Platform.OS === 'android') {
      await syncAndroidBgPushConfig({
        userId: this.currentUserId,
        soundEnabled: enabled,
      });
    }
  }

  /**
   * Enable or disable mobile push notifications from App Settings.
   */
  async setPushEnabled(
    enabled: boolean,
    userId?: string
  ): Promise<{ enabled: boolean; permissionDenied?: boolean }> {
    await safeStore.setItemAsync(PREF_KEY_PUSH_ENABLED, enabled ? 'true' : 'false');
    if (userId) {
      await safeStore.setItemAsync(STORE_KEY_ACTIVE_PUSH_USER, userId);
    }

    if (!enabled) {
      try {
        if (
          BackgroundFetch &&
          TaskManager &&
          (await TaskManager.isTaskRegisteredAsync(BACKGROUND_NOTIFICATION_TASK))
        ) {
          await BackgroundFetch.unregisterTaskAsync(BACKGROUND_NOTIFICATION_TASK);
        }
      } catch (_) {}
      if (Platform.OS === 'android') {
        await syncAndroidBgPushConfig({ userId: userId ?? this.currentUserId, pushEnabled: false });
      }
      if (userId) {
        await this.syncPushTokenWithBackend(userId, false).catch(() => {});
      }
      return { enabled: false };
    }

    const granted = await this.ensureOsPermissionsAndBackgroundSync(userId, true);
    if (!granted) {
      await safeStore.setItemAsync(PREF_KEY_PUSH_ENABLED, 'false');
      if (Platform.OS === 'android') {
        await syncAndroidBgPushConfig({ userId: userId ?? this.currentUserId, pushEnabled: false });
      }
      return { enabled: false, permissionDenied: true };
    }

    if (userId) {
      await this.syncWithDatabase(userId);
    }
    return { enabled: true };
  }

  private async syncPushTokenWithBackend(userId: string, enabled: boolean): Promise<void> {
    if (!userId) return;

    // 1. Update notification_settings enabled state in Supabase
    try {
      await supabase.from('notification_settings').upsert(
        {
          user_id: userId,
          enabled,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    } catch (_) {}

    if (!enabled || !Notifications || Platform.OS === 'web') return;

    // 2. Acquire Expo Push Token (best-effort; skipped cleanly if Free Personal iOS profile lacks aps-environment)
    try {
      const projectId =
        Constants?.default?.expoConfig?.extra?.eas?.projectId ||
        Constants?.expoConfig?.extra?.eas?.projectId ||
        Constants?.easConfig?.projectId;

      const tokenResp = await Notifications.getExpoPushTokenAsync(
        projectId ? { projectId } : undefined
      );
      const token = tokenResp?.data;
      if (!token) return;

      this.registeredExpoToken = token;
      const endpointKey = `expo:${token}`;
      const subPayload = {
        type: 'expo',
        platform: Platform.OS,
        expoPushToken: token,
        endpoint: endpointKey,
      };

      const { data: existing } = await supabase
        .from('push_subscriptions')
        .select('id')
        .eq('user_id', userId)
        .filter('subscription->>expoPushToken', 'eq', token)
        .maybeSingle();

      if (!existing) {
        await supabase.from('push_subscriptions').insert({
          user_id: userId,
          subscription: subPayload,
          user_agent: `AshirwadMobile/${Platform.OS}`,
        });
      }
    } catch (_) {
      // Personal Team iOS signing profile without aps-environment skips remote token;
      // local system notifications + background fetch continue working cleanly.
    }
  }

  /**
   * Dispatches both an in-app heads-up banner AND a real OS notification (if allowed in App Settings).
   */
  sendPushNotification(
    payload: Omit<PushNotification, 'id' | 'timestamp'> & { id?: string; timestamp?: number }
  ): PushNotification {
    const id =
      payload.id || 'push_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    this.shownNotificationIds.add(id);
    savePersistedDeliveredIds(this.shownNotificationIds).catch(() => {});
    if (Platform.OS === 'android') {
      AndroidBgPush?.markDeliveredIds?.([id]);
    }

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

    // 1. Trigger in-app banner only when app is actively open
    if (AppState.currentState === 'active') {
      this.listeners.forEach((listener) => {
        try {
          listener(notification);
        } catch (err) {
          console.warn('[PushNotificationService] Listener error:', err);
        }
      });
    }

    // 2. Deliver into Mobile OS Notification Center / Shade (respects App Setting pref_push_enabled)
    scheduleNativeSystemNotification(notification).catch(() => {});

    return notification;
  }

  /**
   * Connect to Supabase Realtime and initialize OS system notifications & background fetch.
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
      safeStore.deleteItemAsync(STORE_KEY_ACTIVE_PUSH_USER).catch(() => {});
      if (Platform.OS === 'android') {
        syncAndroidBgPushConfig({ userId: '' }).catch(() => {});
      }
      return;
    }

    const targetUserId = userId;
    safeStore.setItemAsync(STORE_KEY_ACTIVE_PUSH_USER, targetUserId).catch(() => {});
    this.ensureOsPermissionsAndBackgroundSync(targetUserId, true).catch(() => {});
    if (Platform.OS === 'android') {
      syncAndroidBgPushConfig({ userId: targetUserId }).catch(() => {});
    }

    if (this.currentUserId === targetUserId && this.realtimeChannel) {
      this.syncWithDatabase(targetUserId);
      return;
    }
    this.currentUserId = targetUserId;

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
            if (newRow.user_id && newRow.user_id !== targetUserId) return;

            const parsed = parseDbNotification(newRow);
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

    // Immediate sync (delivers notifications received while app was closed/backgrounded!)
    this.syncWithDatabase(targetUserId);

    if (this.pollInterval) clearInterval(this.pollInterval);
    this.pollInterval = setInterval(() => {
      this.syncWithDatabase(targetUserId);
    }, 60000);
  }

  /**
   * Sync with Supabase: pushes any recent unread notifications that arrived while closed/away.
   */
  async syncWithDatabase(userId: string) {
    try {
      const pushAllowed = await readPushPreference();
      if (!pushAllowed) return;

      const deliveredIds = await this.ensureDeliveredIdsLoaded();
      const list = await notificationsApi.getNotifications(userId);
      const now = Date.now();
      let dispatchedCount = 0;

      for (const notif of list) {
        if (!notif?.id || notif.is_read || deliveredIds.has(notif.id)) continue;

        const notifTime = new Date(notif.created_at).getTime();
        const ageHours = (now - notifTime) / (1000 * 60 * 60);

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
          dispatchedCount += 1;
          if (dispatchedCount >= 3) break;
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

  triggerDeliveryRescheduledPush(
    orderId: string,
    newDeadline: string,
    apologyMessage: string
  ) {
    return this.sendPushNotification({
      id: `resched_push_${orderId}_${newDeadline}`,
      title: `⏳ Delivery Rescheduled: #${orderId.slice(-8).toUpperCase()}`,
      body: apologyMessage,
      category: 'delivery',
      data: { screen: 'TrackOrder', orderId, newDeadline },
    });
  }
}

export const pushNotificationService = new PushNotificationManager();
