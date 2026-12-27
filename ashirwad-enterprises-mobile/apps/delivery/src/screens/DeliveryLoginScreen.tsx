import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Modal,
  Animated,
  Easing,
  Dimensions,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { deliveryApi } from '@ashirwad/api';
import { safeStore } from '@ashirwad/auth';
import { useFestivalTheme } from '../context/FestivalThemeContext';

const SAVED_CREDENTIALS_KEY = 'ashirwad_delivery_saved_credentials_v1';

interface SavedCredentials {
  email: string;
  password: string;
  name?: string;
  partnerCode?: string;
  savedAt?: string;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const COLORS = {
  brand: '#2563EB',
  brandDark: '#FFF9F2',
  brandBright: '#FF5C77',
  brandSoft: '#FFF1F2',
  gold: '#F59E0B',
  amber: '#F59E0B',
  emerald: '#059669',
  emeraldBright: '#10B981',
  emeraldSoft: '#ECFDF5',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  bg: '#FDF4F5',
  surface: '#FFFFFF',
  surfaceSubtle: '#FFFDFB',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  textMuted: '#94A3B8',
  border: '#F0E6DE',
};

// Reusable smooth animated Delivery Truck graphic
const DeliveryVehicle: React.FC<{
  wheelSpin: Animated.AnimatedInterpolation<string>;
  bounceY: Animated.Value;
  scale?: number;
}> = ({ wheelSpin, bounceY, scale = 1 }) => {
  return (
    <Animated.View
      style={[
        vehicleStyles.wrap,
        {
          transform: [{ translateY: bounceY }, { scale }],
        },
      ]}
    >
      {/* Headlight glow beam */}
      <View style={vehicleStyles.headlightBeam} />

      {/* Speed lines behind truck */}
      <View style={vehicleStyles.speedLines}>
        <View style={[vehicleStyles.speedLine, { width: 16, opacity: 0.7 }]} />
        <View style={[vehicleStyles.speedLine, { width: 24, opacity: 0.45, marginLeft: -6 }]} />
        <View style={[vehicleStyles.speedLine, { width: 12, opacity: 0.6 }]} />
      </View>

      {/* Truck body */}
      <View style={vehicleStyles.bodyRow}>
        {/* Cargo Box */}
        <View style={vehicleStyles.cargoBox}>
          <View style={vehicleStyles.cargoStripe} />
          <Text style={vehicleStyles.cargoBrand}>AE</Text>
          <Text style={vehicleStyles.cargoTag}>EXPRESS</Text>
        </View>

        {/* Cab */}
        <View style={vehicleStyles.cab}>
          <View style={vehicleStyles.window} />
          <View style={vehicleStyles.headlight} />
          <View style={vehicleStyles.bumper} />
        </View>
      </View>

      {/* Wheels */}
      <View style={vehicleStyles.wheelsRow}>
        <Animated.View style={[vehicleStyles.wheel, { transform: [{ rotate: wheelSpin }] }]}>
          <View style={vehicleStyles.wheelSpoke} />
        </Animated.View>
        <Animated.View style={[vehicleStyles.wheel, { transform: [{ rotate: wheelSpin }] }]}>
          <View style={vehicleStyles.wheelSpoke} />
        </Animated.View>
      </View>
    </Animated.View>
  );
};

const vehicleStyles = StyleSheet.create({
  wrap: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    position: 'relative',
  },
  headlightBeam: {
    position: 'absolute',
    right: -34,
    bottom: 10,
    width: 36,
    height: 16,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
  },
  speedLines: {
    position: 'absolute',
    left: -28,
    top: 10,
    gap: 5,
  },
  speedLine: {
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FF5C77',
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  cargoBox: {
    width: 56,
    height: 36,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 7,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  cargoStripe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: '#FF5C77',
  },
  cargoBrand: {
    fontSize: 13,
    fontWeight: '900',
    color: '#2563EB',
    letterSpacing: 0.6,
    marginTop: 4,
  },
  cargoTag: {
    fontSize: 5.5,
    fontWeight: '800',
    color: '#E11D48',
    letterSpacing: 0.8,
    marginTop: -1,
  },
  cab: {
    width: 26,
    height: 27,
    backgroundColor: '#2563EB',
    borderTopRightRadius: 9,
    borderBottomRightRadius: 4,
    marginLeft: 2,
    paddingTop: 5,
    paddingLeft: 4,
    position: 'relative',
  },
  window: {
    width: 14,
    height: 10,
    borderRadius: 2.5,
    borderTopRightRadius: 6,
    backgroundColor: '#DBEAFE',
  },
  headlight: {
    position: 'absolute',
    right: 0,
    bottom: 6,
    width: 4,
    height: 6,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  bumper: {
    position: 'absolute',
    right: -2,
    bottom: 1,
    width: 6,
    height: 3.5,
    borderRadius: 1.5,
    backgroundColor: '#1C1917',
  },
  wheelsRow: {
    flexDirection: 'row',
    width: 82,
    justifyContent: 'space-between',
    paddingLeft: 10,
    paddingRight: 7,
    marginTop: -6,
  },
  wheel: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: '#1C1917',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelSpoke: {
    width: 5,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FDE68A',
  },
});

export const DeliveryLoginScreen: React.FC<{
  onLoginSuccess: (partner: any) => void;
}> = ({ onLoginSuccess }) => {
  const ft = useFestivalTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberCredentials, setRememberCredentials] = useState(true);
  const [savedCreds, setSavedCreds] = useState<SavedCredentials | null>(null);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load saved login credentials from encrypted device storage on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const raw = await safeStore.getItemAsync(SAVED_CREDENTIALS_KEY);
        if (!raw || !mounted) return;
        const parsed = JSON.parse(raw) as SavedCredentials;
        if (parsed?.email && parsed?.password) {
          setSavedCreds(parsed);
          setEmail(parsed.email);
          setPassword(parsed.password);
          setRememberCredentials(true);
        }
      } catch {}
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Forgot Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotStatus, setForgotStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Post-login animated transition state
  const [launchingPartner, setLaunchingPartner] = useState<any | null>(null);
  const launchProgress = useRef(new Animated.Value(0)).current;
  const launchTruckX = useRef(new Animated.Value(-110)).current;
  const launchFade = useRef(new Animated.Value(0)).current;
  const launchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Continuous ambient animations
  const cardFade = useRef(new Animated.Value(0)).current;
  const cardSlideY = useRef(new Animated.Value(28)).current;
  const roadScroll = useRef(new Animated.Value(0)).current;
  const cityScroll = useRef(new Animated.Value(0)).current;
  const truckBounce = useRef(new Animated.Value(0)).current;
  const wheelRotate = useRef(new Animated.Value(0)).current;
  const pulseDot = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Card entrance
    Animated.parallel([
      Animated.timing(cardFade, {
        toValue: 1,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(cardSlideY, {
        toValue: 0,
        friction: 8,
        tension: 45,
        useNativeDriver: true,
      }),
    ]).start();

    // Continuous road scroll
    const roadLoop = Animated.loop(
      Animated.timing(roadScroll, {
        toValue: -64,
        duration: 520,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    // Subtle skyline parallax scroll
    const cityLoop = Animated.loop(
      Animated.timing(cityScroll, {
        toValue: -180,
        duration: 6000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    // Gentle suspension bounce
    const bounceLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(truckBounce, {
          toValue: -2.2,
          duration: 240,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(truckBounce, {
          toValue: 0.6,
          duration: 240,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    // Spinning wheels
    const wheelLoop = Animated.loop(
      Animated.timing(wheelRotate, {
        toValue: 1,
        duration: 650,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    // Live status dot pulse
    const dotLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseDot, {
          toValue: 1.45,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulseDot, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );

    roadLoop.start();
    cityLoop.start();
    bounceLoop.start();
    wheelLoop.start();
    dotLoop.start();

    return () => {
      roadLoop.stop();
      cityLoop.stop();
      bounceLoop.stop();
      wheelLoop.stop();
      dotLoop.stop();
      if (launchTimerRef.current) clearTimeout(launchTimerRef.current);
    };
  }, [cardFade, cardSlideY, roadScroll, cityScroll, truckBounce, wheelRotate, pulseDot]);

  const wheelSpin = wheelRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const triggerLaunchAnimation = (partner: any) => {
    setLaunchingPartner(partner);
    launchFade.setValue(0);
    launchProgress.setValue(0);
    launchTruckX.setValue(-120);

    Animated.timing(launchFade, {
      toValue: 1,
      duration: 260,
      useNativeDriver: true,
    }).start();

    // Smooth continuous truck sweep across screen
    Animated.loop(
      Animated.timing(launchTruckX, {
        toValue: SCREEN_WIDTH + 40,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    ).start();

    // Progress bar fill (width via scaleX for native driver)
    Animated.timing(launchProgress, {
      toValue: 1,
      duration: 1550,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    launchTimerRef.current = setTimeout(() => {
      onLoginSuccess(partner);
    }, 1650);
  };

  const performLogin = async (loginEmail: string, loginPassword: string, shouldSave: boolean) => {
    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanPassword = loginPassword.trim();
    if (!cleanEmail) {
      setError('Please enter your registered email address.');
      return;
    }
    if (!cleanPassword) {
      setError('Please enter your password.');
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const res = await deliveryApi.login(cleanEmail, cleanPassword);
      if (res.success && res.deliveryPartner) {
        if (shouldSave) {
          const payload: SavedCredentials = {
            email: cleanEmail,
            password: cleanPassword,
            name: res.deliveryPartner.name,
            partnerCode: res.deliveryPartner.delivery_partner_id,
            savedAt: new Date().toISOString(),
          };
          safeStore.setItemAsync(SAVED_CREDENTIALS_KEY, JSON.stringify(payload)).catch(() => {});
          setSavedCreds(payload);
        } else {
          safeStore.deleteItemAsync(SAVED_CREDENTIALS_KEY).catch(() => {});
          setSavedCreds(null);
        }
        setLoading(false);
        triggerLaunchAnimation(res.deliveryPartner);
        return;
      } else {
        setError(res.error || 'Login failed. Please verify your credentials.');
      }
    } catch (err: any) {
      setError(err?.message || 'Network connection failed. Please check internet.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = () => {
    performLogin(email, password, rememberCredentials);
  };

  const handleQuickLogin = () => {
    if (!savedCreds) return;
    setEmail(savedCreds.email);
    setPassword(savedCreds.password);
    performLogin(savedCreds.email, savedCreds.password, true);
  };

  const handleForgetSaved = async () => {
    try {
      await safeStore.deleteItemAsync(SAVED_CREDENTIALS_KEY);
    } catch {}
    setSavedCreds(null);
    setEmail('');
    setPassword('');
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
    } catch {
      setForgotStatus({ type: 'error', message: 'Server connection failed.' });
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: ft.bg }]}>
      <SafeAreaView style={[styles.topSafe, { backgroundColor: ft.bg }]} />
      <StatusBar barStyle="dark-content" backgroundColor={ft.bg} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* ==================== DEEP SAFFRON ANIMATED HERO ==================== */}
          <View style={[styles.hero, { backgroundColor: ft.heroBg, borderBottomColor: ft.border }]}>
            {/* Decorative soft ambient circles */}
            <View style={styles.orbTopRight} />
            <View style={styles.orbLeft} />

            {/* Brand Badge */}
            <View style={styles.brandBadgeRow}>
              <View style={styles.portalPill}>
                <Animated.View
                  style={[styles.liveDot, { transform: [{ scale: pulseDot }] }]}
                />
                <Text style={styles.portalPillText}>DELIVERY PARTNER PORTAL</Text>
              </View>
            </View>

            {/* Brand Identity */}
            <Text style={styles.brandTitle}>Ashirwad Go</Text>
            <Text style={styles.brandSub}>
              Ashirwad Enterprises • Live Dispatch • Smart Routes
            </Text>

            {/* Live Moving Vehicle Highway Scene */}
            <View style={styles.sceneBox}>
              {/* Moving skyline silhouette */}
              <Animated.View
                style={[
                  styles.cityRow,
                  { transform: [{ translateX: cityScroll }] },
                ]}
              >
                {[0, 1, 2].map((setIdx) => (
                  <View key={setIdx} style={styles.citySegment}>
                    <View style={[styles.building, { height: 22, width: 18 }]} />
                    <View style={[styles.building, { height: 34, width: 22 }]} />
                    <View style={[styles.building, { height: 18, width: 14 }]} />
                    <View style={[styles.building, { height: 28, width: 20 }]} />
                    <View style={[styles.building, { height: 38, width: 24 }]} />
                    <View style={[styles.building, { height: 20, width: 16 }]} />
                    <View style={[styles.building, { height: 26, width: 20 }]} />
                  </View>
                ))}
              </Animated.View>

              {/* Moving Delivery Truck */}
              <View style={styles.vehicleAnchor}>
                <DeliveryVehicle wheelSpin={wheelSpin} bounceY={truckBounce} scale={0.96} />
              </View>

              {/* Highway Surface & Animated Road Dashes */}
              <View style={styles.roadSurface}>
                <Animated.View
                  style={[
                    styles.roadDashesRow,
                    { transform: [{ translateX: roadScroll }] },
                  ]}
                >
                  {Array.from({ length: 14 }).map((_, idx) => (
                    <View key={idx} style={styles.roadDash} />
                  ))}
                </Animated.View>
              </View>
            </View>
          </View>

          {/* ==================== LOGIN FORM CARD ==================== */}
          <Animated.View
            style={[
              styles.formCard,
              {
                opacity: cardFade,
                transform: [{ translateY: cardSlideY }],
              },
            ]}
          >
            <Text style={styles.welcomeHeading}>Welcome Back</Text>
            <Text style={styles.welcomeSub}>
              Sign in with your partner credentials to start deliveries
            </Text>

            {/* Saved Account One-Tap Fast Login Card */}
            {savedCreds && (
              <View style={styles.savedCard}>
                <View style={styles.savedAvatar}>
                  <Text style={styles.savedAvatarText}>
                    {(savedCreds.name || savedCreds.email || 'P').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.savedInfo}>
                  <Text style={styles.savedLabel}>SAVED ACCOUNT</Text>
                  <Text style={styles.savedName} numberOfLines={1}>
                    {savedCreds.name || savedCreds.email.split('@')[0]}
                  </Text>
                  <Text style={styles.savedEmail} numberOfLines={1}>
                    {savedCreds.email}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.quickBtn}
                  onPress={handleQuickLogin}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  <Ionicons name="flash" size={13} color="#FFFFFF" />
                  <Text style={styles.quickBtnText}>Login</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.forgetBtn}
                  onPress={handleForgetSaved}
                  disabled={loading}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
            )}

            {error && (
              <View style={styles.errorAlert}>
                <Ionicons name="alert-circle" size={17} color={COLORS.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Email Input */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Email Address</Text>
              <View
                style={[
                  styles.inputWrap,
                  focusedField === 'email' && styles.inputWrapFocused,
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={focusedField === 'email' ? COLORS.brandBright : COLORS.textMuted}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="partner@example.com"
                  placeholderTextColor={COLORS.textMuted}
                  value={email}
                  onChangeText={(t) => {
                    setEmail(t);
                    setError(null);
                  }}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                />
              </View>
            </View>

            {/* Password Input */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Password</Text>
                <TouchableOpacity
                  onPress={() => {
                    setForgotEmail(email);
                    setForgotStatus(null);
                    setShowForgotModal(true);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.forgotLink}>Forgot password?</Text>
                </TouchableOpacity>
              </View>
              <View
                style={[
                  styles.inputWrap,
                  focusedField === 'password' && styles.inputWrapFocused,
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={focusedField === 'password' ? COLORS.brandBright : COLORS.textMuted}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter your password"
                  placeholderTextColor={COLORS.textMuted}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={(t) => {
                    setPassword(t);
                    setError(null);
                  }}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                    size={19}
                    color={COLORS.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Save Credentials Locally Toggle */}
            <TouchableOpacity
              style={styles.rememberRow}
              activeOpacity={0.75}
              onPress={() => setRememberCredentials((v) => !v)}
            >
              <View
                style={[
                  styles.rememberCheck,
                  rememberCredentials && styles.rememberCheckActive,
                ]}
              >
                {rememberCredentials && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
              </View>
              <Text style={styles.rememberText}>Save login on this device for fast sign-in</Text>
            </TouchableOpacity>

            {/* Primary Sign In Button */}
            <TouchableOpacity
              style={[styles.loginBtn, loading && styles.loginBtnDisabled]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <View style={styles.btnInner}>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text style={styles.loginBtnText}>Verifying Credentials...</Text>
                </View>
              ) : (
                <View style={styles.btnInner}>
                  <Text style={styles.loginBtnText}>Sign In to Dashboard</Text>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </View>
              )}
            </TouchableOpacity>

            {/* Security & Capability Footer */}
            <View style={styles.trustRow}>
              <View style={styles.trustItem}>
                <Ionicons name="shield-checkmark-outline" size={13} color={COLORS.emerald} />
                <Text style={styles.trustText}>Secured</Text>
              </View>
              <View style={styles.trustDot} />
              <View style={styles.trustItem}>
                <Ionicons name="location-outline" size={13} color={COLORS.brandBright} />
                <Text style={styles.trustText}>GPS Ready</Text>
              </View>
              <View style={styles.trustDot} />
              <View style={styles.trustItem}>
                <Ionicons name="flash-outline" size={13} color={COLORS.amber} />
                <Text style={styles.trustText}>Live Dispatch</Text>
              </View>
            </View>
          </Animated.View>

          <Text style={styles.copyrightText}>
            © {new Date().getFullYear()} Ashirwad Enterprises • Patna Central Depot
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ==================== FORGOT PASSWORD MODAL ==================== */}
      <Modal
        visible={showForgotModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowForgotModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalIconBox}>
                <Ionicons name="key-outline" size={20} color={COLORS.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Reset Password</Text>
                <Text style={styles.modalDesc}>
                  We'll email a secure reset link to your registered partner address.
                </Text>
              </View>
            </View>

            {forgotStatus && (
              <View
                style={[
                  styles.statusAlert,
                  forgotStatus.type === 'success' ? styles.statusSuccess : styles.statusError,
                ]}
              >
                <Ionicons
                  name={forgotStatus.type === 'success' ? 'checkmark-circle' : 'alert-circle'}
                  size={16}
                  color={forgotStatus.type === 'success' ? COLORS.emerald : COLORS.danger}
                />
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

            <View style={styles.inputWrap}>
              <Ionicons name="mail-outline" size={18} color={COLORS.textMuted} />
              <TextInput
                style={styles.textInput}
                placeholder="your-email@example.com"
                placeholderTextColor={COLORS.textMuted}
                value={forgotEmail}
                onChangeText={setForgotEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => {
                  setShowForgotModal(false);
                  setForgotStatus(null);
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSubmitBtn}
                onPress={handleForgotPassword}
                disabled={forgotLoading}
              >
                {forgotLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalSubmitText}>Send Reset Link</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ==================== POST-LOGIN MOVING VEHICLE LAUNCH OVERLAY ==================== */}
      {launchingPartner && (
        <Animated.View style={[styles.launchOverlay, { opacity: launchFade }]}>
          <View style={styles.launchContent}>
            <View style={styles.launchBadge}>
              <Ionicons name="checkmark-circle" size={16} color="#059669" />
              <Text style={styles.launchBadgeText}>AUTHENTICATED</Text>
            </View>

            <Text style={styles.launchTitle}>
              Welcome, {launchingPartner?.name || 'Partner'}!
            </Text>
            <Text style={styles.launchSub}>Launching your live delivery console...</Text>

            {/* Full-width moving express highway */}
            <View style={styles.launchHighway}>
              <Animated.View
                style={[
                  styles.launchTruckWrap,
                  { transform: [{ translateX: launchTruckX }] },
                ]}
              >
                <DeliveryVehicle wheelSpin={wheelSpin} bounceY={truckBounce} scale={1.18} />
              </Animated.View>

              <View style={styles.launchRoad}>
                <Animated.View
                  style={[
                    styles.roadDashesRow,
                    { transform: [{ translateX: roadScroll }] },
                  ]}
                >
                  {Array.from({ length: 16 }).map((_, idx) => (
                    <View key={idx} style={styles.launchRoadDash} />
                  ))}
                </Animated.View>
              </View>
            </View>

            {/* Smooth Launch Progress Bar */}
            <View style={styles.launchTrack}>
              <Animated.View
                style={[
                  styles.launchFill,
                  {
                    transform: [
                      {
                        scaleX: launchProgress,
                      },
                    ],
                  },
                ]}
              />
            </View>
            <Text style={styles.launchHint}>Syncing routes & live dispatch queue</Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topSafe: {
    flex: 0,
    backgroundColor: COLORS.bg,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 28,
  },
  // ==================== LIGHT AIRY HERO ====================
  hero: {
    backgroundColor: '#FFF9F2',
    paddingTop: Platform.OS === 'ios' ? 20 : 28,
    paddingHorizontal: 20,
    paddingBottom: 38,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    borderBottomWidth: 1,
    borderBottomColor: '#F3E5D8',
    overflow: 'hidden',
    position: 'relative',
  },
  orbTopRight: {
    position: 'absolute',
    top: -40,
    right: -35,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 92, 119, 0.1)',
  },
  orbLeft: {
    position: 'absolute',
    top: 40,
    left: -50,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
  },
  brandBadgeRow: {
    alignItems: 'center',
    marginBottom: 12,
  },
  portalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    paddingVertical: 5,
    paddingHorizontal: 13,
    borderRadius: 999,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#E11D48',
  },
  portalPillText: {
    color: '#BE123C',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  brandSub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 20,
  },
  // ==================== HIGHWAY SCENE ====================
  sceneBox: {
    height: 104,
    backgroundColor: '#FFF4E8',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F3E1CE',
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'flex-end',
  },
  cityRow: {
    position: 'absolute',
    bottom: 22,
    left: 0,
    flexDirection: 'row',
  },
  citySegment: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingRight: 8,
    width: 180,
  },
  building: {
    backgroundColor: 'rgba(255, 92, 119, 0.14)',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  vehicleAnchor: {
    alignItems: 'center',
    marginBottom: 12,
    zIndex: 3,
  },
  roadSurface: {
    height: 22,
    width: '100%',
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  roadDashesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
    paddingLeft: 10,
  },
  roadDash: {
    width: 36,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  // ==================== FORM CARD ====================
  formCard: {
    backgroundColor: COLORS.surface,
    marginHorizontal: 18,
    marginTop: -24,
    borderRadius: 26,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#7C2D12',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 22,
    elevation: 6,
  },
  welcomeHeading: {
    fontSize: 21,
    fontWeight: '900',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  welcomeSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 3,
    marginBottom: 18,
    lineHeight: 18,
  },
  errorAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  errorText: {
    flex: 1,
    color: '#991B1B',
    fontSize: 12.5,
    fontWeight: '700',
  },
  fieldGroup: {
    marginBottom: 16,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 7,
  },
  forgotLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.brandBright,
    marginBottom: 7,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
  },
  inputWrapFocused: {
    borderColor: COLORS.brandBright,
    backgroundColor: COLORS.brandSoft,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  eyeBtn: {
    padding: 4,
  },
  loginBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: 15,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: COLORS.brand,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 4,
  },
  loginBtnDisabled: {
    opacity: 0.72,
  },
  btnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F3EDE3',
  },
  trustItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trustText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  trustDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: COLORS.textMuted,
  },
  copyrightText: {
    textAlign: 'center',
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 22,
  },
  // ==================== FORGOT MODAL ====================
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  modalIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.textPrimary,
  },
  modalDesc: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 17,
    marginTop: 2,
  },
  statusAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 11,
    marginBottom: 12,
  },
  statusSuccess: {
    backgroundColor: COLORS.emeraldSoft,
  },
  statusError: {
    backgroundColor: COLORS.dangerSoft,
  },
  statusSuccessText: {
    flex: 1,
    color: '#065F46',
    fontSize: 12.5,
    fontWeight: '600',
  },
  statusErrorText: {
    flex: 1,
    color: '#991B1B',
    fontSize: 12.5,
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modalSubmitBtn: {
    flex: 1.5,
    backgroundColor: COLORS.brand,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalSubmitText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  // ==================== POST-LOGIN LAUNCH OVERLAY (LIGHT FESTIVE) ====================
  launchOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFF9F2',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 99,
  },
  launchContent: {
    width: '100%',
    alignItems: 'center',
  },
  launchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    marginBottom: 14,
  },
  launchBadgeText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  launchTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.4,
    paddingHorizontal: 20,
    textAlign: 'center',
  },
  launchSub: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 6,
    marginBottom: 34,
  },
  launchHighway: {
    width: '100%',
    height: 92,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 28,
  },
  launchTruckWrap: {
    position: 'absolute',
    bottom: 22,
    left: 0,
    zIndex: 3,
  },
  launchRoad: {
    height: 22,
    width: '100%',
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  launchRoadDash: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  launchTrack: {
    width: SCREEN_WIDTH - 72,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  launchFill: {
    width: '100%',
    height: '100%',
    backgroundColor: '#2563EB',
    borderRadius: 3,
    transformOrigin: 'left',
  },
  launchHint: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
  },
  savedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF9F2',
    borderWidth: 1,
    borderColor: '#F0E6DE',
    borderRadius: 16,
    padding: 10,
    marginTop: 14,
    marginBottom: 4,
    gap: 10,
  },
  savedAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFF1F2',
    borderWidth: 1.5,
    borderColor: '#FECDD3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedAvatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#E11D48',
  },
  savedInfo: {
    flex: 1,
    minWidth: 0,
  },
  savedLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#E11D48',
    letterSpacing: 0.6,
  },
  savedName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  savedEmail: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2563EB',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  quickBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  forgetBtn: {
    padding: 4,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 14,
    marginTop: -4,
    paddingVertical: 2,
  },
  rememberCheck: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rememberCheckActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  rememberText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },
});
