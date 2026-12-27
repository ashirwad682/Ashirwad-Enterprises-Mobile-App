import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Share,
  Image,
  BackHandler,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { analyticsApi } from '@ashirwad/api';
import { cleanCustomerName, isCustomerPremium } from '@ashirwad/utils';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';

type PeriodKey = 'all' | '30d' | '90d' | string; // 'YYYY-MM'
type TrendMode = 'bars' | 'columns';
type TrendMetric = 'spend' | 'orders';

const STATUS_META: Record<
  string,
  { color: string; bgLight: string; bgDark: string; icon: string }
> = {
  Pending: {
    color: '#f59e0b',
    bgLight: 'rgba(255, 251, 235, 0.92)',
    bgDark: 'rgba(245, 158, 11, 0.14)',
    icon: '⏳',
  },
  Approved: {
    color: '#3b82f6',
    bgLight: 'rgba(239, 246, 255, 0.92)',
    bgDark: 'rgba(59, 130, 246, 0.14)',
    icon: '📋',
  },
  Dispatched: {
    color: '#16a34a',
    bgLight: 'rgba(232, 245, 233, 0.92)',
    bgDark: 'rgba(22, 163, 74, 0.14)',
    icon: '🚚',
  },
  Delivered: {
    color: '#10b981',
    bgLight: 'rgba(240, 253, 244, 0.92)',
    bgDark: 'rgba(16, 185, 129, 0.14)',
    icon: '✅',
  },
  Cancelled: {
    color: '#ef4444',
    bgLight: 'rgba(254, 242, 242, 0.92)',
    bgDark: 'rgba(239, 68, 68, 0.14)',
    icon: '✕',
  },
};

const fmtINR = (value: number | string | undefined | null, decimals = 0) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;

const GlassSectionCard: React.FC<{
  children: React.ReactNode;
  isDark: boolean;
  style?: any;
  withAmbientGlow?: boolean;
}> = ({ children, isDark, style, withAmbientGlow = false }) => (
  <View
    style={[
      styles.glassSectionCard,
      {
        backgroundColor: isDark
          ? 'rgba(15, 23, 42, 0.84)'
          : 'rgba(255, 255, 255, 0.90)',
        borderColor: isDark
          ? 'rgba(255, 255, 255, 0.14)'
          : 'rgba(255, 255, 255, 0.96)',
      },
      style,
    ]}
  >
    <View
      style={[
        styles.topSpecularStreak,
        {
          backgroundColor: isDark
            ? 'rgba(255, 255, 255, 0.20)'
            : 'rgba(255, 255, 255, 0.95)',
        },
      ]}
    />
    {withAmbientGlow && (
      <View
        style={{
          position: 'absolute',
          right: -30,
          top: -30,
          width: 140,
          height: 140,
          borderRadius: 70,
          backgroundColor: isDark
            ? 'rgba(240, 100, 28, 0.12)'
            : 'rgba(249, 178, 61, 0.12)',
        }}
      />
    )}
    <View
      style={[
        styles.innerGlassBevel,
        {
          borderColor: isDark
            ? 'rgba(255, 255, 255, 0.08)'
            : 'rgba(255, 255, 255, 0.70)',
        },
      ]}
    />
    {children}
  </View>
);

const SectionDivider: React.FC<{
  badge: string;
  accentColor: string;
  bgTint: string;
  borderTint: string;
  rightText?: string;
  isDark: boolean;
}> = ({ badge, accentColor, bgTint, borderTint, rightText, isDark }) => (
  <View style={styles.sectionDividerContainer}>
    <View
      style={[
        styles.sectionDividerBadge,
        { backgroundColor: bgTint, borderColor: borderTint },
      ]}
    >
      <Text
        style={[styles.sectionDividerBadgeText, { color: accentColor }]}
        numberOfLines={1}
      >
        {badge}
      </Text>
    </View>
    <View
      style={[
        styles.sectionDividerLine,
        {
          backgroundColor: isDark
            ? 'rgba(255,255,255,0.1)'
            : 'rgba(148,163,184,0.28)',
        },
      ]}
    />
    {rightText ? (
      <Text
        style={[
          styles.sectionDividerRightText,
          { color: isDark ? '#94a3b8' : '#64748b' },
        ]}
        numberOfLines={1}
      >
        {rightText}
      </Text>
    ) : null}
  </View>
);

export const AnalyticsScreen: React.FC<{
  navigation?: any;
  onOpenSidebar?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  companyName?: string;
}> = ({
  navigation,
  onOpenSidebar,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  companyName = 'ASHIRWAD ENTERPRISES',
}) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();

  const [orders, setOrders] = useState<any[]>([]);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & interactive controls
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodKey>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [trendMode, setTrendMode] = useState<TrendMode>('bars');
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('spend');
  const [showMonthPicker, setShowMonthPicker] = useState(false);

  const loadAnalytics = useCallback(
    async (forceRefresh = false) => {
      try {
        const res = await analyticsApi.getUserAnalytics(
          user?.id || '',
          forceRefresh
        );
        setOrders(Array.isArray(res?.orders) ? res.orders : []);
        setWalletBalance(Number(res?.walletBalance || 0));
      } catch (_) {
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id]
  );

  useEffect(() => {
    loadAnalytics(false);
  }, [loadAnalytics]);

  // Android / navigation back button support for Month Picker Modal
  useEffect(() => {
    const onBack = () => {
      if (showMonthPicker) {
        setShowMonthPicker(false);
        return true;
      }
      return false;
    };
    const unregister = navigation?.registerBackHandler?.(onBack);
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => {
      unregister?.();
      sub.remove();
    };
  }, [navigation, showMonthPicker]);

  // Available months extracted from orders (matches website Analytics.jsx sorting)
  const availableMonths = useMemo(() => {
    const monthsMap = new Map<
      string,
      { key: string; label: string; shortLabel: string; count: number }
    >();
    orders.forEach((order) => {
      if (!order?.created_at) return;
      const d = new Date(order.created_at);
      if (isNaN(d.getTime())) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )}`;
      const label = d.toLocaleString('en-IN', {
        month: 'long',
        year: 'numeric',
      });
      const shortLabel = d.toLocaleString('en-IN', {
        month: 'short',
        year: '2-digit',
      });
      const prev = monthsMap.get(key);
      monthsMap.set(key, {
        key,
        label,
        shortLabel,
        count: (prev?.count || 0) + 1,
      });
    });
    return Array.from(monthsMap.values()).sort((a, b) =>
      b.key.localeCompare(a.key)
    );
  }, [orders]);

  // Period-filtered orders
  const periodOrders = useMemo(() => {
    if (selectedPeriod === 'all') return orders;
    const now = Date.now();
    if (selectedPeriod === '30d' || selectedPeriod === '90d') {
      const days = selectedPeriod === '30d' ? 30 : 90;
      const cutoff = now - days * 24 * 60 * 60 * 1000;
      return orders.filter(
        (o) => o?.created_at && new Date(o.created_at).getTime() >= cutoff
      );
    }
    const [year, month] = selectedPeriod.split('-').map(Number);
    return orders.filter((order) => {
      if (!order?.created_at) return false;
      const d = new Date(order.created_at);
      return d.getFullYear() === year && d.getMonth() + 1 === month;
    });
  }, [orders, selectedPeriod]);

  // Optional status filter inside the selected period
  const filteredOrders = useMemo(() => {
    if (selectedStatusFilter === 'ALL') return periodOrders;
    return periodOrders.filter(
      (o) => (o?.status || 'Pending') === selectedStatusFilter
    );
  }, [periodOrders, selectedStatusFilter]);

  // Full Commercial Analytics Computation (Website metrics + Advanced breakdowns)
  const stats = useMemo(() => {
    const source = filteredOrders;
    const totalOrders = source.length;
    const totalRevenue = source.reduce(
      (sum, o) => sum + Number(o?.total_amount || 0),
      0
    );
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const maxOrderValue = source.reduce(
      (max, o) => Math.max(max, Number(o?.total_amount || 0)),
      0
    );

    let slabSavings = 0;
    let offerSavings = 0;
    let couponSavings = 0;
    let totalSavings = 0;
    let gstPaid = 0;
    let walletUsed = 0;
    let totalUnits = 0;

    const ordersByStatus: Record<string, { count: number; amount: number }> =
      {};
    const paymentMix: Record<string, { count: number; amount: number }> = {
      RAZORPAY: { count: 0, amount: 0 },
      WALLET: { count: 0, amount: 0 },
      COD: { count: 0, amount: 0 },
    };
    let pickupOrders = 0;
    let deliveryOrders = 0;

    const monthlyMap = new Map<
      string,
      { key: string; label: string; spend: number; count: number }
    >();
    const productMap = new Map<
      string,
      { name: string; qty: number; spend: number; orders: number }
    >();

    source.forEach((order) => {
      const amt = Number(order?.total_amount || 0);
      const st = order?.status || 'Pending';
      if (!ordersByStatus[st]) ordersByStatus[st] = { count: 0, amount: 0 };
      ordersByStatus[st].count += 1;
      ordersByStatus[st].amount += amt;

      const sDisc = Number(order?.Slab_discount || 0);
      const oDisc = Number(order?.offer_discount || 0);
      const cDisc = Number(order?.coupon_discount || 0);
      const dTotal = Number(order?.discount_total || order?.discount_amount || 0);
      slabSavings += sDisc;
      offerSavings += oDisc;
      couponSavings += cDisc;
      totalSavings += dTotal > 0 ? dTotal : sDisc + oDisc + cDisc;

      gstPaid += Number(order?.gst_amount || 0);
      const wUsed = Number(order?.wallet_amount_used || 0);
      walletUsed += wUsed;

      // Payment mode bucket
      const pm = String(order?.payment_method || 'COD').toUpperCase();
      if (pm.includes('WALLET') || (wUsed > 0 && wUsed >= amt)) {
        paymentMix.WALLET.count += 1;
        paymentMix.WALLET.amount += amt;
      } else if (pm.includes('RAZORPAY') || pm.includes('ONLINE') || pm.includes('UPI') || pm.includes('CARD')) {
        paymentMix.RAZORPAY.count += 1;
        paymentMix.RAZORPAY.amount += amt;
      } else {
        paymentMix.COD.count += 1;
        paymentMix.COD.amount += amt;
      }

      if (
        order?.pickup_order ||
        String(order?.shipping_method || '').toLowerCase() === 'pickup'
      ) {
        pickupOrders += 1;
      } else {
        deliveryOrders += 1;
      }

      // Chronological Monthly Trend Bucket
      if (order?.created_at) {
        const d = new Date(order.created_at);
        if (!isNaN(d.getTime())) {
          const mKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
            2,
            '0'
          )}`;
          const mLabel = d.toLocaleString('en-IN', {
            month: 'short',
            year: 'numeric',
          });
          const cur = monthlyMap.get(mKey) || {
            key: mKey,
            label: mLabel,
            spend: 0,
            count: 0,
          };
          cur.spend += amt;
          cur.count += 1;
          monthlyMap.set(mKey, cur);
        }
      }

      // Line Items -> Top SKUs
      const seenInOrder = new Set<string>();
      const items = Array.isArray(order?.items) ? order.items : [];
      items.forEach((item: any) => {
        const name = String(
          item?.product_name || item?.name || item?.title || 'Wholesale SKU'
        ).trim();
        const qty = Number(item?.quantity || item?.qty || 1);
        const unitPrice = Number(item?.unit_price || item?.price || 0);
        const lineTotal =
          Number(item?.line_total || 0) || unitPrice * Math.max(1, qty);
        totalUnits += qty;

        const key = name.toLowerCase();
        const existing = productMap.get(key) || {
          name,
          qty: 0,
          spend: 0,
          orders: 0,
        };
        existing.qty += qty;
        existing.spend += lineTotal;
        if (!seenInOrder.has(key)) {
          existing.orders += 1;
          seenInOrder.add(key);
        }
        productMap.set(key, existing);
      });
    });

    const deliveredCount = ordersByStatus['Delivered']?.count || 0;
    const cancelledCount = ordersByStatus['Cancelled']?.count || 0;
    const activeCount = Math.max(0, totalOrders - deliveredCount - cancelledCount);
    const fulfillmentRate =
      totalOrders > 0 ? Math.round((deliveredCount / totalOrders) * 100) : 0;
    const grossBilled = totalRevenue + totalSavings;
    const savingsRate =
      grossBilled > 0 ? ((totalSavings / grossBilled) * 100).toFixed(1) : '0.0';

    const monthlyTrend = Array.from(monthlyMap.values()).sort((a, b) =>
      a.key.localeCompare(b.key)
    );
    const maxMonthSpend = Math.max(...monthlyTrend.map((m) => m.spend), 1);
    const maxMonthCount = Math.max(...monthlyTrend.map((m) => m.count), 1);
    const peakMonth =
      monthlyTrend.length > 0
        ? monthlyTrend.reduce((best, cur) =>
            cur.spend > best.spend ? cur : best
          )
        : null;

    let momDeltaPct: number | null = null;
    if (monthlyTrend.length >= 2) {
      const latest = monthlyTrend[monthlyTrend.length - 1].spend;
      const prior = monthlyTrend[monthlyTrend.length - 2].spend;
      if (prior > 0) {
        momDeltaPct = Math.round(((latest - prior) / prior) * 100);
      }
    }

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.spend - a.spend || b.qty - a.qty)
      .slice(0, 6);

    return {
      totalOrders,
      totalRevenue,
      avgOrderValue,
      maxOrderValue,
      deliveredCount,
      cancelledCount,
      activeCount,
      fulfillmentRate,
      totalSavings,
      slabSavings,
      offerSavings,
      couponSavings,
      savingsRate,
      gstPaid,
      walletUsed,
      totalUnits,
      ordersByStatus,
      paymentMix,
      pickupOrders,
      deliveryOrders,
      monthlyTrend,
      maxMonthSpend,
      maxMonthCount,
      peakMonth,
      momDeltaPct,
      topProducts,
      rewardPoints: Math.round(totalRevenue / 10),
    };
  }, [filteredOrders]);

  const selectedPeriodLabel = useMemo(() => {
    if (selectedPeriod === 'all') return 'All Time (Lifetime)';
    if (selectedPeriod === '30d') return 'Last 30 Days';
    if (selectedPeriod === '90d') return 'Last 90 Days';
    return (
      availableMonths.find((m) => m.key === selectedPeriod)?.label ||
      selectedPeriod
    );
  }, [selectedPeriod, availableMonths]);

  const handleExportReport = async () => {
    try {
      const partnerName =
        cleanCustomerName(user?.full_name) || 'Ashirwad Retailer';
      let report = `ASHIRWAD ENTERPRISES — COMMERCIAL ANALYTICS REPORT\n`;
      report += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      report += `Partner: ${partnerName} (${user?.email || 'Verified'})\n`;
      report += `Period: ${selectedPeriodLabel}\n`;
      if (selectedStatusFilter !== 'ALL') {
        report += `Status Filter: ${selectedStatusFilter}\n`;
      }
      report += `Generated: ${new Date().toLocaleString('en-IN')}\n\n`;
      report += `KEY PERFORMANCE SUMMARY\n`;
      report += `• Total Orders: ${stats.totalOrders}\n`;
      report += `• Total Spending: ${fmtINR(stats.totalRevenue)}\n`;
      report += `• Avg Order Value: ${fmtINR(stats.avgOrderValue)}\n`;
      report += `• Delivered Orders: ${stats.deliveredCount} (${stats.fulfillmentRate}%)\n`;
      report += `• Wholesale Savings: ${fmtINR(stats.totalSavings)} (${stats.savingsRate}%)\n`;
      report += `• Partner Points: ${stats.rewardPoints.toLocaleString('en-IN')} pts\n\n`;

      if (Object.keys(stats.ordersByStatus).length > 0) {
        report += `ORDER STATUS BREAKDOWN\n`;
        Object.entries(stats.ordersByStatus).forEach(([status, info]) => {
          const pct =
            stats.totalOrders > 0
              ? ((info.count / stats.totalOrders) * 100).toFixed(1)
              : '0.0';
          report += `• ${status}: ${info.count} orders (${pct}%) — ${fmtINR(info.amount)}\n`;
        });
        report += `\n`;
      }

      if (stats.topProducts.length > 0) {
        report += `TOP PURCHASED WHOLESALE SKUS\n`;
        stats.topProducts.slice(0, 5).forEach((p, idx) => {
          report += `${idx + 1}. ${p.name} — ${p.qty} units (${fmtINR(p.spend)})\n`;
        });
      }
      report += `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      report += `Ashirwad Connect • PepsiCo Distribution Analytics`;

      await Share.share({
        title: `Wholesale Analytics - ${selectedPeriodLabel}`,
        message: report,
      });
    } catch (_) {}
  };

  const fullName = cleanCustomerName(user?.full_name) || 'Ashirwad Retailer';
  const isPremium = isCustomerPremium(user);

  if (loading && orders.length === 0) {
    return (
      <View style={[styles.screenContainer, { backgroundColor: 'transparent' }]}>
        <BlurredAmbientBackground />
        <AshirwadGlobalHeader
          showBack={true}
          onBack={() => {
            if (navigation?.canGoBack?.()) {
              navigation.goBack();
            } else {
              navigation?.navigate?.('Home');
            }
          }}
          onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
          onOpenNotifications={onOpenNotifications || (() => navigation?.navigate?.('Notifications'))}
          unreadNotificationsCount={unreadNotificationsCount}
          title="Analytics & Insights"
          subtitle={companyName || 'ASHIRWAD ENTERPRISES'}
          titleAlign="center"
          showNotificationBell={true}
        />
        <View style={styles.centerLoader}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text
            style={{
              marginTop: 12,
              fontSize: 13,
              fontWeight: '700',
              color: theme.textMuted,
            }}
          >
            Crunching wholesale analytics...
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screenContainer, { backgroundColor: 'transparent' }]}>
      <BlurredAmbientBackground />

      <AshirwadGlobalHeader
        showBack={true}
        onBack={() => {
          if (navigation?.canGoBack?.()) {
            navigation.goBack();
          } else {
            navigation?.navigate?.('Home');
          }
        }}
        onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
        onOpenNotifications={onOpenNotifications || (() => navigation?.navigate?.('Notifications'))}
        unreadNotificationsCount={unreadNotificationsCount}
        title="Analytics & Insights"
        subtitle={companyName || 'ASHIRWAD ENTERPRISES'}
        titleAlign="center"
        showNotificationBell={true}
        showExportAction={true}
        onExport={handleExportReport}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: 150 }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        overScrollMode="always"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAnalytics(true);
            }}
            tintColor={theme.primary}
          />
        }
      >
        {/* =====================================================================
            00 · EXECUTIVE ANALYTICS CONSOLE (Matches HomeScreenNewUI Hero Card)
           ===================================================================== */}
        <GlassSectionCard isDark={isDark} withAmbientGlow={true}>
          <View style={styles.consoleProfileRow}>
            <View style={styles.consoleAvatarSquircle}>
              {user?.profile_photo_url ? (
                <Image
                  source={{ uri: user.profile_photo_url }}
                  style={styles.consoleAvatarImg}
                />
              ) : (
                <Text style={styles.consoleAvatarLetter}>
                  {fullName.charAt(0).toUpperCase()}
                </Text>
              )}
              <View style={styles.consoleAvatarCheck}>
                <Text style={styles.consoleAvatarCheckText}>📊</Text>
              </View>
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.consoleNameRow}>
                <Text
                  style={[
                    styles.consoleUserName,
                    { color: isDark ? '#f8fafc' : '#0f172a' },
                  ]}
                  numberOfLines={2}
                >
                  {fullName}
                </Text>
                {isPremium ? (
                  <View style={styles.vipGoldChip}>
                    <Text style={styles.vipGoldChipText}>👑 VIP GOLD</Text>
                  </View>
                ) : (
                  <View style={styles.verifiedPartnerPill}>
                    <Text style={styles.verifiedPartnerText}>● Commercial</Text>
                  </View>
                )}
              </View>

              <Text
                style={[
                  styles.consoleSubtitle,
                  { color: isDark ? '#94a3b8' : '#64748b' },
                ]}
                numberOfLines={2}
              >
                Business Spend, Savings & Order Telemetry
              </Text>

              <View style={[styles.consoleMetaRow, { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }]}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setShowMonthPicker(true)}
                  style={[
                    styles.consolePeriodChip,
                    {
                      backgroundColor: isDark
                        ? 'rgba(30, 41, 59, 0.85)'
                        : 'rgba(255, 247, 237, 0.95)',
                      borderColor: isDark ? '#475569' : '#fed7aa',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.consolePeriodChipText,
                      { color: isDark ? '#fdba74' : '#c2410c' },
                    ]}
                  >
                    📅 {selectedPeriodLabel} ▾
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setRefreshing(true);
                    loadAnalytics(true);
                  }}
                  style={[
                    styles.consolePeriodChip,
                    {
                      backgroundColor: isDark
                        ? 'rgba(30, 41, 59, 0.85)'
                        : '#f8fafc',
                      borderColor: isDark ? '#475569' : '#e2e8f0',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.consolePeriodChipText,
                      { color: isDark ? '#93c5fd' : '#004b93' },
                    ]}
                  >
                    ↻ Sync
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Integrated 3-Column Glass Telemetry Pod */}
          <View
            style={[
              styles.consoleStatusPod,
              {
                backgroundColor: isDark
                  ? 'rgba(30, 41, 59, 0.65)'
                  : 'rgba(255, 255, 255, 0.74)',
                borderColor: isDark
                  ? 'rgba(255, 255, 255, 0.10)'
                  : 'rgba(226, 218, 204, 0.70)',
              },
            ]}
          >
            <View style={styles.consoleStatCell}>
              <Text
                style={[
                  styles.consoleStatLabel,
                  { color: isDark ? '#94a3b8' : '#64748b' },
                ]}
              >
                FULFILLMENT
              </Text>
              <Text
                style={[styles.consoleStatValue, { color: '#10b981' }]}
                numberOfLines={1}
              >
                {stats.fulfillmentRate}%
              </Text>
            </View>

            <View
              style={[
                styles.consoleStatSep,
                { backgroundColor: isDark ? '#334155' : '#e2e8f0' },
              ]}
            />

            <View style={styles.consoleStatCell}>
              <Text
                style={[
                  styles.consoleStatLabel,
                  { color: isDark ? '#94a3b8' : '#64748b' },
                ]}
              >
                SAVINGS RATE
              </Text>
              <Text
                style={[styles.consoleStatValue, { color: '#2563eb' }]}
                numberOfLines={1}
              >
                {stats.savingsRate}%
              </Text>
            </View>

            <View
              style={[
                styles.consoleStatSep,
                { backgroundColor: isDark ? '#334155' : '#e2e8f0' },
              ]}
            />

            <TouchableOpacity
              style={styles.consoleStatCell}
              activeOpacity={0.75}
              onPress={() => navigation?.navigate?.('Wallet')}
            >
              <Text
                style={[
                  styles.consoleStatLabel,
                  { color: isDark ? '#94a3b8' : '#64748b' },
                ]}
              >
                REWARD PTS
              </Text>
              <Text
                style={[styles.consoleStatValue, { color: '#f59e0b' }]}
                numberOfLines={1}
              >
                {stats.rewardPoints.toLocaleString('en-IN')}
              </Text>
            </TouchableOpacity>
          </View>
        </GlassSectionCard>

        {/* =====================================================================
            FROSTED MONTH / PERIOD SELECTOR BAR (Website Filter Parity)
           ===================================================================== */}
        <View style={styles.periodBarWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.periodScrollContainer,
              {
                backgroundColor: isDark
                  ? 'rgba(15, 23, 42, 0.72)'
                  : 'rgba(255, 255, 255, 0.85)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2dacc',
              },
            ]}
          >
            {[
              { key: 'all', label: `✦ All Time (${orders.length})` },
              { key: '30d', label: '⏱️ Last 30D' },
              { key: '90d', label: '📆 Last 90D' },
              ...availableMonths.map((m) => ({
                key: m.key,
                label: `${m.shortLabel} (${m.count})`,
              })),
            ].map((pill) => {
              const active = selectedPeriod === pill.key;
              return (
                <TouchableOpacity
                  key={pill.key}
                  onPress={() => {
                    setSelectedPeriod(pill.key);
                    setSelectedStatusFilter('ALL');
                  }}
                  activeOpacity={0.78}
                  style={[
                    styles.periodPill,
                    active
                      ? { backgroundColor: '#f0641c', borderColor: '#f0641c' }
                      : {
                          backgroundColor: isDark
                            ? 'rgba(30, 41, 59, 0.55)'
                            : 'rgba(241, 245, 249, 0.85)',
                          borderColor: 'transparent',
                        },
                  ]}
                >
                  <Text
                    style={[
                      styles.periodPillText,
                      {
                        color: active
                          ? '#ffffff'
                          : isDark
                          ? '#cbd5e1'
                          : '#475569',
                      },
                    ]}
                  >
                    {pill.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Active Status Filter Pill if narrowed */}
        {selectedStatusFilter !== 'ALL' && (
          <View style={styles.activeFilterBanner}>
            <Text style={styles.activeFilterText}>
              Filtered by status: {selectedStatusFilter} ({filteredOrders.length}{' '}
              orders)
            </Text>
            <TouchableOpacity
              onPress={() => setSelectedStatusFilter('ALL')}
              style={styles.clearFilterBtn}
            >
              <Text style={styles.clearFilterBtnText}>Clear Filter ✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Empty State matching Website */}
        {orders.length === 0 ? (
          <GlassSectionCard isDark={isDark} style={{ alignItems: 'center', paddingVertical: 38 }}>
            <Text style={{ fontSize: 44, marginBottom: 12 }}>📊</Text>
            <Text
              style={[
                styles.emptyTitle,
                { color: isDark ? '#f8fafc' : '#0f172a' },
              ]}
            >
              No Orders Yet
            </Text>
            <Text
              style={[
                styles.emptySub,
                { color: isDark ? '#94a3b8' : '#64748b' },
              ]}
            >
              Start placing wholesale orders to unlock your spending trends, slab savings, and top SKU insights.
            </Text>
            <TouchableOpacity
              style={styles.emptyCtaBtn}
              onPress={() => navigation?.navigate?.('Catalog')}
              activeOpacity={0.85}
            >
              <Text style={styles.emptyCtaText}>Browse Catalog ➔</Text>
            </TouchableOpacity>
          </GlassSectionCard>
        ) : (
          <>
            {/* =================================================================
                01 · KEY COMMERCIAL METRICS (Website 4 Cards + Financial Strip)
               ================================================================= */}
            <SectionDivider
              badge="01 · PERFORMANCE SNAPSHOT"
              accentColor="#0284c7"
              bgTint={
                isDark ? 'rgba(2, 132, 199, 0.16)' : 'rgba(224, 242, 254, 0.9)'
              }
              borderTint={
                isDark
                  ? 'rgba(56, 189, 248, 0.35)'
                  : 'rgba(125, 211, 252, 0.8)'
              }
              rightText={
                stats.momDeltaPct !== null
                  ? `MoM: ${stats.momDeltaPct >= 0 ? '+' : ''}${stats.momDeltaPct}%`
                  : selectedPeriod === 'all'
                  ? 'Lifetime'
                  : 'Period'
              }
              isDark={isDark}
            />

            <View style={styles.kpiGrid}>
              {/* Total Orders */}
              <View
                style={[
                  styles.kpiCard,
                  {
                    backgroundColor: isDark
                      ? 'rgba(30, 58, 138, 0.25)'
                      : 'rgba(239, 246, 255, 0.92)',
                    borderColor: isDark
                      ? 'rgba(59, 130, 246, 0.35)'
                      : 'rgba(147, 197, 253, 0.8)',
                  },
                ]}
              >
                <View style={styles.kpiTopRow}>
                  <Text
                    style={[
                      styles.kpiTitle,
                      { color: isDark ? '#93c5fd' : '#1e40af' },
                    ]}
                  >
                    TOTAL ORDERS
                  </Text>
                  <Text style={styles.kpiIcon}>📦</Text>
                </View>
                <Text style={[styles.kpiValue, { color: '#3b82f6' }]}>
                  {stats.totalOrders}
                </Text>
                <Text
                  style={[
                    styles.kpiSub,
                    { color: isDark ? '#94a3b8' : '#475569' },
                  ]}
                  numberOfLines={1}
                >
                  {stats.activeCount} active • {stats.cancelledCount} cancelled
                </Text>
              </View>

              {/* Total Spending */}
              <View
                style={[
                  styles.kpiCard,
                  {
                    backgroundColor: isDark
                      ? 'rgba(88, 28, 135, 0.25)'
                      : 'rgba(245, 243, 255, 0.92)',
                    borderColor: isDark
                      ? 'rgba(139, 92, 246, 0.35)'
                      : 'rgba(196, 181, 253, 0.8)',
                  },
                ]}
              >
                <View style={styles.kpiTopRow}>
                  <Text
                    style={[
                      styles.kpiTitle,
                      { color: isDark ? '#c4b5fd' : '#5b21b6' },
                    ]}
                  >
                    TOTAL SPENDING
                  </Text>
                  <Text style={styles.kpiIcon}>💰</Text>
                </View>
                <Text
                  style={[styles.kpiValue, { color: '#8b5cf6' }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {fmtINR(stats.totalRevenue)}
                </Text>
                <Text
                  style={[
                    styles.kpiSub,
                    { color: isDark ? '#94a3b8' : '#475569' },
                  ]}
                  numberOfLines={1}
                >
                  {stats.totalUnits} total units ordered
                </Text>
              </View>

              {/* Avg Order Value */}
              <View
                style={[
                  styles.kpiCard,
                  {
                    backgroundColor: isDark
                      ? 'rgba(120, 53, 15, 0.25)'
                      : 'rgba(255, 251, 235, 0.92)',
                    borderColor: isDark
                      ? 'rgba(245, 158, 11, 0.35)'
                      : 'rgba(253, 230, 138, 0.85)',
                  },
                ]}
              >
                <View style={styles.kpiTopRow}>
                  <Text
                    style={[
                      styles.kpiTitle,
                      { color: isDark ? '#fcd34d' : '#92400e' },
                    ]}
                  >
                    AVG ORDER VALUE
                  </Text>
                  <Text style={styles.kpiIcon}>📈</Text>
                </View>
                <Text
                  style={[styles.kpiValue, { color: '#f59e0b' }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {fmtINR(stats.avgOrderValue)}
                </Text>
                <Text
                  style={[
                    styles.kpiSub,
                    { color: isDark ? '#94a3b8' : '#475569' },
                  ]}
                  numberOfLines={1}
                >
                  Peak order: {fmtINR(stats.maxOrderValue)}
                </Text>
              </View>

              {/* Delivered */}
              <View
                style={[
                  styles.kpiCard,
                  {
                    backgroundColor: isDark
                      ? 'rgba(6, 78, 59, 0.25)'
                      : 'rgba(240, 253, 244, 0.92)',
                    borderColor: isDark
                      ? 'rgba(16, 185, 129, 0.35)'
                      : 'rgba(167, 243, 208, 0.85)',
                  },
                ]}
              >
                <View style={styles.kpiTopRow}>
                  <Text
                    style={[
                      styles.kpiTitle,
                      { color: isDark ? '#6ee7b7' : '#065f46' },
                    ]}
                  >
                    DELIVERED
                  </Text>
                  <Text style={styles.kpiIcon}>✅</Text>
                </View>
                <Text style={[styles.kpiValue, { color: '#10b981' }]}>
                  {stats.deliveredCount}
                </Text>
                <Text
                  style={[
                    styles.kpiSub,
                    { color: isDark ? '#94a3b8' : '#475569' },
                  ]}
                  numberOfLines={1}
                >
                  {stats.fulfillmentRate}% completion rate
                </Text>
              </View>
            </View>

            {/* Quick Financial Summary Strip */}
            <GlassSectionCard isDark={isDark} style={{ paddingVertical: 14 }}>
              <View style={styles.finStripRow}>
                <View style={styles.finStripCol}>
                  <Text
                    style={[
                      styles.finStripLabel,
                      { color: isDark ? '#94a3b8' : '#64748b' },
                    ]}
                  >
                    WHOLESALE SAVINGS
                  </Text>
                  <Text style={[styles.finStripVal, { color: '#16a34a' }]}>
                    {fmtINR(stats.totalSavings)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.finStripDivider,
                    { backgroundColor: isDark ? '#334155' : '#e2e8f0' },
                  ]}
                />
                <View style={styles.finStripCol}>
                  <Text
                    style={[
                      styles.finStripLabel,
                      { color: isDark ? '#94a3b8' : '#64748b' },
                    ]}
                  >
                    WALLET USED
                  </Text>
                  <Text style={[styles.finStripVal, { color: '#2563eb' }]}>
                    {fmtINR(stats.walletUsed)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.finStripDivider,
                    { backgroundColor: isDark ? '#334155' : '#e2e8f0' },
                  ]}
                />
                <View style={styles.finStripCol}>
                  <Text
                    style={[
                      styles.finStripLabel,
                      { color: isDark ? '#94a3b8' : '#64748b' },
                    ]}
                  >
                    WALLET BAL
                  </Text>
                  <Text
                    style={[
                      styles.finStripVal,
                      { color: isDark ? '#f8fafc' : '#0f172a' },
                    ]}
                  >
                    {fmtINR(walletBalance)}
                  </Text>
                </View>
              </View>
            </GlassSectionCard>

            {/* =================================================================
                02 · ORDERS BY STATUS BREAKDOWN (Exact Website Feature)
               ================================================================= */}
            <SectionDivider
              badge="02 · ORDERS BY STATUS"
              accentColor="#7c3aed"
              bgTint={
                isDark
                  ? 'rgba(124, 58, 237, 0.16)'
                  : 'rgba(243, 232, 255, 0.92)'
              }
              borderTint={
                isDark
                  ? 'rgba(167, 139, 250, 0.35)'
                  : 'rgba(216, 180, 254, 0.85)'
              }
              rightText="Tap status to filter"
              isDark={isDark}
            />

            <GlassSectionCard isDark={isDark}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionHeaderLeft}>
                  <Text
                    style={[
                      styles.sectionCardTitle,
                      { color: isDark ? '#f8fafc' : '#0f172a' },
                    ]}
                  >
                    📋 Order Lifecycle Distribution
                  </Text>
                  <Text
                    style={[
                      styles.sectionCardSub,
                      { color: isDark ? '#94a3b8' : '#64748b' },
                    ]}
                  >
                    Tap any stage below to isolate those orders across metrics
                  </Text>
                </View>
              </View>

              {Object.keys(stats.ordersByStatus).length === 0 ? (
                <Text style={{ color: theme.textMuted, fontSize: 12.5 }}>
                  No orders in this selected period.
                </Text>
              ) : (
                <View style={styles.statusGrid}>
                  {Object.entries(stats.ordersByStatus).map(
                    ([status, info]) => {
                      const cfg = STATUS_META[status] || {
                        color: '#64748b',
                        bgLight: '#f8fafc',
                        bgDark: 'rgba(30,41,59,0.55)',
                        icon: '📦',
                      };
                      const pct =
                        stats.totalOrders > 0
                          ? ((info.count / stats.totalOrders) * 100).toFixed(1)
                          : '0.0';
                      const isSelected = selectedStatusFilter === status;

                      return (
                        <TouchableOpacity
                          key={status}
                          activeOpacity={0.8}
                          onPress={() =>
                            setSelectedStatusFilter(isSelected ? 'ALL' : status)
                          }
                          style={[
                            styles.statusItemCard,
                            {
                              backgroundColor: isDark ? cfg.bgDark : cfg.bgLight,
                              borderColor: isSelected
                                ? cfg.color
                                : `${cfg.color}40`,
                              borderWidth: isSelected ? 2 : 1,
                            },
                          ]}
                        >
                          <View style={styles.statusItemTop}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                              <Text style={{ fontSize: 13 }}>{cfg.icon}</Text>
                              <Text
                                style={[
                                  styles.statusItemLabel,
                                  { color: cfg.color },
                                ]}
                                numberOfLines={1}
                              >
                                {status}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.statusItemPct,
                                { color: isDark ? '#cbd5e1' : '#475569' },
                              ]}
                            >
                              {pct}%
                            </Text>
                          </View>

                          <View style={styles.statusItemMid}>
                            <Text
                              style={[
                                styles.statusItemCount,
                                { color: cfg.color },
                              ]}
                            >
                              {info.count}
                            </Text>
                            <Text
                              style={[
                                styles.statusItemAmt,
                                { color: isDark ? '#94a3b8' : '#64748b' },
                              ]}
                              numberOfLines={1}
                            >
                              {fmtINR(info.amount)}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.statusTrack,
                              {
                                backgroundColor: isDark
                                  ? 'rgba(15,23,42,0.5)'
                                  : 'rgba(255,255,255,0.85)',
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.statusFill,
                                {
                                  width: `${Math.min(100, Number(pct))}%`,
                                  backgroundColor: cfg.color,
                                },
                              ]}
                            />
                          </View>
                        </TouchableOpacity>
                      );
                    }
                  )}
                </View>
              )}
            </GlassSectionCard>

            {/* =================================================================
                03 · MONTHLY SPENDING TREND (Website Horizontal + Mobile Columns)
               ================================================================= */}
            {stats.monthlyTrend.length > 0 && (
              <>
                <SectionDivider
                  badge="03 · MONTHLY SPENDING TREND"
                  accentColor="#ea580c"
                  bgTint={
                    isDark
                      ? 'rgba(234, 88, 12, 0.16)'
                      : 'rgba(255, 237, 213, 0.92)'
                  }
                  borderTint={
                    isDark
                      ? 'rgba(251, 146, 60, 0.35)'
                      : 'rgba(253, 186, 116, 0.85)'
                  }
                  rightText={
                    stats.peakMonth
                      ? `Peak: ${stats.peakMonth.label}`
                      : undefined
                  }
                  isDark={isDark}
                />

                <GlassSectionCard isDark={isDark}>
                  <View style={styles.trendHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.sectionCardTitle,
                          { color: isDark ? '#f8fafc' : '#0f172a' },
                        ]}
                      >
                        💳 Purchasing Trajectory
                      </Text>
                      <Text
                        style={[
                          styles.sectionCardSub,
                          { color: isDark ? '#94a3b8' : '#64748b' },
                        ]}
                      >
                        Tap a month to drill down into that month
                      </Text>
                    </View>

                    {/* View & Metric Toggles */}
                    <View style={styles.trendToggleGroup}>
                      <TouchableOpacity
                        onPress={() =>
                          setTrendMetric(
                            trendMetric === 'spend' ? 'orders' : 'spend'
                          )
                        }
                        style={[
                          styles.trendMiniToggle,
                          {
                            backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                            borderColor: isDark ? '#334155' : '#e2e8f0',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.trendMiniToggleText,
                            { color: isDark ? '#e2e8f0' : '#334155' },
                          ]}
                        >
                          {trendMetric === 'spend' ? '₹ Spend' : '# Orders'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() =>
                          setTrendMode(trendMode === 'bars' ? 'columns' : 'bars')
                        }
                        style={[
                          styles.trendMiniToggle,
                          {
                            backgroundColor: isDark
                              ? 'rgba(249,115,22,0.18)'
                              : '#fff7ed',
                            borderColor: isDark ? '#fb923c' : '#fed7aa',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.trendMiniToggleText,
                            { color: isDark ? '#fdba74' : '#c2410c' },
                          ]}
                        >
                          {trendMode === 'bars' ? '📊 List' : '📈 Chart'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {trendMode === 'bars' ? (
                    <View style={{ gap: 14, marginTop: 10 }}>
                      {stats.monthlyTrend.map((m) => {
                        const val =
                          trendMetric === 'spend' ? m.spend : m.count;
                        const maxVal =
                          trendMetric === 'spend'
                            ? stats.maxMonthSpend
                            : stats.maxMonthCount;
                        const pct = Math.max(
                          6,
                          Math.round((val / Math.max(1, maxVal)) * 100)
                        );
                        const isSelectedMonth = selectedPeriod === m.key;

                        return (
                          <TouchableOpacity
                            key={m.key}
                            activeOpacity={0.78}
                            onPress={() =>
                              setSelectedPeriod(
                                isSelectedMonth ? 'all' : m.key
                              )
                            }
                            style={styles.horizTrendRow}
                          >
                            <View style={styles.horizTrendTop}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Text
                                  style={[
                                    styles.horizTrendMonth,
                                    {
                                      color: isSelectedMonth
                                        ? '#f0641c'
                                        : isDark
                                        ? '#f1f5f9'
                                        : '#1e293b',
                                    },
                                  ]}
                                >
                                  {m.label}
                                </Text>
                                <Text
                                  style={[
                                    styles.horizTrendOrdersTag,
                                    { color: isDark ? '#94a3b8' : '#64748b' },
                                  ]}
                                >
                                  ({m.count} {m.count === 1 ? 'order' : 'orders'})
                                </Text>
                              </View>
                              <Text style={styles.horizTrendVal}>
                                {trendMetric === 'spend'
                                  ? fmtINR(m.spend)
                                  : `${m.count} orders`}
                              </Text>
                            </View>

                            <View
                              style={[
                                styles.horizTrack,
                                {
                                  backgroundColor: isDark
                                    ? '#1e293b'
                                    : '#f1f5f9',
                                },
                              ]}
                            >
                              <View
                                style={[
                                  styles.horizFill,
                                  {
                                    width: `${pct}%`,
                                    backgroundColor: isSelectedMonth
                                      ? '#ea580c'
                                      : '#f97316',
                                  },
                                ]}
                              />
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ) : (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.columnsContainer}
                    >
                      {stats.monthlyTrend.map((m) => {
                        const val =
                          trendMetric === 'spend' ? m.spend : m.count;
                        const maxVal =
                          trendMetric === 'spend'
                            ? stats.maxMonthSpend
                            : stats.maxMonthCount;
                        const heightPct = Math.max(
                          14,
                          Math.round((val / Math.max(1, maxVal)) * 100)
                        );
                        const isSelectedMonth = selectedPeriod === m.key;
                        return (
                          <TouchableOpacity
                            key={m.key}
                            activeOpacity={0.8}
                            onPress={() =>
                              setSelectedPeriod(
                                isSelectedMonth ? 'all' : m.key
                              )
                            }
                            style={styles.barColumn}
                          >
                            <Text
                              style={[
                                styles.barValue,
                                { color: isDark ? '#cbd5e1' : '#475569' },
                              ]}
                              numberOfLines={1}
                            >
                              {trendMetric === 'spend'
                                ? fmtINR(m.spend)
                                : m.count}
                            </Text>
                            <View
                              style={[
                                styles.barTrack,
                                {
                                  backgroundColor: isDark
                                    ? '#1e293b'
                                    : 'rgba(15,23,42,0.06)',
                                },
                              ]}
                            >
                              <View
                                style={[
                                  styles.barFill,
                                  {
                                    height: `${heightPct}%`,
                                    backgroundColor: isSelectedMonth
                                      ? '#ea580c'
                                      : '#f97316',
                                  },
                                ]}
                              />
                            </View>
                            <Text
                              style={[
                                styles.barMonth,
                                {
                                  color: isSelectedMonth
                                    ? '#f0641c'
                                    : isDark
                                    ? '#f1f5f9'
                                    : '#1e293b',
                                },
                              ]}
                            >
                              {m.label.split(' ')[0]}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  )}
                </GlassSectionCard>
              </>
            )}

            {/* =================================================================
                04 · SAVINGS, PAYMENT & FULFILLMENT INTELLIGENCE
               ================================================================= */}
            <SectionDivider
              badge="04 · SAVINGS & PAYMENT MIX"
              accentColor="#059669"
              bgTint={
                isDark
                  ? 'rgba(5, 150, 105, 0.16)'
                  : 'rgba(209, 250, 229, 0.92)'
              }
              borderTint={
                isDark
                  ? 'rgba(52, 211, 153, 0.35)'
                  : 'rgba(110, 231, 183, 0.85)'
              }
              rightText={`${stats.savingsRate}% Saved`}
              isDark={isDark}
            />

            <GlassSectionCard isDark={isDark}>
              <Text
                style={[
                  styles.sectionCardTitle,
                  { color: isDark ? '#f8fafc' : '#0f172a', marginBottom: 12 },
                ]}
              >
                💳 Payment Channel & Fulfillment Split
              </Text>

              {[
                {
                  key: 'RAZORPAY',
                  label: 'Online / Razorpay & UPI',
                  color: '#2563eb',
                  icon: '⚡',
                },
                {
                  key: 'WALLET',
                  label: 'Ashirwad Commercial Wallet',
                  color: '#059669',
                  icon: '💳',
                },
                {
                  key: 'COD',
                  label: 'Cash on Delivery (COD)',
                  color: '#f59e0b',
                  icon: '💵',
                },
              ].map((pm) => {
                const info = stats.paymentMix[pm.key] || {
                  count: 0,
                  amount: 0,
                };
                const pct =
                  stats.totalOrders > 0
                    ? Math.round((info.count / stats.totalOrders) * 100)
                    : 0;
                return (
                  <View key={pm.key} style={styles.mixRow}>
                    <View style={styles.mixLabelRow}>
                      <Text
                        style={[
                          styles.mixLabelText,
                          { color: isDark ? '#e2e8f0' : '#1e293b' },
                        ]}
                      >
                        {pm.icon} {pm.label}
                      </Text>
                      <Text
                        style={[
                          styles.mixValText,
                          { color: isDark ? '#94a3b8' : '#475569' },
                        ]}
                      >
                        {info.count} ({pct}%) • {fmtINR(info.amount)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.mixTrack,
                        { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' },
                      ]}
                    >
                      <View
                        style={[
                          styles.mixFill,
                          { width: `${pct}%`, backgroundColor: pm.color },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}

              {/* Delivery vs Pickup pill row */}
              <View style={styles.fulfillSplitRow}>
                <View
                  style={[
                    styles.fulfillChip,
                    {
                      backgroundColor: isDark
                        ? 'rgba(30,41,59,0.75)'
                        : '#f8fafc',
                      borderColor: isDark ? '#334155' : '#e2e8f0',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.fulfillChipLabel,
                      { color: isDark ? '#94a3b8' : '#64748b' },
                    ]}
                  >
                    🚚 Doorstep Delivery
                  </Text>
                  <Text
                    style={[
                      styles.fulfillChipVal,
                      { color: isDark ? '#f8fafc' : '#0f172a' },
                    ]}
                  >
                    {stats.deliveryOrders} orders
                  </Text>
                </View>

                <View
                  style={[
                    styles.fulfillChip,
                    {
                      backgroundColor: isDark
                        ? 'rgba(30,41,59,0.75)'
                        : '#f8fafc',
                      borderColor: isDark ? '#334155' : '#e2e8f0',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.fulfillChipLabel,
                      { color: isDark ? '#94a3b8' : '#64748b' },
                    ]}
                  >
                    🏪 Self Pickup
                  </Text>
                  <Text
                    style={[
                      styles.fulfillChipVal,
                      { color: isDark ? '#f8fafc' : '#0f172a' },
                    ]}
                  >
                    {stats.pickupOrders} orders
                  </Text>
                </View>
              </View>

              {/* Dynamic Wholesale Margin Optimization Banner */}
              <View
                style={[
                  styles.marginBanner,
                  {
                    backgroundColor: isDark
                      ? 'rgba(6, 78, 59, 0.35)'
                      : '#f0fdf4',
                    borderColor: isDark
                      ? 'rgba(16, 185, 129, 0.35)'
                      : '#bbf7d0',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.marginBannerTitle,
                    { color: isDark ? '#6ee7b7' : '#166534' },
                  ]}
                >
                  💡 Wholesale Margin Optimization
                </Text>
                <Text
                  style={[
                    styles.marginBannerBody,
                    { color: isDark ? '#cbd5e1' : '#15803d' },
                  ]}
                >
                  {stats.totalSavings > 0
                    ? `You saved ${fmtINR(stats.totalSavings)} (${stats.savingsRate}% effective discount) across ${stats.totalOrders} orders (Slab: ${fmtINR(stats.slabSavings)}, Offers/Coupons: ${fmtINR(stats.offerSavings + stats.couponSavings)}). Combine multi-crate quantities in fewer orders to hit higher Tier-3 wholesale slabs.`
                    : `Unlock extra retail margin on PepsiCo crates by applying Tier-3 volume slabs (25+ units) and promo coupons in Checkout.`}
                </Text>
              </View>
            </GlassSectionCard>

            {/* =================================================================
                05 · TOP PURCHASED SKUS & RECENT ORDERS DRILLDOWN
               ================================================================= */}
            <SectionDivider
              badge="05 · TOP SKUS & RECENT ORDERS"
              accentColor="#2563eb"
              bgTint={
                isDark
                  ? 'rgba(37, 99, 235, 0.16)'
                  : 'rgba(219, 234, 254, 0.92)'
              }
              borderTint={
                isDark
                  ? 'rgba(96, 165, 250, 0.35)'
                  : 'rgba(147, 197, 253, 0.85)'
              }
              rightText={`${stats.topProducts.length} SKUs`}
              isDark={isDark}
            />

            {stats.topProducts.length > 0 && (
              <GlassSectionCard isDark={isDark}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionHeaderLeft}>
                    <Text
                      style={[
                        styles.sectionCardTitle,
                        { color: isDark ? '#f8fafc' : '#0f172a' },
                      ]}
                    >
                      🏆 Top Ordered Wholesale Products
                    </Text>
                    <Text
                      style={[
                        styles.sectionCardSub,
                        { color: isDark ? '#94a3b8' : '#64748b' },
                      ]}
                    >
                      Highest volume PepsiCo items in {selectedPeriodLabel}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => navigation?.navigate?.('Catalog')}
                    style={styles.smallActionLink}
                  >
                    <Text style={styles.smallActionLinkText}>Catalog ➔</Text>
                  </TouchableOpacity>
                </View>

                {stats.topProducts.map((item, idx) => (
                  <View
                    key={`${item.name}-${idx}`}
                    style={[
                      styles.topSkuRow,
                      idx < stats.topProducts.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: isDark
                          ? 'rgba(255,255,255,0.08)'
                          : 'rgba(226,232,240,0.7)',
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.rankBadge,
                        {
                          backgroundColor:
                            idx === 0
                              ? '#fef3c7'
                              : idx === 1
                              ? '#e2e8f0'
                              : idx === 2
                              ? '#ffedd5'
                              : isDark
                              ? '#1e293b'
                              : '#f1f5f9',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.rankBadgeText,
                          {
                            color:
                              idx === 0
                                ? '#92400e'
                                : idx === 2
                                ? '#9a3412'
                                : isDark && idx > 2
                                ? '#94a3b8'
                                : '#334155',
                          },
                        ]}
                      >
                        #{idx + 1}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.topSkuName,
                          { color: isDark ? '#f8fafc' : '#0f172a' },
                        ]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={[
                          styles.topSkuMeta,
                          { color: isDark ? '#94a3b8' : '#64748b' },
                        ]}
                      >
                        {item.qty} units • {item.orders}{' '}
                        {item.orders === 1 ? 'order' : 'orders'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.topSkuSpend,
                        { color: isDark ? '#f8fafc' : '#0f172a' },
                      ]}
                    >
                      {fmtINR(item.spend)}
                    </Text>
                  </View>
                ))}
              </GlassSectionCard>
            )}

            {/* Recent Orders Snapshot */}
            {filteredOrders.length > 0 && (
              <GlassSectionCard isDark={isDark}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionHeaderLeft}>
                    <Text
                      style={[
                        styles.sectionCardTitle,
                        { color: isDark ? '#f8fafc' : '#0f172a' },
                      ]}
                    >
                      🧾 Recent Orders in Period
                    </Text>
                    <Text
                      style={[
                        styles.sectionCardSub,
                        { color: isDark ? '#94a3b8' : '#64748b' },
                      ]}
                    >
                      Tap any order to open live tracking & invoice
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => navigation?.navigate?.('Orders')}
                    style={styles.smallActionLink}
                  >
                    <Text style={styles.smallActionLinkText}>All Orders ➔</Text>
                  </TouchableOpacity>
                </View>

                {filteredOrders.slice(0, 5).map((ord, idx) => {
                  const cfg = STATUS_META[ord?.status || 'Pending'] || {
                    color: '#64748b',
                    bgLight: '#f1f5f9',
                    bgDark: '#1e293b',
                    icon: '📦',
                  };
                  const itemCount = Array.isArray(ord?.items)
                    ? ord.items.reduce(
                        (s: number, i: any) =>
                          s + Number(i?.quantity || i?.qty || 1),
                        0
                      )
                    : 1;
                  return (
                    <TouchableOpacity
                      key={ord?.id || String(idx)}
                      activeOpacity={0.78}
                      onPress={() =>
                        navigation?.navigate?.('TrackOrder', {
                          orderId: ord?.id,
                        })
                      }
                      style={[
                        styles.recentOrderRow,
                        idx < Math.min(filteredOrders.length, 5) - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: isDark
                            ? 'rgba(255,255,255,0.08)'
                            : 'rgba(226,232,240,0.7)',
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={styles.recentOrderTop}>
                          <Text
                            style={[
                              styles.recentOrderId,
                              { color: isDark ? '#f8fafc' : '#0f172a' },
                            ]}
                          >
                            #{String(ord?.id || '').slice(0, 8).toUpperCase()}
                          </Text>
                          <View
                            style={[
                              styles.recentOrderBadge,
                              {
                                backgroundColor: isDark
                                  ? cfg.bgDark
                                  : cfg.bgLight,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.recentOrderBadgeText,
                                { color: cfg.color },
                              ]}
                            >
                              {ord?.status || 'Pending'}
                            </Text>
                          </View>
                        </View>
                        <Text
                          style={[
                            styles.recentOrderMeta,
                            { color: isDark ? '#94a3b8' : '#64748b' },
                          ]}
                        >
                          {itemCount} units •{' '}
                          {ord?.created_at
                            ? new Date(ord.created_at).toLocaleDateString(
                                'en-IN',
                                {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                }
                              )
                            : 'Recent'}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text
                          style={[
                            styles.recentOrderAmt,
                            { color: isDark ? '#f8fafc' : '#0f172a' },
                          ]}
                        >
                          {fmtINR(ord?.total_amount)}
                        </Text>
                        <Text style={styles.recentOrderTrack}>Track ›</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </GlassSectionCard>
            )}
          </>
        )}
      </ScrollView>

      {/* ── Month Picker Modal (Full Website Dropdown Parity) ── */}
      <Modal
        visible={showMonthPicker}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setShowMonthPicker(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.monthModalCard,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
            ]}
          >
            <View style={styles.monthModalHeader}>
              <View>
                <Text
                  style={[styles.monthModalTitle, { color: theme.textPrimary }]}
                >
                  📅 Filter Analytics by Month
                </Text>
                <Text
                  style={[styles.monthModalSub, { color: theme.textMuted }]}
                >
                  Choose lifetime, preset window, or specific billing month
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowMonthPicker(false)}
                style={[
                  styles.monthCloseBtn,
                  { backgroundColor: isDark ? '#334155' : '#f1f5f9' },
                ]}
              >
                <Text style={{ color: theme.textSecondary, fontWeight: '800' }}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 340 }}>
              {[
                {
                  key: 'all',
                  label: 'All Time (Lifetime Summary)',
                  count: orders.length,
                },
                {
                  key: '30d',
                  label: 'Last 30 Days',
                  count: null,
                },
                {
                  key: '90d',
                  label: 'Last 90 Days',
                  count: null,
                },
                ...availableMonths.map((m) => ({
                  key: m.key,
                  label: m.label,
                  count: m.count,
                })),
              ].map((opt) => {
                const active = selectedPeriod === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => {
                      setSelectedPeriod(opt.key);
                      setSelectedStatusFilter('ALL');
                      setShowMonthPicker(false);
                    }}
                    style={[
                      styles.monthOptionRow,
                      {
                        backgroundColor: active
                          ? isDark
                            ? 'rgba(249,115,22,0.18)'
                            : '#fff7ed'
                          : 'transparent',
                        borderColor: active
                          ? '#f97316'
                          : isDark
                          ? '#1e293b'
                          : '#f1f5f9',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.monthOptionLabel,
                        {
                          color: active ? '#ea580c' : theme.textPrimary,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {opt.count !== null && (
                      <View style={styles.monthCountBadge}>
                        <Text style={styles.monthCountBadgeText}>
                          {opt.count}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
  },
  centerLoader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Top Header Navigation Pills
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 14,
    marginBottom: 10,
    gap: 8,
  },
  headerPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  headerPillArrow: {
    fontSize: 13,
    fontWeight: '800',
  },
  headerPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  headerPillActive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  headerPillActiveText: {
    fontSize: 12.5,
    fontWeight: '800',
  },

  // Liquid Glass Card & Specular Borders (Matches SettingsScreen / HomeScreen)
  glassSectionCard: {
    marginHorizontal: 14,
    marginBottom: 12,
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 4,
  },
  topSpecularStreak: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1.5,
    borderRadius: 2,
    zIndex: 2,
  },
  innerGlassBevel: {
    position: 'absolute',
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    borderRadius: 21,
    borderWidth: 1,
    pointerEvents: 'none',
  },

  // Section Dividers
  sectionDividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 6,
    marginBottom: 10,
    gap: 8,
  },
  sectionDividerBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  sectionDividerBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  sectionDividerLine: {
    flex: 1,
    height: 1,
  },
  sectionDividerRightText: {
    fontSize: 10.5,
    fontWeight: '700',
  },

  // Console Hero Card
  consoleProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  consoleAvatarSquircle: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#ea580c',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  consoleAvatarImg: {
    width: 52,
    height: 52,
    borderRadius: 16,
  },
  consoleAvatarLetter: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
  },
  consoleAvatarCheck: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  consoleAvatarCheckText: {
    fontSize: 10,
  },
  consoleNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  consoleUserName: {
    fontSize: 16.5,
    fontWeight: '900',
    flexShrink: 1,
  },
  vipGoldChip: {
    backgroundColor: '#fef3c7',
    borderColor: '#f59e0b',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  vipGoldChipText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#92400e',
  },
  verifiedPartnerPill: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  verifiedPartnerText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#15803d',
  },
  consoleSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  consoleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  consolePeriodChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  consolePeriodChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  consoleStatusPod: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  consoleStatCell: {
    flex: 1,
    alignItems: 'center',
  },
  consoleStatLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  consoleStatValue: {
    fontSize: 15,
    fontWeight: '900',
    marginTop: 2,
  },
  consoleStatSep: {
    width: 1,
    height: 24,
  },

  // Period Selector Bar
  periodBarWrapper: {
    marginHorizontal: 14,
    marginBottom: 10,
  },
  periodScrollContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  periodPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  periodPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },

  activeFilterBanner: {
    marginHorizontal: 14,
    marginBottom: 10,
    backgroundColor: '#eff6ff',
    borderColor: '#93c5fd',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeFilterText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1e40af',
  },
  clearFilterBtn: {
    backgroundColor: '#1d4ed8',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  clearFilterBtnText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '800',
  },

  // Empty State
  emptyTitle: {
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 16,
    marginBottom: 18,
  },
  emptyCtaBtn: {
    backgroundColor: '#f0641c',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 14,
  },
  emptyCtaText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },

  // 2x2 KPI Cards
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: 14,
    gap: 10,
    marginBottom: 12,
  },
  kpiCard: {
    width: '48.4%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  kpiTitle: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  kpiIcon: {
    fontSize: 18,
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  kpiSub: {
    fontSize: 11,
    fontWeight: '600',
  },

  // Financial Summary Strip
  finStripRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  finStripCol: {
    flex: 1,
    alignItems: 'center',
  },
  finStripLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  finStripVal: {
    fontSize: 14.5,
    fontWeight: '900',
    marginTop: 3,
  },
  finStripDivider: {
    width: 1,
    height: 28,
  },

  // Section Headers inside Cards
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  sectionHeaderLeft: {
    flex: 1,
  },
  sectionCardTitle: {
    fontSize: 15.5,
    fontWeight: '900',
  },
  sectionCardSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  smallActionLink: {
    backgroundColor: 'rgba(37, 99, 235, 0.1)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  smallActionLinkText: {
    color: '#2563eb',
    fontSize: 11,
    fontWeight: '800',
  },

  // Orders by Status Grid
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statusItemCard: {
    width: '48.2%',
    borderRadius: 14,
    padding: 12,
  },
  statusItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  statusItemLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  statusItemPct: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusItemMid: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  statusItemCount: {
    fontSize: 22,
    fontWeight: '900',
  },
  statusItemAmt: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  statusFill: {
    height: '100%',
    borderRadius: 999,
  },

  // Monthly Spending Trend
  trendHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  trendToggleGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  trendMiniToggle: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  trendMiniToggleText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  horizTrendRow: {
    gap: 6,
  },
  horizTrendTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  horizTrendMonth: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  horizTrendOrdersTag: {
    fontSize: 11,
    fontWeight: '600',
  },
  horizTrendVal: {
    fontSize: 13,
    fontWeight: '900',
    color: '#ea580c',
  },
  horizTrack: {
    height: 18,
    borderRadius: 9,
    overflow: 'hidden',
  },
  horizFill: {
    height: '100%',
    borderRadius: 9,
  },
  columnsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingTop: 14,
    paddingBottom: 4,
    gap: 14,
    minWidth: '100%',
  },
  barColumn: {
    alignItems: 'center',
    minWidth: 56,
  },
  barValue: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 6,
  },
  barTrack: {
    width: 26,
    height: 110,
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 8,
  },
  barMonth: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 6,
  },

  // Payment & Fulfillment Mix
  mixRow: {
    marginBottom: 11,
  },
  mixLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  mixLabelText: {
    fontSize: 12,
    fontWeight: '700',
  },
  mixValText: {
    fontSize: 11,
    fontWeight: '700',
  },
  mixTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  mixFill: {
    height: '100%',
    borderRadius: 999,
  },
  fulfillSplitRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
    marginBottom: 12,
  },
  fulfillChip: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  fulfillChipLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  fulfillChipVal: {
    fontSize: 14,
    fontWeight: '900',
    marginTop: 3,
  },
  marginBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  marginBannerTitle: {
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 4,
  },
  marginBannerBody: {
    fontSize: 11.5,
    lineHeight: 17,
    fontWeight: '600',
  },

  // Top Purchased SKUs & Recent Orders
  topSkuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    fontSize: 11,
    fontWeight: '900',
  },
  topSkuName: {
    fontSize: 13,
    fontWeight: '800',
  },
  topSkuMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  topSkuSpend: {
    fontSize: 13.5,
    fontWeight: '900',
  },
  recentOrderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  recentOrderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  recentOrderId: {
    fontSize: 13,
    fontWeight: '800',
  },
  recentOrderBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  recentOrderBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  recentOrderMeta: {
    fontSize: 11,
    marginTop: 3,
  },
  recentOrderAmt: {
    fontSize: 13.5,
    fontWeight: '900',
  },
  recentOrderTrack: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2563eb',
    marginTop: 2,
  },

  // Month Picker Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  monthModalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    maxHeight: '78%',
  },
  monthModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  monthModalTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  monthModalSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  monthCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  monthOptionLabel: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  monthCountBadge: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  monthCountBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
  },
});
