import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { UserProfile, UserRole } from '@ashirwad/types';
import { setAuthTokens, clearAuthTokens, settingsApi, supabase, userApi, persistentCache } from '@ashirwad/api';
import { cleanCustomerName, isCustomerPremium } from '@ashirwad/utils';
import { BiometricService, BiometricType, BiometricCapabilities, BiometricAuthResult } from './biometric';
import { SessionService, AuthMethod, RestoredSession } from './session';

export { BiometricService, SessionService };
export type { BiometricType, BiometricCapabilities, BiometricAuthResult, AuthMethod, RestoredSession };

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
  error?: string;
}

interface AuthContextType extends AuthState {
  verifyCredentials: (email: string, password: string, locationData?: any) => Promise<VerifyCredentialsResult>;
  completeAuthenticatedLogin: (params: {
    user: UserProfile;
    token: string;
    authMethod: AuthMethod;
    biometricType?: BiometricType;
    locationData?: any;
  }) => Promise<void>;
  loginWithSupabase: (email: string, password: string, locationData?: any) => Promise<{ success: boolean; error?: string }>;
  loginUser: (token: string, user: UserProfile, deviceId?: string, authMethod?: AuthMethod) => Promise<boolean>;
  loginAdmin: (adminKey: string) => void;
  loginManager: (managerToken: string, managerData: any) => void;
  loginDeliveryPartner: (partnerId: string, token: string, partnerData: any) => void;
  loginWarehouse: (warehouseId: string, token: string, warehouseData: any) => void;
  updateUser: (data: Partial<UserProfile>) => void;
  refreshUser: () => Promise<void>;
  logout: (reason?: string) => void;
  activeSessionId?: string | null;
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

  const activeSessionIdRef = useRef<string | null>(null);

  // Restore persistent authenticated session on app launch
  useEffect(() => {
    let isMounted = true;

    async function initSession() {
      try {
        const restored = await SessionService.restoreSession();
        if (!isMounted) return;

        if (restored) {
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
          console.log(`[AuthProvider] Restored persistent session: ${restored.sessionId} (${restored.user.email})`);
        } else {
          activeSessionIdRef.current = null;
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

    return () => {
      isMounted = false;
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

  // Keep session synchronized: when app comes to foreground, update activity in database
  // Note: DO NOT log out on background, minimize, restart, or date rollover!
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active' && activeSessionIdRef.current) {
        SessionService.updateActivity(activeSessionIdRef.current).catch(() => {});
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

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
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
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
        await supabase.auth.signOut().catch(() => {});
        return {
          success: false,
          error: 'Account not found in partner registry. Please register first or contact customer support.',
        };
      }

      // 3. Check if user is blocked/deactivated
      if (dbUser.is_blocked) {
        await supabase.auth.signOut().catch(() => {});
        return {
          success: false,
          error: 'Your account has been deactivated or blocked. Please contact Ashirwad Enterprises support.',
        };
      }

      // 4. Role authorization: strictly role 'user' for retail app
      const userRole = (dbUser.role || '').toLowerCase().trim();
      if (userRole !== 'user') {
        await supabase.auth.signOut().catch(() => {});
        return {
          success: false,
          error: 'Access denied. This application is exclusively for retail & wholesale customers.',
        };
      }

      const userId = dbUser.id || authData.user.id;
      const rawName = dbUser.full_name || authData.user.user_metadata?.full_name || trimmedEmail.split('@')[0];
      const isPremium = isCustomerPremium({ ...dbUser, full_name: rawName, email: trimmedEmail });
      const cleanName = cleanCustomerName(rawName);

      const profile: UserProfile = {
        id: userId,
        email: trimmedEmail,
        full_name: cleanName,
        phone: dbUser.phone || authData.user.user_metadata?.phone || '',
        role: 'user',
        is_verified: dbUser.is_verified ?? true,
        is_premium: isPremium,
        can_order: dbUser.can_order ?? true,
        profile_photo_url: dbUser.profile_photo_url || null,
        shop_name: dbUser.shop_name || 'Ashirwad Partner Store',
        shop_address: dbUser.shop_address || 'Patna, Bihar',
        gstin: dbUser.gstin || '',
        created_at: dbUser.created_at || new Date().toISOString(),
      };

      const token = authData.session?.access_token || 'supabase_token_' + Date.now();

      return {
        success: true,
        user: profile,
        token,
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
    authMethod: AuthMethod;
    biometricType?: BiometricType;
    locationData?: any;
  }): Promise<void> => {
    const { user, token, authMethod, biometricType = 'none', locationData } = params;

    // Create session in DB and Keychain/Keystore
    const { sessionId } = await SessionService.createSession({
      user,
      token,
      authMethod,
      biometricType,
      locationData,
    });

    activeSessionIdRef.current = sessionId;
    setAuthTokens({ userToken: token });

    setState({
      isAuthenticated: true,
      role: 'user',
      user,
      token,
      loading: false,
      error: null,
    });

    console.log(`[Auth] User authenticated successfully: ${user.email} (Method: ${authMethod}, Session: ${sessionId})`);
  }, []);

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
        authMethod,
        biometricType,
        locationData,
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Login failed. Please try again.' };
    }
  }, [verifyCredentials, completeAuthenticatedLogin]);

  const loginUser = useCallback(async (token: string, user: UserProfile, deviceId?: string, authMethod: AuthMethod = 'password_only'): Promise<boolean> => {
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
        authMethod,
        biometricType: 'none',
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
      const dbUser = await userApi.getProfile(currentUser.id, currentUser.email);
      if (dbUser) {
        setState((prev) => ({
          ...prev,
          user: {
            ...prev.user!,
            ...dbUser,
            full_name: cleanCustomerName(dbUser.full_name || prev.user?.full_name || ''),
            is_premium: isCustomerPremium(dbUser),
          },
        }));
      }
    } catch (_) {}
  }, [state.user?.id, state.user?.email]);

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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
