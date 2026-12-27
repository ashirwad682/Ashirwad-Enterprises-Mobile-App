import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Animated,
  Alert,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Linking,
  Platform,
  BackHandler,
  AppState,
  Easing,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import * as WebBrowser from 'expo-web-browser';
import {
  useAuth,
  BiometricService,
  BiometricCapabilities,
  AppLockService,
  DEV_TEST_ACCOUNTS,
  DevTestAccount,
  safeStore,
  SECURE_KEY_REVOKED_NOTICE,
} from '@ashirwad/auth';
import { supabase, supabaseAuth, API_BASE_URL, WEBSITE_BASE_URL } from '@ashirwad/api';
import {
  LiveLocationResult,
  requestStrictDeviceGpsLocation,
  watchDeviceGpsLocation,
  getLocationPermissionState,
  clearCachedDeviceLocation,
} from '../services/liveLocationService';
import { AshirwadPolicyModal } from '../components/AshirwadPolicyModal';
import { AshirwadDevAuthModal } from '../components/AshirwadDevAuthModal';
import { AshirwadPinModal } from '../components/AshirwadPinModal';
import { AnimatedAuthBackground } from '../components/AnimatedAuthBackground';
import { AshirwadFestiveLogo } from '../components/AshirwadFestiveLogo';
import { useAndroidSystemInsets, useResponsiveLayout } from '../utils/responsive';

const processedOAuthCallbacks = new Set<string>();
const STORE_REMEMBER_PREF = 'ashirwad_remember_me_pref';
const STORE_REMEMBER_EMAIL = 'ashirwad_remembered_user_email';
let cachedMobileAuthBridgeOk = false;

WebBrowser.maybeCompleteAuthSession();

async function probeMobileAuthBridge(timeoutMs = 3000): Promise<boolean> {
  if (cachedMobileAuthBridgeOk) return true;
  try {
    let timer: any;
    const timeoutPromise = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    const fetchPromise = fetch(`${WEBSITE_BASE_URL}/mobile-auth-bridge.json?ts=${Date.now()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) return { explicitMissing: res.status === 404 };
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return { explicitMissing: false };
        return await res.json().catch(() => null);
      })
      .catch(() => null);

    const json: any = await Promise.race([fetchPromise, timeoutPromise]);
    if (timer) clearTimeout(timer);
    if (json?.mobileAuthBridge === true) {
      cachedMobileAuthBridgeOk = true;
      return true;
    }
    if (json?.explicitMissing) {
      return false;
    }
    // Live production host carries /mobile-auth; prefer the bridge over opening raw Site URL on timeout
    return true;
  } catch (_) {
    return true;
  }
}

export const LoginScreen: React.FC<{
  navigation?: any;
  initialMode?: 'login' | 'register';
  initialOAuthUrl?: string | null;
  onConsumeOAuthUrl?: () => void;
  onLoginSuccess?: () => void;
  onBackToWelcome?: () => void;
}> = ({
  navigation,
  initialMode = 'login',
  initialOAuthUrl = null,
  onConsumeOAuthUrl,
  onLoginSuccess,
  onBackToWelcome,
}) => {
  const { isDark } = useTheme();
  const { verifyCredentials, completeAuthenticatedLogin, loginUser } = useAuth();
  const androidInsets = useAndroidSystemInsets();
  const responsive = useResponsiveLayout();
  const isAndroid = Platform.OS === 'android';

  // Biometric Authentication States
  const [biometricCaps, setBiometricCaps] = useState<BiometricCapabilities | null>(null);
  const [showBiometricEnrollModal, setShowBiometricEnrollModal] = useState(false);
  const [pendingAuthData, setPendingAuthData] = useState<{
    user: any;
    token: string;
    refreshToken?: string;
    locationData: any;
  } | null>(null);
  const [biometricPromptLoading, setBiometricPromptLoading] = useState(false);
  const [biometricModalError, setBiometricModalError] = useState<string | null>(null);
  const [showPostEnrollPinModal, setShowPostEnrollPinModal] = useState(false);

  useEffect(() => {
    BiometricService.getCapabilities().then(setBiometricCaps).catch(() => {});
  }, []);

  // Mode: 'login' | 'register'
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Login Form States + Remember Me Persistence (Website Parity)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const isProcessingOAuthRef = useRef(false);
  const oauthCallbackReceivedRef = useRef(false);
  const oauthCompletedRef = useRef(false);
  const waitingExternalBrowserRef = useRef(false);
  const latestLocationRef = useRef<LiveLocationResult | null>(null);
  const processOAuthCallbackRef = useRef<((url: string, overrideLocation?: any) => Promise<void>) | null>(null);
  const passwordInputRef = useRef<TextInput>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const notice = await safeStore.getItemAsync(SECURE_KEY_REVOKED_NOTICE);
        if (active && notice) {
          setLoginError(notice);
          await safeStore.deleteItemAsync(SECURE_KEY_REVOKED_NOTICE).catch(() => {});
        }
      } catch (_) {}

      try {
        const pref = await safeStore.getItemAsync(STORE_REMEMBER_PREF);
        const shouldRemember = pref !== 'false';
        if (active) setRememberMe(shouldRemember);
        if (shouldRemember) {
          const savedEmail = await safeStore.getItemAsync(STORE_REMEMBER_EMAIL);
          if (active && savedEmail) {
            setEmail(savedEmail);
            setTimeout(() => {
              passwordInputRef.current?.focus();
            }, 260);
          }
        }
      } catch (_) {}
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleToggleRememberMe = async () => {
    const next = !rememberMe;
    setRememberMe(next);
    try {
      await safeStore.setItemAsync(STORE_REMEMBER_PREF, next ? 'true' : 'false');
      if (next && email.trim()) {
        await safeStore.setItemAsync(STORE_REMEMBER_EMAIL, email.trim().toLowerCase());
      } else if (!next) {
        await safeStore.deleteItemAsync(STORE_REMEMBER_EMAIL);
      }
    } catch (_) {}
  };

  // Focus States
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [regNameFocused, setRegNameFocused] = useState(false);
  const [regEmailFocused, setRegEmailFocused] = useState(false);
  const [regPasswordFocused, setRegPasswordFocused] = useState(false);

  // Strict Hardware GPS Location Verification States (Website Login.jsx Parity)
  const [locationStatus, setLocationStatus] = useState<'requesting' | 'granted' | 'denied'>('requesting');
  const [locationData, setLocationData] = useState<LiveLocationResult | null>(null);
  latestLocationRef.current = locationData;
  const [locationError, setLocationError] = useState<string | null>(null);
  const [canAskLocationAgain, setCanAskLocationAgain] = useState(true);
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);

  const isLocationGranted =
    locationStatus === 'granted' &&
    Boolean(locationData?.latitude && locationData?.longitude && locationData?.is_gps);

  // Forgot Password States
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'sent'>('request');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');
  const [showForgotPass, setShowForgotPass] = useState(false);
  const [showForgotConfirmPass, setShowForgotConfirmPass] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotModalError, setForgotModalError] = useState<string | null>(null);
  const [forgotModalSuccess, setForgotModalSuccess] = useState<string | null>(null);

  // Inline Login Alerts
  const [loginError, setLoginError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  // Register Form States
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regStep, setRegStep] = useState<'form' | 'otp'>('form');
  const [regOtp, setRegOtp] = useState('');
  const [regError, setRegError] = useState<string | null>(null);
  const [resendCountdown, setResendCountdown] = useState(0);

  // Policy Compliance in Registration
  const [hasReadTerms, setHasReadTerms] = useState(false);
  const [hasReadPrivacy, setHasReadPrivacy] = useState(false);
  const [agreedToPolicies, setAgreedToPolicies] = useState(false);
  const [activePolicyModal, setActivePolicyModal] = useState<'terms' | 'privacy' | null>(null);

  // Hidden QA / Dev Auth Modal (Accessible via long-press on circular brand logo only)
  const [showDevAuthModal, setShowDevAuthModal] = useState(false);

  const handleSelectDevRole = (account: DevTestAccount, autoLogin: boolean = true) => {
    const targetEmail = account.email || account.username || '';
    const targetPass = account.password || account.accessKey || '';
    setEmail(targetEmail);
    setPassword(targetPass);
    setMode('login');
    setShowDevAuthModal(false);

    if (autoLogin) {
      setTimeout(() => {
        executeDirectLogin(targetEmail, targetPass);
      }, 100);
    }
  };

  // Back Button Handling
  useEffect(() => {
    const handleBack = () => {
      if (activePolicyModal) {
        setActivePolicyModal(null);
        return true;
      }
      if (showDevAuthModal) {
        setShowDevAuthModal(false);
        return true;
      }
      if (showForgotModal) {
        setShowForgotModal(false);
        return true;
      }
      if (showBiometricEnrollModal) {
        handleSkipBiometricEnrollment();
        return true;
      }
      if (mode === 'register') {
        if (regStep === 'otp') {
          setRegStep('form');
          return true;
        }
        setMode('login');
        return true;
      }
      if (onBackToWelcome) {
        onBackToWelcome();
        return true;
      }
      return false;
    };

    const backSub = BackHandler.addEventListener('hardwareBackPress', handleBack);
    const unregister = navigation?.registerBackHandler?.(handleBack);
    return () => {
      backSub.remove();
      unregister?.();
    };
  }, [
    activePolicyModal,
    showDevAuthModal,
    showForgotModal,
    showBiometricEnrollModal,
    mode,
    regStep,
    onBackToWelcome,
    navigation,
  ]);

  const executeDirectLogin = async (loginEmail: string, loginPass: string) => {
    setLoading(true);
    setLoginError(null);
    try {
      const result = await verifyCredentials(loginEmail, loginPass, locationData);
      if (!result.success || !result.user || !result.token) {
        setLoginError(result.error || 'Failed to authenticate account.');
        setLoading(false);
        return;
      }
      await completeAuthenticatedLogin({
        user: result.user,
        token: result.token,
        authMethod: 'password_only',
        biometricType: 'none',
        locationData,
      });
      setLoading(false);
      onLoginSuccess?.();
    } catch (err: any) {
      setLoginError(err?.message || 'Login failed.');
      setLoading(false);
    }
  };

  // Entrance & Subtle Pulsing Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(16)).current;
  const haloPulseAnim = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef<ScrollView>(null);

  useEffect(() => {
    fadeAnim.setValue(0.85);
    slideAnim.setValue(8);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [mode, regStep]);

  useEffect(() => {
    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(haloPulseAnim, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(haloPulseAnim, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    haloLoop.start();
    return () => haloLoop.stop();
  }, [haloPulseAnim]);

  useEffect(() => {
    let interval: any;
    if (resendCountdown > 0) {
      interval = setInterval(() => setResendCountdown((prev) => prev - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [resendCountdown]);

  // =========================================================================
  // STRICT HARDWARE GPS LOCATION VERIFICATION (Website Login.jsx Parity)
  // =========================================================================
  const requestLocation = useCallback(async (isBackground = false, promptIfNeeded = true) => {
    if (!isBackground) {
      setLocationStatus('requesting');
      setLocationError(null);
    } else {
      setIsUpdatingLocation(true);
    }

    const res = await requestStrictDeviceGpsLocation(promptIfNeeded);
    setCanAskLocationAgain(res.canAskAgain);

    if (res.ok && res.location && res.location.is_gps) {
      setLocationData(res.location);
      setLocationStatus('granted');
      setLocationError(null);
      setIsUpdatingLocation(false);
      return res.location;
    }

    setLocationData(null);
    setLocationStatus('denied');
    setLocationError(
      res.error || 'Device location access is required to sign in.'
    );
    setIsUpdatingLocation(false);
    return null;
  }, []);

  useEffect(() => {
    let isMounted = true;

    requestLocation(false, true);

    const cleanupWatch = watchDeviceGpsLocation(
      (newLoc) => {
        if (!isMounted) return;
        if (newLoc && newLoc.latitude && newLoc.longitude && newLoc.is_gps) {
          setLocationData(newLoc);
          setLocationStatus('granted');
          setLocationError(null);
          setCanAskLocationAgain(true);
        }
      },
      () => {
        if (!isMounted) return;
        clearCachedDeviceLocation();
        setLocationData(null);
        setLocationStatus('denied');
      }
    );

    const appStateSub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'active' && isMounted) {
        const perm = await getLocationPermissionState();
        setCanAskLocationAgain(perm.canAskAgain);
        if (perm.status === 'granted') {
          requestLocation(true, false);
        } else if (perm.status === 'denied') {
          clearCachedDeviceLocation();
          setLocationData(null);
          setLocationStatus('denied');
        }
      }
    });

    return () => {
      isMounted = false;
      cleanupWatch();
      appStateSub.remove();
    };
  }, [requestLocation]);

  const handleLocationRetryPress = async () => {
    const perm = await getLocationPermissionState();
    if (perm.status === 'denied' && !perm.canAskAgain) {
      Alert.alert(
        'Enable Location in Settings',
        'Location access is disabled for Ashirwad Connect. Allow "While Using the App" in Settings to verify your device.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
        ]
      );
      return;
    }
    await requestLocation(false, true);
  };

  const resolveActiveLocation = async (): Promise<LiveLocationResult | null> => {
    if (locationData && locationData.latitude && locationData.longitude && locationData.is_gps) {
      return locationData;
    }
    const perm = await getLocationPermissionState();
    if (perm.status === 'denied' && !perm.canAskAgain) {
      await handleLocationRetryPress();
      return null;
    }
    const fresh = await requestLocation(false, true);
    return fresh;
  };

  // =========================================================================
  // LOGIN HANDLERS
  // =========================================================================
  const handleLogin = async () => {
    setLoginError(null);

    const trimmedInput = email.trim();
    const trimmedPassword = password.trim();
    const isDevAccount =
      trimmedInput.toLowerCase().endsWith('@ashirwad.local') ||
      trimmedInput.toLowerCase() === 'warehouse.test';

    let activeLoc: LiveLocationResult | null = locationData;
    if (!isLocationGranted && !isDevAccount) {
      setLoading(true);
      activeLoc = await resolveActiveLocation();
      if (!activeLoc || !activeLoc.latitude || !activeLoc.is_gps) {
        setLoading(false);
        setLoginError(
          'Accurate hardware GPS location is strictly required to sign in. Please allow location access.'
        );
        return;
      }
      setLoading(false);
    }

    if (!trimmedInput) {
      setLoginError('Please enter your registered email address or mobile number.');
      return;
    }

    let finalEmail = trimmedInput.toLowerCase();

    const isPhoneNumber = /^[0-9+]{10,13}$/.test(trimmedInput.replace(/[\s-]/g, ''));
    if (isPhoneNumber) {
      setLoading(true);
      const cleanPhone = trimmedInput.replace(/[^0-9]/g, '').slice(-10);
      try {
        const { data: phoneUser } = await supabase
          .from('users')
          .select('email')
          .eq('phone', cleanPhone)
          .maybeSingle();

        if (phoneUser?.email) {
          finalEmail = phoneUser.email.toLowerCase().trim();
        } else {
          setLoginError(
            `No account found with mobile number ${cleanPhone}. Please enter your registered email address.`
          );
          setLoading(false);
          return;
        }
      } catch (_) {}
    } else if (!isDevAccount) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(finalEmail)) {
        setLoginError('Please enter a valid email address.');
        return;
      }
    }

    if (!trimmedPassword) {
      setLoginError('Please enter your password.');
      return;
    }

    if (trimmedPassword.length < 6) {
      setLoginError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    setLoginError(null);
    try {
      const result = await verifyCredentials(finalEmail, trimmedPassword, activeLoc);
      if (!result.success || !result.user || !result.token) {
        setLoginError(result.error || 'Invalid email or password. Please try again.');
        setLoading(false);
        return;
      }

      try {
        if (rememberMe) {
          await safeStore.setItemAsync(STORE_REMEMBER_PREF, 'true');
          await safeStore.setItemAsync(STORE_REMEMBER_EMAIL, finalEmail);
        } else {
          await safeStore.setItemAsync(STORE_REMEMBER_PREF, 'false');
          await safeStore.deleteItemAsync(STORE_REMEMBER_EMAIL);
        }
      } catch (_) {}

      const { user, token, refreshToken } = result;
      const caps = biometricCaps || (await BiometricService.getCapabilities());

      if (!caps.available) {
        await completeAuthenticatedLogin({
          user,
          token,
          refreshToken,
          authMethod: 'password_only',
          biometricType: 'none',
          locationData: activeLoc,
        });
        setLoading(false);
        onLoginSuccess?.();
        return;
      }

      const isEnrolled = await BiometricService.isUserEnrolled(user.id);
      if (isEnrolled) {
        setLoading(false);
        const bioResult = await BiometricService.authenticate({
          promptMessage: `Verify your identity with ${caps.displayName}`,
        });

        if (bioResult.success) {
          setLoading(true);
          await completeAuthenticatedLogin({
            user,
            token,
            refreshToken,
            authMethod: 'password_biometric',
            biometricType: caps.biometricType,
            locationData: activeLoc,
          });
          setLoading(false);
          onLoginSuccess?.();
          return;
        } else {
          setLoginError(
            bioResult.cancelled
              ? `${caps.displayName} verification was cancelled. Please try again.`
              : `${caps.displayName} verification failed. Please try again.`
          );
          return;
        }
      } else {
        setLoading(false);
        setPendingAuthData({ user, token, refreshToken, locationData: activeLoc });
        setBiometricModalError(null);
        setShowBiometricEnrollModal(true);
        return;
      }
    } catch (err: any) {
      setLoginError(err?.message || 'An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmBiometricEnrollment = async () => {
    if (!pendingAuthData) return;
    setBiometricPromptLoading(true);
    setBiometricModalError(null);
    try {
      const caps = biometricCaps || (await BiometricService.getCapabilities());
      const bioResult = await BiometricService.authenticate({
        promptMessage: `Enable and verify with ${caps.displayName}`,
      });

      if (bioResult.success) {
        await BiometricService.setUserEnrollment(pendingAuthData.user.id, true);
        await AppLockService.setUseBiometrics(pendingAuthData.user.id, true);
        await AppLockService.setEnabled(pendingAuthData.user.id, true);
        setShowBiometricEnrollModal(false);

        const lockCfg = await AppLockService.getConfig(pendingAuthData.user.id);
        if (!lockCfg.hasPin) {
          setShowPostEnrollPinModal(true);
          return;
        }

        await completeAuthenticatedLogin({
          user: pendingAuthData.user,
          token: pendingAuthData.token,
          refreshToken: pendingAuthData.refreshToken,
          authMethod: 'password_biometric',
          biometricType: caps.biometricType,
          locationData: pendingAuthData.locationData,
        });
        setPendingAuthData(null);
        onLoginSuccess?.();
      } else {
        setBiometricModalError(
          bioResult.cancelled
            ? 'Verification was cancelled. Please try again or skip.'
            : 'Biometric verification was not recognized. Please try again or skip.'
        );
      }
    } catch (err: any) {
      setBiometricModalError(err?.message || 'Biometric authentication failed.');
    } finally {
      setBiometricPromptLoading(false);
    }
  };

  const handleSkipBiometricEnrollment = async () => {
    if (!pendingAuthData) return;
    setBiometricPromptLoading(true);
    try {
      await completeAuthenticatedLogin({
        user: pendingAuthData.user,
        token: pendingAuthData.token,
        refreshToken: pendingAuthData.refreshToken,
        authMethod: 'password_only',
        biometricType: 'none',
        locationData: pendingAuthData.locationData,
      });
      setShowBiometricEnrollModal(false);
      setPendingAuthData(null);
      onLoginSuccess?.();
    } catch (err: any) {
      setBiometricModalError(err?.message || 'Failed to complete login.');
    } finally {
      setBiometricPromptLoading(false);
    }
  };

  // =========================================================================
  // GOOGLE OAUTH HANDLER (Resilient PKCE + Website Bridge + Direct Scheme)
  // =========================================================================
  const handleGoogleSignInClick = async () => {
    if (googleLoading || isProcessingOAuthRef.current) return;

    setLoginError(null);
    setGoogleLoading(true);
    oauthCallbackReceivedRef.current = false;
    oauthCompletedRef.current = false;
    waitingExternalBrowserRef.current = false;
    for (const prevUrl of Array.from(processedOAuthCallbacks)) {
      if (!prevUrl.startsWith('code:')) {
        processedOAuthCallbacks.delete(prevUrl);
      }
    }

    try {
      let resolvedLoc = locationData;
      if (!isLocationGranted) {
        resolvedLoc = await resolveActiveLocation();
        if (!resolvedLoc || !resolvedLoc.latitude || !resolvedLoc.is_gps) {
          setLoginError(
            'Accurate device GPS location is required to sign in with Google. Please allow location access.'
          );
          setGoogleLoading(false);
          return;
        }
      }

      await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});

      const redirectUri = 'ashirwad://auth/callback';

      const { data, error } = await supabaseAuth.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUri,
          skipBrowserRedirect: true,
          queryParams: {
            prompt: 'select_account',
            access_type: 'offline',
          },
        },
      });

      if (error || !data?.url) {
        setLoginError(error?.message || 'Google authentication could not be initiated.');
        setGoogleLoading(false);
        return;
      }

      // Check whether the deployed website hosts MobileAuthBridge cleanly
      let launchUrl = data.url;
      const hasBridge = await probeMobileAuthBridge(3000);
      if (hasBridge) {
        launchUrl = `${WEBSITE_BASE_URL}/mobile-auth?redirect=${encodeURIComponent(
          redirectUri
        )}&oauth_url=${encodeURIComponent(data.url)}`;
      }

      try {
        const authResult = await WebBrowser.openAuthSessionAsync(launchUrl, redirectUri, {
          preferEphemeralSession: false,
          showInRecents: true,
        });

        if (authResult?.type === 'success' && authResult?.url) {
          await processOAuthCallbackUrl(authResult.url, resolvedLoc);
          return;
        }

        if (authResult?.type === 'cancel' || authResult?.type === 'dismiss') {
          await new Promise((r) => setTimeout(r, 650));
          if (!oauthCallbackReceivedRef.current && !isProcessingOAuthRef.current && !oauthCompletedRef.current) {
            const initialUrl = await Linking.getInitialURL().catch(() => null);
            if (initialUrl && (initialUrl.includes('code=') || initialUrl.includes('access_token='))) {
              await processOAuthCallbackUrl(initialUrl, resolvedLoc);
              return;
            }
            const { data: sessionSnap } = await supabaseAuth.auth
              .getSession()
              .catch(() => ({ data: { session: null } }));
            if (sessionSnap?.session?.user && sessionSnap?.session?.access_token) {
              await verifyAndCompleteLogin(
                sessionSnap.session.user,
                sessionSnap.session.access_token,
                resolvedLoc,
                sessionSnap.session.refresh_token
              );
              return;
            }
            await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
            setGoogleLoading(false);
            setLoginError(
              hasBridge
                ? 'Google sign-in was cancelled. You can try again anytime.'
                : 'Google sign-in could not return to the app. Ensure "ashirwad://auth/callback" is added to Supabase Redirect URLs or deploy the website mobile-auth bridge.'
            );
          }
          return;
        }

        await new Promise((r) => setTimeout(r, 650));
        if (!oauthCallbackReceivedRef.current && !isProcessingOAuthRef.current && !oauthCompletedRef.current) {
          const { data: sessionSnap } = await supabaseAuth.auth
            .getSession()
            .catch(() => ({ data: { session: null } }));
          if (sessionSnap?.session?.user && sessionSnap?.session?.access_token) {
            await verifyAndCompleteLogin(
              sessionSnap.session.user,
              sessionSnap.session.access_token,
              resolvedLoc,
              sessionSnap.session.refresh_token
            );
            return;
          }
          setGoogleLoading(false);
          setLoginError(
            hasBridge
              ? 'Google sign-in did not complete. Please try again.'
              : 'Google sign-in could not return automatically to the app. Add "ashirwad://auth/callback" in Supabase Redirect URLs.'
          );
        }
      } catch (_browserErr) {
        const canOpen = await Linking.canOpenURL(launchUrl).catch(() => false);
        if (canOpen) {
          waitingExternalBrowserRef.current = true;
          await Linking.openURL(launchUrl);
        } else {
          setLoginError('Cannot open browser for Google authentication.');
          setGoogleLoading(false);
        }
      }
    } catch (err: any) {
      setLoginError(err?.message || 'Google sign-in encountered an error.');
      setGoogleLoading(false);
    }
  };

  // =========================================================================
  // FORGOT PASSWORD HANDLERS
  // =========================================================================
  const handleOpenForgotPassword = () => {
    const trimmed = email.trim().toLowerCase();
    setForgotEmail(trimmed);
    setForgotStep(resetSent ? 'sent' : 'request');
    setForgotOtp('');
    setForgotNewPass('');
    setForgotConfirmPass('');
    setForgotModalError(null);
    setForgotModalSuccess(null);
    setShowForgotModal(true);
  };

  const handleSendPasswordReset = async () => {
    const trimmed = forgotEmail.trim().toLowerCase();
    setForgotModalError(null);
    setForgotModalSuccess(null);

    if (!trimmed) {
      setForgotModalError('Please enter your registered email address.');
      return;
    }

    setForgotLoading(true);
    try {
      let emailRegistered = false;
      try {
        let timer: any;
        const timeoutP = new Promise<null>((r) => {
          timer = setTimeout(() => r(null), 3000);
        });
        const checkRes: any = await Promise.race([
          fetch(`${API_BASE_URL}/api/auth/check-email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: trimmed }),
          }).catch(() => null),
          timeoutP,
        ]);
        if (timer) clearTimeout(timer);

        if (checkRes && checkRes.ok) {
          emailRegistered = true;
        } else if (checkRes && (checkRes.status === 404 || checkRes.status === 400)) {
          const errJson = await checkRes.json().catch(() => ({}));
          setForgotModalError(errJson.error || 'Email address is not registered.');
          setForgotLoading(false);
          return;
        }
      } catch (_) {}

      if (!emailRegistered) {
        const { data: user } = await supabase
          .from('users')
          .select('id, email')
          .eq('email', trimmed)
          .maybeSingle();

        if (!user) {
          setForgotModalError('Email address is not registered.');
          setForgotLoading(false);
          return;
        }
      }

      const { error: resetErr } = await supabaseAuth.auth.resetPasswordForEmail(trimmed, {
        redirectTo: 'ashirwad://reset-password',
      });

      if (resetErr) {
        setForgotModalError(resetErr.message || 'Failed to send reset email.');
      } else {
        setForgotStep('sent');
        setForgotModalSuccess('Password reset email sent! Check your inbox.');
        setResetSent(true);
      }
    } catch (err: any) {
      setForgotModalError(err?.message || 'Password reset instructions failed to dispatch.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleCompletePasswordReset = async () => {
    setForgotModalError(null);
    setForgotModalSuccess(null);

    if (!forgotOtp.trim() || !forgotNewPass || !forgotConfirmPass) {
      setForgotModalError('Please fill in all fields.');
      return;
    }
    if (forgotOtp.trim().length !== 6) {
      setForgotModalError('Please enter the 6-digit OTP code sent to your email.');
      return;
    }
    if (forgotNewPass.length < 6) {
      setForgotModalError('Password must be at least 6 characters long.');
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setForgotModalError('Passwords do not match.');
      return;
    }

    setForgotLoading(true);
    try {
      const { error: otpErr } = await supabaseAuth.auth.verifyOtp({
        email: forgotEmail.trim().toLowerCase(),
        token: forgotOtp.trim(),
        type: 'recovery',
      });

      if (otpErr) {
        await supabaseAuth.auth
          .verifyOtp({
            email: forgotEmail.trim().toLowerCase(),
            token: forgotOtp.trim(),
            type: 'email',
          })
          .catch(() => {});
      }

      const { error: updateError } = await supabaseAuth.auth.updateUser({
        password: forgotNewPass.trim(),
      });

      if (updateError) {
        setForgotModalError(
          updateError.message || 'Failed to update password. Please request a fresh reset link.'
        );
      } else {
        setForgotModalSuccess('Password updated! Redirecting to login...');
        setTimeout(() => {
          setShowForgotModal(false);
          setEmail(forgotEmail.trim().toLowerCase());
          setPassword(forgotNewPass.trim());
          setResetSent(false);
          setLoginError(null);
        }, 1400);
      }
    } catch (err: any) {
      setForgotModalError(err?.message || 'Failed to update password.');
    } finally {
      setForgotLoading(false);
    }
  };

  const verifyAndCompleteLogin = async (
    authUser: any,
    token: string,
    overrideLocation?: any,
    refreshToken?: string
  ) => {
    setGoogleLoading(true);
    setLoginError(null);
    try {
      const userEmail = (authUser?.email || '').toLowerCase().trim();
      if (!userEmail) {
        await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
        setLoginError('Could not retrieve email from Google account.');
        setGoogleLoading(false);
        return;
      }

      let dbUser: any = null;
      if (authUser.id) {
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('id', authUser.id)
          .maybeSingle();
        dbUser = data;
      }
      if (!dbUser) {
        const { data } = await supabase
          .from('users')
          .select('*')
          .ilike('email', userEmail)
          .maybeSingle();
        dbUser = data;
      }

      const googleName = (
        authUser?.user_metadata?.full_name ||
        authUser?.user_metadata?.name ||
        userEmail.split('@')[0] ||
        'Partner'
      ).trim();
      const googlePhoto =
        authUser?.user_metadata?.avatar_url || authUser?.user_metadata?.picture || null;

      if (!dbUser && authUser?.id) {
        try {
          const profileRes = await fetch(`${API_BASE_URL}/api/auth/profile`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: authUser.id,
              email: userEmail,
              full_name: googleName,
              source: 'google_oauth',
              profile_photo_url: googlePhoto || undefined,
              send_welcome_email: true,
            }),
          }).catch(() => null);

          if (profileRes?.ok) {
            const createdPayload = await profileRes.json().catch(() => null);
            const createdObj = Array.isArray(createdPayload) ? createdPayload[0] : createdPayload;
            if (createdObj?.id) {
              dbUser = createdObj;
            }
          }

          if (!dbUser) {
            const { data: createdRow } = await supabase
              .from('users')
              .select('*')
              .eq('id', authUser.id)
              .maybeSingle();
            dbUser = createdRow;
          }

          if (!dbUser) {
            const { data: upserted } = await supabase
              .from('users')
              .upsert(
                [
                  {
                    id: authUser.id,
                    email: userEmail,
                    full_name: googleName,
                    role: 'user',
                    is_verified: false,
                    profile_photo_url: googlePhoto,
                  },
                ],
                { onConflict: 'id' }
              )
              .select('*')
              .maybeSingle();
            dbUser = upserted;
          }
        } catch (_) {}
      }

      if (dbUser?.is_blocked) {
        await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
        setLoginError('Your account has been deactivated or blocked. Please contact support.');
        setGoogleLoading(false);
        return;
      }

      const role = (dbUser?.role || 'user').toLowerCase().trim();
      if (role !== 'user') {
        await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
        setLoginError('Access denied. This application is exclusively for retail & wholesale customers.');
        setGoogleLoading(false);
        return;
      }

      const rawName = dbUser?.full_name || googleName;
      const finalLocation =
        overrideLocation || latestLocationRef.current || locationData || (await resolveActiveLocation());

      const ok = await loginUser(
        token,
        {
          id: dbUser?.id || authUser.id,
          email: userEmail,
          full_name: rawName,
          phone: dbUser?.phone || authUser?.user_metadata?.phone || '',
          role: 'user',
          is_verified: dbUser?.is_verified ?? false,
          is_premium: dbUser?.is_premium ?? false,
          can_order: dbUser?.can_order ?? dbUser?.is_verified ?? false,
          profile_photo_url: dbUser?.profile_photo_url || googlePhoto || undefined,
          shop_name: dbUser?.shop_name || 'Ashirwad Partner Store',
          shop_address: dbUser?.shop_address || 'Patna, Bihar',
          gstin: dbUser?.gstin || '',
          created_at: dbUser?.created_at || authUser?.created_at || new Date().toISOString(),
        },
        undefined,
        'google_oauth',
        finalLocation,
        refreshToken
      );

      if (ok) {
        oauthCompletedRef.current = true;
        onLoginSuccess?.();
      }
    } catch (err: any) {
      setLoginError(err?.message || 'Failed to authenticate Google account.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const processOAuthCallbackUrl = async (url: string, overrideLocation?: any) => {
    if (!url || oauthCompletedRef.current) return;

    const isResetOnly =
      url.startsWith('ashirwad://reset-password') &&
      !url.includes('code=') &&
      !url.includes('access_token=');
    if (isResetOnly) return;

    const isAuthUrl =
      url.startsWith('ashirwad://') ||
      url.startsWith('com.ashirwadenterprises.user://') ||
      url.includes('auth/callback') ||
      url.includes('code=') ||
      url.includes('access_token=') ||
      (url.startsWith('ashirwad://') && url.includes('error='));

    if (!isAuthUrl) return;
    if (processedOAuthCallbacks.has(url)) return;

    oauthCallbackReceivedRef.current = true;
    waitingExternalBrowserRef.current = false;

    let queryPart = '';
    let hashPart = '';
    const hashIndex = url.indexOf('#');
    const queryIndex = url.indexOf('?');

    if (queryIndex !== -1) {
      queryPart =
        hashIndex !== -1 && hashIndex > queryIndex
          ? url.substring(queryIndex + 1, hashIndex)
          : url.substring(queryIndex + 1);
    }
    if (hashIndex !== -1) {
      hashPart = url.substring(hashIndex + 1);
    }

    const queryParams = new URLSearchParams(queryPart);
    const hashParams = new URLSearchParams(hashPart);

    const errorParam = queryParams.get('error') || hashParams.get('error');
    const errorDescription = queryParams.get('error_description') || hashParams.get('error_description');

    if (errorParam) {
      processedOAuthCallbacks.add(url);
      isProcessingOAuthRef.current = false;
      await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
      const errLower = (errorDescription || errorParam).toLowerCase();
      if (
        errLower.includes('access_denied') ||
        errLower.includes('cancelled') ||
        errLower.includes('user cancelled')
      ) {
        setLoginError('Google sign-in was cancelled. You can try again anytime.');
      } else {
        setLoginError(errorDescription || 'Google authentication failed. Please try again.');
      }
      setGoogleLoading(false);
      return;
    }

    const code = queryParams.get('code') || hashParams.get('code');
    if (code) {
      const codeKey = `code:${code}`;
      if (processedOAuthCallbacks.has(codeKey) || isProcessingOAuthRef.current) return;
      processedOAuthCallbacks.add(url);
      processedOAuthCallbacks.add(codeKey);
      isProcessingOAuthRef.current = true;
      setGoogleLoading(true);
      setLoginError(null);

      try {
        const { data: sessionData, error: sessErr } = await supabaseAuth.auth.exchangeCodeForSession(code);
        if (sessErr || !sessionData?.session?.user) {
          await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
          setLoginError(
            sessErr?.message || 'Unable to verify Google authentication code. Please try again.'
          );
          setGoogleLoading(false);
          return;
        }
        await verifyAndCompleteLogin(
          sessionData.session.user,
          sessionData.session.access_token,
          overrideLocation,
          sessionData.session.refresh_token
        );
      } catch (err: any) {
        await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
        setLoginError(err?.message || 'Google authentication failed. Please try again.');
        setGoogleLoading(false);
      } finally {
        isProcessingOAuthRef.current = false;
      }
      return;
    }

    const accessToken = hashParams.get('access_token') || queryParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token') || queryParams.get('refresh_token');

    if (accessToken) {
      if (isProcessingOAuthRef.current) return;
      processedOAuthCallbacks.add(url);
      isProcessingOAuthRef.current = true;
      setGoogleLoading(true);
      setLoginError(null);

      try {
        let resolvedUser: any = null;
        let resolvedToken = accessToken;
        let resolvedRefresh = refreshToken || undefined;

        if (refreshToken) {
          const { data: sessionData, error: sessErr } = await supabaseAuth.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (!sessErr && sessionData?.user) {
            resolvedUser = sessionData.user;
            resolvedToken = sessionData.session?.access_token || accessToken;
            resolvedRefresh = sessionData.session?.refresh_token || refreshToken;
          }
        }
        if (!resolvedUser) {
          const { data: userData, error: userErr } = await supabaseAuth.auth.getUser(accessToken);
          if (userErr || !userData?.user) {
            await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
            setLoginError('Unable to verify Google account session. Please try again.');
            setGoogleLoading(false);
            return;
          }
          resolvedUser = userData.user;
        }
        await verifyAndCompleteLogin(resolvedUser, resolvedToken, overrideLocation, resolvedRefresh);
      } catch (err: any) {
        await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
        setLoginError(err?.message || 'Google authentication failed. Please try again.');
        setGoogleLoading(false);
      } finally {
        isProcessingOAuthRef.current = false;
      }
    }
  };

  processOAuthCallbackRef.current = processOAuthCallbackUrl;

  useEffect(() => {
    if (initialOAuthUrl) {
      processOAuthCallbackRef.current?.(initialOAuthUrl, latestLocationRef.current);
      onConsumeOAuthUrl?.();
    }
  }, [initialOAuthUrl]);

  useEffect(() => {
    const handleUrlEvent = (event: { url: string }) => {
      if (event?.url) processOAuthCallbackRef.current?.(event.url, latestLocationRef.current);
    };
    const sub = Linking.addEventListener('url', handleUrlEvent);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && waitingExternalBrowserRef.current) {
        setTimeout(() => {
          if (
            waitingExternalBrowserRef.current &&
            !oauthCallbackReceivedRef.current &&
            !isProcessingOAuthRef.current &&
            !oauthCompletedRef.current
          ) {
            waitingExternalBrowserRef.current = false;
            setGoogleLoading(false);
            setLoginError('Google sign-in was cancelled or closed before completion.');
          }
        }, 800);
      }
    });

    return () => {
      sub.remove();
      appStateSub.remove();
    };
  }, []);

  // =========================================================================
  // REGISTRATION HANDLERS
  // =========================================================================
  const handleSendRegistrationCode = async () => {
    setRegError(null);
    if (!hasReadTerms || !hasReadPrivacy) {
      setRegError(
        'Please open and accept both the Terms & Conditions and Privacy Policy before creating your account.'
      );
      return;
    }

    if (!agreedToPolicies) {
      setRegError('Please check the confirmation box to accept Terms & Privacy Policy.');
      return;
    }

    const trimmedName = regFullName.trim();
    const trimmedEmail = regEmail.trim().toLowerCase();
    const trimmedPass = regPassword.trim();

    if (!trimmedName || !trimmedEmail || !trimmedPass) {
      setRegError('Full name, business email, and password are all required.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setRegError('Please enter a valid business email address.');
      return;
    }

    if (trimmedPass.length < 6) {
      setRegError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('email', trimmedEmail)
        .maybeSingle();

      if (existingUser) {
        setRegError('An account with this email already exists. Please sign in instead.');
        setLoading(false);
        return;
      }

      const otpRes = await fetch(`${API_BASE_URL}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      });

      const otpResult = await otpRes.json().catch(() => ({}));
      if (!otpRes.ok) {
        throw new Error(otpResult.error || 'Failed to dispatch verification code.');
      }

      setResendCountdown(60);
      setRegStep('otp');
    } catch (err: any) {
      setRegError(err.message || 'Failed to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyRegistrationOtp = async () => {
    setRegError(null);
    if (!regOtp || regOtp.trim().length !== 6) {
      setRegError('Please enter the 6-digit OTP code dispatched to your email.');
      return;
    }

    setLoading(true);
    try {
      const trimmedEmail = regEmail.trim().toLowerCase();
      const trimmedName = regFullName.trim();
      const trimmedPass = regPassword.trim();

      const otpRes = await fetch(`${API_BASE_URL}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, otp: regOtp.trim() }),
      });

      const otpVerifyData = await otpRes.json().catch(() => ({}));
      if (!otpRes.ok) {
        throw new Error(
          otpVerifyData.error || 'Invalid or expired OTP. Please check the code and try again.'
        );
      }

      const { data: authData, error: authError } = await supabaseAuth.auth.signUp({
        email: trimmedEmail,
        password: trimmedPass,
        options: {
          data: { full_name: trimmedName },
        },
      });

      if (authError) {
        throw new Error(authError.message || 'Failed to create commercial credentials.');
      }

      const userId = authData?.user?.id;
      if (!userId) {
        throw new Error('No account ID returned from authentication service.');
      }

      try {
        await fetch(`${API_BASE_URL}/api/auth/profile`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: userId,
            email: trimmedEmail,
            full_name: trimmedName,
          }),
        });
      } catch (_) {}

      try {
        await fetch(`${API_BASE_URL}/api/auth/confirm-email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId }),
        });
      } catch (_) {}

      Alert.alert(
        'Registration Complete!',
        'Your commercial account has been verified and created. You can now sign in.',
        [
          {
            text: 'Sign In Now',
            onPress: () => {
              setEmail(trimmedEmail);
              setPassword(trimmedPass);
              setMode('login');
              setRegStep('form');
              setRegOtp('');
              setRegError(null);
            },
          },
        ]
      );
    } catch (err: any) {
      setRegError(err.message || 'Failed to complete registration.');
    } finally {
      setLoading(false);
    }
  };

  const getPasswordStrength = (pw: string) => {
    if (!pw) return { level: 0, label: '', color: '#94a3b8' };
    let score = 0;
    if (pw.length >= 6) score += 1;
    if (pw.length >= 8) score += 1;
    if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
    if (/[^A-Za-z0-9]/.test(pw)) score += 1;
    if (score <= 1) return { level: 1, label: 'Weak', color: '#ef4444' };
    if (score === 2) return { level: 2, label: 'Fair', color: '#f59e0b' };
    if (score === 3) return { level: 3, label: 'Strong', color: '#10b981' };
    return { level: 4, label: 'Very Strong', color: '#059669' };
  };
  const pwStrength = getPasswordStrength(regPassword);

  const glassCardBg = isDark ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.92)';
  const glassCardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.98)';
  const inputBg = isDark ? 'rgba(30, 41, 59, 0.78)' : '#f8fafc';
  const inputBorder = isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0';
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkSecondary = isDark ? '#cbd5e1' : '#475569';
  const inkMuted = isDark ? '#94a3b8' : '#64748b';

  const canSubmitReg = Boolean(
    agreedToPolicies &&
      hasReadTerms &&
      hasReadPrivacy &&
      regFullName.trim() &&
      regEmail.trim() &&
      regPassword.trim().length >= 6
  );

  const isDevEmailOverride =
    email.trim().toLowerCase().endsWith('@ashirwad.local') ||
    email.trim().toLowerCase() === 'warehouse.test';

  // Sleek Compact Hardware GPS Strip (Website Parity)
  const renderLocationTelemetryCard = () => {
    if (locationStatus === 'requesting' && !isLocationGranted) {
      return (
        <View
          style={[
            styles.locStrip,
            {
              backgroundColor: isDark ? 'rgba(30, 58, 138, 0.34)' : '#eff6ff',
              borderColor: isDark ? 'rgba(96, 165, 250, 0.4)' : '#bfdbfe',
            },
          ]}
        >
          <ActivityIndicator size="small" color={isDark ? '#93c5fd' : '#2563eb'} />
          <Text style={[styles.locStripTitle, { color: isDark ? '#bfdbfe' : '#1d4ed8' }]}>
            Detecting live hardware GPS...
          </Text>
        </View>
      );
    }

    if (!isLocationGranted || !locationData) {
      return (
        <View
          style={[
            styles.locDeniedBox,
            {
              backgroundColor: isDark ? 'rgba(127, 29, 29, 0.34)' : '#fef2f2',
              borderColor: isDark ? 'rgba(248, 113, 113, 0.45)' : '#fecaca',
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.locDeniedHeading, { color: isDark ? '#fca5a5' : '#b91c1c' }]}>
              🔒 Location Access Required
            </Text>
            <Text style={[styles.locDeniedBody, { color: isDark ? '#fecaca' : '#7f1d1d' }]}>
              {locationError || 'Allow device GPS to unlock partner sign-in.'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleLocationRetryPress}
            activeOpacity={0.85}
            style={styles.locRetryChip}
          >
            <Text style={styles.locRetryChipText}>
              {canAskLocationAgain ? 'Allow' : 'Settings'}
            </Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => requestLocation(true, false)}
        style={[
          styles.locVerifiedBox,
          {
            backgroundColor: isDark ? 'rgba(20, 83, 45, 0.34)' : '#f0fdf4',
            borderColor: isDark ? 'rgba(74, 222, 128, 0.38)' : '#bbf7d0',
          },
        ]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={[styles.locVerifiedTitle, { color: isDark ? '#86efac' : '#166534' }]}
            numberOfLines={1}
          >
            📍 {locationData.location_label || locationData.label}
          </Text>
          <Text
            style={[styles.locVerifiedSub, { color: isDark ? '#a7f3d0' : '#15803d' }]}
            numberOfLines={1}
          >
            {Number(locationData.latitude).toFixed(4)}°, {Number(locationData.longitude).toFixed(4)}°
            {locationData.accuracy ? ` (±${locationData.accuracy}m)` : ''}
          </Text>
        </View>
        <View
          style={[
            styles.locBadgePill,
            {
              backgroundColor: isDark ? 'rgba(34, 197, 94, 0.22)' : '#dcfce7',
              borderColor: isDark ? 'rgba(74, 222, 128, 0.45)' : '#86efac',
            },
          ]}
        >
          <Text style={[styles.locBadgeText, { color: isDark ? '#86efac' : '#15803d' }]}>
            {isUpdatingLocation ? 'SYNC…' : '✓ GPS'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <AnimatedAuthBackground>
      <SafeAreaView style={styles.safeRoot}>
        {/* Minimal Floating Navigation Row (No Boxed Header Bar) */}
        <View
          style={[
            styles.minimalTopRow,
            {
              marginTop: isAndroid
                ? Math.max(StatusBar.currentHeight || 24, androidInsets.top) + 8
                : 6,
            },
          ]}
        >
          {onBackToWelcome ? (
            <TouchableOpacity
              onPress={() => {
                if (mode === 'register' && regStep === 'otp') {
                  setRegStep('form');
                } else {
                  onBackToWelcome();
                }
              }}
              activeOpacity={0.75}
              style={[
                styles.minimalBackPill,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.85)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(226, 232, 240, 0.9)',
                },
              ]}
            >
              <Text style={[styles.minimalBackChevron, { color: inkPrimary }]}>‹</Text>
              <Text style={[styles.minimalBackLabel, { color: inkPrimary }]}>Back</Text>
            </TouchableOpacity>
          ) : (
            <View />
          )}

          <TouchableOpacity
            onPress={handleLocationRetryPress}
            activeOpacity={0.8}
            style={[
              styles.minimalGpsPill,
              {
                backgroundColor: isLocationGranted
                  ? isDark
                    ? 'rgba(20, 83, 45, 0.65)'
                    : 'rgba(240, 253, 244, 0.92)'
                  : isDark
                    ? 'rgba(127, 29, 29, 0.65)'
                    : 'rgba(254, 242, 242, 0.92)',
                borderColor: isLocationGranted
                  ? isDark
                    ? 'rgba(74, 222, 128, 0.4)'
                    : '#bbf7d0'
                  : isDark
                    ? 'rgba(248, 113, 113, 0.45)'
                    : '#fecaca',
              },
            ]}
          >
            <View
              style={[
                styles.gpsDotIndicator,
                {
                  backgroundColor: isLocationGranted
                    ? '#16a34a'
                    : locationStatus === 'requesting'
                      ? '#2563eb'
                      : '#ef4444',
                },
              ]}
            />
            <Text
              style={[
                styles.minimalGpsLabel,
                {
                  color: isLocationGranted
                    ? isDark
                      ? '#86efac'
                      : '#15803d'
                    : isDark
                      ? '#fca5a5'
                      : '#b91c1c',
                },
              ]}
            >
              {isLocationGranted
                ? 'GPS Verified'
                : locationStatus === 'requesting'
                  ? 'Locating…'
                  : 'GPS Required'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          ref={scrollViewRef}
          style={styles.scrollContainer}
          contentContainerStyle={[
            styles.scrollContent,
            isAndroid && {
              paddingHorizontal: responsive.isSmallPhone ? 12 : 16,
              paddingBottom: Math.max(34, androidInsets.bottom + 20),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          overScrollMode="always"
        >
          <Animated.View
            style={[
              styles.mainColumn,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {/* Clean Executive Centered Emblem & Title (No Cluttered Badges) */}
            <View style={styles.brandHero}>
              <TouchableOpacity
                activeOpacity={0.9}
                onLongPress={() => setShowDevAuthModal(true)}
                delayLongPress={900}
                style={styles.logoWrap}
              >
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.logoHalo,
                    {
                      borderColor: isDark ? 'rgba(251, 146, 60, 0.45)' : 'rgba(234, 88, 12, 0.28)',
                      transform: [
                        {
                          scale: haloPulseAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.14],
                          }),
                        },
                      ],
                      opacity: haloPulseAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.55, 0.14],
                      }),
                    },
                  ]}
                />
                <View style={styles.logoCircle}>
                  <AshirwadFestiveLogo size={56} shape="circle" backgroundColor="#ffffff" />
                </View>
              </TouchableOpacity>

              <Text style={[styles.heroTitle, { color: inkPrimary }]}>
                {mode === 'login' ? 'Welcome Back' : 'Create Account'}
              </Text>
              <Text style={[styles.heroSubtitle, { color: inkSecondary }]}>
                {mode === 'login'
                  ? 'Sign in to your Ashirwad Enterprises partner account'
                  : 'Register your retail business for authorized wholesale access'}
              </Text>

              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => setShowDevAuthModal(true)}
                style={[
                  styles.devAuthTriggerPill,
                  {
                    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.88)' : '#0f172a',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.18)',
                  },
                ]}
              >
                <Text style={styles.devAuthFlask}>🧪</Text>
                <Text style={styles.devAuthTriggerText}>Local Dev Auth Active</Text>
                <View style={styles.devAuthRoleBadge}>
                  <Text style={styles.devAuthRoleBadgeText}>
                    {Object.keys(DEV_TEST_ACCOUNTS).length} ROLES
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Sleek Liquid-Glass Mode Switcher */}
            <View
              style={[
                styles.segmentedWrap,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.76)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(226, 232, 240, 0.92)',
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  setMode('login');
                  setLoginError(null);
                  setRegError(null);
                }}
                style={[
                  styles.segmentBtn,
                  mode === 'login' && [
                    styles.segmentBtnActive,
                    { backgroundColor: isDark ? '#ea580c' : '#ffffff' },
                  ],
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: inkMuted },
                    mode === 'login' && [
                      styles.segmentTextActive,
                      { color: isDark ? '#ffffff' : '#0f172a' },
                    ],
                  ]}
                >
                  Sign In
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  setMode('register');
                  setLoginError(null);
                  setRegError(null);
                }}
                style={[
                  styles.segmentBtn,
                  mode === 'register' && [
                    styles.segmentBtnActive,
                    { backgroundColor: isDark ? '#ea580c' : '#ffffff' },
                  ],
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: inkMuted },
                    mode === 'register' && [
                      styles.segmentTextActive,
                      { color: isDark ? '#ffffff' : '#0f172a' },
                    ],
                  ]}
                >
                  Register
                </Text>
              </TouchableOpacity>
            </View>

            {/* =================================================================
                VIEW 1: EXECUTIVE SIGN IN CARD
               ================================================================= */}
            {mode === 'login' && (
              <View
                style={[
                  styles.formCard,
                  {
                    backgroundColor: glassCardBg,
                    borderColor: glassCardBorder,
                  },
                ]}
              >
                <View
                  pointerEvents="none"
                  style={[
                    styles.cardTopSheen,
                    {
                      backgroundColor: isDark
                        ? 'rgba(255, 255, 255, 0.18)'
                        : 'rgba(255, 255, 255, 0.95)',
                    },
                  ]}
                />

                {/* Compact Location Telemetry Strip */}
                {renderLocationTelemetryCard()}

                {/* Clean Email / Mobile Input (Zero @ buttons or domain chip clutter) */}
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: inkPrimary }]}>
                    Email or Mobile Number
                  </Text>
                  <View
                    style={[
                      styles.inputBox,
                      { backgroundColor: inputBg, borderColor: inputBorder },
                      emailFocused && [
                        styles.inputBoxFocused,
                        { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : '#ffffff' },
                      ],
                    ]}
                  >
                    <TextInput
                      style={[styles.textInputInner, { color: inkPrimary }]}
                      placeholder="Enter your email address"
                      placeholderTextColor={inkMuted}
                      keyboardType="email-address"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      textContentType="emailAddress"
                      autoComplete="email"
                      value={email}
                      onChangeText={(val) => {
                        setEmail(val);
                        if (rememberMe && val.trim()) {
                          safeStore
                            .setItemAsync(STORE_REMEMBER_EMAIL, val.trim().toLowerCase())
                            .catch(() => {});
                        }
                      }}
                      onFocus={() => setEmailFocused(true)}
                      onBlur={() => setEmailFocused(false)}
                    />
                    {email.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setEmail('')}
                        style={styles.clearBtn}
                        activeOpacity={0.6}
                      >
                        <Text style={[styles.clearBtnText, { color: inkMuted }]}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Password Input */}
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: inkPrimary }]}>Password</Text>
                  <View
                    style={[
                      styles.inputBox,
                      { backgroundColor: inputBg, borderColor: inputBorder },
                      passwordFocused && [
                        styles.inputBoxFocused,
                        { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : '#ffffff' },
                      ],
                    ]}
                  >
                    <TextInput
                      ref={passwordInputRef}
                      style={[styles.textInputInner, { color: inkPrimary }]}
                      placeholder="Enter your password"
                      placeholderTextColor={inkMuted}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      textContentType="password"
                      value={password}
                      onChangeText={setPassword}
                      onFocus={() => setPasswordFocused(true)}
                      onBlur={() => setPasswordFocused(false)}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      style={[
                        styles.eyeBtn,
                        { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0' },
                      ]}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.eyeBtnLabel, isDark && { color: '#93c5fd' }]}>
                        {showPassword ? 'Hide' : 'Show'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Remember Me + Forgot Password Row */}
                <View style={styles.utilityRow}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={handleToggleRememberMe}
                    style={styles.rememberRow}
                  >
                    <View
                      style={[
                        styles.rememberBox,
                        {
                          borderColor: rememberMe ? '#ea580c' : isDark ? '#475569' : '#cbd5e1',
                          backgroundColor: rememberMe
                            ? '#ea580c'
                            : isDark
                              ? 'rgba(30, 41, 59, 0.7)'
                              : '#ffffff',
                        },
                      ]}
                    >
                      {rememberMe && <Text style={styles.rememberCheck}>✓</Text>}
                    </View>
                    <Text style={[styles.rememberText, { color: inkSecondary }]}>Remember me</Text>
                  </TouchableOpacity>

                  <TouchableOpacity onPress={handleOpenForgotPassword} activeOpacity={0.7}>
                    <Text style={[styles.forgotInlineLink, isDark && { color: '#fb923c' }]}>
                      Forgot password?
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Inline Error & Reset Alerts */}
                {loginError && (
                  <View
                    style={[
                      styles.alertError,
                      {
                        backgroundColor: isDark ? 'rgba(127, 29, 29, 0.42)' : '#fef2f2',
                        borderColor: isDark ? 'rgba(248, 113, 113, 0.5)' : '#fca5a5',
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 13 }}>⚠️</Text>
                    <Text
                      style={[
                        styles.alertErrorText,
                        { color: isDark ? '#fecaca' : '#b91c1c' },
                      ]}
                    >
                      {loginError}
                    </Text>
                  </View>
                )}

                {resetSent && (
                  <View
                    style={[
                      styles.alertSuccess,
                      {
                        backgroundColor: isDark ? 'rgba(20, 83, 45, 0.4)' : '#f0fdf4',
                        borderColor: isDark ? 'rgba(74, 222, 128, 0.5)' : '#86efac',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.alertSuccessText,
                        { color: isDark ? '#bbf7d0' : '#166534' },
                      ]}
                    >
                      ✓ Password reset link sent. Check your inbox.
                    </Text>
                    <TouchableOpacity
                      style={styles.alertActionBtn}
                      onPress={handleOpenForgotPassword}
                    >
                      <Text style={styles.alertActionBtnText}>Enter OTP & Reset Password →</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Primary Sign In CTA */}
                <TouchableOpacity
                  style={[
                    styles.primaryActionBtn,
                    !isLocationGranted &&
                      !isDevEmailOverride && {
                        backgroundColor: isDark ? 'rgba(71, 85, 105, 0.72)' : '#64748b',
                        shadowOpacity: 0.1,
                      },
                  ]}
                  onPress={handleLogin}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  <View pointerEvents="none" style={styles.primaryBtnTopSheen} />
                  {loading ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <View style={styles.primaryBtnContent}>
                      <Text style={styles.primaryBtnText}>
                        {isLocationGranted || isDevEmailOverride
                          ? 'Sign In'
                          : 'Allow Location to Sign In'}
                      </Text>
                      {(isLocationGranted || isDevEmailOverride) && (
                        <Text style={styles.primaryBtnArrow}>→</Text>
                      )}
                    </View>
                  )}
                </TouchableOpacity>

                {biometricCaps?.available && (
                  <Text style={[styles.biometricCaption, { color: inkMuted }]}>
                    {biometricCaps.displayName} enabled for quick verification
                  </Text>
                )}

                {/* Divider */}
                <View style={styles.orDivider}>
                  <View
                    style={[
                      styles.orLine,
                      { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0' },
                    ]}
                  />
                  <Text style={[styles.orLabel, { color: inkMuted }]}>OR</Text>
                  <View
                    style={[
                      styles.orLine,
                      { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0' },
                    ]}
                  />
                </View>

                {/* Continue with Google Button */}
                <TouchableOpacity
                  style={[
                    styles.googleButton,
                    {
                      backgroundColor: isDark ? 'rgba(30, 41, 59, 0.88)' : '#ffffff',
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : '#e2e8f0',
                      opacity: isLocationGranted ? 1 : 0.78,
                    },
                  ]}
                  onPress={handleGoogleSignInClick}
                  disabled={googleLoading || loading}
                  activeOpacity={0.85}
                >
                  {googleLoading ? (
                    <View style={styles.googleBtnInner}>
                      <ActivityIndicator color="#4285F4" size="small" />
                      <Text style={[styles.googleButtonText, { color: inkPrimary }]}>
                        Connecting with Google...
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.googleBtnInner}>
                      <View
                        style={[
                          styles.googleGContainer,
                          { backgroundColor: isDark ? '#ffffff' : '#f8fafc' },
                        ]}
                      >
                        <Text style={{ fontSize: 15, fontWeight: '900', color: '#4285F4' }}>
                          {isLocationGranted ? 'G' : '🔒'}
                        </Text>
                      </View>
                      <Text style={[styles.googleButtonText, { color: inkPrimary }]}>
                        {isLocationGranted
                          ? 'Continue with Google'
                          : 'Allow Location for Google Sign-In'}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* =================================================================
                VIEW 2: EXECUTIVE REGISTRATION CARD
               ================================================================= */}
            {mode === 'register' && (
              <View
                style={[
                  styles.formCard,
                  {
                    backgroundColor: glassCardBg,
                    borderColor: glassCardBorder,
                  },
                ]}
              >
                <View
                  pointerEvents="none"
                  style={[
                    styles.cardTopSheen,
                    {
                      backgroundColor: isDark
                        ? 'rgba(255, 255, 255, 0.18)'
                        : 'rgba(255, 255, 255, 0.95)',
                    },
                  ]}
                />

                {/* Minimal 2-Step Indicator */}
                <View style={styles.regStepRow}>
                  <View style={styles.regStepBadge}>
                    <Text style={styles.regStepBadgeText}>
                      {regStep === 'form' ? 'Step 1 of 2 · Partner Details' : 'Step 2 of 2 · Email OTP'}
                    </Text>
                  </View>
                </View>

                {renderLocationTelemetryCard()}

                {regStep === 'form' ? (
                  <>
                    {/* Executive Frosted Liquid-Glass Registration Guidelines & Rules */}
                    <View
                      style={[
                        styles.guidelinesCard,
                        {
                          backgroundColor: isDark
                            ? 'rgba(15, 23, 42, 0.72)'
                            : 'rgba(255, 251, 235, 0.86)',
                          borderColor: isDark
                            ? 'rgba(251, 191, 36, 0.28)'
                            : 'rgba(217, 119, 6, 0.26)',
                        },
                      ]}
                    >
                      <View
                        pointerEvents="none"
                        style={[
                          styles.guidelinesTopAccent,
                          {
                            backgroundColor: isDark
                              ? 'rgba(251, 191, 36, 0.42)'
                              : 'rgba(234, 88, 12, 0.36)',
                          },
                        ]}
                      />

                      <View style={styles.guidelinesHeaderRow}>
                        <View style={styles.guidelinesTitleGroup}>
                          <View
                            style={[
                              styles.guidelinesIconBadge,
                              {
                                backgroundColor: isDark
                                  ? 'rgba(251, 191, 36, 0.16)'
                                  : 'rgba(234, 88, 12, 0.12)',
                                borderColor: isDark
                                  ? 'rgba(251, 191, 36, 0.34)'
                                  : 'rgba(234, 88, 12, 0.24)',
                              },
                            ]}
                          >
                            <Text style={styles.guidelinesIconText}>📋</Text>
                          </View>
                          <Text
                            style={[
                              styles.guidelinesTitle,
                              { color: isDark ? '#fde68a' : '#9a3412' },
                            ]}
                          >
                            REGISTRATION GUIDELINES & RULES
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.guidelinesBadge,
                            {
                              backgroundColor: isDark
                                ? 'rgba(251, 191, 36, 0.14)'
                                : 'rgba(255, 255, 255, 0.9)',
                              borderColor: isDark
                                ? 'rgba(251, 191, 36, 0.3)'
                                : 'rgba(234, 88, 12, 0.25)',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.guidelinesBadgeText,
                              { color: isDark ? '#fcd34d' : '#c2410c' },
                            ]}
                          >
                            COMPLIANCE
                          </Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.guidelinesDivider,
                          {
                            backgroundColor: isDark
                              ? 'rgba(251, 191, 36, 0.18)'
                              : 'rgba(217, 119, 6, 0.16)',
                          },
                        ]}
                      />

                      <View style={styles.guidelinesList}>
                        <View style={styles.guidelineItem}>
                          <View
                            style={[
                              styles.guidelineBulletDot,
                              { backgroundColor: isDark ? '#fbbf24' : '#ea580c' },
                            ]}
                          />
                          <Text
                            style={[
                              styles.guidelineText,
                              { color: isDark ? '#e2e8f0' : '#334155' },
                            ]}
                          >
                            Email verification with 6-digit OTP is mandatory.
                          </Text>
                        </View>

                        <View
                          style={[
                            styles.guidelineHighlightRow,
                            {
                              backgroundColor: isDark
                                ? 'rgba(239, 68, 68, 0.12)'
                                : 'rgba(254, 242, 242, 0.92)',
                              borderColor: isDark
                                ? 'rgba(248, 113, 113, 0.26)'
                                : 'rgba(220, 38, 38, 0.18)',
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.guidelineBulletDot,
                              { backgroundColor: isDark ? '#f87171' : '#dc2626' },
                            ]}
                          />
                          <Text
                            style={[
                              styles.guidelineText,
                              { color: isDark ? '#fecaca' : '#7f1d1d' },
                            ]}
                          >
                            <Text
                              style={[
                                styles.guidelineStrong,
                                { color: isDark ? '#fca5a5' : '#991b1b' },
                              ]}
                            >
                              Strict 18+ Policy:{' '}
                            </Text>
                            Account holders and job applicants must be 18+ years old. Child labor is
                            strictly prohibited.
                          </Text>
                        </View>

                        <View style={styles.guidelineItem}>
                          <View
                            style={[
                              styles.guidelineBulletDot,
                              { backgroundColor: isDark ? '#fbbf24' : '#ea580c' },
                            ]}
                          />
                          <Text
                            style={[
                              styles.guidelineText,
                              { color: isDark ? '#e2e8f0' : '#334155' },
                            ]}
                          >
                            Official account review is completed within 24-48 hours.
                          </Text>
                        </View>

                        <View style={styles.guidelineItem}>
                          <View
                            style={[
                              styles.guidelineBulletDot,
                              { backgroundColor: isDark ? '#fbbf24' : '#ea580c' },
                            ]}
                          />
                          <Text
                            style={[
                              styles.guidelineText,
                              { color: isDark ? '#e2e8f0' : '#334155' },
                            ]}
                          >
                            Wholesale dispatching requires verified retailer credentials.
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Full Name */}
                    <View style={styles.inputGroup}>
                      <Text style={[styles.inputLabel, { color: inkPrimary }]}>
                        Full Name / Business Name
                      </Text>
                      <View
                        style={[
                          styles.inputBox,
                          { backgroundColor: inputBg, borderColor: inputBorder },
                          regNameFocused && [
                            styles.inputBoxFocused,
                            { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : '#ffffff' },
                          ],
                        ]}
                      >
                        <TextInput
                          style={[styles.textInputInner, { color: inkPrimary }]}
                          placeholder="Enter owner or store name"
                          placeholderTextColor={inkMuted}
                          autoCapitalize="words"
                          autoCorrect={false}
                          spellCheck={false}
                          value={regFullName}
                          onChangeText={setRegFullName}
                          onFocus={() => setRegNameFocused(true)}
                          onBlur={() => setRegNameFocused(false)}
                        />
                      </View>
                    </View>

                    {/* Clean Business Email (Zero @ buttons or domain chip clutter) */}
                    <View style={styles.inputGroup}>
                      <Text style={[styles.inputLabel, { color: inkPrimary }]}>Business Email</Text>
                      <View
                        style={[
                          styles.inputBox,
                          { backgroundColor: inputBg, borderColor: inputBorder },
                          regEmailFocused && [
                            styles.inputBoxFocused,
                            { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : '#ffffff' },
                          ],
                        ]}
                      >
                        <TextInput
                          style={[styles.textInputInner, { color: inkPrimary }]}
                          placeholder="Enter your business email"
                          placeholderTextColor={inkMuted}
                          keyboardType="email-address"
                          inputMode="email"
                          autoCapitalize="none"
                          autoCorrect={false}
                          spellCheck={false}
                          textContentType="emailAddress"
                          autoComplete="email"
                          value={regEmail}
                          onChangeText={setRegEmail}
                          onFocus={() => setRegEmailFocused(true)}
                          onBlur={() => setRegEmailFocused(false)}
                        />
                        {regEmail.length > 0 && (
                          <TouchableOpacity
                            onPress={() => setRegEmail('')}
                            style={styles.clearBtn}
                            activeOpacity={0.6}
                          >
                            <Text style={[styles.clearBtnText, { color: inkMuted }]}>✕</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>

                    {/* Create Password + Strength Meter */}
                    <View style={styles.inputGroup}>
                      <View style={styles.strengthLabelRow}>
                        <Text style={[styles.inputLabel, { color: inkPrimary, marginBottom: 0 }]}>
                          Create Password
                        </Text>
                        {regPassword.length > 0 && (
                          <Text style={{ fontSize: 11, fontWeight: '800', color: pwStrength.color }}>
                            {pwStrength.label}
                          </Text>
                        )}
                      </View>
                      <View
                        style={[
                          styles.inputBox,
                          { backgroundColor: inputBg, borderColor: inputBorder, marginTop: 6 },
                          regPasswordFocused && [
                            styles.inputBoxFocused,
                            { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : '#ffffff' },
                          ],
                        ]}
                      >
                        <TextInput
                          style={[styles.textInputInner, { color: inkPrimary }]}
                          placeholder="Minimum 6 characters"
                          placeholderTextColor={inkMuted}
                          secureTextEntry={!showRegPassword}
                          autoCapitalize="none"
                          autoCorrect={false}
                          spellCheck={false}
                          textContentType="newPassword"
                          value={regPassword}
                          onChangeText={setRegPassword}
                          onFocus={() => setRegPasswordFocused(true)}
                          onBlur={() => setRegPasswordFocused(false)}
                        />
                        <TouchableOpacity
                          onPress={() => setShowRegPassword(!showRegPassword)}
                          style={[
                            styles.eyeBtn,
                            { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0' },
                          ]}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.eyeBtnLabel, isDark && { color: '#93c5fd' }]}>
                            {showRegPassword ? 'Hide' : 'Show'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {regPassword.length > 0 && (
                        <View style={styles.strengthTrack}>
                          {[1, 2, 3, 4].map((seg) => (
                            <View
                              key={seg}
                              style={[
                                styles.strengthSeg,
                                {
                                  backgroundColor:
                                    pwStrength.level >= seg
                                      ? pwStrength.color
                                      : isDark
                                        ? 'rgba(255, 255, 255, 0.1)'
                                        : '#e2e8f0',
                                },
                              ]}
                            />
                          ))}
                        </View>
                      )}
                    </View>

                    {/* Mandatory Policy Compliance Box */}
                    <View
                      style={[
                        styles.complianceBox,
                        {
                          backgroundColor:
                            hasReadTerms && hasReadPrivacy
                              ? isDark
                                ? 'rgba(20, 83, 45, 0.30)'
                                : '#f0fdf4'
                              : isDark
                                ? 'rgba(30, 41, 59, 0.70)'
                                : '#f8fafc',
                          borderColor:
                            hasReadTerms && hasReadPrivacy
                              ? isDark
                                ? 'rgba(74, 222, 128, 0.45)'
                                : '#86efac'
                              : isDark
                                ? 'rgba(255, 255, 255, 0.12)'
                                : '#e2e8f0',
                        },
                      ]}
                    >
                      <View style={styles.complianceTopRow}>
                        <Text
                          style={[
                            styles.complianceHeading,
                            {
                              color:
                                hasReadTerms && hasReadPrivacy
                                  ? isDark
                                    ? '#86efac'
                                    : '#166534'
                                  : inkPrimary,
                            },
                          ]}
                        >
                          Compliance Review
                        </Text>
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: '800',
                            color: hasReadTerms && hasReadPrivacy ? '#16a34a' : inkMuted,
                          }}
                        >
                          {hasReadTerms && hasReadPrivacy ? '✓ Accepted' : 'Required'}
                        </Text>
                      </View>

                      <View style={styles.policyBtnRow}>
                        <TouchableOpacity
                          style={[
                            styles.policyActionCard,
                            {
                              backgroundColor: hasReadTerms
                                ? isDark
                                  ? 'rgba(20, 83, 45, 0.4)'
                                  : '#ecfdf5'
                                : isDark
                                  ? 'rgba(15, 23, 42, 0.7)'
                                  : '#ffffff',
                              borderColor: hasReadTerms
                                ? '#22c55e'
                                : isDark
                                  ? 'rgba(255, 255, 255, 0.16)'
                                  : '#cbd5e1',
                            },
                          ]}
                          onPress={() => setActivePolicyModal('terms')}
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.policyActionText,
                              {
                                color: hasReadTerms
                                  ? isDark
                                    ? '#86efac'
                                    : '#15803d'
                                  : isDark
                                    ? '#93c5fd'
                                    : '#2563eb',
                              },
                            ]}
                          >
                            Terms {hasReadTerms ? '✓' : '↗'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[
                            styles.policyActionCard,
                            {
                              backgroundColor: hasReadPrivacy
                                ? isDark
                                  ? 'rgba(20, 83, 45, 0.4)'
                                  : '#ecfdf5'
                                : isDark
                                  ? 'rgba(15, 23, 42, 0.7)'
                                  : '#ffffff',
                              borderColor: hasReadPrivacy
                                ? '#22c55e'
                                : isDark
                                  ? 'rgba(255, 255, 255, 0.16)'
                                  : '#cbd5e1',
                            },
                          ]}
                          onPress={() => setActivePolicyModal('privacy')}
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.policyActionText,
                              {
                                color: hasReadPrivacy
                                  ? isDark
                                    ? '#86efac'
                                    : '#15803d'
                                  : isDark
                                    ? '#93c5fd'
                                    : '#2563eb',
                              },
                            ]}
                          >
                            Privacy {hasReadPrivacy ? '✓' : '↗'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <TouchableOpacity
                        style={[
                          styles.checkboxRow,
                          (!hasReadTerms || !hasReadPrivacy) && { opacity: 0.7 },
                        ]}
                        onPress={() => {
                          if (!hasReadTerms || !hasReadPrivacy) {
                            setRegError(
                              'Please open and accept both Terms & Conditions and Privacy Policy above.'
                            );
                            return;
                          }
                          setRegError(null);
                          setAgreedToPolicies(!agreedToPolicies);
                        }}
                        activeOpacity={0.75}
                      >
                        <View
                          style={[
                            styles.rememberBox,
                            {
                              borderColor: agreedToPolicies
                                ? '#ea580c'
                                : isDark
                                  ? '#64748b'
                                  : '#94a3b8',
                              backgroundColor: agreedToPolicies
                                ? '#ea580c'
                                : isDark
                                  ? 'rgba(15, 23, 42, 0.6)'
                                  : '#ffffff',
                              marginTop: 2,
                            },
                          ]}
                        >
                          {agreedToPolicies && <Text style={styles.rememberCheck}>✓</Text>}
                        </View>
                        <Text style={[styles.checkboxLabel, { color: inkSecondary }]}>
                          I agree to the{' '}
                          <Text style={{ fontWeight: '700', color: inkPrimary }}>
                            Terms & Conditions
                          </Text>{' '}
                          and{' '}
                          <Text style={{ fontWeight: '700', color: inkPrimary }}>
                            Privacy Policy
                          </Text>
                          .
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {regError && (
                      <View
                        style={[
                          styles.alertError,
                          {
                            backgroundColor: isDark ? 'rgba(127, 29, 29, 0.42)' : '#fef2f2',
                            borderColor: isDark ? 'rgba(248, 113, 113, 0.5)' : '#fca5a5',
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 13 }}>⚠️</Text>
                        <Text
                          style={[
                            styles.alertErrorText,
                            { color: isDark ? '#fecaca' : '#b91c1c' },
                          ]}
                        >
                          {regError}
                        </Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={[
                        styles.primaryActionBtn,
                        !canSubmitReg && {
                          backgroundColor: isDark ? 'rgba(71, 85, 105, 0.65)' : '#94a3b8',
                          shadowOpacity: 0,
                          elevation: 0,
                        },
                      ]}
                      onPress={handleSendRegistrationCode}
                      disabled={loading}
                      activeOpacity={0.85}
                    >
                      <View pointerEvents="none" style={styles.primaryBtnTopSheen} />
                      {loading ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <View style={styles.primaryBtnContent}>
                          <Text style={styles.primaryBtnText}>Create Account & Send Code</Text>
                          <Text style={styles.primaryBtnArrow}>→</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={styles.otpContainer}>
                    <Text style={[styles.otpTitle, { color: inkPrimary }]}>Verify Email OTP</Text>
                    <Text style={[styles.otpSub, { color: inkSecondary }]}>
                      Enter the 6-digit code sent to{' '}
                      <Text style={{ fontWeight: '800', color: inkPrimary }}>{regEmail}</Text>
                    </Text>

                    <TextInput
                      style={[
                        styles.otpInputBox,
                        {
                          backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : '#f8fafc',
                          borderColor: '#ea580c',
                          color: inkPrimary,
                        },
                      ]}
                      placeholder="000000"
                      placeholderTextColor={inkMuted}
                      keyboardType="number-pad"
                      maxLength={6}
                      value={regOtp}
                      onChangeText={setRegOtp}
                    />

                    {regError && (
                      <View
                        style={[
                          styles.alertError,
                          {
                            width: '100%',
                            backgroundColor: isDark ? 'rgba(127, 29, 29, 0.42)' : '#fef2f2',
                            borderColor: isDark ? 'rgba(248, 113, 113, 0.5)' : '#fca5a5',
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 13 }}>⚠️</Text>
                        <Text
                          style={[
                            styles.alertErrorText,
                            { color: isDark ? '#fecaca' : '#b91c1c' },
                          ]}
                        >
                          {regError}
                        </Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={[styles.primaryActionBtn, { width: '100%' }]}
                      onPress={handleVerifyRegistrationOtp}
                      disabled={loading || regOtp.trim().length !== 6}
                      activeOpacity={0.85}
                    >
                      {loading ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Verify & Complete Registration</Text>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.resendBtn}
                      onPress={handleSendRegistrationCode}
                      disabled={resendCountdown > 0}
                    >
                      <Text
                        style={[
                          styles.resendBtnText,
                          { color: resendCountdown > 0 ? inkMuted : '#ea580c' },
                        ]}
                      >
                        {resendCountdown > 0
                          ? `Resend code in ${resendCountdown}s`
                          : 'Resend verification code'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => {
                        setRegStep('form');
                        setRegOtp('');
                        setRegError(null);
                      }}
                    >
                      <Text style={{ fontSize: 12.5, color: inkMuted, fontWeight: '600' }}>
                        ← Edit email address
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* Minimal Bottom Switch & Footer */}
            <View style={styles.bottomSwitchRow}>
              <Text style={[styles.bottomSwitchText, { color: inkMuted }]}>
                {mode === 'login' ? 'New retail partner? ' : 'Already have an account? '}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setRegStep('form');
                  setLoginError(null);
                  setRegError(null);
                }}
              >
                <Text style={[styles.bottomSwitchAction, isDark && { color: '#fb923c' }]}>
                  {mode === 'login' ? 'Create Account' : 'Sign In'}
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.copyrightFooter, { color: inkMuted }]}>
              © {new Date().getFullYear()} Ashirwad Enterprises • 256-Bit Encrypted Session
            </Text>
          </Animated.View>

          <AshirwadPolicyModal
            visible={activePolicyModal !== null}
            type={activePolicyModal || 'terms'}
            isAccepted={activePolicyModal === 'terms' ? hasReadTerms : hasReadPrivacy}
            onClose={() => setActivePolicyModal(null)}
            onSwitchType={(t) => setActivePolicyModal(t)}
            onAccept={() => {
              if (activePolicyModal === 'terms') {
                setHasReadTerms(true);
                if (hasReadPrivacy) setAgreedToPolicies(true);
              } else if (activePolicyModal === 'privacy') {
                setHasReadPrivacy(true);
                if (hasReadTerms) setAgreedToPolicies(true);
              }
              setRegError(null);
              setActivePolicyModal(null);
            }}
          />

          <Modal
            visible={showBiometricEnrollModal}
            animationType="fade"
            transparent={true}
            onRequestClose={handleSkipBiometricEnrollment}
          >
            <View style={styles.modalBackdrop}>
              <View
                style={[
                  styles.dialogCard,
                  {
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#e2e8f0',
                  },
                ]}
              >
                <View
                  style={[
                    styles.dialogIconCircle,
                    { backgroundColor: isDark ? 'rgba(37, 99, 235, 0.2)' : '#eff6ff' },
                  ]}
                >
                  <Text style={{ fontSize: 30 }}>
                    {biometricCaps?.biometricType === 'face_id' ? '👤' : '🔐'}
                  </Text>
                </View>

                <Text style={[styles.dialogTitle, { color: inkPrimary }]}>
                  Enable {biometricCaps?.displayName || 'Biometric'} Login?
                </Text>

                <Text style={[styles.dialogDesc, { color: inkSecondary }]}>
                  Protect your Ashirwad partner account with hardware-grade{' '}
                  {biometricCaps?.displayName || 'biometric'} verification for instant sign-in.
                </Text>

                {biometricModalError && (
                  <View
                    style={[
                      styles.alertError,
                      {
                        width: '100%',
                        marginBottom: 12,
                        backgroundColor: isDark ? 'rgba(127, 29, 29, 0.42)' : '#fef2f2',
                        borderColor: isDark ? 'rgba(248, 113, 113, 0.5)' : '#fca5a5',
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 13 }}>⚠️</Text>
                    <Text
                      style={[
                        styles.alertErrorText,
                        { color: isDark ? '#fecaca' : '#b91c1c' },
                      ]}
                    >
                      {biometricModalError}
                    </Text>
                  </View>
                )}

                <View style={styles.dialogBtnCol}>
                  <TouchableOpacity
                    style={[styles.primaryActionBtn, { marginTop: 0 }]}
                    disabled={biometricPromptLoading}
                    onPress={handleConfirmBiometricEnrollment}
                  >
                    {biometricPromptLoading ? (
                      <ActivityIndicator color="#ffffff" size="small" />
                    ) : (
                      <Text style={styles.primaryBtnText}>
                        Enable {biometricCaps?.displayName || 'Biometrics'}
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.dialogSecondaryBtn,
                      { backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : '#f1f5f9' },
                    ]}
                    disabled={biometricPromptLoading}
                    onPress={handleSkipBiometricEnrollment}
                  >
                    <Text style={[styles.dialogSecondaryBtnText, { color: inkSecondary }]}>
                      Skip for Now
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          {pendingAuthData?.user?.id && (
            <AshirwadPinModal
              visible={showPostEnrollPinModal}
              mode="create"
              userId={pendingAuthData.user.id}
              title="Create Backup 4-Digit App PIN"
              subtitle={`Used for App Lock if ${
                biometricCaps?.displayName || 'Biometrics'
              } is unavailable or fails.`}
              onSuccess={async () => {
                const caps = biometricCaps || (await BiometricService.getCapabilities());
                setShowPostEnrollPinModal(false);
                await completeAuthenticatedLogin({
                  user: pendingAuthData.user,
                  token: pendingAuthData.token,
                  refreshToken: pendingAuthData.refreshToken,
                  authMethod: 'password_biometric',
                  biometricType: caps.biometricType,
                  locationData: pendingAuthData.locationData,
                });
                setPendingAuthData(null);
                onLoginSuccess?.();
              }}
              onCancel={async () => {
                const caps = biometricCaps || (await BiometricService.getCapabilities());
                setShowPostEnrollPinModal(false);
                await completeAuthenticatedLogin({
                  user: pendingAuthData.user,
                  token: pendingAuthData.token,
                  refreshToken: pendingAuthData.refreshToken,
                  authMethod: 'password_biometric',
                  biometricType: caps.biometricType,
                  locationData: pendingAuthData.locationData,
                });
                setPendingAuthData(null);
                onLoginSuccess?.();
              }}
            />
          )}

          <Modal
            visible={showForgotModal}
            animationType="slide"
            transparent={true}
            onRequestClose={() => setShowForgotModal(false)}
          >
            <View style={styles.modalBackdrop}>
              <View
                style={[
                  styles.forgotModalCard,
                  {
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#e2e8f0',
                  },
                ]}
              >
                <View
                  style={[
                    styles.forgotModalHeader,
                    { borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9' },
                  ]}
                >
                  <Text style={[styles.forgotModalTitle, { color: inkPrimary }]}>
                    Reset Password
                  </Text>
                  <TouchableOpacity
                    onPress={() => setShowForgotModal(false)}
                    style={[
                      styles.modalCloseCircle,
                      { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9' },
                    ]}
                  >
                    <Text style={{ fontSize: 13, color: inkMuted, fontWeight: '700' }}>✕</Text>
                  </TouchableOpacity>
                </View>

                {forgotModalError && (
                  <View
                    style={[
                      styles.alertError,
                      {
                        marginTop: 12,
                        marginBottom: 0,
                        backgroundColor: isDark ? 'rgba(127, 29, 29, 0.42)' : '#fef2f2',
                        borderColor: isDark ? 'rgba(248, 113, 113, 0.5)' : '#fca5a5',
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 13 }}>⚠️</Text>
                    <Text
                      style={[
                        styles.alertErrorText,
                        { color: isDark ? '#fecaca' : '#b91c1c' },
                      ]}
                    >
                      {forgotModalError}
                    </Text>
                  </View>
                )}

                {forgotModalSuccess && (
                  <View
                    style={[
                      styles.alertSuccess,
                      {
                        marginTop: 12,
                        marginBottom: 0,
                        backgroundColor: isDark ? 'rgba(20, 83, 45, 0.4)' : '#f0fdf4',
                        borderColor: isDark ? 'rgba(74, 222, 128, 0.5)' : '#86efac',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.alertSuccessText,
                        { color: isDark ? '#bbf7d0' : '#166534' },
                      ]}
                    >
                      ✓ {forgotModalSuccess}
                    </Text>
                  </View>
                )}

                {forgotStep === 'request' ? (
                  <View style={{ paddingVertical: 14, gap: 12 }}>
                    <Text style={[styles.dialogDesc, { textAlign: 'left', marginBottom: 4, color: inkSecondary }]}>
                      Enter your registered email address to receive a password reset link & 6-digit
                      recovery OTP.
                    </Text>

                    <View style={styles.inputGroup}>
                      <Text style={[styles.inputLabel, { color: inkPrimary }]}>
                        Registered Email
                      </Text>
                      <View
                        style={[
                          styles.inputBox,
                          { backgroundColor: inputBg, borderColor: inputBorder },
                        ]}
                      >
                        <TextInput
                          style={[styles.textInputInner, { color: inkPrimary }]}
                          placeholder="Enter registered email"
                          placeholderTextColor={inkMuted}
                          keyboardType="email-address"
                          inputMode="email"
                          autoCapitalize="none"
                          autoCorrect={false}
                          value={forgotEmail}
                          onChangeText={setForgotEmail}
                        />
                      </View>
                    </View>

                    <TouchableOpacity
                      style={[styles.primaryActionBtn, { marginTop: 0 }]}
                      onPress={handleSendPasswordReset}
                      disabled={forgotLoading}
                    >
                      {forgotLoading ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Send Reset Link →</Text>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{ alignSelf: 'center', marginTop: 2 }}
                      onPress={() => {
                        setForgotStep('sent');
                        setForgotModalError(null);
                        setForgotModalSuccess(null);
                      }}
                    >
                      <Text style={{ fontSize: 12.5, color: '#3b82f6', fontWeight: '700' }}>
                        Already have an OTP? Enter OTP →
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={{ paddingVertical: 14, gap: 12 }}>
                    <Text style={[styles.dialogDesc, { textAlign: 'left', marginBottom: 2, color: inkSecondary }]}>
                      Enter the 6-digit OTP code sent to{' '}
                      <Text style={{ fontWeight: '700', color: inkPrimary }}>{forgotEmail}</Text>{' '}
                      and set your new password.
                    </Text>

                    <View style={styles.inputGroup}>
                      <Text style={[styles.inputLabel, { color: inkPrimary }]}>
                        6-Digit OTP Code
                      </Text>
                      <View
                        style={[
                          styles.inputBox,
                          { backgroundColor: inputBg, borderColor: inputBorder },
                        ]}
                      >
                        <TextInput
                          style={[styles.textInputInner, { color: inkPrimary }]}
                          placeholder="000000"
                          placeholderTextColor={inkMuted}
                          keyboardType="number-pad"
                          maxLength={6}
                          value={forgotOtp}
                          onChangeText={setForgotOtp}
                        />
                      </View>
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={[styles.inputLabel, { color: inkPrimary }]}>New Password</Text>
                      <View
                        style={[
                          styles.inputBox,
                          { backgroundColor: inputBg, borderColor: inputBorder },
                        ]}
                      >
                        <TextInput
                          style={[styles.textInputInner, { color: inkPrimary }]}
                          placeholder="Min. 6 characters"
                          placeholderTextColor={inkMuted}
                          secureTextEntry={!showForgotPass}
                          autoCapitalize="none"
                          value={forgotNewPass}
                          onChangeText={setForgotNewPass}
                        />
                        <TouchableOpacity
                          onPress={() => setShowForgotPass(!showForgotPass)}
                          style={[
                            styles.eyeBtn,
                            { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0' },
                          ]}
                        >
                          <Text style={[styles.eyeBtnLabel, isDark && { color: '#93c5fd' }]}>
                            {showForgotPass ? 'Hide' : 'Show'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={[styles.inputLabel, { color: inkPrimary }]}>
                        Confirm New Password
                      </Text>
                      <View
                        style={[
                          styles.inputBox,
                          { backgroundColor: inputBg, borderColor: inputBorder },
                        ]}
                      >
                        <TextInput
                          style={[styles.textInputInner, { color: inkPrimary }]}
                          placeholder="Re-enter password"
                          placeholderTextColor={inkMuted}
                          secureTextEntry={!showForgotConfirmPass}
                          autoCapitalize="none"
                          value={forgotConfirmPass}
                          onChangeText={setForgotConfirmPass}
                        />
                        <TouchableOpacity
                          onPress={() => setShowForgotConfirmPass(!showForgotConfirmPass)}
                          style={[
                            styles.eyeBtn,
                            { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0' },
                          ]}
                        >
                          <Text style={[styles.eyeBtnLabel, isDark && { color: '#93c5fd' }]}>
                            {showForgotConfirmPass ? 'Hide' : 'Show'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <TouchableOpacity
                      style={[styles.primaryActionBtn, { marginTop: 2 }]}
                      onPress={handleCompletePasswordReset}
                      disabled={forgotLoading}
                    >
                      {forgotLoading ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Update Password & Sign In →</Text>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{ alignSelf: 'center' }}
                      onPress={() => {
                        setForgotStep('request');
                        setForgotModalError(null);
                        setForgotModalSuccess(null);
                      }}
                    >
                      <Text style={{ fontSize: 12.5, color: '#3b82f6', fontWeight: '700' }}>
                        ← Back to Email
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          </Modal>

          <AshirwadDevAuthModal
            visible={showDevAuthModal}
            onClose={() => setShowDevAuthModal(false)}
            onSelectRole={handleSelectDevRole}
          />
        </ScrollView>
      </SafeAreaView>
    </AnimatedAuthBackground>
  );
};

const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  minimalTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 4,
    zIndex: 10,
  },
  minimalBackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
  },
  minimalBackChevron: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: -2,
  },
  minimalBackLabel: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  minimalGpsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  gpsDotIndicator: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.25,
  },
  minimalGpsLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.2,
  },

  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 34,
    alignItems: 'center',
  },
  mainColumn: {
    width: '100%',
    maxWidth: 430,
  },

  brandHero: {
    alignItems: 'center',
    marginBottom: 16,
  },
  logoWrap: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  logoHalo: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1.5,
  },
  logoCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#f59e0b',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  devAuthTriggerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 11,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  devAuthFlask: {
    fontSize: 13,
  },
  devAuthTriggerText: {
    color: '#f8fafc',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  devAuthRoleBadge: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  devAuthRoleBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },

  segmentedWrap: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1.2,
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9.5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  segmentText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  segmentTextActive: {
    fontWeight: '800',
  },

  formCard: {
    width: '100%',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1.2,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  cardTopSheen: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1.4,
    borderRadius: 1,
  },

  // Compact Location Telemetry
  locStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderWidth: 1,
    marginBottom: 16,
  },
  locStripTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  locDeniedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1.2,
    marginBottom: 16,
  },
  locDeniedHeading: {
    fontSize: 12,
    fontWeight: '800',
  },
  locDeniedBody: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
    fontWeight: '500',
  },
  locRetryChip: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  locRetryChipText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
  },
  locVerifiedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  locVerifiedTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  locVerifiedSub: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1.5,
  },
  locBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  locBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },

  // Clean Executive Inputs
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: -0.1,
  },
  strengthLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 14,
    borderWidth: 1.2,
    paddingHorizontal: 14,
  },
  inputBoxFocused: {
    borderColor: '#ea580c',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 2,
  },
  textInputInner: {
    flex: 1,
    height: '100%',
    fontSize: 14.5,
    fontWeight: '500',
  },
  clearBtn: {
    padding: 5,
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  eyeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  eyeBtnLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0284c7',
  },
  strengthTrack: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 7,
  },
  strengthSeg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },

  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 8,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rememberBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rememberCheck: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  rememberText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  forgotInlineLink: {
    color: '#ea580c',
    fontSize: 12.5,
    fontWeight: '700',
  },

  alertError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  alertErrorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16.5,
  },
  alertSuccess: {
    borderWidth: 1.2,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 14,
    gap: 8,
  },
  alertSuccessText: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
  alertActionBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#15803d',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 7,
  },
  alertActionBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700',
  },

  primaryActionBtn: {
    backgroundColor: '#ea580c',
    height: 52,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.34,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  primaryBtnTopSheen: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1.2,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
    borderRadius: 1,
  },
  primaryBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  primaryBtnArrow: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  biometricCaption: {
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 10,
  },

  orDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 15,
    gap: 12,
  },
  orLine: {
    flex: 1,
    height: 1,
  },
  orLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  googleButton: {
    width: '100%',
    height: 50,
    borderRadius: 15,
    borderWidth: 1.2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  googleBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleGContainer: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleButtonText: {
    fontSize: 14.5,
    fontWeight: '700',
  },

  // Registration Step & Compliance
  regStepRow: {
    alignItems: 'center',
    marginBottom: 12,
  },
  regStepBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(234, 88, 12, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(234, 88, 12, 0.28)',
  },
  regStepBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ea580c',
  },
  guidelinesCard: {
    borderRadius: 16,
    borderWidth: 1.2,
    padding: 13,
    marginBottom: 15,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#b45309',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  guidelinesTopAccent: {
    position: 'absolute',
    top: 0,
    left: 14,
    right: 14,
    height: 2,
    borderRadius: 2,
  },
  guidelinesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  guidelinesTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  guidelinesIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guidelinesIconText: {
    fontSize: 13,
  },
  guidelinesTitle: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.45,
    flexShrink: 1,
  },
  guidelinesBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  guidelinesBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  guidelinesDivider: {
    height: 1,
    marginVertical: 10,
  },
  guidelinesList: {
    gap: 8,
  },
  guidelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 2,
  },
  guidelineHighlightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  guidelineBulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
    flexShrink: 0,
  },
  guidelineText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  guidelineStrong: {
    fontWeight: '900',
  },
  complianceBox: {
    borderRadius: 15,
    borderWidth: 1.2,
    padding: 13,
    marginBottom: 14,
    gap: 10,
  },
  complianceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  complianceHeading: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  policyBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  policyActionCard: {
    flex: 1,
    borderWidth: 1.2,
    paddingVertical: 9,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  policyActionText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },

  otpContainer: {
    alignItems: 'center',
    paddingVertical: 8,
    gap: 12,
  },
  otpTitle: {
    fontSize: 18,
    fontWeight: '900',
  },
  otpSub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  otpInputBox: {
    width: 200,
    fontSize: 24,
    letterSpacing: 8,
    textAlign: 'center',
    paddingVertical: 11,
    borderWidth: 1.6,
    borderRadius: 14,
    fontWeight: '900',
  },
  resendBtn: {
    paddingVertical: 4,
  },
  resendBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },

  bottomSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  bottomSwitchText: {
    fontSize: 13,
    fontWeight: '500',
  },
  bottomSwitchAction: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ea580c',
  },
  copyrightFooter: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 10,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 30, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 12,
  },
  dialogIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  dialogTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  dialogDesc: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  dialogBtnCol: {
    width: '100%',
    gap: 10,
  },
  dialogSecondaryBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 13,
    alignItems: 'center',
  },
  dialogSecondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  forgotModalCard: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 12,
  },
  forgotModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    paddingBottom: 12,
  },
  forgotModalTitle: {
    fontSize: 16.5,
    fontWeight: '800',
  },
  modalCloseCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
