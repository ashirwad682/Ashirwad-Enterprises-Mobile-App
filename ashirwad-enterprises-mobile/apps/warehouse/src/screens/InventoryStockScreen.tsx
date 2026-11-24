import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  RefreshControl,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadCard, AshirwadBadge } from '@ashirwad/ui';
import { productsApi } from '@ashirwad/api';
import { Product } from '@ashirwad/types';

export const InventoryStockScreen: React.FC = () => {
  const { theme, isDark } = useTheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');

  const loadProducts = useCallback(async (forceRefresh = false) => {
    try {
      const data = await productsApi.getAll(forceRefresh);
      setProducts(data || []);
    } catch (err) {
      console.warn('[InventoryStockScreen] Load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const filtered = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));

  const renderStockItem = ({ item }: { item: Product }) => {
    const isLow = item.stock < 20;
    const isOut = item.stock === 0;

    return (
      <AshirwadCard style={styles.card}>
        <View style={styles.row}>
          <View style={styles.info}>
            <Text style={[styles.name, { color: theme.textPrimary }]}>{item.name}</Text>
            <Text style={[styles.category, { color: theme.textMuted }]}>
              {item.category} • SKU: {item.sku || 'AE-SKU-001'}
            </Text>
          </View>

          <View style={styles.stockCol}>
            <Text
              style={[
                styles.stockQty,
                { color: isOut ? theme.danger : isLow ? BrandColors.warning : BrandColors.emerald },
              ]}
            >
              {item.stock} Cases
            </Text>
            <AshirwadBadge
              label={isOut ? 'Out of Stock' : isLow ? 'Low Stock Alert' : 'Healthy Stock'}
              variant={isOut ? 'danger' : isLow ? 'warning' : 'success'}
              style={{ marginTop: 4 }}
            />
          </View>
        </View>
      </AshirwadCard>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.searchBar}>
        <TextInput
          placeholder="Search warehouse SKUs..."
          placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
          value={search}
          onChangeText={setSearch}
          style={[
            styles.input,
            {
              backgroundColor: isDark ? '#1e293b' : '#ffffff',
              borderColor: theme.border,
              color: theme.textPrimary,
            },
          ]}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderStockItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadProducts(true);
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
  searchBar: { padding: 16 },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, fontSize: 14 },
  list: { paddingHorizontal: 16, paddingBottom: 40 },
  card: { marginBottom: 10, borderRadius: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  info: { flex: 1, marginRight: 10 },
  name: { fontSize: 15, fontWeight: '800' },
  category: { fontSize: 12, marginTop: 2 },
  stockCol: { alignItems: 'flex-end' },
  stockQty: { fontSize: 16, fontWeight: '900' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
