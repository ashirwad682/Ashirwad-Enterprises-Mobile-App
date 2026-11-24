import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadCard, AshirwadButton, AshirwadBadge } from '@ashirwad/ui';
import { formatCurrency } from '@ashirwad/utils';
import { supabase } from '@ashirwad/api';

export const SettlementScreen: React.FC = () => {
  const { theme } = useTheme();
  const [partners, setPartners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [settledPartners, setSettledPartners] = useState<{ [id: string]: boolean }>({});

  const loadSettlements = async (forceRefresh = false) => {
    try {
      const [codOrdersRes, partnersRes] = await Promise.all([
        supabase
          .from('orders')
          .select('id, delivery_partner_id, cash_collected_amount, total_amount, cod_amount_received, wallet_amount_used, remaining_payable_amount, status, delivery_status, is_settled')
          .eq('payment_method', 'COD'),
        supabase
          .from('delivery_partners')
          .select('id, name, vehicle_number, phone, status'),
      ]);

      const codOrders = codOrdersRes.data || [];
      const deliveryPartners = partnersRes.data || [];

      // Seed partner map from delivery_partners table
      const partnerMap: Record<string, any> = {};
      deliveryPartners.forEach((p: any) => {
        partnerMap[p.id] = {
          id: p.id,
          name: p.name || `Partner ${p.id.slice(0, 6)}`,
          vehicle: p.vehicle_number ? `Vehicle (${p.vehicle_number})` : 'Delivery Van',
          codDue: 0,
          ordersCount: 0,
        };
      });

      // Aggregate unsettled COD orders
      codOrders.forEach((order: any) => {
        if (order.is_settled) return;
        const pId = order.delivery_partner_id || 'unassigned';
        if (!partnerMap[pId]) {
          partnerMap[pId] = {
            id: pId,
            name: pId === 'unassigned' ? 'Unassigned Fleet' : `Partner ${pId.slice(0, 6)}`,
            vehicle: 'Fleet Vehicle',
            codDue: 0,
            ordersCount: 0,
          };
        }
        const walletUsed = Number(order.wallet_amount_used || 0);
        const storedRemaining = Number(order.remaining_payable_amount ?? 0);
        const due = walletUsed > 0 && storedRemaining > 0
          ? storedRemaining
          : Math.max(0, Number(order.cash_collected_amount || order.cod_amount_received || order.total_amount || 0) - walletUsed);

        partnerMap[pId].codDue += due;
        partnerMap[pId].ordersCount += 1;
      });

      setPartners(Object.values(partnerMap));
    } catch (err) {
      console.warn('Supabase settlement error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadSettlements();
  }, []);

  const handleSettle = async (partnerId: string, amount: number, name: string) => {
    Alert.alert(
      'Confirm COD Handover in Supabase',
      `Did you receive ${formatCurrency(amount)} in cash from ${name}? This will record the settlement directly in the database.`,
      [
        {
          text: 'Confirm Cash Received',
          onPress: async () => {
            try {
              // Update orders in Supabase to mark settled
              await supabase
                .from('orders')
                .update({
                  is_settled: true,
                  updated_at: new Date().toISOString(),
                })
                .eq('delivery_partner_id', partnerId)
                .eq('payment_method', 'COD');

              setSettledPartners((prev) => ({ ...prev, [partnerId]: true }));
              Alert.alert('Settlement Recorded in Supabase', `Cash handover of ${formatCurrency(amount)} recorded for ${name}.`);
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Failed to record settlement.');
            }
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadSettlements(true);
          }}
        />
      }
    >
      <View style={styles.content}>
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
          Delivery Partner COD Settlement
        </Text>
        <Text style={[styles.headerSub, { color: theme.textMuted }]}>
          Verify cash handovers recorded in Supabase orders table before daily 17:30 cutoff
        </Text>

        {loading ? (
          <ActivityIndicator size="small" color={theme.primary} style={{ marginVertical: 20 }} />
        ) : (
          partners.map((p) => {
            const isSettled = Boolean(settledPartners[p.id]) || p.codDue === 0;

            return (
              <AshirwadCard key={p.id} variant="elevated" style={styles.card}>
                <View style={styles.cardTop}>
                  <View>
                    <Text style={[styles.partnerName, { color: theme.textPrimary }]}>{p.name}</Text>
                    <Text style={[styles.vehicle, { color: theme.textMuted }]}>{p.vehicle}</Text>
                  </View>
                  <AshirwadBadge
                    label={isSettled ? '✓ Fully Settled' : `Due: ${formatCurrency(p.codDue)}`}
                    variant={isSettled ? 'success' : 'warning'}
                  />
                </View>

                <View style={styles.detailsRow}>
                  <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                    Deliveries Completed: <Text style={{ fontWeight: '800' }}>{p.ordersCount}</Text>
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                    Cash Collected: <Text style={{ fontWeight: '800', color: BrandColors.saffron }}>{formatCurrency(p.codDue)}</Text>
                  </Text>
                </View>

                {!isSettled && (
                  <AshirwadButton
                    title={`Accept Cash Handover (${formatCurrency(p.codDue)})`}
                    onPress={() => handleSettle(p.id, p.codDue, p.name)}
                    style={{ marginTop: 12 }}
                  />
                )}
              </AshirwadCard>
            );
          })
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  headerTitle: { fontSize: 18, fontWeight: '900' },
  headerSub: { fontSize: 12, marginTop: 4, marginBottom: 16 },
  card: { marginBottom: 14, borderRadius: 16, padding: 16 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  partnerName: { fontSize: 16, fontWeight: '800' },
  vehicle: { fontSize: 12, marginTop: 2 },
  detailsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.05)' },
});
