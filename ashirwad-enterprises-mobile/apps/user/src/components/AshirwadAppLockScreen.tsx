import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Image,
  Platform,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Alert,
  AppState,
  AppStateStatus,
  BackHandler,
  Modal,
  TextInput,
  KeyboardAvoidingView,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import {
  useAuth,
  BiometricService,
  BiometricCapabilities,
  AppLockService,
} from '@ashirwad/auth';
import { AshirwadPinModal } from './AshirwadPinModal';
import { AshirwadVideoBackground } from './AshirwadVideoBackground';
import { AshirwadFestiveLogo } from './AshirwadFestiveLogo';
import { useResponsiveLayout, useAndroidSystemInsets } from '../utils/responsive';

const MINIMAL_LOCK_SCRIM =
  'linear-gradient(180deg, rgba(7,10,20,0.42) 0%, rgba(7,10,20,0.04) 26%, rgba(7,10,20,0.08) 54%, rgba(7,10,20,0.72) 100%)';

// ==================== MINIMAL GEOMETRIC GLASS VECTOR ICONS ====================
const GlassPadlockIcon: React.FC<{ size?: number; color?: string; coreColor?: string }> = ({
  size = 16,
  color = '#ffffff',
  coreColor = '#0b1222',
}) => {
  const s = size;
  return (
    <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: s * 0.56,
          height: s * 0.42,
          borderTopLeftRadius: s * 0.28,
          borderTopRightRadius: s * 0.28,
          borderWidth: Math.max(1.5, s * 0.12),
          borderBottomWidth: 0,
          borderColor: color,
          marginBottom: -s * 0.04,
        }}
      />
      <View
        style={{
          width: s * 0.78,
          height: s * 0.54,
          borderRadius: s * 0.16,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: Math.max(2, s * 0.16),
            height: Math.max(3, s * 0.24),
            borderRadius: s * 0.08,
            backgroundColor: coreColor,
          }}
        />
      </View>
    </View>
  );
};

const GlassFaceIdIcon: React.FC<{ size?: number; color?: string }> = ({
  size = 26,
  color = '#ffffff',
}) => {
  const s = size;
  const cornerLen = s * 0.26;
  const stroke = Math.max(1.8, s * 0.085);
  const cornerRadius = s * 0.16;
  return (
    <View
      style={{
        width: s,
        height: s,
        position: 'relative',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: cornerLen,
          height: cornerLen,
          borderTopWidth: stroke,
          borderLeftWidth: stroke,
          borderColor: color,
          borderTopLeftRadius: cornerRadius,
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: cornerLen,
          height: cornerLen,
          borderTopWidth: stroke,
          borderRightWidth: stroke,
          borderColor: color,
          borderTopRightRadius: cornerRadius,
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          width: cornerLen,
          height: cornerLen,
          borderBottomWidth: stroke,
          borderLeftWidth: stroke,
          borderColor: color,
          borderBottomLeftRadius: cornerRadius,
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 0,
          right: 0,
          width: cornerLen,
          height: cornerLen,
          borderBottomWidth: stroke,
          borderRightWidth: stroke,
          borderColor: color,
          borderBottomRightRadius: cornerRadius,
        }}
      />
      <View style={{ flexDirection: 'row', gap: s * 0.26, marginBottom: s * 0.04 }}>
        <View style={{ width: stroke, height: s * 0.16, borderRadius: stroke / 2, backgroundColor: color }} />
        <View style={{ width: stroke, height: s * 0.16, borderRadius: stroke / 2, backgroundColor: color }} />
      </View>
      <View
        style={{
          width: stroke,
          height: s * 0.14,
          borderRadius: stroke / 2,
          backgroundColor: color,
          marginTop: -s * 0.06,
          marginBottom: s * 0.05,
        }}
      />
      <View
        style={{
          width: s * 0.34,
          height: s * 0.14,
          borderBottomWidth: stroke,
          borderLeftWidth: stroke * 0.6,
          borderRightWidth: stroke * 0.6,
          borderColor: color,
          borderBottomLeftRadius: s * 0.2,
          borderBottomRightRadius: s * 0.2,
        }}
      />
    </View>
  );
};

const GlassFingerprintIcon: React.FC<{ size?: number; color?: string }> = ({
  size = 26,
  color = '#ffffff',
}) => {
  const s = size;
  const stroke = Math.max(1.6, s * 0.08);
  return (
    <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: s * 0.86,
          height: s * 0.86,
          borderRadius: s * 0.43,
          borderWidth: stroke,
          borderColor: color,
          borderBottomColor: 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: s * 0.56,
            height: s * 0.56,
            borderRadius: s * 0.28,
            borderWidth: stroke,
            borderColor: color,
            borderBottomColor: 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: s * 0.26,
              height: s * 0.26,
              borderRadius: s * 0.13,
              borderWidth: stroke,
              borderColor: color,
            }}
          />
        </View>
      </View>
    </View>
  );
};

const MAX_BIOMETRIC_AUTO_ATTEMPTS = 3;

export interface AshirwadAppLockScreenProps {
  visible: boolean;
  isSplashActive?: boolean;
}

export const AshirwadAppLockScreen: React.FC<AshirwadAppLockScreenProps> = ({
  visible,
  isSplashActive = false,
}) => {
  const { isDark } = useTheme();
  const responsive = useResponsiveLayout();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const {
    user,
    appLockConfig,
    unlockApp,
    logout,
    refreshAppLockConfig,
    setBiometricPromptActive,
    verifyCredentials,
  } = useAuth();

  const [capabilities, setCapabilities] = useState<BiometricCapabilities | null>(null);
  const [pin, setPin] = useState('');
  const [showPinPad, setShowPinPad] = useState(false);
  const [bioChecking, setBioChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);
  const [showSetupBackupPinModal, setShowSetupBackupPinModal] = useState(false);

  // Forgot PIN -> Account Password Verification -> New PIN Renewal
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [forgotPasswordInput, setForgotPasswordInput] = useState('');
  const [showForgotPasswordText, setShowForgotPasswordText] = useState(false);
  const [verifyingPassword, setVerifyingPassword] = useState(false);
  const [forgotPasswordError, setForgotPasswordError] = useState<string | null>(null);
  const [showResetNewPinModal, setShowResetNewPinModal] = useState(false);

  const shakeAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const bioPulseAnim = useRef(new Animated.Value(0)).current;
  const capabilitiesRef = useRef<BiometricCapabilities | null>(null);
  const promptInFlightRef = useRef(false);
  const autoPromptTriggeredRef = useRef(false);
  const bioFailCountRef = useRef(0);
  const retryTimerRef = useRef<any>(null);
  const autoLaunchTimerRef = useRef<any>(null);
  const mountedVisibleRef = useRef(false);
  const userSwitchedToPinRef = useRef(false);
  const shouldAutoBioRef = useRef(false);

  const hasPin = Boolean(appLockConfig?.hasPin);
  const canUseBiometrics = Boolean(
    appLockConfig?.useBiometrics && capabilities?.available
  );
  const hasPinRef = useRef(hasPin);
  hasPinRef.current = hasPin;

  // Subtle entrance fade + continuous biometric pulse halo
  useEffect(() => {
    if (!visible) {
      fadeAnim.setValue(0);
      bioPulseAnim.setValue(0);
      return;
    }
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 380,
      useNativeDriver: true,
    }).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bioPulseAnim, {
          toValue: 1,
          duration: 1400,
          useNativeDriver: true,
        }),
        Animated.timing(bioPulseAnim, {
          toValue: 0,
          duration: 1400,
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [visible, fadeAnim, bioPulseAnim]);

  // Countdown timer if PIN lockout is active
  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((prev) => {
        if (prev <= 1) {
          setErrorMessage(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  // Prevent Android hardware back button from bypassing the lock screen
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (Platform.OS === 'android') {
        BackHandler.exitApp();
      }
      return true;
    });
    return () => sub.remove();
  }, [visible]);

  const triggerShake = useCallback(() => {
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [shakeAnim]);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (autoLaunchTimerRef.current) {
      clearTimeout(autoLaunchTimerRef.current);
      autoLaunchTimerRef.current = null;
    }
  }, []);

  const triggerBiometricAttempt = useCallback(
    async (attemptNumber: number) => {
      if (
        promptInFlightRef.current ||
        !user?.id ||
        !mountedVisibleRef.current ||
        userSwitchedToPinRef.current ||
        AppState.currentState !== 'active'
      ) {
        return;
      }

      const caps = capabilitiesRef.current || (await BiometricService.getCapabilities());
      capabilitiesRef.current = caps;
      setCapabilities(caps);

      if (!caps.available) {
        setShowPinPad(true);
        setErrorMessage(
          caps.hasHardware
            ? 'No biometrics enrolled. Enter your App PIN.'
            : 'Biometrics unavailable. Enter your App PIN.'
        );
        return;
      }

      autoPromptTriggeredRef.current = true;
      promptInFlightRef.current = true;
      setBioChecking(true);
      setErrorMessage(null);
      setStatusMessage(
        attemptNumber <= 1
          ? `Checking ${caps.displayName}...`
          : `Retrying ${caps.displayName} (${attemptNumber}/${MAX_BIOMETRIC_AUTO_ATTEMPTS})...`
      );
      setBiometricPromptActive(true);

      let scheduledAutoRetry = false;
      const pinAvailable = hasPinRef.current;

      try {
        const promptLabel =
          Platform.OS === 'ios'
            ? `Unlock Ashirwad Connect with ${caps.displayName}`
            : `Unlock Ashirwad Connect (${caps.displayName})`;

        const result = await BiometricService.authenticate({
          promptMessage: promptLabel,
          cancelLabel: pinAvailable ? 'Use PIN' : 'Cancel',
          fallbackLabel: 'Use PIN',
          disableDeviceFallback: true,
          biometricsSecurityLevel: 'weak',
          requireConfirmation: false,
        });

        if (result.success) {
          clearRetryTimer();
          bioFailCountRef.current = 0;
          await AppLockService.resetFailedAttempts(user.id);
          setPin('');
          setStatusMessage(null);
          setErrorMessage(null);

          if (!pinAvailable) {
            setShowSetupBackupPinModal(true);
            return;
          }
          unlockApp();
          return;
        }

        // System interrupted prompt during background/foreground transition — allow immediate retry once active
        if (result.systemCancelled) {
          clearRetryTimer();
          setStatusMessage(null);
          autoPromptTriggeredRef.current = false;
          if (AppState.currentState === 'active' && mountedVisibleRef.current && !userSwitchedToPinRef.current) {
            scheduledAutoRetry = true;
            retryTimerRef.current = setTimeout(() => {
              if (mountedVisibleRef.current && !userSwitchedToPinRef.current && AppState.currentState === 'active') {
                triggerBiometricAttempt(attemptNumber);
              }
            }, 350);
          }
          return;
        }

        if (result.fallbackRequested || result.cancelled) {
          clearRetryTimer();
          setStatusMessage(null);
          if (pinAvailable) {
            userSwitchedToPinRef.current = true;
            setShowPinPad(true);
          } else {
            setErrorMessage(`${caps.displayName} cancelled.`);
          }
          return;
        }

        if (result.lockout) {
          clearRetryTimer();
          bioFailCountRef.current = MAX_BIOMETRIC_AUTO_ATTEMPTS;
          setStatusMessage(null);
          triggerShake();
          if (pinAvailable) {
            userSwitchedToPinRef.current = true;
            setShowPinPad(true);
            setErrorMessage('Enter your 4-digit PIN.');
          } else {
            setErrorMessage(`${caps.displayName} locked out. Try again later.`);
          }
          return;
        }

        const nextFails = Math.max(attemptNumber, bioFailCountRef.current + 1);
        bioFailCountRef.current = nextFails;
        triggerShake();

        if (
          nextFails < MAX_BIOMETRIC_AUTO_ATTEMPTS &&
          mountedVisibleRef.current &&
          !userSwitchedToPinRef.current
        ) {
          scheduledAutoRetry = true;
          setStatusMessage(
            `Not recognized (${nextFails}/${MAX_BIOMETRIC_AUTO_ATTEMPTS}). Retrying...`
          );
          setErrorMessage(null);
          clearRetryTimer();
          retryTimerRef.current = setTimeout(() => {
            if (mountedVisibleRef.current && !userSwitchedToPinRef.current) {
              triggerBiometricAttempt(nextFails + 1);
            }
          }, 550);
          return;
        }

        clearRetryTimer();
        setStatusMessage(null);
        if (pinAvailable) {
          userSwitchedToPinRef.current = true;
          setShowPinPad(true);
          setErrorMessage(`${caps.displayName} failed. Enter your PIN.`);
        } else {
          setErrorMessage(`${caps.displayName} not recognized. Tap to retry.`);
        }
      } catch (err: any) {
        const nextFails = Math.max(attemptNumber, bioFailCountRef.current + 1);
        bioFailCountRef.current = nextFails;
        triggerShake();

        if (
          nextFails < MAX_BIOMETRIC_AUTO_ATTEMPTS &&
          mountedVisibleRef.current &&
          !userSwitchedToPinRef.current
        ) {
          scheduledAutoRetry = true;
          setStatusMessage(
            `Failed (${nextFails}/${MAX_BIOMETRIC_AUTO_ATTEMPTS}). Retrying...`
          );
          clearRetryTimer();
          retryTimerRef.current = setTimeout(() => {
            if (mountedVisibleRef.current && !userSwitchedToPinRef.current) {
              triggerBiometricAttempt(nextFails + 1);
            }
          }, 550);
          return;
        }

        setStatusMessage(null);
        if (pinAvailable) {
          userSwitchedToPinRef.current = true;
          setShowPinPad(true);
        }
        setErrorMessage(err?.message || 'Enter your App PIN.');
      } finally {
        promptInFlightRef.current = false;
        setBioChecking(false);
        if (!scheduledAutoRetry) {
          setTimeout(() => {
            setBiometricPromptActive(false);
          }, 450);
        }
      }
    },
    [user?.id, setBiometricPromptActive, unlockApp, clearRetryTimer, triggerShake]
  );

  const triggerBiometricAttemptRef = useRef(triggerBiometricAttempt);
  triggerBiometricAttemptRef.current = triggerBiometricAttempt;

  const scheduleAutoBiometricIfReady = useCallback(() => {
    if (
      !mountedVisibleRef.current ||
      !shouldAutoBioRef.current ||
      autoPromptTriggeredRef.current ||
      promptInFlightRef.current ||
      userSwitchedToPinRef.current ||
      AppState.currentState !== 'active'
    ) {
      return;
    }

    if (autoLaunchTimerRef.current) {
      clearTimeout(autoLaunchTimerRef.current);
    }

    autoLaunchTimerRef.current = setTimeout(() => {
      autoLaunchTimerRef.current = null;
      if (
        mountedVisibleRef.current &&
        shouldAutoBioRef.current &&
        !autoPromptTriggeredRef.current &&
        !promptInFlightRef.current &&
        !userSwitchedToPinRef.current &&
        AppState.currentState === 'active'
      ) {
        triggerBiometricAttemptRef.current(1);
      }
    }, 180);
  }, []);

  const handleBiometricUnlock = useCallback(() => {
    clearRetryTimer();
    userSwitchedToPinRef.current = false;
    bioFailCountRef.current = 0;
    setShowPinPad(false);
    triggerBiometricAttemptRef.current(1);
  }, [clearRetryTimer]);

  useEffect(() => {
    if (!visible) {
      mountedVisibleRef.current = false;
      shouldAutoBioRef.current = false;
      clearRetryTimer();
      autoPromptTriggeredRef.current = false;
      userSwitchedToPinRef.current = false;
      bioFailCountRef.current = 0;
      setPin('');
      setErrorMessage(null);
      setStatusMessage(null);
      setShowSetupBackupPinModal(false);
      return;
    }

    if (isSplashActive) return;

    mountedVisibleRef.current = true;
    let mounted = true;
    const uid = user?.id;

    (async () => {
      const caps = await BiometricService.getCapabilities();
      if (!mounted) return;
      capabilitiesRef.current = caps;
      setCapabilities(caps);

      if (uid) {
        const cfg = await AppLockService.getConfig(uid);
        if (!mounted) return;
        if (cfg.lockoutUntil && Date.now() < cfg.lockoutUntil) {
          setLockoutSeconds(Math.ceil((cfg.lockoutUntil - Date.now()) / 1000));
        } else {
          setLockoutSeconds(0);
        }

        const shouldBio = Boolean(cfg.useBiometrics && caps.available);
        shouldAutoBioRef.current = shouldBio;
        setShowPinPad(!shouldBio);

        if (shouldBio) {
          scheduleAutoBiometricIfReady();
        }
      }
    })();

    // When app is locked while entering background (timeout=0) and then reopened, fire biometric automatically upon 'active'
    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active' && mounted && mountedVisibleRef.current) {
        scheduleAutoBiometricIfReady();
      }
    });

    return () => {
      mounted = false;
      mountedVisibleRef.current = false;
      appStateSub.remove();
      clearRetryTimer();
    };
  }, [visible, isSplashActive, user?.id, clearRetryTimer, scheduleAutoBiometricIfReady]);

  const handlePinComplete = async (enteredPin: string) => {
    if (!user?.id || lockoutSeconds > 0) return;
    setErrorMessage(null);

    const res = await AppLockService.verifyPin(user.id, enteredPin);
    if (res.success) {
      setPin('');
      setLockoutSeconds(0);
      unlockApp();
      return;
    }

    triggerShake();
    setPin('');
    if (res.lockedOut && res.remainingSeconds) {
      setLockoutSeconds(res.remainingSeconds);
    }
    setErrorMessage(res.error || 'Incorrect PIN.');
  };

  const handleKeyPress = (digit: string) => {
    if (lockoutSeconds > 0 || bioChecking) return;
    setErrorMessage(null);
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => {
        handlePinComplete(next);
      }, 85);
    }
  };

  const handleBackspace = () => {
    if (lockoutSeconds > 0 || bioChecking || pin.length === 0) return;
    setErrorMessage(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleForgotPin = () => {
    setForgotPasswordInput('');
    setShowForgotPasswordText(false);
    setForgotPasswordError(null);
    setShowForgotPasswordModal(true);
  };

  const handleVerifyPasswordForPinReset = async () => {
    const email = (user?.email || '').trim();
    const pwd = forgotPasswordInput;
    if (!email) {
      setForgotPasswordError('No registered email found. Please sign out and log back in.');
      return;
    }
    if (!pwd.trim()) {
      setForgotPasswordError('Please enter your account password.');
      return;
    }

    setVerifyingPassword(true);
    setForgotPasswordError(null);
    try {
      const result = await verifyCredentials(email, pwd);
      if (!result.success) {
        setForgotPasswordError(result.error || 'Incorrect password. Please try again.');
        return;
      }

      if (user?.id) {
        await AppLockService.resetFailedAttempts(user.id);
      }
      setLockoutSeconds(0);
      setPin('');
      setErrorMessage(null);
      setForgotPasswordInput('');
      setShowForgotPasswordModal(false);
      setShowResetNewPinModal(true);
    } catch (err: any) {
      setForgotPasswordError(err?.message || 'Unable to verify password. Please try again.');
    } finally {
      setVerifyingPassword(false);
    }
  };

  if (!visible) return null;

  const isFaceBiometric =
    capabilities?.biometricType === 'face_id' || capabilities?.biometricType === 'face_unlock';
  const biometricLabel = capabilities?.displayName || 'Biometrics';

  const renderBiometricVector = (size = 24, color = '#ffffff') =>
    isFaceBiometric ? (
      <GlassFaceIdIcon size={size} color={color} />
    ) : (
      <GlassFingerprintIcon size={size} color={color} />
    );

  const keys = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    [canUseBiometrics ? 'bio' : '', '0', 'del'],
  ];

  const keySize = responsive.isSmallPhone ? 58 : 64;

  return (
    <View style={styles.overlay}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      <AshirwadVideoBackground
        isActive={visible}
        scrimGradient={MINIMAL_LOCK_SCRIM}
      />

      <SafeAreaView
        style={[
          styles.safeArea,
          { paddingHorizontal: responsive.isSmallPhone ? 16 : 22 },
          isAndroid && {
            paddingTop: Math.max(36, androidInsets.top + 8),
            paddingBottom: Math.max(18, androidInsets.bottom + 10),
          },
        ]}
      >
        {/* Cohesive Sleek Top Brand Bar */}
        <Animated.View style={[styles.topBar, { opacity: fadeAnim }]}>
          <View style={styles.brandPill}>
            <View style={styles.logoFrame}>
              <AshirwadFestiveLogo size={30} shape="circle" backgroundColor="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.brandName}>ASHIRWAD</Text>
              <Text style={styles.brandSub}>CONNECT</Text>
            </View>
          </View>

          <View style={styles.lockPill}>
            <GlassPadlockIcon size={11} color="#FDBA74" coreColor="#090E1A" />
            <Text style={styles.lockPillText}>LOCKED</Text>
          </View>
        </Animated.View>

        {/* Main Floating Unlock Section (No heavy black box over background video) */}
        <Animated.View
          style={[
            styles.mainSection,
            {
              opacity: fadeAnim,
              maxWidth: responsive.isTablet ? 440 : 400,
            },
          ]}
        >
          {showPinPad && hasPin ? (
            <View
              style={[
                styles.floatingVaultSection,
                {
                  paddingVertical: responsive.isSmallPhone ? 12 : 16,
                  paddingHorizontal: responsive.isSmallPhone ? 10 : 14,
                },
              ]}
            >
              <View style={styles.securityEyebrowPill}>
                <GlassPadlockIcon size={10} color="#FFFFFF" coreColor="#0F172A" />
                <Text style={styles.securityEyebrowText}>4-DIGIT SECURITY PIN</Text>
              </View>
              <Text style={[styles.titleText, { fontSize: responsive.ms(24) }]}>
                Enter Security PIN
              </Text>

              {(lockoutSeconds > 0 || errorMessage || statusMessage) && (
                <Text
                  style={[
                    styles.feedbackText,
                    (lockoutSeconds > 0 || errorMessage) && styles.feedbackErrorText,
                  ]}
                >
                  {lockoutSeconds > 0
                    ? `Try again in ${lockoutSeconds}s`
                    : errorMessage || statusMessage}
                </Text>
              )}

              {/* 4 Sleek Glass PIN Dots */}
              <Animated.View
                style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}
              >
                {[0, 1, 2, 3].map((idx) => {
                  const filled = idx < pin.length;
                  const isErr = Boolean(errorMessage) || lockoutSeconds > 0;
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.pinDot,
                        filled && styles.pinDotFilled,
                        isErr && filled && styles.pinDotError,
                      ]}
                    />
                  );
                })}
              </Animated.View>

              {/* Responsive Circular Glass Numeric Keypad */}
              <View style={[styles.keypad, { gap: responsive.isSmallPhone ? 9 : 11 }]}>
                {keys.map((row, rIdx) => (
                  <View
                    key={rIdx}
                    style={[styles.keyRow, { gap: responsive.isSmallPhone ? 14 : 18 }]}
                  >
                    {row.map((k, cIdx) => {
                      const dimStyle = {
                        width: keySize,
                        height: keySize,
                        borderRadius: keySize / 2,
                      };
                      if (k === '') {
                        return <View key={`empty-${cIdx}`} style={dimStyle} />;
                      }
                      if (k === 'bio') {
                        return (
                          <TouchableOpacity
                            key="bio"
                            activeOpacity={0.65}
                            onPress={handleBiometricUnlock}
                            disabled={bioChecking}
                            style={[styles.keyBtn, dimStyle, styles.keyGhostBtn]}
                            accessibilityRole="button"
                            accessibilityLabel={`Unlock with ${biometricLabel}`}
                          >
                            {renderBiometricVector(22, '#FDBA74')}
                          </TouchableOpacity>
                        );
                      }
                      if (k === 'del') {
                        return (
                          <TouchableOpacity
                            key="del"
                            activeOpacity={0.65}
                            onPress={handleBackspace}
                            style={[styles.keyBtn, dimStyle, styles.keyGhostBtn]}
                            accessibilityRole="button"
                            accessibilityLabel="Delete"
                          >
                            <Text style={styles.backspaceText}>⌫</Text>
                          </TouchableOpacity>
                        );
                      }
                      return (
                        <TouchableOpacity
                          key={k}
                          activeOpacity={0.65}
                          onPress={() => handleKeyPress(k)}
                          disabled={lockoutSeconds > 0 || bioChecking}
                          style={[
                            styles.keyBtn,
                            dimStyle,
                            lockoutSeconds > 0 && { opacity: 0.4 },
                          ]}
                        >
                          <Text
                            style={[
                              styles.keyText,
                              { fontSize: responsive.isSmallPhone ? 22 : 25 },
                            ]}
                          >
                            {k}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.floatingVaultSection,
                {
                  paddingVertical: responsive.isSmallPhone ? 14 : 18,
                  paddingHorizontal: responsive.isSmallPhone ? 14 : 18,
                },
              ]}
            >
              {/* Luminous Biometric Crest with Soft Pulse Halo (No black box) */}
              <View style={styles.bioHaloStage}>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.bioPulseRing,
                    {
                      transform: [
                        {
                          scale: bioPulseAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.96, 1.28],
                          }),
                        },
                      ],
                      opacity: bioPulseAnim.interpolate({
                        inputRange: [0, 0.5, 1],
                        outputRange: [bioChecking ? 0.55 : 0.25, bioChecking ? 0.72 : 0.42, 0.08],
                      }),
                    },
                  ]}
                />
                <View style={styles.bioEmblem}>
                  {canUseBiometrics ? (
                    renderBiometricVector(32, '#FFFFFF')
                  ) : (
                    <GlassPadlockIcon size={28} color="#FFFFFF" coreColor="#0F172A" />
                  )}
                </View>
              </View>

              <View style={styles.securityEyebrowPill}>
                <View style={styles.securityDot} />
                <Text style={styles.securityEyebrowText}>
                  {canUseBiometrics ? `${biometricLabel.toUpperCase()} PROTECTED` : 'SECURED ACCESS'}
                </Text>
              </View>

              <Text style={[styles.titleText, { fontSize: responsive.ms(25) }]}>
                App Locked
              </Text>
              <Text
                style={[
                  styles.bioSubtitle,
                  { fontSize: responsive.ms(13) },
                  errorMessage ? styles.feedbackErrorText : null,
                ]}
              >
                {errorMessage ||
                  statusMessage ||
                  (canUseBiometrics
                    ? `Verify ${biometricLabel} to continue`
                    : 'Authenticate to continue')}
              </Text>

              <View style={styles.actionsColumn}>
                {canUseBiometrics && (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={handleBiometricUnlock}
                    disabled={bioChecking}
                    style={styles.primaryButton}
                    accessibilityRole="button"
                    accessibilityLabel={`Unlock with ${biometricLabel}`}
                  >
                    {bioChecking ? (
                      <ActivityIndicator size="small" color="#0F172A" />
                    ) : (
                      renderBiometricVector(17, '#0F172A')
                    )}
                    <Text style={styles.primaryButtonText}>
                      {bioChecking ? `Verifying ${biometricLabel}…` : `Unlock with ${biometricLabel}`}
                    </Text>
                  </TouchableOpacity>
                )}

                {hasPin && (
                  <TouchableOpacity
                    activeOpacity={0.82}
                    onPress={() => {
                      clearRetryTimer();
                      userSwitchedToPinRef.current = true;
                      setStatusMessage(null);
                      setErrorMessage(null);
                      setShowPinPad(true);
                    }}
                    style={styles.secondaryButton}
                    accessibilityRole="button"
                    accessibilityLabel="Use App PIN"
                  >
                    <Text style={styles.secondaryButtonText}>Use App PIN</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
        </Animated.View>

        {/* Minimal Footer Links */}
        <Animated.View style={[styles.footerRow, { opacity: fadeAnim }]}>
          {hasPin && (
            <TouchableOpacity
              onPress={handleForgotPin}
              activeOpacity={0.75}
              style={styles.footerBtn}
            >
              <Text style={styles.footerLinkAccent}>Forgot PIN?</Text>
            </TouchableOpacity>
          )}

          {hasPin && <View style={styles.footerDivider} />}

          <TouchableOpacity
            onPress={() =>
              Alert.alert(
                'Sign Out of Account?',
                'Signing out will return you to the login screen and require your password to re-enter.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Sign Out',
                    style: 'destructive',
                    onPress: () => logout('Signed out from App Lock'),
                  },
                ]
              )
            }
            activeOpacity={0.75}
            style={styles.footerBtn}
          >
            <Text style={styles.footerLinkMuted}>Switch Account</Text>
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>

      {/* Post-Biometric Backup PIN Prompt */}
      {user?.id && (
        <AshirwadPinModal
          visible={showSetupBackupPinModal}
          mode="create"
          userId={user.id}
          title="Create Backup 4-Digit PIN"
          subtitle={`Set a fallback App Lock PIN so you can still unlock if ${biometricLabel} isn't available.`}
          onSuccess={async () => {
            await refreshAppLockConfig();
            setShowSetupBackupPinModal(false);
            unlockApp();
          }}
          onCancel={() => {
            setShowSetupBackupPinModal(false);
            unlockApp();
          }}
        />
      )}

      {/* Forgot PIN: Verify Account Password Modal */}
      <Modal
        visible={showForgotPasswordModal}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => {
          if (!verifyingPassword) setShowForgotPasswordModal(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.fpBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View
            style={[
              styles.fpCard,
              {
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderColor: isDark ? 'rgba(255,255,255,0.16)' : '#e2e8f0',
              },
            ]}
          >
            <View style={styles.fpIconBadge}>
              <GlassPadlockIcon size={22} color="#ff671f" coreColor={isDark ? '#0f172a' : '#ffffff'} />
            </View>
            <Text style={[styles.fpTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
              Forgot App Lock PIN?
            </Text>
            <Text style={[styles.fpSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Enter your registered account password to verify your identity and set a new 4-digit PIN.
            </Text>

            <View
              style={[
                styles.fpInputWrap,
                {
                  backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                  borderColor: forgotPasswordError
                    ? '#ef4444'
                    : isDark
                    ? '#334155'
                    : '#cbd5e1',
                },
              ]}
            >
              <TextInput
                style={[styles.fpInput, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                placeholder="Enter account password"
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                secureTextEntry={!showForgotPasswordText}
                autoCapitalize="none"
                autoCorrect={false}
                value={forgotPasswordInput}
                onChangeText={(txt) => {
                  setForgotPasswordInput(txt);
                  if (forgotPasswordError) setForgotPasswordError(null);
                }}
                editable={!verifyingPassword}
                returnKeyType="done"
                onSubmitEditing={handleVerifyPasswordForPinReset}
              />
              <TouchableOpacity
                onPress={() => setShowForgotPasswordText((prev) => !prev)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.fpToggleText}>
                  {showForgotPasswordText ? 'Hide' : 'Show'}
                </Text>
              </TouchableOpacity>
            </View>

            {forgotPasswordError ? (
              <Text style={styles.fpErrorText}>⚠️ {forgotPasswordError}</Text>
            ) : null}

            <TouchableOpacity
              style={[styles.fpPrimaryBtn, verifyingPassword && { opacity: 0.7 }]}
              activeOpacity={0.85}
              onPress={handleVerifyPasswordForPinReset}
              disabled={verifyingPassword}
            >
              {verifyingPassword ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.fpPrimaryBtnText}>Verify Password & Reset PIN</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.fpCancelBtn}
              activeOpacity={0.75}
              disabled={verifyingPassword}
              onPress={() => {
                setShowForgotPasswordModal(false);
                setForgotPasswordInput('');
                setForgotPasswordError(null);
              }}
            >
              <Text style={[styles.fpCancelBtnText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Set New 4-Digit PIN After Account Password Verified */}
      {user?.id && (
        <AshirwadPinModal
          visible={showResetNewPinModal}
          mode="create"
          userId={user.id}
          title="Set New 4-Digit PIN"
          subtitle="Password verified! Enter and confirm your new App Lock PIN."
          onSuccess={async () => {
            await AppLockService.resetFailedAttempts(user.id);
            await refreshAppLockConfig();
            setShowResetNewPinModal(false);
            setShowPinPad(false);
            setPin('');
            setErrorMessage(null);
            Alert.alert('PIN Updated ✓', 'Your new 4-digit App Lock PIN has been saved.');
            unlockApp();
          }}
          onCancel={() => {
            setShowResetNewPinModal(false);
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99990,
    backgroundColor: '#070A14',
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'android' ? 40 : 12,
    paddingBottom: Platform.OS === 'ios' ? 16 : 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: 999,
    paddingVertical: 5,
    paddingLeft: 6,
    paddingRight: 14,
  },
  logoFrame: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  brandLogo: {
    width: 24,
    height: 24,
  },
  brandName: {
    fontSize: 12,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1.3,
    lineHeight: 14,
  },
  brandSub: {
    fontSize: 8,
    fontWeight: '700',
    color: '#FDE68A',
    letterSpacing: 1.6,
    lineHeight: 10,
  },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  lockPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.9,
  },
  mainSection: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 14,
  },
  floatingVaultSection: {
    width: '100%',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  bioHaloStage: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    position: 'relative',
  },
  bioPulseRing: {
    position: 'absolute',
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.72)',
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
  },
  securityEyebrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.26)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 4,
    marginBottom: 10,
  },
  securityDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  securityEyebrowText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
  bioEmblem: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1.4,
    borderColor: 'rgba(255, 255, 255, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
  titleText: {
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.5,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  bioSubtitle: {
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.88)',
    textAlign: 'center',
    marginTop: 5,
    marginBottom: 20,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  feedbackText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.92)',
    textAlign: 'center',
    marginTop: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  feedbackErrorText: {
    color: '#FCA5A5',
  },
  actionsColumn: {
    width: '84%',
    maxWidth: 270,
    gap: 10,
  },
  primaryButton: {
    height: 46,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 5,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.2,
  },
  secondaryButton: {
    height: 42,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: 14,
    marginBottom: 18,
  },
  pinDot: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1.6,
    borderColor: 'rgba(255, 255, 255, 0.48)',
    backgroundColor: 'transparent',
  },
  pinDotFilled: {
    backgroundColor: '#FF671F',
    borderColor: '#FF671F',
    transform: [{ scale: 1.15 }],
  },
  pinDotError: {
    backgroundColor: '#EF4444',
    borderColor: '#EF4444',
  },
  keypad: {
    alignItems: 'center',
  },
  keyRow: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  keyBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.30)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyGhostBtn: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  keyText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  backspaceText: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingTop: 2,
  },
  footerBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  footerDivider: {
    width: 1,
    height: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
  },
  footerLinkAccent: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  footerLinkMuted: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.72)',
  },
  fpBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 9, 20, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  fpCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  fpIconBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 103, 31, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 103, 31, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  fpTitle: {
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 6,
  },
  fpSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 16,
  },
  fpInputWrap: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 8,
  },
  fpInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  fpToggleText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ff671f',
    marginLeft: 10,
  },
  fpErrorText: {
    width: '100%',
    fontSize: 11.5,
    fontWeight: '700',
    color: '#ef4444',
    marginBottom: 10,
  },
  fpPrimaryBtn: {
    width: '100%',
    backgroundColor: '#ff671f',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  fpPrimaryBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  fpCancelBtn: {
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  fpCancelBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
