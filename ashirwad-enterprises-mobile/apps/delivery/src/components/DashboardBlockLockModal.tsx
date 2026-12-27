import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { deliveryApi } from '@ashirwad/api';
import * as SecureStore from 'expo-secure-store';

interface DashboardBlockLockModalProps {
  isBlocked: boolean;
  blockTime?: string;
  partnerId: string;
  partnerCode?: string;
  unsettledAmount?: number;
  todayIst?: string;
  onRefreshStatus?: () => Promise<void> | void;
  onUnlock: () => void;
}

const sanitizeKey = (str: string) => str.replace(/[^a-zA-Z0-9._-]/g, '_');

export const DashboardBlockLockModal: React.FC<DashboardBlockLockModalProps> = ({
  isBlocked,
  blockTime = '17:30',
  partnerId,
  partnerCode,
  unsettledAmount = 0,
  todayIst,
  onRefreshStatus,
  onUnlock,
}) => {
  const [accessKey, setAccessKey] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isBlocked) {
      setError(null);
      setSuccessMessage(null);
      setUnlocking(false);
      setRefreshingStatus(false);
      setAccessKey('');
    }
  }, [isBlocked]);

  if (!isBlocked) return null;

  // Format 24h block time into 12h AM/PM
  const formatBlockTime = (time24: string) => {
    if (!time24) return '5:30 PM';
    const parts = time24.split(':');
    const hour = parseInt(parts[0], 10);
    const minute = parts[1] || '00';
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minute.padStart(2, '0')} ${ampm}`;
  };

  const getIstToday = () => {
    if (todayIst) return todayIst;
    const indiaTime = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const y = indiaTime.getUTCFullYear();
    const mon = String(indiaTime.getUTCMonth() + 1).padStart(2, '0');
    const d = String(indiaTime.getUTCDate()).padStart(2, '0');
    return `${y}-${mon}-${d}`;
  };

  const handleRefreshStatus = async () => {
    if (!onRefreshStatus || refreshingStatus) return;
    try {
      setRefreshingStatus(true);
      setError(null);
      await onRefreshStatus();
    } catch {
      setError('Unable to check status right now. Please try again.');
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleUnlock = async () => {
    const cleanKey = accessKey.replace(/\s+/g, '').toUpperCase();
    if (!cleanKey) {
      setError('Please enter your access key');
      return;
    }

    try {
      setUnlocking(true);
      setError(null);
      setSuccessMessage(null);

      const result = await deliveryApi.verifyDashboardAccessKey(partnerId, cleanKey);

      if (!result.canAccess) {
        const errorText = result.message || result.error || 'Unable to verify access key';
        const lowerError = errorText.toLowerCase();

        if (lowerError.includes('already used') || lowerError.includes('already been used')) {
          setError('This access key has already been used. Please contact your admin for a new one.');
        } else if (lowerError.includes('expired')) {
          setError('This access key has expired. Please contact your admin for a new one.');
        } else if (lowerError.includes('different delivery partner')) {
          setError('This access key was issued for a different partner account.');
        } else if (lowerError.includes('invalid')) {
          setError('Invalid access key. Please double-check the code and try again.');
        } else {
          setError(errorText);
        }
        return;
      }

      // Access granted - save unlock session to SecureStore for today's IST block window
      const today = getIstToday();
      const payload = JSON.stringify({
        unlockedAt: new Date().toISOString(),
        blockTime: blockTime,
        partnerId: partnerId,
        today: today,
      });

      try {
        if (partnerId) {
          await SecureStore.setItemAsync(
            `db_unlock_${sanitizeKey(partnerId)}_${sanitizeKey(today)}`,
            payload
          );
        }
        if (partnerCode && partnerCode !== partnerId) {
          await SecureStore.setItemAsync(
            `db_unlock_${sanitizeKey(partnerCode)}_${sanitizeKey(today)}`,
            payload
          );
        }
      } catch (_) {}

      setSuccessMessage('Access key verified! Unlocking dashboard...');
      setAccessKey('');
      setError(null);

      setTimeout(() => {
        onUnlock();
      }, 650);
    } catch (err: any) {
      setError(err?.message || 'Failed to verify access key');
    } finally {
      setUnlocking(false);
    }
  };

  const displayTime = formatBlockTime(blockTime);

  return (
    <Modal
      visible={isBlocked}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {}}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            {/* Decorative top accent bar */}
            <View style={styles.topAccentBar} />

            {/* Lock Icon */}
            <View style={styles.iconCircle}>
              <Ionicons name="shield-checkmark" size={30} color="#E11D48" />
            </View>

            {/* Header Title */}
            <View style={styles.statusPill}>
              <View style={styles.statusDot} />
              <Text style={styles.statusPillText}>DAILY CUTOFF ACTIVE</Text>
            </View>

            <Text style={styles.title}>Access Restricted</Text>

            <Text style={styles.subtitle}>
              The delivery dashboard is restricted after{' '}
              <Text style={{ fontWeight: '800', color: '#0F172A' }}>{displayTime} IST</Text> for
              daily cash settlement. Enter your one-time access key to continue.
            </Text>

            {/* Daily Restriction Info Box */}
            <View style={styles.timeInfoBox}>
              <View style={styles.timeIconWrap}>
                <Ionicons name="time-outline" size={16} color="#E11D48" />
              </View>
              <Text style={styles.timeInfoText}>
                Daily restriction: {displayTime} IST onwards
              </Text>
            </View>

            {/* Unsettled Cash Alert if amount > 0 */}
            {unsettledAmount > 0 && (
              <View style={styles.cashAlertBox}>
                <Text style={styles.cashAlertLabel}>Pending COD Cash in Hand</Text>
                <Text style={styles.cashAlertValue}>
                  ₹{unsettledAmount.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.cashAlertHint}>
                  Deposit cash at depot for clearance
                </Text>
              </View>
            )}

            {/* Access Key Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ACCESS KEY</Text>
              <View
                style={[
                  styles.inputShell,
                  error ? styles.inputError : null,
                  successMessage ? styles.inputSuccess : null,
                ]}
              >
                <Ionicons name="key-outline" size={18} color="#64748B" />
                <TextInput
                  style={styles.input}
                  placeholder="Enter access key"
                  placeholderTextColor="#94A3B8"
                  value={accessKey}
                  onChangeText={(text) => {
                    const cleaned = text.replace(/\s+/g, '').toUpperCase();
                    setAccessKey(cleaned);
                    if (error) setError(null);
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={24}
                  returnKeyType="done"
                  onSubmitEditing={handleUnlock}
                />
                {accessKey.length > 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      setAccessKey('');
                      setError(null);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close-circle" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Error Banner */}
            {error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color="#DC2626" style={{ marginTop: 1 }} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Success Banner */}
            {successMessage && (
              <View style={styles.successBox}>
                <Ionicons name="checkmark-circle" size={16} color="#059669" />
                <Text style={styles.successText}>{successMessage}</Text>
              </View>
            )}

            {/* Unlock Button */}
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.unlockButton,
                !accessKey.trim() || unlocking ? styles.unlockButtonDisabled : null,
              ]}
              disabled={!accessKey.trim() || unlocking}
              onPress={handleUnlock}
            >
              {unlocking ? (
                <View style={styles.btnLoadingRow}>
                  <ActivityIndicator color="#FFFFFF" size="small" style={{ marginRight: 8 }} />
                  <Text style={styles.unlockButtonText}>Verifying Key...</Text>
                </View>
              ) : (
                <View style={styles.btnLoadingRow}>
                  <Ionicons name="lock-open-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.unlockButtonText}>Unlock Dashboard</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Refresh Status Button */}
            {onRefreshStatus && (
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.refreshBtn}
                onPress={handleRefreshStatus}
                disabled={refreshingStatus}
              >
                {refreshingStatus ? (
                  <ActivityIndicator color="#2563EB" size="small" />
                ) : (
                  <>
                    <Ionicons name="refresh" size={14} color="#2563EB" />
                    <Text style={styles.refreshBtnText}>Check Cutoff Status Again</Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            {/* One-Time Unlock Notice */}
            <View style={styles.amberNoticeBox}>
              <Ionicons name="information-circle" size={17} color="#D97706" style={{ marginTop: 1 }} />
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={styles.amberNoticeTitle}>One-Time Unlock for Today</Text>
                <Text style={styles.amberNoticeBody}>
                  Once unlocked with your access key, you won't be asked again until the next
                  cutoff period. Each key can only be used once.
                </Text>
              </View>
            </View>

            {/* Lost Key Support Text */}
            <Text style={styles.supportText}>
              Need a new access key? Contact your depot administrator.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
    paddingVertical: 36,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    paddingTop: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F0E6DE',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  topAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 5,
    backgroundColor: '#FF5C77',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E11D48',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#E11D48',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
    paddingHorizontal: 4,
  },
  timeInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF9F2',
    borderColor: '#F0E6DE',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 16,
    width: '100%',
    gap: 10,
  },
  timeIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FFF1F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeInfoText: {
    fontSize: 12.5,
    color: '#334155',
    fontWeight: '700',
    flex: 1,
  },
  cashAlertBox: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    width: '100%',
    alignItems: 'center',
  },
  cashAlertLabel: {
    fontSize: 10.5,
    color: '#92400E',
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cashAlertValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#B45309',
    marginVertical: 2,
  },
  cashAlertHint: {
    fontSize: 11,
    color: '#A16207',
  },
  inputGroup: {
    width: '100%',
    marginTop: 16,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: '#FDF8F6',
    borderWidth: 1.5,
    borderColor: '#E7DDD5',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    letterSpacing: 2.2,
    paddingVertical: 0,
  },
  inputError: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  inputSuccess: {
    borderColor: '#10B981',
    backgroundColor: '#ECFDF5',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginTop: 12,
    width: '100%',
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '600',
    lineHeight: 16.5,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginTop: 12,
    width: '100%',
    justifyContent: 'center',
    gap: 7,
  },
  successText: {
    fontSize: 12.5,
    color: '#065F46',
    fontWeight: '700',
  },
  unlockButton: {
    width: '100%',
    backgroundColor: '#2563EB',
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  unlockButtonDisabled: {
    backgroundColor: '#CBD5E1',
    shadowOpacity: 0,
    elevation: 0,
  },
  btnLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  unlockButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  amberNoticeBox: {
    flexDirection: 'row',
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
    width: '100%',
  },
  amberNoticeTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
    marginBottom: 2,
  },
  amberNoticeBody: {
    fontSize: 11,
    color: '#B45309',
    lineHeight: 15.5,
  },
  supportText: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 15,
  },
});
