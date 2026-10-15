import { Platform, Dimensions } from 'react-native';
import { supabase } from '@ashirwad/api';
import { UserProfile, UserRole } from '@ashirwad/types';
import { BiometricType } from './biometric';

// Safe dynamic resolution for native modules
let SecureStore: typeof import('expo-secure-store') | null = null;
try {
  SecureStore = require('expo-secure-store');
} catch (_) {}

let FileSystem: typeof import('expo-file-system') | null = null;
try {
  FileSystem = require('expo-file-system');
} catch (_) {}

let Application: typeof import('expo-application') | null = null;
try {
  Application = require('expo-application');
} catch (_) {}

let Device: typeof import('expo-device') | null = null;
try {
  Device = require('expo-device');
} catch (_) {}

// -------------------------------------------------------------
// SecureStore / Persistent Storage Keys
// -------------------------------------------------------------
export const SECURE_KEY_SESSION_TOKEN = 'ashirwad_sec_session_token';
export const SECURE_KEY_SESSION_ID = 'ashirwad_sec_session_id';
export const SECURE_KEY_USER_ID = 'ashirwad_sec_user_id';
export const SECURE_KEY_DEVICE_ID = 'ashirwad_sec_device_id';
export const SECURE_KEY_USER_PROFILE = 'ashirwad_sec_user_profile';
export const SECURE_KEY_USER_ROLE = 'ashirwad_sec_user_role';
export const SECURE_KEY_EXPLICIT_LOGOUT = 'ashirwad_sec_explicit_logout';

export type AuthMethod = 'password_biometric' | 'password_only' | 'google_oauth';

export interface RestoredSession {
  sessionId: string;
  token: string;
  user: UserProfile;
  role: UserRole;
}

// Persistent Storage Vault on FileSystem for 100% resilience across app restarts, reboots & backgrounding
const VAULT_FILE_NAME = '.ashirwad_auth_vault.json';
const memoryStore = new Map<string, string>();

async function getVaultPath(): Promise<string | null> {
  try {
    if (FileSystem?.documentDirectory) {
      return `${FileSystem.documentDirectory}${VAULT_FILE_NAME}`;
    }
  } catch (_) {}
  return null;
}

async function readVault(): Promise<Record<string, string>> {
  try {
    const path = await getVaultPath();
    if (!path || !FileSystem) return {};
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return {};
    const raw = await FileSystem.readAsStringAsync(path);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch (_) {
    return {};
  }
}

async function writeVault(data: Record<string, string>): Promise<void> {
  try {
    const path = await getVaultPath();
    if (!path || !FileSystem) return;
    await FileSystem.writeAsStringAsync(path, JSON.stringify(data));
  } catch (_) {}
}

export const safeStore = {
  isSecureStoreAvailable: async (): Promise<boolean> => {
    try {
      if (SecureStore && typeof SecureStore.isAvailableAsync === 'function') {
        return await SecureStore.isAvailableAsync();
      }
    } catch (_) {}
    return false;
  },
  getItemAsync: async (key: string): Promise<string | null> => {
    // 1. Try SecureStore (Keychain / Keystore)
    try {
      if (await safeStore.isSecureStoreAvailable()) {
        const val = await SecureStore!.getItemAsync(key);
        if (val !== null && val !== undefined) {
          memoryStore.set(key, val);
          return val;
        }
      }
    } catch (_) {}

    // 2. Try Persistent FileSystem Vault
    try {
      const vault = await readVault();
      if (vault[key] !== undefined && vault[key] !== null) {
        memoryStore.set(key, vault[key]);
        return vault[key];
      }
    } catch (_) {}

    // 3. Try In-Memory Cache
    return memoryStore.get(key) || null;
  },
  setItemAsync: async (key: string, value: string): Promise<void> => {
    memoryStore.set(key, value);

    // Write to SecureStore
    try {
      if (await safeStore.isSecureStoreAvailable()) {
        await SecureStore!.setItemAsync(key, value);
      }
    } catch (_) {}

    // Write to FileSystem Persistent Vault
    try {
      const vault = await readVault();
      vault[key] = value;
      await writeVault(vault);
    } catch (_) {}
  },
  deleteItemAsync: async (key: string): Promise<void> => {
    memoryStore.delete(key);

    // Delete from SecureStore
    try {
      if (await safeStore.isSecureStoreAvailable()) {
        await SecureStore!.deleteItemAsync(key);
      }
    } catch (_) {}

    // Delete from FileSystem Vault
    try {
      const vault = await readVault();
      if (key in vault) {
        delete vault[key];
        await writeVault(vault);
      }
    } catch (_) {}
  },
  clearAllAsync: async (): Promise<void> => {
    memoryStore.clear();
    const allKeys = [
      SECURE_KEY_SESSION_TOKEN,
      SECURE_KEY_SESSION_ID,
      SECURE_KEY_USER_ID,
      SECURE_KEY_USER_PROFILE,
      SECURE_KEY_USER_ROLE,
    ];
    for (const k of allKeys) {
      try {
        if (await safeStore.isSecureStoreAvailable()) {
          await SecureStore!.deleteItemAsync(k);
        }
      } catch (_) {}
    }
    try {
      const path = await getVaultPath();
      if (path && FileSystem) {
        await FileSystem.deleteAsync(path, { idempotent: true });
      }
    } catch (_) {}
  },
};

export class SessionService {
  /**
   * Generates a unique session ID matching the website format.
   */
  static generateSessionId(): string {
    const ts = Date.now().toString(36);
    const rand = Math.random().toString(36).substring(2, 9);
    return `sess_mob_${ts}_${rand}`;
  }

  /**
   * Retrieves or initializes a unique device identifier stored in SecureStore.
   */
  static async getDeviceId(): Promise<string> {
    try {
      let deviceId = await safeStore.getItemAsync(SECURE_KEY_DEVICE_ID);
      if (deviceId) return deviceId;

      if (Platform.OS === 'ios') {
        const vendorId = Application?.getIosIdForVendorAsync ? await Application.getIosIdForVendorAsync().catch(() => null) : null;
        if (vendorId) deviceId = vendorId;
      } else if (Platform.OS === 'android') {
        try {
          const androidId = (Application as any)?.getAndroidId ? (Application as any).getAndroidId() : null;
          if (androidId) deviceId = androidId;
        } catch (_) {}
      }

      if (!deviceId) {
        deviceId = `dev_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 10)}`;
      }

      await safeStore.setItemAsync(SECURE_KEY_DEVICE_ID, deviceId).catch(() => {});
      return deviceId;
    } catch (_) {
      return `dev_fallback_${Date.now().toString(36)}`;
    }
  }

  /**
   * Retrieves the active session ID stored in persistent storage.
   */
  static async getActiveSessionId(): Promise<string | null> {
    try {
      const explicit = await safeStore.getItemAsync(SECURE_KEY_EXPLICIT_LOGOUT);
      if (explicit === 'true') return null;
      return await safeStore.getItemAsync(SECURE_KEY_SESSION_ID);
    } catch (_) {
      return null;
    }
  }

  /**
   * Create and record an active session using the EXISTING Supabase database schema
   * (public.users.current_session_id, public.user_sessions, public.user_login_history).
   * Securely persists session credentials on device until explicit logout.
   */
  static async createSession(params: {
    user: UserProfile;
    token: string;
    authMethod: AuthMethod;
    biometricType?: BiometricType;
    locationData?: any;
  }): Promise<{ sessionId: string }> {
    const { user, token, authMethod, biometricType = 'none', locationData } = params;
    const sid = this.generateSessionId();
    const nowIso = new Date().toISOString();

    const { width, height } = Dimensions.get('window');
    const screenW = Math.round(width) || 390;
    const screenH = Math.round(height) || 844;
    const osName = Platform.OS === 'android' ? 'Android' : Platform.OS === 'ios' ? 'iOS' : 'Mobile';
    const osVersion = String(Platform.Version || '17');
    const deviceName = Device?.deviceName || (Platform.OS === 'android' ? 'Android Smartphone' : 'iPhone');
    const deviceModel = Device?.modelName || 'Mobile Application';
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const appVersion = Application?.nativeApplicationVersion || '1.0.0';

    const locationLabel = locationData?.label || locationData?.location_label || user.shop_address || 'Patna, Bihar, India';
    const lat = locationData?.latitude ?? 25.5941;
    const lon = locationData?.longitude ?? 85.1376;
    const city = locationData?.city || 'Patna';
    const state = locationData?.state || 'Bihar';
    const country = locationData?.country || 'India';

    const browserStr =
      authMethod === 'google_oauth'
        ? 'Ashirwad Mobile App (Google Sign-In)'
        : biometricType === 'face_id'
        ? 'Ashirwad Mobile App (Face ID)'
        : biometricType !== 'none'
        ? 'Ashirwad Mobile App (Biometrics)'
        : 'Ashirwad Mobile App';
    const deviceIcon = authMethod === 'google_oauth' ? '🌐' : biometricType !== 'none' ? '🔐' : '📱';

    // 1. Reset explicit logout flag and securely store session credentials in persistent storage
    try {
      await safeStore.deleteItemAsync(SECURE_KEY_EXPLICIT_LOGOUT);
      await safeStore.setItemAsync(SECURE_KEY_SESSION_ID, sid);
      await safeStore.setItemAsync(SECURE_KEY_SESSION_TOKEN, token);
      await safeStore.setItemAsync(SECURE_KEY_USER_ID, user.id);
      await safeStore.setItemAsync(SECURE_KEY_USER_PROFILE, JSON.stringify(user));
      await safeStore.setItemAsync(SECURE_KEY_USER_ROLE, user.role || 'user');
    } catch (storeErr) {
      console.warn('[SessionService] safeStore write warning:', storeErr);
    }

    // 2. Existing Database Flow: Revoke previous mobile sessions for this user in user_sessions
    try {
      await supabase
        .from('user_sessions')
        .update({ is_active: false, revoked_at: nowIso })
        .eq('user_id', user.id)
        .eq('is_active', true);
    } catch (e: any) {
      console.warn('[SessionService] Notice deactivating previous user_sessions:', e?.message || e);
    }

    // 3. Existing Database Flow: Mark previous successful login records in user_login_history as logged out
    try {
      await supabase
        .from('user_login_history')
        .update({
          status: 'Logged out',
          logout_at: nowIso,
          logout_reason: 'Logged out due to new login',
        })
        .eq('user_id', user.id)
        .eq('status', 'Successful');
    } catch (e: any) {
      console.warn('[SessionService] Notice updating previous user_login_history:', e?.message || e);
    }

    // 4. Existing Database Flow: Update current_session_id in public.users table
    try {
      await supabase
        .from('users')
        .update({ current_session_id: sid })
        .eq('id', user.id);
    } catch (e: any) {
      console.warn('[SessionService] Notice updating current_session_id on users table:', e?.message || e);
    }

    // 5. Existing Database Flow: Upsert active session in public.user_sessions
    try {
      await supabase.from('user_sessions').upsert([{
        session_id: sid,
        user_id: user.id,
        created_at: nowIso,
        last_activity_at: nowIso,
        is_active: true,
        revoked_at: null,
        ip_address: '127.0.0.1',
        is_local: false,
        location_label: locationLabel,
        country,
        state,
        city,
        latitude: lat,
        longitude: lon,
        timezone: tz,
        browser: browserStr,
        browser_version: appVersion,
        operating_system: osName,
        os_version: osVersion,
        device_type: 'Mobile Phone',
        device_name: deviceName,
        device_model: deviceModel,
        screen_width: screenW,
        screen_height: screenH,
        viewport_width: screenW,
        viewport_height: screenH,
        screen_resolution: `${screenW} × ${screenH}`,
        viewport_resolution: `${screenW} × ${screenH}`,
        device_pixel_ratio: 2,
        language: 'en-IN',
        user_agent: `AshirwadMobile/${osName}/${appVersion}`,
      }], { onConflict: 'session_id' });
    } catch (e: any) {
      console.warn('[SessionService] Notice upserting user_sessions:', e?.message || e);
    }

    // 6. Existing Database Flow: Insert into public.user_login_history
    try {
      await supabase.from('user_login_history').insert([{
        user_id: user.id,
        session_id: sid,
        login_at: nowIso,
        device_name: deviceName,
        device_model: deviceModel,
        device_icon: deviceIcon,
        browser: browserStr,
        operating_system: osName,
        ip_address: '127.0.0.1',
        is_local: false,
        location_label: locationLabel,
        status: 'Successful',
      }]);
    } catch (e: any) {
      console.warn('[SessionService] Notice inserting user_login_history:', e?.message || e);
    }

    // 7. Notify backend telemetry endpoint if reachable
    try {
      const backendBase = Platform.OS === 'android' ? 'http://10.0.2.2:5001' : 'http://localhost:5001';
      fetch(`${backendBase}/api/sessions/record`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sid,
        },
        body: JSON.stringify({
          userId: user.id,
          sessionId: sid,
          isNewLogin: true,
          deviceName,
          operating_system: osName,
          os: osName,
          device_type: 'Mobile Phone',
          device_model: deviceModel,
          browser: browserStr,
          location_label: locationLabel,
          latitude: lat,
          longitude: lon,
          city,
          state,
          country,
        }),
      }).catch(() => {});
    } catch (_) {}

    console.log(`[SessionService] Active session recorded & persisted: ${sid} (${authMethod}, ${biometricType})`);
    return { sessionId: sid };
  }

  /**
   * Restore existing valid session securely on app startup.
   * Enforces: User remains logged in until they explicitly choose to log out.
   * If session was revoked by backend/database for security reasons, returns null.
   * If offline or normal launch, restores authenticated session automatically.
   */
  static async restoreSession(): Promise<RestoredSession | null> {
    try {
      // 1. If user explicitly logged out previously, do not restore
      const explicitLogout = await safeStore.getItemAsync(SECURE_KEY_EXPLICIT_LOGOUT);
      if (explicitLogout === 'true') {
        return null;
      }

      let sessionId = await safeStore.getItemAsync(SECURE_KEY_SESSION_ID);
      let token = await safeStore.getItemAsync(SECURE_KEY_SESSION_TOKEN);
      let userId = await safeStore.getItemAsync(SECURE_KEY_USER_ID);
      let profileJson = await safeStore.getItemAsync(SECURE_KEY_USER_PROFILE);
      let roleStr = (await safeStore.getItemAsync(SECURE_KEY_USER_ROLE)) as UserRole | null;

      // If no active session exists in storage, return null to require login
      if (!sessionId || !userId || !profileJson) {
        return null;
      }

      let user: UserProfile;
      try {
        user = JSON.parse(profileJson);
      } catch {
        return null;
      }

      // 2. Database Session Synchronization:
      // Verify with Supabase if the session is still active (unless offline)
      try {
        const { data: dbSess, error } = await supabase
          .from('user_sessions')
          .select('is_active, revoked_at')
          .eq('session_id', sessionId)
          .maybeSingle();

        if (!error && dbSess) {
          if (dbSess.is_active === false || dbSess.revoked_at) {
            console.log(`[SessionService] Persisted session ${sessionId} was revoked remotely on backend.`);
            await safeStore.deleteItemAsync(SECURE_KEY_SESSION_TOKEN);
            await safeStore.deleteItemAsync(SECURE_KEY_SESSION_ID);
            await safeStore.deleteItemAsync(SECURE_KEY_USER_ID);
            await safeStore.deleteItemAsync(SECURE_KEY_USER_PROFILE);
            await safeStore.deleteItemAsync(SECURE_KEY_USER_ROLE);
            return null;
          }
        }
      } catch (e: any) {
        // Network timeout / offline: keep user logged in with locally persisted session
        console.log('[SessionService] Preserving persisted session during network disconnect:', e?.message || e);
      }

      // 3. Update activity in database
      this.updateActivity(sessionId).catch(() => {});

      return {
        sessionId,
        token: token || `token_${sessionId}`,
        user,
        role: roleStr || user.role || 'user',
      };
    } catch (err: any) {
      console.warn('[SessionService] Error restoring session:', err?.message || err);
      return null;
    }
  }

  /**
   * Terminate active session in existing DB and wipe local SecureStore credentials.
   * Triggered ONLY on explicit user logout or legitimate security revocation.
   */
  static async terminateSession(sessionId: string, userId?: string, reason = 'Signed out by user'): Promise<void> {
    const nowIso = new Date().toISOString();

    // 1. Mark explicit logout flag and wipe local session tokens
    try {
      await safeStore.setItemAsync(SECURE_KEY_EXPLICIT_LOGOUT, 'true');
      await safeStore.deleteItemAsync(SECURE_KEY_SESSION_TOKEN);
      await safeStore.deleteItemAsync(SECURE_KEY_SESSION_ID);
      await safeStore.deleteItemAsync(SECURE_KEY_USER_ID);
      await safeStore.deleteItemAsync(SECURE_KEY_USER_PROFILE);
      await safeStore.deleteItemAsync(SECURE_KEY_USER_ROLE);
    } catch (err) {
      console.warn('[SessionService] Error wiping SecureStore on logout:', err);
    }

    if (!sessionId) return;

    // 2. Existing Database Flow: Mark revoked in public.user_sessions
    try {
      const q = supabase
        .from('user_sessions')
        .update({
          is_active: false,
          revoked_at: nowIso,
        })
        .eq('session_id', sessionId);
      if (userId) q.eq('user_id', userId);
      await q;
    } catch (err: any) {
      console.warn('[SessionService] Notice revoking user_sessions:', err?.message || err);
    }

    // 3. Existing Database Flow: Record logout in public.user_login_history
    try {
      const q2 = supabase
        .from('user_login_history')
        .update({
          logout_at: nowIso,
          logout_reason: reason,
          status: 'Signed out',
        })
        .eq('session_id', sessionId);
      if (userId) q2.eq('user_id', userId);
      await q2;
    } catch (err: any) {
      console.warn('[SessionService] Notice updating user_login_history:', err?.message || err);
    }

    // 4. Existing Database Flow: Clear current_session_id on public.users
    if (userId) {
      try {
        await supabase
          .from('users')
          .update({ current_session_id: null })
          .eq('id', userId)
          .eq('current_session_id', sessionId);
      } catch (_) {}
    }

    // 5. Notify backend revoke endpoint if reachable
    try {
      if (userId) {
        const backendBase = Platform.OS === 'android' ? 'http://10.0.2.2:5001' : 'http://localhost:5001';
        fetch(`${backendBase}/api/sessions/revoke`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, sessionId, reason }),
        }).catch(() => {});
      }
    } catch (_) {}

    console.log(`[SessionService] Session terminated & revoked: ${sessionId} (${reason})`);
  }

  /**
   * Deprecated: Persistent login maintains session across app runs.
   * Kept for backward compatibility.
   */
  static async invalidatePreviousAppSessionOnOpen(): Promise<void> {
    // NO-OP: Persistent session is maintained across app runs until explicit user logout.
  }

  /**
   * Update last activity timestamp for an active session in public.user_sessions.
   */
  static async updateActivity(sessionId: string): Promise<void> {
    if (!sessionId) return;
    try {
      const nowIso = new Date().toISOString();
      await supabase
        .from('user_sessions')
        .update({ last_activity_at: nowIso })
        .eq('session_id', sessionId)
        .eq('is_active', true);
    } catch (_) {}
  }

  /**
   * Update live location for an active session in existing DB and backend telemetry.
   */
  static async updateSessionLocation(params: {
    sessionId: string;
    userId: string;
    locationData: {
      latitude: number;
      longitude: number;
      city?: string;
      state?: string;
      country?: string;
      label?: string;
      location_label?: string;
    };
  }): Promise<void> {
    const { sessionId, userId, locationData } = params;
    if (!sessionId || !userId || !locationData) return;

    const nowIso = new Date().toISOString();
    const lat = locationData.latitude;
    const lon = locationData.longitude;
    const city = locationData.city || 'Patna';
    const state = locationData.state || 'Bihar';
    const country = locationData.country || 'India';
    const locationLabel = locationData.label || locationData.location_label || `${city}, ${state}, ${country}`;

    // 1. Update in public.user_sessions
    try {
      await supabase
        .from('user_sessions')
        .update({
          latitude: lat,
          longitude: lon,
          city,
          state,
          country,
          location_label: locationLabel,
          last_activity_at: nowIso,
        })
        .eq('session_id', sessionId)
        .eq('user_id', userId);
    } catch (e: any) {
      console.warn('[SessionService] Notice updating session location in user_sessions:', e?.message || e);
    }

    // 2. Update location_label in public.user_login_history
    try {
      await supabase
        .from('user_login_history')
        .update({
          location_label: locationLabel,
        })
        .eq('session_id', sessionId)
        .eq('user_id', userId);
    } catch (e: any) {
      console.warn('[SessionService] Notice updating user_login_history location:', e?.message || e);
    }

    // 3. Sync with backend update-location endpoint
    try {
      const backendBase = Platform.OS === 'android' ? 'http://10.0.2.2:5001' : 'http://localhost:5001';
      fetch(`${backendBase}/api/sessions/update-location`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId,
        },
        body: JSON.stringify({
          userId,
          sessionId,
          latitude: lat,
          longitude: lon,
          city,
          state,
          country,
          location_label: locationLabel,
        }),
      }).catch(() => {});
    } catch (_) {}
  }
}
