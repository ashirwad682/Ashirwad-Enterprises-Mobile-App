import React, { useState } from 'react';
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
import { deliveryApi } from '@ashirwad/api';
import * as SecureStore from 'expo-secure-store';

interface DashboardBlockLockModalProps {
  isBlocked: boolean;
  blockTime?: string;
  partnerId: string;
  unsettledAmount?: number;
  todayIst?: string;
  onUnlock: () => void;
}

const sanitizeKey = (str: string) => str.replace(/[^a-zA-Z0-9._-]/g, '_');

export const DashboardBlockLockModal: React.FC<DashboardBlockLockModalProps> = ({
  isBlocked,
  blockTime = '17:30',
  partnerId,
  unsettledAmount = 0,
  todayIst,
  onUnlock,
}) => {
  const [accessKey, setAccessKey] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [demoKeyGenerated, setDemoKeyGenerated] = useState<string | null>(null);
  const [generatingDemoKey, setGeneratingDemoKey] = useState(false);

  if (!isBlocked) return null;

  // Format 24h block time into 12h AM/PM
  const formatBlockTime = (time24: string) => {
    if (!time24) return '5:30 PM';
    const parts = time24.split(':');
    const hour = parseInt(parts[0], 10);
    const minute = parts[1] || '00';
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minute} ${ampm}`;
  };

  const handleUnlock = async () => {
    const cleanKey = accessKey.trim().toUpperCase();
    if (!cleanKey) {
      setError('Please enter an access key');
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
          setError('This access key has already been used. Please contact the admin to get a new one.');
        } else if (lowerError.includes('expired')) {
          setError('This access key has expired. Please contact the admin to get a new one.');
        } else if (lowerError.includes('invalid')) {
          setError('Invalid access key. Please check and try again.');
        } else {
          setError(errorText);
        }
        return;
      }

      // Access granted - save unlock session to SecureStore
      const today = todayIst || new Date().toISOString().split('T')[0];
      const storageKey = `db_unlock_${sanitizeKey(partnerId)}_${sanitizeKey(today)}`;
      try {
        await SecureStore.setItemAsync(
          storageKey,
          JSON.stringify({
            unlockedAt: new Date().toISOString(),
            blockTime: blockTime,
            partnerId: partnerId,
            today: today,
          })
        );
      } catch (_) {}

      setSuccessMessage('Access key verified! Dashboard unlocking...');
      setAccessKey('');
      setError(null);

      setTimeout(() => {
        onUnlock();
      }, 900);
    } catch (err: any) {
      setError(err?.message || 'Failed to verify access key');
    } finally {
      setUnlocking(false);
    }
  };

  // Helper to quickly generate a valid key for testing/admin demo
  const handleQuickDemoKey = async () => {
    try {
      setGeneratingDemoKey(true);
      setError(null);
      const res = await deliveryApi.generateAccessKey(partnerId, 24);
      if (res.success && res.accessKey) {
        setAccessKey(res.accessKey);
        setDemoKeyGenerated(res.accessKey);
      } else {
        setError(res.error || 'Failed to generate demo key');
      }
    } catch (err: any) {
      setError(err?.message || 'Key generation error');
    } finally {
      setGeneratingDemoKey(false);
    }
  };

  const displayTime = formatBlockTime(blockTime);

  return (
    <Modal visible={isBlocked} transparent animationType="fade" statusBarTranslucent>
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
            {/* Decorative top gradient bar */}
            <View style={styles.topAccentBar} />

            {/* Lock Icon */}
            <View style={styles.iconCircle}>
              <Text style={styles.iconEmoji}>🔐</Text>
            </View>

            {/* Header Title */}
            <Text style={styles.title}>Access Restricted</Text>

            <Text style={styles.subtitle}>
              The delivery dashboard is temporarily restricted after{' '}
              <Text style={{ fontWeight: '700', color: '#1E293B' }}>{displayTime}</Text> for
              settlement of your collected money.{'\n'}Enter your access key to continue.
            </Text>

            {/* Daily Restriction Info Box */}
            <View style={styles.timeInfoBox}>
              <Text style={{ fontSize: 16 }}>⏰</Text>
              <Text style={styles.timeInfoText}>Daily restriction: {displayTime} onwards</Text>
            </View>

            {/* Unsettled Cash Alert if amount > 0 */}
            {unsettledAmount > 0 && (
              <View style={styles.cashAlertBox}>
                <Text style={styles.cashAlertLabel}>Pending COD Cash in Hand</Text>
                <Text style={styles.cashAlertValue}>₹{unsettledAmount.toLocaleString('en-IN')}</Text>
                <Text style={styles.cashAlertHint}>Deposit cash at Patna Central Depot for clearance</Text>
              </View>
            )}

            {/* Access Key Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ACCESS KEY</Text>
              <TextInput
                style={[styles.input, error ? styles.inputError : null]}
                placeholder="Enter your access key"
                placeholderTextColor="#9CA3AF"
                value={accessKey}
                onChangeText={(text) => {
                  setAccessKey(text.toUpperCase());
                  if (error) setError(null);
                }}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={16}
                returnKeyType="done"
                onSubmitEditing={handleUnlock}
              />
            </View>

            {/* Error Banner */}
            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorIcon}>⚠</Text>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Success Banner */}
            {successMessage && (
              <View style={styles.successBox}>
                <Text style={styles.successIcon}>✓</Text>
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
                  <Text style={styles.unlockButtonText}>VERIFYING...</Text>
                </View>
              ) : (
                <Text style={styles.unlockButtonText}>🔓 UNLOCK DASHBOARD</Text>
              )}
            </TouchableOpacity>

            {/* One-Time Unlock Notice */}
            <View style={styles.amberNoticeBox}>
              <Text style={{ fontSize: 16, marginTop: 1 }}>ℹ</Text>
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={styles.amberNoticeTitle}>One-Time Unlock for Today</Text>
                <Text style={styles.amberNoticeBody}>
                  Once you unlock the dashboard with your access key, you won't be asked again until
                  the next block period. Your access key can only be used once.
                </Text>
              </View>
            </View>

            {/* Demo / Admin Quick Key Helper */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleQuickDemoKey}
              disabled={generatingDemoKey}
              style={styles.demoKeyBtn}
            >
              {generatingDemoKey ? (
                <ActivityIndicator size="small" color="#64748B" />
              ) : (
                <Text style={styles.demoKeyBtnText}>
                  {demoKeyGenerated
                    ? `🔑 Key Generated: ${demoKeyGenerated} (Click to regenerate)`
                    : '🔑 Request / Generate New Access Key'}
                </Text>
              )}
            </TouchableOpacity>

            {/* Lost Key Support Text */}
            <Text style={styles.supportText}>
              Lost your access key? Contact your administrator for assistance.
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
    backgroundColor: 'rgba(17, 24, 39, 0.78)',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    paddingVertical: 40,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 24,
    paddingTop: 28,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.35,
    shadowRadius: 28,
    elevation: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  topAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 5,
    backgroundColor: '#EA580C',
  },
  iconCircle: {
    width: 66,
    height: 66,
    borderRadius: 18,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  iconEmoji: {
    fontSize: 32,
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
    color: '#64748B',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
    paddingHorizontal: 8,
  },
  timeInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 18,
    width: '100%',
    gap: 8,
  },
  timeInfoText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '700',
  },
  cashAlertBox: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    width: '100%',
    alignItems: 'center',
  },
  cashAlertLabel: {
    fontSize: 11,
    color: '#92400E',
    fontWeight: '700',
    textTransform: 'uppercase',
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
    marginTop: 18,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  input: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    letterSpacing: 2,
    textAlign: 'center',
  },
  inputError: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    width: '100%',
  },
  errorIcon: {
    fontSize: 14,
    color: '#991B1B',
    marginRight: 6,
    marginTop: 1,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '600',
    lineHeight: 16,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderColor: '#BBF7D0',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    width: '100%',
    justifyContent: 'center',
  },
  successIcon: {
    fontSize: 14,
    color: '#166534',
    fontWeight: '900',
    marginRight: 6,
  },
  successText: {
    fontSize: 12,
    color: '#166534',
    fontWeight: '700',
  },
  unlockButton: {
    width: '100%',
    backgroundColor: '#EA580C',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    shadowColor: '#EA580C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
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
  },
  unlockButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  amberNoticeBox: {
    flexDirection: 'row',
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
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
    lineHeight: 16,
  },
  demoKeyBtn: {
    marginTop: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    alignItems: 'center',
    width: '100%',
  },
  demoKeyBtnText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '700',
  },
  supportText: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 15,
  },
});
