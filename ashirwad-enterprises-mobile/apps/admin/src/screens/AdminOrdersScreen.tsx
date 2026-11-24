import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadCard, AshirwadButton, AshirwadBadge } from '@ashirwad/ui';
import { formatCurrency, formatDate } from '@ashirwad/utils';
import { adminApi } from '@ashirwad/api';
import { Order } from '@ashirwad/types';

export const AdminOrdersScreen: React.FC = () => {
  const { theme } = useTheme();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = async (forceRefresh = false) => {
    try {
      const data = await adminApi.getAllOrders(forceRefresh);
      setOrders(data);
    } catch (err) {
      console.error('Failed to load orders from Supabase:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadOrders(false);
  }, []);

  const handlePrintBill = (order: Order) => {
    Alert.alert(
      'Tax Invoice & Bill Generated',
      `GST Tax Invoice for Order #${order.id.slice(0, 8).toUpperCase()} is ready for PDF export and thermal printer dispatch.`
    );
  };

  const handleAssignOrder = (order: Order) => {
    Alert.alert(
      'Assign Fulfillment in Supabase',
      `Assign Order #${order.id.slice(0, 8).toUpperCase()} to Central Warehouse and Delivery Partner Ramesh Kumar?`,
      [
        {
          text: 'Confirm & Assign',
          onPress: async () => {
            try {
              await adminApi.assignOrder(order.id, {
                warehouseId: 'wh_central_01',
                deliveryPartnerId: 'del_partner_01',
              });
              Alert.alert('Assigned', 'Order assignment saved to Supabase orders table.');
              await loadOrders(true);
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Failed to update order assignment.');
            }
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const renderOrder = ({ item }: { item: Order }) => {
    const isDelivered = item.status === 'Delivered';

    return (
      <AshirwadCard variant="elevated" style={styles.card}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={[styles.orderId, { color: theme.textPrimary }]}>
              Order #{item.id.slice(0, 8).toUpperCase()}
            </Text>
            <Text style={[styles.customerName, { color: theme.textSecondary }]}>
              🏬 {item.customer_name || 'Retail Store'} • {item.shipping_address?.city || 'Patna'}
            </Text>
          </View>
          <AshirwadBadge
            label={item.status}
            variant={isDelivered ? 'success' : 'warning'}
          />
        </View>

        <View style={styles.detailsRow}>
          <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
            Total: <Text style={{ color: theme.primary, fontWeight: '800' }}>{formatCurrency(item.total_amount)}</Text>
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
            Method: <Text style={{ fontWeight: '700' }}>{item.payment_method}</Text>
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            {formatDate(item.created_at)}
          </Text>
        </View>

        <View style={styles.btnRow}>
          <AshirwadButton
            title="Print Tax Bill 🖨️"
            variant="outline"
            onPress={() => handlePrintBill(item)}
            style={{ flex: 1, marginRight: 8 }}
          />
          <AshirwadButton
            title="Manage Assignment 🚚"
            onPress={() => handleAssignOrder(item)}
            style={{ flex: 1.5 }}
          />
        </View>
      </AshirwadCard>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          renderItem={renderOrder}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadOrders(); }} />}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { padding: 16, paddingBottom: 40 },
  card: { marginBottom: 12, borderRadius: 16, padding: 16 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderId: { fontSize: 15, fontWeight: '800' },
  customerName: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  btnRow: { flexDirection: 'row', marginTop: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
