import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFestivalTheme } from '../context/FestivalThemeContext';
import { deliveryApi } from '@ashirwad/api';

const COLORS = {
  bg: '#FDF4F5',
  heroBg: '#FFF9F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#FFFDFB',
  primary: '#2563EB',
  primarySoft: '#EFF6FF',
  pink: '#FF5C77',
  pinkSoft: '#FFF1F2',
  indigo: '#4F46E5',
  indigoSoft: '#EEF2FF',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  emerald: '#059669',
  emeraldSoft: '#ECFDF5',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  textDark: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#F0E6DE',
  borderLight: '#F7F1EC',
};

type Mode = 'current' | 'otp';
type OtpStep = 'send' | 'verify' | 'set_password';

const getStrength = (pwd: string): { label: string; color: string; pct: number } => {
  if (!pwd) return { label: '', color: '#E2E8F0', pct: 0 };
  let score = 0;
  if (pwd.length >= 6) score++;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
  if (/\d/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  if (score <= 1) return { label: 'Weak', color: COLORS.danger, pct: 25 };
  if (score <= 3) return { label: 'Medium', color: COLORS.amber, pct: 60 };
  return { label: 'Strong', color: COLORS.emerald, pct: 100 };
};

export const DeliveryPasswordScreen: React.FC<{
  partner?: any;
  navigation?: any;
}> = ({ partner, navigation }) => {
  const ft = useFestivalTheme();
  const partnerId = partner?.id || '';
  const email = partner?.email || '';

  const [mode, setMode] = useState<Mode>('current');

  // Mode 1: Current Password
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [savingCurrent, setSavingCurrent] = useState(false);
  const [currentError, setCurrentError] = useState<string | null>(null);

  // Mode 2: 6-Digit Email OTP
  const [otpStep, setOtpStep] = useState<OtpStep>('send');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [maskedEmail, setMaskedEmail] = useState(email);
  const [fallbackOtp, setFallbackOtp] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpNewPwd, setOtpNewPwd] = useState('');
  const [otpConfirmPwd, setOtpConfirmPwd] = useState('');
  const [showOtpNew, setShowOtpNew] = useState(false);
  const [showOtpConfirm, setShowOtpConfirm] = useState(false);
  const otpRefs = useRef<Array<TextInput | null>>([]);
  const [focusedOtpIdx, setFocusedOtpIdx] = useState(0);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setInterval(() => {
      setResendTimer((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [resendTimer]);

  const handleChangeWithCurrent = async () => {
    setCurrentError(null);
    if (!currentPwd.trim()) {
      setCurrentError('Please enter your current (last) password.');
      return;
    }
    if (newPwd.length < 6) {
      setCurrentError('New password must be at least 6 characters.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setCurrentError('New password and confirm password do not match.');
      return;
    }
    if (newPwd === currentPwd) {
      setCurrentError('New password must be different from your current password.');
      return;
    }

    Keyboard.dismiss();
    setSavingCurrent(true);
    try {
      const res = await deliveryApi.changePasswordWithCurrent(partnerId, currentPwd, newPwd);
      if (res.success) {
        setCurrentPwd('');
        setNewPwd('');
        setConfirmPwd('');
        Alert.alert(
          'Password Updated',
          'Your new password has been encrypted (bcrypt) and saved securely in the database.',
          [{ text: 'Done', onPress: () => navigation?.goBack?.() }]
        );
      } else {
        setCurrentError(res.error || 'Could not update password.');
      }
    } finally {
      setSavingCurrent(false);
    }
  };

  const handleSendOtp = async () => {
    setOtpError(null);
    if (!email) {
      setOtpError('No registered email address found on your account.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await deliveryApi.sendPasswordResetOtp(email);
      if (res.success) {
        setMaskedEmail(res.maskedEmail || email);
        setFallbackOtp(!res.emailSent && res.otp ? res.otp : null);
        setOtpDigits(['', '', '', '', '', '']);
        setResendTimer(60);
        setOtpStep('verify');
        setTimeout(() => otpRefs.current[0]?.focus(), 300);
      } else {
        setOtpError(res.error || 'Failed to send 6-digit OTP.');
      }
    } finally {
      setOtpBusy(false);
    }
  };

  const handleOtpChange = (val: string, idx: number) => {
    setOtpError(null);
    const clean = val.replace(/[^0-9]/g, '');
    if (clean.length === 6) {
      setOtpDigits(clean.split(''));
      setFocusedOtpIdx(5);
      Keyboard.dismiss();
      return;
    }
    const next = [...otpDigits];
    next[idx] = clean.slice(-1);
    setOtpDigits(next);
    if (clean && idx < 5) {
      setFocusedOtpIdx(idx + 1);
      otpRefs.current[idx + 1]?.focus();
    } else if (clean && idx === 5) {
      Keyboard.dismiss();
    }
  };

  const handleOtpKeyPress = (e: any, idx: number) => {
    if (e.nativeEvent.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      setFocusedOtpIdx(idx - 1);
      otpRefs.current[idx - 1]?.focus();
    }
  };

  const fullOtp = otpDigits.join('');

  const handleVerifyOtp = async () => {
    setOtpError(null);
    if (fullOtp.length !== 6) {
      setOtpError('Please enter all 6 digits of the OTP code.');
      return;
    }
    Keyboard.dismiss();
    setOtpBusy(true);
    try {
      const res = await deliveryApi.verifyPasswordResetOtp(email, fullOtp);
      if (res.success && res.verified) {
        setOtpNewPwd('');
        setOtpConfirmPwd('');
        setOtpStep('set_password');
      } else {
        setOtpError(res.error || 'Invalid or expired 6-digit OTP.');
      }
    } finally {
      setOtpBusy(false);
    }
  };

  const handleResetWithOtp = async () => {
    setOtpError(null);
    if (otpNewPwd.length < 6) {
      setOtpError('New password must be at least 6 characters.');
      return;
    }
    if (otpNewPwd !== otpConfirmPwd) {
      setOtpError('New password and confirm password do not match.');
      return;
    }
    Keyboard.dismiss();
    setOtpBusy(true);
    try {
      const res = await deliveryApi.resetPasswordWithOtp(email, fullOtp, otpNewPwd);
      if (res.success) {
        setOtpStep('send');
        setOtpDigits(['', '', '', '', '', '']);
        setOtpNewPwd('');
        setOtpConfirmPwd('');
        Alert.alert(
          'Password Reset Complete',
          'Your password has been encrypted and updated in the database. Use your new password on next sign-in.',
          [{ text: 'Done', onPress: () => navigation?.goBack?.() }]
        );
      } else {
        setOtpError(res.error || 'Could not reset password.');
      }
    } finally {
      setOtpBusy(false);
    }
  };

  const currentStrength = getStrength(newPwd);
  const otpStrength = getStrength(otpNewPwd);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <ScrollView
        style={[styles.container, { backgroundColor: ft.bg }]}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Header */}
        <View style={[styles.heroCard, { backgroundColor: ft.heroBg, borderColor: ft.border }]}>
          <View style={[styles.heroIconWrap, { backgroundColor: ft.primarySoft, borderColor: ft.primaryBorder }]}>
            <Ionicons name="shield-checkmark" size={24} color={ft.primary} />
          </View>
          <Text style={styles.heroTitle}>Account Security & Password</Text>
          <Text style={styles.heroSub}>
            Passwords are encrypted with bcrypt before saving to the database
          </Text>
        </View>

        {/* Two-Method Segmented Switcher */}
        <View style={styles.segmentedWrap}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.segmentBtn, mode === 'current' && styles.segmentBtnActive]}
            onPress={() => {
              setMode('current');
              setCurrentError(null);
            }}
          >
            <Ionicons
              name="key-outline"
              size={15}
              color={mode === 'current' ? '#FFFFFF' : COLORS.textSecondary}
            />
            <Text style={[styles.segmentText, mode === 'current' && styles.segmentTextActive]}>
              Current Password
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.segmentBtn, mode === 'otp' && styles.segmentBtnActive]}
            onPress={() => {
              setMode('otp');
              setOtpError(null);
            }}
          >
            <Ionicons
              name="mail-outline"
              size={15}
              color={mode === 'otp' ? '#FFFFFF' : COLORS.textSecondary}
            />
            <Text style={[styles.segmentText, mode === 'otp' && styles.segmentTextActive]}>
              6-Digit Email OTP
            </Text>
          </TouchableOpacity>
        </View>

        {/* ==================== METHOD 1: CURRENT PASSWORD ==================== */}
        {mode === 'current' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Change Using Current Password</Text>
            <Text style={styles.cardSub}>
              Enter your last password, then set a strong new password.
            </Text>

            {currentError && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
                <Text style={styles.errorText}>{currentError}</Text>
              </View>
            )}

            <Text style={styles.fieldLabel}>Current (Last) Password *</Text>
            <View style={styles.inputRow}>
              <Ionicons name="lock-closed-outline" size={17} color={COLORS.textMuted} />
              <TextInput
                style={styles.textInput}
                value={currentPwd}
                onChangeText={(t) => {
                  setCurrentPwd(t);
                  setCurrentError(null);
                }}
                secureTextEntry={!showCurrent}
                placeholder="Enter current password"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowCurrent((p) => !p)}>
                <Ionicons
                  name={showCurrent ? 'eye-outline' : 'eye-off-outline'}
                  size={18}
                  color={COLORS.textMuted}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>New Password *</Text>
            <View style={styles.inputRow}>
              <Ionicons name="shield-outline" size={17} color={COLORS.textMuted} />
              <TextInput
                style={styles.textInput}
                value={newPwd}
                onChangeText={(t) => {
                  setNewPwd(t);
                  setCurrentError(null);
                }}
                secureTextEntry={!showNew}
                placeholder="Minimum 6 characters"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowNew((p) => !p)}>
                <Ionicons
                  name={showNew ? 'eye-outline' : 'eye-off-outline'}
                  size={18}
                  color={COLORS.textMuted}
                />
              </TouchableOpacity>
            </View>

            {newPwd.length > 0 && (
              <View style={styles.strengthWrap}>
                <View style={styles.strengthTrack}>
                  <View
                    style={[
                      styles.strengthFill,
                      { width: `${currentStrength.pct}%`, backgroundColor: currentStrength.color },
                    ]}
                  />
                </View>
                <Text style={[styles.strengthLabel, { color: currentStrength.color }]}>
                  {currentStrength.label}
                </Text>
              </View>
            )}

            <Text style={styles.fieldLabel}>Confirm New Password *</Text>
            <View style={styles.inputRow}>
              <Ionicons name="checkmark-circle-outline" size={17} color={COLORS.textMuted} />
              <TextInput
                style={styles.textInput}
                value={confirmPwd}
                onChangeText={(t) => {
                  setConfirmPwd(t);
                  setCurrentError(null);
                }}
                secureTextEntry={!showConfirm}
                placeholder="Re-enter new password"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowConfirm((p) => !p)}>
                <Ionicons
                  name={showConfirm ? 'eye-outline' : 'eye-off-outline'}
                  size={18}
                  color={COLORS.textMuted}
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.primaryBtn, savingCurrent && { opacity: 0.7 }]}
              onPress={handleChangeWithCurrent}
              disabled={savingCurrent}
            >
              {savingCurrent ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons name="lock-closed" size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Update Password Securely</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMode('otp');
                setCurrentError(null);
              }}
              style={styles.switchHintBtn}
            >
              <Text style={styles.switchHintText}>
                Forgot last password? <Text style={styles.switchHintLink}>Use 6-Digit Email OTP</Text>
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* ==================== METHOD 2: 6-DIGIT EMAIL OTP ==================== */
          <View style={styles.card}>
            {/* Step Progress Dots */}
            <View style={styles.stepRow}>
              {(['send', 'verify', 'set_password'] as OtpStep[]).map((s, i) => {
                const active = otpStep === s;
                const done =
                  (s === 'send' && otpStep !== 'send') ||
                  (s === 'verify' && otpStep === 'set_password');
                return (
                  <React.Fragment key={s}>
                    <View
                      style={[
                        styles.stepDot,
                        active && styles.stepDotActive,
                        done && styles.stepDotDone,
                      ]}
                    >
                      {done ? (
                        <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                      ) : (
                        <Text
                          style={[
                            styles.stepDotText,
                            (active || done) && { color: '#FFFFFF' },
                          ]}
                        >
                          {i + 1}
                        </Text>
                      )}
                    </View>
                    {i < 2 && <View style={[styles.stepLine, done && { backgroundColor: COLORS.emerald }]} />}
                  </React.Fragment>
                );
              })}
            </View>

            {otpError && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
                <Text style={styles.errorText}>{otpError}</Text>
              </View>
            )}

            {otpStep === 'send' && (
              <>
                <Text style={styles.cardTitle}>Reset via Registered Email OTP</Text>
                <Text style={styles.cardSub}>
                  We will send a 6-digit verification code to your registered email address.
                </Text>

                <View style={styles.emailBox}>
                  <Ionicons name="mail" size={18} color={COLORS.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.emailBoxLbl}>REGISTERED EMAIL</Text>
                    <Text style={styles.emailBoxVal}>{email || 'Not found'}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.primaryBtn, otpBusy && { opacity: 0.7 }]}
                  onPress={handleSendOtp}
                  disabled={otpBusy}
                >
                  {otpBusy ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons name="paper-plane-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>Send 6-Digit OTP</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}

            {otpStep === 'verify' && (
              <>
                <Text style={styles.cardTitle}>Enter 6-Digit OTP</Text>
                <Text style={styles.cardSub}>
                  Code sent to <Text style={{ fontWeight: '800', color: COLORS.textDark }}>{maskedEmail}</Text>
                </Text>

                {fallbackOtp && (
                  <View style={styles.fallbackBanner}>
                    <Text style={styles.fallbackLabel}>DEV / FALLBACK OTP CODE</Text>
                    <Text style={styles.fallbackValue}>{fallbackOtp}</Text>
                  </View>
                )}

                <View style={styles.pinRow}>
                  {otpDigits.map((d, idx) => (
                    <TextInput
                      key={idx}
                      ref={(r) => {
                        otpRefs.current[idx] = r;
                      }}
                      value={d}
                      onChangeText={(val) => handleOtpChange(val, idx)}
                      onKeyPress={(e) => handleOtpKeyPress(e, idx)}
                      onFocus={() => setFocusedOtpIdx(idx)}
                      keyboardType="number-pad"
                      maxLength={1}
                      selectTextOnFocus
                      style={[
                        styles.pinBox,
                        d ? styles.pinBoxFilled : null,
                        focusedOtpIdx === idx ? styles.pinBoxActive : null,
                      ]}
                    />
                  ))}
                </View>

                <View style={styles.resendRow}>
                  {resendTimer > 0 ? (
                    <Text style={styles.resendMuted}>
                      Resend OTP in <Text style={{ color: COLORS.pink, fontWeight: '800' }}>{resendTimer}s</Text>
                    </Text>
                  ) : (
                    <TouchableOpacity onPress={handleSendOtp} disabled={otpBusy}>
                      <Text style={styles.switchHintLink}>Resend 6-Digit OTP</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.primaryBtn,
                    (otpBusy || fullOtp.length !== 6) && styles.btnDisabled,
                  ]}
                  onPress={handleVerifyOtp}
                  disabled={otpBusy || fullOtp.length !== 6}
                >
                  {otpBusy ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>Verify OTP & Continue</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}

            {otpStep === 'set_password' && (
              <>
                <View style={styles.verifiedBanner}>
                  <Ionicons name="checkmark-circle" size={16} color={COLORS.emerald} />
                  <Text style={styles.verifiedBannerText}>
                    OTP verified! Set your new encrypted password below.
                  </Text>
                </View>

                <Text style={styles.cardTitle}>Set New Password</Text>

                <Text style={styles.fieldLabel}>New Password *</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="shield-outline" size={17} color={COLORS.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    value={otpNewPwd}
                    onChangeText={(t) => {
                      setOtpNewPwd(t);
                      setOtpError(null);
                    }}
                    secureTextEntry={!showOtpNew}
                    placeholder="Minimum 6 characters"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                  />
                  <TouchableOpacity onPress={() => setShowOtpNew((p) => !p)}>
                    <Ionicons
                      name={showOtpNew ? 'eye-outline' : 'eye-off-outline'}
                      size={18}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                </View>

                {otpNewPwd.length > 0 && (
                  <View style={styles.strengthWrap}>
                    <View style={styles.strengthTrack}>
                      <View
                        style={[
                          styles.strengthFill,
                          { width: `${otpStrength.pct}%`, backgroundColor: otpStrength.color },
                        ]}
                      />
                    </View>
                    <Text style={[styles.strengthLabel, { color: otpStrength.color }]}>
                      {otpStrength.label}
                    </Text>
                  </View>
                )}

                <Text style={styles.fieldLabel}>Confirm New Password *</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="checkmark-circle-outline" size={17} color={COLORS.textMuted} />
                  <TextInput
                    style={styles.textInput}
                    value={otpConfirmPwd}
                    onChangeText={(t) => {
                      setOtpConfirmPwd(t);
                      setOtpError(null);
                    }}
                    secureTextEntry={!showOtpConfirm}
                    placeholder="Re-enter new password"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                  />
                  <TouchableOpacity onPress={() => setShowOtpConfirm((p) => !p)}>
                    <Ionicons
                      name={showOtpConfirm ? 'eye-outline' : 'eye-off-outline'}
                      size={18}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.primaryBtn, { backgroundColor: COLORS.emerald }, otpBusy && { opacity: 0.7 }]}
                  onPress={handleResetWithOtp}
                  disabled={otpBusy}
                >
                  {otpBusy ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={17} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>Save New Password</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: { padding: 14, paddingBottom: 48 },
  heroCard: {
    backgroundColor: COLORS.heroBg,
    borderRadius: 22,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F3E5D8',
    marginBottom: 14,
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  heroTitle: { fontSize: 18, fontWeight: '900', color: COLORS.textDark },
  heroSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
    fontWeight: '500',
  },
  segmentedWrap: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
  },
  segmentText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textSecondary },
  segmentTextActive: { color: '#FFFFFF', fontWeight: '800' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textDark, marginBottom: 4 },
  cardSub: { fontSize: 12.5, color: COLORS.textMuted, marginBottom: 14, lineHeight: 17 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 11,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.danger },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 5 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 12,
  },
  textInput: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.textDark },
  strengthWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -6, marginBottom: 12 },
  strengthTrack: { flex: 1, height: 5, backgroundColor: '#E2E8F0', borderRadius: 3, overflow: 'hidden' },
  strengthFill: { height: '100%', borderRadius: 3 },
  strengthLabel: { fontSize: 11, fontWeight: '800', width: 52, textAlign: 'right' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 13,
    paddingVertical: 14,
    marginTop: 4,
  },
  btnDisabled: { backgroundColor: '#94A3B8' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' },
  switchHintBtn: { alignItems: 'center', marginTop: 14 },
  switchHintText: { fontSize: 12.5, color: COLORS.textMuted, fontWeight: '600' },
  switchHintLink: { color: COLORS.primary, fontWeight: '800' },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: { backgroundColor: COLORS.primary },
  stepDotDone: { backgroundColor: COLORS.emerald },
  stepDotText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  stepLine: { width: 42, height: 2.5, backgroundColor: '#E2E8F0', marginHorizontal: 6 },
  emailBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.primarySoft,
    borderRadius: 13,
    padding: 13,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginBottom: 14,
  },
  emailBoxLbl: { fontSize: 9.5, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.6 },
  emailBoxVal: { fontSize: 13.5, fontWeight: '700', color: COLORS.textDark, marginTop: 2 },
  fallbackBanner: {
    alignItems: 'center',
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 11,
    paddingVertical: 8,
    marginBottom: 12,
  },
  fallbackLabel: { fontSize: 9.5, fontWeight: '800', color: '#92400E', letterSpacing: 0.6 },
  fallbackValue: { fontSize: 22, fontWeight: '900', color: '#B45309', letterSpacing: 6, marginTop: 2 },
  pinRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 7, marginBottom: 10 },
  pinBox: {
    flex: 1,
    height: 52,
    borderRadius: 13,
    borderWidth: 1.8,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
    color: COLORS.textDark,
    textAlign: 'center',
  },
  pinBoxActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  pinBoxFilled: { borderColor: COLORS.emerald, backgroundColor: COLORS.emeraldSoft, color: '#065F46' },
  resendRow: { alignItems: 'center', marginBottom: 12 },
  resendMuted: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  verifiedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 11,
    padding: 10,
    marginBottom: 12,
  },
  verifiedBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#065F46' },
});
