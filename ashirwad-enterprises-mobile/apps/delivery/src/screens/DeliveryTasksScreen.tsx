import React, { useEffect, useState, useMemo, useRef } from 'react';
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
import { formatCurrency } from '@ashirwad/utils';
import { deliveryApi } from '@ashirwad/api';
import { Order, DeliveryStatus } from '@ashirwad/types';
import * as SecureStore from 'expo-secure-store';
import { DeliveryJourneyModal } from './DeliveryJourneyModal';
import { DashboardBlockLockModal } from '../components/DashboardBlockLockModal';

const FESTIVAL_COLORS = {
  saffron: '#FF6B00',
  saffronDark: '#EA580C',
  saffronLight: '#FFF7ED',
  goldenYellow: '#F59E0B',
  amber: '#D97706',
  emerald: '#10B981',
  indigo: '#4F46E5',
  purple: '#7C3AED',
  cardBg: 'rgba(255, 255, 255, 0.88)',
  background: '#F8FAFC',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  border: 'rgba(226, 232, 240, 0.85)',
  glassBorder: 'rgba(255, 255, 255, 0.95)',
  glassReflection: 'rgba(255, 255, 255, 0.92)',
};

// ==================== VECTOR STAGE GLYPHS ====================

const StageBoxGlyph: React.FC<{ active: boolean; completed: boolean }> = ({ active, completed }) => {
  const color = completed ? '#16A34A' : active ? '#EA580C' : '#94A3B8';
  return (
    <View style={stageGlyphStyles.container}>
      <View style={[stageGlyphStyles.boxBody, { borderColor: color }]}>
        <View style={[stageGlyphStyles.boxTapeH, { backgroundColor: color }]} />
        <View style={[stageGlyphStyles.boxTapeV, { backgroundColor: color }]} />
      </View>
    </View>
  );
};

const StageTruckGlyph: React.FC<{ active: boolean; completed: boolean }> = ({ active, completed }) => {
  const color = completed ? '#16A34A' : active ? '#EA580C' : '#94A3B8';
  return (
    <View style={stageGlyphStyles.container}>
      <View style={stageGlyphStyles.truckRow}>
        <View style={[stageGlyphStyles.truckCargo, { borderColor: color }]} />
        <View style={[stageGlyphStyles.truckCab, { borderColor: color }]}>
          <View style={[stageGlyphStyles.truckWindow, { backgroundColor: color }]} />
        </View>
      </View>
      <View style={stageGlyphStyles.truckWheelsRow}>
        <View style={[stageGlyphStyles.truckWheel, { backgroundColor: color }]} />
        <View style={[stageGlyphStyles.truckWheel, { backgroundColor: color }]} />
      </View>
    </View>
  );
};

const StageScooterGlyph: React.FC<{ active: boolean; completed: boolean }> = ({ active, completed }) => {
  const color = completed ? '#16A34A' : active ? '#EA580C' : '#94A3B8';
  return (
    <View style={stageGlyphStyles.container}>
      <View style={[stageGlyphStyles.scooterBox, { borderColor: color }]} />
      <View style={[stageGlyphStyles.scooterChassis, { backgroundColor: color }]} />
      <View style={stageGlyphStyles.scooterWheelsRow}>
        <View style={[stageGlyphStyles.truckWheel, { backgroundColor: color }]} />
        <View style={[stageGlyphStyles.truckWheel, { backgroundColor: color }]} />
      </View>
    </View>
  );
};

const StageCheckGlyph: React.FC<{ active: boolean; completed: boolean }> = ({ active, completed }) => {
  const color = completed ? '#16A34A' : active ? '#EA580C' : '#94A3B8';
  return (
    <View style={stageGlyphStyles.container}>
      <View style={[stageGlyphStyles.checkBadge, { borderColor: color, backgroundColor: completed ? 'rgba(22, 163, 74, 0.12)' : 'transparent' }]}>
        <Text style={[stageGlyphStyles.checkSign, { color }]}>✓</Text>
      </View>
    </View>
  );
};

const stageGlyphStyles = StyleSheet.create({
  container: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxBody: {
    width: 19,
    height: 16,
    borderRadius: 3,
    borderWidth: 1.6,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxTapeH: {
    position: 'absolute',
    top: 6,
    left: 0,
    right: 0,
    height: 1.3,
  },
  boxTapeV: {
    position: 'absolute',
    left: 8,
    top: 0,
    bottom: 0,
    width: 1.3,
  },
  truckRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  truckCargo: {
    width: 14,
    height: 13,
    borderWidth: 1.6,
    borderRadius: 2,
  },
  truckCab: {
    width: 8,
    height: 10,
    borderWidth: 1.6,
    borderLeftWidth: 0,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 2,
    padding: 1.5,
  },
  truckWindow: {
    width: 3.5,
    height: 3.5,
    borderRadius: 1,
  },
  truckWheelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 18,
    marginTop: 1.5,
  },
  truckWheel: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  scooterBox: {
    width: 9,
    height: 8,
    borderWidth: 1.4,
    borderRadius: 1.5,
    marginBottom: 1,
  },
  scooterChassis: {
    width: 17,
    height: 2,
    borderRadius: 1,
  },
  scooterWheelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 16,
    marginTop: 1.5,
  },
  checkBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSign: {
    fontSize: 12,
    fontWeight: '900',
    marginTop: -1,
  },
});

const DELIVERY_STAGES = [
  { key: 'packed', label: 'Packed', glyph: StageBoxGlyph },
  { key: 'dispatched', label: 'Dispatched', glyph: StageTruckGlyph },
  { key: 'out_for_delivery', label: 'In Transit', glyph: StageScooterGlyph },
  { key: 'delivered', label: 'Delivered', glyph: StageCheckGlyph },
];

const STATUS_SEQUENCE = ['pending', 'assigned', 'packed', 'dispatched', 'out_for_delivery', 'delivered'];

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

const STATUS_LABEL_MAP: { [key: string]: string } = {
  packed: 'Packed',
  dispatched: 'Dispatched',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
};

export const DeliveryTasksScreen: React.FC<{
  partner: any;
  navigation: any;
  onOpenCashModal: (order: Order) => void;
  onOpenOTPModal: (order: Order) => void;
  onOpenAttendance?: () => void;
  onLogout?: () => void;
  onActiveTasksCountChange?: (count: number) => void;
}> = ({
  partner,
  navigation,
  onOpenCashModal,
  onOpenOTPModal,
  onOpenAttendance,
  onLogout,
  onActiveTasksCountChange,
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'express' | 'cod' | 'prepaid' | 'delivered'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modals
  const [journeyOrder, setJourneyOrder] = useState<Order | null>(null);
  const [viewProductsOrder, setViewProductsOrder] = useState<Order | null>(null);
  const [showBlockInfo, setShowBlockInfo] = useState(false);

  // Product checklist state (for packing verification)
  const [checklistOrderId, setChecklistOrderId] = useState<string | null>(null);
  const [checkedProducts, setCheckedProducts] = useState<string[]>([]);
  const [checklistSubmitted, setChecklistSubmitted] = useState<{ [orderId: string]: boolean }>({});
  const flatListRef = useRef<FlatList>(null);

  const partnerId = partner?.id || '3e3ac0dc-7578-4ac6-96ae-11cf0e5a6eed';
  const [photoUrl, setPhotoUrl] = useState<string | null>(partner?.profile_photo_url || null);

  useEffect(() => {
    if (partner?.profile_photo_url) {
      setPhotoUrl(partner.profile_photo_url);
    }
    const pid = partner?.delivery_partner_id || partner?.id || partnerId;
    if (pid) {
      deliveryApi
        .getProfilePhoto(pid)
        .then((url) => {
          if (url) setPhotoUrl(url);
        })
        .catch(() => {});
    }
  }, [partner?.delivery_partner_id, partner?.id, partner?.profile_photo_url, partnerId]);

  // Dashboard Blocking State matching website (pepsico)
  const [dashboardBlocked, setDashboardBlocked] = useState(false);
  const [isBlockingEnabled, setIsBlockingEnabled] = useState(true);
  const [blockTime, setBlockTime] = useState('17:30');
  const [formattedBlockTime, setFormattedBlockTime] = useState('5:30 PM');
  const [dashboardLocked, setDashboardLocked] = useState(false);
  const [remainingTime, setRemainingTime] = useState({ hours: 0, minutes: 0, isPassed: false });
  const [todayIstDate, setTodayIstDate] = useState(() => new Date().toISOString().split('T')[0]);

  // Check Supabase dashboard_blocking configuration and local unlock session
  const checkDashboardBlocking = async () => {
    try {
      const pid = partner?.delivery_partner_id || partner?.id || partnerId;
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

      // If blocked, check if partner has already validly unlocked for today
      if (config.isBlocked && pid) {
        const today = config.todayIst;
        const sanitizeKey = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, '_');
        const sessionKey = `db_unlock_${sanitizeKey(pid)}_${sanitizeKey(today)}`;
        try {
          const stored = await SecureStore.getItemAsync(sessionKey);
          if (stored) {
            const session = JSON.parse(stored);
            if (
              session.today === today &&
              (session.blockTime === normalizedBlockTime || session.blockTime + ':00' === config.rawBlockTime)
            ) {
              // Valid unlock session exists - don't show lock modal
              setDashboardLocked(false);
              setDashboardBlocked(true);
              return;
            }
          }
        } catch (_) {}
      }

      setDashboardLocked(config.isBlocked);
    } catch (err) {
      console.warn('Failed to check dashboard blocking:', err);
    }
  };

  // Real-time second countdown in IST
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const indiaTime = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
      const curH = indiaTime.getUTCHours();
      const curM = indiaTime.getUTCMinutes();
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

      // If time passed and no unlock session exists, enforce lock
      if (isBlockingEnabled && isPassed && !dashboardLocked) {
        const pid = partner?.delivery_partner_id || partner?.id || partnerId;
        const today = todayIstDate;
        const sanitizeKey = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, '_');
        const sessionKey = `db_unlock_${sanitizeKey(pid)}_${sanitizeKey(today)}`;
        SecureStore.getItemAsync(sessionKey)
          .then((stored) => {
            if (stored) {
              try {
                const session = JSON.parse(stored);
                if (session.today === today) return;
              } catch (_) {}
            }
            setDashboardLocked(true);
          })
          .catch(() => {
            setDashboardLocked(true);
          });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [
    blockTime,
    isBlockingEnabled,
    dashboardLocked,
    partner?.delivery_partner_id,
    partner?.id,
    partnerId,
    todayIstDate,
  ]);

  // Periodic poll of dashboard blocking configuration every 10 seconds
  useEffect(() => {
    checkDashboardBlocking();
    const interval = setInterval(checkDashboardBlocking, 10000);
    return () => clearInterval(interval);
  }, [partner?.id, partner?.delivery_partner_id, partnerId]);

  const blockCountdown = useMemo(() => {
    return `${remainingTime.hours}h ${remainingTime.minutes}m`;
  }, [remainingTime.hours, remainingTime.minutes]);

  const loadData = async (forceRefresh = false) => {
    try {
      const [orderList, statsData] = await Promise.all([
        deliveryApi.getAssignedOrders(partnerId, forceRefresh).catch(() => []),
        deliveryApi.getStats(partnerId, forceRefresh).catch(() => ({})),
      ]);
      setOrders(orderList);
      setStats(statsData);
      const activePendingCount = orderList.filter((o: any) => normalizeDeliveryStatus(o.delivery_status) !== 'delivered').length;
      onActiveTasksCountChange?.(activePendingCount);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(false);
    const interval = setInterval(() => loadData(true), 25000);
    return () => clearInterval(interval);
  }, [partnerId]);

  useEffect(() => {
    if (!loading && flatListRef.current) {
      flatListRef.current.scrollToOffset({ offset: 0, animated: false });
    }
  }, [loading]);

  const openPackingChecklist = (order: Order) => {
    setChecklistOrderId(order.id);
    setCheckedProducts([]);
  };

  const handleChecklistProductToggle = (productId: string) => {
    setCheckedProducts((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleChecklistSubmit = (order: Order) => {
    setChecklistSubmitted((prev) => ({ ...prev, [order.id]: true }));
    setChecklistOrderId(null);
    setCheckedProducts([]);
  };

  const advanceStatus = async (order: Order) => {
    if (statusUpdatingId === order.id) return;
    const currentStatus = normalizeDeliveryStatus(order.delivery_status);
    const nextStatus = getNextStatusKey(currentStatus);

    if (!nextStatus) {
      setSuccessMessage('This delivery has already been completed.');
      setTimeout(() => setSuccessMessage(null), 3500);
      return;
    }

    if ((currentStatus === 'pending' || currentStatus === 'assigned') && nextStatus === 'packed') {
      if (!checklistSubmitted[order.id]) {
        openPackingChecklist(order);
        return;
      }
      setStatusUpdatingId(order.id);
      try {
        await deliveryApi.updateStatus(order.id, 'packed' as DeliveryStatus, partnerId);
        setSuccessMessage('📦 Order successfully packed.');
        setTimeout(() => setSuccessMessage(null), 4000);
        setChecklistSubmitted((prev) => {
          const copy = { ...prev };
          delete copy[order.id];
          return copy;
        });
        loadData();
      } catch (err: any) {
        Alert.alert('Error', 'Failed to update status: ' + (err?.message || 'Unknown error'));
      } finally {
        setStatusUpdatingId(null);
      }
      return;
    }

    if (nextStatus === 'delivered') {
      const isCod = String(order.payment_method).toUpperCase() === 'COD';
      if (isCod) {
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
      setSuccessMessage(`✓ ${statusLabel} saved to database.`);
      setTimeout(() => setSuccessMessage(null), 4000);

      // Instant optimistic UI update so user sees progress immediately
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

      // Re-fetch database to ensure 100% sync
      loadData();
    } catch (err: any) {
      Alert.alert(
        'Database Sync Notice',
        'Could not update status in database: ' + (err?.message || 'Network error')
      );
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const pendingOrders = orders.filter((o) => normalizeDeliveryStatus(o.delivery_status) !== 'delivered');
  const deliveredOrders = orders.filter((o) => normalizeDeliveryStatus(o.delivery_status) === 'delivered');

  const totalToCollect = orders
    .filter((o) => normalizeDeliveryStatus(o.delivery_status) !== 'delivered' && String(o.payment_method).toUpperCase() === 'COD')
    .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

  const codCollected = orders
    .filter((o) => normalizeDeliveryStatus(o.delivery_status) === 'delivered' && String(o.payment_method).toUpperCase() === 'COD')
    .reduce((sum, o) => sum + Number((o as any).cod_amount_received || o.total_amount || 0), 0);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const idMatch = order.id.toLowerCase().includes(q);
        const nameMatch = (order.customer_name || '').toLowerCase().includes(q);
        const shopMatch = ((order as any).shop_name || '').toLowerCase().includes(q);
        const addrMatch = ((order as any).delivery_address || '').toLowerCase().includes(q);
        if (!idMatch && !nameMatch && !shopMatch && !addrMatch) return false;
      }

      const isDelivered = normalizeDeliveryStatus(order.delivery_status) === 'delivered';
      const isCod = String(order.payment_method).toUpperCase() === 'COD';
      const isExpress = (order as any).shipping_method === 'express' || Number((order as any).shipping_fee || 0) > 0;

      if (activeFilter === 'delivered') return isDelivered;
      if (isDelivered) return false;

      if (activeFilter === 'express') return isExpress;
      if (activeFilter === 'cod') return isCod;
      if (activeFilter === 'prepaid') return !isCod;
      return true;
    });
  }, [orders, activeFilter, searchQuery]);

  const handleCallPhone = async (phoneNumber: string) => {
    if (!phoneNumber) return;
    const url = `tel:${phoneNumber.replace(/\s+/g, '')}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert(
          'Phone Call',
          `Customer Number: ${phoneNumber}\n\n(Call will be placed on physical device.)`,
          [{ text: 'OK' }]
        );
      }
    } catch (_) {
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
        Alert.alert(
          'SMS Message',
          `Customer Number: ${phoneNumber}\n\n(SMS will open on physical device.)`,
          [{ text: 'OK' }]
        );
      }
    } catch (_) {
      Alert.alert('SMS Message', `Customer Number: ${phoneNumber}`);
    }
  };

  // ==================== HEADER: EXECUTIVE AERO-GLASS CONSOLE ====================
  const renderHeader = () => {
    const totalCount = orders.length || 1;
    const progressPct = Math.round((deliveredOrders.length / totalCount) * 100);

    return (
      <View style={styles.headerWrapper}>
        {/* Ambient Top Glow Layer */}
        <View style={styles.ambientGlow} />

        {/* Floating Glass Executive Card */}
        <View style={styles.glassFlightDeck}>
          <View style={styles.glassReflectionBar} />

          {/* Top Row: Avatar + Identity + Active Duty Pill */}
          <View style={styles.flightDeckTopRow}>
            <View style={styles.avatarGlassRing}>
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
              <View style={styles.avatarActiveDot} />
            </View>

            <View style={styles.partnerInfoCol}>
              <View style={styles.partnerNameRow}>
                <Text style={styles.partnerTitle}>{partner?.name || 'Pathak'}</Text>
                <View style={styles.verifiedGlassPill}>
                  <Text style={styles.verifiedGlassText}>✓ Verified</Text>
                </View>
              </View>
              <Text style={styles.partnerSubtitle}>
                {partner?.delivery_partner_id || 'DP-1766754785008-1203'} • {partner?.assigned_area || 'Patna Urban'}
              </Text>
            </View>

            {onOpenAttendance && (
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.dutyGlassBtn}
                onPress={onOpenAttendance}
              >
                <View style={styles.dutyPulsingDot} />
                <Text style={styles.dutyGlassBtnText}>ON DUTY</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Quick Glass Toolstrip (Cutoff countdown + Sync + Exit) */}
          <View style={styles.flightDeckToolsRow}>
            <TouchableOpacity
              activeOpacity={0.7}
              style={[
                styles.cutoffGlassPill,
                dashboardLocked
                  ? styles.cutoffPillLocked
                  : dashboardBlocked && !dashboardLocked
                    ? styles.cutoffPillUnlocked
                    : null,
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
              <Text style={styles.cutoffPillIcon}>
                {dashboardLocked ? '🔒' : dashboardBlocked && !dashboardLocked ? '🔓' : '⏰'}
              </Text>
              <Text style={styles.cutoffPillText}>
                {!isBlockingEnabled
                  ? `Cutoff ${blockTime} • Not Enabled`
                  : dashboardLocked
                    ? `Cutoff ${blockTime} • Blocked`
                    : dashboardBlocked && !dashboardLocked
                      ? `Cutoff ${blockTime} • Unlocked (${remainingTime.hours}h ${remainingTime.minutes}m)`
                      : `Cutoff ${blockTime} • `}
                {isBlockingEnabled && !dashboardLocked && !(dashboardBlocked && !dashboardLocked) && (
                  <Text style={{ color: '#D97706', fontWeight: '900' }}>
                    {remainingTime.hours > 0
                      ? `${remainingTime.hours}h ${remainingTime.minutes}m left`
                      : `${remainingTime.minutes}m left`}
                  </Text>
                )}
              </Text>
            </TouchableOpacity>

            <View style={styles.flightDeckRightActions}>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.actionGlassCircle}
                onPress={() => {
                  setRefreshing(true);
                  loadData();
                }}
              >
                <Text style={styles.actionGlassCircleText}>🔄</Text>
              </TouchableOpacity>

              {onLogout && (
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={[styles.actionGlassCircle, styles.logoutGlassCircle]}
                  onPress={onLogout}
                >
                  <Text style={styles.logoutCircleText}>⎋</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        {/* Glass Shift Performance & Financial Cockpit */}
        <View style={styles.glassCockpitGrid}>
          {/* Active Queue Glass Capsule */}
          <View style={[styles.glassMetricCard, styles.glassMetricActive]}>
            <View style={styles.glassReflectionBar} />
            <View style={styles.metricCardHeader}>
              <View style={[styles.metricIconHalo, { backgroundColor: 'rgba(234, 88, 12, 0.12)' }]}>
                <Text style={{ fontSize: 13, color: '#EA580C', fontWeight: '900' }}>⚡</Text>
              </View>
              <Text style={[styles.metricTag, { color: '#EA580C' }]}>ACTIVE ROUTE</Text>
            </View>
            <View style={styles.metricNumberRow}>
              <Text style={styles.metricLargeNum}>{pendingOrders.length}</Text>
              <Text style={styles.metricUnitText}>Orders left</Text>
            </View>
            {/* Smooth Glass Progress Track */}
            <View style={styles.glassProgressTrack}>
              <View style={[styles.glassProgressFill, { width: `${Math.max(8, progressPct)}%` }]} />
            </View>
            <Text style={styles.metricFooterHint}>
              {deliveredOrders.length} delivered ({progressPct}% done)
            </Text>
          </View>

          {/* COD Settlement Glass Capsule */}
          <View style={[styles.glassMetricCard, styles.glassMetricCash]}>
            <View style={styles.glassReflectionBar} />
            <View style={styles.metricCardHeader}>
              <View style={[styles.metricIconHalo, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
                <Text style={{ fontSize: 13, color: '#059669', fontWeight: '900' }}>₹</Text>
              </View>
              <Text style={[styles.metricTag, { color: '#059669' }]}>COD CASH BALANCE</Text>
            </View>
            <View style={styles.metricNumberRow}>
              <Text style={[styles.metricLargeNum, { color: '#059669', fontSize: 22 }]}>
                {formatCurrency(codCollected)}
              </Text>
            </View>
            <View style={styles.cashSubRow}>
              <Text style={styles.cashToCollectLabel}>Pending Pickup:</Text>
              <Text style={styles.cashToCollectVal}>{formatCurrency(totalToCollect)}</Text>
            </View>
            <Text style={styles.metricFooterHint}>
              Deposit before {blockTime} ({formattedBlockTime}) cutoff
            </Text>
          </View>
        </View>

        {/* Floating Glass Search Input */}
        <View style={styles.glassSearchBar}>
          <Text style={styles.glassSearchIcon}>🔍</Text>
          <TextInput
            placeholder="Search destination, customer, locality or order #..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={styles.glassSearchInput}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.searchClearBtn}>
              <Text style={styles.searchClearText}>✕</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Horizontal Glass Filter Carousel */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterGlassPillsScroll}
        >
          {[
            { key: 'all', label: `All Active (${pendingOrders.length})` },
            {
              key: 'express',
              label: `⚡ Priority (${pendingOrders.filter((o: any) => o.shipping_method === 'express' || Number(o.shipping_fee || 0) > 0).length})`,
            },
            {
              key: 'cod',
              label: `💵 Cash COD (${pendingOrders.filter((o) => String(o.payment_method).toUpperCase() === 'COD').length})`,
            },
            {
              key: 'prepaid',
              label: `✓ Prepaid (${pendingOrders.filter((o) => String(o.payment_method).toUpperCase() !== 'COD').length})`,
            },
            { key: 'delivered', label: `🎉 Done (${deliveredOrders.length})` },
          ].map((item) => {
            const isSelected = activeFilter === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                activeOpacity={0.7}
                onPress={() => setActiveFilter(item.key as any)}
                style={[styles.filterGlassPill, isSelected && styles.filterGlassPillActive]}
              >
                <Text style={[styles.filterGlassPillText, isSelected && styles.filterGlassPillTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  // ==================== BRAND NEW AERO-GLASS ORDER TICKET ====================
  const renderOrderItem = ({ item }: { item: Order }) => {
    const isCod = String(item.payment_method).toUpperCase() === 'COD';
    const rawStatus = normalizeDeliveryStatus(item.delivery_status);
    const isExpress = (item as any).shipping_method === 'express' || Number((item as any).shipping_fee || 0) > 0;
    const isUpdating = statusUpdatingId === item.id;
    const customerName = item.customer_name || (item as any).users?.full_name || 'Valued Customer';
    const customerPhone = item.customer_phone || (item as any).users?.phone || '';
    const customerEmail = (item as any).customer_email || (item as any).users?.email || '';
    const itemsCount = item.items?.length || 0;

    const locationMeta = [
      (item as any).delivery_pincode ? `PIN: ${(item as any).delivery_pincode}` : '',
      (item as any).delivery_district,
      (item as any).delivery_state,
    ].filter(Boolean).join(' • ');

    const stageRanks: { [key: string]: number } = {
      pending: -1,
      assigned: -1,
      packed: 0,
      dispatched: 1,
      out_for_delivery: 2,
      delivered: 3,
    };
    const status = rawStatus;
    const currentRank = stageRanks[status] ?? 0;
    const milestoneRank = Math.max(0, currentRank);
    const isFullyDelivered = status === 'delivered';

    const nextStatus = getNextStatusKey(status);
    const isPackingPhase = (status === 'pending' || status === 'assigned') && nextStatus === 'packed';
    const hasChecklistSubmitted = checklistSubmitted[item.id] || false;
    const isFinalAction = nextStatus === 'delivered';

    let actionLabel = '';
    let actionBg = '#2563EB';
    if (isPackingPhase && !hasChecklistSubmitted) {
      actionLabel = '📋 Verify Products & Pack';
      actionBg = '#F59E0B';
    } else if (isPackingPhase && hasChecklistSubmitted) {
      actionLabel = '📦 Confirm Order Packed';
      actionBg = '#F59E0B';
    } else if (nextStatus === 'dispatched') {
      actionLabel = '🚚 Mark as Dispatched';
      actionBg = '#EA580C';
    } else if (nextStatus === 'out_for_delivery') {
      actionLabel = '🛵 Out for Delivery →';
      actionBg = '#7C3AED';
    } else if (isFinalAction) {
      actionLabel = isCod ? `💵 Collect Cash & Complete Handover` : '🎉 Complete Handover (OTP)';
      actionBg = '#FF6B00';
    }

    return (
      <View style={[styles.glassOrderTicket, isExpress && styles.glassOrderTicketExpress]}>
        {/* Specular Light Reflection at Top of Glass Ticket */}
        <View style={styles.glassReflectionBar} />

        {/* Top Header Strip: Priority Badge + Order Token + Payment Tag */}
        <View style={styles.ticketTopHeader}>
          <View style={styles.ticketHeaderLeft}>
            {isExpress ? (
              <View style={styles.expressGlowTag}>
                <Text style={styles.expressGlowText}>⚡ PRIORITY EXPRESS</Text>
              </View>
            ) : (
              <View style={styles.standardGlowTag}>
                <Text style={styles.standardGlowText}>📦 STANDARD ROUTE</Text>
              </View>
            )}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setViewProductsOrder(item)}
              style={styles.orderTokenPill}
            >
              <Text style={styles.orderTokenText}>#{item.id.slice(0, 8).toUpperCase()}</Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.paymentGlassBadge,
              isCod ? styles.paymentGlassBadgeCod : styles.paymentGlassBadgePrepaid,
            ]}
          >
            <Text
              style={[
                styles.paymentGlassBadgeText,
                isCod ? { color: '#DC2626' } : { color: '#16A34A' },
              ]}
            >
              {isCod ? '💵 COD' : '✓ PREPAID'}
            </Text>
          </View>
        </View>

        {/* Customer & Route Destination Card */}
        <View style={styles.routeWaypointCard}>
          {/* Waypoint Indicator Track */}
          <View style={styles.waypointTrackCol}>
            <View style={styles.waypointDotCustomer} />
            <View style={styles.waypointConnectingLine} />
            <View style={styles.waypointDotDestination} />
          </View>

          <View style={styles.waypointDetailsCol}>
            {/* Customer Details */}
            <View style={styles.customerHeaderRow}>
              <Text style={styles.customerNameText}>{customerName}</Text>
              {customerPhone ? (
                <View style={styles.phoneGlassChip}>
                  <Text style={styles.phoneGlassChipText}>📞 {customerPhone.slice(-4)}</Text>
                </View>
              ) : null}
            </View>

            {/* Destination Address */}
            <View style={styles.destinationAddressRow}>
              <Text style={styles.destinationAddressText}>
                {(item as any).delivery_address || 'Address on file with depot'}
              </Text>
            </View>

            {locationMeta ? (
              <Text style={styles.destinationMetaText}>📍 {locationMeta}</Text>
            ) : null}
          </View>
        </View>

        {/* Direct Action Quick-Tools Toolbar (Call, Message, Navigate) */}
        <View style={styles.glassQuickToolbar}>
          {customerPhone ? (
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.glassToolBtn}
              onPress={() => handleCallPhone(customerPhone)}
            >
              <Text style={styles.glassToolBtnIcon}>📞</Text>
              <Text style={styles.glassToolBtnText}>Call</Text>
            </TouchableOpacity>
          ) : null}

          {customerPhone ? (
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.glassToolBtn}
              onPress={() => handleSendSms(customerPhone)}
            >
              <Text style={styles.glassToolBtnIcon}>💬</Text>
              <Text style={styles.glassToolBtnText}>Message</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.glassToolBtn, styles.glassToolBtnNav]}
            onPress={() => navigation.navigate('Route', { order: item })}
          >
            <Text style={styles.glassToolBtnIcon}>🧭</Text>
            <Text style={[styles.glassToolBtnText, { color: '#1D4ED8', fontWeight: '900' }]}>
              Map Route
            </Text>
          </TouchableOpacity>
        </View>

        {/* Parcel Items Manifest Preview Bar */}
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => setViewProductsOrder(item)}
          style={styles.parcelSnippetGlassBar}
        >
          <View style={styles.parcelSnippetLeft}>
            <Text style={styles.parcelSnippetIcon}>📦</Text>
            <Text style={styles.parcelSnippetText} numberOfLines={1}>
              <Text style={{ fontWeight: '800' }}>
                {itemsCount} {itemsCount === 1 ? 'Package' : 'Packages'}:{' '}
              </Text>
              {item.items && item.items.length > 0
                ? item.items.map((i: any) => `${i.product_name || i.name || 'Item'} (x${i.quantity || 1})`).join(', ')
                : 'Sealed distribution package'}
            </Text>
          </View>
          <Text style={styles.parcelSnippetArrow}>Manifest ↗</Text>
        </TouchableOpacity>

        {/* Order Amount & Cash Settlement Highlight Strip */}
        <View style={styles.financialGlassStrip}>
          <View>
            <Text style={styles.financeTotalLabel}>TOTAL PAYABLE</Text>
            <Text style={styles.financeTotalVal}>{formatCurrency(item.total_amount)}</Text>
          </View>

          {isCod && !(item as any).cod_amount_received && (
            <View style={styles.cashCollectGlassPill}>
              <Text style={styles.cashCollectPillSub}>TO COLLECT IN CASH</Text>
              <Text style={styles.cashCollectPillAmount}>{formatCurrency(item.total_amount)}</Text>
            </View>
          )}

          {isCod && (item as any).cod_amount_received && (
            <View style={styles.cashCollectedGlassPill}>
              <Text style={styles.cashCollectedPillSub}>COLLECTED IN HAND</Text>
              <Text style={styles.cashCollectedPillAmount}>
                ✓ {formatCurrency((item as any).cod_amount_received)}
              </Text>
            </View>
          )}
        </View>

        {/* Modern Vector Milestone Stepper */}
        <View style={styles.glassMilestoneModule}>
          <View style={styles.milestoneHeaderRow}>
            <View style={styles.milestoneTitleBadge}>
              <View style={styles.milestoneHeaderDot} />
              <Text style={styles.milestoneModuleTitle}>DELIVERY MILESTONES</Text>
            </View>
            <Text style={styles.milestoneStageProgressText}>
              Stage {isFullyDelivered ? 4 : milestoneRank + 1} of 4
            </Text>
          </View>

          {/* Stepper Timeline with Connecting Rails */}
          <View style={styles.stepperContainer}>
            {/* Background Rail */}
            <View style={styles.stepperRailBg}>
              <View
                style={[
                  styles.stepperRailFill,
                  {
                    width: isFullyDelivered
                      ? '100%'
                      : `${Math.max(0, Math.min(100, (milestoneRank / 3) * 100))}%`,
                  },
                ]}
              />
            </View>

            {/* 4 Connected Nodes */}
            <View style={styles.stepperNodesRow}>
              {DELIVERY_STAGES.map((st, idx) => {
                const isPast = idx < milestoneRank || isFullyDelivered;
                const isCurrent = idx === milestoneRank && !isFullyDelivered;
                const GlyphComp = st.glyph;

                // Real database milestone timestamp
                const m = (item as any).milestones;
                let milestoneIso: string | null | undefined = null;
                if (st.key === 'packed') milestoneIso = m?.packed_at;
                else if (st.key === 'dispatched') milestoneIso = m?.dispatched_at;
                else if (st.key === 'out_for_delivery') milestoneIso = m?.out_for_delivery_at;
                else if (st.key === 'delivered') milestoneIso = m?.delivered_at;

                let reachedTime: string | null = null;
                if (milestoneIso) {
                  try {
                    const d = new Date(milestoneIso);
                    if (!isNaN(d.getTime())) {
                      reachedTime = d.toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                      });
                    }
                  } catch (_) {}
                }

                const statusLabel = isCurrent
                  ? reachedTime ? `Active ${reachedTime}` : 'CURRENT'
                  : isPast
                  ? reachedTime ? `✓ ${reachedTime}` : 'DONE'
                  : 'PENDING';

                return (
                  <View key={st.key} style={styles.stepperNodeCol}>
                    {/* Node Glass Bubble */}
                    <View
                      style={[
                        styles.stepperNodeBubble,
                        isCurrent && styles.stepperNodeBubbleCurrent,
                        isPast && styles.stepperNodeBubblePast,
                      ]}
                    >
                      <GlyphComp active={isCurrent} completed={isPast} />
                    </View>

                    {/* Stage Label */}
                    <Text
                      style={[
                        styles.stepperNodeLabel,
                        isCurrent && styles.stepperNodeLabelCurrent,
                        isPast && styles.stepperNodeLabelPast,
                      ]}
                      numberOfLines={1}
                    >
                      {st.label}
                    </Text>

                    {/* Status Pill Tag with Real Database Time */}
                    <View
                      style={[
                        styles.stepperStatusPill,
                        isCurrent && styles.stepperStatusPillCurrent,
                        isPast && styles.stepperStatusPillPast,
                      ]}
                    >
                      <Text
                        style={[
                          styles.stepperStatusPillText,
                          isCurrent && styles.stepperStatusPillTextCurrent,
                          isPast && styles.stepperStatusPillTextPast,
                        ]}
                        numberOfLines={1}
                      >
                        {statusLabel}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* Primary Action aligned below Milestones */}
        <View style={styles.ticketFooterRow}>
          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.logsGlassBtn}
            onPress={() => setJourneyOrder(item)}
          >
            <Text style={styles.logsGlassBtnText}>📜 Logs</Text>
          </TouchableOpacity>

          {status !== 'delivered' && nextStatus ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => advanceStatus(item)}
              disabled={isUpdating}
              style={[
                styles.primaryGlassActionBtn,
                { backgroundColor: actionBg },
                isUpdating && { opacity: 0.6 },
              ]}
            >
              {isUpdating ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <View style={{ alignItems: 'center' }}>
                  <Text style={styles.primaryActionBtnText}>{actionLabel}</Text>
                  <Text style={{ fontSize: 9, color: 'rgba(255,255,255,0.7)', fontWeight: '700', marginTop: 2 }}>
                    Step {isFullyDelivered ? 4 : milestoneRank + 1} → {isFullyDelivered ? 4 : Math.min(4, milestoneRank + 2)} of 4
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          ) : status === 'delivered' ? (
            <View style={styles.completedHandoverBadge}>
              <Text style={styles.completedHandoverText}>✓ Handover Completed</Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={FESTIVAL_COLORS.saffron} />
          <Text style={styles.loadingTitle}>Connecting to Live Dispatch System...</Text>
          <Text style={styles.loadingSub}>Syncing assigned orders, route manifests & COD balances</Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={filteredOrders}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={renderHeader}
          renderItem={renderOrderItem}
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData(true);
              }}
              colors={[FESTIVAL_COLORS.saffron]}
            />
          }
          ListEmptyComponent={
            <View style={styles.glassEmptyCard}>
              <Text style={{ fontSize: 40, marginBottom: 10 }}>📭</Text>
              <Text style={styles.emptyTitle}>
                {searchQuery ? 'No orders match your query' : 'No deliveries in this section'}
              </Text>
              <Text style={styles.emptySub}>
                {searchQuery
                  ? 'Try searching by a customer name, shop or phone number.'
                  : 'Assigned deliveries will appear here automatically in real time.'}
              </Text>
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

      {/* Product List Modal (Manifest View) */}
      <Modal visible={viewProductsOrder !== null} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.glassModalCard}>
            <View style={styles.glassReflectionBar} />
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalHeaderTitle}>Order Items Manifest</Text>
                <Text style={styles.modalHeaderSub}>
                  Order #{viewProductsOrder?.id.slice(0, 8).toUpperCase()} • {viewProductsOrder?.customer_name}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setViewProductsOrder(null)} style={styles.modalCloseCircle}>
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 320, marginVertical: 14 }}>
              {viewProductsOrder?.items && viewProductsOrder.items.length > 0 ? (
                viewProductsOrder.items.map((prod: any, idx: number) => (
                  <View key={idx} style={styles.productRowGlass}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prodName}>{prod.product_name || prod.name || 'Beverage Pack'}</Text>
                      <Text style={styles.prodPrice}>
                        MRP: {formatCurrency(prod.price || prod.unit_price || 20)}
                      </Text>
                    </View>
                    <View style={styles.qtyGlassBadge}>
                      <Text style={styles.qtyGlassBadgeText}>Qty: {prod.quantity || 1}</Text>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.productRowGlass}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.prodName}>Assorted Beverages & Snacks</Text>
                    <Text style={styles.prodPrice}>Total: {formatCurrency(viewProductsOrder?.total_amount)}</Text>
                  </View>
                  <View style={styles.qtyGlassBadge}>
                    <Text style={styles.qtyGlassBadgeText}>Qty: 1 Package</Text>
                  </View>
                </View>
              )}
            </ScrollView>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setViewProductsOrder(null)}
              style={styles.modalPrimaryBtn}
            >
              <Text style={styles.modalPrimaryBtnText}>Close Manifest</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Daily Settlement Blocking Info Modal */}
      <Modal visible={showBlockInfo} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.glassModalCard}>
            <View style={styles.glassReflectionBar} />
            <View style={styles.blockInfoIconCircle}>
              <Text style={{ fontSize: 28 }}>{dashboardBlocked && !dashboardLocked ? '🔓' : '💰'}</Text>
            </View>
            <Text style={styles.modalHeaderTitle}>
              {dashboardBlocked && !dashboardLocked
                ? 'Dashboard Unlocked for Today'
                : 'Daily Cutoff Settlement Policy'}
            </Text>
            <Text style={styles.blockInfoDesc}>
              {dashboardBlocked && !dashboardLocked
                ? `You have successfully verified your access key for today. Your dispatch privileges remain active until tomorrow's ${blockTime} (${formattedBlockTime}) cutoff.`
                : `The delivery system requires physical COD cash settlement every evening at ${blockTime} (${formattedBlockTime}).`}
            </Text>
            <View style={styles.blockInfoGlassCountdown}>
              <Text style={styles.blockInfoCountdownLabel}>
                {dashboardBlocked && !dashboardLocked ? 'Access Status:' : 'Time Remaining Until Block:'}
              </Text>
              <Text
                style={[
                  styles.blockInfoCountdownValue,
                  dashboardBlocked && !dashboardLocked ? { color: '#059669' } : null,
                ]}
              >
                {dashboardBlocked && !dashboardLocked
                  ? `Active • Unlocked (${remainingTime.hours}h ${remainingTime.minutes}m)`
                  : remainingTime.hours > 0
                    ? `${remainingTime.hours}h ${remainingTime.minutes}m`
                    : `${remainingTime.minutes}m`}
              </Text>
            </View>
            <Text style={styles.blockInfoDepotHint}>
              Deposit collected cash at the Patna Central Depot before the cutoff to maintain active dispatch privilege.
            </Text>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setShowBlockInfo(false)}
              style={styles.modalPrimaryBtn}
            >
              <Text style={styles.modalPrimaryBtnText}>Understood</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Full-screen Access Restricted Lock Modal matching website */}
      <DashboardBlockLockModal
        isBlocked={dashboardLocked}
        blockTime={blockTime}
        partnerId={partner?.delivery_partner_id || partner?.id || partnerId}
        unsettledAmount={codCollected}
        todayIst={todayIstDate}
        onUnlock={() => {
          setDashboardLocked(false);
          setDashboardBlocked(true);
        }}
      />

      {/* Product Packing Checklist Modal */}
      <Modal visible={checklistOrderId !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.glassModalCard}>
            <View style={styles.glassReflectionBar} />
            {(() => {
              const checklistOrder = orders.find((o) => o.id === checklistOrderId);
              if (!checklistOrder) return null;
              const productItems = checklistOrder.items || [];
              const allChecked = productItems.length > 0 && checkedProducts.length === productItems.length;

              return (
                <>
                  <View style={styles.modalHeaderRow}>
                    <View>
                      <Text style={styles.modalHeaderTitle}>📋 Packing Verification</Text>
                      <Text style={styles.modalHeaderSub}>
                        Order #{checklistOrder.id.slice(0, 8).toUpperCase()} • Verify all parcel items
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        setChecklistOrderId(null);
                        setCheckedProducts([]);
                      }}
                      style={styles.modalCloseCircle}
                    >
                      <Text style={styles.modalCloseText}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={{ maxHeight: 340, marginVertical: 12 }}>
                    {productItems.length > 0 ? (
                      productItems.map((prod: any, idx: number) => {
                        const prodId = prod.product_id || `item-${idx}`;
                        const isChecked = checkedProducts.includes(prodId);
                        return (
                          <TouchableOpacity
                            key={prodId}
                            activeOpacity={0.7}
                            style={[
                              styles.checklistItemGlassRow,
                              isChecked && styles.checklistItemGlassRowChecked,
                            ]}
                            onPress={() => handleChecklistProductToggle(prodId)}
                          >
                            <View
                              style={[
                                styles.checklistGlassCheckbox,
                                isChecked && styles.checklistGlassCheckboxChecked,
                              ]}
                            >
                              {isChecked && <Text style={styles.checklistCheckmark}>✓</Text>}
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.checklistProdName}>
                                {prod.product_name || prod.name || 'Product'}
                              </Text>
                              <Text style={styles.checklistProdMeta}>
                                Qty: {prod.quantity || 1} • {formatCurrency(prod.unit_price || prod.price || 0)}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })
                    ) : (
                      <View style={{ padding: 20, alignItems: 'center' }}>
                        <Text style={{ color: '#64748B', fontSize: 14 }}>No items found in this order</Text>
                      </View>
                    )}
                  </ScrollView>

                  <View style={styles.checklistFooter}>
                    <Text style={styles.checklistProgressText}>
                      {checkedProducts.length} of {productItems.length} items verified
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        style={styles.checklistCancelBtn}
                        onPress={() => {
                          setChecklistOrderId(null);
                          setCheckedProducts([]);
                        }}
                      >
                        <Text style={styles.checklistCancelBtnText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        style={[
                          styles.checklistConfirmBtn,
                          !allChecked && styles.checklistConfirmBtnDisabled,
                        ]}
                        disabled={!allChecked}
                        onPress={() => handleChecklistSubmit(checklistOrder)}
                      >
                        <Text style={styles.checklistConfirmBtnText}>
                          {allChecked ? '✓ Confirm All Packed' : `Verify All (${productItems.length})`}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* Floating Glass Toast Notification */}
      {successMessage && (
        <View style={styles.glassSuccessToast}>
          <Text style={styles.glassSuccessToastText}>{successMessage}</Text>
        </View>
      )}
    </View>
  );
};

// ==================== STYLESHEET WITH TRUE GLASSMORPHISM ====================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  listContainer: {
    padding: 16,
    paddingBottom: 130,
  },
  centerLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingTitle: {
    marginTop: 14,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  loadingSub: {
    marginTop: 4,
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  headerWrapper: {
    marginBottom: 16,
    position: 'relative',
  },
  ambientGlow: {
    position: 'absolute',
    top: -20,
    left: '20%',
    right: '20%',
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 107, 0, 0.08)',
  },
  // Floating Glass Reflection Line
  glassReflectionBar: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1.2,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 1,
    zIndex: 10,
  },
  // Executive Glass Flight Deck
  glassFlightDeck: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 26,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    borderTopColor: '#FFFFFF',
    borderBottomColor: 'rgba(226, 232, 240, 0.75)',
    padding: 18,
    marginBottom: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 8,
    overflow: 'hidden',
  },
  flightDeckTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarGlassRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: '#FF6B00',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF6B00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
    position: 'relative',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF6B00',
  },
  avatarFallbackText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
  },
  avatarActiveDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#16A34A',
    borderWidth: 2.2,
    borderColor: '#FFFFFF',
  },
  partnerInfoCol: {
    flex: 1,
  },
  partnerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  partnerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  verifiedGlassPill: {
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.25)',
  },
  verifiedGlassText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#15803D',
  },
  partnerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
  dutyGlassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    gap: 6,
    borderWidth: 1.2,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  dutyPulsingDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10B981',
  },
  dutyGlassBtnText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#065F46',
    letterSpacing: 0.5,
  },
  flightDeckToolsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(226, 232, 240, 0.7)',
  },
  cutoffGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderColor: 'rgba(245, 158, 11, 0.25)',
    borderWidth: 1,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 12,
    gap: 5,
  },
  cutoffPillLocked: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  cutoffPillUnlocked: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  cutoffPillIcon: {
    fontSize: 12,
  },
  cutoffPillText: {
    fontSize: 11.5,
    color: '#92400E',
    fontWeight: '700',
  },
  flightDeckRightActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionGlassCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1.2,
    borderColor: 'rgba(226, 232, 240, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  actionGlassCircleText: {
    fontSize: 12,
  },
  logoutGlassCircle: {
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderColor: 'rgba(239, 68, 68, 0.2)',
  },
  logoutCircleText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#DC2626',
    marginTop: -1,
  },
  // Shift Performance & Financial Cockpit
  glassCockpitGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  glassMetricCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 22,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    borderTopColor: '#FFFFFF',
    borderBottomColor: 'rgba(226, 232, 240, 0.75)',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 4,
    overflow: 'hidden',
  },
  glassMetricActive: {
    borderLeftWidth: 4,
    borderLeftColor: '#EA580C',
  },
  glassMetricCash: {
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
  },
  metricCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  metricIconHalo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricTag: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  metricNumberRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  metricLargeNum: {
    fontSize: 26,
    fontWeight: '900',
    color: '#0F172A',
  },
  metricUnitText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  glassProgressTrack: {
    height: 5,
    backgroundColor: 'rgba(226, 232, 240, 0.8)',
    borderRadius: 2.5,
    overflow: 'hidden',
    marginTop: 8,
    marginBottom: 6,
  },
  glassProgressFill: {
    height: '100%',
    backgroundColor: '#EA580C',
    borderRadius: 2.5,
  },
  cashSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 4,
  },
  cashToCollectLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  cashToCollectVal: {
    fontSize: 12,
    color: '#B45309',
    fontWeight: '800',
  },
  metricFooterHint: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
  },
  // Floating Glass Search Bar
  glassSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 20,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    borderTopColor: '#FFFFFF',
    borderBottomColor: 'rgba(226, 232, 240, 0.8)',
    paddingHorizontal: 16,
    height: 48,
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 3,
  },
  glassSearchIcon: {
    fontSize: 15,
    marginRight: 8,
  },
  glassSearchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '600',
  },
  searchClearBtn: {
    padding: 4,
  },
  searchClearText: {
    fontSize: 14,
    color: '#94A3B8',
    fontWeight: '800',
  },
  // Glass Filter Pills
  filterGlassPillsScroll: {
    gap: 8,
    paddingBottom: 4,
  },
  filterGlassPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    paddingVertical: 7,
    paddingHorizontal: 15,
    borderRadius: 999,
    borderWidth: 1.2,
    borderColor: 'rgba(226, 232, 240, 0.85)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
  },
  filterGlassPillActive: {
    backgroundColor: 'rgba(255, 107, 0, 0.12)',
    borderColor: '#EA580C',
    shadowColor: '#EA580C',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  filterGlassPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  filterGlassPillTextActive: {
    color: '#EA580C',
    fontWeight: '900',
  },
  // ==================== BRAND NEW AERO-GLASS ORDER TICKET ====================
  glassOrderTicket: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 26,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    borderTopColor: '#FFFFFF',
    borderBottomColor: 'rgba(226, 232, 240, 0.8)',
    padding: 18,
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 20,
    elevation: 5,
    overflow: 'hidden',
    position: 'relative',
  },
  glassOrderTicketExpress: {
    borderLeftWidth: 4.5,
    borderLeftColor: '#F59E0B',
  },
  ticketTopHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  ticketHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expressGlowTag: {
    backgroundColor: '#F59E0B',
    paddingVertical: 3.5,
    paddingHorizontal: 8,
    borderRadius: 7,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  expressGlowText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  standardGlowTag: {
    backgroundColor: 'rgba(100, 116, 139, 0.1)',
    paddingVertical: 3.5,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  standardGlowText: {
    color: '#475569',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  orderTokenPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    borderRadius: 8,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  orderTokenText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.2,
  },
  paymentGlassBadge: {
    paddingVertical: 3.5,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  paymentGlassBadgeCod: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  paymentGlassBadgePrepaid: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    borderColor: 'rgba(34, 197, 94, 0.25)',
  },
  paymentGlassBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  // Route Waypoint Section
  routeWaypointCard: {
    flexDirection: 'row',
    backgroundColor: 'rgba(248, 250, 252, 0.75)',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.75)',
    marginBottom: 12,
  },
  waypointTrackCol: {
    width: 20,
    alignItems: 'center',
    paddingTop: 3,
  },
  waypointDotCustomer: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FF6B00',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  waypointConnectingLine: {
    width: 2,
    flex: 1,
    backgroundColor: 'rgba(203, 213, 225, 0.8)',
    marginVertical: 4,
  },
  waypointDotDestination: {
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor: '#4F46E5',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  waypointDetailsCol: {
    flex: 1,
    paddingLeft: 10,
  },
  customerHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  customerNameText: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  phoneGlassChip: {
    backgroundColor: 'rgba(255, 107, 0, 0.08)',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 0, 0.2)',
  },
  phoneGlassChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#EA580C',
  },
  destinationAddressRow: {
    marginTop: 4,
  },
  destinationAddressText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '600',
    lineHeight: 18,
  },
  destinationMetaText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 4,
  },
  // Glass Quick Tools (Call, SMS, Map Route)
  glassQuickToolbar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  glassToolBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1.2,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    borderRadius: 12,
    paddingVertical: 8,
    gap: 5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 3,
  },
  glassToolBtnNav: {
    backgroundColor: 'rgba(79, 70, 229, 0.08)',
    borderColor: 'rgba(79, 70, 229, 0.22)',
  },
  glassToolBtnIcon: {
    fontSize: 12,
  },
  glassToolBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#334155',
  },
  // Parcel Manifest Preview Bar
  parcelSnippetGlassBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 247, 237, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(254, 215, 170, 0.75)',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  parcelSnippetLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 6,
    marginRight: 8,
  },
  parcelSnippetIcon: {
    fontSize: 13,
  },
  parcelSnippetText: {
    fontSize: 12,
    color: '#9A3412',
    flex: 1,
  },
  parcelSnippetArrow: {
    fontSize: 11,
    fontWeight: '800',
    color: '#EA580C',
  },
  // Financial Highlight Strip
  financialGlassStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(241, 245, 249, 0.85)',
    marginBottom: 12,
  },
  financeTotalLabel: {
    fontSize: 9.5,
    color: '#94A3B8',
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  financeTotalVal: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  cashCollectGlassPill: {
    backgroundColor: 'rgba(254, 226, 226, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(252, 165, 165, 0.9)',
    borderRadius: 10,
    paddingVertical: 4,
    paddingHorizontal: 10,
    alignItems: 'flex-end',
  },
  cashCollectPillSub: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#991B1B',
  },
  cashCollectPillAmount: {
    fontSize: 13,
    fontWeight: '900',
    color: '#DC2626',
    marginTop: 1,
  },
  cashCollectedGlassPill: {
    backgroundColor: 'rgba(220, 252, 231, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(134, 239, 172, 0.9)',
    borderRadius: 10,
    paddingVertical: 4,
    paddingHorizontal: 10,
    alignItems: 'flex-end',
  },
  cashCollectedPillSub: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#166534',
  },
  cashCollectedPillAmount: {
    fontSize: 13,
    fontWeight: '900',
    color: '#15803D',
    marginTop: 1,
  },
  // Modern Milestone Stepper Module
  glassMilestoneModule: {
    backgroundColor: 'rgba(248, 250, 252, 0.7)',
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.75)',
    marginBottom: 14,
  },
  milestoneHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  milestoneTitleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  milestoneHeaderDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FF6B00',
  },
  milestoneModuleTitle: {
    fontSize: 11,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.6,
  },
  milestoneStageProgressText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  stepperContainer: {
    position: 'relative',
    paddingVertical: 4,
  },
  stepperRailBg: {
    position: 'absolute',
    top: 24,
    left: '12%',
    right: '12%',
    height: 2.5,
    backgroundColor: 'rgba(226, 232, 240, 0.9)',
    borderRadius: 1.5,
    zIndex: 0,
  },
  stepperRailFill: {
    height: '100%',
    backgroundColor: '#16A34A',
    borderRadius: 1.5,
  },
  stepperNodesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    zIndex: 1,
  },
  stepperNodeCol: {
    flex: 1,
    alignItems: 'center',
  },
  stepperNodeBubble: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1.5,
    borderColor: 'rgba(203, 213, 225, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  stepperNodeBubbleCurrent: {
    borderColor: '#EA580C',
    borderWidth: 2,
    backgroundColor: '#FFF7ED',
    shadowColor: '#EA580C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  stepperNodeBubblePast: {
    borderColor: '#16A34A',
    borderWidth: 2,
    backgroundColor: '#F0FDF4',
  },
  stepperNodeLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    textAlign: 'center',
  },
  stepperNodeLabelCurrent: {
    color: '#0F172A',
    fontWeight: '900',
  },
  stepperNodeLabelPast: {
    color: '#15803D',
    fontWeight: '800',
  },
  stepperStatusPill: {
    backgroundColor: 'rgba(241, 245, 249, 0.8)',
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 5,
    marginTop: 2,
  },
  stepperStatusPillCurrent: {
    backgroundColor: 'rgba(255, 107, 0, 0.12)',
  },
  stepperStatusPillPast: {
    backgroundColor: 'rgba(22, 163, 74, 0.12)',
  },
  stepperStatusPillText: {
    fontSize: 7.5,
    fontWeight: '800',
    color: '#64748B',
  },
  stepperStatusPillTextCurrent: {
    color: '#C2410C',
  },
  stepperStatusPillTextPast: {
    color: '#15803D',
  },
  // Ticket Footer Actions
  ticketFooterRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  logsGlassBtn: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logsGlassBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#334155',
  },
  primaryGlassActionBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 4,
  },
  primaryActionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  completedHandoverBadge: {
    flex: 1,
    paddingVertical: 14,
    backgroundColor: 'rgba(220, 252, 231, 0.85)',
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: 'rgba(134, 239, 172, 0.9)',
  },
  completedHandoverText: {
    color: '#059669',
    fontSize: 13.5,
    fontWeight: '900',
  },
  // Empty State
  glassEmptyCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 24,
    padding: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderColor: 'rgba(226, 232, 240, 0.8)',
    marginTop: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  // Glass Modal Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  glassModalCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderRadius: 28,
    padding: 22,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.25,
    shadowRadius: 30,
    elevation: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  modalHeaderTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  modalHeaderSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '600',
  },
  modalCloseCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(241, 245, 249, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '800',
  },
  productRowGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(241, 245, 249, 0.9)',
  },
  prodName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  prodPrice: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  qtyGlassBadge: {
    backgroundColor: 'rgba(239, 246, 255, 0.9)',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(191, 219, 254, 0.8)',
  },
  qtyGlassBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  modalPrimaryBtn: {
    backgroundColor: FESTIVAL_COLORS.saffron,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: FESTIVAL_COLORS.saffron,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  modalPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  blockInfoIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(254, 243, 199, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  blockInfoDesc: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 18,
    marginVertical: 10,
  },
  blockInfoGlassCountdown: {
    backgroundColor: 'rgba(255, 247, 237, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(254, 215, 170, 0.9)',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    marginVertical: 10,
  },
  blockInfoCountdownLabel: {
    fontSize: 11,
    color: '#9A3412',
    fontWeight: '700',
  },
  blockInfoCountdownValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#C2410C',
    marginTop: 3,
  },
  blockInfoDepotHint: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
    marginBottom: 16,
  },
  // Checklist Modal Rows
  checklistItemGlassRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    marginBottom: 8,
    backgroundColor: 'rgba(248, 250, 252, 0.85)',
    borderWidth: 1.2,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    gap: 12,
  },
  checklistItemGlassRowChecked: {
    backgroundColor: 'rgba(236, 253, 245, 0.9)',
    borderColor: '#10B981',
  },
  checklistGlassCheckbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checklistGlassCheckboxChecked: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  checklistCheckmark: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  checklistProdName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  checklistProdMeta: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  checklistFooter: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(226, 232, 240, 0.85)',
    paddingTop: 12,
    gap: 10,
  },
  checklistProgressText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
    textAlign: 'center',
  },
  checklistCancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: 'rgba(203, 213, 225, 0.9)',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
  },
  checklistCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  checklistConfirmBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: '#F59E0B',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  checklistConfirmBtnDisabled: {
    backgroundColor: '#CBD5E1',
    shadowOpacity: 0,
  },
  checklistConfirmBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  // Toast
  glassSuccessToast: {
    position: 'absolute',
    bottom: 85,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(5, 150, 105, 0.95)',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  glassSuccessToastText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
});
