import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { deliveryApi } from '@ashirwad/api';
import { Order } from '@ashirwad/types';

export const DeliveryJourneyModal: React.FC<{
  visible: boolean;
  order: Order | null;
  onClose: () => void;
}> = ({ visible, order, onClose }) => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (visible && order?.id) {
      loadLogs();
    }
  }, [visible, order?.id]);

  const loadLogs = async () => {
    if (!order?.id) return;
    setLoading(true);
    try {
      const data = await deliveryApi.getDeliveryLogs(order.id);
      setLogs(data || []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  if (!order) return null;

  const stages = [
    { key: 'packed', label: 'Order Packed', icon: '📦', time: order.created_at },
    {
      key: 'dispatched',
      label: 'Shipped from Warehouse',
      icon: '🚚',
      done: ['dispatched', 'out_for_delivery', 'delivered'].includes(order.delivery_status || ''),
    },
    {
      key: 'out_for_delivery',
      label: 'Out for Handover',
      icon: '🛵',
      done: ['out_for_delivery', 'delivered'].includes(order.delivery_status || ''),
    },
    {
      key: 'delivered',
      label: 'Delivered (OTP Confirmed)',
      icon: '🎉',
      done: (order.delivery_status || '') === 'delivered',
      time: (order as any).delivered_at,
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Delivery Journey & Audit</Text>
              <Text style={styles.subtitle}>
                Order #{order.id.slice(0, 8).toUpperCase()} • {order.customer_name || 'Retailer'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
            {/* Stages Timeline */}
            <View style={styles.timeline}>
              {stages.map((st, idx) => {
                const isLast = idx === stages.length - 1;
                const active = st.done || (st.key === 'packed');
                return (
                  <View key={st.key} style={styles.timelineRow}>
                    <View style={styles.iconCol}>
                      <View style={[styles.stageCircle, active && styles.stageCircleActive]}>
                        <Text style={{ fontSize: 16 }}>{st.icon}</Text>
                      </View>
                      {!isLast && (
                        <View style={[styles.stageLine, active && styles.stageLineActive]} />
                      )}
                    </View>
                    <View style={styles.stageContent}>
                      <Text style={[styles.stageLabel, active && styles.stageLabelActive]}>
                        {st.label}
                      </Text>
                      <Text style={styles.stageDesc}>
                        {active ? 'Completed' : 'Pending Milestone'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Audit Logs from Supabase delivery_logs */}
            <View style={styles.logsSection}>
              <Text style={styles.logsTitle}>Audit Event Trail</Text>
              {loading ? (
                <ActivityIndicator color="#FF8C00" style={{ marginVertical: 12 }} />
              ) : logs.length === 0 ? (
                <Text style={styles.emptyText}>No manual audit logs recorded yet.</Text>
              ) : (
                logs.map((log: any, idx: number) => (
                  <View key={log.id || idx} style={styles.logItem}>
                    <Text style={styles.logBullet}>•</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.logType}>
                        {log.event_type?.replace(/_/g, ' ').toUpperCase()}
                      </Text>
                      <Text style={styles.logDetails}>
                        {typeof log.event_details === 'string'
                          ? log.event_details
                          : JSON.stringify(log.event_details || {})}
                      </Text>
                      <Text style={styles.logTime}>
                        {log.created_at ? new Date(log.created_at).toLocaleTimeString('en-IN') : 'Recent'}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </ScrollView>

          <TouchableOpacity onPress={onClose} style={styles.doneBtn}>
            <Text style={styles.doneBtnText}>Close Journey Details</Text>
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
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 36,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    padding: 8,
  },
  closeBtnText: {
    fontSize: 18,
    color: '#94A3B8',
    fontWeight: '700',
  },
  timeline: {
    marginBottom: 20,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconCol: {
    alignItems: 'center',
    marginRight: 14,
    width: 36,
  },
  stageCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  stageCircleActive: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FF8C00',
  },
  stageLine: {
    width: 2,
    height: 30,
    backgroundColor: '#E2E8F0',
  },
  stageLineActive: {
    backgroundColor: '#FF8C00',
  },
  stageContent: {
    flex: 1,
    paddingTop: 4,
    paddingBottom: 16,
  },
  stageLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  stageLabelActive: {
    color: '#0F172A',
    fontWeight: '800',
  },
  stageDesc: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  logsSection: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  logsTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  emptyText: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  logItem: {
    flexDirection: 'row',
    marginBottom: 8,
    gap: 8,
  },
  logBullet: {
    fontSize: 14,
    color: '#FF8C00',
    fontWeight: '900',
  },
  logType: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  logDetails: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  logTime: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  doneBtn: {
    backgroundColor: '#FF8C00',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
