import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { formatCurrency } from '@ashirwad/utils';
import { deliveryApi } from '@ashirwad/api';
import { Order } from '@ashirwad/types';

export const CashValidationModal: React.FC<{
  visible: boolean;
  order: Order | null;
  partner?: any;
  onClose: () => void;
  onSuccess: (amount: number) => void;
}> = ({ visible, order, partner, onClose, onSuccess }) => {
  const [collectedAmount, setCollectedAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!order) return null;

  const totalAmount = Number(order.total_amount || 0);
  const walletUsed = Number((order as any).wallet_amount_used || 0);
  const storedRemaining = Number((order as any).remaining_payable_amount ?? 0);
  const expectedCOD = (walletUsed > 0 && storedRemaining > 0)
    ? storedRemaining
    : Math.max(0, totalAmount - walletUsed);

  const numCollected = parseFloat(collectedAmount || '0');
  const returnChange = Math.max(0, numCollected - expectedCOD);

  const handleConfirm = async () => {
    setError(null);
    if (!numCollected || numCollected < expectedCOD) {
      setError(`Minimum required cash collection is ${formatCurrency(expectedCOD)}.`);
      return;
    }

    setLoading(true);
    try {
      await deliveryApi.verifyCash(order.id, expectedCOD, partner?.id);
      onSuccess(expectedCOD);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to record cash payment. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.iconCircle}>
              <Text style={{ fontSize: 24 }}>💵</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Cash on Delivery Collection</Text>
              <Text style={styles.subtitle}>
                Order #{order.id.slice(0, 8).toUpperCase()} • {order.customer_name || 'Retailer'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Amount Due Card */}
          <View style={styles.heroDueCard}>
            <Text style={styles.dueLabel}>REQUIRED CASH TO COLLECT</Text>
            <Text style={styles.dueAmount}>{formatCurrency(expectedCOD)}</Text>
            {walletUsed > 0 && (
              <Text style={styles.walletNote}>
                ✓ {formatCurrency(walletUsed)} already settled via Customer Wallet
              </Text>
            )}
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {error}</Text>
            </View>
          )}

          {/* Input Field with Quick Presets */}
          <View style={styles.inputSection}>
            <Text style={styles.inputLabel}>Cash Received from Retailer (₹)</Text>
            <View style={styles.inputWrapper}>
              <Text style={styles.rupeeSymbol}>₹</Text>
              <TextInput
                value={collectedAmount}
                onChangeText={(val) => {
                  setCollectedAmount(val);
                  setError(null);
                }}
                placeholder={expectedCOD.toFixed(2)}
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                style={styles.textInput}
              />
            </View>

            {/* Quick Presets */}
            <View style={styles.presetsRow}>
              <TouchableOpacity
                onPress={() => {
                  setCollectedAmount(expectedCOD.toFixed(2));
                  setError(null);
                }}
                style={styles.presetChip}
              >
                <Text style={styles.presetChipText}>⚡ Exact {formatCurrency(expectedCOD)}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setCollectedAmount('500');
                  setError(null);
                }}
                style={styles.presetChip}
              >
                <Text style={styles.presetChipText}>₹500</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setCollectedAmount('1000');
                  setError(null);
                }}
                style={styles.presetChip}
              >
                <Text style={styles.presetChipText}>₹1,000</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Return Change Helper */}
          {returnChange > 0 && (
            <View style={styles.changeCard}>
              <Text style={styles.changeLabel}>Return Change to Retailer:</Text>
              <Text style={styles.changeVal}>{formatCurrency(returnChange)}</Text>
            </View>
          )}

          {/* Notice */}
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>
              🔒 Cash will be securely credited to your daily balance. Next, you will verify the Customer Handover OTP to complete this delivery.
            </Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleConfirm}
              disabled={loading}
              style={[styles.confirmBtn, loading && { opacity: 0.65 }]}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmBtnText}>Confirm Cash & Next ➔</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 38,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 8,
  },
  closeBtnText: {
    fontSize: 18,
    color: '#94A3B8',
    fontWeight: '700',
  },
  heroDueCard: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1.5,
    borderColor: '#FED7AA',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  dueLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#9A3412',
    letterSpacing: 0.8,
  },
  dueAmount: {
    fontSize: 28,
    fontWeight: '900',
    color: '#C2410C',
    marginTop: 4,
  },
  walletNote: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '700',
    marginTop: 6,
  },
  errorBox: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '700',
  },
  inputSection: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FF8C00',
    borderRadius: 14,
    backgroundColor: '#FFFDF9',
    paddingHorizontal: 14,
  },
  rupeeSymbol: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FF8C00',
    marginRight: 6,
  },
  textInput: {
    flex: 1,
    height: 52,
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  presetChip: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  changeCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  changeLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#065F46',
  },
  changeVal: {
    fontSize: 16,
    fontWeight: '900',
    color: '#059669',
  },
  noticeBox: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 20,
  },
  noticeText: {
    fontSize: 12,
    color: '#1D4ED8',
    lineHeight: 16,
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#475569',
  },
  confirmBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#FF8C00',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF8C00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  confirmBtnText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
