import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { deliveryApi } from '@ashirwad/api';
import { formatCurrency } from '@ashirwad/utils';
import { Order } from '@ashirwad/types';

const COLORS = {
  bg: '#FDF4F5',
  heroBg: '#FFF9F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#FFFDFB',
  primary: '#2563EB',
  primarySoft: '#EFF6FF',
  pink: '#FF5C77',
  pinkSoft: '#FFF1F2',
  indigo: '#4F46E5',
  indigoSoft: '#EEF2FF',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  emerald: '#059669',
  emeraldSoft: '#ECFDF5',
  textDark: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#F0E6DE',
  borderLight: '#F7F1EC',
};

const STAGE_SEQUENCE = ['pending', 'assigned', 'packed', 'dispatched', 'out_for_delivery', 'delivered'];

const normalizeStatus = (status?: string | null): string => {
  if (!status) return 'pending';
  const clean = status.toString().toLowerCase().replace(/[-\s]+/g, '_');
  return STAGE_SEQUENCE.includes(clean) ? clean : 'pending';
};

const formatDateTime = (iso?: string | null): string | null => {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return null;
  }
};

const formatEventTitle = (eventType?: string | null): string => {
  if (!eventType) return 'System Update';
  return eventType
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

const formatEventDetails = (details: any): string => {
  if (!details) return 'Status updated in dispatch system';
  if (typeof details === 'string') {
    const trimmed = details.trim();
    if (trimmed.startsWith('{')) {
      try {
        return formatEventDetails(JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  if (typeof details === 'object') {
    const preferred = details.message || details.note || details.description || details.reason;
    if (preferred && typeof preferred === 'string') return preferred;

    const entries = Object.entries(details)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .slice(0, 4)
      .map(([k, v]) => {
        const keyLabel = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        const valStr = typeof v === 'object' ? JSON.stringify(v) : String(v);
        return `${keyLabel}: ${valStr}`;
      });
    return entries.length > 0 ? entries.join(' • ') : 'Event logged cleanly';
  }
  return String(details);
};

const getEventIcon = (eventType?: string | null): { name: keyof typeof Ionicons.glyphMap; color: string; bg: string } => {
  const t = (eventType || '').toLowerCase();
  if (t.includes('deliver') || t.includes('otp') || t.includes('handover')) {
    return { name: 'checkmark-done-circle', color: COLORS.emerald, bg: COLORS.emeraldSoft };
  }
  if (t.includes('cash') || t.includes('cod') || t.includes('pay')) {
    return { name: 'cash-outline', color: COLORS.amber, bg: COLORS.amberSoft };
  }
  if (t.includes('dispatch') || t.includes('ship') || t.includes('start') || t.includes('out')) {
    return { name: 'bicycle-outline', color: COLORS.indigo, bg: COLORS.indigoSoft };
  }
  if (t.includes('pack')) {
    return { name: 'cube-outline', color: COLORS.pink, bg: COLORS.pinkSoft };
  }
  return { name: 'document-text-outline', color: COLORS.primary, bg: COLORS.primarySoft };
};

export const DeliveryJourneyModal: React.FC<{
  visible: boolean;
  order: Order | null;
  onClose: () => void;
}> = ({ visible, order, onClose }) => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadLogs = useCallback(async () => {
    if (!order?.id) return;
    setLoading(true);
    try {
      const data = await deliveryApi.getDeliveryLogs(order.id);
      setLogs(Array.isArray(data) ? data : []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [order?.id]);

  useEffect(() => {
    if (visible && order?.id) {
      loadLogs();
    }
  }, [visible, order?.id, loadLogs]);

  if (!order) return null;

  const status = normalizeStatus(order.delivery_status);
  const rankMap: Record<string, number> = {
    pending: -1,
    assigned: -1,
    packed: 0,
    dispatched: 1,
    out_for_delivery: 2,
    delivered: 3,
  };
  const currentRank = rankMap[status] ?? -1;
  const isDelivered = status === 'delivered';
  const milestones = (order as any).milestones || {};
  const isCod = String(order.payment_method || '').toUpperCase() === 'COD';
  const completedCount = isDelivered ? 4 : Math.max(0, currentRank + 1);

  const stages = [
    {
      key: 'packed',
      label: 'Order Packed & Verified',
      icon: 'cube-outline' as const,
      doneIcon: 'cube' as const,
      time: milestones.packed_at || (currentRank >= 0 ? order.created_at : null),
      desc: 'Items verified and sealed for dispatch',
    },
    {
      key: 'dispatched',
      label: 'Dispatched from Hub',
      icon: 'bus-outline' as const,
      doneIcon: 'bus' as const,
      time: milestones.dispatched_at,
      desc: 'Left Patna Central Depot with partner',
    },
    {
      key: 'out_for_delivery',
      label: 'Out for Delivery',
      icon: 'bicycle-outline' as const,
      doneIcon: 'bicycle' as const,
      time: milestones.out_for_delivery_at,
      desc: 'En route to customer location',
    },
    {
      key: 'delivered',
      label: 'Delivered (OTP Verified)',
      icon: 'shield-checkmark-outline' as const,
      doneIcon: 'shield-checkmark' as const,
      time: milestones.delivered_at || (order as any).delivered_at,
      desc: 'Handover confirmed with 6-digit OTP',
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdropDismiss} activeOpacity={1} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.dragHandle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerIconBox}>
              <Ionicons name="git-network-outline" size={20} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Delivery Logs & Audit</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                #{order.id.slice(0, 8).toUpperCase()} • {order.customer_name || 'Customer'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={loadLogs}
              style={styles.iconActionBtn}
              disabled={loading}
              activeOpacity={0.75}
            >
              {loading ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Ionicons name="refresh" size={16} color={COLORS.primary} />
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.75}>
              <Ionicons name="close" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Order Summary Strip */}
            <View style={styles.summaryStrip}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLbl}>PROGRESS</Text>
                <Text style={styles.summaryVal}>{completedCount} / 4</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLbl}>VALUE</Text>
                <Text style={styles.summaryVal}>{formatCurrency(order.total_amount)}</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLbl}>PAYMENT</Text>
                <View style={[styles.payChip, isCod ? styles.payCod : styles.payPrepaid]}>
                  <Text style={[styles.payChipText, { color: isCod ? '#B45309' : COLORS.emerald }]}>
                    {isCod ? 'COD' : 'PREPAID'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Milestone Timeline Card */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>MILESTONE TIMELINE</Text>
                <View style={[styles.statusBadge, isDelivered ? styles.statusDone : styles.statusActive]}>
                  <Text style={[styles.statusBadgeText, { color: isDelivered ? COLORS.emerald : COLORS.indigo }]}>
                    {isDelivered ? 'COMPLETED' : formatEventTitle(status)}
                  </Text>
                </View>
              </View>

              <View style={styles.timelineWrap}>
                {stages.map((st, idx) => {
                  const isLast = idx === stages.length - 1;
                  const completed = isDelivered || idx < currentRank;
                  const current = !isDelivered && idx === currentRank;
                  const timeStr = formatDateTime(st.time);

                  const circleStyle = completed
                    ? styles.circleDone
                    : current
                      ? styles.circleCurrent
                      : styles.circlePending;
                  const iconColor = completed
                    ? COLORS.emerald
                    : current
                      ? COLORS.primary
                      : '#94A3B8';

                  return (
                    <View key={st.key} style={styles.timelineRow}>
                      <View style={styles.trackCol}>
                        <View style={[styles.circleBase, circleStyle]}>
                          <Ionicons
                            name={completed ? st.doneIcon : st.icon}
                            size={16}
                            color={iconColor}
                          />
                        </View>
                        {!isLast && (
                          <View
                            style={[
                              styles.trackLine,
                              completed && { backgroundColor: '#10B981' },
                              current && { backgroundColor: '#93C5FD' },
                            ]}
                          />
                        )}
                      </View>

                      <View style={[styles.stageBody, isLast && { paddingBottom: 2 }]}>
                        <View style={styles.stageTopLine}>
                          <Text
                            style={[
                              styles.stageLabel,
                              completed && styles.stageLabelDone,
                              current && styles.stageLabelCurrent,
                            ]}
                          >
                            {st.label}
                          </Text>
                          {timeStr ? (
                            <Text style={styles.stageTime}>{timeStr}</Text>
                          ) : (
                            <Text style={styles.stagePendingTag}>
                              {completed ? 'Done' : current ? 'Active' : 'Pending'}
                            </Text>
                          )}
                        </View>
                        <Text style={styles.stageDesc}>{st.desc}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Audit Event Trail */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>AUDIT EVENT TRAIL</Text>
                <Text style={styles.countText}>
                  {logs.length} {logs.length === 1 ? 'event' : 'events'}
                </Text>
              </View>

              {loading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text style={styles.loadingText}>Loading audit trail...</Text>
                </View>
              ) : logs.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="document-text-outline" size={24} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No Audit Events Yet</Text>
                  <Text style={styles.emptySub}>
                    Database verification & dispatch events will appear here automatically.
                  </Text>
                </View>
              ) : (
                logs.map((log: any, idx: number) => {
                  const evIcon = getEventIcon(log.event_type);
                  const logTime = formatDateTime(log.created_at) || 'Recent';
                  return (
                    <View
                      key={log.id || idx}
                      style={[
                        styles.logRow,
                        idx === logs.length - 1 && { borderBottomWidth: 0, paddingBottom: 2 },
                      ]}
                    >
                      <View style={[styles.logIconCircle, { backgroundColor: evIcon.bg }]}>
                        <Ionicons name={evIcon.name} size={15} color={evIcon.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.logTopLine}>
                          <Text style={styles.logTitle}>{formatEventTitle(log.event_type)}</Text>
                          <Text style={styles.logTime}>{logTime}</Text>
                        </View>
                        <Text style={styles.logDetails}>
                          {formatEventDetails(log.event_details)}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </ScrollView>

          <TouchableOpacity onPress={onClose} style={styles.doneBtn} activeOpacity={0.85}>
            <Text style={styles.doneBtnText}>Close Journey & Logs</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 18,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  headerIconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17.5,
    fontWeight: '900',
    color: COLORS.textDark,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 1,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingBottom: 12,
  },
  // ==================== SUMMARY STRIP ====================
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.heroBg,
    borderRadius: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#F3E5D8',
    marginBottom: 12,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#F0E6DE',
  },
  summaryLbl: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  summaryVal: {
    fontSize: 14.5,
    fontWeight: '900',
    color: COLORS.textDark,
  },
  payChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  payCod: {
    backgroundColor: COLORS.amberSoft,
    borderColor: '#FDE68A',
  },
  payPrepaid: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: '#A7F3D0',
  },
  payChipText: {
    fontSize: 10,
    fontWeight: '800',
  },
  // ==================== SECTION CARDS ====================
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textSecondary,
    letterSpacing: 0.7,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusDone: {
    backgroundColor: COLORS.emeraldSoft,
  },
  statusActive: {
    backgroundColor: COLORS.indigoSoft,
  },
  statusBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  countText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  // ==================== TIMELINE ====================
  timelineWrap: {},
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  trackCol: {
    width: 34,
    alignItems: 'center',
    marginRight: 12,
  },
  circleBase: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  circlePending: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  circleCurrent: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  circleDone: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: '#10B981',
    borderWidth: 2,
  },
  trackLine: {
    width: 2.5,
    height: 28,
    backgroundColor: '#E2E8F0',
    borderRadius: 1.5,
    marginVertical: 2,
  },
  stageBody: {
    flex: 1,
    paddingTop: 2,
    paddingBottom: 16,
  },
  stageTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  stageLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textMuted,
    flexShrink: 1,
  },
  stageLabelDone: {
    color: COLORS.textDark,
    fontWeight: '800',
  },
  stageLabelCurrent: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  stageTime: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  stagePendingTag: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
  },
  stageDesc: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  // ==================== AUDIT LOGS ====================
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  loadingText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 14,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textDark,
    marginTop: 6,
  },
  emptySub: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 3,
    lineHeight: 16,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  logIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  logTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  logTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textDark,
    flexShrink: 1,
  },
  logTime: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  logDetails: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  // ==================== FOOTER ====================
  doneBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  doneBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
});
