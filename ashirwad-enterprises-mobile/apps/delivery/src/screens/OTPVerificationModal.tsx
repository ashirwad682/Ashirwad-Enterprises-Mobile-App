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
} from 'react-native';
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

        // Only show OTP if email failed (fallback mode)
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
      requestOTP();
      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 300);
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

    // Handle full paste
    if (clean.length === 6) {
      const arr = clean.split('');
      setDigits(arr);
      inputRefs.current[5]?.focus();
      return;
    }

    const newDigits = [...digits];
    newDigits[index] = clean.slice(-1);
    setDigits(newDigits);

    if (clean && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const fullCode = digits.join('');

  const handleVerify = async () => {
    if (fullCode.length !== 6) {
      setError('Please enter all 6 digits of the handover OTP.');
      return;
    }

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
          '🎉 Delivery Confirmed!',
          `Order #${order.id.slice(0, 8).toUpperCase()} has been confirmed and marked as Delivered.\n\n📧 Delivery confirmation email sent to customer.\n📱 In-app notification delivered.`,
          [{ text: 'Continue ➔', onPress: () => {
            onSuccess();
            onClose();
          }}]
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
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Drag Handle */}
          <View style={styles.dragHandle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.iconCircle}>
              <Text style={{ fontSize: 24 }}>🔐</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Delivery Verification</Text>
              <Text style={styles.subtitle}>
                Order #{order.id.slice(0, 8).toUpperCase()} • {(order as any).customer_name || customerName || 'Customer'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* OTP Delivery Status */}
          {otpSent && (
            <View style={[styles.statusCard, emailSent ? styles.statusCardSuccess : styles.statusCardWarning]}>
              <View style={styles.statusRow}>
                <View style={[styles.statusDot, emailSent ? styles.statusDotSuccess : styles.statusDotWarning]} />
                <Text style={[styles.statusTitle, emailSent ? styles.statusTitleSuccess : styles.statusTitleWarning]}>
                  {emailSent ? 'OTP Sent to Customer' : 'Email Unavailable'}
                </Text>
              </View>
              {emailSent && customerEmail ? (
                <View style={styles.statusDetailsCol}>
                  <Text style={styles.statusDetailRow}>
                    📧  Sent to: <Text style={styles.statusDetailBold}>{customerEmail}</Text>
                  </Text>
                  {customerPhone ? (
                    <Text style={styles.statusDetailRow}>
                      📱  Phone: <Text style={styles.statusDetailBold}>{customerPhone}</Text>
                    </Text>
                  ) : null}
                </View>
              ) : null}
              {!emailSent && fallbackOtp ? (
                <View style={styles.statusDetailsCol}>
                  <Text style={styles.fallbackNotice}>
                    Email could not be sent. Share this code verbally:
                  </Text>
                  <Text style={styles.fallbackCode}>{fallbackOtp}</Text>
                </View>
              ) : null}
            </View>
          )}

          {/* Instruction */}
          <Text style={styles.instructionText}>
            {emailSent
              ? 'Ask the customer for the 6-digit OTP sent to their registered email to verify delivery.'
              : fallbackOtp
              ? 'Share the code above with the customer, then enter it below to confirm handover.'
              : 'A 6-digit verification code is being generated for the customer...'}
          </Text>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {error}</Text>
            </View>
          )}

          {/* 6-Cell Split PIN Inputs */}
          <View style={styles.pinContainer}>
            {digits.map((digit, idx) => (
              <TextInput
                key={idx}
                ref={(r) => { inputRefs.current[idx] = r; }}
                value={digit}
                onChangeText={(val) => handleDigitChange(val, idx)}
                onKeyPress={(e) => handleKeyPress(e, idx)}
                keyboardType="number-pad"
                maxLength={1}
                selectTextOnFocus
                style={[
                  styles.pinCell,
                  digit ? styles.pinCellFilled : null,
                  idx === digits.findIndex((d) => d === '') ? styles.pinCellActive : null,
                ]}
              />
            ))}
          </View>

          {/* Resend Timer */}
          <View style={styles.resendRow}>
            {resendCountdown > 0 ? (
              <Text style={styles.resendTimer}>
                Resend new code in <Text style={{ color: '#EA580C', fontWeight: '800' }}>{resendCountdown}s</Text>
              </Text>
            ) : (
              <TouchableOpacity onPress={requestOTP} disabled={sending}>
                <Text style={styles.resendLink}>
                  {sending ? 'Sending OTP...' : '🔄 Resend OTP to Customer'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Bottom Actions */}
          <View style={styles.actionRow}>
            <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleVerify}
              disabled={loading || fullCode.length !== 6}
              style={[
                styles.verifyBtn,
                (loading || fullCode.length !== 6) && { opacity: 0.55 },
              ]}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.verifyBtnText}>Verify & Deliver ✓</Text>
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
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 16,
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
    backgroundColor: '#EEF2FF',
    borderWidth: 1.5,
    borderColor: '#C7D2FE',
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

  // Status Card
  statusCard: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
  },
  statusCardSuccess: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  statusCardWarning: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusDotSuccess: {
    backgroundColor: '#16A34A',
  },
  statusDotWarning: {
    backgroundColor: '#D97706',
  },
  statusTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  statusTitleSuccess: {
    color: '#15803D',
  },
  statusTitleWarning: {
    color: '#B45309',
  },
  statusDetailsCol: {
    marginTop: 4,
    gap: 3,
  },
  statusDetailRow: {
    fontSize: 12.5,
    color: '#475569',
    fontWeight: '500',
  },
  statusDetailBold: {
    fontWeight: '800',
    color: '#0F172A',
  },
  fallbackNotice: {
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
    marginBottom: 4,
  },
  fallbackCode: {
    fontSize: 28,
    fontWeight: '900',
    color: '#B45309',
    letterSpacing: 6,
    textAlign: 'center',
    marginTop: 4,
  },

  instructionText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
    marginBottom: 16,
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
  pinContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 16,
  },
  pinCell: {
    flex: 1,
    height: 56,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    color: '#0F172A',
  },
  pinCellActive: {
    borderColor: '#6366F1',
    backgroundColor: '#EEF2FF',
  },
  pinCellFilled: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
    color: '#4F46E5',
  },
  resendRow: {
    alignItems: 'center',
    marginBottom: 22,
  },
  resendTimer: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  resendLink: {
    fontSize: 13,
    color: '#4F46E5',
    fontWeight: '800',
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
  verifyBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  verifyBtnText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
