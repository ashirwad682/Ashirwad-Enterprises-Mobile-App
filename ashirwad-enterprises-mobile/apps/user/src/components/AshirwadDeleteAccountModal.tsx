import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Platform,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { useTheme } from '@ashirwad/theme';
import {
  useAuth,
  AppLockService,
  BiometricService,
  SessionService,
} from '@ashirwad/auth';
import { accountDeletionApi, AccountDeletionTelemetry, ConfirmAccountDeletionResult, persistentCache } from '@ashirwad/api';
import { cleanCustomerName } from '@ashirwad/utils';
import { getLiveDeviceLocation, isExpoLocationAvailable } from '../services/liveLocationService';

export interface AshirwadDeleteAccountModalProps {
  visible: boolean;
  onClose: () => void;
  userId: string;
}

type DeletionStep = 'confirm_intent' | 'verify_otp' | 'completed';

function formatSafeIstFallback(): { timeZone: string; label: string; formatted: string } {
  let tz = 'Asia/Kolkata';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch (_) {}

  const offsetMins = -new Date().getTimezoneOffset();
  const sign = offsetMins >= 0 ? '+' : '-';
  const absMins = Math.abs(offsetMins);
  const hh = String(Math.floor(absMins / 60)).padStart(2, '0');
  const mm = String(absMins % 60).padStart(2, '0');
  const label = tz === 'Asia/Kolkata' ? 'Asia/Kolkata (IST, UTC+05:30)' : `${tz} (UTC${sign}${hh}:${mm})`;

  let formatted = '';
  try {
    formatted = new Date().toLocaleString('en-IN', {
      timeZone: tz,
      dateStyle: 'medium',
      timeStyle: 'short',
      hour12: true,
    });
  } catch (_) {
    const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    formatted = `${ist.toISOString().replace('T', ' ').slice(0, 19)} IST`;
  }

  return { timeZone: tz, label, formatted };
}

export const AshirwadDeleteAccountModal: React.FC<AshirwadDeleteAccountModalProps> = ({
  visible,
  onClose,
  userId,
}) => {
  const { theme, isDark } = useTheme();
  const { user, logout, activeSessionId } = useAuth();

  const [step, setStep] = useState<DeletionStep>('confirm_intent');
  const [confirmKeyword, setConfirmKeyword] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);

  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [otp, setOtp] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | undefined>(undefined);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [telemetry, setTelemetry] = useState<AccountDeletionTelemetry | null>(null);
  const [deletionReceipt, setDeletionReceipt] = useState<ConfirmAccountDeletionResult | null>(null);

  const collectTelemetry = useCallback(async (): Promise<AccountDeletionTelemetry> => {
    const tzInfo = formatSafeIstFallback();
    const osName = Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS;
    const appVer = Application.nativeApplicationVersion && Application.nativeApplicationVersion !== '1.0.0'
      ? Application.nativeApplicationVersion
      : '3.0.0';

    const deviceInfo = {
      deviceName: Device.deviceName || `${osName} Device`,
      deviceModel: Device.modelName || (Platform.OS === 'ios' ? 'iPhone' : 'Android'),
      os: osName,
      osVersion: String(Platform.Version || ''),
      appVersion: appVer,
      platform: Platform.OS,
    };

    let ip_address: string | undefined;
    let city: string | undefined;
    let state: string | undefined;
    let country: string | undefined;
    let location_label: string | undefined;
    let latitude: number | undefined;
    let longitude: number | undefined;

    // 1. Gather public IP + IP geolocation (fast timeout)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch('https://ipapi.co/json/', { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const g = await res.json();
        ip_address = g.ip;
        city = g.city;
        state = g.region;
        country = g.country_name || 'India';
        location_label = [city, state, country].filter(Boolean).join(', ');
        if (typeof g.latitude === 'number') latitude = g.latitude;
        if (typeof g.longitude === 'number') longitude = g.longitude;
      }
    } catch (_) {}

    // 2. Try device GPS location if already granted (without blocking)
    try {
      if (isExpoLocationAvailable()) {
        const gps = await getLiveDeviceLocation(false);
        if (gps) {
          latitude = gps.latitude;
          longitude = gps.longitude;
          if (gps.city) city = gps.city;
          if (gps.state) state = gps.state;
          if (gps.country) country = gps.country;
          if (gps.label) location_label = gps.label;
        }
      }
    } catch (_) {}

    const result: AccountDeletionTelemetry = {
      deviceInfo,
      locationInfo: {
        ip_address,
        city: city || 'Patna',
        state: state || 'Bihar',
        country: country || 'India',
        location_label: location_label || [city, state, country].filter(Boolean).join(', ') || 'India',
        latitude,
        longitude,
      },
      timezoneInfo: {
        timezone: tzInfo.timeZone,
        label: tzInfo.label,
      },
    };
    setTelemetry(result);
    return result;
  }, []);

  useEffect(() => {
    if (visible) {
      setStep('confirm_intent');
      setConfirmKeyword('');
      setAcknowledged(false);
      setOtp('');
      setErrorMsg(null);
      setMaskedEmail('');
      setChallengeToken(undefined);
      setFallbackMode(false);
      setResendCooldown(0);
      setDeletionReceipt(null);
      collectTelemetry().catch(() => {});
    }
  }, [visible, collectTelemetry]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const userEmail = (user?.email || '').trim().toLowerCase();
  const userName = cleanCustomerName(user?.full_name) || userEmail.split('@')[0] || 'Valued Partner';
  const canSendOtp = acknowledged && confirmKeyword.trim().toUpperCase() === 'DELETE' && !sendingOtp;

  const handleRequestOtp = async () => {
    setErrorMsg(null);
    if (!userEmail || !userEmail.includes('@')) {
      setErrorMsg('No valid registered email address was found for this account.');
      return;
    }
    if (userEmail.endsWith('@ashirwad.local')) {
      setErrorMsg('Local dev test accounts (@ashirwad.local) cannot receive real emails. Please sign in with a registered email account to test OTP deletion.');
      return;
    }

    setSendingOtp(true);
    try {
      const freshTelemetry = telemetry || (await collectTelemetry());
      const res = await accountDeletionApi.requestDeletionOtp({
        userId,
        email: userEmail,
        telemetry: freshTelemetry,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Failed to send verification code to your email.');
        return;
      }

      setMaskedEmail(res.maskedEmail || userEmail);
      setChallengeToken(res.challengeToken);
      setFallbackMode(Boolean(res.fallbackMode));
      setResendCooldown(60);
      setOtp('');
      setStep('verify_otp');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to send OTP right now. Please try again.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleConfirmDelete = async () => {
    setErrorMsg(null);
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP code sent to your registered email.');
      return;
    }

    setVerifying(true);
    try {
      const freshTelemetry = telemetry || (await collectTelemetry());
      const res = await accountDeletionApi.confirmAccountDeletion({
        userId,
        email: userEmail,
        userName,
        otp: cleanOtp,
        challengeToken,
        fallbackMode,
        telemetry: freshTelemetry,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Invalid verification code or deletion failed.');
        return;
      }

      // Wipe all local security & session caches cleanly on this device
      try {
        if (activeSessionId) {
          await SessionService.terminateSession(activeSessionId, userId, 'Account permanently deleted');
        }
        await AppLockService.clearAppLock(userId);
        await BiometricService.clearUserEnrollment(userId);
        await persistentCache.clearUserCache(userId);
      } catch (_) {}

      setDeletionReceipt(res);
      setStep('completed');
    } catch (err: any) {
      setErrorMsg(err?.message || 'An error occurred during permanent deletion.');
    } finally {
      setVerifying(false);
    }
  };

  const handleFinishAfterDeletion = () => {
    onClose();
    logout('Account permanently deleted via Email OTP verification');
  };

  const tzMeta = formatSafeIstFallback();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (step === 'completed') {
          handleFinishAfterDeletion();
        } else if (!verifying && !sendingOtp) {
          onClose();
        }
      }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderColor: step === 'completed' ? '#22c55e' : isDark ? '#7f1d1d' : '#fecaca',
            },
          ]}
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View
                style={[
                  styles.iconBadge,
                  {
                    backgroundColor:
                      step === 'completed'
                        ? isDark
                          ? 'rgba(34, 197, 94, 0.18)'
                          : '#dcfce7'
                        : isDark
                        ? 'rgba(239, 68, 68, 0.18)'
                        : '#fef2f2',
                  },
                ]}
              >
                <Text style={{ fontSize: 20 }}>
                  {step === 'completed' ? '🙏' : step === 'verify_otp' ? '📧' : '⚠️'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: theme.textPrimary }]}>
                  {step === 'completed'
                    ? 'Account Permanently Deleted'
                    : step === 'verify_otp'
                    ? 'Enter Email OTP Code'
                    : 'Delete Account Permanently'}
                </Text>
                <Text style={[styles.subBadge, { color: step === 'completed' ? '#16a34a' : '#dc2626' }]}>
                  {step === 'completed'
                    ? 'CREDENTIALS REVOKED • FINAL EMAIL SENT'
                    : step === 'verify_otp'
                    ? 'STEP 2 OF 2 • EMAIL VERIFICATION'
                    : 'STEP 1 OF 2 • IRREVERSIBLE ACTION'}
                </Text>
              </View>
            </View>

            {step !== 'completed' && (
              <TouchableOpacity
                onPress={onClose}
                disabled={verifying || sendingOtp}
                style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '800', color: theme.textMuted }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled">
            {errorMsg && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>⚠️ {errorMsg}</Text>
              </View>
            )}

            {/* STEP 1: WARNING + CONFIRM INTENT */}
            {step === 'confirm_intent' && (
              <View style={{ gap: 12 }}>
                <View
                  style={[
                    styles.warningCard,
                    {
                      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#fef2f2',
                      borderColor: isDark ? 'rgba(239, 68, 68, 0.35)' : '#fecaca',
                    },
                  ]}
                >
                  <Text style={[styles.warningTitle, { color: isDark ? '#fca5a5' : '#991b1b' }]}>
                    What happens when you delete your account:
                  </Text>
                  <Text style={[styles.warningItem, { color: isDark ? '#fecaca' : '#7f1d1d' }]}>
                    • Your login credentials ({userEmail}) are permanently deleted and will never work again.
                  </Text>
                  <Text style={[styles.warningItem, { color: isDark ? '#fecaca' : '#7f1d1d' }]}>
                    • To return in the future, you will need to create a brand new account.
                  </Text>
                  <Text style={[styles.warningItem, { color: isDark ? '#fecaca' : '#7f1d1d' }]}>
                    • All saved addresses, bank details, sessions, and KYC files are wiped.
                  </Text>
                  <Text style={[styles.warningItem, { color: isDark ? '#fecaca' : '#7f1d1d' }]}>
                    • A final deletion audit email (with device, date/time, time region, IP & location) will be sent to your registered email.
                  </Text>
                </View>

                {/* Registered Email Preview */}
                <View
                  style={[
                    styles.infoBox,
                    {
                      backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                      borderColor: isDark ? '#334155' : '#e2e8f0',
                    },
                  ]}
                >
                  <Text style={[styles.infoLabel, { color: theme.textMuted }]}>REGISTERED EMAIL FOR OTP</Text>
                  <Text style={[styles.infoValue, { color: theme.textPrimary }]}>
                    {userEmail || 'Unavailable'}
                  </Text>
                </View>

                {/* Acknowledgement Checkbox */}
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setAcknowledged((v) => !v)}
                  style={styles.ackRow}
                >
                  <View
                    style={[
                      styles.checkbox,
                      acknowledged && { backgroundColor: '#dc2626', borderColor: '#dc2626' },
                    ]}
                  >
                    {acknowledged && <Text style={styles.checkMark}>✓</Text>}
                  </View>
                  <Text style={[styles.ackText, { color: theme.textPrimary }]}>
                    I understand this is permanent and my old credentials will stop working.
                  </Text>
                </TouchableOpacity>

                {/* Type DELETE Input */}
                <View>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    TYPE <Text style={{ color: '#dc2626', fontWeight: '900' }}>DELETE</Text> TO CONTINUE
                  </Text>
                  <TextInput
                    value={confirmKeyword}
                    onChangeText={setConfirmKeyword}
                    autoCapitalize="characters"
                    placeholder="Type DELETE"
                    placeholderTextColor="#94a3b8"
                    style={[
                      styles.inputField,
                      {
                        color: theme.textPrimary,
                        borderColor: confirmKeyword.trim().toUpperCase() === 'DELETE' ? '#dc2626' : theme.border,
                        backgroundColor: isDark ? '#1e293b' : '#ffffff',
                      },
                    ]}
                  />
                </View>

                <View style={styles.btnRow}>
                  <TouchableOpacity
                    onPress={onClose}
                    disabled={sendingOtp}
                    style={[styles.cancelBtn, { borderColor: theme.border }]}
                  >
                    <Text style={[styles.cancelBtnText, { color: theme.textMuted }]}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleRequestOtp}
                    disabled={!canSendOtp}
                    style={[
                      styles.dangerBtn,
                      { opacity: canSendOtp ? 1 : 0.45 },
                    ]}
                  >
                    {sendingOtp ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.dangerBtnText}>Send Email OTP →</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* STEP 2: ENTER 6-DIGIT EMAIL OTP */}
            {step === 'verify_otp' && (
              <View style={{ gap: 14 }}>
                <Text style={[styles.otpDesc, { color: theme.textMuted }]}>
                  We dispatched a 6-digit verification code to{' '}
                  <Text style={{ fontWeight: '800', color: theme.textPrimary }}>{maskedEmail}</Text>.
                  Enter it below to permanently delete your account.
                </Text>

                <View>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    6-DIGIT EMAIL VERIFICATION CODE
                  </Text>
                  <TextInput
                    value={otp}
                    onChangeText={(txt) => {
                      setErrorMsg(null);
                      setOtp(txt.replace(/\D/g, '').slice(0, 6));
                    }}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="• • • • • •"
                    placeholderTextColor="#94a3b8"
                    style={[
                      styles.otpInput,
                      {
                        color: theme.textPrimary,
                        borderColor: otp.length === 6 ? '#dc2626' : theme.border,
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                      },
                    ]}
                  />
                </View>

                {/* Resend OTP row */}
                <View style={styles.resendRow}>
                  <TouchableOpacity
                    disabled={resendCooldown > 0 || sendingOtp}
                    onPress={handleRequestOtp}
                  >
                    <Text
                      style={[
                        styles.resendText,
                        { color: resendCooldown > 0 ? theme.textMuted : '#ea580c' },
                      ]}
                    >
                      {sendingOtp
                        ? 'Sending OTP...'
                        : resendCooldown > 0
                        ? `Resend OTP in ${resendCooldown}s`
                        : '🔄 Resend Verification Code'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Live Telemetry Summary Preview */}
                <View
                  style={[
                    styles.infoBox,
                    {
                      backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                      borderColor: isDark ? '#334155' : '#e2e8f0',
                    },
                  ]}
                >
                  <Text style={[styles.infoLabel, { color: theme.textMuted, marginBottom: 4 }]}>
                    FINAL AUDIT EMAIL TELEMETRY
                  </Text>
                  <Text style={[styles.teleLine, { color: theme.textPrimary }]}>
                    📱 Device: {telemetry?.deviceInfo?.deviceName || Device.modelName || Platform.OS}
                  </Text>
                  <Text style={[styles.teleLine, { color: theme.textPrimary }]}>
                    🕒 Time Region: {telemetry?.timezoneInfo?.label || tzMeta.label}
                  </Text>
                  <Text style={[styles.teleLine, { color: theme.textPrimary }]}>
                    📍 Location: {telemetry?.locationInfo?.location_label || 'Detecting...'}
                  </Text>
                </View>

                <View style={styles.btnRow}>
                  <TouchableOpacity
                    onPress={() => {
                      setErrorMsg(null);
                      setStep('confirm_intent');
                    }}
                    disabled={verifying}
                    style={[styles.cancelBtn, { borderColor: theme.border }]}
                  >
                    <Text style={[styles.cancelBtnText, { color: theme.textMuted }]}>← Back</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleConfirmDelete}
                    disabled={verifying || otp.length !== 6}
                    style={[
                      styles.dangerBtn,
                      { opacity: verifying || otp.length !== 6 ? 0.5 : 1 },
                    ]}
                  >
                    {verifying ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.dangerBtnText}>Confirm Delete</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* STEP 3: FINAL RECEIPT & THANK YOU */}
            {step === 'completed' && deletionReceipt && (
              <View style={{ gap: 12 }}>
                <View
                  style={[
                    styles.thankBox,
                    {
                      backgroundColor: isDark ? 'rgba(255, 103, 31, 0.14)' : '#fff7ed',
                      borderColor: isDark ? 'rgba(255, 103, 31, 0.35)' : '#fed7aa',
                    },
                  ]}
                >
                  <Text style={[styles.thankTitle, { color: isDark ? '#fdba74' : '#9a3412' }]}>
                    Thank You for Using Ashirwad Connect
                  </Text>
                  <Text style={[styles.thankText, { color: isDark ? '#fed7aa' : '#78350f' }]}>
                    Your account and login credentials have been permanently removed. A final confirmation receipt email has been sent to {userEmail}. You can create a new account anytime if you return.
                  </Text>
                </View>

                <View
                  style={[
                    styles.infoBox,
                    {
                      backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                      borderColor: isDark ? '#334155' : '#e2e8f0',
                      gap: 5,
                    },
                  ]}
                >
                  <Text style={[styles.infoLabel, { color: theme.textMuted }]}>DELETION AUDIT RECEIPT</Text>
                  <Text style={[styles.teleLine, { color: theme.textPrimary }]}>
                    🆔 Reference: {deletionReceipt.deletionId || deletionReceipt.audit?.deletionId}
                  </Text>
                  <Text style={[styles.teleLine, { color: theme.textPrimary }]}>
                    📱 Device: {deletionReceipt.audit?.deviceDetails}
                  </Text>
                  <Text style={[styles.teleLine, { color: theme.textPrimary }]}>
                    📅 Date & Time: {deletionReceipt.audit?.deletionDateTime}
                  </Text>
                  <Text style={[styles.teleLine, { color: theme.textPrimary }]}>
                    🕒 Time Region: {deletionReceipt.audit?.timeRegion}
                  </Text>
                  <Text style={[styles.teleLine, { color: theme.textPrimary }]}>
                    🌐 IP Address: {deletionReceipt.audit?.ipAddress}
                  </Text>
                  <Text style={[styles.teleLine, { color: theme.textPrimary }]}>
                    📍 Location: {deletionReceipt.audit?.locationDetails}
                  </Text>
                </View>

                <TouchableOpacity onPress={handleFinishAfterDeletion} style={styles.doneBtn}>
                  <Text style={styles.doneBtnText}>Done & Return to Welcome</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17.5,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  subBadge: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  errorText: {
    color: '#ef4444',
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 17,
  },
  warningCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  warningTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  warningItem: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  infoBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 3,
  },
  ackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },
  ackText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  inputField: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1,
  },
  otpDesc: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  otpInput: {
    borderWidth: 1.8,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 26,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 10,
    fontVariant: ['tabular-nums'],
  },
  resendRow: {
    alignItems: 'center',
  },
  resendText: {
    fontSize: 13,
    fontWeight: '800',
  },
  teleLine: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    borderWidth: 1.2,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  dangerBtn: {
    flex: 1.5,
    backgroundColor: '#dc2626',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '900',
  },
  thankBox: {
    borderRadius: 14,
    borderWidth: 1.2,
    padding: 14,
    gap: 6,
  },
  thankTitle: {
    fontSize: 14,
    fontWeight: '900',
  },
  thankText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
  doneBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  doneBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
});
