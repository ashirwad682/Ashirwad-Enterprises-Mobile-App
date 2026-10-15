import { Platform } from 'react-native';

// Safe dynamic resolution for native modules that may not be linked in every app binary
let LocalAuthentication: typeof import('expo-local-authentication') | null = null;
try {
  LocalAuthentication = require('expo-local-authentication');
} catch (_) {
  // Native module not linked in current binary
}

let SecureStore: typeof import('expo-secure-store') | null = null;
try {
  const { NativeModules } = require('react-native');
  const hasExpoSecureStore = Boolean(
    NativeModules?.ExpoSecureStore ||
    (global as any)?.expo?.modules?.ExpoSecureStore
  );
  if (hasExpoSecureStore) {
    SecureStore = require('expo-secure-store');
  }
} catch (_) {
  // Native module not linked in current binary
}

export type BiometricType = 'face_id' | 'touch_id' | 'fingerprint' | 'biometric' | 'none';

export interface BiometricCapabilities {
  hasHardware: boolean;
  enrolledOnDevice: boolean;
  available: boolean; // hasHardware && enrolledOnDevice
  biometricType: BiometricType;
  displayName: string;
}

export interface BiometricAuthResult {
  success: boolean;
  error?: string;
  cancelled?: boolean;
}

const BIOMETRIC_ENROLLMENT_PREFIX = 'ashirwad_biometric_enabled_';

export class BiometricService {
  /**
   * Inspect device hardware and enrollment to determine available biometric features.
   */
  static async getCapabilities(): Promise<BiometricCapabilities> {
    if (!LocalAuthentication) {
      return {
        hasHardware: false,
        enrolledOnDevice: false,
        available: false,
        biometricType: 'none',
        displayName: 'None',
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
        };
      }

      const enrolledOnDevice = await LocalAuthentication.isEnrolledAsync();
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();

      let biometricType: BiometricType = 'biometric';
      let displayName = 'Biometric Authentication';

      const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
      const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);

      if (Platform.OS === 'ios') {
        if (hasFace) {
          biometricType = 'face_id';
          displayName = 'Face ID';
        } else if (hasFingerprint) {
          biometricType = 'touch_id';
          displayName = 'Touch ID';
        }
      } else {
        // Android
        if (hasFingerprint) {
          biometricType = 'fingerprint';
          displayName = 'Fingerprint';
        } else if (hasFace) {
          biometricType = 'biometric';
          displayName = 'Face Recognition';
        }
      }

      return {
        hasHardware: true,
        enrolledOnDevice,
        available: hasHardware && enrolledOnDevice,
        biometricType: enrolledOnDevice ? biometricType : 'none',
        displayName,
      };
    } catch (err: any) {
      console.warn('[BiometricService] Error inspecting capabilities:', err?.message || err);
      return {
        hasHardware: false,
        enrolledOnDevice: false,
        available: false,
        biometricType: 'none',
        displayName: 'None',
      };
    }
  }

  private static async isStoreAvailable(): Promise<boolean> {
    try {
      return SecureStore?.isAvailableAsync ? await SecureStore.isAvailableAsync() : false;
    } catch (_) {
      return false;
    }
  }

  /**
   * Check whether a specific registered user has enabled biometric login on this device.
   */
  static async isUserEnrolled(userId: string): Promise<boolean> {
    if (!userId || !(await this.isStoreAvailable())) return false;
    try {
      const key = `${BIOMETRIC_ENROLLMENT_PREFIX}${userId}`;
      const value = await SecureStore!.getItemAsync(key);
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
    if (!userId || !(await this.isStoreAvailable())) return;
    try {
      const key = `${BIOMETRIC_ENROLLMENT_PREFIX}${userId}`;
      if (enabled) {
        await SecureStore!.setItemAsync(key, 'true');
      } else {
        await SecureStore!.deleteItemAsync(key);
      }
    } catch (err) {
      console.warn('[BiometricService] Error updating enrollment:', err);
    }
  }

  /**
   * Clear biometric enrollment for a user (e.g., when requested or on profile reset).
   */
  static async clearUserEnrollment(userId: string): Promise<void> {
    if (!userId || !(await this.isStoreAvailable())) return;
    try {
      const key = `${BIOMETRIC_ENROLLMENT_PREFIX}${userId}`;
      await SecureStore!.deleteItemAsync(key);
    } catch (err) {
      console.warn('[BiometricService] Error clearing enrollment:', err);
    }
  }

  /**
   * Prompt user with native Face ID / Touch ID / Android Biometric Prompt.
   */
  static async authenticate(options?: {
    promptMessage?: string;
    cancelLabel?: string;
    fallbackLabel?: string;
  }): Promise<BiometricAuthResult> {
    if (!LocalAuthentication) {
      return {
        success: false,
        error: 'Biometric authentication is not supported or not available on this device.',
      };
    }
    try {
      const capabilities = await this.getCapabilities();
      if (!capabilities.available) {
        return {
          success: false,
          error: 'Biometric authentication is not supported or not enrolled on this device.',
        };
      }

      const promptMessage =
        options?.promptMessage ||
        (capabilities.biometricType === 'face_id'
          ? 'Confirm your identity with Face ID'
          : capabilities.biometricType === 'touch_id'
          ? 'Confirm your identity with Touch ID'
          : 'Confirm your identity with Biometrics');

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage,
        cancelLabel: options?.cancelLabel || 'Cancel',
        fallbackLabel: options?.fallbackLabel || 'Use Password',
        disableDeviceFallback: false,
      });

      if (result.success) {
        return { success: true };
      }

      const failureResult = result as { success: false; error: string; warning?: string };
      const errCode = failureResult.error;

      // Handle user cancellation vs authentication failure
      if (errCode === 'user_cancel' || errCode === 'app_cancel' || errCode === 'system_cancel') {
        return { success: false, cancelled: true, error: 'Authentication cancelled' };
      }

      return {
        success: false,
        error: errCode || 'Biometric verification was not recognized. Please try again.',
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Biometric authentication failed. Please enter your password.',
      };
    }
  }
}
