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
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadLiquidBackground } from '@ashirwad/ui';
import { refundsApi } from '@ashirwad/api';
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

function formatRefundDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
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

function maskPaymentId(id?: string | null): string {
  if (!id) return '—';
  if (id.length <= 12) return id;
  return `${id.slice(0, 4)}...${id.slice(-6)}`;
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

  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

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

  const loadRefunds = useCallback(
    async (isRefresh = false) => {
      if (!targetUserId) {
        setRefunds([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!isRefresh) setLoading(true);
      else setRefreshing(true);
      try {
        const data = await refundsApi.getMyRefunds(targetUserId);
        setRefunds(data || []);
      } catch (err) {
        console.warn('[RefundsScreen] Load error:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [targetUserId]
  );

  useEffect(() => {
    loadRefunds();
  }, [loadRefunds]);

  const handleSync = useCallback(async (refundId: string) => {
    setSyncingId(refundId);
    try {
      const result = await refundsApi.syncRefundStatus(refundId);
      if (result?.ok && result.refund) {
        setRefunds(prev =>
          prev.map(r =>
            r.id === refundId || r.razorpay_refund_id === refundId
              ? { ...r, ...result.refund }
              : r
          )
        );
        Alert.alert(
          result.synced ? 'Status Updated' : 'Sync Complete',
          result.message || 'Refund status has been checked.',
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
  }, []);

  const copyToClipboard = useCallback((text: string, label: string) => {
    try {
      const RNClipboard = (require('react-native') as any).Clipboard;
      if (RNClipboard?.setString) {
        RNClipboard.setString(text);
      } else if (typeof navigator !== 'undefined' && (navigator as any).clipboard?.writeText) {
        (navigator as any).clipboard.writeText(text);
      }
    } catch (_) {}
    Alert.alert('Copied', `${label} copied to clipboard.`);
  }, []);

  // ── Refund Card Renderer ──────────────────────────────────────────────────
  const renderRefundCard = useCallback(
    ({ item: refund }: { item: RefundRecord }) => {
      const config = getStatusConfig(refund.refund_status);
      const isExpanded = expandedId === refund.id;
      const isSyncing = syncingId === refund.id;
      const refundAmount = Number(refund.refund_amount || refund.amount || 0);
      const paymentAmount = Number(refund.payment_amount || refund.amount || 0);
      const refNumber = refund.id
        ? `REF-${refund.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}`
        : '—';

      const cardBg = isDark ? 'rgba(22, 33, 56, 0.65)' : 'rgba(255, 255, 255, 0.92)';
      const cardBorder = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(10, 29, 83, 0.08)';
      const dividerColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)';
      const labelColor = isDark ? '#94a3b8' : '#64748b';
      const valueColor = isDark ? '#f1f5f9' : '#0f172a';
      const highlightColor = isDark ? '#f8fafc' : '#1e293b';

      return (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setExpandedId(isExpanded ? null : refund.id)}
          style={[
            styles.cardContainer,
            {
              backgroundColor: cardBg,
              borderColor: cardBorder,
            },
          ]}
        >
          {/* ── Header Row: Ref Number + Status Pill ── */}
          <View style={styles.cardHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.refNumber, { color: highlightColor }]}>{refNumber}</Text>
              <Text style={[styles.refDate, { color: labelColor }]}>
                {formatRefundDateTime(refund.created_at)}
              </Text>
            </View>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: config.bg,
                  borderColor: config.border,
                },
              ]}
            >
              <View style={[styles.statusDot, { backgroundColor: config.dotColor }]} />
              <Text style={[styles.statusPillText, { color: config.text }]}>{config.label}</Text>
            </View>
          </View>

          {/* ── Amount Row ── */}
          <View style={[styles.amountRow, { borderBottomColor: dividerColor }]}>
            <View style={styles.amountBlock}>
              <Text style={[styles.amountLabel, { color: labelColor }]}>Payment Amount</Text>
              <Text style={[styles.amountValue, { color: valueColor }]}>
                {formatAmountINR(paymentAmount)}
              </Text>
            </View>
            <View style={styles.amountArrow}>
              <Text style={{ fontSize: 18, color: labelColor }}>→</Text>
            </View>
            <View style={[styles.amountBlock, { alignItems: 'flex-end' }]}>
              <Text style={[styles.amountLabel, { color: labelColor }]}>Refund Amount</Text>
              <Text
                style={[
                  styles.amountValue,
                  {
                    color:
                      refund.refund_status === 'processed'
                        ? '#16a34a'
                        : refund.refund_status === 'failed'
                        ? '#dc2626'
                        : '#f59e0b',
                    fontWeight: '900',
                  },
                ]}
              >
                {formatAmountINR(refundAmount)}
              </Text>
            </View>
          </View>

          {/* ── Reason Summary ── */}
          <View style={styles.reasonRow}>
            <Text style={[styles.reasonIcon]}>
              {config.icon}
            </Text>
            <Text
              style={[styles.reasonText, { color: isDark ? '#cbd5e1' : '#475569' }]}
              numberOfLines={isExpanded ? undefined : 2}
            >
              {refund.failure_reason ||
                refund.reason ||
                'Payment was received but order could not be confirmed. Refund has been initiated.'}
            </Text>
          </View>

          {/* ── Expected Timeline ── */}
          {refund.refund_status !== 'processed' && refund.refund_status !== 'failed' && (
            <View style={[styles.timelineBar, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.12)' : '#fffbeb' }]}>
              <Text style={styles.timelineIcon}>⏱️</Text>
              <Text style={[styles.timelineText, { color: isDark ? '#fbbf24' : '#92400e' }]}>
                {refund.expected_timeline || 'Typically 3–5 working days'}
              </Text>
            </View>
          )}

          {/* ── Expanded Details ── */}
          {isExpanded && (
            <View style={[styles.expandedSection, { borderTopColor: dividerColor }]}>
              {/* Transaction IDs */}
              <Text style={[styles.sectionLabel, { color: labelColor }]}>
                TRANSACTION DETAILS
              </Text>

              {refund.razorpay_payment_id && (
                <TouchableOpacity
                  style={styles.detailRow}
                  onPress={() => copyToClipboard(refund.razorpay_payment_id!, 'Payment ID')}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.detailLabel, { color: labelColor }]}>Payment ID</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={[styles.detailValue, { color: valueColor }]}>
                      {maskPaymentId(refund.razorpay_payment_id)}
                    </Text>
                    <Text style={{ fontSize: 10, color: labelColor }}>📋</Text>
                  </View>
                </TouchableOpacity>
              )}

              {refund.razorpay_order_id && (
                <TouchableOpacity
                  style={styles.detailRow}
                  onPress={() => copyToClipboard(refund.razorpay_order_id!, 'Razorpay Order ID')}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.detailLabel, { color: labelColor }]}>Razorpay Order</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={[styles.detailValue, { color: valueColor }]}>
                      {maskPaymentId(refund.razorpay_order_id)}
                    </Text>
                    <Text style={{ fontSize: 10, color: labelColor }}>📋</Text>
                  </View>
                </TouchableOpacity>
              )}

              {refund.razorpay_refund_id && (
                <TouchableOpacity
                  style={styles.detailRow}
                  onPress={() => copyToClipboard(refund.razorpay_refund_id!, 'Refund ID')}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.detailLabel, { color: labelColor }]}>Refund ID</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={[styles.detailValue, { color: valueColor }]}>
                      {maskPaymentId(refund.razorpay_refund_id)}
                    </Text>
                    <Text style={{ fontSize: 10, color: labelColor }}>📋</Text>
                  </View>
                </TouchableOpacity>
              )}

              {refund.order_number && (
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: labelColor }]}>Order Ref</Text>
                  <Text style={[styles.detailValue, { color: valueColor }]}>{refund.order_number}</Text>
                </View>
              )}

              {refund.bank_reference_no && (
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: labelColor }]}>Bank Ref</Text>
                  <Text style={[styles.detailValue, { color: valueColor }]}>{refund.bank_reference_no}</Text>
                </View>
              )}

              {/* Timestamps */}
              <Text style={[styles.sectionLabel, { color: labelColor, marginTop: 12 }]}>
                TIMELINE
              </Text>

              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: labelColor }]}>Created</Text>
                <Text style={[styles.detailValue, { color: valueColor }]}>
                  {formatRefundDateTime(refund.created_at)}
                </Text>
              </View>

              {refund.updated_at && refund.updated_at !== refund.created_at && (
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: labelColor }]}>Last Updated</Text>
                  <Text style={[styles.detailValue, { color: valueColor }]}>
                    {formatRefundDateTime(refund.updated_at)}
                  </Text>
                </View>
              )}

              {refund.notes ? (
                <View style={[styles.notesBlock, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.08)' : '#f0f9ff' }]}>
                  <Text style={[styles.notesText, { color: isDark ? '#93c5fd' : '#1e40af' }]}>
                    ℹ️ {refund.notes}
                  </Text>
                </View>
              ) : null}

              {/* Sync / Contact Actions */}
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[
                    styles.syncBtn,
                    {
                      backgroundColor: isDark ? 'rgba(59, 130, 246, 0.15)' : '#eff6ff',
                      borderColor: isDark ? 'rgba(59, 130, 246, 0.3)' : '#93c5fd',
                      opacity: isSyncing ? 0.6 : 1,
                    },
                  ]}
                  onPress={() => handleSync(refund.id)}
                  disabled={isSyncing}
                  activeOpacity={0.7}
                >
                  {isSyncing ? (
                    <ActivityIndicator size="small" color="#3b82f6" />
                  ) : (
                    <Text style={[styles.syncBtnText, { color: isDark ? '#93c5fd' : '#2563eb' }]}>
                      🔄 Refresh Status
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.contactBtn,
                    {
                      backgroundColor: isDark ? 'rgba(255, 103, 31, 0.15)' : '#fff7ed',
                      borderColor: isDark ? 'rgba(255, 103, 31, 0.3)' : '#fdba74',
                    },
                  ]}
                  onPress={() => Linking.openURL('tel:+917004309630')}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.contactBtnText, { color: isDark ? '#fdba74' : '#c2410c' }]}>
                    📞 Support
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* ── Expand Indicator ── */}
          <View style={styles.expandIndicator}>
            <Text style={{ fontSize: 10, color: labelColor }}>
              {isExpanded ? '▲ Tap to collapse' : '▼ Tap for details'}
            </Text>
          </View>
        </TouchableOpacity>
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
            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.7)' : '#ffffff',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(10, 29, 83, 0.08)',
          },
        ]}
      >
        <Text style={{ fontSize: 56, marginBottom: 16 }}>💸</Text>
        <Text style={[styles.emptyTitle, { color: isDark ? '#f8fafc' : BrandColors.navy }]}>
          No Refunds
        </Text>
        <Text style={[styles.emptySubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
          You have no refund records. All your payments have been successfully processed.
        </Text>
        <TouchableOpacity
          style={[styles.emptyBtn, { backgroundColor: BrandColors.saffron }]}
          onPress={() => navigation?.navigate?.('Products') || navigation?.goBack?.()}
          activeOpacity={0.7}
        >
          <Text style={styles.emptyBtnText}>Browse Catalog</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // ── Stats Summary Header ──────────────────────────────────────────────────
  const renderHeader = () => {
    if (refunds.length === 0) return null;

    const statCardBg = isDark ? 'rgba(22, 33, 56, 0.55)' : 'rgba(255, 255, 255, 0.85)';
    const statBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(10, 29, 83, 0.06)';
    const statLabelColor = isDark ? '#94a3b8' : '#64748b';

    return (
      <View style={styles.summarySection}>
        {/* Title Banner */}
        <View style={[styles.pageBanner, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.1)' : '#fffbeb' }]}>
          <Text style={styles.pageBannerIcon}>🛡️</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.pageBannerTitle, { color: isDark ? '#fbbf24' : '#92400e' }]}>
              Payment Protection Active
            </Text>
            <Text style={[styles.pageBannerSubtitle, { color: isDark ? '#d4a053' : '#b45309' }]}>
              All failed transactions are automatically refunded to your source account.
            </Text>
          </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          <View style={[styles.statCard, { backgroundColor: statCardBg, borderColor: statBorder }]}>
            <Text style={[styles.statValue, { color: isDark ? '#f8fafc' : BrandColors.navy }]}>
              {stats.total}
            </Text>
            <Text style={[styles.statLabel, { color: statLabelColor }]}>Total Refunds</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: statCardBg, borderColor: statBorder }]}>
            <Text style={[styles.statValue, { color: '#f59e0b' }]}>
              {formatAmountINR(stats.totalAmount)}
            </Text>
            <Text style={[styles.statLabel, { color: statLabelColor }]}>Total Value</Text>
          </View>
        </View>

        <View style={styles.statsGrid}>
          <View style={[styles.statCard, { backgroundColor: statCardBg, borderColor: statBorder }]}>
            <Text style={[styles.statValue, { color: '#22c55e' }]}>{stats.completed}</Text>
            <Text style={[styles.statLabel, { color: statLabelColor }]}>Completed</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: statCardBg, borderColor: statBorder }]}>
            <Text style={[styles.statValue, { color: '#f59e0b' }]}>{stats.pending}</Text>
            <Text style={[styles.statLabel, { color: statLabelColor }]}>Pending</Text>
          </View>

          {stats.failed > 0 && (
            <View style={[styles.statCard, { backgroundColor: statCardBg, borderColor: statBorder }]}>
              <Text style={[styles.statValue, { color: '#ef4444' }]}>{stats.failed}</Text>
              <Text style={[styles.statLabel, { color: statLabelColor }]}>Failed</Text>
            </View>
          )}
        </View>

        {/* Section Header */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeaderText, { color: isDark ? '#94a3b8' : '#475569' }]}>
            REFUND RECORDS
          </Text>
          <Text style={[styles.sectionHeaderCount, { color: isDark ? '#64748b' : '#94a3b8' }]}>
            {refunds.length} {refunds.length === 1 ? 'record' : 'records'}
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
        ) : refunds.length === 0 ? (
          renderEmptyState()
        ) : (
          <FlatList
            data={refunds}
            keyExtractor={(item) => item.id || item.razorpay_payment_id || String(Math.random())}
            renderItem={renderRefundCard}
            ListHeaderComponent={renderHeader}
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
    paddingHorizontal: 14,
    paddingBottom: 120,
    paddingTop: 8,
  },

  // Summary Section
  summarySection: {
    marginBottom: 6,
  },
  pageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 12,
  },
  pageBannerIcon: {
    fontSize: 24,
  },
  pageBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  pageBannerSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
    lineHeight: 15,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  statCard: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase' as any,
    letterSpacing: 0.5,
    marginTop: 3,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 10,
    paddingBottom: 6,
  },
  sectionHeaderText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase' as any,
  },
  sectionHeaderCount: {
    fontSize: 11,
    fontWeight: '600',
  },

  // Card
  cardContainer: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  refNumber: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  refDate: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },

  // Amount
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    marginBottom: 10,
    borderBottomWidth: 1,
  },
  amountBlock: {
    flex: 1,
  },
  amountArrow: {
    paddingHorizontal: 10,
  },
  amountLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase' as any,
    letterSpacing: 0.4,
    marginBottom: 3,
  },
  amountValue: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },

  // Reason
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  reasonIcon: {
    fontSize: 14,
    marginTop: 1,
  },
  reasonText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },

  // Timeline Bar
  timelineBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 4,
  },
  timelineIcon: {
    fontSize: 12,
  },
  timelineText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: -0.1,
  },

  // Expanded
  expandedSection: {
    borderTopWidth: 1,
    marginTop: 10,
    paddingTop: 12,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase' as any,
    marginBottom: 8,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  detailLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  detailValue: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'] as any,
  },
  notesBlock: {
    padding: 10,
    borderRadius: 10,
    marginTop: 10,
  },
  notesText: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 16,
  },

  // Actions
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  syncBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  contactBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // Expand Indicator
  expandIndicator: {
    alignItems: 'center',
    paddingTop: 6,
  },

  // Empty
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyCard: {
    width: '100%',
    maxWidth: 340,
    padding: 32,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  emptyBtn: {
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 12,
  },
  emptyBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});

export default RefundsScreen;
