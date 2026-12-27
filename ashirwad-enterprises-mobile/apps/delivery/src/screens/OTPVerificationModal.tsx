import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { deliveryApi } from '@ashirwad/api';
import { Order } from '@ashirwad/types';

export const OTPVerificationModal: React.FC<{
  visible: boolean;
  order: Order | null;
  partner?: any;
  codAmount?: number;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ visible, order, partner, codAmount, onClose, onSuccess }) => {
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [customerEmail, setCustomerEmail] = useState<string | null>(null);
  const [customerPhone, setCustomerPhone] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [fallbackOtp, setFallbackOtp] = useState<string | null>(null);
  const [resendCountdown, setResendCountdown] = useState(60);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const inputRefs = useRef<Array<TextInput | null>>([]);

  const requestOTP = async () => {
    if (!order?.id) return;
    setSending(true);
    setError(null);
    setFallbackOtp(null);
    try {
      const res = await deliveryApi.sendOTP(order.id, partner?.id);
      if (res.success) {
        setOtpSent(true);
        setEmailSent(res.emailSent || false);
        setCustomerEmail(res.customerEmail || null);
        setCustomerPhone(res.customerPhone || null);
        setCustomerName((res as any).customerName || null);
        setResendCountdown(60);

        if (!res.emailSent && res.otp) {
          setFallbackOtp(res.otp);
        }
      }
    } catch {
      setError('Could not generate OTP. Please tap Resend.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (visible && order?.id) {
      setDigits(['', '', '', '', '', '']);
      setError(null);
      setOtpSent(false);
      setFallbackOtp(null);
      setFocusedIndex(0);
      requestOTP();
      const timer = setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 380);
      return () => clearTimeout(timer);
    }
  }, [visible, order?.id]);

  useEffect(() => {
    let timer: any;
    if (visible && resendCountdown > 0) {
      timer = setInterval(() => {
        setResendCountdown((c) => Math.max(0, c - 1));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [visible, resendCountdown]);

  if (!order) return null;

  const handleDigitChange = (val: string, index: number) => {
    setError(null);
    const clean = val.replace(/[^0-9]/g, '');

    if (clean.length === 6) {
      const arr = clean.split('');
      setDigits(arr);
      setFocusedIndex(5);
      Keyboard.dismiss();
      return;
    }

    const newDigits = [...digits];
    newDigits[index] = clean.slice(-1);
    setDigits(newDigits);

    if (clean) {
      if (index < 5) {
        setFocusedIndex(index + 1);
        inputRefs.current[index + 1]?.focus();
      } else {
        Keyboard.dismiss();
      }
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      setFocusedIndex(index - 1);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const fullCode = digits.join('');

  const handleVerify = async () => {
    if (fullCode.length !== 6) {
      setError('Please enter all 6 digits of the handover OTP.');
      return;
    }

    Keyboard.dismiss();
    setLoading(true);
    setError(null);
    try {
      const res = await deliveryApi.verifyOTP(
        order.id,
        fullCode,
        partner?.id,
        codAmount
      );
      if (res.success) {
        Alert.alert(
          'Delivery Confirmed',
          `Order #${order.id.slice(0, 8).toUpperCase()} has been verified and marked as Delivered.\n\nConfirmation email and notification have been sent to the customer.`,
          [
            {
              text: 'Done',
              onPress: () => {
                onSuccess();
                onClose();
              },
            },
          ]
        );
      } else {
        setError(res.message || 'Invalid OTP code. Please ask the customer to check their email.');
      }
    } catch (err: any) {
      setError(err?.message || 'Verification error. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
        keyboardVerticalOffset={0}
      >
        <TouchableOpacity style={styles.backdropDismiss} activeOpacity={1} onPress={Keyboard.dismiss} />

        <View style={styles.sheet}>
          <View style={styles.dragHandle} />

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
            contentContainerStyle={styles.scrollInner}
          >
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.iconCircle}>
                <Ionicons name="shield-checkmark" size={22} color="#2563EB" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Delivery Verification</Text>
                <Text style={styles.subtitle} numberOfLines={1}>
                  Order #{order.id.slice(0, 8).toUpperCase()} • {(order as any).customer_name || customerName || 'Customer'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  onClose();
                }}
                style={styles.closeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* OTP Delivery Status */}
            {sending && !otpSent && (
              <View style={styles.sendingBanner}>
                <ActivityIndicator size="small" color="#2563EB" />
                <Text style={styles.sendingText}>Sending 6-digit OTP to customer...</Text>
              </View>
            )}

            {otpSent && (
              <View
                style={[
                  styles.statusCard,
                  emailSent ? styles.statusCardSuccess : styles.statusCardWarning,
                ]}
              >
                <View style={styles.statusHeaderRow}>
                  <Ionicons
                    name={emailSent ? 'checkmark-circle' : 'alert-circle'}
                    size={16}
                    color={emailSent ? '#059669' : '#D97706'}
                  />
                  <Text
                    style={[
                      styles.statusTitle,
                      { color: emailSent ? '#065F46' : '#92400E' },
                    ]}
                  >
                    {emailSent ? 'OTP Sent to Customer' : 'Fallback Verification Code'}
                  </Text>
                </View>

                {emailSent && customerEmail ? (
                  <View style={styles.statusDetailsRow}>
                    <Ionicons name="mail-outline" size={13} color="#059669" />
                    <Text style={styles.statusDetailText} numberOfLines={1}>
                      {customerEmail}
                    </Text>
                    {customerPhone ? (
                      <>
                        <Text style={styles.detailDot}>•</Text>
                        <Text style={styles.statusDetailText}>{customerPhone}</Text>
                      </>
                    ) : null}
                  </View>
                ) : null}

                {!emailSent && fallbackOtp ? (
                  <View style={styles.fallbackBox}>
                    <Text style={styles.fallbackHint}>Share code verbally with customer:</Text>
                    <Text style={styles.fallbackCode}>{fallbackOtp}</Text>
                  </View>
                ) : null}
              </View>
            )}

            {/* Instruction */}
            <Text style={styles.instructionText}>
              Enter the 6-digit handover OTP received by the customer
            </Text>

            {error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={15} color="#DC2626" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* 6-Cell Split PIN Inputs — Always Visible Above Keyboard */}
            <View style={styles.pinContainer}>
              {digits.map((digit, idx) => {
                const isFocused = focusedIndex === idx;
                return (
                  <TextInput
                    key={idx}
                    ref={(r) => {
                      inputRefs.current[idx] = r;
                    }}
                    value={digit}
                    onChangeText={(val) => handleDigitChange(val, idx)}
                    onKeyPress={(e) => handleKeyPress(e, idx)}
                    onFocus={() => setFocusedIndex(idx)}
                    keyboardType="number-pad"
                    maxLength={1}
                    selectTextOnFocus
                    textContentType="oneTimeCode"
                    style={[
                      styles.pinCell,
                      digit ? styles.pinCellFilled : null,
                      isFocused ? styles.pinCellActive : null,
                    ]}
                  />
                );
              })}
            </View>

            {/* Resend Timer + Dismiss Keyboard */}
            <View style={styles.metaBar}>
              {resendCountdown > 0 ? (
                <Text style={styles.resendTimer}>
                  Resend in <Text style={styles.resendCount}>{resendCountdown}s</Text>
                </Text>
              ) : (
                <TouchableOpacity onPress={requestOTP} disabled={sending} style={styles.resendBtn}>
                  <Ionicons name="refresh" size={13} color="#2563EB" />
                  <Text style={styles.resendLink}>
                    {sending ? 'Sending...' : 'Resend OTP'}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity onPress={Keyboard.dismiss} style={styles.hideKbBtn}>
                <Ionicons name="chevron-down" size={13} color="#64748B" />
                <Text style={styles.hideKbText}>Hide Keypad</Text>
              </TouchableOpacity>
            </View>

            {/* Action Buttons */}
            <View style={styles.actionRow}>
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  onClose();
                }}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleVerify}
                disabled={loading || fullCode.length !== 6}
                activeOpacity={0.85}
                style={[
                  styles.verifyBtn,
                  (loading || fullCode.length !== 6) && styles.verifyBtnDisabled,
                ]}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="checkmark-done" size={17} color="#FFFFFF" />
                    <Text style={styles.verifyBtnText}>Verify & Deliver</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    backgroundColor: '#FFFDFB',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 18,
    borderTopWidth: 1,
    borderColor: '#F3E5D8',
    maxHeight: '88%',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 12,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  scrollInner: {
    paddingBottom: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 12,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  sendingText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  statusCard: {
    borderRadius: 13,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 12,
    borderWidth: 1,
  },
  statusCardSuccess: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  statusCardWarning: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  statusHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  statusDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  statusDetailText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#047857',
    flexShrink: 1,
  },
  detailDot: {
    color: '#6EE7B7',
    fontSize: 11,
  },
  fallbackBox: {
    marginTop: 6,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 9,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  fallbackHint: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#92400E',
  },
  fallbackCode: {
    fontSize: 22,
    fontWeight: '900',
    color: '#B45309',
    letterSpacing: 6,
    marginTop: 2,
  },
  instructionText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
    marginBottom: 10,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 11,
    marginBottom: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  pinContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  pinCell: {
    flex: 1,
    height: 54,
    borderRadius: 14,
    borderWidth: 1.8,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
  },
  pinCellActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  pinCellFilled: {
    borderColor: '#10B981',
    backgroundColor: '#ECFDF5',
    color: '#065F46',
  },
  metaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  resendTimer: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  resendCount: {
    color: '#FF5C77',
    fontWeight: '800',
  },
  resendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  resendLink: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#2563EB',
  },
  hideKbBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  hideKbText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  verifyBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#059669',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  verifyBtnDisabled: {
    backgroundColor: '#94A3B8',
    shadowOpacity: 0,
  },
  verifyBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
