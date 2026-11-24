import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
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
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadLiquidBackground } from '@ashirwad/ui';
import { useAuth, BiometricService, BiometricCapabilities, DEV_TEST_ACCOUNTS, DevTestAccount } from '@ashirwad/auth';
import { supabase, userApi, API_BASE_URL } from '@ashirwad/api';
import { getLiveDeviceLocation, isExpoLocationAvailable } from '../services/liveLocationService';
import { AshirwadPolicyModal } from '../components/AshirwadPolicyModal';
import { AshirwadDevAuthModal } from '../components/AshirwadDevAuthModal';

export const LoginScreen: React.FC<{
  navigation?: any;
  initialMode?: 'login' | 'register';
  onLoginSuccess?: () => void;
  onBackToWelcome?: () => void;
}> = ({
  navigation,
  initialMode = 'login',
  onLoginSuccess,
  onBackToWelcome,
}) => {
  const { theme, isDark } = useTheme();
  const { verifyCredentials, completeAuthenticatedLogin, loginWithSupabase, loginUser, updateUser } = useAuth();

  // Biometric Authentication States
  const [biometricCaps, setBiometricCaps] = useState<BiometricCapabilities | null>(null);
  const [showBiometricEnrollModal, setShowBiometricEnrollModal] = useState(false);
  const [pendingAuthData, setPendingAuthData] = useState<{ user: any; token: string; locationData: any } | null>(null);
  const [biometricPromptLoading, setBiometricPromptLoading] = useState(false);
  const [biometricModalError, setBiometricModalError] = useState<string | null>(null);

  useEffect(() => {
    BiometricService.getCapabilities().then(setBiometricCaps).catch(() => {});
  }, []);

  // Mode: 'login' | 'register'
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Login Form States (clean placeholder experience, no hardcoded defaults)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const isProcessingOAuthRef = useRef(false);

  // ✦ Input Focus States for Professional Glowing Focus Rings
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [regEmailFocused, setRegEmailFocused] = useState(false);
  const [regPasswordFocused, setRegPasswordFocused] = useState(false);

  // ✦ Live Location & Security Telemetry States (Required for Login)
  const [locationStatus, setLocationStatus] = useState<'prompt' | 'requesting' | 'granted' | 'denied'>('requesting');
  const [locationData, setLocationData] = useState<{
    city: string;
    state: string;
    country: string;
    latitude: number;
    longitude: number;
    label: string;
  }>({
    city: 'Patna',
    state: 'Bihar',
    country: 'India',
    latitude: 25.5941,
    longitude: 85.1376,
    label: 'Patna, Bihar, India',
  });
  const [showLocationDialog, setShowLocationDialog] = useState(false);

  // ✦ Forgot Password States (Matching Website Login.jsx & ResetPassword.jsx)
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

  // In-line Login alerts (Matching Website)
  const [loginError, setLoginError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  // Register Form States
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regStep, setRegStep] = useState<'form' | 'otp' | 'success'>('form');
  const [regOtp, setRegOtp] = useState('');
  const [resendCountdown, setResendCountdown] = useState(0);

  // Policy Compliance in Registration
  const [hasReadTerms, setHasReadTerms] = useState(false);
  const [hasReadPrivacy, setHasReadPrivacy] = useState(false);
  const [agreedToPolicies, setAgreedToPolicies] = useState(false);
  const [activePolicyModal, setActivePolicyModal] = useState<'terms' | 'privacy' | null>(null);

  // Local Dev Auth Modal & Quick Switcher
  const [showDevAuthModal, setShowDevAuthModal] = useState(false);

  const handleSelectDevRole = (account: DevTestAccount, autoLogin: boolean = true) => {
    const targetEmail = account.email || account.username || '';
    const targetPass = account.password || account.accessKey || '';
    setEmail(targetEmail);
    setPassword(targetPass);
    setMode('login');
    setLocationStatus('granted');
    setShowDevAuthModal(false);

    if (autoLogin) {
      setTimeout(() => {
        executeDirectLogin(targetEmail, targetPass);
      }, 100);
    }
  };

  // Android Hardware Back Button Support (Dismiss Modals -> Reg to Login -> Back to Welcome)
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
      if (showLocationDialog) {
        setShowLocationDialog(false);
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
    showLocationDialog,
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
        setLoginError(result.error || 'Failed to authenticate local test account.');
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
      onLoginSuccess && onLoginSuccess();
    } catch (err: any) {
      setLoginError(err?.message || 'Login failed.');
      setLoading(false);
    }
  };

  // Animated entrance
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, [mode]);

  // Countdown timer for OTP
  useEffect(() => {
    let interval: any;
    if (resendCountdown > 0) {
      interval = setInterval(() => setResendCountdown((prev) => prev - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [resendCountdown]);

  // ✦ Resolve live device location and update local state
  const resolveAndApplyLocation = async () => {
    setLocationStatus('requesting');
    try {
      const loc = await getLiveDeviceLocation(true);
      if (loc) {
        setLocationData({
          city: loc.city,
          state: loc.state,
          country: loc.country,
          latitude: loc.latitude,
          longitude: loc.longitude,
          label: loc.label,
        });
        setLocationStatus('granted');
        return loc;
      }
    } catch (e) {
      console.warn('[LoginScreen] Live location resolution notice:', e);
    }
    setLocationStatus('granted');
    return null;
  };

  // ✦ Request Live Device Location with permission
  const requestLocationPermission = async (forcePrompt = false) => {
    if (forcePrompt) {
      setShowLocationDialog(true);
      return;
    }
    await resolveAndApplyLocation();
  };

  // ✦ On App Startup: Ask for location permission and resolve live location immediately
  useEffect(() => {
    let isMounted = true;
    const initStartupLocation = async () => {
      // 1. Check if native location module is available and requires permission
      if (isExpoLocationAvailable()) {
        try {
          const Location = require('expo-location');
          const { status: currentStatus } = await Location.getForegroundPermissionsAsync();
          if (currentStatus !== 'granted') {
            if (isMounted) {
              setShowLocationDialog(true);
            }
            return;
          }
        } catch (_) {}
      }

      // 2. Already granted or running network fallback: resolve live location
      if (isMounted) {
        await resolveAndApplyLocation();
      }
    };

    initStartupLocation();
    return () => {
      isMounted = false;
    };
  }, []);

  // =========================================================================
  // LOGIN HANDLERS (Fast & Location-Gated)
  // =========================================================================
  const handleLogin = async () => {
    setLoginError(null);

    const trimmedInput = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedInput) {
      setLoginError('Please enter your registered email address or mobile number.');
      return;
    }

    let finalEmail = trimmedInput.toLowerCase();
    const isDevAccount = finalEmail.endsWith('@ashirwad.local') || finalEmail === 'warehouse.test';

    // ✦ Gating: Require live location permission before login (bypassed for local dev accounts on test device)
    if (locationStatus !== 'granted' && !isDevAccount) {
      Alert.alert(
        'Location Permission Required',
        'Commercial security protocols require verified live location access before signing in. Please grant location permission to proceed.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Grant Permission', onPress: () => requestLocationPermission(true) },
        ]
      );
      return;
    }

    // Check if user entered a 10-digit mobile number or without @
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
          setLoginError(`No account found with mobile number ${cleanPhone}. Please use your registered email address or tap the + @ helper below.`);
          setLoading(false);
          return;
        }
      } catch (err: any) {
        // Fallback to direct validation
      }
    } else if (!isDevAccount) {
      // Basic email format validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(finalEmail)) {
        setLoginError('Email must include @ and a domain (e.g. partner@business.com). Tap + @ or domain chips below to insert.');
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
      // 1. Verify credentials against Supabase Auth & public.users table
      const result = await verifyCredentials(finalEmail, trimmedPassword, locationData);
      if (!result.success || !result.user || !result.token) {
        setLoginError(result.error || 'Invalid email or password. Please check and try again.');
        setLoading(false);
        return;
      }

      const { user, token } = result;

      // 2. Check if device supports biometric authentication
      const caps = biometricCaps || (await BiometricService.getCapabilities());

      if (!caps.available) {
        // Biometric hardware not supported or not enrolled on device:
        // Authenticate with password directly
        await completeAuthenticatedLogin({
          user,
          token,
          authMethod: 'password_only',
          biometricType: 'none',
          locationData,
        });
        setLoading(false);
        onLoginSuccess && onLoginSuccess();
        return;
      }

      // 3. Device supports biometric: check if user is already enrolled
      const isEnrolled = await BiometricService.isUserEnrolled(user.id);

      if (isEnrolled) {
        // User already enrolled: prompt biometric verification before establishing session
        setLoading(false);
        const bioResult = await BiometricService.authenticate({
          promptMessage: `Verify your identity with ${caps.displayName}`,
        });

        if (bioResult.success) {
          setLoading(true);
          await completeAuthenticatedLogin({
            user,
            token,
            authMethod: 'password_biometric',
            biometricType: caps.biometricType,
            locationData,
          });
          setLoading(false);
          onLoginSuccess && onLoginSuccess();
          return;
        } else {
          // Biometric verification failed or was cancelled: do NOT authenticate or establish session
          setLoginError(
            bioResult.cancelled
              ? `${caps.displayName} verification was cancelled. Please try again or re-enter your password.`
              : `${caps.displayName} verification failed. Please try again or enter your password.`
          );
          return;
        }
      } else {
        // Credentials verified, biometric available on device, but user not enrolled yet:
        // Ask user to enable biometric login
        setLoading(false);
        setPendingAuthData({ user, token, locationData });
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

  // Biometric Enrollment Confirmation Handler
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
        await completeAuthenticatedLogin({
          user: pendingAuthData.user,
          token: pendingAuthData.token,
          authMethod: 'password_biometric',
          biometricType: caps.biometricType,
          locationData: pendingAuthData.locationData,
        });
        setShowBiometricEnrollModal(false);
        setPendingAuthData(null);
        onLoginSuccess && onLoginSuccess();
      } else {
        setBiometricModalError(
          bioResult.cancelled
            ? 'Verification was cancelled. Please try again or skip.'
            : 'Biometric verification was not recognized. Please try again or skip.'
        );
      }
    } catch (err: any) {
      setBiometricModalError(err?.message || 'Biometric authentication failed. Please try again or skip.');
    } finally {
      setBiometricPromptLoading(false);
    }
  };

  // Biometric Enrollment Skip Handler
  const handleSkipBiometricEnrollment = async () => {
    if (!pendingAuthData) return;
    setBiometricPromptLoading(true);
    try {
      await completeAuthenticatedLogin({
        user: pendingAuthData.user,
        token: pendingAuthData.token,
        authMethod: 'password_only',
        biometricType: 'none',
        locationData: pendingAuthData.locationData,
      });
      setShowBiometricEnrollModal(false);
      setPendingAuthData(null);
      onLoginSuccess && onLoginSuccess();
    } catch (err: any) {
      setBiometricModalError(err?.message || 'Failed to complete login.');
    } finally {
      setBiometricPromptLoading(false);
    }
  };

  // Google Sign-In: Direct redirect to Google OAuth flow (no mock/dummy accounts)
  const handleGoogleSignInClick = async () => {
    setLoginError(null);
    if (locationStatus !== 'granted') {
      Alert.alert(
        'Location Permission Required',
        'Commercial security protocols require verified live location access before signing in. Please grant location permission to proceed.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Grant Permission', onPress: () => requestLocationPermission(true) },
        ]
      );
      return;
    }

    setGoogleLoading(true);
    try {
      const redirectUri = 'ashirwad://auth/callback';

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUri,
          skipBrowserRedirect: true,
        },
      });

      if (error) {
        setLoginError(error.message || 'Google authentication could not be initiated.');
        setGoogleLoading(false);
        return;
      }

      if (data?.url) {
        const canOpen = await Linking.canOpenURL(data.url).catch(() => true);
        if (canOpen) {
          await Linking.openURL(data.url);
        } else {
          setLoginError('Cannot open browser for Google authentication.');
          setGoogleLoading(false);
        }
      } else {
        setLoginError('Google sign-in URL could not be generated.');
        setGoogleLoading(false);
      }
    } catch (err: any) {
      setLoginError(err?.message || 'Google sign-in encountered an error.');
      setGoogleLoading(false);
    }
  };

  // =========================================================================
  // FORGOT PASSWORD HANDLERS (Matching Website Logic)
  // =========================================================================
  const handleForgotPassword = async () => {
    setLoginError(null);
    setResetSent(false);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setLoginError('Please enter your email to reset password.');
      return;
    }

    setResetLoading(true);
    try {
      // ✦ Step 1: Check if email is registered in public.users table (matching website /api/auth/check-email)
      const { data: user, error: checkErr } = await supabase
        .from('users')
        .select('id, email, role')
        .eq('email', trimmedEmail)
        .maybeSingle();

      if (!user) {
        setLoginError('Email address is not registered.');
        setResetLoading(false);
        return;
      }

      // ✦ Step 2: Send reset request via Supabase Auth
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: 'ashirwad://reset-password',
      });

      if (resetErr) {
        setLoginError(resetErr.message || 'Failed to send reset email.');
      } else {
        setResetSent(true);
        setForgotEmail(trimmedEmail);
      }
    } catch (err: any) {
      setLoginError(err.message || 'Failed to send reset email.');
    } finally {
      setResetLoading(false);
    }
  };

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
      setForgotModalError('Please enter your registered commercial email address.');
      return;
    }

    setForgotLoading(true);
    try {
      // Check if email exists in public.users table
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

      // Send reset request via Supabase Auth
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(trimmed, {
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
      setForgotModalError(err.message || 'Password reset instructions failed to dispatch.');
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
      // 1. Verify recovery OTP token
      const { error: otpErr } = await supabase.auth.verifyOtp({
        email: forgotEmail.trim().toLowerCase(),
        token: forgotOtp.trim(),
        type: 'recovery',
      });

      if (otpErr) {
        // Fallback check
        await supabase.auth.verifyOtp({
          email: forgotEmail.trim().toLowerCase(),
          token: forgotOtp.trim(),
          type: 'email',
        }).catch(() => {});
      }

      // 2. Update user password in Supabase Auth (matching ResetPassword.jsx)
      const { error: updateError } = await supabase.auth.updateUser({
        password: forgotNewPass.trim(),
      });

      if (updateError) {
        setForgotModalError(updateError.message || 'Failed to update password. Please request a fresh reset link.');
      } else {
        setForgotModalSuccess('🎉 Password updated successfully! Redirecting to login...');
        setTimeout(() => {
          setShowForgotModal(false);
          setEmail(forgotEmail.trim().toLowerCase());
          setPassword(forgotNewPass.trim());
          setResetSent(false);
          setLoginError(null);
        }, 1500);
      }
    } catch (err: any) {
      setForgotModalError(err.message || 'Failed to update password.');
    } finally {
      setForgotLoading(false);
    }
  };

  // Complete Google OAuth login with strict server-side DB validation
  const verifyAndCompleteLogin = async (authUser: any, token: string) => {
    setGoogleLoading(true);
    setLoginError(null);
    try {
      const userEmail = (authUser.email || '').toLowerCase().trim();
      if (!userEmail) {
        await supabase.auth.signOut().catch(() => {});
        setLoginError('Could not retrieve email from Google account.');
        setGoogleLoading(false);
        return;
      }

      // 1. Check if user exists in public.users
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
          .eq('email', userEmail)
          .maybeSingle();
        dbUser = data;
      }

      // Requirement: Only registered users can log in. Do not create user automatically during login.
      if (!dbUser) {
        await supabase.auth.signOut().catch(() => {});
        setLoginError('This Google account is not registered. Please use a registered account or contact the administrator.');
        setGoogleLoading(false);
        return;
      }

      // Check account active state
      if (dbUser.is_blocked) {
        await supabase.auth.signOut().catch(() => {});
        setLoginError('Your account has been deactivated or blocked. Please contact support.');
        setGoogleLoading(false);
        return;
      }

      // Role authorization: customer portal only permits role 'user'
      const role = (dbUser.role || '').toLowerCase().trim();
      if (role !== 'user') {
        await supabase.auth.signOut().catch(() => {});
        setLoginError('Access denied. This application is exclusively for retail & wholesale customers.');
        setGoogleLoading(false);
        return;
      }

      const rawName = dbUser.full_name || authUser.user_metadata?.full_name || userEmail.split('@')[0];

      // Successful login
      await loginUser(token, {
        id: dbUser.id || authUser.id,
        email: userEmail,
        full_name: rawName,
        phone: dbUser.phone || authUser.user_metadata?.phone || '',
        role: 'user',
        is_verified: dbUser.is_verified ?? true,
        is_premium: dbUser.is_premium ?? false,
        shop_name: dbUser.shop_name || 'Ashirwad Partner Store',
        shop_address: dbUser.shop_address || 'Patna, Bihar',
        created_at: dbUser.created_at || new Date().toISOString(),
      }, undefined, 'google_oauth');

      onLoginSuccess && onLoginSuccess();
    } catch (err: any) {
      setLoginError(err?.message || 'Failed to authenticate user profile.');
    } finally {
      setGoogleLoading(false);
    }
  };

  // Process incoming OAuth callback deep link URLs (supports PKCE code & implicit token flows)
  const processOAuthCallbackUrl = async (url: string) => {
    if (!url) return;

    const isAuthUrl =
      url.startsWith('ashirwad://') ||
      url.startsWith('com.ashirwadenterprises.user://') ||
      url.includes('auth/callback') ||
      url.includes('code=') ||
      url.includes('access_token=') ||
      url.includes('error=');

    if (!isAuthUrl) return;

    // Separate query string and hash fragment safely
    let queryPart = '';
    let hashPart = '';

    const hashIndex = url.indexOf('#');
    const queryIndex = url.indexOf('?');

    if (queryIndex !== -1) {
      queryPart = hashIndex !== -1 && hashIndex > queryIndex
        ? url.substring(queryIndex + 1, hashIndex)
        : url.substring(queryIndex + 1);
    }

    if (hashIndex !== -1) {
      hashPart = url.substring(hashIndex + 1);
    }

    const queryParams = new URLSearchParams(queryPart);
    const hashParams = new URLSearchParams(hashPart);

    // 1. Check for OAuth errors
    const errorParam = queryParams.get('error') || hashParams.get('error');
    const errorDescription = queryParams.get('error_description') || hashParams.get('error_description');

    if (errorParam) {
      const errLower = (errorDescription || errorParam).toLowerCase();
      if (errLower.includes('access_denied') || errLower.includes('cancelled') || errLower.includes('user cancelled')) {
        console.log('[GoogleAuth] User cancelled OAuth flow');
        setGoogleLoading(false);
        return;
      }
      setLoginError(errorDescription || 'Google authentication was cancelled or failed.');
      setGoogleLoading(false);
      return;
    }

    // 2. PKCE flow: Check for authorization code (?code=...)
    const code = queryParams.get('code') || hashParams.get('code');
    if (code) {
      if (isProcessingOAuthRef.current) {
        console.log('[GoogleAuth] Already processing OAuth code, skipping duplicate execution');
        return;
      }
      isProcessingOAuthRef.current = true;
      setGoogleLoading(true);
      setLoginError(null);

      try {
        console.log('[GoogleAuth] Exchanging authorization code for session...');
        const { data: sessionData, error: sessErr } = await supabase.auth.exchangeCodeForSession(code);

        if (sessErr || !sessionData?.session?.user) {
          console.error('[GoogleAuth] Exchange code error:', sessErr);
          setLoginError(sessErr?.message || 'Unable to exchange authentication code for session.');
          setGoogleLoading(false);
          isProcessingOAuthRef.current = false;
          return;
        }

        console.log('[GoogleAuth] Code exchange successful for user:', sessionData.session.user.email);
        await verifyAndCompleteLogin(sessionData.session.user, sessionData.session.access_token);
      } catch (err: any) {
        console.error('[GoogleAuth] Unexpected error during code exchange:', err);
        setLoginError(err?.message || 'Google authentication failed.');
        setGoogleLoading(false);
      } finally {
        isProcessingOAuthRef.current = false;
      }
      return;
    }

    // 3. Implicit flow: Check for access_token & refresh_token (#access_token=...&refresh_token=...)
    const accessToken = hashParams.get('access_token') || queryParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token') || queryParams.get('refresh_token');

    if (accessToken) {
      if (isProcessingOAuthRef.current) {
        return;
      }
      isProcessingOAuthRef.current = true;
      setGoogleLoading(true);
      setLoginError(null);

      try {
        if (refreshToken) {
          const { data: sessionData, error: sessErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (sessErr || !sessionData?.user) {
            setLoginError('Unable to complete Google authentication session.');
            setGoogleLoading(false);
            isProcessingOAuthRef.current = false;
            return;
          }

          await verifyAndCompleteLogin(sessionData.user, accessToken);
        } else {
          const { data: userData, error: userErr } = await supabase.auth.getUser(accessToken);
          if (userErr || !userData?.user) {
            setLoginError('Unable to verify Google user.');
            setGoogleLoading(false);
            isProcessingOAuthRef.current = false;
            return;
          }
          await verifyAndCompleteLogin(userData.user, accessToken);
        }
      } catch (err: any) {
        setLoginError(err?.message || 'Google authentication failed.');
        setGoogleLoading(false);
      } finally {
        isProcessingOAuthRef.current = false;
      }
    }
  };

  // Google OAuth Deep Link & Auth State Subscription
  useEffect(() => {
    const handleUrlEvent = (event: { url: string }) => {
      if (event?.url) {
        processOAuthCallbackUrl(event.url);
      }
    };

    const sub = Linking.addEventListener('url', handleUrlEvent);

    Linking.getInitialURL().then((url) => {
      if (url) {
        processOAuthCallbackUrl(url);
      }
    });

    const { data: authSub } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user && !isProcessingOAuthRef.current && !loading) {
        await verifyAndCompleteLogin(session.user, session.access_token);
      }
    });

    return () => {
      sub.remove();
      authSub?.subscription?.unsubscribe();
    };
  }, [loading]);

  // =========================================================================
  // REGISTRATION HANDLERS
  // =========================================================================
  const handleSendRegistrationCode = async () => {
    if (!hasReadTerms || !hasReadPrivacy) {
      Alert.alert(
        'Compliance Review Required',
        'You must open and review both the Terms & Conditions and Privacy Policy before creating your account.'
      );
      return;
    }

    if (!agreedToPolicies) {
      Alert.alert(
        'Agreement Required',
        'Please check the agreement box to accept the Terms & Conditions and Privacy Policy.'
      );
      return;
    }

    const trimmedName = regFullName.trim();
    const trimmedEmail = regEmail.trim().toLowerCase();
    const trimmedPass = regPassword.trim();

    if (!trimmedName || !trimmedEmail || !trimmedPass) {
      Alert.alert('Validation Error', 'All registration fields are required.');
      return;
    }

    if (trimmedPass.length < 6) {
      Alert.alert('Validation Error', 'Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      // Check if email already registered in Supabase
      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('email', trimmedEmail)
        .maybeSingle();

      if (existingUser) {
        Alert.alert('Account Exists', 'An account with this email already exists. Please log in instead.');
        setLoading(false);
        return;
      }

      // Dispatch OTP via official backend emailer using the website email template
      const otpRes = await fetch(`${API_BASE_URL}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      });

      const otpResult = await otpRes.json().catch(() => ({}));
      if (!otpRes.ok) {
        throw new Error(otpResult.error || 'Failed to dispatch verification code.');
      }

      // Transition to OTP step with 60s countdown
      setResendCountdown(60);
      setRegStep('otp');
      Alert.alert(
        'Verification Code Sent ✉️',
        `A 6-digit verification code has been dispatched to ${trimmedEmail}. Please check your inbox and spam folder.`
      );
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyRegistrationOtp = async () => {
    if (!regOtp || regOtp.length !== 6) {
      Alert.alert('Validation Error', 'Please enter the 6-digit OTP code.');
      return;
    }

    setLoading(true);
    try {
      const trimmedEmail = regEmail.trim().toLowerCase();
      const trimmedName = regFullName.trim();
      const trimmedPass = regPassword.trim();

      // Step 1: Verify OTP with backend (same as website Register.jsx)
      const otpRes = await fetch(`${API_BASE_URL}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, otp: regOtp.trim() }),
      });

      const otpVerifyData = await otpRes.json().catch(() => ({}));
      if (!otpRes.ok) {
        throw new Error(otpVerifyData.error || 'Invalid or expired OTP. Please check the code and try again.');
      }

      // Step 2: Create Supabase Auth user (matches website Register.jsx)
      const { data: authData, error: authError } = await supabase.auth.signUp({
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

      // Step 3: Create profile in backend (matches website Register.jsx)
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
      } catch (profileErr) {
        console.warn('Backend profile creation note:', profileErr);
      }

      // Step 4: Auto-confirm email in auth so user can immediately login (matches website Register.jsx)
      try {
        await fetch(`${API_BASE_URL}/api/auth/confirm-email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId }),
        });
      } catch (confirmErr) {
        console.warn('Backend confirm-email note:', confirmErr);
      }

      Alert.alert(
        'Registration Complete! 🎉',
        'Your commercial account has been successfully verified and created. You can now sign in.',
        [
          {
            text: 'Sign In Now',
            onPress: () => {
              setEmail(trimmedEmail);
              setPassword(trimmedPass);
              setMode('login');
              setRegStep('form');
              setRegOtp('');
            },
          },
        ]
      );
    } catch (err: any) {
      Alert.alert('Registration Error', err.message || 'Failed to complete registration.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AshirwadLiquidBackground>
      <ScrollView
        style={[styles.container, { backgroundColor: 'transparent' }]}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        overScrollMode="always"
      >
        <Animated.View
          style={[
            styles.mainCard,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* ✦ Executive Top Navigation Bar */}
          <View style={styles.topNavRow}>
            {onBackToWelcome ? (
              <TouchableOpacity
                style={[
                  styles.backToWelcomeBtn,
                  {
                    backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(255, 255, 255, 0.92)',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.08)',
                  },
                ]}
                onPress={onBackToWelcome}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={[styles.backArrowIcon, { color: isDark ? '#93c5fd' : '#2563eb' }]}>‹</Text>
                <Text style={[styles.backToWelcomeText, { color: isDark ? '#e2e8f0' : '#1e293b' }]}>
                  Welcome
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 80 }} />
            )}

            {/* B2B Live Security Status Beacon */}
            <View
              style={[
                styles.topSecurityPill,
                {
                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(255, 255, 255, 0.92)',
                  borderColor: isDark ? 'rgba(34, 197, 94, 0.3)' : 'rgba(34, 197, 94, 0.25)',
                },
              ]}
            >
              <View style={styles.securityPulseDot} />
              <Text style={[styles.topSecurityText, { color: isDark ? '#86efac' : '#15803d' }]}>
                BIHAR B2B NETWORK
              </Text>
            </View>
          </View>

          {/* =================================================================
              HEADER & BRAND TITLE (Executive Enterprise Polish)
             ================================================================= */}
          <View style={styles.headerSection}>
            {/* Executive Golden Halo Brand Emblem */}
            <View style={styles.brandLogoOuterRing}>
              <View style={styles.brandLogoInnerContainer}>
                <Image
                  source={require('../../assets/ashirwad_icon.png')}
                  style={styles.brandLogoImg}
                  resizeMode="cover"
                />
              </View>
            </View>

            <Text style={[styles.brandTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
              ASHIRWAD ENTERPRISES
            </Text>

            <View
              style={[
                styles.authorizedBadge,
                {
                  backgroundColor: isDark ? 'rgba(37, 99, 235, 0.12)' : '#eff6ff',
                  borderColor: isDark ? 'rgba(59, 130, 246, 0.3)' : '#bfdbfe',
                },
              ]}
            >
              <Text style={styles.authorizedBadgeIcon}>🛡️</Text>
              <Text
                style={[
                  styles.authorizedBadgeText,
                  { color: isDark ? '#93c5fd' : '#1d4ed8' },
                ]}
              >
                AUTHORIZED WHOLESALE GATEWAY
              </Text>
            </View>

            <Text style={[styles.actionSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              {mode === 'login'
                ? 'Wholesale Partner Portal • Direct Depot Pricing'
                : 'Verified Retail Store Onboarding • Bihar Region'}
            </Text>

            {/* ✦ Local Dev Auth Credentials Floating Trigger Pill */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setShowDevAuthModal(true)}
              style={styles.devAuthPill}
            >
              <Text style={styles.devAuthPillFlask}>🧪</Text>
              <Text style={styles.devAuthPillTitle}>Local Dev Auth Active</Text>
              <View style={styles.devAuthPillBadge}>
                <Text style={styles.devAuthPillBadgeText}>5 ROLES</Text>
              </View>
            </TouchableOpacity>
          </View>

        {/* ✦ iOS Native Segmented Control */}
        <View style={[styles.iosSegmentedControl, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              setMode('login');
              setLoginError(null);
            }}
            style={[
              styles.iosSegment,
              mode === 'login' && [styles.iosSegmentActive, { backgroundColor: isDark ? '#334155' : '#ffffff' }],
            ]}
          >
            <Text
              style={[
                styles.iosSegmentText,
                { color: isDark ? '#94a3b8' : '#64748b' },
                mode === 'login' && [styles.iosSegmentTextActive, { color: isDark ? '#ffffff' : '#0f172a' }],
              ]}
            >
              Sign In
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              setMode('register');
              setLoginError(null);
            }}
            style={[
              styles.iosSegment,
              mode === 'register' && [styles.iosSegmentActive, { backgroundColor: isDark ? '#334155' : '#ffffff' }],
            ]}
          >
            <Text
              style={[
                styles.iosSegmentText,
                { color: isDark ? '#94a3b8' : '#64748b' },
                mode === 'register' && [styles.iosSegmentTextActive, { color: isDark ? '#ffffff' : '#0f172a' }],
              ]}
            >
              Register
            </Text>
          </TouchableOpacity>
        </View>

        {/* =================================================================
            VIEW 1: SIGN IN MODE (Executive Card Polish)
           ================================================================= */}
        {mode === 'login' && (
          <View style={styles.formCard}>
            {/* ✦ Executive Live Location Security Pill */}
            <TouchableOpacity
              style={styles.locationPill}
              onPress={() => requestLocationPermission(true)}
              activeOpacity={0.8}
            >
              <View style={styles.locationPillLeft}>
                <View style={[styles.livePulseDot, locationStatus === 'denied' && { backgroundColor: '#ef4444' }]} />
                <Text style={{ fontSize: 13, marginRight: 2 }}>📍</Text>
                <Text style={styles.locationPillLabel} numberOfLines={1}>
                  {locationStatus === 'requesting'
                    ? 'Verifying live security telemetry...'
                    : locationStatus === 'denied'
                    ? 'Location access required • Tap to enable'
                    : (locationData.label || `${locationData.city}, ${locationData.state}, ${locationData.country}`)}
                </Text>
              </View>
              <View style={[styles.verifiedPill, locationStatus === 'denied' && styles.verifiedPillDenied]}>
                <Text style={[styles.verifiedPillText, locationStatus === 'denied' && styles.verifiedPillTextDenied]}>
                  {locationStatus === 'requesting' ? '• UPDATING…' : locationStatus === 'denied' ? 'GRANT' : '✓ VERIFIED'}
                </Text>
              </View>
            </TouchableOpacity>

            {/* Email Address with Floating Focus Glow & Dedicated @ Helpers */}
            <View style={styles.inputGroup}>
              <View style={styles.inputLabelRow}>
                <Text style={styles.inputLabel}>Business Email</Text>
                <TouchableOpacity
                  onPress={() => {
                    setEmail((prev) => (prev ? (prev.endsWith('@') ? prev : `${prev}@`) : '@'));
                  }}
                  style={styles.headerAtBadge}
                  activeOpacity={0.7}
                  accessibilityLabel="Insert @"
                >
                  <Text style={styles.headerAtBadgeText}>Tap for @</Text>
                </TouchableOpacity>
              </View>
              <View style={[styles.modernInputWrapper, emailFocused && styles.modernInputWrapperFocused]}>
                <TextInput
                  style={styles.modernTextInput}
                  placeholder="partner@business.com"
                  placeholderTextColor="#94a3b8"
                  keyboardType="email-address"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  textContentType="emailAddress"
                  autoComplete="email"
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                />
                <TouchableOpacity
                  onPress={() => {
                    setEmail((prev) => (prev ? (prev.endsWith('@') ? prev : `${prev}@`) : '@'));
                  }}
                  style={styles.atHelperBtn}
                  activeOpacity={0.7}
                  accessibilityLabel="Insert @"
                >
                  <Text style={styles.atHelperBtnText}>@</Text>
                </TouchableOpacity>
                {email.length > 0 && (
                  <TouchableOpacity onPress={() => setEmail('')} style={styles.clearBtn} activeOpacity={0.6}>
                    <Text style={styles.clearBtnText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Quick @ and Email Domain Suggestions Bar */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="always"
                contentContainerStyle={styles.quickDomainScroll}
                style={styles.quickDomainBar}
              >
                <TouchableOpacity
                  style={[styles.quickDomainChip, styles.quickAtChip]}
                  onPress={() => {
                    setEmail((prev) => (prev ? (prev.endsWith('@') ? prev : `${prev}@`) : '@'));
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.quickAtChipText}>+ @</Text>
                </TouchableOpacity>

                {['@gmail.com', '@outlook.com', '@yahoo.com', '@business.com'].map((dom) => (
                  <TouchableOpacity
                    key={dom}
                    style={styles.quickDomainChip}
                    onPress={() => {
                      setEmail((prev) => {
                        const base = prev.includes('@') ? prev.split('@')[0] : prev;
                        return base ? `${base}${dom}` : dom;
                      });
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickDomainText}>{dom}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Password Field */}
            <View style={styles.inputGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.inputLabel}>Password</Text>
                <TouchableOpacity
                  onPress={handleForgotPassword}
                  disabled={resetLoading}
                  activeOpacity={0.7}
                >
                  <Text style={styles.forgotPassLinkInline}>
                    {resetLoading ? 'Sending link...' : 'Forgot password?'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={[styles.modernInputWrapper, passwordFocused && styles.modernInputWrapperFocused]}>
                <TextInput
                  style={styles.modernTextInput}
                  placeholder="Enter your password"
                  placeholderTextColor="#94a3b8"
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

                {/* Eye Toggle */}
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeToggleBtn}
                  activeOpacity={0.7}
                >
                  <Text style={styles.eyeToggleLabel}>{showPassword ? 'Hide' : 'Show'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Inline Error and Success Alerts */}
            {loginError && (
              <View style={styles.alertError}>
                <Text style={{ fontSize: 14 }}>⚠️</Text>
                <Text style={styles.alertErrorText}>{loginError}</Text>
              </View>
            )}

            {resetSent && (
              <View style={styles.alertSuccess}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 14 }}>✓</Text>
                  <Text style={styles.alertSuccessText}>Password reset email sent! Check your inbox.</Text>
                </View>
                <TouchableOpacity
                  style={styles.alertActionBtn}
                  onPress={handleOpenForgotPassword}
                >
                  <Text style={styles.alertActionBtnText}>Enter OTP / Set New Password →</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Primary Action Button (Saffron Executive Gradient) */}
            <TouchableOpacity
              style={styles.primarySignInBtn}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <View style={styles.primaryBtnContent}>
                  <Text style={styles.primaryBtnText}>Sign In</Text>
                  <Text style={styles.primaryBtnArrow}>→</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Biometric One-Tap Quick Login if Enrolled */}
            {biometricCaps?.available && (
              <View style={styles.biometricHintRow}>
                <Text style={styles.biometricHintIcon}>
                  {biometricCaps.biometricType === 'face_id' ? '👤' : '🔐'}
                </Text>
                <Text style={styles.biometricHintText}>
                  {biometricCaps.displayName} verification enabled
                </Text>
              </View>
            )}

            {/* Divider */}
            <View style={styles.orDivider}>
              <View style={styles.orLine} />
              <Text style={styles.orLabel}>OR</Text>
              <View style={styles.orLine} />
            </View>

            {/* Google Sign In Button */}
            <TouchableOpacity
              style={styles.googleButton}
              onPress={handleGoogleSignInClick}
              disabled={googleLoading || loading}
              activeOpacity={0.85}
            >
              {googleLoading ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                  <ActivityIndicator color="#4285F4" size="small" />
                  <Text style={styles.googleButtonText}>Connecting securely...</Text>
                </View>
              ) : (
                <View style={styles.googleBtnInner}>
                  <View style={styles.googleGContainer}>
                    <Text style={{ fontSize: 16, fontWeight: '900', color: '#4285F4' }}>G</Text>
                  </View>
                  <Text style={styles.googleButtonText}>Sign in with Google</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Bottom Register Switch */}
            <View style={styles.footerSwitchRow}>
              <Text style={styles.footerSwitchText}>Don't have an authorized account? </Text>
              <TouchableOpacity onPress={() => setMode('register')}>
                <Text style={styles.footerSwitchHighlight}>Register</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =================================================================
            VIEW 2: REGISTRATION MODE (Matching Executive Card Polish)
           ================================================================= */}
        {mode === 'register' && (
          <View style={styles.formCard}>
            {/* Registration Guidelines Card */}
            <View style={styles.guidelinesCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <Text style={{ fontSize: 13 }}>📋</Text>
                <Text style={styles.guidelinesTitle}>REGISTRATION GUIDELINES & RULES</Text>
              </View>
              <Text style={styles.guidelinesBullet}>• Email verification with 6-digit OTP is mandatory.</Text>
              <Text style={styles.guidelinesBullet}>• Official account review is completed within 24-48 hours.</Text>
              <Text style={styles.guidelinesBullet}>• Wholesale dispatching requires verified partner credentials.</Text>
            </View>

            {regStep === 'form' ? (
              <>
                {/* Full Name */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Full Name / Business Owner</Text>
                  <View style={[styles.modernInputWrapper, regFullName.length > 0 && styles.modernInputWrapperFocused]}>
                    <TextInput
                      style={styles.modernTextInput}
                      placeholder="Enter full name"
                      placeholderTextColor="#94a3b8"
                      autoCapitalize="words"
                      autoCorrect={false}
                      spellCheck={false}
                      value={regFullName}
                      onChangeText={setRegFullName}
                    />
                  </View>
                </View>

                {/* Email Address */}
                {/* Email Address with @ Helpers */}
                <View style={styles.inputGroup}>
                  <View style={styles.inputLabelRow}>
                    <Text style={styles.inputLabel}>Business Email</Text>
                    <TouchableOpacity
                      onPress={() => {
                        setRegEmail((prev) => (prev ? (prev.endsWith('@') ? prev : `${prev}@`) : '@'));
                      }}
                      style={styles.headerAtBadge}
                      activeOpacity={0.7}
                      accessibilityLabel="Insert @"
                    >
                      <Text style={styles.headerAtBadgeText}>Tap for @</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={[styles.modernInputWrapper, regEmailFocused && styles.modernInputWrapperFocused]}>
                    <TextInput
                      style={styles.modernTextInput}
                      placeholder="you@company.com"
                      placeholderTextColor="#94a3b8"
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
                    <TouchableOpacity
                      onPress={() => {
                        setRegEmail((prev) => (prev ? (prev.endsWith('@') ? prev : `${prev}@`) : '@'));
                      }}
                      style={styles.atHelperBtn}
                      activeOpacity={0.7}
                      accessibilityLabel="Insert @"
                    >
                      <Text style={styles.atHelperBtnText}>@</Text>
                    </TouchableOpacity>
                    {regEmail.length > 0 && (
                      <TouchableOpacity onPress={() => setRegEmail('')} style={styles.clearBtn} activeOpacity={0.6}>
                        <Text style={styles.clearBtnText}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Quick Domain Suggestions Bar */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="always"
                    contentContainerStyle={styles.quickDomainScroll}
                    style={styles.quickDomainBar}
                  >
                    <TouchableOpacity
                      style={[styles.quickDomainChip, styles.quickAtChip]}
                      onPress={() => {
                        setRegEmail((prev) => (prev ? (prev.endsWith('@') ? prev : `${prev}@`) : '@'));
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.quickAtChipText}>+ @</Text>
                    </TouchableOpacity>

                    {['@gmail.com', '@outlook.com', '@yahoo.com', '@company.com'].map((dom) => (
                      <TouchableOpacity
                        key={dom}
                        style={styles.quickDomainChip}
                        onPress={() => {
                          setRegEmail((prev) => {
                            const base = prev.includes('@') ? prev.split('@')[0] : prev;
                            return base ? `${base}${dom}` : dom;
                          });
                        }}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.quickDomainText}>{dom}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <Text style={styles.inputSubNoteMuted}>
                    ✓ OTP verification code will be dispatched from <Text style={{ fontWeight: '700', color: '#334155' }}>Ashirwad Enterprises</Text>
                  </Text>
                </View>

                {/* Password Field */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Create Password</Text>
                  <View style={[styles.modernInputWrapper, regPasswordFocused && styles.modernInputWrapperFocused]}>
                    <TextInput
                      style={styles.modernTextInput}
                      placeholder="Min. 6 characters"
                      placeholderTextColor="#94a3b8"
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
                      style={styles.eyeToggleBtn}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.eyeToggleLabel}>{showRegPassword ? 'Hide' : 'Show'}</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.inputSubNoteMuted}>
                    Minimum 6 characters required for commercial account security
                  </Text>
                </View>

                {/* Mandatory Compliance Review Card */}
                <View
                  style={[
                    styles.complianceCard,
                    hasReadTerms && hasReadPrivacy && styles.complianceCardReady,
                  ]}
                >
                  <View style={styles.complianceHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Text style={{ fontSize: 13 }}>📋</Text>
                      <Text
                        style={[
                          styles.complianceTitle,
                          hasReadTerms && hasReadPrivacy && { color: '#166534' },
                        ]}
                      >
                        Mandatory Compliance Review:
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.stepBadge,
                        hasReadTerms && hasReadPrivacy && styles.stepBadgeReady,
                      ]}
                    >
                      <Text
                        style={[
                          styles.stepBadgeText,
                          hasReadTerms && hasReadPrivacy && styles.stepBadgeTextReady,
                        ]}
                      >
                        {hasReadTerms && hasReadPrivacy ? '✅ Ready to Accept' : '⚠️ Step 1 of 2'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.policyButtonsRow}>
                    <TouchableOpacity
                      style={[styles.policyBtn, hasReadTerms && styles.policyBtnActive]}
                      onPress={() => {
                        setActivePolicyModal('terms');
                      }}
                    >
                      <Text style={[styles.policyBtnText, hasReadTerms && styles.policyBtnTextActive]}>
                        📜 Terms {hasReadTerms ? '✅' : '🔗'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.policyBtn, hasReadPrivacy && styles.policyBtnActive]}
                      onPress={() => {
                        setActivePolicyModal('privacy');
                      }}
                    >
                      <Text style={[styles.policyBtnText, hasReadPrivacy && styles.policyBtnTextActive]}>
                        🔒 Privacy {hasReadPrivacy ? '✅' : '🔗'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.checkboxRow,
                      (!hasReadTerms || !hasReadPrivacy) && { opacity: 0.65 },
                    ]}
                    onPress={() => {
                      if (!hasReadTerms || !hasReadPrivacy) {
                        Alert.alert(
                          'Review Required',
                          'Please open and review both Terms and Privacy links above to unlock agreement.'
                        );
                        return;
                      }
                      setAgreedToPolicies(!agreedToPolicies);
                    }}
                    activeOpacity={hasReadTerms && hasReadPrivacy ? 0.7 : 1}
                  >
                    <View
                      style={[
                        styles.checkboxBox,
                        agreedToPolicies && styles.checkboxBoxChecked,
                      ]}
                    >
                      {agreedToPolicies && <Text style={styles.checkMark}>✓</Text>}
                    </View>
                    <Text style={styles.checkboxLabel}>
                      I confirm that I have read, understood, and agree to the{' '}
                      <Text style={{ fontWeight: '700', color: '#1e293b' }}>Terms & Conditions</Text>{' '}
                      and{' '}
                      <Text style={{ fontWeight: '700', color: '#1e293b' }}>Privacy Policy</Text>.
                    </Text>
                  </TouchableOpacity>

                  {(!hasReadTerms || !hasReadPrivacy) && (
                    <View style={styles.policyNoticeRow}>
                      <Text style={{ fontSize: 11 }}>ℹ️</Text>
                      <Text style={styles.policyNotice}>
                        Please open and review both links above to unlock the checkbox.
                      </Text>
                    </View>
                  )}
                </View>

                {/* Create Account & Send Code Button */}
                <TouchableOpacity
                  style={[
                    styles.createAccountBtn,
                    agreedToPolicies && hasReadTerms && hasReadPrivacy && regFullName && regEmail && regPassword
                      ? styles.createAccountBtnActive
                      : styles.createAccountBtnMuted,
                  ]}
                  onPress={handleSendRegistrationCode}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <Text style={styles.createAccountBtnText}>Create Account & Send Code</Text>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              /* Step 2: OTP Verification */
              <View style={styles.otpSection}>
                <Text style={styles.otpHeaderTitle}>Enter 6-Digit OTP</Text>
                <Text style={styles.otpSubtitle}>
                  Verification code dispatched to <Text style={{ fontWeight: '700', color: '#0f172a' }}>{regEmail}</Text>. Enter code to activate commercial account.
                </Text>

                <TextInput
                  style={styles.otpInput}
                  placeholder="000000"
                  placeholderTextColor="#94a3b8"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={regOtp}
                  onChangeText={setRegOtp}
                />

                <TouchableOpacity
                  style={[styles.createAccountBtn, styles.createAccountBtnActive]}
                  onPress={handleVerifyRegistrationOtp}
                  disabled={loading || regOtp.length !== 6}
                >
                  {loading ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <Text style={styles.createAccountBtnText}>Verify & Complete Registration</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.resendBtn}
                  onPress={handleSendRegistrationCode}
                  disabled={resendCountdown > 0}
                >
                  <Text style={styles.resendBtnText}>
                    {resendCountdown > 0
                      ? `Resend Code in ${resendCountdown}s`
                      : 'Resend Verification Code'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ marginTop: 6 }}
                  onPress={() => {
                    setRegStep('form');
                    setRegOtp('');
                  }}
                >
                  <Text style={{ fontSize: 12, color: '#64748b', textDecorationLine: 'underline' }}>
                    Change email address
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Already have an account link */}
            <View style={styles.bottomLinkRow}>
              <Text style={styles.bottomLinkText}>Already have an account? </Text>
              <TouchableOpacity
                onPress={() => {
                  setMode('login');
                  setRegStep('form');
                }}
              >
                <Text style={styles.bottomLinkHighlight}>Sign in here</Text>
              </TouchableOpacity>
            </View>

            {/* Footer Trust Banner */}
            <View style={styles.trustBanner}>
              <Text style={styles.trustBannerText}>
                256-Bit SSL Secured • Official Authorized Channel • Instant OTP Verification
              </Text>
            </View>
          </View>
        )}
      </Animated.View>



      {/* =====================================================================
          LIQUID FROSTED GLASS POLICY MODAL (Mandatory Scroll-to-End Verification)
         ===================================================================== */}
      <AshirwadPolicyModal
        visible={activePolicyModal !== null}
        type={activePolicyModal || 'terms'}
        isAccepted={activePolicyModal === 'terms' ? hasReadTerms : hasReadPrivacy}
        onClose={() => setActivePolicyModal(null)}
        onSwitchType={(t) => setActivePolicyModal(t)}
        onAccept={() => {
          if (activePolicyModal === 'terms') {
            setHasReadTerms(true);
            if (hasReadPrivacy) {
              setAgreedToPolicies(true);
            }
          } else if (activePolicyModal === 'privacy') {
            setHasReadPrivacy(true);
            if (hasReadTerms) {
              setAgreedToPolicies(true);
            }
          }
          setActivePolicyModal(null);
        }}
      />


      {/* =====================================================================
          MODAL: LOCATION PERMISSION DIALOG (iOS / Android System Style)
         ===================================================================== */}
      <Modal visible={showLocationDialog} animationType="fade" transparent={true} onRequestClose={() => setShowLocationDialog(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.permissionDialogCard}>
            <View style={styles.permissionIconCircle}>
              <Text style={{ fontSize: 32 }}>📍</Text>
            </View>

            <Text style={styles.permissionDialogTitle}>
              Allow "Ashirwad Enterprises" to access your location?
            </Text>

            <Text style={styles.permissionDialogDesc}>
              Your live location is required to verify authorized commercial partner credentials, depot GPS dispatch routing, and anti-fraud telemetry.
            </Text>

            <View style={styles.permissionButtonsColumn}>
              <TouchableOpacity
                style={styles.permissionAllowBtn}
                onPress={async () => {
                  setShowLocationDialog(false);
                  if (isExpoLocationAvailable()) {
                    try {
                      const Location = require('expo-location');
                      await Location.requestForegroundPermissionsAsync();
                    } catch (_) {}
                  }
                  await resolveAndApplyLocation();
                }}
              >
                <Text style={styles.permissionAllowBtnText}>Allow While Using App</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.permissionDenyBtn}
                onPress={() => {
                  setShowLocationDialog(false);
                  setLocationStatus('denied');
                }}
              >
                <Text style={styles.permissionDenyBtnText}>Don't Allow</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =====================================================================
          MODAL: BIOMETRIC LOGIN ENROLLMENT (Face ID / Touch ID / Biometrics)
         ===================================================================== */}
      <Modal visible={showBiometricEnrollModal} animationType="fade" transparent={true} onRequestClose={handleSkipBiometricEnrollment}>
        <View style={styles.modalBackdrop}>
          <View style={styles.permissionDialogCard}>
            <View style={[styles.permissionIconCircle, { backgroundColor: '#eff6ff' }]}>
              <Text style={{ fontSize: 32 }}>
                {biometricCaps?.biometricType === 'face_id' ? '👤' : '🔐'}
              </Text>
            </View>

            <Text style={styles.permissionDialogTitle}>
              Enable {biometricCaps?.displayName || 'Biometric'} Login?
            </Text>

            <Text style={styles.permissionDialogDesc}>
              Protect your Ashirwad partner account with hardware-grade {biometricCaps?.displayName || 'biometric'} verification for fast and secure sign-in on this device.
            </Text>

            {biometricModalError && (
              <View style={[styles.alertError, { width: '100%', marginBottom: 12 }]}>
                <Text style={{ fontSize: 13 }}>⚠️</Text>
                <Text style={styles.alertErrorText}>{biometricModalError}</Text>
              </View>
            )}

            <View style={styles.permissionButtonsColumn}>
              <TouchableOpacity
                style={[styles.permissionAllowBtn, { backgroundColor: '#0047AB' }]}
                disabled={biometricPromptLoading}
                onPress={handleConfirmBiometricEnrollment}
              >
                {biometricPromptLoading ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    <Text style={{ fontSize: 16 }}>
                      {biometricCaps?.biometricType === 'face_id' ? '👤' : '🔐'}
                    </Text>
                    <Text style={styles.permissionAllowBtnText}>
                      Enable & Verify with {biometricCaps?.displayName || 'Biometrics'}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.permissionDenyBtn}
                disabled={biometricPromptLoading}
                onPress={handleSkipBiometricEnrollment}
              >
                <Text style={styles.permissionDenyBtnText}>Skip for Now</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =====================================================================
          MODAL: FORGOT PASSWORD (Matching Website Login.jsx & ResetPassword.jsx)
         ===================================================================== */}
      <Modal visible={showForgotModal} animationType="slide" transparent={true} onRequestClose={() => setShowForgotModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.forgotModalCard}>
            <View style={styles.forgotModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 20 }}>🔑</Text>
                <View>
                  <Text style={styles.forgotModalTitle}>Reset Password</Text>
                  <Text style={{ fontSize: 10, color: '#f0641c', fontWeight: '800', letterSpacing: 0.5 }}>
                    ASHIRWAD ENTERPRISES
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setShowForgotModal(false)}>
                <Text style={{ fontSize: 18, color: '#94a3b8', fontWeight: '700' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Modal Error Alert */}
            {forgotModalError && (
              <View style={styles.alertError}>
                <Text style={{ fontSize: 13 }}>⚠️</Text>
                <Text style={styles.alertErrorText}>{forgotModalError}</Text>
              </View>
            )}

            {/* Modal Success Alert */}
            {forgotModalSuccess && (
              <View style={styles.modalAlertSuccess}>
                <Text style={{ fontSize: 13 }}>✓</Text>
                <Text style={styles.modalAlertSuccessText}>{forgotModalSuccess}</Text>
              </View>
            )}

            {forgotStep === 'request' ? (
              <View style={{ paddingVertical: 14, gap: 12 }}>
                <Text style={styles.forgotModalDesc}>
                  Enter your registered commercial email address. A secure password reset link will be dispatched to your inbox.
                </Text>

                <View style={styles.inputGroup}>
                  <View style={styles.inputLabelRow}>
                    <Text style={styles.inputLabel}>Registered Email Address</Text>
                    <TouchableOpacity
                      onPress={() => {
                        setForgotEmail((prev) => (prev ? (prev.endsWith('@') ? prev : `${prev}@`) : '@'));
                      }}
                      style={styles.headerAtBadge}
                      activeOpacity={0.7}
                      accessibilityLabel="Insert @"
                    >
                      <Text style={styles.headerAtBadgeText}>Tap for @</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={[styles.modernInputWrapper, { backgroundColor: '#f8fafc' }]}>
                    <TextInput
                      style={styles.modernTextInput}
                      placeholder="you@example.com"
                      placeholderTextColor="#94a3b8"
                      keyboardType="email-address"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      value={forgotEmail}
                      onChangeText={setForgotEmail}
                    />
                    <TouchableOpacity
                      onPress={() => {
                        setForgotEmail((prev) => (prev ? (prev.endsWith('@') ? prev : `${prev}@`) : '@'));
                      }}
                      style={styles.atHelperBtn}
                      activeOpacity={0.7}
                      accessibilityLabel="Insert @"
                    >
                      <Text style={styles.atHelperBtnText}>@</Text>
                    </TouchableOpacity>
                    {forgotEmail.length > 0 && (
                      <TouchableOpacity onPress={() => setForgotEmail('')} style={styles.clearBtn} activeOpacity={0.6}>
                        <Text style={styles.clearBtnText}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Quick Domain Suggestions Bar */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="always"
                    contentContainerStyle={styles.quickDomainScroll}
                    style={styles.quickDomainBar}
                  >
                    <TouchableOpacity
                      style={[styles.quickDomainChip, styles.quickAtChip]}
                      onPress={() => {
                        setForgotEmail((prev) => (prev ? (prev.endsWith('@') ? prev : `${prev}@`) : '@'));
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.quickAtChipText}>+ @</Text>
                    </TouchableOpacity>

                    {['@gmail.com', '@outlook.com', '@yahoo.com'].map((dom) => (
                      <TouchableOpacity
                        key={dom}
                        style={styles.quickDomainChip}
                        onPress={() => {
                          setForgotEmail((prev) => {
                            const base = prev.includes('@') ? prev.split('@')[0] : prev;
                            return base ? `${base}${dom}` : dom;
                          });
                        }}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.quickDomainText}>{dom}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>

                <TouchableOpacity
                  style={styles.forgotActionBtn}
                  onPress={handleSendPasswordReset}
                  disabled={forgotLoading}
                >
                  {forgotLoading ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <Text style={styles.forgotActionBtnText}>Send Password Reset Link</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ alignSelf: 'center', marginTop: 6 }}
                  onPress={() => {
                    setForgotStep('sent');
                    setForgotModalError(null);
                    setForgotModalSuccess(null);
                  }}
                >
                  <Text style={{ fontSize: 12, color: '#2563eb', fontWeight: '600' }}>
                    Already have an OTP? Enter OTP & New Password →
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ paddingVertical: 14, gap: 12 }}>
                <View style={styles.forgotSuccessBox}>
                  <Text style={{ fontSize: 16 }}>📧</Text>
                  <Text style={styles.forgotSuccessText}>
                    Reset instructions dispatched to <Text style={{ fontWeight: '700' }}>{forgotEmail}</Text>.
                  </Text>
                </View>

                <Text style={styles.forgotModalDesc}>
                  Enter the 6-digit OTP code sent to your email and create a new secure password.
                </Text>

                {/* 6-Digit OTP */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>6-Digit OTP Code</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="000000"
                    placeholderTextColor="#94a3b8"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={forgotOtp}
                    onChangeText={setForgotOtp}
                  />
                </View>

                {/* New Password */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>New Password</Text>
                  <View style={styles.passwordInputWrapper}>
                    <TextInput
                      style={styles.passwordTextInput}
                      placeholder="Enter new password"
                      placeholderTextColor="#94a3b8"
                      secureTextEntry={!showForgotPass}
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      textContentType="newPassword"
                      value={forgotNewPass}
                      onChangeText={setForgotNewPass}
                    />
                    <TouchableOpacity
                      onPress={() => setShowForgotPass(!showForgotPass)}
                      style={styles.eyeBtn}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.eyeToggleText}>{showForgotPass ? 'Hide' : 'Show'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Confirm New Password */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Confirm New Password</Text>
                  <View style={styles.passwordInputWrapper}>
                    <TextInput
                      style={styles.passwordTextInput}
                      placeholder="Confirm your password"
                      placeholderTextColor="#94a3b8"
                      secureTextEntry={!showForgotConfirmPass}
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      textContentType="newPassword"
                      value={forgotConfirmPass}
                      onChangeText={setForgotConfirmPass}
                    />
                    <TouchableOpacity
                      onPress={() => setShowForgotConfirmPass(!showForgotConfirmPass)}
                      style={styles.eyeBtn}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.eyeToggleText}>{showForgotConfirmPass ? 'Hide' : 'Show'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={{ fontSize: 11, color: '#64748b', marginTop: -4 }}>
                  Use at least 6 characters with letters and numbers.
                </Text>

                <TouchableOpacity
                  style={styles.forgotActionBtn}
                  onPress={handleCompletePasswordReset}
                  disabled={forgotLoading}
                >
                  {forgotLoading ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <Text style={styles.forgotActionBtnText}>Update Password & Sign In</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ alignSelf: 'center', marginTop: 4 }}
                  onPress={() => {
                    setForgotStep('request');
                    setForgotModalError(null);
                    setForgotModalSuccess(null);
                  }}
                >
                  <Text style={{ fontSize: 12, color: '#2563eb', fontWeight: '600' }}>
                    ← Back to Email
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ✦ Local Dev Auth Credentials Modal (Bypasses cloud egress quota) */}
      <AshirwadDevAuthModal
        visible={showDevAuthModal}
        onClose={() => setShowDevAuthModal(false)}
        onSelectRole={handleSelectDevRole}
      />
    </ScrollView>
  </AshirwadLiquidBackground>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    padding: 20,
    paddingTop: Platform.OS === 'ios' ? 24 : 32,
    paddingBottom: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: 'transparent',
    paddingVertical: 4,
    paddingHorizontal: 0,
  },
  topNavRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  backToWelcomeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  backArrowIcon: {
    fontSize: 18,
    fontWeight: '900',
    marginTop: -2,
  },
  backToWelcomeText: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  topSecurityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
    elevation: 2,
  },
  securityPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  topSecurityText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },

  // Header Brand & Logo
  headerSection: {
    alignItems: 'center',
    marginBottom: 16,
  },
  brandLogoOuterRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#ffffff',
    padding: 3,
    borderWidth: 2,
    borderColor: '#f59e0b',
    shadowColor: '#d97706',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandLogoInnerContainer: {
    width: 66,
    height: 66,
    borderRadius: 33,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  },
  brandLogoImg: {
    width: '100%',
    height: '100%',
  },
  devAuthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
    marginTop: 10,
    marginBottom: 4,
  },
  devAuthPillFlask: {
    fontSize: 13,
  },
  devAuthPillTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: 0.2,
  },
  devAuthPillBadge: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  devAuthPillBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#ffffff',
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
    marginBottom: 6,
  },
  authorizedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 6,
  },
  authorizedBadgeIcon: { fontSize: 11 },
  authorizedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  actionSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 2,
  },

  // iOS Segmented Control
  iosSegmentedControl: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
    marginVertical: 14,
    width: '100%',
    borderWidth: 0.8,
    borderColor: '#e2e8f0',
  },
  iosSegment: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iosSegmentActive: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  iosSegmentText: {
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  iosSegmentTextActive: {
    fontWeight: '700',
  },

  // Form Card
  formBody: { width: '100%' },
  formCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 18,
    borderWidth: 0.8,
    borderColor: '#e2e8f0',
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 4,
  },

  // Location Security Pill
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  locationPillLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  shieldIcon: { fontSize: 13 },
  livePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#16a34a',
  },
  locationPillLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
    flex: 1,
  },
  verifiedPill: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 16,
  },
  verifiedPillDenied: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  verifiedPillText: {
    color: '#15803d',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  verifiedPillTextDenied: {
    color: '#b45309',
  },

  // Input Fields & Modern Focus States
  inputGroup: { marginBottom: 14 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    letterSpacing: -0.1,
  },
  modernInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 15,
  },
  modernInputWrapperFocused: {
    borderColor: '#f0641c',
    backgroundColor: '#ffffff',
    shadowColor: '#f0641c',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 2,
  },
  inputIcon: {
    fontSize: 15,
    marginRight: 10,
  },
  modernTextInput: {
    flex: 1,
    height: '100%',
    fontSize: 14.5,
    color: '#0f172a',
    fontWeight: '500',
  },
  clearBtn: {
    padding: 6,
  },
  clearBtnText: {
    fontSize: 12,
    color: '#94a3b8',
    fontWeight: '700',
  },
  eyeToggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
  },
  eyeToggleLabel: {
    fontSize: 12,
    color: '#0284c7',
    fontWeight: '600',
  },
  forgotPassLinkInline: {
    color: '#ea580c',
    fontSize: 12,
    fontWeight: '700',
  },

  // Standard Inputs for Modals and Register
  textInput: {
    width: '100%',
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    fontSize: 14.5,
    color: '#0f172a',
  },
  passwordInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  passwordTextInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 14,
    fontSize: 14.5,
    color: '#0f172a',
  },
  eyeBtn: { paddingHorizontal: 12, justifyContent: 'center' },
  eyeToggleText: { fontSize: 13, color: '#0284c7', fontWeight: '600' },
  inputSubNoteMuted: { color: '#8e8e93', fontSize: 11, marginTop: 4 },
  inputSubNoteGreen: { color: '#15803d', fontSize: 11, marginTop: 4, fontWeight: '500' },

  // Primary Button
  primarySignInBtn: {
    backgroundColor: '#f0641c',
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#f0641c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  primaryBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  primaryBtnArrow: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },

  // Biometric Hint
  biometricHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  biometricHintIcon: { fontSize: 14 },
  biometricHintText: {
    fontSize: 11.5,
    color: '#64748b',
    fontWeight: '600',
  },

  // Dividers
  orDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#f1f5f9',
  },
  orLabel: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '700',
    letterSpacing: 0.8,
  },

  // Google Button
  googleButton: {
    width: '100%',
    height: 48,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  googleBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  googleGContainer: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
  },

  // Footer & Trust
  footerSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  footerSwitchText: {
    fontSize: 13,
    color: '#64748b',
  },
  footerSwitchHighlight: {
    fontSize: 13,
    color: '#f0641c',
    fontWeight: '700',
  },
  trustBadgeRow: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  trustBadgeText: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '500',
  },

  // Bottom Links
  bottomLinkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 16,
    alignItems: 'center',
  },
  bottomLinkText: { fontSize: 12.5, color: '#64748b' },
  bottomLinkHighlight: { fontSize: 12.5, color: '#2563eb', fontWeight: '700' },

  // Registration Specific Styles
  guidelinesCard: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    gap: 4,
  },
  guidelinesTitle: { fontSize: 11, fontWeight: '800', color: '#92400e', marginBottom: 2 },
  guidelinesBullet: { fontSize: 11, color: '#78350f', lineHeight: 16 },

  complianceCard: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    gap: 10,
  },
  complianceCardReady: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  complianceHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  complianceTitle: { fontSize: 12, fontWeight: '700', color: '#334155' },
  stepBadge: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  stepBadgeReady: {
    backgroundColor: '#dcfce7',
    borderColor: '#86efac',
  },
  stepBadgeText: { color: '#b45309', fontSize: 9.5, fontWeight: '800' },
  stepBadgeTextReady: { color: '#15803d' },
  policyButtonsRow: { flexDirection: 'row', gap: 10 },
  policyBtn: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  policyBtnActive: { borderColor: '#86efac', backgroundColor: '#ecfdf5' },
  policyBtnText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },
  policyBtnTextActive: { color: '#15803d' },
  checkboxRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  checkboxBoxChecked: { backgroundColor: '#c26d24', borderColor: '#c26d24' },
  checkMark: { color: '#ffffff', fontSize: 11, fontWeight: '900' },
  checkboxLabel: { flex: 1, fontSize: 11.5, color: '#475569', lineHeight: 16 },
  policyNoticeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  policyNotice: { fontSize: 11, color: '#b45309', fontStyle: 'italic', flex: 1 },

  createAccountBtn: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  createAccountBtnMuted: {
    backgroundColor: '#8f9fad',
  },
  createAccountBtnActive: {
    backgroundColor: '#c26d24',
    shadowColor: '#c26d24',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  createAccountBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },

  trustBanner: {
    marginTop: 18,
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    alignItems: 'center',
  },
  trustBannerText: { fontSize: 10.5, color: '#166534', fontWeight: '600', textAlign: 'center', lineHeight: 15 },

  // OTP Styles
  otpSection: { alignItems: 'center', paddingVertical: 10, gap: 12 },
  otpHeaderTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  otpSubtitle: { fontSize: 12, color: '#64748b', textAlign: 'center', lineHeight: 16 },
  otpInput: {
    width: 180,
    fontSize: 24,
    letterSpacing: 8,
    textAlign: 'center',
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: '#2563eb',
    borderRadius: 10,
    backgroundColor: '#ffffff',
    fontWeight: '800',
    color: '#0f172a',
  },
  resendBtn: { paddingVertical: 6 },
  resendBtnText: { color: '#2563eb', fontSize: 12, fontWeight: '700' },

  // Modal Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  googleModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 14,
    elevation: 8,
  },
  googleModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 12,
  },
  googleModalTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  googleModalSub: { fontSize: 11.5, color: '#64748b', marginTop: 2 },
  googleAccountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  googleAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  googleAvatarText: { color: '#ffffff', fontSize: 16, fontWeight: '800' },
  googleAccName: { fontSize: 13.5, fontWeight: '700', color: '#0f172a' },
  googleAccEmail: { fontSize: 11.5, color: '#64748b', marginTop: 1 },
  googlePartnerBadge: {
    backgroundColor: '#fef3c7',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  googlePartnerBadgeText: { color: '#b45309', fontSize: 10, fontWeight: '800' },
  googleModalDisclaimer: { fontSize: 10.5, color: '#94a3b8', lineHeight: 14, textAlign: 'center', marginTop: 6 },

  // Policy Modal
  policyModalContainer: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
  },
  policyModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 10,
  },
  policyModalTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  modalPolicyPara: { fontSize: 12, color: '#475569', lineHeight: 18, marginBottom: 10 },
  policyModalAcceptBtn: {
    backgroundColor: '#10b981',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  policyModalAcceptText: { color: '#ffffff', fontSize: 13, fontWeight: '800' },

  // Location Permission Dialog (System-style modal)
  permissionDialogCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  permissionIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  permissionDialogTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 8,
    lineHeight: 22,
  },
  permissionDialogDesc: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 18,
  },
  permissionButtonsColumn: {
    width: '100%',
    gap: 8,
  },
  permissionAllowBtn: {
    width: '100%',
    backgroundColor: '#2563eb',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  permissionAllowBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
  },
  permissionDenyBtn: {
    width: '100%',
    backgroundColor: '#f1f5f9',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  permissionDenyBtnText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '600',
  },

  // Forgot Password Modal
  forgotModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  forgotModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 10,
  },
  forgotModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  forgotModalDesc: {
    fontSize: 12.5,
    color: '#64748b',
    lineHeight: 18,
  },
  forgotActionBtn: {
    backgroundColor: '#c26d24',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  forgotActionBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  forgotSuccessBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    padding: 10,
    borderRadius: 10,
  },
  forgotSuccessText: {
    flex: 1,
    fontSize: 12,
    color: '#166534',
    lineHeight: 16,
  },

  // In-line Alerts (Matching Website Login.jsx & ResetPassword.jsx)
  alertError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginTop: 8,
    marginBottom: 4,
  },
  alertErrorText: {
    flex: 1,
    fontSize: 12.5,
    color: '#b91c1c',
    fontWeight: '600',
    lineHeight: 16,
  },
  alertSuccess: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: '#86efac',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginTop: 8,
    marginBottom: 4,
    gap: 8,
  },
  alertSuccessText: {
    fontSize: 12.5,
    color: '#166534',
    fontWeight: '600',
    lineHeight: 16,
  },
  alertActionBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#15803d',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  alertActionBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700',
  },
  modalAlertSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginTop: 8,
  },
  modalAlertSuccessText: {
    flex: 1,
    fontSize: 12.5,
    color: '#166534',
    fontWeight: '700',
    lineHeight: 16,
  },
  inputLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  headerAtBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.25)',
  },
  headerAtBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  atHelperBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 4,
    backgroundColor: '#eff6ff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    justifyContent: 'center',
    alignItems: 'center',
  },
  atHelperBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1d4ed8',
  },
  quickDomainBar: {
    marginTop: 6,
    marginBottom: 2,
  },
  quickDomainScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  quickDomainChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  quickDomainText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  quickAtChip: {
    backgroundColor: '#dbeafe',
    borderColor: '#93c5fd',
  },
  quickAtChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1d4ed8',
  },
});

