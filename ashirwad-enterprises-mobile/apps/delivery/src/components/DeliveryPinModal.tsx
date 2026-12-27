import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Animated,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppLockService } from '@ashirwad/auth';
import { useFestivalTheme } from '../context/FestivalThemeContext';

export type PinModalMode = 'create' | 'change' | 'verify';

export interface DeliveryPinModalProps {
  visible: boolean;
  mode: PinModalMode;
  userId: string;
  title?: string;
  subtitle?: string;
  onSuccess: (pin?: string) => void;
  onCancel: () => void;
}

type Step = 'verify_old' | 'enter_new' | 'confirm_new';

const COLORS = {
  bg: '#FDF4F5',
  heroBg: '#FFF9F2',
  surface: '#FFFFFF',
  primary: '#2563EB',
  primarySoft: '#EFF6FF',
  pink: '#FF5C77',
  emerald: '#059669',
  danger: '#DC2626',
  textDark: '#0F172A',
  textMuted: '#64748B',
  border: '#F0E6DE',
};

export const DeliveryPinModal: React.FC<DeliveryPinModalProps> = ({
  visible,
  mode,
  userId,
  title,
  subtitle,
  onSuccess,
  onCancel,
}) => {
  const ft = useFestivalTheme();
  const [step, setStep] = useState<Step>('enter_new');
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
        setErrorMsg('PINs did not match. Enter your new 4-digit PIN again.');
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
        setErrorMsg(err?.message || 'Unable to save PIN.');
      } finally {
        setBusy(false);
      }
    }
  };

  const handleKeyPress = (digit: string) => {
    if (busy || pin.length >= 4) return;
    setErrorMsg(null);
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => handleCompletePin(next), 90);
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
      ? 'Enter your current 4-digit delivery app PIN'
      : step === 'enter_new'
        ? 'Choose a 4-digit PIN to protect your delivery app'
        : 'Re-enter the 4-digit PIN to confirm');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: ft.heroBg, borderColor: ft.border }]}>
          <View style={[styles.handle, { backgroundColor: ft.border }]} />

          <TouchableOpacity onPress={onCancel} style={styles.closeBtn}>
            <Ionicons name="close" size={19} color={COLORS.textMuted} />
          </TouchableOpacity>

          <View
            style={[
              styles.iconCircle,
              { backgroundColor: ft.primarySoft, borderColor: ft.primaryBorder },
            ]}
          >
            <Ionicons name="lock-closed" size={24} color={ft.primary} />
          </View>

          <Text style={styles.title}>{heading}</Text>
          <Text style={styles.subtitle}>{subheading}</Text>

          {/* 4-dot PIN indicator */}
          <Animated.View
            style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}
          >
            {[0, 1, 2, 3].map((i) => {
              const filled = i < pin.length;
              return (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    { borderColor: ft.primaryBorder },
                    filled && { backgroundColor: ft.primary, borderColor: ft.primary },
                    errorMsg && styles.dotError,
                  ]}
                />
              );
            })}
          </Animated.View>

          <View style={styles.statusSlot}>
            {busy ? (
              <ActivityIndicator size="small" color={ft.primary} />
            ) : errorMsg ? (
              <Text style={styles.errorText}>{errorMsg}</Text>
            ) : null}
          </View>

          {/* Numeric Keypad */}
          <View style={styles.keypad}>
            {[
              ['1', '2', '3'],
              ['4', '5', '6'],
              ['7', '8', '9'],
              ['', '0', 'back'],
            ].map((row, rIdx) => (
              <View key={rIdx} style={styles.keyRow}>
                {row.map((key, cIdx) => {
                  if (key === '') {
                    return <View key={cIdx} style={styles.keySpacer} />;
                  }
                  if (key === 'back') {
                    return (
                      <TouchableOpacity
                        key={cIdx}
                        activeOpacity={0.65}
                        onPress={handleBackspace}
                        style={styles.keyBtnGhost}
                      >
                        <Ionicons name="backspace-outline" size={24} color={COLORS.textDark} />
                      </TouchableOpacity>
                    );
                  }
                  return (
                    <TouchableOpacity
                      key={cIdx}
                      activeOpacity={0.65}
                      onPress={() => handleKeyPress(key)}
                      style={styles.keyBtn}
                    >
                      <Text style={styles.keyText}>{key}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 22,
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 14,
  },
  closeBtn: {
    position: 'absolute',
    top: 16,
    right: 18,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 19,
    fontWeight: '900',
    color: COLORS.textDark,
  },
  subtitle: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '500',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 18,
    marginTop: 22,
    marginBottom: 10,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  dotFilled: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dotError: {
    borderColor: COLORS.danger,
  },
  statusSlot: {
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
    textAlign: 'center',
  },
  keypad: {
    width: '100%',
    maxWidth: 300,
    gap: 12,
  },
  keyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 14,
  },
  keySpacer: {
    width: 74,
    height: 62,
  },
  keyBtn: {
    width: 74,
    height: 62,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  keyBtnGhost: {
    width: 74,
    height: 62,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.textDark,
  },
});
