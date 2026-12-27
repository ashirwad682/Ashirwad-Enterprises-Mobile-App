import { safeStore } from './session';
import { BiometricService } from './biometric';

export type AppLockTimeoutSeconds = 0 | 30 | 60 | 300;

export interface AppLockConfig {
  enabled: boolean;
  useBiometrics: boolean;
  hasPin: boolean;
  pinHash: string | null;
  pinSalt: string | null;
  pinLength: 4;
  lockTimeoutSeconds: AppLockTimeoutSeconds;
  failedAttempts: number;
  lockoutUntil: number | null;
  updatedAt: string;
}

export interface PinVerificationResult {
  success: boolean;
  lockedOut?: boolean;
  remainingSeconds?: number;
  remainingAttempts?: number;
  error?: string;
}

const APP_LOCK_KEY_PREFIX = 'ashirwad_app_lock_cfg_';
const DEFAULT_PIN_LENGTH = 4 as const;
const MAX_ATTEMPTS_STAGE_1 = 5;
const COOLDOWN_STAGE_1_MS = 30 * 1000;
const MAX_ATTEMPTS_STAGE_2 = 8;
const COOLDOWN_STAGE_2_MS = 60 * 1000;

/**
 * Pure-JS cryptographic mixing function (FNV-1a / Murmur-inspired iterative digest)
 * so PIN hashing works identically across Hermes iOS/Android without native Node crypto.
 */
function hashPinSync(pin: string, salt: string): string {
  let stateA = 0x811c9dc5;
  let stateB = 0x9e3779b9;
  const input = `${salt}:${pin}:ashirwad_app_lock_v1`;

  for (let round = 0; round < 1024; round++) {
    for (let i = 0; i < input.length; i++) {
      const code = input.charCodeAt(i) ^ (round & 0xff);
      stateA ^= code;
      stateA = Math.imul(stateA, 0x01000193) >>> 0;
      stateB ^= (code + round) & 0xff;
      stateB = Math.imul(stateB, 0x85ebca6b) >>> 0;
      stateB = ((stateB << 13) | (stateB >>> 19)) >>> 0;
    }
    stateA ^= stateB;
  }

  return `${stateA.toString(16).padStart(8, '0')}${stateB.toString(16).padStart(8, '0')}`;
}

function generateSalt(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function defaultConfig(): AppLockConfig {
  return {
    enabled: false,
    useBiometrics: false,
    hasPin: false,
    pinHash: null,
    pinSalt: null,
    pinLength: DEFAULT_PIN_LENGTH,
    lockTimeoutSeconds: 0,
    failedAttempts: 0,
    lockoutUntil: null,
    updatedAt: new Date().toISOString(),
  };
}

export class AppLockService {
  private static getKey(userId: string): string {
    return `${APP_LOCK_KEY_PREFIX}${userId}`;
  }

  /**
   * Read per-user App Lock configuration.
   * Automatically bridges legacy biometric-only users so their biometric preference
   * actively enforces App Lock on cold start (app close/reopen) and background resume.
   */
  static async getConfig(userId: string): Promise<AppLockConfig> {
    if (!userId) return defaultConfig();
    try {
      const raw = await safeStore.getItemAsync(this.getKey(userId));
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged: AppLockConfig = {
          ...defaultConfig(),
          ...parsed,
          hasPin: Boolean(parsed.pinHash && parsed.pinSalt),
        };
        return merged;
      }

      // Migrate legacy biometric enrollment if present
      const legacyBiometric = await BiometricService.isUserEnrolled(userId);
      if (legacyBiometric) {
        const migrated: AppLockConfig = {
          ...defaultConfig(),
          enabled: true,
          useBiometrics: true,
          lockTimeoutSeconds: 0,
          updatedAt: new Date().toISOString(),
        };
        await this.saveConfig(userId, migrated);
        return migrated;
      }

      return defaultConfig();
    } catch (err) {
      console.warn('[AppLockService] Error loading config:', err);
      return defaultConfig();
    }
  }

  private static async saveConfig(userId: string, cfg: AppLockConfig): Promise<AppLockConfig> {
    if (!userId) return cfg;
    const next: AppLockConfig = {
      ...cfg,
      hasPin: Boolean(cfg.pinHash && cfg.pinSalt),
      updatedAt: new Date().toISOString(),
    };
    try {
      await safeStore.setItemAsync(this.getKey(userId), JSON.stringify(next));
    } catch (err) {
      console.warn('[AppLockService] Error saving config:', err);
    }
    return next;
  }

  /**
   * Determine if the app should start locked on cold launch (after app was closed).
   */
  static async shouldLockOnLaunch(userId: string): Promise<boolean> {
    if (!userId) return false;
    const cfg = await this.getConfig(userId);
    if (!cfg.enabled) return false;
    // Only lock if user actually configured at least one unlock factor (PIN or Biometrics)
    if (cfg.hasPin) return true;
    if (cfg.useBiometrics) {
      const caps = await BiometricService.getCapabilities();
      return caps.available;
    }
    return false;
  }

  /**
   * Enable or disable App Lock.
   */
  static async setEnabled(userId: string, enabled: boolean): Promise<AppLockConfig> {
    const cfg = await this.getConfig(userId);
    return this.saveConfig(userId, {
      ...cfg,
      enabled,
      failedAttempts: 0,
      lockoutUntil: null,
    });
  }

  /**
   * Toggle device Biometrics (Face ID / Touch ID / Android Fingerprint / Face Unlock) for App Lock.
   */
  static async setUseBiometrics(userId: string, useBiometrics: boolean): Promise<AppLockConfig> {
    const cfg = await this.getConfig(userId);
    await BiometricService.setUserEnrollment(userId, useBiometrics);
    return this.saveConfig(userId, {
      ...cfg,
      useBiometrics,
    });
  }

  /**
   * Set auto-lock grace delay after moving to background (0 = Immediately).
   * Cold start after closing the app ALWAYS locks immediately regardless of this delay.
   */
  static async setLockTimeout(userId: string, lockTimeoutSeconds: AppLockTimeoutSeconds): Promise<AppLockConfig> {
    const cfg = await this.getConfig(userId);
    return this.saveConfig(userId, {
      ...cfg,
      lockTimeoutSeconds,
    });
  }

  /**
   * Create or update the user's 4-digit App Lock PIN.
   */
  static async setPin(userId: string, pin: string): Promise<AppLockConfig> {
    if (!/^\d{4}$/.test(pin)) {
      throw new Error('App Lock PIN must be exactly 4 numeric digits.');
    }
    const cfg = await this.getConfig(userId);
    const salt = generateSalt();
    const pinHash = hashPinSync(pin, salt);
    return this.saveConfig(userId, {
      ...cfg,
      enabled: true,
      hasPin: true,
      pinSalt: salt,
      pinHash,
      pinLength: DEFAULT_PIN_LENGTH,
      failedAttempts: 0,
      lockoutUntil: null,
    });
  }

  /**
   * Verify user-entered 4-digit PIN with progressive rate limiting.
   */
  static async verifyPin(userId: string, pin: string): Promise<PinVerificationResult> {
    const cfg = await this.getConfig(userId);
    if (!cfg.pinHash || !cfg.pinSalt) {
      return {
        success: false,
        error: 'No App Lock PIN has been set yet.',
      };
    }

    const now = Date.now();
    if (cfg.lockoutUntil && now < cfg.lockoutUntil) {
      const remainingSeconds = Math.ceil((cfg.lockoutUntil - now) / 1000);
      return {
        success: false,
        lockedOut: true,
        remainingSeconds,
        error: `Too many wrong attempts. Try again in ${remainingSeconds}s.`,
      };
    }

    const candidateHash = hashPinSync(pin, cfg.pinSalt);
    if (candidateHash === cfg.pinHash) {
      await this.saveConfig(userId, {
        ...cfg,
        failedAttempts: 0,
        lockoutUntil: null,
      });
      return { success: true };
    }

    const nextAttempts = (cfg.failedAttempts || 0) + 1;
    let lockoutUntil: number | null = null;
    if (nextAttempts >= MAX_ATTEMPTS_STAGE_2) {
      lockoutUntil = now + COOLDOWN_STAGE_2_MS;
    } else if (nextAttempts >= MAX_ATTEMPTS_STAGE_1 && nextAttempts % MAX_ATTEMPTS_STAGE_1 === 0) {
      lockoutUntil = now + COOLDOWN_STAGE_1_MS;
    }

    await this.saveConfig(userId, {
      ...cfg,
      failedAttempts: nextAttempts,
      lockoutUntil,
    });

    if (lockoutUntil) {
      const remainingSeconds = Math.ceil((lockoutUntil - now) / 1000);
      return {
        success: false,
        lockedOut: true,
        remainingSeconds,
        remainingAttempts: 0,
        error: `Incorrect PIN. App Lock paused for ${remainingSeconds}s.`,
      };
    }

    const nextMilestone = nextAttempts < MAX_ATTEMPTS_STAGE_1 ? MAX_ATTEMPTS_STAGE_1 : MAX_ATTEMPTS_STAGE_2;
    const remainingAttempts = Math.max(1, nextMilestone - nextAttempts);
    return {
      success: false,
      remainingAttempts,
      error: `Incorrect PIN (${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} left before cooldown).`,
    };
  }

  /**
   * Reset PIN failure counters when unlocked via hardware biometrics.
   */
  static async resetFailedAttempts(userId: string): Promise<void> {
    if (!userId) return;
    const cfg = await this.getConfig(userId);
    if (cfg.failedAttempts > 0 || cfg.lockoutUntil) {
      await this.saveConfig(userId, {
        ...cfg,
        failedAttempts: 0,
        lockoutUntil: null,
      });
    }
  }

  /**
   * Clear App Lock PIN and disable lock (used during Forgot PIN re-authentication or account deletion).
   */
  static async clearAppLock(userId: string): Promise<void> {
    if (!userId) return;
    try {
      await safeStore.deleteItemAsync(this.getKey(userId));
    } catch (_) {}
  }
}
