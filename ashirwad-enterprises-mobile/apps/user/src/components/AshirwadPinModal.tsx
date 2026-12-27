import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { AppLockService } from '@ashirwad/auth';

export type PinModalMode = 'create' | 'change' | 'verify';

export interface AshirwadPinModalProps {
  visible: boolean;
  mode: PinModalMode;
  userId: string;
  title?: string;
  subtitle?: string;
  onSuccess: (pin?: string) => void;
  onCancel: () => void;
}

type CreateStep = 'verify_old' | 'enter_new' | 'confirm_new';

export const AshirwadPinModal: React.FC<AshirwadPinModalProps> = ({
  visible,
  mode,
  userId,
  title,
  subtitle,
  onSuccess,
  onCancel,
}) => {
  const { theme, isDark } = useTheme();
  const [step, setStep] = useState<CreateStep>('enter_new');
  const [pin, setPin] = useState('');
  const [draftNewPin, setDraftNewPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setStep(mode === 'change' || mode === 'verify' ? 'verify_old' : 'enter_new');
      setPin('');
      setDraftNewPin('');
      setErrorMsg(null);
      setBusy(false);
    }
  }, [visible, mode]);

  const triggerShake = () => {
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: -12, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 12, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -9, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 9, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  };

  const handleCompletePin = async (entered: string) => {
    if (busy) return;
    setErrorMsg(null);

    if (step === 'verify_old') {
      setBusy(true);
      try {
        const res = await AppLockService.verifyPin(userId, entered);
        if (res.success) {
          if (mode === 'verify') {
            setPin('');
            onSuccess(entered);
          } else {
            setStep('enter_new');
            setPin('');
          }
        } else {
          triggerShake();
          setPin('');
          setErrorMsg(res.error || 'Incorrect PIN. Please try again.');
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === 'enter_new') {
      // Reject trivially weak sequential/repeated PINs? Allow user choice but warn gently only on obvious all-same? Keep smooth so user is never blocked.
      setDraftNewPin(entered);
      setPin('');
      setStep('confirm_new');
      return;
    }

    if (step === 'confirm_new') {
      if (entered !== draftNewPin) {
        triggerShake();
        setPin('');
        setDraftNewPin('');
        setStep('enter_new');
        setErrorMsg('PINs did not match. Please enter your new 4-digit PIN again.');
        return;
      }

      setBusy(true);
      try {
        await AppLockService.setPin(userId, entered);
        setPin('');
        onSuccess(entered);
      } catch (err: any) {
        triggerShake();
        setPin('');
        setErrorMsg(err?.message || 'Unable to save PIN. Please try again.');
      } finally {
        setBusy(false);
      }
    }
  };

  const handleKeyPress = (digit: string) => {
    if (busy) return;
    setErrorMsg(null);
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => {
        handleCompletePin(next);
      }, 90);
    }
  };

  const handleBackspace = () => {
    if (busy || pin.length === 0) return;
    setErrorMsg(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const heading =
    title ||
    (step === 'verify_old'
      ? mode === 'verify'
        ? 'Enter App Lock PIN'
        : 'Verify Current PIN'
      : step === 'enter_new'
      ? mode === 'change'
        ? 'Create New 4-Digit PIN'
        : 'Set 4-Digit App PIN'
      : 'Confirm 4-Digit PIN');

  const subheading =
    subtitle ||
    (step === 'verify_old'
      ? mode === 'verify'
        ? 'Enter your 4-digit PIN to authorize this security change.'
        : 'Enter your existing 4-digit App PIN to continue.'
      : step === 'enter_new'
      ? 'Used whenever Face ID / Fingerprint is unavailable or unrecognized.'
      : 'Re-enter the same 4 digits to confirm your App Lock PIN.');

  const keys = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['', '0', 'del'],
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View
              style={[
                styles.badgeIcon,
                { backgroundColor: isDark ? 'rgba(255, 103, 31, 0.16)' : '#fff7ed' },
              ]}
            >
              <Text style={{ fontSize: 22 }}>🔢</Text>
            </View>
            <TouchableOpacity
              onPress={onCancel}
              style={[
                styles.closeBtn,
                { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' },
              ]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textMuted }}>✕</Text>
            </TouchableOpacity>
          </View>

          {mode !== 'verify' && (
            <View style={styles.stepIndicatorRow}>
              <Text style={styles.stepPill}>
                {mode === 'change'
                  ? step === 'verify_old'
                    ? 'STEP 1 OF 3'
                    : step === 'enter_new'
                    ? 'STEP 2 OF 3'
                    : 'STEP 3 OF 3'
                  : step === 'enter_new'
                  ? 'STEP 1 OF 2'
                  : 'STEP 2 OF 2'}
              </Text>
            </View>
          )}

          <Text style={[styles.title, { color: theme.textPrimary }]}>{heading}</Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>{subheading}</Text>

          {/* Animated 4-dot PIN indicator */}
          <Animated.View style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}>
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < pin.length;
              return (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    {
                      borderColor: errorMsg
                        ? '#ef4444'
                        : filled
                        ? '#ff671f'
                        : isDark
                        ? '#334155'
                        : '#cbd5e1',
                      backgroundColor: filled
                        ? errorMsg
                          ? '#ef4444'
                          : '#ff671f'
                        : 'transparent',
                    },
                  ]}
                />
              );
            })}
          </Animated.View>

          {busy ? (
            <View style={styles.feedbackBox}>
              <ActivityIndicator size="small" color="#ff671f" />
            </View>
          ) : errorMsg ? (
            <View style={styles.feedbackBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : (
            <View style={styles.feedbackBox} />
          )}

          {/* Numeric Keypad */}
          <View style={styles.keypad}>
            {keys.map((row, rIdx) => (
              <View key={rIdx} style={styles.keyRow}>
                {row.map((k, cIdx) => {
                  if (k === '') {
                    return <View key={`empty-${cIdx}`} style={styles.keySpacer} />;
                  }
                  if (k === 'del') {
                    return (
                      <TouchableOpacity
                        key="del"
                        activeOpacity={0.65}
                        onPress={handleBackspace}
                        style={[
                          styles.keyBtn,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#f8fafc',
                            borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0',
                          },
                        ]}
                      >
                        <Text style={[styles.keyText, { color: theme.textPrimary, fontSize: 19 }]}>⌫</Text>
                      </TouchableOpacity>
                    );
                  }
                  return (
                    <TouchableOpacity
                      key={k}
                      activeOpacity={0.65}
                      onPress={() => handleKeyPress(k)}
                      style={[
                        styles.keyBtn,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                        },
                      ]}
                    >
                      <Text style={[styles.keyText, { color: theme.textPrimary }]}>{k}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </View>

          <TouchableOpacity onPress={onCancel} style={styles.cancelLink} activeOpacity={0.7}>
            <Text style={[styles.cancelLinkText, { color: theme.textMuted }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 26,
    borderWidth: 1.2,
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  badgeIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIndicatorRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  stepPill: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
    color: '#ea580c',
    backgroundColor: 'rgba(255, 103, 31, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 4,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    marginTop: 22,
    marginBottom: 10,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  feedbackBox: {
    minHeight: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  errorText: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  keypad: {
    gap: 10,
    marginTop: 4,
  },
  keyRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
  },
  keyBtn: {
    width: 72,
    height: 54,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keySpacer: {
    width: 72,
    height: 54,
  },
  keyText: {
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  cancelLink: {
    marginTop: 14,
    paddingVertical: 6,
    alignItems: 'center',
  },
  cancelLinkText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
