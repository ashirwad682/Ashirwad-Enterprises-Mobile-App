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
  Modal,
  ScrollView,
  BackHandler,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { refundsApi, persistentCache } from '@ashirwad/api';
import { RefundRecord } from '@ashirwad/types';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';

export interface RefundsScreenProps {
  navigation?: any;
  onOpenSidebar?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  companyName?: string;
}

// ── Refund status visual configuration ────────────────────────────────────────
const REFUND_STATUS_MAP: Record<
  string,
  {
    label: string;
    shortTitle: string;
    icon: string;
    accentColor: string;
    bgLight: string;
    bgDark: string;
    borderLight: string;
    borderDark: string;
    textLight: string;
    textDark: string;
  }
> = {
  initiated: {
    label: 'Refund Initiated',
    shortTitle: 'Payment Received — Auto-Refund Initiated',
    icon: '🔄',
    accentColor: '#f59e0b',
    bgLight: '#fffbeb',
    bgDark: 'rgba(245, 158, 11, 0.14)',
    borderLight: '#fde68a',
    borderDark: 'rgba(251, 191, 36, 0.35)',
    textLight: '#b45309',
    textDark: '#fcd34d',
  },
  processing: {
    label: 'Processing',
    shortTitle: 'Gateway Reversal in Progress',
    icon: '⏳',
    accentColor: '#0ea5e9',
    bgLight: '#f0f9ff',
    bgDark: 'rgba(14, 165, 233, 0.14)',
    borderLight: '#bae6fd',
    borderDark: 'rgba(56, 189, 248, 0.35)',
    textLight: '#0369a1',
    textDark: '#7dd3fc',
  },
  processed: {
    label: 'Refund Completed',
    shortTitle: 'Payment Reversed & Credited',
    icon: '✅',
    accentColor: '#10b981',
    bgLight: '#ecfdf5',
    bgDark: 'rgba(16, 185, 129, 0.14)',
    borderLight: '#a7f3d0',
    borderDark: 'rgba(52, 211, 153, 0.35)',
    textLight: '#047857',
    textDark: '#6ee7b7',
  },
  failed: {
    label: 'Action Required',
    shortTitle: 'Settlement Requires Attention',
    icon: '❌',
    accentColor: '#ef4444',
    bgLight: '#fef2f2',
    bgDark: 'rgba(239, 68, 68, 0.14)',
    borderLight: '#fecaca',
    borderDark: 'rgba(248, 113, 113, 0.35)',
    textLight: '#b91c1c',
    textDark: '#fca5a5',
  },
  verification_pending: {
    label: 'Verification Pending',
    shortTitle: 'Bank Reversal Under Verification',
    icon: '🔍',
    accentColor: '#8b5cf6',
    bgLight: '#f5f3ff',
    bgDark: 'rgba(139, 92, 246, 0.14)',
    borderLight: '#ddd6fe',
    borderDark: 'rgba(167, 139, 250, 0.35)',
    textLight: '#5b21b6',
    textDark: '#c4b5fd',
  },
  action_required: {
    label: 'Action Required',
    shortTitle: 'Bank Confirmation Needed',
    icon: '⚠️',
    accentColor: '#f97316',
    bgLight: '#fff7ed',
    bgDark: 'rgba(249, 115, 22, 0.14)',
    borderLight: '#fed7aa',
    borderDark: 'rgba(251, 146, 60, 0.35)',
    textLight: '#c2410c',
    textDark: '#fdba74',
  },
};

function getStatusMeta(status?: string) {
  return REFUND_STATUS_MAP[String(status || 'initiated').toLowerCase()] || REFUND_STATUS_MAP.initiated;
}

function getReadableReason(rawReason?: string): string {
  if (!rawReason || rawReason === 'SERVER_EXCEPTION_DURING_ORDER') {
    return 'Insufficient stock available at order confirmation. No stock was deducted.';
  }
  return rawReason;
}

function getCaseRefCode(id?: string): string {
  if (!id) return '—';
  return id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
}

function formatRefundDateTime(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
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
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// ── Skeleton Loader ───────────────────────────────────────────────────────────
const RefundSkeletonCard: React.FC<{ isDark: boolean; pulseAnim: Animated.Value }> = ({
  isDark,
  pulseAnim,
}) => {
  const cardBg = isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)';
  const blockBg = isDark ? '#334155' : '#e2e8f0';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(226, 232, 240, 0.85)';

  return (
    <View style={[styles.dossierCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
      <Animated.View style={{ opacity: pulseAnim, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ width: '58%', height: 15, backgroundColor: blockBg, borderRadius: 6 }} />
          <View style={{ width: 88, height: 22, backgroundColor: blockBg, borderRadius: 8 }} />
        </View>
        <View style={{ width: '80%', height: 12, backgroundColor: blockBg, borderRadius: 6 }} />
        <View style={{ width: '100%', height: 64, backgroundColor: blockBg, borderRadius: 12 }} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, height: 38, backgroundColor: blockBg, borderRadius: 12 }} />
          <View style={{ flex: 1, height: 38, backgroundColor: blockBg, borderRadius: 12 }} />
        </View>
      </Animated.View>
    </View>
  );
};

// ── Shared Gateway ID Row ─────────────────────────────────────────────────────
const GatewayIdRow: React.FC<{
  label: string;
  value?: string;
  isDark: boolean;
  onCopy: (val: string, label: string) => void;
}> = ({ label, value, isDark, onCopy }) => {
  const surface = isDark ? 'rgba(30, 41, 59, 0.65)' : '#f8fafc';
  const border = isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0';
  return (
    <View style={[styles.gatewayRow, { backgroundColor: surface, borderColor: border }]}>
      <View style={{ flex: 1, marginRight: 10 }}>
        <Text style={[styles.gatewayLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>{label}</Text>
        <Text
          style={[styles.gatewayValue, { color: isDark ? '#93c5fd' : '#004b93' }]}
          numberOfLines={1}
          ellipsizeMode="middle"
        >
          {value || '—'}
        </Text>
      </View>
      {Boolean(value) && (
        <TouchableOpacity
          onPress={() => onCopy(value!, label)}
          activeOpacity={0.75}
          style={[
            styles.copyPillBtn,
            {
              backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff',
              borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
            },
          ]}
        >
          <Text style={[styles.copyPillText, { color: isDark ? '#93c5fd' : '#004b93' }]}>Copy</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

// ── 4-Stage Settlement Stepper ────────────────────────────────────────────────
const ReversalPipeline: React.FC<{ isProcessed: boolean; isFailed: boolean; isDark: boolean }> = ({
  isProcessed,
  isFailed,
  isDark,
}) => {
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkMuted = isDark ? '#64748b' : '#94a3b8';
  const stages = [
    { label: 'Captured', done: true, active: false },
    { label: 'Safeguard', done: true, active: false },
    { label: 'Gateway', done: isProcessed, active: !isProcessed && !isFailed, failed: isFailed },
    { label: 'Credited', done: isProcessed, active: false },
  ];

  return (
    <View style={styles.pipelineBox}>
      <Text style={[styles.pipelineEyebrow, { color: isDark ? '#94a3b8' : '#64748b' }]}>
        REVERSAL & SETTLEMENT PIPELINE
      </Text>
      <View style={styles.stepperRow}>
        {stages.map((st, idx) => {
          const dotBg = st.done
            ? '#10b981'
            : st.failed
              ? '#ef4444'
              : st.active
                ? '#f59e0b'
                : isDark
                  ? '#334155'
                  : '#cbd5e1';
          const lineBg = st.done ? '#10b981' : st.active ? '#f59e0b' : isDark ? '#334155' : '#e2e8f0';
          return (
            <React.Fragment key={st.label}>
              <View style={styles.stepItem}>
                <View style={[styles.stepDot, { backgroundColor: dotBg }]}>
                  <Text style={styles.stepDotIcon}>
                    {st.done ? '✓' : st.failed ? '!' : st.active ? '•' : '⏱'}
                  </Text>
                </View>
                <Text
                  style={[styles.stepLabel, { color: st.done || st.active ? inkPrimary : inkMuted }]}
                  numberOfLines={1}
                >
                  {st.label}
                </Text>
              </View>
              {idx < stages.length - 1 && (
                <View style={[styles.stepConnector, { backgroundColor: lineBg }]} />
              )}
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
};

// ── Main Screen Component ─────────────────────────────────────────────────────
export const RefundsScreen: React.FC<RefundsScreenProps> = ({
  navigation,
  onOpenSidebar,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  companyName = 'ASHIRWAD ENTERPRISES',
}) => {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const targetUserId = user?.id || '';

  const initialCached = useMemo(() => {
    if (!targetUserId) return null;
    return persistentCache.getSync<RefundRecord[]>(
      persistentCache.getUserKey(targetUserId, 'refunds')
    );
  }, [targetUserId]);

  const [refunds, setRefunds] = useState<RefundRecord[]>(initialCached || []);
  const [loading, setLoading] = useState(!initialCached);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [selectedDossier, setSelectedDossier] = useState<RefundRecord | null>(null);

  // Instant Tracker & List Filter
  const [lookupInput, setLookupInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'initiated' | 'processed' | 'failed'>('all');
  const [searchFilter, setSearchFilter] = useState('');

  // Skeleton pulse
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

  // Hardware & navigation back press handler for open Dossier Detail Modal
  useEffect(() => {
    const onBackPress = () => {
      if (selectedDossier) {
        setSelectedDossier(null);
        return true;
      }
      return false;
    };
    const unregisterNav = navigation?.registerBackHandler?.(onBackPress);
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => {
      unregisterNav?.();
      sub.remove();
    };
  }, [navigation, selectedDossier]);

  // Stats
  const stats = useMemo(() => {
    const total = refunds.length;
    const totalAmount = refunds.reduce(
      (sum, r) => sum + Number(r.refund_amount || r.amount || 0),
      0
    );
    const completed = refunds.filter((r) => r.refund_status === 'processed').length;
    const pending = refunds.filter(
      (r) =>
        r.refund_status === 'initiated' ||
        r.refund_status === 'processing' ||
        r.refund_status === 'verification_pending'
    ).length;
    const failed = refunds.filter(
      (r) => r.refund_status === 'failed' || r.refund_status === 'action_required'
    ).length;
    return { total, totalAmount, completed, pending, failed };
  }, [refunds]);

  // Filtered list
  const filteredRefunds = useMemo(() => {
    return refunds.filter((r) => {
      if (!r) return false;
      const status = String(r.refund_status || 'initiated').toLowerCase();
      if (statusFilter === 'initiated') {
        if (status !== 'initiated' && status !== 'processing' && status !== 'verification_pending') {
          return false;
        }
      } else if (statusFilter === 'processed' && status !== 'processed') {
        return false;
      } else if (statusFilter === 'failed' && status !== 'failed' && status !== 'action_required') {
        return false;
      }

      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase().trim();
        const fields = [
          getCaseRefCode(r.id),
          r.id,
          r.razorpay_payment_id,
          r.razorpay_refund_id,
          r.razorpay_order_id,
          r.reason,
          getReadableReason(r.reason),
          String(r.refund_amount || r.amount || ''),
        ];
        return fields.some((f) => String(f || '').toLowerCase().includes(q));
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

  const handleLookupSpecificId = async (overrideQuery?: string) => {
    const cleanId = (typeof overrideQuery === 'string' ? overrideQuery : searchFilter || lookupInput)
      .trim()
      .replace(/^#/, '');
    if (!cleanId) {
      Alert.alert(
        'Enter Reference ID',
        'Please enter a Case Ref (e.g. F3083CA4), Payment ID (pay_...), or Refund ID.'
      );
      return;
    }

    setLookupLoading(true);
    try {
      const specific = await refundsApi.getRefundById(cleanId);
      if (specific) {
        setRefunds((prev) => {
          const arr = Array.isArray(prev) ? prev : [];
          const exists = arr.some(
            (r) =>
              r.id === specific.id ||
              (r.razorpay_refund_id && r.razorpay_refund_id === specific.razorpay_refund_id)
          );
          if (exists) {
            return arr.map((r) => (r.id === specific.id ? specific : r));
          }
          return [specific, ...arr];
        });
        setSelectedDossier(specific);
      } else if (filteredRefunds.length === 0) {
        Alert.alert(
          'Not Found',
          'No refund dossier matching this Case Ref, Payment ID, or Refund ID was found.'
        );
      }
    } catch (err: any) {
      Alert.alert('Search Error', err?.message || 'Failed to retrieve refund dossier.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSync = useCallback(
    async (refundId: string) => {
      setSyncingId(refundId);
      try {
        const result = await refundsApi.syncRefundStatus(refundId, targetUserId);
        if (result?.ok && result.refund) {
          setRefunds((prev) =>
            prev.map((r) =>
              r.id === refundId || r.razorpay_refund_id === refundId
                ? { ...r, ...result.refund }
                : r
            )
          );
          setSelectedDossier((prev) =>
            prev && (prev.id === refundId || prev.razorpay_refund_id === refundId)
              ? { ...prev, ...result.refund }
              : prev
          );
          Alert.alert(
            result.synced ? 'Status Updated ✓' : 'Sync Complete ✓',
            result.message || 'Refund status has been verified with Razorpay.'
          );
        } else {
          Alert.alert('Sync Notice', result?.message || 'Could not verify live status right now.');
        }
      } catch (_) {
        Alert.alert('Error', 'Failed to sync refund status. Please try again.');
      } finally {
        setSyncingId(null);
      }
    },
    [targetUserId]
  );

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

  // Theme tokens matching HomeScreenNewUI & NotificationsScreen
  const glassSurface = isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.92)';
  const glassSoft = isDark ? 'rgba(30, 41, 59, 0.68)' : '#f8fafc';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(226, 232, 240, 0.88)';
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkMuted = isDark ? '#94a3b8' : '#64748b';

  // ── Refund Dossier Card ───────────────────────────────────────────────────
  const renderRefundCard = useCallback(
    ({ item: refund }: { item: RefundRecord }) => {
      const status = String(refund.refund_status || 'initiated').toLowerCase();
      const isProc = status === 'processed';
      const isFail = status === 'failed' || status === 'action_required';
      const meta = getStatusMeta(status);
      const isSyncing = syncingId === refund.id;
      const refundAmount = Number(refund.refund_amount || refund.amount || 0);
      const caseRef = getCaseRefCode(refund.id);
      const pillBg = isDark ? meta.bgDark : meta.bgLight;
      const pillBorder = isDark ? meta.borderDark : meta.borderLight;
      const pillText = isDark ? meta.textDark : meta.textLight;

      return (
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => setSelectedDossier(refund)}
          style={[
            styles.dossierCard,
            {
              backgroundColor: glassSurface,
              borderColor: borderCol,
              borderLeftWidth: 4,
              borderLeftColor: meta.accentColor,
            },
          ]}
        >
          {/* Card Header */}
          <View style={styles.dossierHeaderRow}>
            <View style={[styles.statusSquircle, { backgroundColor: pillBg, borderColor: pillBorder }]}>
              <Text style={{ fontSize: 16 }}>{meta.icon}</Text>
            </View>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={[styles.dossierTitle, { color: inkPrimary }]} numberOfLines={2}>
                {meta.shortTitle}
              </Text>
              <Text style={[styles.dossierReason, { color: inkMuted }]} numberOfLines={2}>
                {getReadableReason(refund.reason)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => copyToClipboard(caseRef, 'Case Reference ID')}
              activeOpacity={0.75}
              style={[
                styles.caseRefPill,
                {
                  backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff',
                  borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
                },
              ]}
            >
              <Text style={[styles.caseRefText, { color: isDark ? '#93c5fd' : '#1d4ed8' }]}>
                #{caseRef}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Amount & Status Summary Strip */}
          <View
            style={[
              styles.amountSummaryStrip,
              { backgroundColor: glassSoft, borderColor: borderCol },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.summaryStripLabel, { color: inkMuted }]}>
                PAID & REFUND AMOUNT
              </Text>
              <Text style={[styles.summaryStripAmount, { color: meta.accentColor }]}>
                {formatAmountINR(refundAmount)}
              </Text>
            </View>

            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <View style={[styles.statusPill, { backgroundColor: pillBg, borderColor: pillBorder }]}>
                <View style={[styles.statusDot, { backgroundColor: meta.accentColor }]} />
                <Text style={[styles.statusPillText, { color: pillText }]}>{meta.label}</Text>
              </View>
              <Text style={[styles.timestampText, { color: inkMuted }]}>
                {formatRefundDateTime(refund.created_at)}
              </Text>
            </View>
          </View>

          {/* Notice Banner */}
          <View style={[styles.assuranceBanner, { backgroundColor: pillBg, borderColor: pillBorder }]}>
            <Text style={[styles.assuranceText, { color: pillText }]}>
              {isProc
                ? '✓ Refund confirmed by gateway and credited back to your original payment source.'
                : isFail
                  ? '⚠️ Settlement requires review. Priority desk is available for instant resolution.'
                  : '🛡️ 100% protected: auto-refund reversal triggered to your original payment source (3–5 working days TAT).'}
            </Text>
          </View>

          {/* Clean Full-Width Gateway ID Rows */}
          <View style={{ gap: 7, marginBottom: 12 }}>
            <GatewayIdRow
              label="RAZORPAY PAYMENT ID"
              value={refund.razorpay_payment_id}
              isDark={isDark}
              onCopy={copyToClipboard}
            />
            <GatewayIdRow
              label="RAZORPAY ORDER ID"
              value={refund.razorpay_order_id}
              isDark={isDark}
              onCopy={copyToClipboard}
            />
            <GatewayIdRow
              label="RAZORPAY REFUND ID"
              value={refund.razorpay_refund_id}
              isDark={isDark}
              onCopy={copyToClipboard}
            />
          </View>

          {/* 4-Stage Visual Settlement Pipeline */}
          <ReversalPipeline isProcessed={isProc} isFailed={isFail} isDark={isDark} />

          {/* Action Footer */}
          <View style={styles.cardActionsRow}>
            <TouchableOpacity
              style={[
                styles.syncGatewayBtn,
                {
                  backgroundColor: isDark ? 'rgba(59, 130, 246, 0.14)' : '#eff6ff',
                  borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
                },
              ]}
              onPress={() => handleSync(refund.id)}
              disabled={isSyncing}
              activeOpacity={0.75}
            >
              {isSyncing ? (
                <ActivityIndicator size="small" color="#2563eb" />
              ) : (
                <Text style={[styles.syncGatewayText, { color: isDark ? '#93c5fd' : '#004b93' }]}>
                  🔄 Verify Status
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.detailActionBtn}
              onPress={() => setSelectedDossier(refund)}
              activeOpacity={0.8}
            >
              <Text style={styles.detailActionText}>📄 Full Dossier ›</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      );
    },
    [isDark, glassSurface, glassSoft, borderCol, inkPrimary, inkMuted, syncingId, handleSync, copyToClipboard]
  );

  // ── Empty State ───────────────────────────────────────────────────────────
  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <View
        style={[
          styles.emptyCard,
          { backgroundColor: glassSurface, borderColor: borderCol },
        ]}
      >
        <View
          style={[
            styles.emptyIconCircle,
            { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff' },
          ]}
        >
          <Text style={{ fontSize: 30 }}>🛡️</Text>
        </View>
        <Text style={[styles.emptyTitle, { color: inkPrimary }]}>No Refund Dossiers Found</Text>
        <Text style={[styles.emptySubtitle, { color: inkMuted }]}>
          {searchFilter || statusFilter !== 'all'
            ? 'No refund records match your active search or filter criteria.'
            : 'You have no recorded auto-refund reversals. Tap the search icon in the header to look up a Case Ref or Payment ID.'}
        </Text>
        {(Boolean(searchFilter) || statusFilter !== 'all') && (
          <TouchableOpacity
            onPress={() => {
              setSearchFilter('');
              setStatusFilter('all');
            }}
            style={styles.resetFilterBtn}
            activeOpacity={0.8}
          >
            <Text style={styles.resetFilterText}>Show All Dossiers</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  // ── Top List Header (HomeScreenNewUI Hero Console + Tracker Console) ──────
  const renderHeader = () => (
    <View style={styles.headerStack}>
      {/* 1. FROSTED LIQUID GLASS EXECUTIVE HERO CONSOLE CARD */}
      <View style={styles.heroCardShadow}>
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: glassSurface,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.98)',
            },
          ]}
        >
          <View
            style={[
              styles.heroTopSpecular,
              { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.18)' : '#ffffff' },
            ]}
          />
          <View
            style={[
              styles.heroGlowRight,
              { backgroundColor: isDark ? 'rgba(240, 100, 28, 0.12)' : 'rgba(249, 178, 61, 0.12)' },
            ]}
          />

          {/* Top Identity Row */}
          <View style={styles.heroTopRow}>
            <View
              style={[
                styles.heroEmblem,
                {
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ecfdf5',
                  borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#a7f3d0',
                },
              ]}
            >
              <Text style={{ fontSize: 18 }}>🛡️</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.heroTitle, { color: inkPrimary }]} numberOfLines={1}>
                Refund Status & Tracking
              </Text>
              <View style={styles.heroEyebrowBadgeRow}>
                <View
                  style={[
                    styles.automatedPill,
                    {
                      backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff',
                      borderColor: isDark ? 'rgba(96, 165, 250, 0.32)' : '#bfdbfe',
                    },
                  ]}
                >
                  <Text style={[styles.automatedPillText, { color: isDark ? '#93c5fd' : '#1d4ed8' }]}>
                    ● AUTOMATED REVERSALS
                  </Text>
                </View>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => loadRefunds(true)}
              disabled={refreshing}
              activeOpacity={0.8}
              style={[styles.heroSyncBtn, { backgroundColor: glassSoft, borderColor: borderCol }]}
            >
              {refreshing ? (
                <ActivityIndicator size="small" color="#004b93" />
              ) : (
                <Text style={[styles.heroSyncText, { color: isDark ? '#93c5fd' : '#004b93' }]}>
                  ↻ Sync
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <Text style={[styles.heroDesc, { color: inkMuted }]}>
            Full payment protection for orders halted by stock or server safeguards—automatically reversed to your source account.
          </Text>

          {/* Focal Volume Display */}
          <View style={styles.heroVolumeRow}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={[styles.heroVolumeLabel, { color: inkMuted }]}>
                PROTECTED & REFUNDED VOLUME
              </Text>
              <Text
                style={[styles.heroVolumeValue, { color: inkPrimary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatAmountINR(stats.totalAmount)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => Linking.openURL('tel:+917004309630')}
              activeOpacity={0.85}
              style={styles.heroHelpBtn}
            >
              <Text style={styles.heroHelpBtnText}>📞 Helpline</Text>
            </TouchableOpacity>
          </View>

          {/* 3-Column Light Glass Telemetry Dock (Interactive Filter Tabs) */}
          <View
            style={[
              styles.heroTelemetryDock,
              {
                backgroundColor: glassSoft,
                borderColor: isDark ? 'rgba(255, 255, 255, 0.09)' : '#e2e8f0',
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.telemetryCell,
                statusFilter === 'all' && {
                  backgroundColor: isDark ? 'rgba(59, 130, 246, 0.14)' : '#ffffff',
                  borderRadius: 10,
                },
              ]}
              onPress={() => setStatusFilter('all')}
              activeOpacity={0.75}
            >
              <Text style={[styles.telemetryLabel, { color: inkMuted }]}>TOTAL LOGGED</Text>
              <Text style={[styles.telemetryValue, { color: inkPrimary }]}>{stats.total}</Text>
              <Text style={[styles.telemetrySub, { color: isDark ? '#93c5fd' : '#004b93' }]}>
                All Cases
              </Text>
            </TouchableOpacity>

            <View
              style={[
                styles.telemetryDivider,
                { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0' },
              ]}
            />

            <TouchableOpacity
              style={[
                styles.telemetryCell,
                statusFilter === 'initiated' && {
                  backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#ffffff',
                  borderRadius: 10,
                },
              ]}
              onPress={() => setStatusFilter('initiated')}
              activeOpacity={0.75}
            >
              <Text style={[styles.telemetryLabel, { color: inkMuted }]}>IN PROGRESS</Text>
              <Text style={[styles.telemetryValue, { color: '#d97706' }]}>{stats.pending}</Text>
              <Text style={[styles.telemetrySub, { color: '#d97706' }]}>3–5d TAT</Text>
            </TouchableOpacity>

            <View
              style={[
                styles.telemetryDivider,
                { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0' },
              ]}
            />

            <TouchableOpacity
              style={[
                styles.telemetryCell,
                statusFilter === 'processed' && {
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#ffffff',
                  borderRadius: 10,
                },
              ]}
              onPress={() => setStatusFilter('processed')}
              activeOpacity={0.75}
            >
              <Text style={[styles.telemetryLabel, { color: inkMuted }]}>SETTLED</Text>
              <Text style={[styles.telemetryValue, { color: '#059669' }]}>{stats.completed}</Text>
              <Text style={[styles.telemetrySub, { color: '#059669' }]}>Credited</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Compact Status Filter Tabs (Middle Tracker Card removed; search lives in top header) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterPillsRow}
      >
        {[
          { id: 'all', label: `All (${refunds.length})` },
          { id: 'initiated', label: `In Progress (${stats.pending})` },
          { id: 'processed', label: `Settled (${stats.completed})` },
          ...(stats.failed > 0 ? [{ id: 'failed', label: `Action (${stats.failed})` }] : []),
        ].map((tab) => {
          const isActive = statusFilter === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              onPress={() => setStatusFilter(tab.id as any)}
              activeOpacity={0.75}
              style={[
                styles.filterTabPill,
                {
                  backgroundColor: isActive
                    ? '#004b93'
                    : isDark
                      ? 'rgba(30, 41, 59, 0.72)'
                      : '#f1f5f9',
                  borderColor: isActive ? '#004b93' : borderCol,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterTabPillText,
                  { color: isActive ? '#ffffff' : inkMuted },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Active Header Search Filter Indicator */}
      {searchFilter.trim().length > 0 && (
        <View
          style={[
            styles.activeSearchBanner,
            {
              backgroundColor: isDark ? 'rgba(30, 58, 138, 0.28)' : '#eff6ff',
              borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
            },
          ]}
        >
          <Text
            style={[styles.activeSearchText, { color: isDark ? '#93c5fd' : '#1d4ed8' }]}
            numberOfLines={1}
          >
            🔍 Filtering dossiers by "{searchFilter.trim()}"
          </Text>
          <View style={styles.activeSearchActions}>
            <TouchableOpacity
              onPress={() => handleLookupSpecificId(searchFilter)}
              disabled={lookupLoading}
              activeOpacity={0.75}
              style={styles.lookupChipBtn}
            >
              {lookupLoading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.lookupChipBtnText}>Track ID</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setSearchFilter('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={[styles.clearSearchText, { color: isDark ? '#93c5fd' : '#1d4ed8' }]}>
                ✕
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Section Header */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeaderText, { color: inkPrimary }]}>Refund Dossiers</Text>
        <Text style={[styles.sectionHeaderCount, { color: inkMuted }]}>
          {filteredRefunds.length} {filteredRefunds.length === 1 ? 'record' : 'records'}
        </Text>
      </View>
    </View>
  );

  // ── Main Render ───────────────────────────────────────────────────────────
  return (
    <View style={[styles.container, { backgroundColor: 'transparent' }]}>
      <BlurredAmbientBackground />

      {/* Unified Brand Header Matching Home, Profile & Notifications */}
      <AshirwadGlobalHeader
        showBack={Boolean(navigation?.goBack)}
        onBack={() => navigation?.goBack?.()}
        onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
        onOpenNotifications={onOpenNotifications || (() => navigation?.navigate?.('Notifications'))}
        unreadNotificationsCount={unreadNotificationsCount}
        companyName={companyName}
        territory="Payment Protection & Refunds"
        showNotificationBell={true}
        showHomeSearchBar={true}
        homeSearchQuery={searchFilter}
        onHomeSearchChange={setSearchFilter}
        onHomeSearchSubmit={(q) => handleLookupSpecificId(q)}
        homeSearchPlaceholder="Search Case Ref (#F3083CA4), pay_..., or rfnd_..."
      />

      {loading && refunds.length === 0 ? (
        <FlatList
          data={[1, 2, 3]}
          keyExtractor={(item) => String(item)}
          renderItem={() => <RefundSkeletonCard isDark={isDark} pulseAnim={skeletonPulse} />}
          ListHeaderComponent={renderHeader}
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

      {/* =====================================================================
          SECOND VIEW: REFUND DOSSIER DETAIL MODAL (Matching New Glass UI)
         ===================================================================== */}
      <Modal
        visible={Boolean(selectedDossier)}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setSelectedDossier(null)}
      >
        {selectedDossier
          ? (() => {
              const status = String(selectedDossier.refund_status || 'initiated').toLowerCase();
              const isProc = status === 'processed';
              const isFail = status === 'failed' || status === 'action_required';
              const meta = getStatusMeta(status);
              const caseRef = getCaseRefCode(selectedDossier.id);
              const amount = Number(selectedDossier.refund_amount || selectedDossier.amount || 0);
              const isSyncing = syncingId === selectedDossier.id;
              const pillBg = isDark ? meta.bgDark : meta.bgLight;
              const pillBorder = isDark ? meta.borderDark : meta.borderLight;
              const pillText = isDark ? meta.textDark : meta.textLight;

              return (
                <View style={styles.modalBackdrop}>
                  <View
                    style={[
                      styles.dossierModalSheet,
                      {
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: borderCol,
                      },
                    ]}
                  >
                    {/* Handle Bar + Modal Header */}
                    <View style={[styles.sheetHandle, { backgroundColor: isDark ? '#334155' : '#cbd5e1' }]} />
                    <View style={styles.sheetHeaderRow}>
                      <View style={[styles.statusSquircle, { backgroundColor: pillBg, borderColor: pillBorder }]}>
                        <Text style={{ fontSize: 18 }}>{meta.icon}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.sheetTitle, { color: inkPrimary }]}>
                          Refund Dossier #{caseRef}
                        </Text>
                        <Text style={[styles.sheetSub, { color: inkMuted }]}>
                          {formatRefundDateTime(selectedDossier.created_at)}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setSelectedDossier(null)}
                        style={[styles.sheetCloseBtn, { backgroundColor: glassSoft }]}
                      >
                        <Text style={{ fontSize: 15, fontWeight: '800', color: inkMuted }}>✕</Text>
                      </TouchableOpacity>
                    </View>

                    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 12 }}>
                      {/* Focal Amount Card */}
                      <View style={[styles.modalHeroBox, { backgroundColor: pillBg, borderColor: pillBorder }]}>
                        <Text style={[styles.summaryStripLabel, { color: pillText }]}>
                          REFUND REVERSAL AMOUNT
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                          <Text style={[styles.modalHeroAmount, { color: meta.accentColor }]}>
                            {formatAmountINR(amount)}
                          </Text>
                          <View style={[styles.statusPill, { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: pillBorder }]}>
                            <View style={[styles.statusDot, { backgroundColor: meta.accentColor }]} />
                            <Text style={[styles.statusPillText, { color: pillText }]}>{meta.label}</Text>
                          </View>
                        </View>
                        <Text style={[styles.assuranceText, { color: pillText, marginTop: 8 }]}>
                          {getReadableReason(selectedDossier.reason)}
                        </Text>
                      </View>

                      {/* Pipeline */}
                      <ReversalPipeline isProcessed={isProc} isFailed={isFail} isDark={isDark} />

                      {/* All Reference Identifiers */}
                      <View style={{ gap: 8 }}>
                        <Text style={[styles.pipelineEyebrow, { color: inkMuted }]}>
                          GATEWAY AUDIT IDENTIFIERS
                        </Text>
                        <GatewayIdRow
                          label="CASE REFERENCE"
                          value={`#${caseRef}`}
                          isDark={isDark}
                          onCopy={copyToClipboard}
                        />
                        <GatewayIdRow
                          label="RAZORPAY PAYMENT ID"
                          value={selectedDossier.razorpay_payment_id}
                          isDark={isDark}
                          onCopy={copyToClipboard}
                        />
                        <GatewayIdRow
                          label="RAZORPAY ORDER ID"
                          value={selectedDossier.razorpay_order_id}
                          isDark={isDark}
                          onCopy={copyToClipboard}
                        />
                        <GatewayIdRow
                          label="RAZORPAY REFUND ID"
                          value={selectedDossier.razorpay_refund_id}
                          isDark={isDark}
                          onCopy={copyToClipboard}
                        />
                      </View>

                      {/* Settlement Guidance */}
                      <View style={[styles.tatGuidanceBox, { backgroundColor: glassSoft, borderColor: borderCol }]}>
                        <Text style={[styles.tatTitle, { color: inkPrimary }]}>
                          🏦 Bank Settlement Timeline
                        </Text>
                        <Text style={[styles.tatBody, { color: inkMuted }]}>
                          UPI reversals typically reflect within 24–48 hours. Debit/Credit Card and NetBanking refunds settle in 3–5 business working days per RBI & issuing bank cycles.
                        </Text>
                      </View>
                    </ScrollView>

                    {/* Footer Actions */}
                    <View style={styles.sheetFooterRow}>
                      <TouchableOpacity
                        style={[
                          styles.syncGatewayBtn,
                          {
                            backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff',
                            borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
                          },
                        ]}
                        onPress={() => handleSync(selectedDossier.id)}
                        disabled={isSyncing}
                        activeOpacity={0.75}
                      >
                        {isSyncing ? (
                          <ActivityIndicator size="small" color="#2563eb" />
                        ) : (
                          <Text style={[styles.syncGatewayText, { color: isDark ? '#93c5fd' : '#004b93' }]}>
                            🔄 Verify Live
                          </Text>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.detailActionBtn}
                        onPress={() => {
                          setSelectedDossier(null);
                          navigation?.navigate?.('SupportTicket', {
                            subject: `Refund Inquiry #${caseRef}`,
                          });
                        }}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.detailActionText}>🎫 Raise Ticket</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.callPillBtn]}
                        onPress={() => Linking.openURL('tel:+917004309630')}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.callPillText}>📞 Call</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })()
          : null}
      </Modal>
    </View>
  );
};

// ── Styles (Frosted Glass New UI Matching HomeScreenNewUI) ───────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 136,
  },
  headerStack: {
    gap: 12,
    marginBottom: 8,
  },

  // Hero Console Card (HomeScreenNewUI Parity)
  heroCardShadow: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 5,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  heroTopSpecular: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1.5,
    opacity: 0.9,
  },
  heroGlowRight: {
    position: 'absolute',
    right: -30,
    top: -30,
    width: 140,
    height: 140,
    borderRadius: 70,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  heroEmblem: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  heroEyebrowBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  automatedPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  automatedPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  heroSyncBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSyncText: {
    fontSize: 12,
    fontWeight: '800',
  },
  heroDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 12,
  },
  heroVolumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 14,
  },
  heroVolumeLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroVolumeValue: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.6,
    marginTop: 2,
  },
  heroHelpBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  heroHelpBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  heroTelemetryDock: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 6,
  },
  telemetryCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  telemetryDivider: {
    width: 1,
    height: 34,
  },
  telemetryLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  telemetryValue: {
    fontSize: 17,
    fontWeight: '900',
    marginTop: 2,
  },
  telemetrySub: {
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 1,
  },

  // Instant Dossier Tracker Console
  trackerCard: {
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  trackerTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  trackerSub: {
    fontSize: 11.5,
    marginTop: 2,
    marginBottom: 12,
  },
  lookupInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  lookupTextInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  lookupSubmitBtn: {
    backgroundColor: '#004b93',
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lookupSubmitBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  filterDividerRow: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 10,
  },
  filterSearchInput: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 12,
  },
  filterPillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 2,
  },
  filterTabPill: {
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterTabPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  activeSearchBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  activeSearchText: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  activeSearchActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lookupChipBtn: {
    backgroundColor: '#004b93',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  lookupChipBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  clearSearchText: {
    fontSize: 14,
    fontWeight: '800',
  },

  // Section Header
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  sectionHeaderText: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionHeaderCount: {
    fontSize: 11.5,
    fontWeight: '700',
  },

  // Dossier Cards
  dossierCard: {
    borderRadius: 20,
    borderWidth: 1.2,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  dossierHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  statusSquircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dossierTitle: {
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 18,
  },
  dossierReason: {
    fontSize: 11.5,
    lineHeight: 15.5,
    marginTop: 2,
  },
  caseRefPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  caseRefText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 10.5,
    fontWeight: '800',
  },

  // Amount & Status Strip
  amountSummaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  summaryStripLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  summaryStripAmount: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.3,
    marginTop: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  timestampText: {
    fontSize: 10,
    fontWeight: '600',
  },

  // Assurance Banner
  assuranceBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    marginBottom: 12,
  },
  assuranceText: {
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
  },

  // Full-Width Gateway ID Rows
  gatewayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  gatewayLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  gatewayValue: {
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginTop: 1,
  },
  copyPillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  copyPillText: {
    fontSize: 10.5,
    fontWeight: '800',
  },

  // Pipeline Stepper
  pipelineBox: {
    marginBottom: 12,
    paddingTop: 2,
  },
  pipelineEyebrow: {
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
    width: 58,
  },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stepDotIcon: {
    fontSize: 10,
    color: '#ffffff',
    fontWeight: '900',
  },
  stepLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  stepConnector: {
    flex: 1,
    height: 2,
    marginBottom: 14,
  },

  // Action Buttons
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
    fontSize: 12,
    fontWeight: '800',
  },
  detailActionBtn: {
    flex: 1,
    backgroundColor: '#ea580c',
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailActionText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },

  // Empty State
  emptyContainer: {
    paddingVertical: 24,
  },
  emptyCard: {
    borderRadius: 22,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    padding: 26,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17.5,
  },
  resetFilterBtn: {
    marginTop: 14,
    backgroundColor: '#004b93',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  resetFilterText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },

  // Dossier Detail Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    justifyContent: 'flex-end',
  },
  dossierModalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 18,
    maxHeight: '88%',
  },
  sheetHandle: {
    width: 44,
    height: 4.5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 16.5,
    fontWeight: '900',
  },
  sheetSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeroBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  modalHeroAmount: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  tatGuidanceBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    gap: 4,
  },
  tatTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  tatBody: {
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  sheetFooterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
  },
  callPillBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callPillText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
});
