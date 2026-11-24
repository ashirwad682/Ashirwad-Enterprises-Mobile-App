import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadCard, AshirwadButton } from '@ashirwad/ui';
import { formatCurrency } from '@ashirwad/utils';
import { productsApi } from '@ashirwad/api';
import { Product } from '@ashirwad/types';

export const AdminProductsScreen: React.FC = () => {
  const { theme } = useTheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadProducts = async (forceRefresh = false) => {
    try {
      const data = await productsApi.getAll(forceRefresh);
      setProducts(data);
    } catch (err) {
      console.error('Failed to load products from Supabase:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleStockUpdate = (product: Product) => {
    Alert.alert(
      'Stock Adjustment',
      `Add 50 wholesale cases to ${product.name} in Supabase?`,
      [
        {
          text: 'Add +50 Cases',
          onPress: async () => {
            const newStock = (product.stock || 0) + 50;
            try {
              await productsApi.updateProduct(product.id, { stock: newStock });
              setProducts((prev) =>
                prev.map((p) => (p.id === product.id ? { ...p, stock: newStock } : p))
              );
              Alert.alert('Stock Updated in Supabase', `New stock count for ${product.name}: ${newStock} cases.`);
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Failed to update stock in Supabase.');
            }
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const renderProduct = ({ item }: { item: Product }) => {
    return (
      <AshirwadCard style={styles.card}>
        <View style={styles.row}>
          <View style={styles.info}>
            <Text style={[styles.name, { color: theme.textPrimary }]}>{item.name}</Text>
            <Text style={[styles.sub, { color: theme.textMuted }]}>
              {item.category} • Wholesale: {formatCurrency(item.price)} • MRP: {formatCurrency(item.mrp)}
            </Text>
            <Text style={[styles.stock, { color: item.stock > 0 ? BrandColors.emerald : theme.danger }]}>
              Current Stock: {item.stock} Cases
            </Text>
          </View>

          <AshirwadButton
            title="+ Add Stock"
            variant="outline"
            onPress={() => handleStockUpdate(item)}
            style={{ paddingHorizontal: 12, paddingVertical: 8 }}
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
          data={products}
          keyExtractor={(item) => item.id}
          renderItem={renderProduct}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadProducts(true); }} />}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, paddingBottom: 40 },
  card: { marginBottom: 10, borderRadius: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  info: { flex: 1, marginRight: 12 },
  name: { fontSize: 15, fontWeight: '800' },
  sub: { fontSize: 12, marginTop: 2 },
  stock: { fontSize: 13, fontWeight: '700', marginTop: 4 },
});
