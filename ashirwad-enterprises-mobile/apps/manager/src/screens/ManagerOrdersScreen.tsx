import React, { useEffect, useState, useCallback } from 'react';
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

export const ManagerOrdersScreen: React.FC = () => {
  const { theme } = useTheme();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(async (forceRefresh = false) => {
    try {
      const data = await adminApi.getAllOrders(forceRefresh);
      setOrders(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleAssign = (orderId: string) => {
    Alert.alert(
      'Assign Fulfillment',
      'Assign order to Central Warehouse and Delivery Partner Ramesh Kumar?',
      [
        {
          text: 'Confirm Assignment',
          onPress: async () => {
            await adminApi.assignOrder(orderId, {
              warehouseId: 'wh_central_01',
              deliveryPartnerId: 'del_partner_01',
            });
            Alert.alert('Success', 'Order assigned successfully.');
            loadOrders();
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const renderOrder = ({ item }: { item: Order }) => {
    const isPending = item.status === 'Pending';

    return (
      <AshirwadCard variant="elevated" style={styles.card}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={[styles.orderId, { color: theme.textPrimary }]}>
              Order #{item.id.slice(0, 8).toUpperCase()}
            </Text>
            <Text style={[styles.customerName, { color: theme.textSecondary }]}>
              🏬 {item.customer_name || 'Retail Store'}
            </Text>
          </View>
          <AshirwadBadge
            label={item.status}
            variant={item.status === 'Delivered' ? 'success' : isPending ? 'warning' : 'info'}
          />
        </View>

        <View style={styles.detailsRow}>
          <Text style={[styles.detailsText, { color: theme.textMuted }]}>
            Amount: <Text style={{ color: theme.primary, fontWeight: '800' }}>{formatCurrency(item.total_amount)}</Text> • {item.payment_method}
          </Text>
          <Text style={[styles.detailsText, { color: theme.textMuted }]}>
            Address: {item.shipping_address?.address_line}, {item.shipping_address?.city}
          </Text>
        </View>

        {isPending && (
          <AshirwadButton
            title="Assign Warehouse & Delivery Partner 🚚"
            onPress={() => handleAssign(item.id)}
            style={{ marginTop: 12 }}
          />
        )}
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
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadOrders(true);
              }}
            />
          }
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
  detailsRow: { marginTop: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.05)' },
  detailsText: { fontSize: 12, lineHeight: 18 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
