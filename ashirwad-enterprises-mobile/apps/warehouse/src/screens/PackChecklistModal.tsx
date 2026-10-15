import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadButton } from '@ashirwad/ui';
import { warehouseApi } from '@ashirwad/api';
import { Order } from '@ashirwad/types';

export const PackChecklistModal: React.FC<{
  visible: boolean;
  order: Order | null;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ visible, order, onClose, onSuccess }) => {
  const { theme, isDark } = useTheme();
  const [checkedIds, setCheckedIds] = useState<{ [id: string]: boolean }>({});
  const [loading, setLoading] = useState(false);

  if (!order) return null;

  const items = order.items || [];
  const allChecked = items.length > 0 && items.every((i) => checkedIds[i.product_id]);

  const toggleCheck = (productId: string) => {
    setCheckedIds((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const handleConfirmPacked = async () => {
    if (!allChecked) {
      Alert.alert('Incomplete Picking', 'Please verify and check off all SKU quantities before packing the order.');
      return;
    }

    setLoading(true);
    try {
      await warehouseApi.updateStatus(order.id, 'packed', Object.keys(checkedIds));
      Alert.alert('Order Packed', `Order #${order.id.slice(0, 8).toUpperCase()} has been verified and marked as Packed.`);
      onSuccess();
      onClose();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to mark order as packed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: isDark ? theme.card : '#ffffff' }]}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>
            📋 Warehouse Packing Checklist
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            Order #{order.id.slice(0, 8).toUpperCase()} • Verify each SKU
          </Text>

          <ScrollView style={styles.checklistScroll}>
            {items.map((item) => {
              const checked = Boolean(checkedIds[item.product_id]);
              return (
                <TouchableOpacity
                  key={item.product_id}
                  onPress={() => toggleCheck(item.product_id)}
                  style={[
                    styles.checkRow,
                    {
                      borderColor: checked ? BrandColors.emerald : theme.border,
                      backgroundColor: checked ? (isDark ? '#1e293b' : '#ecfdf5') : theme.card,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: checked ? BrandColors.emerald : theme.border,
                        backgroundColor: checked ? BrandColors.emerald : 'transparent',
                      },
                    ]}
                  >
                    {checked && <Text style={styles.checkMark}>✓</Text>}
                  </View>

                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemName, { color: theme.textPrimary }]}>
                      {item.product_name}
                    </Text>
                    <Text style={[styles.itemQty, { color: BrandColors.saffron }]}>
                      Required: {item.quantity} Cases
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.actionRow}>
            <AshirwadButton
              title="Cancel"
              variant="outline"
              onPress={onClose}
              style={{ flex: 1, marginRight: 10 }}
            />
            <AshirwadButton
              title="Confirm & Mark Packed"
              onPress={handleConfirmPacked}
              loading={loading}
              disabled={!allChecked}
              style={{ flex: 2 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '80%' },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 4, marginBottom: 16 },
  checklistScroll: { maxHeight: 300, marginBottom: 16 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    marginBottom: 8,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkMark: { color: '#ffffff', fontSize: 14, fontWeight: '900' },
  itemInfo: { flex: 1 },
  itemName: { fontSize: 14, fontWeight: '700' },
  itemQty: { fontSize: 12, fontWeight: '800', marginTop: 2 },
  actionRow: { flexDirection: 'row' },
});
