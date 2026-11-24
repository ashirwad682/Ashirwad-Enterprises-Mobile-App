import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Animated,
  Linking,
  Alert,
  Platform,
  TextInput,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadLiquidBackground } from '@ashirwad/ui';
import { refundsApi, persistentCache } from '@ashirwad/api';
import { RefundRecord } from '@ashirwad/types';

// ── Refund status visual configuration ────────────────────────────────────────
const refundStatusConfig: Record<string, {
  label: string;
  icon: string;
  bg: string;
  border: string;
  text: string;
  dotColor: string;
}> = {
  initiated: {
    label: 'Refund Initiated',
    icon: '🔄',
    bg: '#fef3c7',
    border: '#fbbf24',
    text: '#92400e',
    dotColor: '#f59e0b',
  },
  processing: {
    label: 'Processing',
    icon: '⏳',
    bg: '#e0f2fe',
    border: '#38bdf8',
    text: '#0369a1',
    dotColor: '#0ea5e9',
  },
  processed: {
    label: 'Refund Completed',
    icon: '✅',
    bg: '#dcfce7',
    border: '#4ade80',
    text: '#166534',
    dotColor: '#22c55e',
  },
  failed: {
    label: 'Refund Failed',
    icon: '❌',
    bg: '#fef2f2',
    border: '#ef4444',
    text: '#b91c1c',
    dotColor: '#ef4444',
  },
  verification_pending: {
    label: 'Verification Pending',
    icon: '🔍',
    bg: '#f5f3ff',
    border: '#a78bfa',
    text: '#5b21b6',
    dotColor: '#8b5cf6',
  },
  action_required: {
    label: 'Action Required',
    icon: '⚠️',
    bg: '#fff7ed',
    border: '#fb923c',
    text: '#c2410c',
    dotColor: '#f97316',
  },
};

function getStatusConfig(status: string) {
  return refundStatusConfig[String(status || 'initiated').toLowerCase()] || refundStatusConfig.initiated;
}

function formatRefundDateTime(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return `${d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} at ${d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function formatAmountINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ── Skeleton Loader ───────────────────────────────────────────────────────────
const RefundSkeletonCard: React.FC<{ isDark: boolean; pulseAnim: any }> = ({
  isDark,
  pulseAnim,
}) => {
  const baseBg = isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(255, 255, 255, 0.9)';
  const blockBg = isDark ? '#334155' : '#e2e8f0';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(10, 29, 83, 0.08)';

  return (
    <View
      style={[
        styles.cardContainer,
        {
          backgroundColor: baseBg,
          borderColor: borderCol,
        },
      ]}
    >
      <Animated.View style={{ opacity: pulseAnim }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 }}>
          <View style={{ width: '55%', height: 14, backgroundColor: blockBg, borderRadius: 4 }} />
          <View style={{ width: 80, height: 22, backgroundColor: blockBg, borderRadius: 12 }} />
        </View>
        <View style={{ width: '70%', height: 12, backgroundColor: blockBg, borderRadius: 4, marginBottom: 10 }} />
        <View style={{ width: '45%', height: 12, backgroundColor: blockBg, borderRadius: 4, marginBottom: 10 }} />
        <View style={{ width: '60%', height: 12, backgroundColor: blockBg, borderRadius: 4, marginBottom: 10 }} />
        <View
          style={{
            height: 1,
            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
            marginVertical: 10,
          }}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ width: '40%', height: 11, backgroundColor: blockBg, borderRadius: 4 }} />
          <View style={{ width: '30%', height: 11, backgroundColor: blockBg, borderRadius: 4 }} />
        </View>
      </Animated.View>
    </View>
  );
};

// ── Main Screen Component ─────────────────────────────────────────────────────
export const RefundsScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const targetUserId = user?.id || '';

  const initialCached = useMemo(() => {
    if (!targetUserId) return null;
    return persistentCache.getSync<RefundRecord[]>(persistentCache.getUserKey(targetUserId, 'refunds'));
  }, [targetUserId]);

  const [refunds, setRefunds] = useState<RefundRecord[]>(initialCached || []);
  const [loading, setLoading] = useState(!initialCached);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Search by Specific ID (Case Ref, Payment ID, Refund ID) - 100% parity with Website
  const [lookupInput, setLookupInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  // Filter Bar
  const [statusFilter, setStatusFilter] = useState<'all' | 'initiated' | 'processed'>('all');
  const [searchFilter, setSearchFilter] = useState('');

  // Skeleton animation
  const skeletonPulse = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(skeletonPulse, { toValue: 1, duration: 850, useNativeDriver: true }),
        Animated.timing(skeletonPulse, { toValue: 0.35, duration: 850, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);

  // Stats
  const stats = useMemo(() => {
    const total = refunds.length;
    const totalAmount = refunds.reduce((s, r) => s + Number(r.refund_amount || r.amount || 0), 0);
    const completed = refunds.filter(r => r.refund_status === 'processed').length;
    const pending = refunds.filter(r => r.refund_status === 'initiated' || r.refund_status === 'processing').length;
    const failed = refunds.filter(r => r.refund_status === 'failed').length;
    return { total, totalAmount, completed, pending, failed };
  }, [refunds]);

  // Filtered List
  const filteredRefunds = useMemo(() => {
    return refunds.filter(r => {
      if (!r) return false;
      const status = String(r.refund_status || 'initiated').toLowerCase();
      if (statusFilter !== 'all') {
        if (statusFilter === 'initiated' && status !== 'initiated' && status !== 'processing') return false;
        if (statusFilter === 'processed' && status !== 'processed') return false;
      }
      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase().trim();
        const refStr = String(r.id || '').toLowerCase();
        const pId = String(r.razorpay_payment_id || '').toLowerCase();
        const rId = String(r.razorpay_refund_id || '').toLowerCase();
        const oId = String(r.razorpay_order_id || '').toLowerCase();
        const reason = String(r.reason || '').toLowerCase();
        const amount = String(r.amount || '');
        return refStr.includes(q) || pId.includes(q) || rId.includes(q) || oId.includes(q) || reason.includes(q) || amount.includes(q);
      }
      return true;
    });
  }, [refunds, statusFilter, searchFilter]);

  const loadRefunds = useCallback(
    async (isRefresh = false) => {
      if (!targetUserId) {
        setRefunds([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!isRefresh && !initialCached) setLoading(true);
      else if (isRefresh) setRefreshing(true);
      try {
        const data = await refundsApi.getMyRefunds(targetUserId, isRefresh);
        setRefunds(data || []);
      } catch (err) {
        console.log('[RefundsScreen] Load error:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [targetUserId, initialCached]
  );

  useEffect(() => {
    loadRefunds();
  }, [loadRefunds]);

  // Lookup Specific ID (Matching Website's handleLookupSpecificId)
  const handleLookupSpecificId = async () => {
    const cleanId = lookupInput.trim();
    if (!cleanId) {
      Alert.alert('Required Field', 'Please enter a Case Reference ID (e.g. EFAF3275), Payment ID (pay_...), or Refund ID.');
      return;
    }

    setLookupLoading(true);
    try {
      const specific = await refundsApi.getRefundById(cleanId);
      if (specific) {
        setRefunds(prev => {
          const arr = Array.isArray(prev) ? prev : [];
          const exists = arr.some(r => r.id === specific.id || (r.razorpay_refund_id && r.razorpay_refund_id === specific.razorpay_refund_id));
          if (exists) {
            return arr.map(r => r.id === specific.id ? specific : r);
          }
          return [specific, ...arr];
        });
        setExpandedId(specific.id);
        setLookupInput('');
        const refNo = specific.id ? `REF-${specific.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}` : 'ID';
        Alert.alert('Found Refund Record ✓', `Retrieved refund dossier #${refNo}.`);
      } else {
        Alert.alert('Not Found', 'No refund record matching this reference ID, payment ID, or refund ID was found.');
      }
    } catch (err: any) {
      Alert.alert('Search Error', err?.message || 'Failed to retrieve refund dossier.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSync = useCallback(async (refundId: string) => {
    setSyncingId(refundId);
    try {
      const result = await refundsApi.syncRefundStatus(refundId, targetUserId);
      if (result?.ok && result.refund) {
        setRefunds(prev =>
          prev.map(r =>
            r.id === refundId || r.razorpay_refund_id === refundId
              ? { ...r, ...result.refund }
              : r
          )
        );
        Alert.alert(
          result.synced ? 'Status Updated ✓' : 'Sync Complete ✓',
          result.message || 'Refund status has been checked with Razorpay.',
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert('Sync Notice', result?.message || 'Could not verify live status at this time.', [
          { text: 'OK' },
        ]);
      }
    } catch (_) {
      Alert.alert('Error', 'Failed to sync refund status. Please try again.', [{ text: 'OK' }]);
    } finally {
      setSyncingId(null);
    }
  }, [targetUserId]);

  const copyToClipboard = useCallback((text: string, label: string) => {
    try {
      const RNClipboard = (require('react-native') as any).Clipboard;
      if (RNClipboard?.setString) {
        RNClipboard.setString(text);
      } else if (typeof navigator !== 'undefined' && (navigator as any).clipboard?.writeText) {
        (navigator as any).clipboard.writeText(text);
      }
    } catch (_) {}
    Alert.alert('Copied ✓', `${label} copied to clipboard.`);
  }, []);

  // ── Refund Card Renderer ──────────────────────────────────────────────────
  const renderRefundCard = useCallback(
    ({ item: refund }: { item: RefundRecord }) => {
      const status = String(refund.refund_status || 'initiated').toLowerCase();
      const isProc = status === 'processed';
      const isFail = status === 'failed';
      const config = getStatusConfig(status);
      const isExpanded = expandedId === refund.id;
      const isSyncing = syncingId === refund.id;
      const refundAmount = Number(refund.refund_amount || refund.amount || 0);
      const caseRef = refund.id
        ? refund.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()
        : '—';

      const cardBg = isDark ? '#131b2e' : '#ffffff';
      const cardBorder = isProc ? '#10b981' : isFail ? '#ef4444' : '#f59e0b';
      const labelColor = isDark ? '#94a3b8' : '#64748b';
      const valueColor = isDark ? '#f1f5f9' : '#0f172a';

      return (
        <View
          style={[
            styles.cardContainer,
            {
              backgroundColor: cardBg,
              borderColor: cardBorder,
              borderWidth: 1.8,
            },
          ]}
        >
          {/* Header Row: Status Icon, Title, and Case Ref Badge */}
          <View style={styles.cardHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Text style={{ fontSize: 20 }}>{isProc ? '✅' : isFail ? '❌' : '⚠️'}</Text>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.cardHeaderTitle,
                    { color: isProc ? '#059669' : isFail ? '#dc2626' : '#d97706' },
                  ]}
                  numberOfLines={2}
                >
                  {isProc
                    ? 'Payment Reversed & Auto-Refund Processed'
                    : isFail
                    ? 'Refund Processing Action Required'
                    : 'Payment Received — Order Creation Failed & Auto-Refund Initiated'}
                </Text>
                <Text style={[styles.cardHeaderReason, { color: isDark ? '#cbd5e1' : '#64748b' }]} numberOfLines={1}>
                  Reason: {refund.reason === 'SERVER_EXCEPTION_DURING_ORDER' ? 'Insufficient stock available. No stock was deducted.' : (refund.reason || 'Insufficient stock available. No stock was deducted.')}
                </Text>
              </View>
            </View>

            {/* Case Ref Pill with Copy */}
            <TouchableOpacity
              style={[styles.caseRefPill, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.2)' : '#eff6ff' }]}
              onPress={() => copyToClipboard(caseRef, 'Case Reference ID')}
              activeOpacity={0.7}
            >
              <Text style={styles.caseRefText}>CASE REF: #{caseRef}</Text>
              <Text style={{ fontSize: 11, color: '#2563eb' }}>📋</Text>
            </TouchableOpacity>
          </View>

          {/* Info Text Box (Matching Website) */}
          <View
            style={[
              styles.infoTextBox,
              {
                backgroundColor: isProc ? (isDark ? 'rgba(16, 185, 129, 0.12)' : '#ecfdf5') : isFail ? (isDark ? 'rgba(239, 68, 68, 0.12)' : '#fef2f2') : (isDark ? 'rgba(245, 158, 11, 0.12)' : '#fffbeb'),
                borderColor: isProc ? '#a7f3d0' : isFail ? '#fecaca' : '#fde68a',
              },
            ]}
          >
            <Text
              style={[
                styles.infoBoxText,
                { color: isProc ? (isDark ? '#6ee7b7' : '#065f46') : isFail ? (isDark ? '#fca5a5' : '#991b1b') : (isDark ? '#fcd34d' : '#92400e') },
              ]}
            >
              <Text style={{ fontWeight: '800' }}>
                {isProc
                  ? 'Refund confirmed and processed. '
                  : isFail
                  ? 'Bank settlement delayed. Priority desk notified. '
                  : 'Your payment was successful, but the order could not be placed because the requested stock was unavailable. '}
              </Text>
              100% of your paid amount will be refunded directly to your original source account.
            </Text>
          </View>

          {/* Exact 6 Fields Grid matching Website */}
          <View style={[styles.sixFieldGrid, { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.6)' : '#fafafa', borderColor: isDark ? '#334155' : '#f3f4f6' }]}>
            {/* 1. Paid & Refund Amount */}
            <View style={styles.gridFieldItem}>
              <Text style={styles.fieldLabel}>PAID & REFUND AMOUNT</Text>
              <Text style={[styles.fieldValueAmount, { color: isProc ? '#16a34a' : isFail ? '#dc2626' : '#f59e0b' }]}>
                {formatAmountINR(refundAmount)}
              </Text>
            </View>

            {/* 2. Razorpay Transaction ID */}
            <View style={styles.gridFieldItem}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.fieldLabel}>RAZORPAY TRANSACTION ID</Text>
                {refund.razorpay_payment_id ? (
                  <TouchableOpacity onPress={() => copyToClipboard(refund.razorpay_payment_id!, 'Transaction ID')}>
                    <Text style={styles.copySmallText}>Copy</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <Text style={[styles.fieldValueMono, { color: '#004b93' }]} numberOfLines={1}>
                {refund.razorpay_payment_id || '—'}
              </Text>
            </View>

            {/* 3. Razorpay Order ID */}
            <View style={styles.gridFieldItem}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.fieldLabel}>RAZORPAY ORDER ID</Text>
                {refund.razorpay_order_id ? (
                  <TouchableOpacity onPress={() => copyToClipboard(refund.razorpay_order_id!, 'Razorpay Order ID')}>
                    <Text style={styles.copySmallText}>Copy</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <Text style={[styles.fieldValueMono, { color: '#004b93' }]} numberOfLines={1}>
                {refund.razorpay_order_id || '—'}
              </Text>
            </View>

            {/* 4. Razorpay Refund ID */}
            <View style={styles.gridFieldItem}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.fieldLabel}>RAZORPAY REFUND ID</Text>
                {refund.razorpay_refund_id ? (
                  <TouchableOpacity onPress={() => copyToClipboard(refund.razorpay_refund_id!, 'Razorpay Refund ID')}>
                    <Text style={styles.copySmallText}>Copy</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <Text style={[styles.fieldValueMono, { color: '#004b93' }]} numberOfLines={1}>
                {refund.razorpay_refund_id || '—'}
              </Text>
            </View>

            {/* 5. Refund Status */}
            <View style={styles.gridFieldItem}>
              <Text style={styles.fieldLabel}>REFUND STATUS</Text>
              <View style={[styles.statusBadgeInline, { backgroundColor: config.bg, borderColor: config.border }]}>
                <View style={[styles.statusDot, { backgroundColor: config.dotColor }]} />
                <Text style={[styles.statusBadgeText, { color: config.text }]}>{config.label}</Text>
              </View>
            </View>

            {/* 6. Created Timestamp */}
            <View style={styles.gridFieldItem}>
              <Text style={styles.fieldLabel}>CREATED TIMESTAMP</Text>
              <Text style={[styles.fieldValueText, { color: valueColor }]}>
                {formatRefundDateTime(refund.created_at)}
              </Text>
            </View>
          </View>

          {/* 4-Stage Visual Progress Stepper (Matching Website) */}
          <View style={styles.timelineStepperContainer}>
            <Text style={[styles.timelineStepperTitle, { color: labelColor }]}>REVERSAL & SETTLEMENT PIPELINE</Text>
            <View style={styles.stepperRow}>
              {/* Step 1 */}
              <View style={styles.stepItem}>
                <View style={[styles.stepDot, { backgroundColor: '#10b981' }]}>
                  <Text style={styles.stepDotIcon}>✓</Text>
                </View>
                <Text style={[styles.stepText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>Payment Captured</Text>
              </View>

              <View style={[styles.stepLine, { backgroundColor: '#10b981' }]} />

              {/* Step 2 */}
              <View style={styles.stepItem}>
                <View style={[styles.stepDot, { backgroundColor: '#10b981' }]}>
                  <Text style={styles.stepDotIcon}>✓</Text>
                </View>
                <Text style={[styles.stepText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>Stock Safeguard</Text>
              </View>

              <View style={[styles.stepLine, { backgroundColor: isProc ? '#10b981' : '#f59e0b' }]} />

              {/* Step 3 */}
              <View style={styles.stepItem}>
                <View style={[styles.stepDot, { backgroundColor: isProc ? '#10b981' : '#f59e0b' }]}>
                  <Text style={styles.stepDotIcon}>{isProc ? '✓' : '•'}</Text>
                </View>
                <Text style={[styles.stepText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>Gateway Refund</Text>
              </View>

              <View style={[styles.stepLine, { backgroundColor: isProc ? '#10b981' : '#cbd5e1' }]} />

              {/* Step 4 */}
              <View style={styles.stepItem}>
                <View style={[styles.stepDot, { backgroundColor: isProc ? '#10b981' : '#94a3b8' }]}>
                  <Text style={styles.stepDotIcon}>{isProc ? '✓' : '⏱'}</Text>
                </View>
                <Text style={[styles.stepText, { color: isProc ? (isDark ? '#f8fafc' : '#0f172a') : labelColor }]}>Bank Settlement</Text>
              </View>
            </View>
          </View>

          {/* Action Buttons: Sync with Razorpay & Helpdesk */}
          <View style={styles.cardActionsRow}>
            <TouchableOpacity
              style={[
                styles.syncGatewayBtn,
                {
                  backgroundColor: isDark ? 'rgba(59, 130, 246, 0.15)' : '#eff6ff',
                  borderColor: isDark ? 'rgba(59, 130, 246, 0.4)' : '#93c5fd',
                },
              ]}
              onPress={() => handleSync(refund.id)}
              disabled={isSyncing}
              activeOpacity={0.7}
            >
              {isSyncing ? (
                <ActivityIndicator size="small" color="#2563eb" />
              ) : (
                <Text style={styles.syncGatewayText}>🔄 Verify Status with Razorpay</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.helpdeskBtn}
              onPress={() => Linking.openURL('tel:+917004309630')}
              activeOpacity={0.7}
            >
              <Text style={styles.helpdeskText}>📞 Priority Support</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    },
    [isDark, expandedId, syncingId, handleSync, copyToClipboard]
  );

  // ── Empty State ───────────────────────────────────────────────────────────
  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <View
        style={[
          styles.emptyCard,
          {
            backgroundColor: isDark ? '#131b2e' : '#ffffff',
            borderColor: isDark ? '#334155' : '#cbd5e1',
          },
        ]}
      >
        <Text style={{ fontSize: 44, marginBottom: 12 }}>💳</Text>
        <Text style={[styles.emptyTitle, { color: isDark ? '#f8fafc' : BrandColors.navy }]}>
          No Refunds Found
        </Text>
        <Text style={[styles.emptySubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
          {searchFilter
            ? `No records match your filter "${searchFilter}".`
            : 'You have no recorded auto-refunds. If you completed a payment whose stock was unavailable, paste your Case Ref or Payment ID in the box above to track it immediately.'}
        </Text>
      </View>
    </View>
  );

  // ── Top Header Section (Matching Website exactly) ──────────────────────────
  const renderHeader = () => {
    const statCardBg = isDark ? '#131b2e' : '#ffffff';
    const statBorder = isDark ? '#26334d' : '#ecddc4';
    const statLabelColor = isDark ? '#94a3b8' : '#64748b';

    return (
      <View style={styles.summarySection}>
        {/* Top Navigation Row */}
        <View style={styles.topNavRow}>
          {navigation?.goBack ? (
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.7}>
              <Text style={{ fontSize: 18, color: isDark ? '#ffffff' : '#0f172a' }}>←</Text>
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[styles.screenMainTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                Refund Status & Tracking
              </Text>
              <View style={styles.officialPillMini}>
                <Text style={styles.officialPillMiniText}>AUTOMATED REVERSALS</Text>
              </View>
            </View>
            <Text style={[styles.screenSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Track full refund reversals triggered when payment was confirmed but stock or order verification safeguards were applied.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.refreshRoundBtn}
            onPress={() => loadRefunds(true)}
            disabled={refreshing}
            activeOpacity={0.7}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color="#b45309" />
            ) : (
              <Text style={styles.refreshRoundText}>🔄 Refresh</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* 1. KPI Summary Cards (Matching Website) */}
        <View style={styles.kpiRow}>
          {/* Card 1: Total Logged */}
          <View style={[styles.kpiCard, { backgroundColor: statCardBg, borderColor: statBorder }]}>
            <Text style={[styles.kpiLabel, { color: statLabelColor }]}>TOTAL REFUNDS LOGGED</Text>
            <Text style={[styles.kpiValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}>{stats.total}</Text>
            <Text style={[styles.kpiSub, { color: '#004b93' }]}>{formatAmountINR(stats.totalAmount)}</Text>
          </View>

          {/* Card 2: In Progress */}
          <View style={[styles.kpiCard, { backgroundColor: statCardBg, borderColor: '#f59e0b', borderWidth: 1.5 }]}>
            <Text style={[styles.kpiLabel, { color: '#b45309' }]}>INITIATED / IN PROGRESS</Text>
            <Text style={[styles.kpiValue, { color: '#b45309' }]}>{stats.pending}</Text>
            <Text style={[styles.kpiSub, { color: '#d97706' }]}>Standard TAT: 3–5 days</Text>
          </View>

          {/* Card 3: Processed */}
          <View style={[styles.kpiCard, { backgroundColor: statCardBg, borderColor: statBorder }]}>
            <Text style={[styles.kpiLabel, { color: '#166534' }]}>PROCESSED & SETTLED</Text>
            <Text style={[styles.kpiValue, { color: '#166534' }]}>{stats.completed}</Text>
            <Text style={[styles.kpiSub, { color: '#15803d' }]}>Credited to source account</Text>
          </View>
        </View>

        {/* 2. Direct Search / Track ID Box (Matching Website) */}
        <View style={[styles.lookupCard, { backgroundColor: statCardBg, borderColor: statBorder }]}>
          <Text style={[styles.lookupHeaderTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
            🔍 Instant Refund Dossier Tracker
          </Text>
          <View style={styles.lookupInputRow}>
            <TextInput
              value={lookupInput}
              onChangeText={setLookupInput}
              placeholder="Track Case Ref (e.g. EFAF3275), Payment ID (pay_...), or Refund ID..."
              placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
              style={[
                styles.lookupTextInput,
                {
                  backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                  borderColor: isDark ? '#334155' : '#cbd5e1',
                  color: isDark ? '#ffffff' : '#0f172a',
                },
              ]}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={handleLookupSpecificId}
            />
            <TouchableOpacity
              style={styles.lookupSubmitBtn}
              onPress={handleLookupSpecificId}
              disabled={lookupLoading}
              activeOpacity={0.7}
            >
              {lookupLoading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.lookupSubmitBtnText}>Track ID</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* 3. Filter Pills & Live Query Search */}
          <View style={styles.filterRow}>
            <TextInput
              value={searchFilter}
              onChangeText={setSearchFilter}
              placeholder="Filter loaded list..."
              placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
              style={[
                styles.filterSearchInput,
                {
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  color: isDark ? '#ffffff' : '#0f172a',
                },
              ]}
            />

            <View style={styles.statusPillsScroller}>
              {[
                { id: 'all', label: `All (${refunds.length})` },
                { id: 'initiated', label: `Initiated (${stats.pending})` },
                { id: 'processed', label: `Processed (${stats.completed})` },
              ].map(tab => {
                const isActive = statusFilter === tab.id;
                return (
                  <TouchableOpacity
                    key={tab.id}
                    onPress={() => setStatusFilter(tab.id as any)}
                    style={[
                      styles.filterTabPill,
                      {
                        backgroundColor: isActive ? '#004b93' : isDark ? '#1e293b' : '#f1f5f9',
                      },
                    ]}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.filterTabPillText,
                        { color: isActive ? '#ffffff' : isDark ? '#94a3b8' : '#475569' },
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* Section Header Count */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeaderText, { color: isDark ? '#94a3b8' : '#475569' }]}>
            REFUND DOSSIERS
          </Text>
          <Text style={[styles.sectionHeaderCount, { color: isDark ? '#64748b' : '#94a3b8' }]}>
            {filteredRefunds.length} {filteredRefunds.length === 1 ? 'record' : 'records'}
          </Text>
        </View>
      </View>
    );
  };

  // ── Main Render ───────────────────────────────────────────────────────────
  return (
    <AshirwadLiquidBackground>
      <View style={styles.container}>
        {loading && refunds.length === 0 ? (
          <FlatList
            data={[1, 2, 3]}
            keyExtractor={(item) => String(item)}
            renderItem={() => <RefundSkeletonCard isDark={isDark} pulseAnim={skeletonPulse} />}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        ) : (
          <FlatList
            data={filteredRefunds}
            keyExtractor={(item) => item.id || item.razorpay_payment_id || String(Math.random())}
            renderItem={renderRefundCard}
            ListHeaderComponent={renderHeader}
            ListEmptyComponent={renderEmptyState}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={7}
            updateCellsBatchingPeriod={40}
            removeClippedSubviews={Platform.OS === 'android'}
            nestedScrollEnabled={true}
            scrollEventThrottle={16}
            decelerationRate="normal"
            keyboardShouldPersistTaps="handled"
            overScrollMode="always"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadRefunds(true)}
                tintColor={BrandColors.saffron}
                colors={[BrandColors.saffron, BrandColors.navy]}
              />
            }
          />
        )}
      </View>
    </AshirwadLiquidBackground>
  );
};

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 12,
    paddingBottom: 120,
    paddingTop: 8,
  },

  // Summary Section
  summarySection: {
    marginBottom: 10,
  },
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    marginTop: 2,
  },
  screenMainTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  screenSubtitle: {
    fontSize: 11.5,
    marginTop: 3,
    lineHeight: 16,
  },
  officialPillMini: {
    backgroundColor: '#dbeafe',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  officialPillMiniText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#1d4ed8',
    letterSpacing: 0.3,
  },
  refreshRoundBtn: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  refreshRoundText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#b45309',
  },

  // KPI Grid
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  kpiCard: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  kpiLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  kpiSub: {
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 2,
  },

  // Direct Lookup Search Card
  lookupCard: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  lookupHeaderTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 10,
  },
  lookupInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  lookupTextInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  lookupSubmitBtn: {
    backgroundColor: '#004b93',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lookupSubmitBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.06)',
    flexWrap: 'wrap',
  },
  filterSearchInput: {
    flex: 1,
    minWidth: 140,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 11.5,
  },
  statusPillsScroller: {
    flexDirection: 'row',
    gap: 6,
  },
  filterTabPill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  filterTabPillText: {
    fontSize: 11,
    fontWeight: '700',
  },

  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 6,
  },
  sectionHeaderText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  sectionHeaderCount: {
    fontSize: 10.5,
    fontWeight: '600',
  },

  // Card
  cardContainer: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 10,
  },
  cardHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 18,
  },
  cardHeaderReason: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  caseRefPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  caseRefText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 10.5,
    fontWeight: '800',
    color: '#1d4ed8',
  },

  // Info Text Box
  infoTextBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  infoBoxText: {
    fontSize: 11.5,
    lineHeight: 16,
  },

  // 6 Fields Grid
  sixFieldGrid: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
  },
  gridFieldItem: {
    width: '50%',
    paddingRight: 6,
  },
  fieldLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#6b7280',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  fieldValueAmount: {
    fontSize: 16,
    fontWeight: '900',
  },
  fieldValueMono: {
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontWeight: '700',
  },
  fieldValueText: {
    fontSize: 11,
    fontWeight: '600',
  },
  copySmallText: {
    fontSize: 9.5,
    color: '#004b93',
    fontWeight: '700',
  },
  statusBadgeInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  statusBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },

  // Timeline Stepper
  timelineStepperContainer: {
    marginBottom: 12,
    paddingTop: 4,
  },
  timelineStepperTitle: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepItem: {
    alignItems: 'center',
    width: 60,
  },
  stepDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  stepDotIcon: {
    fontSize: 9,
    color: '#ffffff',
    fontWeight: '900',
  },
  stepText: {
    fontSize: 8,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 10,
  },
  stepLine: {
    flex: 1,
    height: 2,
    marginHorizontal: 2,
    marginBottom: 12,
  },

  // Actions Row
  cardActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  syncGatewayBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncGatewayText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2563eb',
  },
  helpdeskBtn: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fdba74',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpdeskText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#c2410c',
  },

  // Empty State
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyCard: {
    width: '100%',
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});
