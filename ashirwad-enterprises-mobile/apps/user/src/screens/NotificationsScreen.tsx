import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Linking,
  Alert,
  Platform,
  TextInput,
  Modal,
  BackHandler,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { cleanCustomerName } from '@ashirwad/utils';
import {
  notificationsApi,
  ordersApi,
  ParsedNotification,
} from '@ashirwad/api';
import { pushNotificationService } from '../services/PushNotificationService';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';

type FilterTab =
  | 'all'
  | 'unread'
  | 'account'
  | 'order'
  | 'payment'
  | 'announcement'
  | 'system';

function deduplicateList(items: ParsedNotification[]): ParsedNotification[] {
  const seenIds = new Set<string>();
  const result: ParsedNotification[] = [];

  for (const item of items) {
    if (!item || !item.id) continue;
    const cleanId = String(item.id).trim();
    if (seenIds.has(cleanId)) continue;
    seenIds.add(cleanId);
    result.push(item);
  }

  return result;
}

function getDateGroup(
  dateStr?: string
): 'TODAY' | 'YESTERDAY' | 'EARLIER THIS WEEK' | 'OLDER' {
  if (!dateStr) return 'TODAY';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'TODAY';
  const now = new Date();

  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isToday) return 'TODAY';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getDate() === yesterday.getDate() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return 'YESTERDAY';

  const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 7) return 'EARLIER THIS WEEK';
  return 'OLDER';
}

function getFormattedTime(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;

  const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (getDateGroup(dateStr) === 'YESTERDAY') return `Yesterday, ${timePart}`;

  return d.toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resolveActionLabel(link?: string): string {
  if (!link) return 'View Details';
  const lower = link.toLowerCase();
  if (lower.includes('track-order')) return 'Track Order';
  if (lower.includes('orders')) return 'View Order';
  if (lower.includes('products')) return 'Browse Catalog';
  if (lower.includes('wallet')) return 'Open Wallet';
  if (lower.includes('premium') || lower.includes('membership')) return 'VIP Portal';
  if (lower.includes('profile') || lower.includes('documents') || lower.includes('kyc')) return 'View Profile';
  if (lower.includes('refund')) return 'View Refunds';
  return 'Open Link';
}

export interface NotificationsScreenProps {
  navigation?: any;
  onOpenSidebar?: () => void;
  companyName?: string;
  territory?: string;
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({
  navigation,
  onOpenSidebar,
  companyName,
  territory,
}) => {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const targetUserId = user?.id || '';
  const accountName = cleanCustomerName(user?.full_name) || user?.email || 'Partner Account';

  const [notifications, setNotifications] = useState<ParsedNotification[]>(() =>
    targetUserId ? deduplicateList(notificationsApi.getCachedNotifications(targetUserId)) : []
  );
  const [loading, setLoading] = useState<boolean>(() =>
    targetUserId ? notificationsApi.getCachedNotifications(targetUserId).length === 0 : false
  );
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const [selectedNotif, setSelectedNotif] = useState<ParsedNotification | null>(null);
  const [callingId, setCallingId] = useState<string | null>(null);

  const loadNotifications = useCallback(async (forceRefresh = false) => {
    if (!targetUserId) {
      setNotifications([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const dbNotifs = await notificationsApi.getNotifications(targetUserId, forceRefresh);
      const exactList = Array.isArray(dbNotifs) ? deduplicateList(dbNotifs) : [];
      exactList.sort(
        (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
      setNotifications(exactList);
    } catch (_) {
      // Preserve cached notifications on transient offline error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [targetUserId]);

  useEffect(() => {
    loadNotifications(true);

    const unsubscribePush = pushNotificationService.subscribe((pushed) => {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === pushed.id)) return prev;
        const newNotif: ParsedNotification = {
          id: pushed.id,
          user_id: targetUserId,
          title: pushed.title,
          message: pushed.body,
          raw_message: pushed.body,
          category: (pushed.category as ParsedNotification['category']) || 'system',
          is_read: false,
          created_at: new Date(pushed.timestamp || Date.now()).toISOString(),
          order_id: pushed.data?.orderId,
          action_link: pushed.data?.actionLink,
        };
        return deduplicateList([newNotif, ...prev]);
      });
    });

    const unsubscribeApi = notificationsApi.subscribeChanges((changedUid, list) => {
      if (changedUid === targetUserId && Array.isArray(list)) {
        setNotifications(deduplicateList(list));
      }
    });

    return () => {
      unsubscribePush();
      unsubscribeApi();
    };
  }, [targetUserId, loadNotifications]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selectedNotif) {
        setSelectedNotif(null);
        return true;
      }
      if (navigation?.goBack) {
        navigation.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [selectedNotif, navigation]);

  const onRefresh = () => {
    setRefreshing(true);
    loadNotifications(true);
  };

  const unreadTotal = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const handleMarkRead = async (id: string) => {
    const existing = notifications.find((n) => n.id === id);
    if (existing?.is_read) return;

    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    await notificationsApi.markAsRead(id, targetUserId);
  };

  const handleMarkAllRead = async () => {
    if (unreadTotal === 0 || !targetUserId) return;
    setMarkingAll(true);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await notificationsApi.markAllAsRead(targetUserId);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDeleteNotification = async (id: string) => {
    setSelectedNotif(null);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    await notificationsApi.deleteNotification(id, targetUserId);
  };

  const handleActionLink = async (item: ParsedNotification) => {
    await handleMarkRead(item.id);
    const link = (item.action_link || '').trim();
    if (!link) {
      if (item.order_id && navigation?.navigate) {
        navigation.navigate('TrackOrder', { orderId: item.order_id });
      } else if (item.category === 'payment' && navigation?.navigate) {
        const lowerMsg = (item.message || '').toLowerCase();
        navigation.navigate(lowerMsg.includes('refund') ? 'Refunds' : 'Wallet');
      }
      return;
    }

    const lower = link.toLowerCase();
    if (lower.startsWith('http://') || lower.startsWith('https://')) {
      Linking.openURL(link).catch(() => {
        Alert.alert('Unable to Open Link', link);
      });
      return;
    }

    if (!navigation?.navigate) return;

    if (lower.includes('track-order')) {
      const idMatch = link.match(/(?:orderId|id)=([A-Za-z0-9-]+)/i);
      const oid = idMatch?.[1] || item.order_id;
      navigation.navigate('TrackOrder', oid ? { orderId: oid } : undefined);
    } else if (lower.includes('orders')) {
      navigation.navigate('Orders', item.order_id ? { orderId: item.order_id } : undefined);
    } else if (lower.includes('products')) {
      navigation.navigate('Products');
    } else if (lower.includes('wallet')) {
      navigation.navigate('Wallet');
    } else if (lower.includes('refund')) {
      navigation.navigate('Refunds');
    } else if (lower.includes('premium') || lower.includes('membership')) {
      navigation.navigate('PremiumDashboard');
    } else if (lower.includes('profile') || lower.includes('kyc') || lower.includes('documents')) {
      navigation.navigate('Profile');
    } else {
      navigation.navigate('Orders');
    }
  };

  const handleCallPartner = async (item: ParsedNotification) => {
    await handleMarkRead(item.id);
    let phone = item.partner_phone;

    if (!phone && item.order_id && targetUserId) {
      setCallingId(item.id);
      try {
        const orders = await ordersApi.getUserOrders(targetUserId).catch(() => []);
        const matched = Array.isArray(orders)
          ? orders.find(
              (o: any) =>
                String(o.id || '').toUpperCase() === String(item.order_id).toUpperCase() ||
                String(o.order_number || '').toUpperCase() === String(item.order_id).toUpperCase()
            )
          : null;
        if (matched) {
          phone =
            (matched as any).driver_phone ||
            (matched as any).partner_phone ||
            (matched as any).delivery_partner_phone;
        }
      } finally {
        setCallingId(null);
      }
    }

    if (phone) {
      Linking.openURL(`tel:${phone}`).catch(() => {
        Alert.alert('Delivery Partner Contact', `Phone: ${phone}`);
      });
    } else {
      Alert.alert(
        'Partner Contact Unavailable',
        'Delivery partner phone number has not been shared on this order yet.'
      );
    }
  };

  const counts = useMemo(() => {
    return {
      all: notifications.length,
      unread: unreadTotal,
      account: notifications.filter((n) => n.category === 'account').length,
      order: notifications.filter(
        (n) => n.category === 'order' || n.category === 'delivery'
      ).length,
      payment: notifications.filter((n) => n.category === 'payment').length,
      announcement: notifications.filter((n) => n.category === 'announcement').length,
      system: notifications.filter(
        (n) => n.category === 'system' || n.category === 'inventory'
      ).length,
    };
  }, [notifications, unreadTotal]);

  const filteredList = useMemo(() => {
    return notifications.filter((n) => {
      if (activeFilter === 'unread' && n.is_read) return false;
      if (activeFilter === 'account' && n.category !== 'account') return false;
      if (
        activeFilter === 'order' &&
        n.category !== 'order' &&
        n.category !== 'delivery'
      ) {
        return false;
      }
      if (activeFilter === 'payment' && n.category !== 'payment') return false;
      if (activeFilter === 'announcement' && n.category !== 'announcement') return false;
      if (
        activeFilter === 'system' &&
        n.category !== 'system' &&
        n.category !== 'inventory'
      ) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = (n.title || '').toLowerCase().includes(q);
        const matchMsg = (n.message || '').toLowerCase().includes(q);
        const matchOrder = (n.order_id || '').toLowerCase().includes(q);
        if (!matchTitle && !matchMsg && !matchOrder) return false;
      }

      return true;
    });
  }, [notifications, activeFilter, searchQuery]);

  const groupedSections = useMemo(() => {
    const map: Record<string, ParsedNotification[]> = {
      TODAY: [],
      YESTERDAY: [],
      'EARLIER THIS WEEK': [],
      OLDER: [],
    };

    filteredList.forEach((item) => {
      const g = getDateGroup(item.created_at);
      map[g].push(item);
    });

    const sections: { title: string; countText: string; data: ParsedNotification[] }[] = [];

    if (map['TODAY'].length > 0) {
      const unread = map['TODAY'].filter((n) => !n.is_read).length;
      sections.push({
        title: 'TODAY',
        countText:
          unread > 0
            ? `${unread} unread`
            : `${map['TODAY'].length} alert${map['TODAY'].length > 1 ? 's' : ''}`,
        data: map['TODAY'],
      });
    }

    if (map['YESTERDAY'].length > 0) {
      sections.push({
        title: 'YESTERDAY',
        countText: `${map['YESTERDAY'].length} alert${map['YESTERDAY'].length > 1 ? 's' : ''}`,
        data: map['YESTERDAY'],
      });
    }

    if (map['EARLIER THIS WEEK'].length > 0) {
      sections.push({
        title: 'EARLIER THIS WEEK',
        countText: `${map['EARLIER THIS WEEK'].length} alert${map['EARLIER THIS WEEK'].length > 1 ? 's' : ''}`,
        data: map['EARLIER THIS WEEK'],
      });
    }

    if (map['OLDER'].length > 0) {
      sections.push({
        title: 'OLDER',
        countText: `${map['OLDER'].length} alert${map['OLDER'].length > 1 ? 's' : ''}`,
        data: map['OLDER'],
      });
    }

    return sections;
  }, [filteredList]);

  const getCardTheme = (item: ParsedNotification) => {
    const lowerTitle = (item.title || '').toLowerCase();

    if (item.category === 'announcement') {
      return {
        accentColor: '#f59e0b',
        badgeBg: isDark ? 'rgba(245, 158, 11, 0.16)' : '#fff7ed',
        badgeBorder: isDark ? 'rgba(245, 158, 11, 0.35)' : '#fed7aa',
        badgeColor: '#ea580c',
        badgeLabel: 'ANNOUNCEMENT',
        icon: '📢',
        iconBg: isDark ? 'rgba(245, 158, 11, 0.2)' : '#fffbeb',
      };
    }

    if (item.category === 'account') {
      return {
        accentColor: '#4f46e5',
        badgeBg: isDark ? 'rgba(99, 102, 241, 0.16)' : '#eef2ff',
        badgeBorder: isDark ? 'rgba(99, 102, 241, 0.35)' : '#c7d2fe',
        badgeColor: '#4f46e5',
        badgeLabel: 'ACCOUNT',
        icon: '👤',
        iconBg: isDark ? 'rgba(99, 102, 241, 0.2)' : '#eef2ff',
      };
    }

    if (lowerTitle.includes('delivered')) {
      return {
        accentColor: '#10b981',
        badgeBg: isDark ? 'rgba(16, 185, 129, 0.16)' : '#f0fdf4',
        badgeBorder: isDark ? 'rgba(16, 185, 129, 0.35)' : '#bbf7d0',
        badgeColor: '#059669',
        badgeLabel: 'DELIVERED',
        icon: '📦',
        iconBg: isDark ? 'rgba(16, 185, 129, 0.2)' : '#f0fdf4',
      };
    }

    if (item.category === 'delivery') {
      return {
        accentColor: '#0284c7',
        badgeBg: isDark ? 'rgba(2, 132, 199, 0.16)' : '#f0f9ff',
        badgeBorder: isDark ? 'rgba(2, 132, 199, 0.35)' : '#bae6fd',
        badgeColor: '#0284c7',
        badgeLabel: 'DELIVERY',
        icon: '🚚',
        iconBg: isDark ? 'rgba(2, 132, 199, 0.2)' : '#f0f9ff',
      };
    }

    if (item.category === 'order') {
      return {
        accentColor: '#004b93',
        badgeBg: isDark ? 'rgba(37, 99, 235, 0.16)' : '#eff6ff',
        badgeBorder: isDark ? 'rgba(59, 130, 246, 0.35)' : '#bfdbfe',
        badgeColor: isDark ? '#93c5fd' : '#004b93',
        badgeLabel: 'ORDER',
        icon: '📦',
        iconBg: isDark ? 'rgba(37, 99, 235, 0.2)' : '#eff6ff',
      };
    }

    if (item.category === 'payment') {
      const isRefundOrWarn = (item.message || '').toLowerCase().includes('refund');
      return {
        accentColor: isRefundOrWarn ? '#ea580c' : '#10b981',
        badgeBg: isRefundOrWarn
          ? isDark ? 'rgba(234, 88, 12, 0.16)' : '#fff7ed'
          : isDark ? 'rgba(16, 185, 129, 0.16)' : '#f0fdf4',
        badgeBorder: isRefundOrWarn
          ? isDark ? 'rgba(234, 88, 12, 0.35)' : '#fed7aa'
          : isDark ? 'rgba(16, 185, 129, 0.35)' : '#bbf7d0',
        badgeColor: isRefundOrWarn ? '#ea580c' : '#059669',
        badgeLabel: isRefundOrWarn ? 'REFUND & PAY' : 'PAYMENT',
        icon: isRefundOrWarn ? '↩️' : '💳',
        iconBg: isRefundOrWarn
          ? isDark ? 'rgba(234, 88, 12, 0.2)' : '#fff7ed'
          : isDark ? 'rgba(16, 185, 129, 0.2)' : '#f0fdf4',
      };
    }

    if (item.category === 'inventory') {
      return {
        accentColor: '#8b5cf6',
        badgeBg: isDark ? 'rgba(139, 92, 246, 0.16)' : '#f5f3ff',
        badgeBorder: isDark ? 'rgba(139, 92, 246, 0.35)' : '#ddd6fe',
        badgeColor: '#7c3aed',
        badgeLabel: 'INVENTORY',
        icon: '🏷️',
        iconBg: isDark ? 'rgba(139, 92, 246, 0.2)' : '#f5f3ff',
      };
    }

    return {
      accentColor: '#64748b',
      badgeBg: isDark ? 'rgba(100, 116, 139, 0.2)' : '#f1f5f9',
      badgeBorder: isDark ? 'rgba(148, 163, 184, 0.35)' : '#cbd5e1',
      badgeColor: isDark ? '#cbd5e1' : '#475569',
      badgeLabel: 'SYSTEM',
      icon: '🔔',
      iconBg: isDark ? 'rgba(100, 116, 139, 0.22)' : '#f8fafc',
    };
  };

  const filterTabs: {
    key: FilterTab;
    label: string;
    icon?: string;
    isUnreadDot?: boolean;
    count: number;
  }[] = [
    { key: 'all', label: 'All', icon: '📁', count: counts.all },
    { key: 'unread', label: 'Unread', isUnreadDot: true, count: counts.unread },
    { key: 'order', label: 'Orders', icon: '📦', count: counts.order },
    { key: 'payment', label: 'Payments', icon: '💳', count: counts.payment },
    { key: 'account', label: 'Account', icon: '👤', count: counts.account },
    { key: 'announcement', label: 'Promos', icon: '📢', count: counts.announcement },
    { key: 'system', label: 'System', icon: '🛡️', count: counts.system },
  ];

  const surface = isDark ? 'rgba(15, 23, 42, 0.86)' : 'rgba(255, 255, 255, 0.94)';
  const surfaceSoft = isDark ? 'rgba(30, 41, 59, 0.72)' : '#f8fafc';
  const borderCol = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(203, 213, 225, 0.78)';
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkMuted = isDark ? '#94a3b8' : '#64748b';

  return (
    <View style={[styles.screenContainer, { backgroundColor: 'transparent' }]}>
      <BlurredAmbientBackground />

      {/* ─── Unified Global Brand Header with Top-Right Mark All Read Icon & Search Icon ─── */}
      <AshirwadGlobalHeader
        showBack={Boolean(navigation?.goBack)}
        onBack={() => navigation?.goBack?.()}
        onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
        companyName={companyName || 'ASHIRWAD ENTERPRISES'}
        territory={territory || 'Notifications Center'}
        showNotificationBell={false}
        showMarkAllReadAction={true}
        onMarkAllRead={() => {
          if (unreadTotal > 0 && !markingAll) {
            handleMarkAllRead();
          } else if (unreadTotal === 0) {
            Alert.alert('All Caught Up', 'All notifications are already marked as read.');
          }
        }}
        markAllReadUnreadCount={unreadTotal}
        markAllReadLoading={markingAll}
        showHomeSearchBar={true}
        homeSearchQuery={searchQuery}
        onHomeSearchChange={setSearchQuery}
        homeSearchPlaceholder="Search alerts, order IDs, payment IDs..."
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Active Header Search Pill Indicator (when searching) */}
        {searchQuery.trim().length > 0 && (
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: surface,
                borderColor: '#f0641c',
                justifyContent: 'space-between',
                paddingVertical: 8,
              },
            ]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: inkPrimary, flex: 1 }} numberOfLines={1}>
              🔍 Filtering alerts by "{searchQuery}"
            </Text>
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: surfaceSoft }}
            >
              <Text style={{ color: '#ea580c', fontSize: 11.5, fontWeight: '800' }}>Clear ✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ─── Category Filter Pills ─── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterTabsRow}
        >
          {filterTabs.map((tab) => {
            const isActive = activeFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.filterPill,
                  isActive
                    ? styles.filterPillActive
                    : [
                        styles.filterPillInactive,
                        { backgroundColor: surface, borderColor: borderCol },
                      ],
                ]}
                onPress={() => setActiveFilter(tab.key)}
                activeOpacity={0.8}
              >
                {tab.isUnreadDot ? (
                  <View
                    style={[
                      styles.unreadDotIcon,
                      isActive && { backgroundColor: '#ffffff' },
                    ]}
                  />
                ) : (
                  <Text style={styles.filterIconText}>{tab.icon}</Text>
                )}
                <Text
                  style={[
                    styles.filterPillText,
                    isActive ? styles.filterPillTextActive : { color: inkPrimary },
                  ]}
                >
                  {tab.label}
                </Text>
                <View
                  style={[
                    styles.filterCountBadge,
                    isActive
                      ? styles.filterCountBadgeActive
                      : { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterCountText,
                      isActive ? { color: '#ffffff' } : { color: inkMuted },
                    ]}
                  >
                    {tab.count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* ─── Loading State ─── */}
        {loading && (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color="#004b93" />
            <Text style={[styles.loadingText, { color: inkMuted }]}>
              Loading notifications for {accountName}...
            </Text>
          </View>
        )}

        {/* ─── Empty State ─── */}
        {!loading && groupedSections.length === 0 && (
          <View style={[styles.emptyCard, { backgroundColor: surface, borderColor: borderCol }]}>
            <View
              style={[
                styles.emptyIconCircle,
                { backgroundColor: isDark ? 'rgba(148,163,184,0.14)' : '#f1f5f9' },
              ]}
            >
              <Text style={{ fontSize: 30 }}>🔔</Text>
            </View>
            <Text style={[styles.emptyTitle, { color: inkPrimary }]}>
              {searchQuery
                ? 'No matching alerts found'
                : activeFilter !== 'all'
                  ? `No ${activeFilter} notifications`
                  : 'No Notifications Yet'}
            </Text>
            <Text style={[styles.emptySubtitle, { color: inkMuted }]}>
              {searchQuery
                ? 'Try clearing your search filter or switching tabs.'
                : activeFilter !== 'all'
                  ? 'No alerts match this filter for your account right now.'
                  : `Order dispatches, wallet credits, refunds, KYC updates, and promo alerts for ${accountName} will appear here.`}
            </Text>
            {(searchQuery.length > 0 || activeFilter !== 'all') ? (
              <TouchableOpacity
                style={styles.emptyActionBtn}
                onPress={() => {
                  setSearchQuery('');
                  setActiveFilter('all');
                }}
              >
                <Text style={styles.emptyActionBtnText}>Show All Notifications</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.emptyActionBtn} onPress={onRefresh}>
                <Text style={styles.emptyActionBtnText}>↻ Refresh Alerts</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* ─── Grouped Account Notification Cards ─── */}
        {!loading &&
          groupedSections.map((section, sIdx) => (
            <View key={`sec-${sIdx}`} style={styles.sectionContainer}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionHeaderText, { color: inkPrimary }]}>
                  {section.title}
                </Text>
                <View style={[styles.sectionCountPill, { backgroundColor: surfaceSoft, borderColor: borderCol }]}>
                  <Text style={[styles.sectionCountText, { color: inkMuted }]}>
                    {section.countText}
                  </Text>
                </View>
              </View>

              {section.data.map((item) => {
                const cardTheme = getCardTheme(item);
                const hasDeliveryAction =
                  item.category === 'delivery' || Boolean(item.partner_phone);
                const hasTrackableOrder = Boolean(item.order_id);

                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.notificationCard,
                      {
                        backgroundColor: !item.is_read
                          ? isDark
                            ? 'rgba(30, 41, 59, 0.92)'
                            : '#ffffff'
                          : surface,
                        borderColor: !item.is_read
                          ? isDark
                            ? 'rgba(96, 165, 250, 0.42)'
                            : 'rgba(59, 130, 246, 0.35)'
                          : borderCol,
                      },
                    ]}
                    activeOpacity={0.88}
                    onPress={() => {
                      handleMarkRead(item.id);
                      setSelectedNotif(item);
                    }}
                  >
                    <View
                      style={[
                        styles.accentStrip,
                        { backgroundColor: cardTheme.accentColor },
                      ]}
                    />

                    <View style={styles.cardInner}>
                      <View style={styles.cardTopRow}>
                        <View style={[styles.cardIconBox, { backgroundColor: cardTheme.iconBg }]}>
                          <Text style={{ fontSize: 17 }}>{cardTheme.icon}</Text>
                        </View>

                        <View style={styles.cardHeaderMeta}>
                          <View
                            style={[
                              styles.categoryBadge,
                              {
                                backgroundColor: cardTheme.badgeBg,
                                borderColor: cardTheme.badgeBorder,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.categoryBadgeText,
                                { color: cardTheme.badgeColor },
                              ]}
                            >
                              {cardTheme.badgeLabel}
                            </Text>
                          </View>

                          <Text style={[styles.timestampText, { color: inkMuted }]}>
                            {getFormattedTime(item.created_at)}
                          </Text>
                        </View>

                        {!item.is_read && (
                          <View style={styles.unreadPill}>
                            <View style={styles.unreadIndicatorDot} />
                            <Text style={styles.unreadPillText}>NEW</Text>
                          </View>
                        )}
                      </View>

                      <Text style={[styles.cardTitle, { color: inkPrimary }]} numberOfLines={2}>
                        {item.title}
                      </Text>

                      <Text style={[styles.cardMessage, { color: inkMuted }]} numberOfLines={4}>
                        {item.message}
                      </Text>

                      {(item.order_id ||
                        item.partner_name ||
                        item.vehicle_number ||
                        item.amount) && (
                        <View style={styles.metaPillsRow}>
                          {Boolean(item.order_id) && (
                            <View style={[styles.metaPill, { backgroundColor: surfaceSoft, borderColor: borderCol }]}>
                              <Text style={[styles.metaPillText, { color: inkPrimary }]}>
                                Order #{item.order_id}
                              </Text>
                            </View>
                          )}
                          {Boolean(item.partner_name) && (
                            <View style={[styles.metaPill, { backgroundColor: surfaceSoft, borderColor: borderCol }]}>
                              <Text style={[styles.metaPillText, { color: inkPrimary }]}>
                                Partner: {item.partner_name}
                              </Text>
                            </View>
                          )}
                          {Boolean(item.vehicle_number) && (
                            <View style={[styles.metaPill, { backgroundColor: surfaceSoft, borderColor: borderCol }]}>
                              <Text style={[styles.metaPillText, { color: inkPrimary }]}>
                                Vehicle: {item.vehicle_number}
                              </Text>
                            </View>
                          )}
                          {Boolean(item.amount) && (
                            <View
                              style={[
                                styles.metaPill,
                                {
                                  backgroundColor: isDark ? 'rgba(16,185,129,0.16)' : '#f0fdf4',
                                  borderColor: isDark ? 'rgba(16,185,129,0.3)' : '#bbf7d0',
                                },
                              ]}
                            >
                              <Text style={[styles.metaPillText, { color: '#059669' }]}>
                                {item.amount}
                              </Text>
                            </View>
                          )}
                        </View>
                      )}

                      {Boolean(item.coupon_code) && (
                        <View
                          style={[
                            styles.couponBox,
                            {
                              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.5)' : '#fffdf9',
                              borderColor: isDark ? 'rgba(245, 158, 11, 0.3)' : '#fde68a',
                            },
                          ]}
                        >
                          <View>
                            <Text style={styles.couponLabel}>PROMO CODE</Text>
                            <Text style={[styles.couponCodeText, { color: inkPrimary }]}>
                              {item.coupon_code}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.claimDealBtn}
                            activeOpacity={0.8}
                            onPress={() => handleActionLink({ ...item, action_link: item.action_link || '/products' })}
                          >
                            <Text style={styles.claimDealBtnText}>Browse Catalog</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {Boolean(item.invoice_number) && (
                        <View style={styles.invoiceClearedPill}>
                          <Text style={styles.invoiceClearedCheck}>✓</Text>
                          <Text style={styles.invoiceClearedText}>
                            Invoice #{item.invoice_number}
                          </Text>
                        </View>
                      )}

                      {(hasTrackableOrder || hasDeliveryAction || Boolean(item.action_link) || item.category === 'payment') && (
                        <View style={styles.actionBtnRow}>
                          {(hasTrackableOrder || Boolean(item.action_link) || item.category === 'payment') && (
                            <TouchableOpacity
                              style={styles.trackVehicleBtn}
                              activeOpacity={0.82}
                              onPress={() => handleActionLink(item)}
                            >
                              <Text style={styles.trackVehicleBtnText}>
                                {item.action_link
                                  ? resolveActionLabel(item.action_link)
                                  : item.order_id
                                    ? 'Track Order'
                                    : (item.message || '').toLowerCase().includes('refund')
                                      ? 'View Refunds'
                                      : 'Open Wallet'}
                              </Text>
                            </TouchableOpacity>
                          )}

                          {hasDeliveryAction && (
                            <TouchableOpacity
                              style={[
                                styles.driverCallBtn,
                                { backgroundColor: surfaceSoft, borderColor: borderCol },
                              ]}
                              activeOpacity={0.82}
                              onPress={() => handleCallPartner(item)}
                              disabled={callingId === item.id}
                            >
                              {callingId === item.id ? (
                                <ActivityIndicator size="small" color="#0284c7" />
                              ) : (
                                <>
                                  <Text style={{ fontSize: 12, marginRight: 5 }}>📞</Text>
                                  <Text style={[styles.driverCallBtnText, { color: inkPrimary }]}>
                                    Call Partner
                                  </Text>
                                </>
                              )}
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}

        {!loading && notifications.length > 0 && unreadTotal === 0 && (
          <View style={styles.caughtUpRow}>
            <View
              style={[
                styles.caughtUpPill,
                {
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#f0fdf4',
                  borderColor: isDark ? 'rgba(16, 185, 129, 0.3)' : '#bbf7d0',
                },
              ]}
            >
              <Text style={styles.caughtUpCheck}>✓</Text>
              <Text style={[styles.caughtUpText, { color: '#16a34a' }]}>
                All {notifications.length} account notifications read
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* ─── Notification Detail Modal ─── */}
      <Modal
        visible={Boolean(selectedNotif)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedNotif(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderColor: borderCol,
              },
            ]}
          >
            {selectedNotif && (
              <>
                <View style={styles.modalHeader}>
                  <View
                    style={[
                      styles.categoryBadge,
                      {
                        backgroundColor: getCardTheme(selectedNotif).badgeBg,
                        borderColor: getCardTheme(selectedNotif).badgeBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryBadgeText,
                        { color: getCardTheme(selectedNotif).badgeColor },
                      ]}
                    >
                      {getCardTheme(selectedNotif).badgeLabel}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => setSelectedNotif(null)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Text style={{ fontSize: 18, fontWeight: '700', color: inkMuted }}>✕</Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.modalTitle, { color: inkPrimary }]}>
                  {selectedNotif.title}
                </Text>

                <Text style={[styles.modalDate, { color: inkMuted }]}>
                  {getFormattedTime(selectedNotif.created_at)}
                </Text>

                <ScrollView
                  style={{ maxHeight: 260, marginTop: 12 }}
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={[styles.modalBody, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    {selectedNotif.message}
                  </Text>
                </ScrollView>

                <View style={styles.modalActions}>
                  {(Boolean(selectedNotif.action_link) ||
                    Boolean(selectedNotif.order_id) ||
                    selectedNotif.category === 'payment') && (
                    <TouchableOpacity
                      style={styles.modalPrimaryBtn}
                      onPress={() => {
                        const target = selectedNotif;
                        setSelectedNotif(null);
                        handleActionLink(target);
                      }}
                    >
                      <Text style={styles.modalPrimaryBtnText}>
                        {selectedNotif.action_link
                          ? resolveActionLabel(selectedNotif.action_link)
                          : selectedNotif.order_id
                            ? 'Track Order'
                            : (selectedNotif.message || '').toLowerCase().includes('refund')
                              ? 'View Refunds'
                              : 'Open Wallet'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.modalDeleteBtn,
                      { backgroundColor: isDark ? 'rgba(239,68,68,0.16)' : '#fef2f2' },
                    ]}
                    onPress={() => handleDeleteNotification(selectedNotif.id)}
                  >
                    <Text style={styles.modalDeleteBtnText}>Delete</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.modalSecondaryBtn, { backgroundColor: surfaceSoft }]}
                    onPress={() => setSelectedNotif(null)}
                  >
                    <Text style={[styles.modalSecondaryBtnText, { color: inkPrimary }]}>
                      Close
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  scrollView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingTop: 10,
    paddingBottom: 90,
  },
  summaryCard: {
    marginHorizontal: 14,
    marginBottom: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  summaryEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  summaryEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
    color: '#ea580c',
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusPillText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  summaryAccountName: {
    fontSize: 15,
    fontWeight: '800',
  },
  summaryAccountEmail: {
    fontSize: 11.5,
    marginTop: 1,
  },
  syncBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 66,
    alignItems: 'center',
  },
  syncBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiTile: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.2,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: '900',
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginBottom: 10,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  searchIcon: {
    fontSize: 13,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  filterTabsRow: {
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 14,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 18,
    gap: 6,
  },
  filterPillActive: {
    backgroundColor: '#004b93',
    shadowColor: '#004b93',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
    elevation: 2,
  },
  filterPillInactive: {
    borderWidth: 1,
  },
  filterIconText: {
    fontSize: 11.5,
  },
  unreadDotIcon: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#2563eb',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterPillTextActive: {
    color: '#ffffff',
  },
  filterCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 8,
  },
  filterCountBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  filterCountText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  loadingState: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  emptyCard: {
    marginHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  emptyActionBtn: {
    backgroundColor: '#004b93',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
  },
  emptyActionBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  sectionContainer: {
    marginBottom: 14,
    paddingHorizontal: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionHeaderText: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  sectionCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  sectionCountText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  notificationCard: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
    overflow: 'hidden',
    flexDirection: 'row',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  accentStrip: {
    width: 4,
  },
  cardInner: {
    flex: 1,
    padding: 13,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 8,
  },
  cardIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderMeta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  categoryBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  categoryBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  timestampText: {
    fontSize: 11,
    fontWeight: '600',
  },
  unreadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  unreadIndicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2563eb',
  },
  unreadPillText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#2563eb',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
    lineHeight: 19,
  },
  cardMessage: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  metaPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 9,
  },
  metaPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  couponBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  couponLabel: {
    fontSize: 9,
    fontWeight: '900',
    color: '#d97706',
    letterSpacing: 0.5,
  },
  couponCodeText: {
    fontSize: 14,
    fontWeight: '900',
    marginTop: 1,
  },
  claimDealBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
  },
  claimDealBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
  },
  invoiceClearedPill: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  invoiceClearedCheck: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '900',
    marginRight: 4,
  },
  invoiceClearedText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '800',
  },
  actionBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  trackVehicleBtn: {
    backgroundColor: '#004b93',
    paddingHorizontal: 12,
    paddingVertical: 7.5,
    borderRadius: 10,
  },
  trackVehicleBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
  },
  driverCallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7.5,
    borderRadius: 10,
    borderWidth: 1,
  },
  driverCallBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  caughtUpRow: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  caughtUpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  caughtUpCheck: {
    color: '#16a34a',
    fontSize: 12,
    fontWeight: '900',
  },
  caughtUpText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  modalCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
  },
  modalDate: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 4,
  },
  modalBody: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  modalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    justifyContent: 'flex-end',
  },
  modalPrimaryBtn: {
    backgroundColor: '#004b93',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 11,
  },
  modalPrimaryBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  modalDeleteBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 11,
  },
  modalDeleteBtnText: {
    color: '#dc2626',
    fontSize: 12.5,
    fontWeight: '700',
  },
  modalSecondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 11,
  },
  modalSecondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});

export default NotificationsScreen;
