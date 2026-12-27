import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Linking,
  Modal,
  ScrollView,
  TextInput,
  Image,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFestivalTheme } from '../context/FestivalThemeContext';
import { formatCurrency } from '@ashirwad/utils';
import { deliveryApi } from '@ashirwad/api';
import { Order, DeliveryStatus } from '@ashirwad/types';
import * as SecureStore from 'expo-secure-store';
import { DeliveryJourneyModal } from './DeliveryJourneyModal';
import { DashboardBlockLockModal } from '../components/DashboardBlockLockModal';

const COLORS = {
  navy: '#2563EB',
  navyLight: '#FFF9F2',
  navyBorder: '#F2E5DA',
  saffron: '#FF5C77',
  saffronBright: '#FF5C77',
  saffronSoft: '#FFF1F2',
  amber: '#D97706',
  amberBright: '#F59E0B',
  emerald: '#059669',
  emeraldBright: '#10B981',
  emeraldSoft: '#ECFDF5',
  indigo: '#4F46E5',
  indigoSoft: '#EEF2FF',
  purple: '#7C3AED',
  pink: '#EC4899',
  pinkSoft: '#FDF2F8',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  bg: '#FDF4F5',
  surface: '#FFFFFF',
  surfaceSubtle: '#FFFDFB',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  textMuted: '#94A3B8',
  border: '#F0E6DE',
  borderLight: '#F7F1EC',
};

type FilterKey = 'all' | 'express' | 'cod' | 'prepaid' | 'delivered';
type SortKey = 'smart' | 'amount' | 'stage';

const DELIVERY_STAGES = [
  { key: 'packed', label: 'Packed', icon: 'cube-outline' as const, doneIcon: 'cube' as const },
  { key: 'dispatched', label: 'Dispatched', icon: 'bus-outline' as const, doneIcon: 'bus' as const },
  { key: 'out_for_delivery', label: 'In Transit', icon: 'bicycle-outline' as const, doneIcon: 'bicycle' as const },
  { key: 'delivered', label: 'Delivered', icon: 'checkmark-done-outline' as const, doneIcon: 'checkmark-done' as const },
];

const STATUS_SEQUENCE = ['pending', 'assigned', 'packed', 'dispatched', 'out_for_delivery', 'delivered'];

const STAGE_RANKS: Record<string, number> = {
  pending: -1,
  assigned: -1,
  packed: 0,
  dispatched: 1,
  out_for_delivery: 2,
  delivered: 3,
};

const STATUS_LABEL_MAP: Record<string, string> = {
  pending: 'Pending',
  assigned: 'Assigned',
  packed: 'Packed',
  dispatched: 'Dispatched',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
};

const normalizeDeliveryStatus = (status: string | undefined | null): string => {
  if (!status) return 'pending';
  const normalized = status.toString().toLowerCase().replace(/[-\s]+/g, '_');
  return STATUS_SEQUENCE.includes(normalized) ? normalized : 'pending';
};

const getNextStatusKey = (status: string): string | null => {
  const current = normalizeDeliveryStatus(status);
  if (current === 'pending' || current === 'assigned') return 'packed';
  if (current === 'packed') return 'dispatched';
  if (current === 'dispatched') return 'out_for_delivery';
  if (current === 'out_for_delivery') return 'delivered';
  return null;
};

const getExpectedCodAmount = (order: Order): number => {
  const totalAmount = Number(order.total_amount || 0);
  const walletUsed = Number((order as any).wallet_amount_used || 0);
  const storedRemaining = Number((order as any).remaining_payable_amount ?? 0);
  if (walletUsed > 0 && storedRemaining > 0) {
    return storedRemaining;
  }
  return Math.max(0, totalAmount - walletUsed);
};

const isOrderExpress = (order: Order): boolean => {
  return (order as any).shipping_method === 'express' || Number((order as any).shipping_fee || 0) > 0;
};

const isOrderCod = (order: Order): boolean => {
  return String(order.payment_method || '').toUpperCase() === 'COD';
};

const formatMilestoneTime = (iso?: string | null): string | null => {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return null;
  }
};

export const DeliveryTasksScreen: React.FC<{
  partner: any;
  navigation: any;
  onOpenCashModal: (order: Order) => void;
  onOpenOTPModal: (order: Order) => void;
  onOpenAttendance?: () => void;
  onLogout?: () => void;
  onActiveTasksCountChange?: (count: number) => void;
  refreshTrigger?: number;
}> = ({
  partner,
  navigation,
  onOpenCashModal,
  onOpenOTPModal,
  onOpenAttendance,
  onLogout,
  onActiveTasksCountChange,
  refreshTrigger = 0,
}) => {
  const ft = useFestivalTheme();
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [sortBy, setSortBy] = useState<SortKey>('smart');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const searchInputRef = useRef<TextInput>(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'info' } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  // Modals
  const [journeyOrder, setJourneyOrder] = useState<Order | null>(null);
  const [viewProductsOrder, setViewProductsOrder] = useState<Order | null>(null);
  const [showBlockInfo, setShowBlockInfo] = useState(false);

  // Packing verification checklist
  const [checklistOrderId, setChecklistOrderId] = useState<string | null>(null);
  const [checkedProducts, setCheckedProducts] = useState<string[]>([]);
  const [checklistSubmitting, setChecklistSubmitting] = useState(false);

  const flatListRef = useRef<FlatList>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const partnerId = partner?.id || partner?.delivery_partner_id || '';
  const displayPartnerCode = partner?.delivery_partner_id || (partnerId ? partnerId.slice(0, 12).toUpperCase() : 'PARTNER');
  const [photoUrl, setPhotoUrl] = useState<string | null>(partner?.profile_photo_url || null);

  const showToast = useCallback((text: string, type: 'success' | 'info' = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ text, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (partner?.profile_photo_url) {
      setPhotoUrl(partner.profile_photo_url);
    }
    const pid = partner?.delivery_partner_id || partner?.id;
    if (pid) {
      deliveryApi
        .getProfilePhoto(pid)
        .then((url) => {
          if (url) setPhotoUrl(url);
        })
        .catch(() => {});
    }
  }, [partner?.delivery_partner_id, partner?.id, partner?.profile_photo_url]);

  // Dashboard Blocking State
  const [dashboardBlocked, setDashboardBlocked] = useState(false);
  const [isBlockingEnabled, setIsBlockingEnabled] = useState(true);
  const [blockTime, setBlockTime] = useState('17:30');
  const [formattedBlockTime, setFormattedBlockTime] = useState('5:30 PM');
  const [dashboardLocked, setDashboardLocked] = useState(false);
  const [remainingTime, setRemainingTime] = useState({ hours: 0, minutes: 0, isPassed: false });
  const [todayIstDate, setTodayIstDate] = useState(() => new Date().toISOString().split('T')[0]);

  const getPartnerUuid = useCallback(() => {
    return partner?.id || partnerId || partner?.delivery_partner_id || '';
  }, [partner?.id, partnerId, partner?.delivery_partner_id]);

  const checkDashboardBlocking = useCallback(async () => {
    try {
      const pid = getPartnerUuid();
      const legacyPid = partner?.delivery_partner_id;
      const config = await deliveryApi.getDashboardBlockingConfig();

      const normalizedBlockTime = config.blockTime || '17:30';
      setBlockTime(normalizedBlockTime);
      setFormattedBlockTime(config.formattedBlockTime || '5:30 PM');
      setIsBlockingEnabled(config.isEnabled);
      setTodayIstDate(config.todayIst);
      setRemainingTime(config.remainingTime);

      if (!config.isEnabled) {
        setDashboardBlocked(false);
        setDashboardLocked(false);
        return;
      }

      setDashboardBlocked(config.isBlocked);

      if (config.isBlocked && (pid || legacyPid)) {
        const today = config.todayIst;
        const sanitizeKey = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, '_');
        const keysToCheck = [
          pid ? `db_unlock_${sanitizeKey(pid)}_${sanitizeKey(today)}` : null,
          legacyPid && legacyPid !== pid
            ? `db_unlock_${sanitizeKey(legacyPid)}_${sanitizeKey(today)}`
            : null,
        ].filter(Boolean) as string[];

        for (const sessionKey of keysToCheck) {
          try {
            const stored = await SecureStore.getItemAsync(sessionKey);
            if (stored) {
              const session = JSON.parse(stored);
              if (
                session.today === today &&
                (session.blockTime === normalizedBlockTime ||
                  `${session.blockTime}:00` === config.rawBlockTime)
              ) {
                setDashboardLocked(false);
                setDashboardBlocked(true);
                return;
              }
            }
          } catch {}
        }
      }

      setDashboardLocked(config.isBlocked);
    } catch (err) {
      console.warn('Failed to check dashboard blocking:', err);
    }
  }, [getPartnerUuid, partner?.delivery_partner_id]);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const indiaTime = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
      const curH = indiaTime.getUTCHours();
      const curM = indiaTime.getUTCMinutes();
      const y = indiaTime.getUTCFullYear();
      const mon = String(indiaTime.getUTCMonth() + 1).padStart(2, '0');
      const d = String(indiaTime.getUTCDate()).padStart(2, '0');
      const liveTodayIst = `${y}-${mon}-${d}`;
      if (liveTodayIst !== todayIstDate) {
        setTodayIstDate(liveTodayIst);
      }

      const [bh, bm] = blockTime.split(':').map(Number);
      const currentMins = curH * 60 + curM;
      const blockMins = (bh || 17) * 60 + (bm || 30);
      let diff = blockMins - currentMins;
      let isPassed = false;
      if (diff <= 0) {
        isPassed = true;
        diff += 24 * 60;
      }
      setRemainingTime({
        hours: Math.floor(diff / 60),
        minutes: diff % 60,
        isPassed,
      });

      if (isBlockingEnabled && isPassed && !dashboardLocked) {
        const pid = getPartnerUuid();
        const sanitizeKey = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, '_');
        const sessionKey = `db_unlock_${sanitizeKey(pid)}_${sanitizeKey(liveTodayIst)}`;
        SecureStore.getItemAsync(sessionKey)
          .then((stored) => {
            if (stored) {
              try {
                const session = JSON.parse(stored);
                if (session.today === liveTodayIst && session.blockTime === blockTime) {
                  return;
                }
              } catch {}
            }
            setDashboardLocked(true);
          })
          .catch(() => {
            setDashboardLocked(true);
          });
      }
    }, 10000);

    return () => clearInterval(timer);
  }, [blockTime, isBlockingEnabled, dashboardLocked, getPartnerUuid, todayIstDate]);

  useEffect(() => {
    checkDashboardBlocking();
    const interval = setInterval(checkDashboardBlocking, 15000);
    return () => clearInterval(interval);
  }, [checkDashboardBlocking]);

  const loadData = useCallback(
    async (forceRefresh = false) => {
      if (!partnerId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const [orderList, statsData] = await Promise.all([
          deliveryApi.getAssignedOrders(partnerId, forceRefresh).catch(() => []),
          deliveryApi.getStats(partnerId, forceRefresh).catch(() => ({})),
        ]);
        const safeList = Array.isArray(orderList) ? orderList : [];
        setOrders(safeList);
        setStats(statsData || {});
        setLastSyncedAt(
          new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          })
        );
        const activePendingCount = safeList.filter(
          (o: any) => normalizeDeliveryStatus(o.delivery_status) !== 'delivered'
        ).length;
        onActiveTasksCountChange?.(activePendingCount);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [partnerId, onActiveTasksCountChange]
  );

  useEffect(() => {
    loadData(false);
    const interval = setInterval(() => loadData(true), 25000);
    return () => clearInterval(interval);
  }, [loadData]);

  // Trigger instant refresh when handover OTP modal completes in App.tsx
  useEffect(() => {
    if (refreshTrigger > 0) {
      loadData(true);
      showToast('Handover verified & order marked delivered', 'success');
    }
  }, [refreshTrigger, loadData, showToast]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    loadData(true);
    checkDashboardBlocking();
  };

  const openPackingChecklist = (order: Order) => {
    setChecklistOrderId(order.id);
    setCheckedProducts([]);
  };

  const handleChecklistProductToggle = (productId: string) => {
    setCheckedProducts((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleChecklistSelectAll = (order: Order) => {
    const items = order.items || [];
    const allIds = items.map((prod: any, idx: number) => prod.product_id || `item-${idx}`);
    if (checkedProducts.length === allIds.length) {
      setCheckedProducts([]);
    } else {
      setCheckedProducts(allIds);
    }
  };

  const handleChecklistConfirmAndPack = async (order: Order) => {
    if (checklistSubmitting) return;
    setChecklistSubmitting(true);
    setStatusUpdatingId(order.id);
    try {
      await deliveryApi.updateStatus(order.id, 'packed' as DeliveryStatus, partnerId);
      const nowIso = new Date().toISOString();
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                delivery_status: 'packed' as DeliveryStatus,
                milestones: {
                  ...((o as any).milestones || {}),
                  packed_at: nowIso,
                },
              }
            : o
        )
      );
      setChecklistOrderId(null);
      setCheckedProducts([]);
      showToast('Order verified & marked as Packed', 'success');
      loadData(true);
    } catch (err: any) {
      Alert.alert('Sync Error', 'Failed to mark order as packed: ' + (err?.message || 'Unknown error'));
    } finally {
      setChecklistSubmitting(false);
      setStatusUpdatingId(null);
    }
  };

  const advanceStatus = async (order: Order) => {
    if (statusUpdatingId === order.id) return;
    const currentStatus = normalizeDeliveryStatus(order.delivery_status);
    const nextStatus = getNextStatusKey(currentStatus);

    if (!nextStatus) {
      showToast('This delivery is already completed', 'info');
      return;
    }

    if ((currentStatus === 'pending' || currentStatus === 'assigned') && nextStatus === 'packed') {
      const hasItems = Array.isArray(order.items) && order.items.length > 0;
      if (hasItems) {
        openPackingChecklist(order);
        return;
      }
      // If no line items returned, pack directly
      setStatusUpdatingId(order.id);
      try {
        await deliveryApi.updateStatus(order.id, 'packed' as DeliveryStatus, partnerId);
        showToast('Order marked as Packed', 'success');
        loadData(true);
      } catch (err: any) {
        Alert.alert('Error', 'Failed to update status: ' + (err?.message || 'Unknown error'));
      } finally {
        setStatusUpdatingId(null);
      }
      return;
    }

    if (nextStatus === 'delivered') {
      if (isOrderCod(order)) {
        onOpenCashModal(order);
      } else {
        onOpenOTPModal(order);
      }
      return;
    }

    setStatusUpdatingId(order.id);
    try {
      if (nextStatus === 'out_for_delivery') {
        await deliveryApi.startDelivery(order.id, partnerId);
      } else {
        await deliveryApi.updateStatus(order.id, nextStatus as DeliveryStatus, partnerId);
      }
      const statusLabel = STATUS_LABEL_MAP[nextStatus] || nextStatus;
      const nowIso = new Date().toISOString();
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                delivery_status: nextStatus as DeliveryStatus,
                milestones: {
                  ...((o as any).milestones || {}),
                  [`${nextStatus}_at`]: nowIso,
                },
              }
            : o
        )
      );
      showToast(`${statusLabel} saved to live dispatch`, 'success');
      loadData(true);
    } catch (err: any) {
      Alert.alert(
        'Database Sync Notice',
        'Could not update status in database: ' + (err?.message || 'Network error')
      );
    } finally {
      setStatusUpdatingId(null);
    }
  };

  // Derived metrics
  const pendingOrders = useMemo(
    () => orders.filter((o) => normalizeDeliveryStatus(o.delivery_status) !== 'delivered'),
    [orders]
  );
  const deliveredOrders = useMemo(
    () => orders.filter((o) => normalizeDeliveryStatus(o.delivery_status) === 'delivered'),
    [orders]
  );
  const expressCount = useMemo(
    () => pendingOrders.filter((o) => isOrderExpress(o)).length,
    [pendingOrders]
  );
  const codPendingCount = useMemo(
    () => pendingOrders.filter((o) => isOrderCod(o)).length,
    [pendingOrders]
  );
  const prepaidPendingCount = useMemo(
    () => pendingOrders.filter((o) => !isOrderCod(o)).length,
    [pendingOrders]
  );

  const totalToCollect = useMemo(
    () =>
      pendingOrders
        .filter((o) => isOrderCod(o))
        .reduce((sum, o) => sum + getExpectedCodAmount(o), 0),
    [pendingOrders]
  );

  const codCollected = useMemo(
    () =>
      deliveredOrders
        .filter((o) => isOrderCod(o))
        .reduce(
          (sum, o) => sum + Number((o as any).cod_amount_received ?? getExpectedCodAmount(o)),
          0
        ),
    [deliveredOrders]
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = orders.filter((order) => {
      if (q) {
        const idMatch = (order.id || '').toLowerCase().includes(q);
        const nameMatch = (order.customer_name || '').toLowerCase().includes(q);
        const shopMatch = ((order as any).shop_name || '').toLowerCase().includes(q);
        const phoneMatch = (order.customer_phone || '').toLowerCase().includes(q);
        const addrMatch = ((order as any).delivery_address || '').toLowerCase().includes(q);
        const pinMatch = String((order as any).delivery_pincode || '').toLowerCase().includes(q);
        if (!idMatch && !nameMatch && !shopMatch && !phoneMatch && !addrMatch && !pinMatch) {
          return false;
        }
      }

      const delivered = normalizeDeliveryStatus(order.delivery_status) === 'delivered';
      if (activeFilter === 'delivered') return delivered;
      if (delivered) return false;

      if (activeFilter === 'express') return isOrderExpress(order);
      if (activeFilter === 'cod') return isOrderCod(order);
      if (activeFilter === 'prepaid') return !isOrderCod(order);
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'amount') {
        return Number(b.total_amount || 0) - Number(a.total_amount || 0);
      }
      if (sortBy === 'stage') {
        const rA = STAGE_RANKS[normalizeDeliveryStatus(a.delivery_status)] ?? -1;
        const rB = STAGE_RANKS[normalizeDeliveryStatus(b.delivery_status)] ?? -1;
        return rB - rA;
      }
      // Smart sort: Express first, then furthest stage in transit, then COD
      const expDiff = Number(isOrderExpress(b)) - Number(isOrderExpress(a));
      if (expDiff !== 0) return expDiff;
      const rA = STAGE_RANKS[normalizeDeliveryStatus(a.delivery_status)] ?? -1;
      const rB = STAGE_RANKS[normalizeDeliveryStatus(b.delivery_status)] ?? -1;
      if (rA !== rB) return rB - rA;
      return Number(b.total_amount || 0) - Number(a.total_amount || 0);
    });
  }, [orders, activeFilter, searchQuery, sortBy]);

  const cycleSort = () => {
    setSortBy((prev) => (prev === 'smart' ? 'stage' : prev === 'stage' ? 'amount' : 'smart'));
  };

  const toggleSearch = useCallback(() => {
    setShowSearch((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => {
          searchInputRef.current?.focus();
        }, 80);
      } else {
        setSearchQuery('');
      }
      return next;
    });
  }, []);

  const sortLabel = sortBy === 'smart' ? 'Priority' : sortBy === 'stage' ? 'Stage' : 'Amount';

  const handleCallPhone = async (phoneNumber: string) => {
    if (!phoneNumber) return;
    const url = `tel:${phoneNumber.replace(/\s+/g, '')}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Phone Call', `Customer Number: ${phoneNumber}`);
      }
    } catch {
      Alert.alert('Phone Call', `Customer Number: ${phoneNumber}`);
    }
  };

  const handleSendSms = async (phoneNumber: string) => {
    if (!phoneNumber) return;
    const url = `sms:${phoneNumber.replace(/\s+/g, '')}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('SMS Message', `Customer Number: ${phoneNumber}`);
      }
    } catch {
      Alert.alert('SMS Message', `Customer Number: ${phoneNumber}`);
    }
  };

  // ==================== HEADER (EXECUTIVE COMMAND CONSOLE) ====================
  const completionPct = orders.length > 0 ? Math.round((deliveredOrders.length / orders.length) * 100) : 0;

  const listHeaderElement = useMemo(() => {
    const cutoffStatusColor = !isBlockingEnabled
      ? '#64748B'
      : dashboardLocked
        ? '#DC2626'
        : dashboardBlocked
          ? '#059669'
          : '#92400E';

    const cutoffBgColor = !isBlockingEnabled
      ? '#F1F5F9'
      : dashboardLocked
        ? '#FEE2E2'
        : dashboardBlocked
          ? '#DCFCE7'
          : '#FEF3C7';

    const cutoffBorderColor = !isBlockingEnabled
      ? '#E2E8F0'
      : dashboardLocked
        ? '#FECACA'
        : dashboardBlocked
          ? '#A7F3D0'
          : '#FDE68A';

    const cutoffIconName = !isBlockingEnabled
      ? 'time-outline'
      : dashboardLocked
        ? 'lock-closed'
        : dashboardBlocked
          ? 'lock-open'
          : 'alarm-outline';

    const cutoffText = !isBlockingEnabled
      ? `Cutoff ${blockTime} • Disabled`
      : dashboardLocked
        ? `Cutoff ${blockTime} • Access Locked`
        : dashboardBlocked
          ? `Unlocked • Next cutoff ${blockTime} (${remainingTime.hours}h ${remainingTime.minutes}m)`
          : `Cash cutoff ${blockTime} • ${
              remainingTime.hours > 0
                ? `${remainingTime.hours}h ${remainingTime.minutes}m left`
                : `${remainingTime.minutes}m left`
            }`;

    return (
      <View style={styles.headerContainer}>
        {/* Light Airy Festive Hero Card */}
        <View style={styles.heroPanel}>
          <View style={styles.heroTopRow}>
            <View style={styles.avatarContainer}>
              {photoUrl ? (
                <Image
                  source={{ uri: photoUrl }}
                  style={styles.avatarImage}
                  resizeMode="cover"
                  onError={() => setPhotoUrl(null)}
                />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarFallbackText}>
                    {(partner?.name || 'P').charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={styles.onlineIndicator} />
            </View>

            <View style={styles.identityCol}>
              <Text style={styles.welcomeBackLabel}>Welcome back,</Text>
              <Text style={styles.partnerNameHighlight} numberOfLines={1}>
                {partner?.name || 'Partner'}
              </Text>
              <Text style={styles.partnerCode} numberOfLines={1}>
                {displayPartnerCode}
              </Text>
              <View style={styles.metaRow}>
                <Ionicons name="location-outline" size={12} color="#E11D48" />
                <Text style={styles.partnerArea} numberOfLines={1}>
                  {partner?.assigned_area || 'Assigned Zone'}
                </Text>
              </View>
            </View>

            <View style={styles.heroActionGroup}>
              <TouchableOpacity
                activeOpacity={0.75}
                style={[styles.heroIconBtn, showSearch && styles.heroIconBtnActive]}
                onPress={toggleSearch}
              >
                <Ionicons
                  name={showSearch ? 'close' : 'search'}
                  size={18}
                  color={showSearch ? '#2563EB' : '#334155'}
                />
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.heroIconBtn}
                onPress={handleManualRefresh}
                disabled={refreshing}
              >
                {refreshing ? (
                  <ActivityIndicator size="small" color="#2563EB" />
                ) : (
                  <Ionicons name="refresh" size={18} color="#334155" />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Full-width Cash Cutoff Strip */}
          <View style={styles.heroStatusStrip}>
            <TouchableOpacity
              activeOpacity={0.75}
              style={[
                styles.cutoffChip,
                { backgroundColor: cutoffBgColor, borderColor: cutoffBorderColor },
              ]}
              onPress={() => {
                if (dashboardLocked) {
                  setDashboardLocked(true);
                } else {
                  setShowBlockInfo(true);
                  checkDashboardBlocking();
                }
              }}
            >
              <Ionicons name={cutoffIconName as any} size={14} color={cutoffStatusColor} />
              <Text style={[styles.cutoffChipText, { color: cutoffStatusColor }]} numberOfLines={1}>
                {cutoffText}
              </Text>
            </TouchableOpacity>
          </View>

          {/* 2x2 Pastel KPI Cards matching the website screenshot */}
          <View style={styles.heroKpiRow2}>
            <View style={styles.heroKpiCard}>
              <View style={styles.heroKpiHeader}>
                <View style={[styles.kpiIconSquare, { backgroundColor: '#4F46E5' }]}>
                  <Ionicons name="hourglass-outline" size={15} color="#FFFFFF" />
                </View>
                <Text style={[styles.heroKpiLabel, { color: '#4F46E5' }]}>LIVE STATUS</Text>
              </View>
              <Text style={styles.kpiCardTitle}>Pending Deliveries</Text>
              <Text style={styles.heroKpiValue}>{pendingOrders.length}</Text>
              <Text style={styles.heroKpiFooter}>
                Total Assigned: {orders.length}{lastSyncedAt ? ` • ${lastSyncedAt}` : ''}
              </Text>
            </View>

            <View style={styles.heroKpiCard}>
              <View style={styles.heroKpiHeader}>
                <View style={[styles.kpiIconSquare, { backgroundColor: '#EC4899' }]}>
                  <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                </View>
                <Text style={[styles.heroKpiLabel, { color: '#EC4899' }]}>PERFORMANCE</Text>
              </View>
              <Text style={styles.kpiCardTitle}>Delivered Today</Text>
              <Text style={styles.heroKpiValue}>{deliveredOrders.length}</Text>
              <Text style={styles.heroKpiFooter}>{completionPct}% route completed</Text>
            </View>
          </View>

          <View style={[styles.heroKpiRow2, { marginTop: 10 }]}>
            <View style={styles.heroKpiCard}>
              <View style={styles.heroKpiHeader}>
                <View style={[styles.kpiIconSquare, { backgroundColor: '#F59E0B' }]}>
                  <Ionicons name="wallet-outline" size={15} color="#FFFFFF" />
                </View>
                <Text style={[styles.heroKpiLabel, { color: '#D97706' }]}>FINANCE</Text>
              </View>
              <Text style={styles.kpiCardTitle}>To Collect (COD)</Text>
              <Text style={[styles.heroKpiValue, { fontSize: 19 }]} numberOfLines={1}>
                {formatCurrency(totalToCollect)}
              </Text>
              <Text style={styles.heroKpiFooter}>
                {codPendingCount} active COD {codPendingCount === 1 ? 'order' : 'orders'}
              </Text>
            </View>

            <View style={styles.heroKpiCard}>
              <View style={styles.heroKpiHeader}>
                <View style={[styles.kpiIconSquare, { backgroundColor: '#059669' }]}>
                  <Ionicons name="cash-outline" size={15} color="#FFFFFF" />
                </View>
                <Text style={[styles.heroKpiLabel, { color: '#059669' }]}>FINANCE</Text>
              </View>
              <Text style={styles.kpiCardTitle}>COD Collected</Text>
              <Text style={[styles.heroKpiValue, { fontSize: 19, color: '#059669' }]} numberOfLines={1}>
                {formatCurrency(codCollected)}
              </Text>
              <Text style={styles.heroKpiFooter}>Cutoff: {formattedBlockTime}</Text>
            </View>
          </View>
        </View>

        {/* Collapsible Search Bar (revealed when tapping search icon in header) */}
        {showSearch && (
          <View style={styles.searchSortRow}>
            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={18} color="#2563EB" />
              <TextInput
                ref={searchInputRef}
                placeholder="Search order #, customer, phone, PIN..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={styles.searchInput}
                returnKeyType="search"
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close-circle" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity activeOpacity={0.75} style={styles.sortBtn} onPress={cycleSort}>
              <Ionicons name="swap-vertical" size={15} color={COLORS.navy} />
              <Text style={styles.sortBtnText}>{sortLabel}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(
            [
              { key: 'all', label: `All Active`, count: pendingOrders.length },
              { key: 'express', label: `Priority`, count: expressCount },
              { key: 'cod', label: `Cash COD`, count: codPendingCount },
              { key: 'prepaid', label: `Prepaid`, count: prepaidPendingCount },
              { key: 'delivered', label: `Completed`, count: deliveredOrders.length },
            ] as { key: FilterKey; label: string; count: number }[]
          ).map((tab) => {
            const selected = activeFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.75}
                onPress={() => setActiveFilter(tab.key)}
                style={[styles.filterPill, selected && styles.filterPillActive]}
              >
                <Text style={[styles.filterPillText, selected && styles.filterPillTextActive]}>
                  {tab.label}
                </Text>
                <View style={[styles.filterCountBadge, selected && styles.filterCountBadgeActive]}>
                  <Text style={[styles.filterCountText, selected && styles.filterCountTextActive]}>
                    {tab.count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
          {!showSearch && (
            <TouchableOpacity activeOpacity={0.75} style={styles.sortPill} onPress={cycleSort}>
              <Ionicons name="swap-vertical" size={13} color={COLORS.navy} />
              <Text style={styles.sortBtnText}>{sortLabel}</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

        {/* Section Header */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>
            {activeFilter === 'delivered' ? 'Completed Deliveries' : 'Assigned Dispatch Queue'}
          </Text>
          <Text style={styles.sectionCount}>
            {filteredOrders.length} {filteredOrders.length === 1 ? 'order' : 'orders'}
          </Text>
        </View>
      </View>
    );
  }, [
    isBlockingEnabled,
    dashboardLocked,
    dashboardBlocked,
    blockTime,
    formattedBlockTime,
    remainingTime,
    photoUrl,
    partner?.name,
    partner?.assigned_area,
    displayPartnerCode,
    refreshing,
    onLogout,
    onOpenAttendance,
    pendingOrders.length,
    orders.length,
    completionPct,
    lastSyncedAt,
    codCollected,
    totalToCollect,
    activeFilter,
    expressCount,
    codPendingCount,
    prepaidPendingCount,
    deliveredOrders.length,
    searchQuery,
    showSearch,
    toggleSearch,
    sortLabel,
    filteredOrders.length,
    checkDashboardBlocking,
  ]);

  // ==================== ORDER CARD ====================
  const renderOrderItem = ({ item }: { item: Order }) => {
    const cod = isOrderCod(item);
    const express = isOrderExpress(item);
    const status = normalizeDeliveryStatus(item.delivery_status);
    const isDelivered = status === 'delivered';
    const isUpdating = statusUpdatingId === item.id;

    const customerName = item.customer_name || (item as any).users?.full_name || 'Customer';
    const shopName = (item as any).shop_name || '';
    const customerPhone = item.customer_phone || (item as any).users?.phone || '';
    const itemsCount = item.items?.length || 0;
    const expectedCod = getExpectedCodAmount(item);
    const walletUsed = Number((item as any).wallet_amount_used || 0);
    const codReceived = Number((item as any).cod_amount_received || 0);

    const locationMeta = [
      (item as any).delivery_pincode ? `PIN ${(item as any).delivery_pincode}` : '',
      (item as any).delivery_district,
      (item as any).delivery_state,
    ]
      .filter(Boolean)
      .join(' • ');

    const currentRank = STAGE_RANKS[status] ?? -1;
    const milestoneRank = Math.max(0, currentRank);
    const nextStatus = getNextStatusKey(status);
    const isPackingPhase = (status === 'pending' || status === 'assigned') && nextStatus === 'packed';
    const isFinalAction = nextStatus === 'delivered';

    let actionLabel = '';
    let actionIcon: keyof typeof Ionicons.glyphMap = 'arrow-forward-circle';
    let actionBg = COLORS.navy;

    if (isPackingPhase) {
      actionLabel = itemsCount > 0 ? 'Verify Items & Pack' : 'Mark Order Packed';
      actionIcon = 'checkbox-outline';
      actionBg = COLORS.amber;
    } else if (nextStatus === 'dispatched') {
      actionLabel = 'Mark as Dispatched';
      actionIcon = 'bus-outline';
      actionBg = COLORS.saffron;
    } else if (nextStatus === 'out_for_delivery') {
      actionLabel = 'Start Out for Delivery';
      actionIcon = 'bicycle-outline';
      actionBg = COLORS.purple;
    } else if (isFinalAction) {
      actionLabel = cod ? 'Collect Cash & Handover' : 'Verify OTP & Handover';
      actionIcon = cod ? 'cash-outline' : 'shield-checkmark-outline';
      actionBg = COLORS.emerald;
    }

    const accentColor = isDelivered ? COLORS.emeraldBright : express ? COLORS.amberBright : COLORS.indigo;

    return (
      <View style={styles.orderCard}>
        {/* Top Accent Strip */}
        <View style={[styles.cardAccentBar, { backgroundColor: accentColor }]} />

        <View style={styles.cardBody}>
          {/* Top Metadata Row */}
          <View style={styles.cardTopRow}>
            <View style={styles.cardTopLeft}>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setViewProductsOrder(item)}
                style={styles.orderIdPill}
              >
                <Text style={styles.orderIdText}>#{item.id.slice(0, 8).toUpperCase()}</Text>
              </TouchableOpacity>

              {express ? (
                <View style={styles.expressBadge}>
                  <Ionicons name="flash" size={10} color="#92400E" />
                  <Text style={styles.expressBadgeText}>EXPRESS</Text>
                </View>
              ) : (
                <View style={styles.standardBadge}>
                  <Text style={styles.standardBadgeText}>STANDARD</Text>
                </View>
              )}
            </View>

            <View style={[styles.paymentBadge, cod ? styles.paymentCod : styles.paymentPrepaid]}>
              <Ionicons
                name={cod ? 'cash-outline' : 'checkmark-circle'}
                size={12}
                color={cod ? COLORS.danger : COLORS.emerald}
              />
              <Text style={[styles.paymentBadgeText, { color: cod ? COLORS.danger : COLORS.emerald }]}>
                {cod ? 'COD' : 'PREPAID'}
              </Text>
            </View>
          </View>

          {/* Customer & Destination Block */}
          <View style={styles.destinationBox}>
            <View style={styles.customerRow}>
              <View style={styles.customerAvatarMini}>
                <Ionicons name="storefront-outline" size={16} color={COLORS.navy} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.customerName} numberOfLines={1}>
                  {customerName}
                </Text>
                {shopName ? (
                  <Text style={styles.shopName} numberOfLines={1}>
                    {shopName}
                  </Text>
                ) : null}
              </View>
              <View style={styles.statusTag}>
                <Text style={styles.statusTagText}>{STATUS_LABEL_MAP[status] || status}</Text>
              </View>
            </View>

            <View style={styles.addressRow}>
              <Ionicons name="location-outline" size={14} color={COLORS.saffron} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.addressText}>
                  {(item as any).delivery_address || 'Address on file with depot'}
                </Text>
                {locationMeta ? <Text style={styles.locationMeta}>{locationMeta}</Text> : null}
                {(() => {
                  const pinLat = Number((item as any).delivery_latitude ?? (item as any).shipping_address?.latitude ?? (item as any).addresses?.[0]?.latitude);
                  const pinLng = Number((item as any).delivery_longitude ?? (item as any).shipping_address?.longitude ?? (item as any).addresses?.[0]?.longitude);
                  if (!Number.isFinite(pinLat) || !Number.isFinite(pinLng) || pinLat === 0 || pinLng === 0) return null;
                  return (
                    <Text style={{ fontSize: 10.5, fontWeight: '700', color: COLORS.emerald, marginTop: 3 }}>
                      📌 Exact Doorstep Pin: {pinLat.toFixed(5)}, {pinLng.toFixed(5)}
                    </Text>
                  );
                })()}
              </View>
            </View>
          </View>

          {/* Quick Actions Bar */}
          <View style={styles.quickActionsBar}>
            {customerPhone ? (
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.quickActionBtn}
                onPress={() => handleCallPhone(customerPhone)}
              >
                <Ionicons name="call-outline" size={15} color={COLORS.textPrimary} />
                <Text style={styles.quickActionText}>Call</Text>
              </TouchableOpacity>
            ) : null}

            {customerPhone ? (
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.quickActionBtn}
                onPress={() => handleSendSms(customerPhone)}
              >
                <Ionicons name="chatbubble-outline" size={15} color={COLORS.textPrimary} />
                <Text style={styles.quickActionText}>SMS</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              activeOpacity={0.7}
              style={[styles.quickActionBtn, styles.quickActionNav]}
              onPress={() => navigation.navigate('Route', { order: item })}
            >
              <Ionicons name="navigate-outline" size={15} color={COLORS.indigo} />
              <Text style={[styles.quickActionText, { color: COLORS.indigo }]}>Route</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.quickActionBtn}
              onPress={() => setViewProductsOrder(item)}
            >
              <Ionicons name="receipt-outline" size={15} color={COLORS.textPrimary} />
              <Text style={styles.quickActionText}>{itemsCount} Items</Text>
            </TouchableOpacity>
          </View>

          {/* Financial Summary Row */}
          <View style={styles.financeRow}>
            <View>
              <Text style={styles.financeLabel}>ORDER VALUE</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={styles.financeAmount}>{formatCurrency(item.total_amount)}</Text>
                {walletUsed > 0 && (
                  <Text style={styles.walletChipText}>Wallet -{formatCurrency(walletUsed)}</Text>
                )}
              </View>
            </View>

            {cod && !isDelivered && (
              <View style={styles.codDueBox}>
                <Text style={styles.codDueLabel}>COLLECT CASH</Text>
                <Text style={styles.codDueValue}>{formatCurrency(expectedCod)}</Text>
              </View>
            )}

            {cod && isDelivered && (
              <View style={styles.codDoneBox}>
                <Text style={styles.codDoneLabel}>CASH RECEIVED</Text>
                <Text style={styles.codDoneValue}>
                  {formatCurrency(codReceived || expectedCod)}
                </Text>
              </View>
            )}

            {!cod && (
              <View style={styles.prepaidOkBox}>
                <Ionicons name="shield-checkmark" size={13} color={COLORS.emerald} />
                <Text style={styles.prepaidOkText}>Paid Online</Text>
              </View>
            )}
          </View>

          {/* 4-Stage Milestone Stepper */}
          <View style={styles.stepperBox}>
            <View style={styles.stepperHeader}>
              <Text style={styles.stepperTitle}>DELIVERY PROGRESS</Text>
              <Text style={styles.stepperCount}>
                {isDelivered ? '4 / 4 Complete' : currentRank < 0 ? 'Awaiting Pack' : `Stage ${milestoneRank + 1} / 4`}
              </Text>
            </View>

            <View style={styles.stepperTrackWrap}>
              <View style={styles.stepperBgLine}>
                <View
                  style={[
                    styles.stepperActiveLine,
                    {
                      width: isDelivered
                        ? '100%'
                        : currentRank < 0
                          ? '0%'
                          : `${Math.max(0, Math.min(100, (milestoneRank / 3) * 100))}%`,
                    },
                  ]}
                />
              </View>

              <View style={styles.stepperNodes}>
                {DELIVERY_STAGES.map((st, idx) => {
                  const isCompleted = isDelivered || idx < currentRank;
                  const isCurrent = !isDelivered && idx === currentRank;

                  const m = (item as any).milestones;
                  const milestoneIso =
                    st.key === 'packed'
                      ? m?.packed_at
                      : st.key === 'dispatched'
                        ? m?.dispatched_at
                        : st.key === 'out_for_delivery'
                          ? m?.out_for_delivery_at
                          : m?.delivered_at;
                  const reachedTime = formatMilestoneTime(milestoneIso);

                  const iconColor = isCompleted
                    ? COLORS.emerald
                    : isCurrent
                      ? COLORS.saffron
                      : '#94A3B8';

                  return (
                    <View key={st.key} style={styles.stepNodeCol}>
                      <View
                        style={[
                          styles.stepCircle,
                          isCompleted && styles.stepCircleDone,
                          isCurrent && styles.stepCircleActive,
                        ]}
                      >
                        <Ionicons
                          name={isCompleted ? st.doneIcon : st.icon}
                          size={16}
                          color={iconColor}
                        />
                      </View>
                      <Text
                        style={[
                          styles.stepLabel,
                          isCompleted && styles.stepLabelDone,
                          isCurrent && styles.stepLabelActive,
                        ]}
                        numberOfLines={1}
                      >
                        {st.label}
                      </Text>
                      <Text style={styles.stepTime} numberOfLines={1}>
                        {reachedTime || (isCompleted ? 'Done' : isCurrent ? 'Active' : '—')}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Footer Action Row */}
          <View style={styles.cardFooterRow}>
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.logsBtn}
              onPress={() => setJourneyOrder(item)}
            >
              <Ionicons name="time-outline" size={16} color={COLORS.textSecondary} />
              <Text style={styles.logsBtnText}>Logs</Text>
            </TouchableOpacity>

            {!isDelivered && nextStatus ? (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => advanceStatus(item)}
                disabled={isUpdating}
                style={[styles.primaryCta, { backgroundColor: actionBg }, isUpdating && { opacity: 0.7 }]}
              >
                {isUpdating ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name={actionIcon} size={17} color="#FFFFFF" />
                    <Text style={styles.primaryCtaText}>{actionLabel}</Text>
                  </>
                )}
              </TouchableOpacity>
            ) : (
              <View style={styles.completedPill}>
                <Ionicons name="checkmark-done-circle" size={18} color={COLORS.emerald} />
                <Text style={styles.completedPillText}>Handover Completed</Text>
              </View>
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: ft.bg }]}>
      {loading ? (
        <View style={styles.loadingWrap}>
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color={COLORS.saffron} />
            <Text style={styles.loadingTitle}>Syncing Dispatch Console</Text>
            <Text style={styles.loadingSub}>Fetching live orders, routes & COD balances...</Text>
          </View>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={filteredOrders}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={listHeaderElement}
          renderItem={renderOrderItem}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={5}
          maxToRenderPerBatch={6}
          windowSize={7}
          updateCellsBatchingPeriod={40}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleManualRefresh}
              tintColor={COLORS.saffron}
              colors={[COLORS.saffron]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Ionicons
                  name={searchQuery ? 'search-outline' : 'cube-outline'}
                  size={28}
                  color="#64748B"
                />
              </View>
              <Text style={styles.emptyTitle}>
                {searchQuery ? 'No matching orders found' : 'No deliveries in this queue'}
              </Text>
              <Text style={styles.emptySub}>
                {searchQuery
                  ? 'Try searching by customer name, phone number, PIN code, or order ID.'
                  : 'New assigned deliveries will appear here automatically. Pull down to refresh.'}
              </Text>
              {(searchQuery || activeFilter !== 'all') && (
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.emptyResetBtn}
                  onPress={() => {
                    setSearchQuery('');
                    setActiveFilter('all');
                  }}
                >
                  <Text style={styles.emptyResetText}>Reset Filters</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}

      {/* Delivery Journey Audit Modal */}
      <DeliveryJourneyModal
        visible={journeyOrder !== null}
        order={journeyOrder}
        onClose={() => setJourneyOrder(null)}
      />

      {/* Order Items Manifest Modal */}
      <Modal
        visible={viewProductsOrder !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setViewProductsOrder(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Order Manifest</Text>
                <Text style={styles.modalSubtitle}>
                  #{viewProductsOrder?.id.slice(0, 8).toUpperCase()} • {viewProductsOrder?.customer_name || 'Customer'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setViewProductsOrder(null)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 340, marginVertical: 12 }} showsVerticalScrollIndicator={false}>
              {viewProductsOrder?.items && viewProductsOrder.items.length > 0 ? (
                viewProductsOrder.items.map((prod: any, idx: number) => (
                  <View key={idx} style={styles.manifestRow}>
                    <View style={styles.manifestIndex}>
                      <Text style={styles.manifestIndexText}>{idx + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.manifestProdName}>
                        {prod.product_name || prod.name || 'Product Item'}
                      </Text>
                      <Text style={styles.manifestProdMeta}>
                        Unit: {formatCurrency(prod.unit_price || prod.price || 0)}
                      </Text>
                    </View>
                    <View style={styles.manifestQtyBadge}>
                      <Text style={styles.manifestQtyText}>x{prod.quantity || 1}</Text>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.manifestRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.manifestProdName}>Sealed Distribution Package</Text>
                    <Text style={styles.manifestProdMeta}>
                      Total: {formatCurrency(viewProductsOrder?.total_amount)}
                    </Text>
                  </View>
                  <View style={styles.manifestQtyBadge}>
                    <Text style={styles.manifestQtyText}>x1</Text>
                  </View>
                </View>
              )}
            </ScrollView>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setViewProductsOrder(null)}
              style={styles.modalPrimaryBtn}
            >
              <Text style={styles.modalPrimaryBtnText}>Close Manifest</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Settlement Cutoff Policy Modal */}
      <Modal
        visible={showBlockInfo}
        transparent
        animationType="fade"
        onRequestClose={() => setShowBlockInfo(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View
              style={[
                styles.policyIconCircle,
                {
                  backgroundColor: dashboardBlocked && !dashboardLocked ? '#ECFDF5' : '#FEF3C7',
                },
              ]}
            >
              <Ionicons
                name={dashboardBlocked && !dashboardLocked ? 'lock-open' : 'alarm'}
                size={26}
                color={dashboardBlocked && !dashboardLocked ? COLORS.emerald : COLORS.amber}
              />
            </View>
            <Text style={[styles.modalTitle, { textAlign: 'center' }]}>
              {dashboardBlocked && !dashboardLocked
                ? 'Dashboard Unlocked for Today'
                : 'Daily Settlement Cutoff'}
            </Text>
            <Text style={styles.policyDesc}>
              {dashboardBlocked && !dashboardLocked
                ? `Access key verified for today. Your dispatch console remains active until tomorrow's ${blockTime} (${formattedBlockTime}) cutoff.`
                : `All physical COD cash must be settled at the depot before ${blockTime} (${formattedBlockTime}) IST each day.`}
            </Text>
            <View style={styles.policyCountdownBox}>
              <Text style={styles.policyCountdownLabel}>
                {dashboardBlocked && !dashboardLocked ? 'ACTIVE UNTIL NEXT CUTOFF' : 'TIME REMAINING'}
              </Text>
              <Text
                style={[
                  styles.policyCountdownVal,
                  dashboardBlocked && !dashboardLocked && { color: COLORS.emerald },
                ]}
              >
                {remainingTime.hours}h {remainingTime.minutes}m
              </Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setShowBlockInfo(false)}
              style={styles.modalPrimaryBtn}
            >
              <Text style={styles.modalPrimaryBtnText}>Got It</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Full-screen Dashboard Lock Modal */}
      <DashboardBlockLockModal
        isBlocked={dashboardLocked}
        blockTime={blockTime}
        partnerId={getPartnerUuid()}
        partnerCode={partner?.delivery_partner_id}
        unsettledAmount={codCollected}
        todayIst={todayIstDate}
        onRefreshStatus={checkDashboardBlocking}
        onUnlock={() => {
          setDashboardLocked(false);
          setDashboardBlocked(true);
        }}
      />

      {/* Packing Verification Checklist Modal */}
      <Modal
        visible={checklistOrderId !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!checklistSubmitting) {
            setChecklistOrderId(null);
          }
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {(() => {
              const checklistOrder = orders.find((o) => o.id === checklistOrderId);
              if (!checklistOrder) return null;
              const productItems = checklistOrder.items || [];
              const allChecked =
                productItems.length > 0 && checkedProducts.length === productItems.length;

              return (
                <>
                  <View style={styles.modalHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modalTitle}>Packing Verification</Text>
                      <Text style={styles.modalSubtitle}>
                        Order #{checklistOrder.id.slice(0, 8).toUpperCase()} • Check all items to pack
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        if (!checklistSubmitting) {
                          setChecklistOrderId(null);
                          setCheckedProducts([]);
                        }
                      }}
                      style={styles.modalCloseBtn}
                    >
                      <Ionicons name="close" size={18} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  </View>

                  {productItems.length > 0 && (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => handleChecklistSelectAll(checklistOrder)}
                      style={styles.selectAllBtn}
                    >
                      <Ionicons
                        name={allChecked ? 'checkbox' : 'square-outline'}
                        size={17}
                        color={allChecked ? COLORS.emerald : COLORS.textSecondary}
                      />
                      <Text style={styles.selectAllText}>
                        {allChecked ? 'Uncheck All Items' : `Verify All ${productItems.length} Items`}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <ScrollView style={{ maxHeight: 320, marginVertical: 10 }} showsVerticalScrollIndicator={false}>
                    {productItems.map((prod: any, idx: number) => {
                      const prodId = prod.product_id || `item-${idx}`;
                      const isChecked = checkedProducts.includes(prodId);
                      return (
                        <TouchableOpacity
                          key={prodId}
                          activeOpacity={0.75}
                          style={[styles.checkRow, isChecked && styles.checkRowActive]}
                          onPress={() => handleChecklistProductToggle(prodId)}
                        >
                          <View style={[styles.checkboxBox, isChecked && styles.checkboxBoxActive]}>
                            {isChecked && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.checkProdName}>
                              {prod.product_name || prod.name || 'Product'}
                            </Text>
                            <Text style={styles.checkProdMeta}>
                              Qty: {prod.quantity || 1} • {formatCurrency(prod.unit_price || prod.price || 0)}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.checkFooter}>
                    <Text style={styles.checkProgressText}>
                      {checkedProducts.length} of {productItems.length} items verified
                    </Text>
                    <View style={styles.checkBtnRow}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        style={styles.checkCancelBtn}
                        disabled={checklistSubmitting}
                        onPress={() => {
                          setChecklistOrderId(null);
                          setCheckedProducts([]);
                        }}
                      >
                        <Text style={styles.checkCancelText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        style={[
                          styles.checkConfirmBtn,
                          (!allChecked || checklistSubmitting) && styles.checkConfirmDisabled,
                        ]}
                        disabled={!allChecked || checklistSubmitting}
                        onPress={() => handleChecklistConfirmAndPack(checklistOrder)}
                      >
                        {checklistSubmitting ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <Ionicons name="checkmark-done" size={16} color="#FFFFFF" />
                            <Text style={styles.checkConfirmText}>
                              {allChecked ? 'Verify & Mark Packed' : `Check All (${productItems.length})`}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* Toast Notification */}
      {toast && (
        <View
          style={[
            styles.toastBar,
            { backgroundColor: toast.type === 'success' ? COLORS.navy : '#334155' },
          ]}
        >
          <Ionicons
            name={toast.type === 'success' ? 'checkmark-circle' : 'information-circle'}
            size={18}
            color={toast.type === 'success' ? '#34D399' : '#60A5FA'}
          />
          <Text style={styles.toastText}>{toast.text}</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  listContent: {
    paddingBottom: 110,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingCard: {
    backgroundColor: COLORS.surface,
    paddingVertical: 28,
    paddingHorizontal: 32,
    borderRadius: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  loadingTitle: {
    marginTop: 14,
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  loadingSub: {
    marginTop: 4,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  // ==================== HERO PANEL (LIGHT PASTEL WEBSITE STYLE) ====================
  headerContainer: {
    marginBottom: 4,
  },
  heroPanel: {
    backgroundColor: '#FFF9F2',
    marginHorizontal: 14,
    marginTop: 10,
    padding: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#F3E5D8',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  heroPortalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    alignSelf: 'flex-start',
    backgroundColor: '#FFF1F2',
    paddingVertical: 3.5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  heroPortalDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E11D48',
  },
  heroPortalText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#BE123C',
    letterSpacing: 0.7,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  avatarContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    position: 'relative',
    shadowColor: '#FF5C77',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
    backgroundColor: '#FF5C77',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFF9F2',
  },
  identityCol: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  welcomeBackLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    lineHeight: 15,
  },
  partnerNameHighlight: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FF5C77',
    letterSpacing: -0.3,
    lineHeight: 24,
  },
  partnerName: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  partnerCode: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '700',
  },
  metaSep: {
    fontSize: 11,
    color: '#CBD5E1',
  },
  partnerArea: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
    flexShrink: 1,
  },
  heroActionGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  heroIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIconBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  heroLogoutBtn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  heroStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 12,
    marginBottom: 14,
  },
  cutoffChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  cutoffChipText: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  dutyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  dutyDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#FFFFFF',
  },
  dutyPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroKpiRow2: {
    flexDirection: 'row',
    gap: 10,
  },
  heroKpiGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  heroKpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: '#F3EAE2',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  heroKpiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  kpiIconSquare: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiCardTitle: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 2,
  },
  heroKpiLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroKpiValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  heroKpiValue: {
    fontSize: 23,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  heroKpiSub: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  heroProgressTrack: {
    height: 5,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 9,
    marginBottom: 6,
  },
  heroProgressFill: {
    height: '100%',
    backgroundColor: '#2563EB',
    borderRadius: 3,
  },
  codPendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 4,
  },
  codPendingLabel: {
    fontSize: 10.5,
    color: '#64748B',
    fontWeight: '600',
  },
  codPendingVal: {
    fontSize: 11.5,
    color: '#D97706',
    fontWeight: '800',
  },
  heroKpiFooter: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: 3,
  },
  // ==================== QUICK STATS RIBBON ====================
  quickStatsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    marginTop: 14,
  },
  quickStatCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 11,
    borderWidth: 1.2,
    borderColor: COLORS.border,
  },
  quickStatCardActiveAmber: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  quickStatCardActiveRed: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  quickStatCardActiveGreen: {
    borderColor: '#10B981',
    backgroundColor: '#ECFDF5',
  },
  quickStatIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickStatValue: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  quickStatLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  // ==================== SEARCH & FILTERS ====================
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 14,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sortBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.navy,
  },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  filterRow: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingVertical: 7,
    paddingLeft: 12,
    paddingRight: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  filterCountBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  filterCountBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  filterCountText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  filterCountTextActive: {
    color: '#FFFFFF',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.1,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  // ==================== ORDER CARD ====================
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    marginHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  cardAccentBar: {
    height: 4,
    width: '100%',
  },
  cardBody: {
    padding: 15,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orderIdPill: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 9,
  },
  orderIdText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.navy,
    letterSpacing: 0.3,
  },
  expressBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    paddingVertical: 4,
    paddingHorizontal: 7,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  expressBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#92400E',
    letterSpacing: 0.4,
  },
  standardBadge: {
    backgroundColor: COLORS.borderLight,
    paddingVertical: 4,
    paddingHorizontal: 7,
    borderRadius: 7,
  },
  standardBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  paymentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  paymentCod: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECACA',
  },
  paymentPrepaid: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: '#A7F3D0',
  },
  paymentBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  destinationBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginBottom: 12,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 9,
  },
  customerAvatarMini: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  shopName: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontWeight: '600',
    marginTop: 1,
  },
  statusTag: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 7,
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  statusTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  addressRow: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  addressText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    fontWeight: '500',
    lineHeight: 17,
  },
  locationMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 3,
  },
  quickActionsBar: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 12,
  },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 8,
  },
  quickActionNav: {
    backgroundColor: COLORS.indigoSoft,
    borderColor: '#C7D2FE',
  },
  quickActionText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  financeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    marginBottom: 12,
  },
  financeLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  financeAmount: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.textPrimary,
    marginTop: 1,
  },
  walletChipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.emerald,
  },
  codDueBox: {
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingVertical: 5,
    paddingHorizontal: 10,
    alignItems: 'flex-end',
  },
  codDueLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#991B1B',
    letterSpacing: 0.4,
  },
  codDueValue: {
    fontSize: 13.5,
    fontWeight: '900',
    color: COLORS.danger,
  },
  codDoneBox: {
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingVertical: 5,
    paddingHorizontal: 10,
    alignItems: 'flex-end',
  },
  codDoneLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#065F46',
    letterSpacing: 0.4,
  },
  codDoneValue: {
    fontSize: 13.5,
    fontWeight: '900',
    color: COLORS.emerald,
  },
  prepaidOkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.emeraldSoft,
    borderRadius: 9,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  prepaidOkText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  // ==================== MILESTONE STEPPER ====================
  stepperBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginBottom: 12,
  },
  stepperHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  stepperTitle: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.textSecondary,
    letterSpacing: 0.6,
  },
  stepperCount: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  stepperTrackWrap: {
    position: 'relative',
  },
  stepperBgLine: {
    position: 'absolute',
    top: 17,
    left: '13%',
    right: '13%',
    height: 2.5,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
  },
  stepperActiveLine: {
    height: '100%',
    backgroundColor: COLORS.emeraldBright,
    borderRadius: 2,
  },
  stepperNodes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stepNodeCol: {
    flex: 1,
    alignItems: 'center',
  },
  stepCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
  },
  stepCircleActive: {
    borderColor: COLORS.saffron,
    borderWidth: 2,
    backgroundColor: COLORS.saffronSoft,
  },
  stepCircleDone: {
    borderColor: COLORS.emeraldBright,
    borderWidth: 2,
    backgroundColor: COLORS.emeraldSoft,
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  stepLabelActive: {
    color: COLORS.saffron,
    fontWeight: '800',
  },
  stepLabelDone: {
    color: COLORS.emerald,
    fontWeight: '800',
  },
  stepTime: {
    fontSize: 8.5,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 1,
  },
  // ==================== CARD FOOTER ====================
  cardFooterRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  logsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  logsBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  primaryCta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 13,
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  completedPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 13,
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  completedPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  // ==================== EMPTY STATE ====================
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 5,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyResetBtn: {
    marginTop: 14,
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: COLORS.navy,
  },
  emptyResetText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  // ==================== MODALS ====================
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 19, 43, 0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  modalSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    fontWeight: '500',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manifestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  manifestIndex: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manifestIndexText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  manifestProdName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  manifestProdMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  manifestQtyBadge: {
    backgroundColor: COLORS.indigoSoft,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 8,
  },
  manifestQtyText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.indigo,
  },
  modalPrimaryBtn: {
    backgroundColor: COLORS.navy,
    paddingVertical: 14,
    borderRadius: 13,
    alignItems: 'center',
  },
  modalPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  policyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  policyDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginVertical: 10,
  },
  policyCountdownBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    marginVertical: 10,
    marginBottom: 16,
  },
  policyCountdownLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  policyCountdownVal: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.amber,
    marginTop: 3,
  },
  // ==================== CHECKLIST ====================
  selectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 4,
  },
  selectAllText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  checkRowActive: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: COLORS.emeraldBright,
  },
  checkboxBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxActive: {
    backgroundColor: COLORS.emeraldBright,
    borderColor: COLORS.emeraldBright,
  },
  checkProdName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  checkProdMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  checkFooter: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    paddingTop: 12,
    gap: 10,
  },
  checkProgressText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  checkBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  checkCancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  checkCancelText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  checkConfirmBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: COLORS.emerald,
  },
  checkConfirmDisabled: {
    backgroundColor: '#94A3B8',
  },
  checkConfirmText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  // ==================== TOAST ====================
  toastBar: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 92 : 84,
    left: 16,
    right: 16,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 8,
  },
  toastText: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
});
