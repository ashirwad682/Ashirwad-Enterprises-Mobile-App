import { Platform } from 'react-native';
import { safeStore } from './session';

// Safe dynamic resolution for native modules that may not be linked in every app binary
let LocalAuthentication: typeof import('expo-local-authentication') | null = null;
try {
  LocalAuthentication = require('expo-local-authentication');
} catch (_) {
  // Native module not linked in current binary
}

export type BiometricType =
  | 'face_id'
  | 'touch_id'
  | 'fingerprint'
  | 'face_unlock'
  | 'biometric_multi'
  | 'biometric'
  | 'none';

export interface BiometricCapabilities {
  hasHardware: boolean;
  enrolledOnDevice: boolean;
  available: boolean; // hasHardware && enrolledOnDevice
  biometricType: BiometricType;
  displayName: string;
  hasFace: boolean;
  hasFingerprint: boolean;
  hasIris: boolean;
  securityLevel?: number;
}

export interface BiometricAuthResult {
  success: boolean;
  error?: string;
  errorCode?: string;
  cancelled?: boolean;
  systemCancelled?: boolean;
  fallbackRequested?: boolean;
  lockout?: boolean;
}

const BIOMETRIC_ENROLLMENT_PREFIX = 'ashirwad_biometric_enabled_';

export class BiometricService {
  /**
   * Inspect device hardware and enrollment to determine available biometric features
   * accurately on both iOS (Face ID / Touch ID) and Android (Fingerprint / Face Unlock / Iris).
   */
  static async getCapabilities(): Promise<BiometricCapabilities> {
    if (!LocalAuthentication) {
      return {
        hasHardware: false,
        enrolledOnDevice: false,
        available: false,
        biometricType: 'none',
        displayName: 'None',
        hasFace: false,
        hasFingerprint: false,
        hasIris: false,
      };
    }

    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        return {
          hasHardware: false,
          enrolledOnDevice: false,
          available: false,
          biometricType: 'none',
          displayName: 'None',
          hasFace: false,
          hasFingerprint: false,
          hasIris: false,
        };
      }

      const enrolledOnDevice = await LocalAuthentication.isEnrolledAsync();
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();

      let securityLevel: number | undefined;
      try {
        if (typeof LocalAuthentication.getEnrolledLevelAsync === 'function') {
          securityLevel = await LocalAuthentication.getEnrolledLevelAsync();
        }
      } catch (_) {}

      const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
      const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
      const hasIris =
        LocalAuthentication.AuthenticationType.IRIS !== undefined &&
        types.includes(LocalAuthentication.AuthenticationType.IRIS);

      let biometricType: BiometricType = 'biometric';
      let displayName = 'Biometric Authentication';

      if (Platform.OS === 'ios') {
        if (hasFace) {
          biometricType = 'face_id';
          displayName = 'Face ID';
        } else if (hasFingerprint) {
          biometricType = 'touch_id';
          displayName = 'Touch ID';
        }
      } else {
        // Android: adapt dynamically to Fingerprint, Face Unlock, or both
        if (hasFingerprint && hasFace) {
          biometricType = 'biometric_multi';
          displayName = 'Fingerprint or Face Unlock';
        } else if (hasFingerprint) {
          biometricType = 'fingerprint';
          displayName = 'Fingerprint';
        } else if (hasFace) {
          biometricType = 'face_unlock';
          displayName = 'Face Unlock';
        } else if (hasIris) {
          biometricType = 'biometric';
          displayName = 'Iris Unlock';
        }
      }

      return {
        hasHardware: true,
        enrolledOnDevice,
        available: hasHardware && enrolledOnDevice,
        biometricType: enrolledOnDevice ? biometricType : 'none',
        displayName,
        hasFace,
        hasFingerprint,
        hasIris,
        securityLevel,
      };
    } catch (err: any) {
      console.warn('[BiometricService] Error inspecting capabilities:', err?.message || err);
      return {
        hasHardware: false,
        enrolledOnDevice: false,
        available: false,
        biometricType: 'none',
        displayName: 'None',
        hasFace: false,
        hasFingerprint: false,
        hasIris: false,
      };
    }
  }

  /**
   * Check whether a specific registered user has enabled biometric login on this device.
   * Uses safeStore (SecureStore + persistent FileSystem vault fallback).
   */
  static async isUserEnrolled(userId: string): Promise<boolean> {
    if (!userId) return false;
    try {
      const key = `${BIOMETRIC_ENROLLMENT_PREFIX}${userId}`;
      const value = await safeStore.getItemAsync(key);
      return value === 'true';
    } catch (err) {
      console.warn('[BiometricService] Error reading enrollment status:', err);
      return false;
    }
  }

  /**
   * Save user's preference to use biometric login for this device.
   */
  static async setUserEnrollment(userId: string, enabled: boolean): Promise<void> {
    if (!userId) return;
    try {
      const key = `${BIOMETRIC_ENROLLMENT_PREFIX}${userId}`;
      if (enabled) {
        await safeStore.setItemAsync(key, 'true');
      } else {
        await safeStore.deleteItemAsync(key);
      }
    } catch (err) {
      console.warn('[BiometricService] Error updating enrollment:', err);
    }
  }

  /**
   * Clear biometric enrollment for a user (e.g., when requested or on profile reset).
   */
  static async clearUserEnrollment(userId: string): Promise<void> {
    if (!userId) return;
    try {
      const key = `${BIOMETRIC_ENROLLMENT_PREFIX}${userId}`;
      await safeStore.deleteItemAsync(key);
    } catch (err) {
      console.warn('[BiometricService] Error clearing enrollment:', err);
    }
  }

  /**
   * Cancel any in-flight native biometric prompt (best-effort).
   */
  static async cancelAuthenticate(): Promise<void> {
    try {
      if (LocalAuthentication && typeof LocalAuthentication.cancelAuthenticate === 'function') {
        await LocalAuthentication.cancelAuthenticate();
      }
    } catch (_) {}
  }

  /**
   * Prompt user with native Face ID / Touch ID / Android Biometric Prompt.
   */
  static async authenticate(options?: {
    promptMessage?: string;
    cancelLabel?: string;
    fallbackLabel?: string;
    disableDeviceFallback?: boolean;
    biometricsSecurityLevel?: 'weak' | 'strong';
    requireConfirmation?: boolean;
  }): Promise<BiometricAuthResult> {
    if (!LocalAuthentication) {
      return {
        success: false,
        errorCode: 'not_available',
        error: 'Biometric authentication is not supported or not available on this device.',
      };
    }

    try {
      const capabilities = await this.getCapabilities();
      if (!capabilities.available) {
        return {
          success: false,
          errorCode: capabilities.hasHardware ? 'not_enrolled' : 'not_available',
          error: capabilities.hasHardware
            ? 'No Face ID, Fingerprint, or Face Unlock is enrolled in device settings.'
            : 'Biometric authentication is not supported on this device.',
        };
      }

      const defaultPrompt =
        capabilities.biometricType === 'face_id'
          ? 'Unlock with Face ID'
          : capabilities.biometricType === 'touch_id'
          ? 'Unlock with Touch ID'
          : capabilities.biometricType === 'fingerprint'
          ? 'Unlock with Fingerprint'
          : capabilities.biometricType === 'face_unlock'
          ? 'Unlock with Face Unlock'
          : capabilities.biometricType === 'biometric_multi'
          ? 'Unlock with Fingerprint or Face'
          : 'Confirm your identity with Biometrics';

      const promptMessage = options?.promptMessage || defaultPrompt;

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage,
        cancelLabel: options?.cancelLabel || 'Cancel',
        fallbackLabel: options?.fallbackLabel || 'Use App PIN',
        disableDeviceFallback: options?.disableDeviceFallback ?? false,
        biometricsSecurityLevel: options?.biometricsSecurityLevel || 'weak',
        requireConfirmation: options?.requireConfirmation ?? false,
      });

      if (result.success) {
        return { success: true };
      }

      const failureResult = result as { success: false; error: string; warning?: string };
      const errCode = failureResult.error || 'authentication_failed';

      if (errCode === 'user_fallback') {
        return {
          success: false,
          errorCode: errCode,
          fallbackRequested: true,
          error: 'Switched to App PIN',
        };
      }

      if (errCode === 'user_cancel') {
        return {
          success: false,
          errorCode: errCode,
          cancelled: true,
          error: 'Authentication cancelled',
        };
      }

      if (errCode === 'app_cancel' || errCode === 'system_cancel') {
        return {
          success: false,
          errorCode: errCode,
          systemCancelled: true,
          error: 'Authentication interrupted by system',
        };
      }

      if (errCode === 'lockout' || errCode === 'lockout_permanent') {
        return {
          success: false,
          errorCode: errCode,
          lockout: true,
          error: 'Too many biometric attempts. Please unlock using your App PIN.',
        };
      }

      return {
        success: false,
        errorCode: errCode,
        error:
          failureResult.warning ||
          'Biometric verification was not recognized. Please try again or use your App PIN.',
      };
    } catch (err: any) {
      return {
        success: false,
        errorCode: 'exception',
        error: err?.message || 'Biometric authentication failed. Please use your App PIN.',
      };
    }
  }
}
