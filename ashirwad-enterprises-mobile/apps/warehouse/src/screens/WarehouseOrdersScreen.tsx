import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard, AshirwadButton, AshirwadBadge } from '@ashirwad/ui';
import { formatCurrency, formatDate } from '@ashirwad/utils';
import { warehouseApi } from '@ashirwad/api';
import { Order } from '@ashirwad/types';

export const WarehouseOrdersScreen: React.FC<{
  onOpenPackModal: (order: Order) => void;
}> = ({ onOpenPackModal }) => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'pending' | 'packed'>('pending');

  const warehouseId = user?.id || 'wh_central_01';

  const loadData = async (forceRefresh = false) => {
    try {
      const [orderList, statsData] = await Promise.all([
        warehouseApi.getAssignedOrders(warehouseId, forceRefresh).catch(() => []),
        warehouseApi.getStats(warehouseId, forceRefresh).catch(() => ({})),
      ]);
      setOrders(orderList);
      setStats(statsData);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, [warehouseId]);

  const pendingPackOrders = orders.filter((o) => o.delivery_status !== 'packed' && o.delivery_status !== 'delivered');
  const packedOrders = orders.filter((o) => o.delivery_status === 'packed' || o.delivery_status === 'delivered');
  const displayOrders = filter === 'pending' ? pendingPackOrders : packedOrders;

  const renderOrder = ({ item }: { item: Order }) => {
    const isPacked = item.delivery_status === 'packed' || item.delivery_status === 'delivered';

    return (
      <AshirwadCard variant="elevated" style={styles.card}>
        <View style={styles.cardTop}>
          <View>
            <Text style={[styles.orderId, { color: theme.textPrimary }]}>
              Order #{item.id.slice(0, 8).toUpperCase()}
            </Text>
            <Text style={[styles.customerName, { color: theme.textSecondary }]}>
              🏬 {item.customer_name || 'Retailer Order'} • {formatDate(item.created_at)}
            </Text>
          </View>
          <AshirwadBadge
            label={isPacked ? '✓ Packed' : 'Pending Packing'}
            variant={isPacked ? 'success' : 'warning'}
          />
        </View>

        <View style={styles.itemsBox}>
          <Text style={[styles.itemsHeader, { color: theme.textMuted }]}>
            Pick List ({item.items?.length || 1} SKUs):
          </Text>
          {item.items?.map((sku, idx) => (
            <Text key={idx} style={[styles.skuRow, { color: theme.textPrimary }]}>
              • {sku.product_name} — <Text style={{ fontWeight: '800' }}>{sku.quantity} Cases</Text>
            </Text>
          ))}
        </View>

        {!isPacked && (
          <AshirwadButton
            title="Start Packing Checklist 📋"
            onPress={() => onOpenPackModal(item)}
            style={{ marginTop: 12 }}
          />
        )}
      </AshirwadCard>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Metrics Banner */}
      <View style={[styles.metricsBanner, { backgroundColor: BrandColors.navy }]}>
        <View style={styles.metricItem}>
          <Text style={styles.metricVal}>{stats.pending || pendingPackOrders.length}</Text>
          <Text style={styles.metricLabel}>To Pack</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metricItem}>
          <Text style={styles.metricVal}>{stats.deliveredToday || packedOrders.length}</Text>
          <Text style={styles.metricLabel}>Packed Today</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metricItem}>
          <Text style={[styles.metricVal, { color: BrandColors.amber }]}>
            {formatCurrency(stats.codCollected || 0)}
          </Text>
          <Text style={styles.metricLabel}>Direct Pickup Cash</Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          onPress={() => setFilter('pending')}
          style={[
            styles.tab,
            {
              backgroundColor: filter === 'pending' ? theme.primary : theme.card,
              borderColor: filter === 'pending' ? theme.primary : theme.border,
            },
          ]}
        >
          <Text style={[styles.tabText, { color: filter === 'pending' ? '#ffffff' : theme.textPrimary }]}>
            Pending Packing ({pendingPackOrders.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setFilter('packed')}
          style={[
            styles.tab,
            {
              backgroundColor: filter === 'packed' ? theme.primary : theme.card,
              borderColor: filter === 'packed' ? theme.primary : theme.border,
            },
          ]}
        >
          <Text style={[styles.tabText, { color: filter === 'packed' ? '#ffffff' : theme.textPrimary }]}>
            Packed / Dispatched ({packedOrders.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          data={displayOrders}
          keyExtractor={(item) => item.id}
          renderItem={renderOrder}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData(true);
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
  metricsBanner: {
    flexDirection: 'row',
    paddingVertical: 18,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricItem: { alignItems: 'center', flex: 1 },
  metricVal: { color: '#ffffff', fontSize: 20, fontWeight: '900' },
  metricLabel: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  divider: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.15)' },
  tabBar: { flexDirection: 'row', padding: 14, gap: 10 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  tabText: { fontSize: 13, fontWeight: '700' },
  list: { padding: 16, paddingBottom: 40 },
  card: { marginBottom: 14, borderRadius: 16, padding: 16 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderId: { fontSize: 15, fontWeight: '800' },
  customerName: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  itemsBox: { marginTop: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.05)' },
  itemsHeader: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  skuRow: { fontSize: 13, lineHeight: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
