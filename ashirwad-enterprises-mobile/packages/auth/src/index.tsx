import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { UserProfile, UserRole } from '@ashirwad/types';
import { setAuthTokens, clearAuthTokens, settingsApi, supabase, supabaseAuth, userApi, persistentCache } from '@ashirwad/api';
import { cleanCustomerName, isCustomerPremium } from '@ashirwad/utils';
import { BiometricService, BiometricType, BiometricCapabilities, BiometricAuthResult } from './biometric';
import {
  SessionService,
  AuthMethod,
  RestoredSession,
  safeStore,
  SECURE_KEY_SESSION_TOKEN,
  SECURE_KEY_REFRESH_TOKEN,
  SECURE_KEY_USER_PROFILE,
  SECURE_KEY_REVOKED_NOTICE,
} from './session';
import { AppLockService, AppLockConfig, AppLockTimeoutSeconds, PinVerificationResult } from './appLock';

let suppressAppLockUntilMs = 0;

/**
 * Temporarily skips automatic App Lock when leaving the app briefly for external flows
 * such as UPI payment apps on Android.
 */
export function suppressNextAppLock(durationMs = 180000): void {
  suppressAppLockUntilMs = Math.max(suppressAppLockUntilMs, Date.now() + durationMs);
}

export { BiometricService, SessionService, AppLockService, safeStore, SECURE_KEY_REVOKED_NOTICE, SECURE_KEY_SESSION_TOKEN };
export type {
  BiometricType,
  BiometricCapabilities,
  BiometricAuthResult,
  AuthMethod,
  RestoredSession,
  AppLockConfig,
  AppLockTimeoutSeconds,
  PinVerificationResult,
};

export interface DevTestAccount {
  role: 'user' | 'admin' | 'manager' | 'delivery_partner' | 'warehouse';
  name: string;
  email: string;
  aliasEmail?: string;
  username?: string;
  password: string;
  accessKey?: string;
  description: string;
  icon: string;
  badge: string;
  shop_name?: string;
  shop_address?: string;
  gstin?: string;
  phone?: string;
}

export const DEV_TEST_ACCOUNTS: Record<string, DevTestAccount> = {
  user: {
    role: 'user',
    name: 'Ashirwad Test Retailer',
    email: 'user.test@ashirwad.local',
    aliasEmail: 'user@ashirwad.local',
    password: 'TestPassword@123',
    description: 'B2B Retail partner with verified premium tier',
    icon: '👤',
    badge: 'User (Retailer)',
    shop_name: 'Ashirwad Test Retail Store',
    shop_address: 'Shop No. 12, Ashirwad Market, Main Road, Patna, Bihar',
    gstin: '10ABCDE1234F1Z5',
    phone: '9876543219',
  },
  admin: {
    role: 'admin',
    name: 'Ashirwad Master Admin',
    email: 'admin@ashirwad.local',
    password: 'Qk3uX9n7r2sP5w8yZa1cV4eB6mJ0tDs',
    accessKey: 'Qk3uX9n7r2sP5w8yZa1cV4eB6mJ0tDs',
    description: 'Full platform administrative access',
    icon: '🔐',
    badge: 'Admin',
    phone: '9876543210',
  },
  manager: {
    role: 'manager',
    name: 'Test Operational Manager',
    email: 'manager.test@ashirwad.local',
    aliasEmail: 'manager@ashirwad.local',
    password: 'ManagerPassword@123',
    description: 'Warehouse & operations managerial oversight',
    icon: '💼',
    badge: 'Manager',
    phone: '9876543211',
  },
  delivery: {
    role: 'delivery_partner',
    name: 'Test Delivery Partner',
    email: 'delivery.test@ashirwad.local',
    aliasEmail: 'delivery@ashirwad.local',
    password: 'DeliveryPassword@123',
    description: 'Active fleet driver for North Sector',
    icon: '🚚',
    badge: 'Delivery Partner',
    phone: '9876543212',
  },
  warehouse: {
    role: 'warehouse',
    name: 'Central Distribution Hub',
    username: 'warehouse.test',
    email: 'warehouse.test',
    aliasEmail: 'warehouse.test@ashirwad.local',
    password: 'WarehousePassword@123',
    description: 'Central regional distribution facility',
    icon: '🏭',
    badge: 'Warehouse',
    phone: '9876543213',
  },
};

export interface AuthState {
  isAuthenticated: boolean;
  role: UserRole | null;
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  error: string | null;
}

export interface VerifyCredentialsResult {
  success: boolean;
  user?: UserProfile;
  token?: string;
  refreshToken?: string;
  error?: string;
}

interface AuthContextType extends AuthState {
  verifyCredentials: (email: string, password: string, locationData?: any) => Promise<VerifyCredentialsResult>;
  completeAuthenticatedLogin: (params: {
    user: UserProfile;
    token: string;
    refreshToken?: string;
    authMethod: AuthMethod;
    biometricType?: BiometricType;
    locationData?: any;
  }) => Promise<void>;
  loginWithSupabase: (email: string, password: string, locationData?: any) => Promise<{ success: boolean; error?: string }>;
  loginUser: (token: string, user: UserProfile, deviceId?: string, authMethod?: AuthMethod, locationData?: any, refreshToken?: string) => Promise<boolean>;
  loginAdmin: (adminKey: string) => void;
  loginManager: (managerToken: string, managerData: any) => void;
  loginDeliveryPartner: (partnerId: string, token: string, partnerData: any) => void;
  loginWarehouse: (warehouseId: string, token: string, warehouseData: any) => void;
  updateUser: (data: Partial<UserProfile>) => void;
  refreshUser: () => Promise<void>;
  logout: (reason?: string) => void;
  activeSessionId?: string | null;
  isAppLocked: boolean;
  isPrivacyShielded: boolean;
  appLockConfig: AppLockConfig | null;
  unlockApp: () => void;
  lockApp: () => void;
  refreshAppLockConfig: () => Promise<AppLockConfig | null>;
  setBiometricPromptActive: (active: boolean) => void;
}

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  role: null,
  user: null,
  token: null,
  loading: true,
  error: null,
  verifyCredentials: async () => ({ success: false }),
  completeAuthenticatedLogin: async () => {},
  loginWithSupabase: async () => ({ success: false }),
  loginUser: async () => false,
  loginAdmin: () => {},
  loginManager: () => {},
  loginDeliveryPartner: () => {},
  loginWarehouse: () => {},
  updateUser: () => {},
  refreshUser: async () => {},
  logout: () => {},
  activeSessionId: null,
  isAppLocked: false,
  isPrivacyShielded: false,
  appLockConfig: null,
  unlockApp: () => {},
  lockApp: () => {},
  refreshAppLockConfig: async () => null,
  setBiometricPromptActive: () => {},
});

export const AuthProvider: React.FC<{ children?: React.ReactNode; initialRole?: UserRole }> = ({
  children,
  initialRole = 'user',
}) => {
  const [state, setState] = useState<AuthState>({
    isAuthenticated: false,
    role: null,
    user: null,
    token: null,
    loading: true,
    error: null,
  });

  const [isAppLocked, setIsAppLocked] = useState<boolean>(false);
  const [isPrivacyShielded, setIsPrivacyShielded] = useState<boolean>(false);
  const [appLockConfig, setAppLockConfig] = useState<AppLockConfig | null>(null);

  const activeSessionIdRef = useRef<string | null>(null);
  const appLockConfigRef = useRef<AppLockConfig | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState || 'active');
  const backgroundedAtRef = useRef<number | null>(null);
  const biometricPromptActiveRef = useRef<boolean>(false);
  const isAuthenticatedRef = useRef<boolean>(false);
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    appLockConfigRef.current = appLockConfig;
  }, [appLockConfig]);

  useEffect(() => {
    isAuthenticatedRef.current = state.isAuthenticated;
    userIdRef.current = state.user?.id || null;
  }, [state.isAuthenticated, state.user?.id]);

  const setBiometricPromptActive = useCallback((active: boolean) => {
    biometricPromptActiveRef.current = active;
  }, []);

  const refreshAppLockConfig = useCallback(async (overrideUserId?: string): Promise<AppLockConfig | null> => {
    const uid = overrideUserId || userIdRef.current;
    if (!uid) {
      appLockConfigRef.current = null;
      setAppLockConfig(null);
      return null;
    }
    const cfg = await AppLockService.getConfig(uid);
    appLockConfigRef.current = cfg;
    setAppLockConfig(cfg);
    return cfg;
  }, []);

  const unlockApp = useCallback(() => {
    backgroundedAtRef.current = null;
    setIsPrivacyShielded(false);
    setIsAppLocked(false);
  }, []);

  const lockApp = useCallback(() => {
    if (!isAuthenticatedRef.current) return;
    setIsAppLocked(true);
  }, []);

  // Restore persistent authenticated session on app launch (and enforce App Lock when reopened after closing)
  useEffect(() => {
    let isMounted = true;

    async function initSession() {
      try {
        const restored = await SessionService.restoreSession();
        if (!isMounted) return;

        if (restored) {
          const cfg = await AppLockService.getConfig(restored.user.id);
          const shouldLock = await AppLockService.shouldLockOnLaunch(restored.user.id);
          if (!isMounted) return;

          appLockConfigRef.current = cfg;
          setAppLockConfig(cfg);
          setIsAppLocked(shouldLock);

          activeSessionIdRef.current = restored.sessionId;
          setAuthTokens({ userToken: restored.token });
          setState({
            isAuthenticated: true,
            role: restored.role,
            user: restored.user,
            token: restored.token,
            loading: false,
            error: null,
          });
          console.log(`[AuthProvider] Restored persistent session: ${restored.sessionId} (${restored.user.email}) | AppLocked=${shouldLock}`);

          // Silently sync live verification / tier status from backend on app startup
          if (restored.role === 'user' && (restored.user?.id || restored.user?.email)) {
            userApi.getProfile(restored.user.id, restored.user.email, true).then(async (freshDbUser) => {
              if (!isMounted || !freshDbUser) return;
              const resolvedVerified = Boolean(freshDbUser.is_verified);
              const resolvedCanOrder = typeof (freshDbUser as any).can_order === 'boolean'
                ? (freshDbUser as any).can_order
                : resolvedVerified;
              const mergedUser: UserProfile = {
                ...restored.user,
                ...freshDbUser,
                full_name: cleanCustomerName(freshDbUser.full_name || restored.user.full_name || ''),
                is_verified: resolvedVerified,
                can_order: resolvedCanOrder,
                is_premium: isCustomerPremium(freshDbUser),
              };
              await safeStore.setItemAsync(SECURE_KEY_USER_PROFILE, JSON.stringify(mergedUser)).catch(() => {});
              setState((prev) => (prev.isAuthenticated ? { ...prev, user: mergedUser } : prev));
            }).catch(() => {});
          }
        } else {
          activeSessionIdRef.current = null;
          appLockConfigRef.current = null;
          setAppLockConfig(null);
          setIsAppLocked(false);
          setAuthTokens({ userToken: undefined });
          setState({
            isAuthenticated: false,
            role: null,
            user: null,
            token: null,
            loading: false,
            error: null,
          });
        }
      } catch (err: any) {
        if (!isMounted) return;
        setIsAppLocked(false);
        setState({
          isAuthenticated: false,
          role: null,
          user: null,
          token: null,
          loading: false,
          error: null,
        });
      }
    }

    initSession();

    const { data: authListener } = supabaseAuth.auth.onAuthStateChange(async (event, session) => {
      if (event === 'TOKEN_REFRESHED' && session?.access_token && isAuthenticatedRef.current) {
        setAuthTokens({ userToken: session.access_token });
        await safeStore.setItemAsync(SECURE_KEY_SESSION_TOKEN, session.access_token).catch(() => {});
        if (session.refresh_token) {
          await safeStore.setItemAsync(SECURE_KEY_REFRESH_TOKEN, session.refresh_token).catch(() => {});
        }
        setState((prev) => (prev.isAuthenticated ? { ...prev, token: session.access_token } : prev));
      }
    });

    return () => {
      isMounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  // Logout handler: terminates database session & clears persistent encrypted tokens
  const logout = useCallback((reason?: string | any) => {
    const validReason = typeof reason === 'string' && reason.trim() ? reason.trim() : 'Signed out by user';
    const uid = state.user?.id;
    const sid = activeSessionIdRef.current;

    if (sid) {
      SessionService.terminateSession(sid, uid, validReason).catch(() => {});
    }

    activeSessionIdRef.current = null;
    backgroundedAtRef.current = null;
    appLockConfigRef.current = null;
    setAppLockConfig(null);
    setIsAppLocked(false);
    setIsPrivacyShielded(false);
    clearAuthTokens();
    if (uid) {
      persistentCache.clearUserCache(uid).catch(() => {});
    }

    setState({
      isAuthenticated: false,
      role: null,
      user: null,
      token: null,
      loading: false,
      error: null,
    });
    console.log(`[AuthProvider] User logged out explicitly (${validReason}). Session terminated and user cache cleared.`);
  }, [state.user?.id]);

  // AppState lifecycle handler:
  // 1. Update session activity when active
  // 2. Apply privacy shield when app enters background/inactive (unless biometric prompt is open)
  // 3. Enforce App Lock cleanly when closed/backgrounded & reopened according to timeout
  useEffect(() => {
    const subscription = AppState.addEventListener('change', async (nextAppState: AppStateStatus) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextAppState;

      if (!isAuthenticatedRef.current) {
        setIsPrivacyShielded(false);
        return;
      }

      if (nextAppState === 'background') {
        const isSuppressed = Date.now() < suppressAppLockUntilMs;
        if (!biometricPromptActiveRef.current && !isSuppressed) {
          backgroundedAtRef.current = Date.now();
          const cfg = appLockConfigRef.current;
          if (cfg?.enabled) {
            setIsPrivacyShielded(true);
            if ((cfg.lockTimeoutSeconds ?? 0) === 0 && (cfg.hasPin || cfg.useBiometrics)) {
              setIsAppLocked(true);
            }
          }
        }
        return;
      }

      if (nextAppState === 'inactive') {
        if (!biometricPromptActiveRef.current && Date.now() >= suppressAppLockUntilMs && appLockConfigRef.current?.enabled) {
          setIsPrivacyShielded(true);
        }
        return;
      }

      if (nextAppState === 'active') {
        setIsPrivacyShielded(false);
        if (activeSessionIdRef.current) {
          SessionService.updateActivity(activeSessionIdRef.current).catch(() => {});
        }

        const isSuppressed = Date.now() < suppressAppLockUntilMs;
        suppressAppLockUntilMs = 0;
        const uid = userIdRef.current;
        if (!biometricPromptActiveRef.current && !isSuppressed && uid && prevState !== 'active') {
          const cfg = await AppLockService.getConfig(uid);
          appLockConfigRef.current = cfg;
          setAppLockConfig(cfg);

          if (cfg.enabled && (cfg.hasPin || cfg.useBiometrics)) {
            const timeoutMs = (cfg.lockTimeoutSeconds ?? 0) * 1000;
            if (backgroundedAtRef.current !== null) {
              const elapsed = Date.now() - backgroundedAtRef.current;
              if (elapsed >= timeoutMs) {
                setIsAppLocked(true);
              }
            }
          }
        }
        backgroundedAtRef.current = null;
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Continuous Active-Session Validation every 25 seconds (Website ProtectedRoute parity)
  useEffect(() => {
    if (!state.isAuthenticated || !state.user?.id) return;
    const uid = state.user.id;
    if (uid.startsWith('dev-')) return;

    let cancelled = false;
    const checkSession = async () => {
      const sid = activeSessionIdRef.current;
      if (!sid || cancelled) return;
      const validation = await SessionService.validateCurrentSession(uid, sid);
      if (!cancelled && validation && validation.valid === false) {
        const reason = validation.reason || 'Logged out due to new login on another device.';
        await safeStore.setItemAsync(SECURE_KEY_REVOKED_NOTICE, reason).catch(() => {});
        logout(reason);
      }
    };

    const interval = setInterval(checkSession, 25000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [state.isAuthenticated, state.user?.id, logout]);

  /**
   * Verify user credentials against Supabase Auth and database WITHOUT immediately establishing a session.
   * Allows the UI to perform biometric enrollment / verification before final session creation.
   */
  const verifyCredentials = useCallback(async (
    email: string,
    password: string,
    locationData?: any
  ): Promise<VerifyCredentialsResult> => {
    try {
      const trimmedEmail = email.trim().toLowerCase();
      const trimmedPassword = password.trim();

      if (!trimmedEmail || !trimmedPassword) {
        return { success: false, error: 'Please enter your registered email and password.' };
      }

      // 0. Check for Local Dev Test Accounts (Bypasses cloud egress quota • Local device only)
      const matchedDevKey = Object.keys(DEV_TEST_ACCOUNTS).find((k) => {
        const acc = DEV_TEST_ACCOUNTS[k];
        const emailMatches =
          trimmedEmail === acc.email.toLowerCase() ||
          (acc.aliasEmail && trimmedEmail === acc.aliasEmail.toLowerCase()) ||
          (acc.username && trimmedEmail === acc.username.toLowerCase());
        const passMatches =
          trimmedPassword === acc.password ||
          (acc.accessKey && trimmedPassword === acc.accessKey);
        return emailMatches && passMatches;
      });

      if (matchedDevKey) {
        const acc = DEV_TEST_ACCOUNTS[matchedDevKey];
        const profile: UserProfile = {
          id: `dev-${acc.role}-001`,
          email: acc.email,
          full_name: `${acc.name} [PREMIUM]`,
          phone: acc.phone || '9876543219',
          role: 'user',
          is_verified: true,
          is_premium: true,
          can_order: true,
          profile_photo_url: undefined,
          shop_name: acc.shop_name || 'Ashirwad Test Enterprise',
          shop_address: acc.shop_address || 'Shop No. 12, Ashirwad Market, Main Road, Patna, Bihar',
          gstin: acc.gstin || '10ABCDE1234F1Z5',
          created_at: '2026-01-01T00:00:00Z',
        };
        const token = `local_dev_token_${matchedDevKey}_${Date.now()}`;
        return {
          success: true,
          user: profile,
          token,
        };
      }

      // 1. Verify credentials directly with Supabase Auth
      const { data: authData, error: authError } = await supabaseAuth.auth.signInWithPassword({
        email: trimmedEmail,
        password: trimmedPassword,
      });

      if (authError || !authData?.user) {
        const errLower = (authError?.message || '').toLowerCase();
        if (errLower.includes('email not confirmed')) {
          return { success: false, error: 'Email address is not confirmed. Please check your inbox for confirmation link.' };
        }
        return { success: false, error: 'Invalid email or password. Please check and try again.' };
      }

      // 2. Fetch user profile from public.users table
      let dbUser: any = null;
      if (authData.user.id) {
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('id', authData.user.id)
          .maybeSingle();
        dbUser = data;
      }

      if (!dbUser) {
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('email', trimmedEmail)
          .maybeSingle();
        dbUser = data;
      }

      if (!dbUser) {
        await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
        return {
          success: false,
          error: 'Account not found in partner registry. Please register first or contact customer support.',
        };
      }

      // 3. Check if user is blocked/deactivated
      if (dbUser.is_blocked) {
        await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
        return {
          success: false,
          error: 'Your account has been deactivated or blocked. Please contact Ashirwad Enterprises support.',
        };
      }

      // 4. Role authorization: strictly role 'user' for retail app
      const userRole = (dbUser.role || '').toLowerCase().trim();
      if (userRole !== 'user') {
        await supabaseAuth.auth.signOut({ scope: 'local' }).catch(() => {});
        return {
          success: false,
          error: 'Access denied. This application is exclusively for retail & wholesale customers.',
        };
      }

      const userId = dbUser.id || authData.user.id;
      const rawName = dbUser.full_name || authData.user.user_metadata?.full_name || trimmedEmail.split('@')[0];
      const isPremium = isCustomerPremium({ ...dbUser, full_name: rawName, email: trimmedEmail });
      const cleanName = cleanCustomerName(rawName);

      const resolvedVerified = Boolean(dbUser.is_verified);
      const resolvedCanOrder = typeof (dbUser as any).can_order === 'boolean'
        ? (dbUser as any).can_order
        : resolvedVerified;

      const profile: UserProfile = {
        id: userId,
        email: trimmedEmail,
        full_name: cleanName,
        phone: dbUser.phone || authData.user.user_metadata?.phone || '',
        role: 'user',
        is_verified: resolvedVerified,
        is_premium: isPremium,
        can_order: resolvedCanOrder,
        profile_photo_url: dbUser.profile_photo_url || null,
        shop_name: dbUser.shop_name || 'Ashirwad Partner Store',
        shop_address: dbUser.shop_address || 'Patna, Bihar',
        gstin: dbUser.gstin || '',
        created_at: dbUser.created_at || new Date().toISOString(),
      };

      const token = authData.session?.access_token || 'supabase_token_' + Date.now();
      const refreshToken = authData.session?.refresh_token;

      return {
        success: true,
        user: profile,
        token,
        refreshToken,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Verification failed. Please check your connection and try again.',
      };
    }
  }, []);

  /**
   * Finalize authentication after successful credential + biometric verification.
   * Creates the new session in the database and enters the app.
   */
  const completeAuthenticatedLogin = useCallback(async (params: {
    user: UserProfile;
    token: string;
    refreshToken?: string;
    authMethod: AuthMethod;
    biometricType?: BiometricType;
    locationData?: any;
  }): Promise<void> => {
    const { user, token, refreshToken, authMethod, biometricType = 'none', locationData } = params;

    // Single-Session Token Cleanup: invalidate other Supabase refresh tokens for this account (Website parity)
    if (token && !token.startsWith('local_dev_token_')) {
      try {
        await supabaseAuth.auth.signOut({ scope: 'others' });
      } catch (_) {}
    }

    // Create session in DB and Keychain/Keystore
    const { sessionId } = await SessionService.createSession({
      user,
      token,
      refreshToken,
      authMethod,
      biometricType,
      locationData,
    });

    activeSessionIdRef.current = sessionId;
    setAuthTokens({ userToken: token });
    setIsAppLocked(false);
    setIsPrivacyShielded(false);
    backgroundedAtRef.current = null;
    await refreshAppLockConfig(user.id);

    setState({
      isAuthenticated: true,
      role: 'user',
      user,
      token,
      loading: false,
      error: null,
    });

    console.log(`[Auth] User authenticated successfully: ${user.email} (Method: ${authMethod}, Session: ${sessionId})`);
  }, [refreshAppLockConfig]);

  /**
   * Complete login flow with Supabase. Checks credentials, checks biometric enrollment,
   * requests biometric verification if enabled, and creates the session.
   */
  const loginWithSupabase = useCallback(async (
    email: string,
    password: string,
    locationData?: any
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const verifyResult = await verifyCredentials(email, password, locationData);
      if (!verifyResult.success || !verifyResult.user || !verifyResult.token) {
        return { success: false, error: verifyResult.error || 'Invalid credentials' };
      }

      const { user, token } = verifyResult;

      // Check biometric capabilities & user enrollment
      const capabilities = await BiometricService.getCapabilities();
      const isEnrolled = await BiometricService.isUserEnrolled(user.id);

      let authMethod: AuthMethod = 'password_only';
      let biometricType: BiometricType = 'none';

      if (capabilities.available && isEnrolled) {
        // Biometric prompt
        const bioResult = await BiometricService.authenticate({
          promptMessage: `Verify your identity with ${capabilities.displayName}`,
        });

        if (!bioResult.success) {
          return {
            success: false,
            error: bioResult.error || 'Biometric authentication was cancelled or failed.',
          };
        }

        authMethod = 'password_biometric';
        biometricType = capabilities.biometricType;
      }

      await completeAuthenticatedLogin({
        user,
        token,
        refreshToken: verifyResult.refreshToken,
        authMethod,
        biometricType,
        locationData,
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Login failed. Please try again.' };
    }
  }, [verifyCredentials, completeAuthenticatedLogin]);

  const loginUser = useCallback(async (token: string, user: UserProfile, deviceId?: string, authMethod: AuthMethod = 'password_only', locationData?: any, refreshToken?: string): Promise<boolean> => {
    try {
      const rawName = user.full_name || '';
      const isPremium = isCustomerPremium(user);
      const cleanName = cleanCustomerName(rawName);

      const cleanUser: UserProfile = {
        ...user,
        full_name: cleanName,
        is_premium: isPremium,
      };

      await completeAuthenticatedLogin({
        user: cleanUser,
        token,
        refreshToken,
        authMethod,
        biometricType: 'none',
        locationData,
      });

      if (deviceId) {
        try {
          settingsApi.enforceSession(user.id, {
            deviceId,
            deviceName: 'Mobile Client',
            platform: 'mobile',
          }).catch(() => {});
        } catch (_) {}
      }

      return true;
    } catch (err: any) {
      setState((prev) => ({ ...prev, error: err?.message || 'Login failed' }));
      return false;
    }
  }, [completeAuthenticatedLogin]);

  const loginAdmin = useCallback((adminKey: string) => {
    setAuthTokens({ adminKey });
    setState({
      isAuthenticated: true,
      role: 'admin',
      user: {
        id: 'admin',
        email: 'admin@ashirwadenterprises.com',
        full_name: 'Ashirwad Enterprises Admin',
        role: 'user',
        is_verified: true,
      },
      token: adminKey,
      loading: false,
      error: null,
    });
  }, []);

  const loginManager = useCallback((managerToken: string, managerData: any) => {
    setAuthTokens({ managerToken });
    setState({
      isAuthenticated: true,
      role: 'manager',
      user: managerData,
      token: managerToken,
      loading: false,
      error: null,
    });
  }, []);

  const loginDeliveryPartner = useCallback((partnerId: string, token: string, partnerData: any) => {
    setAuthTokens({ deliveryPartnerId: partnerId, deliveryToken: token });
    setState({
      isAuthenticated: true,
      role: 'delivery_partner',
      user: partnerData,
      token,
      loading: false,
      error: null,
    });
  }, []);

  const loginWarehouse = useCallback((warehouseId: string, token: string, warehouseData: any) => {
    setAuthTokens({ warehouseId, warehouseToken: token });
    setState({
      isAuthenticated: true,
      role: 'warehouse',
      user: warehouseData,
      token,
      loading: false,
      error: null,
    });
  }, []);

  const updateUser = useCallback((data: Partial<UserProfile>) => {
    setState((prev) => {
      if (!prev.user) return prev;
      const updated = { ...prev.user, ...data };
      if (data.full_name) {
        updated.full_name = cleanCustomerName(data.full_name);
        updated.is_premium = isCustomerPremium(updated);
      }
      return { ...prev, user: updated };
    });
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const currentUser = state.user;
      if (!currentUser?.id && !currentUser?.email) return;
      const dbUser = await userApi.getProfile(currentUser.id, currentUser.email, true);
      if (dbUser) {
        const resolvedVerified = Boolean(dbUser.is_verified);
        const resolvedCanOrder = typeof (dbUser as any).can_order === 'boolean'
          ? (dbUser as any).can_order
          : resolvedVerified;
        const merged: UserProfile = {
          ...currentUser,
          ...dbUser,
          full_name: cleanCustomerName(dbUser.full_name || currentUser.full_name || ''),
          is_verified: resolvedVerified,
          can_order: resolvedCanOrder,
          is_premium: isCustomerPremium(dbUser),
        };
        await safeStore.setItemAsync(SECURE_KEY_USER_PROFILE, JSON.stringify(merged)).catch(() => {});
        setState((prev) => ({
          ...prev,
          user: merged,
        }));
      }
    } catch (_) {}
  }, [state.user]);

  return (
    <AuthContext.Provider
      value={{
        ...state,
        verifyCredentials,
        completeAuthenticatedLogin,
        loginWithSupabase,
        loginUser,
        loginAdmin,
        loginManager,
        loginDeliveryPartner,
        loginWarehouse,
        updateUser,
        refreshUser,
        logout,
        activeSessionId: activeSessionIdRef.current,
        isAppLocked,
        isPrivacyShielded,
        appLockConfig,
        unlockApp,
        lockApp,
        refreshAppLockConfig: () => refreshAppLockConfig(),
        setBiometricPromptActive,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
