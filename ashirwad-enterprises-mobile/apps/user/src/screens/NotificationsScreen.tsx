import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Linking,
  Alert,
  Platform,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { notificationsApi, ParsedNotification } from '@ashirwad/api';
import { formatDate, formatRelativeTime } from '@ashirwad/utils';
import { pushNotificationService } from '../services/PushNotificationService';

type FilterTab = 'all' | 'unread' | 'order' | 'announcement' | 'payment' | 'system';

/**
 * Robust deduplication helper:
 * Deduplicates by unique ID, and checks content signature only when both title and message are non-empty.
 */
function deduplicateList(items: ParsedNotification[]): ParsedNotification[] {
  const seenIds = new Set<string>();
  const seenContent = new Set<string>();
  const result: ParsedNotification[] = [];

  for (const item of items) {
    if (!item || !item.id) continue;
    const cleanId = String(item.id).trim();
    if (seenIds.has(cleanId)) continue;
    seenIds.add(cleanId);

    const cleanTitle = (item.title || '').trim().toLowerCase();
    const cleanMsg = (item.message || '').trim().toLowerCase();

    if (cleanTitle && cleanMsg) {
      const timeBucket = Math.floor(
        new Date(item.created_at || Date.now()).getTime() / (1000 * 60 * 10)
      );
      const contentKey = `${cleanTitle}|${cleanMsg}|${item.category || ''}|${timeBucket}`;
      if (seenContent.has(contentKey)) continue;
      seenContent.add(contentKey);
    }

    result.push(item);
  }

  return result;
}

export const NotificationsScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const targetUserId = user?.id || '';

  // Instant cached initialization for 0ms render delay
  const cached = deduplicateList(notificationsApi.getCachedNotifications(targetUserId || 'global'));
  const [notifications, setNotifications] = useState<ParsedNotification[]>(cached);
  const [loading, setLoading] = useState(cached.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    loadNotifications();

    // Listen for incoming live push notifications to insert in real time
    const unsubscribe = pushNotificationService.subscribe((pushed) => {
      setNotifications((prev) => {
        // Prevent duplicate by id OR content
        const alreadyExists = prev.some(
          (n) =>
            n.id === pushed.id ||
            (n.title?.trim().toLowerCase() === pushed.title?.trim().toLowerCase() &&
              n.message?.trim().toLowerCase() === pushed.body?.trim().toLowerCase())
        );
        if (alreadyExists) return prev;

        const newNotif: ParsedNotification = {
          id: pushed.id,
          user_id: targetUserId,
          title: pushed.title,
          message: pushed.body,
          raw_message: pushed.body,
          category: (pushed.category as any) || 'system',
          is_read: false,
          created_at: new Date(pushed.timestamp || Date.now()).toISOString(),
          order_id: pushed.data?.orderId,
          action_link: pushed.data?.actionLink,
        };
        return deduplicateList([newNotif, ...prev]);
      });
    });

    return () => {
      unsubscribe();
    };
  }, [targetUserId]);

  const loadNotifications = async (forceRefresh = false) => {
    try {
      const data = await notificationsApi.getNotifications(targetUserId, forceRefresh);
      const list = Array.isArray(data) ? data : [];
      setNotifications(deduplicateList(list));
    } catch (_) {
      // Keep cached notifications if network error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    await notificationsApi.markAsRead(id);
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await notificationsApi.markAllAsRead(targetUserId);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    await notificationsApi.deleteNotification(id, targetUserId);
  };

  const handleActionPress = (item: ParsedNotification) => {
    handleMarkRead(item.id);

    if (item.category === 'order' || item.order_id) {
      if (navigation?.navigate) {
        navigation.navigate('Orders', { orderId: item.order_id });
      }
    } else if (item.category === 'delivery') {
      if (item.partner_phone) {
        Linking.openURL(`tel:${item.partner_phone}`).catch(() => {
          Alert.alert('Phone Call', `Contact delivery partner at: ${item.partner_phone}`);
        });
      } else if (navigation?.navigate) {
        navigation.navigate('Orders', { orderId: item.order_id });
      }
    } else if (item.action_link) {
      Linking.openURL(item.action_link).catch(() => {});
    } else if (item.category === 'system') {
      if (navigation?.navigate) {
        navigation.navigate('ChatAssistance');
      }
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const filteredNotifications = notifications.filter((n) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'unread') return !n.is_read;
    if (activeFilter === 'order') return n.category === 'order' || n.category === 'delivery';
    if (activeFilter === 'announcement') return n.category === 'announcement';
    if (activeFilter === 'payment') return n.category === 'payment';
    if (activeFilter === 'system') return n.category === 'system' || n.category === 'inventory';
    return true;
  });

  const getCategoryMeta = (category: string) => {
    switch (category) {
      case 'order':
        return {
          icon: '📦',
          label: 'Wholesale Order',
          color: '#2563eb',
          bg: isDark ? 'rgba(37, 99, 235, 0.15)' : '#eff6ff',
          border: 'rgba(37, 99, 235, 0.3)',
          badgeColor: '#1d4ed8',
        };
      case 'delivery':
        return {
          icon: '🚚',
          label: 'Logistics & Dispatch',
          color: '#f97316',
          bg: isDark ? 'rgba(249, 115, 22, 0.15)' : '#fff7ed',
          border: 'rgba(249, 115, 22, 0.3)',
          badgeColor: '#c2410c',
        };
      case 'payment':
        return {
          icon: '💳',
          label: 'Payment & Wallet',
          color: '#10b981',
          bg: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ecfdf5',
          border: 'rgba(16, 185, 129, 0.3)',
          badgeColor: '#059669',
        };
      case 'announcement':
        return {
          icon: '📢',
          label: 'Wholesale Promotion',
          color: '#8b5cf6',
          bg: isDark ? 'rgba(139, 92, 246, 0.15)' : '#f5f3ff',
          border: 'rgba(139, 92, 246, 0.3)',
          badgeColor: '#7c3aed',
        };
      case 'system':
      default:
        return {
          icon: '🛡️',
          label: 'Account & Security',
          color: '#eab308',
          bg: isDark ? 'rgba(234, 179, 8, 0.15)' : '#fefce8',
          border: 'rgba(234, 179, 8, 0.3)',
          badgeColor: '#a16207',
        };
    }
  };

  const getFilterCount = (tab: FilterTab) => {
    if (tab === 'all') return notifications.length;
    if (tab === 'unread') return unreadCount;
    if (tab === 'order') return notifications.filter((n) => n.category === 'order' || n.category === 'delivery').length;
    if (tab === 'announcement') return notifications.filter((n) => n.category === 'announcement').length;
    if (tab === 'payment') return notifications.filter((n) => n.category === 'payment').length;
    if (tab === 'system') return notifications.filter((n) => n.category === 'system' || n.category === 'inventory').length;
    return 0;
  };

  const filterTabs: { key: FilterTab; label: string; icon: string }[] = [
    { key: 'all', label: 'All', icon: '📋' },
    { key: 'unread', label: 'Unread', icon: '🔵' },
    { key: 'order', label: 'Orders', icon: '📦' },
    { key: 'payment', label: 'Payments', icon: '💳' },
    { key: 'announcement', label: 'Offers', icon: '📢' },
    { key: 'system', label: 'System', icon: '🛡️' },
  ];

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#0b1120' : '#f8fafc' }]}>
      {/* ─── Premium Header Bar ─── */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: isDark ? '#111827' : '#ffffff',
            borderBottomColor: isDark ? '#1f2937' : '#e2e8f0',
          },
        ]}
      >
        <View style={styles.headerLeftCol}>
          {Boolean(navigation?.goBack) && (
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={[
                styles.backButton,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0',
                },
              ]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={0.7}
              accessibilityLabel="Go back"
            >
              <Text style={[styles.backButtonText, { color: isDark ? '#ffffff' : '#0f172a' }]}>‹</Text>
            </TouchableOpacity>
          )}

          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[styles.headerTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                Notifications
              </Text>
              {unreadCount > 0 && (
                <View style={styles.unreadCountPill}>
                  <Text style={styles.unreadCountPillText}>{unreadCount} unread</Text>
                </View>
              )}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <View style={styles.livePulseDot} />
              <Text style={[styles.liveStatusText, { color: theme.textMuted }]}>
                Live Wholesale Alerts Connected
              </Text>
            </View>
          </View>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            onPress={handleMarkAllRead}
            disabled={markingAll}
            style={[
              styles.markAllReadBtn,
              {
                backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                borderColor: isDark ? '#334155' : '#cbd5e1',
              },
            ]}
          >
            <Text style={[styles.markAllReadBtnText, { color: theme.primary }]}>
              {markingAll ? 'Syncing...' : '✓ Mark all read'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ─── Horizontal Filter Tabs ─── */}
      <View
        style={[
          styles.filterTabsWrapper,
          {
            backgroundColor: isDark ? '#111827' : '#ffffff',
            borderBottomColor: isDark ? '#1f2937' : '#e2e8f0',
          },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterTabsScroll}
        >
          {filterTabs.map((tab) => {
            const isSelected = activeFilter === tab.key;
            const count = getFilterCount(tab.key);
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.8}
                onPress={() => setActiveFilter(tab.key)}
                style={[
                  styles.filterTabPill,
                  {
                    backgroundColor: isSelected
                      ? theme.primary
                      : isDark
                      ? '#1e293b'
                      : '#f1f5f9',
                    borderColor: isSelected
                      ? theme.primary
                      : isDark
                      ? '#334155'
                      : '#e2e8f0',
                  },
                ]}
              >
                <Text style={{ fontSize: 13, marginRight: 5 }}>{tab.icon}</Text>
                <Text
                  style={[
                    styles.filterTabLabel,
                    {
                      color: isSelected ? '#ffffff' : theme.textPrimary,
                      fontWeight: isSelected ? '800' : '600',
                    },
                  ]}
                >
                  {tab.label}
                </Text>

                {count > 0 && (
                  <View
                    style={[
                      styles.filterTabBadge,
                      {
                        backgroundColor: isSelected
                          ? 'rgba(255, 255, 255, 0.25)'
                          : isDark
                          ? '#334155'
                          : '#e2e8f0',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterTabBadgeText,
                        { color: isSelected ? '#ffffff' : theme.textMuted },
                      ]}
                    >
                      {count}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ─── Notifications List ─── */}
      {loading && notifications.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[styles.loadingLabel, { color: theme.textMuted }]}>
            Loading wholesale notifications...
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredNotifications}
          keyExtractor={(item) => item.id}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          updateCellsBatchingPeriod={40}
          removeClippedSubviews={Platform.OS === 'android'}
          nestedScrollEnabled={true}
          scrollEventThrottle={16}
          decelerationRate="normal"
          keyboardShouldPersistTaps="handled"
          overScrollMode="always"
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              colors={[theme.primary]}
              tintColor={theme.primary}
              onRefresh={() => {
                setRefreshing(true);
                loadNotifications(true);
              }}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' },
                ]}
              >
                <Text style={{ fontSize: 42 }}>🔔</Text>
              </View>
              <Text style={[styles.emptyTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {activeFilter === 'unread' ? 'All caught up!' : 'No notifications yet'}
              </Text>
              <Text style={[styles.emptySubtitle, { color: theme.textMuted }]}>
                {activeFilter === 'unread'
                  ? 'You have read all current notifications. New wholesale order, slab, and dispatch alerts will appear here.'
                  : 'Important wholesale updates about your account, orders, slabs, and payments will appear here in real time.'}
              </Text>
              <TouchableOpacity
                style={[styles.emptyRefreshBtn, { backgroundColor: theme.primary }]}
                onPress={() => {
                  setRefreshing(true);
                  loadNotifications(true);
                }}
              >
                <Text style={styles.emptyRefreshBtnText}>↻ Refresh Alerts</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }) => {
            const meta = getCategoryMeta(item.category);
            const isUnread = !item.is_read;

            return (
              <TouchableOpacity
                activeOpacity={0.92}
                onPress={() => handleMarkRead(item.id)}
                style={[
                  styles.cardWrapper,
                  {
                    backgroundColor: isDark
                      ? isUnread
                        ? '#172033'
                        : '#111827'
                      : isUnread
                      ? '#ffffff'
                      : '#ffffff',
                    borderColor: isUnread
                      ? isDark
                        ? '#3b82f6'
                        : '#bfdbfe'
                      : isDark
                      ? '#1f2937'
                      : '#e2e8f0',
                    borderLeftColor: meta.color,
                    borderLeftWidth: 4.5,
                  },
                ]}
              >
                {/* Header row with icon badge, category, timestamp */}
                <View style={styles.cardHeaderRow}>
                  <View
                    style={[
                      styles.categoryIconBadge,
                      { backgroundColor: meta.bg, borderColor: meta.border },
                    ]}
                  >
                    <Text style={{ fontSize: 16 }}>{meta.icon}</Text>
                  </View>

                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text
                        style={[
                          styles.categoryLabel,
                          { color: isDark ? '#93c5fd' : meta.badgeColor },
                        ]}
                      >
                        {meta.label}
                      </Text>

                      <Text style={[styles.timeAgoText, { color: theme.textMuted }]}>
                        {formatRelativeTime(item.created_at)}
                      </Text>
                    </View>

                    <Text
                      style={[
                        styles.notificationTitle,
                        {
                          color: isDark ? '#ffffff' : '#0f172a',
                          fontWeight: isUnread ? '900' : '700',
                        },
                      ]}
                      numberOfLines={2}
                    >
                      {item.title}
                    </Text>
                  </View>

                  {isUnread && (
                    <View style={[styles.unreadBadgeDot, { backgroundColor: meta.color }]} />
                  )}
                </View>

                {/* Message Body */}
                <Text
                  style={[
                    styles.notificationMessage,
                    { color: isDark ? (isUnread ? '#e2e8f0' : '#94a3b8') : (isUnread ? '#334155' : '#64748b') },
                  ]}
                >
                  {item.message}
                </Text>

                {/* Footer with Date and Action Chips */}
                <View style={styles.cardFooterRow}>
                  <Text style={[styles.notificationDate, { color: theme.textMuted }]}>
                    📅 {formatDate(item.created_at)}
                  </Text>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
                    {Boolean(item.order_id) && (
                      <TouchableOpacity
                        style={[
                          styles.actionPillBtn,
                          {
                            backgroundColor: isDark ? 'rgba(37, 99, 235, 0.2)' : '#eff6ff',
                            borderColor: isDark ? '#2563eb' : '#bfdbfe',
                          },
                        ]}
                        onPress={() => handleActionPress(item)}
                      >
                        <Text style={[styles.actionPillBtnText, { color: '#2563eb' }]}>
                          📦 Track Order ›
                        </Text>
                      </TouchableOpacity>
                    )}

                    {Boolean(item.partner_phone) && (
                      <TouchableOpacity
                        style={[
                          styles.actionPillBtn,
                          {
                            backgroundColor: isDark ? 'rgba(249, 115, 22, 0.2)' : '#fff7ed',
                            borderColor: isDark ? '#f97316' : '#fed7aa',
                          },
                        ]}
                        onPress={() => handleActionPress(item)}
                      >
                        <Text style={[styles.actionPillBtnText, { color: '#ea580c' }]}>
                          📞 Call Partner ›
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={styles.dismissBtn}
                      onPress={() => handleDelete(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={[styles.dismissBtnText, { color: theme.textMuted }]}>✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerLeftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonText: {
    fontSize: 26,
    fontWeight: '600',
    marginTop: -2,
    lineHeight: 28,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  unreadCountPill: {
    backgroundColor: '#ff671f',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  unreadCountPillText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '900',
  },
  livePulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10b981',
  },
  liveStatusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  markAllReadBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  markAllReadBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  filterTabsWrapper: {
    borderBottomWidth: 1,
  },
  filterTabsScroll: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  filterTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterTabLabel: {
    fontSize: 12.5,
  },
  filterTabBadge: {
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  filterTabBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },
  loadingLabel: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  listContent: {
    padding: 14,
    paddingBottom: Platform.OS === 'android' ? 84 : 48,
  },
  cardWrapper: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  categoryIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryLabel: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  timeAgoText: {
    fontSize: 11,
    fontWeight: '600',
  },
  notificationTitle: {
    fontSize: 14.5,
    marginTop: 2,
    lineHeight: 19,
  },
  unreadBadgeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 8,
    marginTop: 4,
  },
  notificationMessage: {
    fontSize: 13,
    lineHeight: 18.5,
    marginBottom: 10,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.05)',
  },
  notificationDate: {
    fontSize: 11,
  },
  actionPillBtn: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionPillBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  dismissBtn: {
    padding: 4,
  },
  dismissBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 70,
    paddingHorizontal: 28,
  },
  emptyIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  emptyRefreshBtn: {
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 20,
  },
  emptyRefreshBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});
