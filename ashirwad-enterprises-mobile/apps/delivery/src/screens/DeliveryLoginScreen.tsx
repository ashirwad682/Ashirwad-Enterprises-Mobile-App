import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { deliveryApi } from '@ashirwad/api';

// Website brand colors: Golden Saffron, Warm White & Festive Theme
const BrandColors = {
  saffron: '#FF8C00',
  saffronDark: '#FF6B00',
  saffronLight: '#FFB347',
  goldenYellow: '#FFD700',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#E2E8F0',
  card: '#FFFFFF',
  background: '#FFF9F5',
  success: '#2E7D32',
  danger: '#DC2626',
};

export const DeliveryLoginScreen: React.FC<{
  onLoginSuccess: (partner: any) => void;
}> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('pathak@gmail.com');
  const [password, setPassword] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotStatus, setForgotStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleLogin = async () => {
    if (!email.trim()) {
      setError('Please enter your registered email address.');
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const res = await deliveryApi.login(email.trim().toLowerCase(), password.trim());
      if (res.success && res.deliveryPartner) {
        onLoginSuccess(res.deliveryPartner);
      } else {
        setError(res.error || 'Login failed. Please verify your credentials.');
      }
    } catch (err: any) {
      setError(err?.message || 'Network connection failed. Please check internet.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = async (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('123456');
    setError(null);
    setLoading(true);
    try {
      const res = await deliveryApi.login(demoEmail, '123456');
      if (res.success && res.deliveryPartner) {
        onLoginSuccess(res.deliveryPartner);
      } else {
        setError(res.error || 'Login failed');
      }
    } catch (err: any) {
      setError(err?.message || 'Login error');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!forgotEmail.trim()) {
      setForgotStatus({ type: 'error', message: 'Enter your registered email address.' });
      return;
    }
    setForgotLoading(true);
    setForgotStatus(null);
    try {
      const res = await deliveryApi.forgotPassword(forgotEmail.trim().toLowerCase());
      if (res.success) {
        setForgotStatus({
          type: 'success',
          message: res.message || 'Password reset link sent to your email inbox.',
        });
      } else {
        setForgotStatus({
          type: 'error',
          message: res.error || 'Unable to process reset request.',
        });
      }
    } catch (_) {
      setForgotStatus({ type: 'error', message: 'Server connection failed.' });
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Top Festival Brand Banner */}
        <View style={styles.topCard}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoEmoji}>🚚</Text>
          </View>
          <Text style={styles.brandTitle}>Ashirwad Enterprises</Text>
          <View style={styles.portalTag}>
            <View style={styles.liveDot} />
            <Text style={styles.portalTagText}>DELIVERY PARTNER PORTAL</Text>
          </View>
          <Text style={styles.brandSubtitle}>Sign in to your delivery account</Text>
        </View>

        {/* Login Form Card */}
        <View style={styles.formCard}>
          {error && (
            <View style={styles.errorAlert}>
              <Text style={styles.errorText}>⚠️ {error}</Text>
            </View>
          )}

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Email Address</Text>
            <View style={styles.inputWrapper}>
              <Text style={styles.inputIcon}>✉️</Text>
              <TextInput
                style={styles.textInput}
                placeholder="partner@example.com"
                placeholderTextColor={BrandColors.textMuted}
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  setError(null);
                }}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.fieldLabel}>Password</Text>
              <TouchableOpacity onPress={() => setShowForgotModal(true)}>
                <Text style={styles.forgotLink}>Forgot password?</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.inputWrapper}>
              <Text style={styles.inputIcon}>🔒</Text>
              <TextInput
                style={[styles.textInput, { flex: 1 }]}
                placeholder="Enter password"
                placeholderTextColor={BrandColors.textMuted}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  setError(null);
                }}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <Text style={{ fontSize: 16 }}>{showPassword ? '👁️' : '🙈'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.loginBtn, loading && styles.loginBtnDisabled]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.loginBtnText}>Sign In to Dashboard ➔</Text>
            )}
          </TouchableOpacity>

          {/* Quick Demo Simulation Section */}
          <View style={styles.demoSection}>
            <Text style={styles.demoTitle}>— Live Simulation Quick Login —</Text>
            <Text style={styles.demoHint}>Tap below to simulate as an active delivery partner:</Text>
            <View style={styles.demoPills}>
              <TouchableOpacity
                style={styles.demoPill}
                onPress={() => handleQuickDemoLogin('pathak@gmail.com')}
              >
                <Text style={styles.demoPillIcon}>🛵</Text>
                <View>
                  <Text style={styles.demoPillName}>Pathak (Patna Urban)</Text>
                  <Text style={styles.demoPillId}>DP-1766754785008-1203 • Active</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.demoPill}
                onPress={() => handleQuickDemoLogin('wowame6096@bocably.com')}
              >
                <Text style={styles.demoPillIcon}>🛵</Text>
                <View>
                  <Text style={styles.demoPillName}>Partner A (Patna City)</Text>
                  <Text style={styles.demoPillId}>DP-1772357383039-6724 • Active</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Forgot Password Modal */}
        {showForgotModal && (
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Reset Password</Text>
              <Text style={styles.modalDesc}>
                Enter your registered delivery partner email. We will send a secure password reset link.
              </Text>

              {forgotStatus && (
                <View
                  style={[
                    styles.statusAlert,
                    forgotStatus.type === 'success' ? styles.statusSuccess : styles.statusError,
                  ]}
                >
                  <Text
                    style={
                      forgotStatus.type === 'success'
                        ? styles.statusSuccessText
                        : styles.statusErrorText
                    }
                  >
                    {forgotStatus.message}
                  </Text>
                </View>
              )}

              <TextInput
                style={styles.modalInput}
                placeholder="your-email@example.com"
                placeholderTextColor={BrandColors.textMuted}
                value={forgotEmail}
                onChangeText={setForgotEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => {
                    setShowForgotModal(false);
                    setForgotStatus(null);
                  }}
                >
                  <Text style={styles.modalCancelText}>Close</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalSubmitBtn}
                  onPress={handleForgotPassword}
                  disabled={forgotLoading}
                >
                  {forgotLoading ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.modalSubmitText}>Send Reset Link</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BrandColors.background,
  },
  scrollContent: {
    padding: 20,
    paddingTop: Platform.OS === 'ios' ? 40 : 24,
    paddingBottom: 40,
    justifyContent: 'center',
  },
  topCard: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoBadge: {
    width: 76,
    height: 76,
    borderRadius: 22,
    backgroundColor: '#FFE9DC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: BrandColors.saffron,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  logoEmoji: {
    fontSize: 38,
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: BrandColors.saffron,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  portalTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF1F2',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
    marginBottom: 8,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#BE123C',
    marginRight: 6,
  },
  portalTagText: {
    color: '#BE123C',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  brandSubtitle: {
    fontSize: 14,
    color: BrandColors.textSecondary,
    fontWeight: '500',
  },
  formCard: {
    backgroundColor: BrandColors.card,
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: BrandColors.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  errorAlert: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  errorText: {
    color: '#991B1B',
    fontSize: 13,
    fontWeight: '600',
  },
  fieldGroup: {
    marginBottom: 18,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.textPrimary,
    marginBottom: 8,
  },
  forgotLink: {
    fontSize: 12,
    fontWeight: '600',
    color: BrandColors.saffron,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
  },
  inputIcon: {
    fontSize: 16,
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: BrandColors.textPrimary,
    fontWeight: '600',
  },
  eyeBtn: {
    padding: 6,
  },
  loginBtn: {
    backgroundColor: BrandColors.saffron,
    borderRadius: 14,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: BrandColors.saffron,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 3,
  },
  loginBtnDisabled: {
    opacity: 0.7,
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  demoSection: {
    marginTop: 24,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  demoTitle: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: BrandColors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  demoHint: {
    textAlign: 'center',
    fontSize: 12,
    color: BrandColors.textSecondary,
    marginBottom: 12,
  },
  demoPills: {
    gap: 8,
  },
  demoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    borderRadius: 12,
    padding: 12,
  },
  demoPillIcon: {
    fontSize: 22,
    marginRight: 12,
  },
  demoPillName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#9A3412',
  },
  demoPillId: {
    fontSize: 11,
    color: '#C2410C',
    fontWeight: '500',
    marginTop: 2,
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 22,
    width: '100%',
    maxWidth: 360,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: BrandColors.textPrimary,
    marginBottom: 8,
  },
  modalDesc: {
    fontSize: 13,
    color: BrandColors.textSecondary,
    marginBottom: 16,
    lineHeight: 18,
  },
  modalInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 14,
    color: BrandColors.textPrimary,
    marginBottom: 16,
  },
  statusAlert: {
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  statusSuccess: {
    backgroundColor: '#D1FAE5',
  },
  statusError: {
    backgroundColor: '#FEE2E2',
  },
  statusSuccessText: {
    color: '#065F46',
    fontSize: 12,
    fontWeight: '600',
  },
  statusErrorText: {
    color: '#991B1B',
    fontSize: 12,
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: BrandColors.textSecondary,
  },
  modalSubmitBtn: {
    backgroundColor: BrandColors.saffron,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
  },
  modalSubmitText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
