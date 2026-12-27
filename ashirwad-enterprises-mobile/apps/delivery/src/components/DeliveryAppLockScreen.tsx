import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Alert,
  Animated,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppLockService, BiometricService, BiometricCapabilities } from '@ashirwad/auth';
import { DeliveryPinModal } from './DeliveryPinModal';
import { WinterSnowOverlay } from './WinterSnowOverlay';
import { useFestivalTheme } from '../context/FestivalThemeContext';

const COLORS = {
  bg: '#FDF4F5',
  heroBg: '#FFF9F2',
  surface: '#FFFFFF',
  primary: '#2563EB',
  primarySoft: '#EFF6FF',
  pink: '#FF5C77',
  pinkSoft: '#FFF1F2',
  emerald: '#059669',
  danger: '#DC2626',
  textDark: '#0F172A',
  textMuted: '#64748B',
  border: '#F0E6DE',
};

export const DeliveryAppLockScreen: React.FC<{
  visible: boolean;
  partner: any;
  onUnlock: () => void;
  onLogout: () => void;
}> = ({ visible, partner, onUnlock, onLogout }) => {
  const ft = useFestivalTheme();
  const partnerId = partner?.id || '';
  const name = partner?.name || 'Delivery Partner';
  const photoUrl = partner?.profile_photo_url || null;

  const [capabilities, setCapabilities] = useState<BiometricCapabilities | null>(null);
  const [useBiometrics, setUseBiometrics] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const triggerBiometricUnlock = useCallback(async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setStatusMsg(null);
    try {
      const result = await BiometricService.authenticate({
        promptMessage: 'Unlock Ashirwad Delivery App',
      });
      if (result.success) {
        onUnlock();
      } else {
        setStatusMsg(result.error || 'Biometric verification cancelled. Try again or use PIN.');
      }
    } catch {
      setStatusMsg('Unable to authenticate with biometrics. Use PIN instead.');
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy, onUnlock]);

  useEffect(() => {
    if (!visible || !partnerId) return;
    let mounted = true;
    (async () => {
      const [cfg, cap] = await Promise.all([
        AppLockService.getConfig(partnerId),
        BiometricService.getCapabilities(),
      ]);
      if (!mounted) return;
      setUseBiometrics(Boolean(cfg.useBiometrics && cap.available));
      setHasPin(Boolean(cfg.hasPin));
      setCapabilities(cap);
      setStatusMsg(null);

      // Automatically prompt Face ID / Touch ID when lock screen appears
      if (cfg.useBiometrics && cap.available) {
        setTimeout(() => {
          triggerBiometricUnlock();
        }, 260);
      } else if (cfg.hasPin) {
        setPinModalVisible(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [visible, partnerId]);

  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.06, duration: 1100, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1100, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible, pulseAnim]);

  if (!visible) return null;

  const biometricLabel =
    capabilities?.displayName && capabilities.displayName !== 'None'
      ? capabilities.displayName
      : 'Face ID / Biometrics';

  const confirmLogout = () => {
    Alert.alert(
      'Sign Out',
      'Sign out of your delivery partner account? You will need your email and password to sign back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: onLogout },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: ft.bg }]}>
      <SafeAreaView style={[styles.topSafe, { backgroundColor: ft.bg }]} />
      <StatusBar barStyle="dark-content" backgroundColor={ft.bg} />
      <WinterSnowOverlay active={ft.isWinter} />

      <View style={styles.inner}>
        {/* Lock Badge */}
        <View
          style={[
            styles.lockPill,
            { backgroundColor: ft.primarySoft, borderColor: ft.primaryBorder },
          ]}
        >
          <Ionicons name="shield-checkmark" size={14} color={ft.primary} />
          <Text style={[styles.lockPillText, { color: ft.primary }]}>APP LOCKED</Text>
        </View>

        {/* Partner Avatar */}
        <Animated.View
          style={[
            styles.avatarRing,
            { borderColor: ft.primaryBorder, transform: [{ scale: pulseAnim }] },
          ]}
        >
          <View style={[styles.avatar, { backgroundColor: ft.primarySoft }]}>
            {photoUrl ? (
              <Image source={{ uri: photoUrl }} style={styles.avatarImg} resizeMode="cover" />
            ) : (
              <Text style={[styles.avatarText, { color: ft.primary }]}>
                {name.charAt(0).toUpperCase()}
              </Text>
            )}
          </View>
        </Animated.View>

        <Text style={styles.title}>Ashirwad Go</Text>
        <Text style={styles.subtitle}>Welcome back, {name}</Text>
        <Text style={styles.hint}>Verify your identity to access orders & deliveries</Text>

        {statusMsg && (
          <View style={styles.statusBox}>
            <Ionicons name="information-circle" size={15} color="#92400E" />
            <Text style={styles.statusText}>{statusMsg}</Text>
          </View>
        )}

        {/* Primary Biometric Button */}
        {useBiometrics && (
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.primaryBtn, { backgroundColor: ft.primary, shadowColor: ft.primary }]}
            onPress={triggerBiometricUnlock}
            disabled={authBusy}
          >
            {authBusy ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="scan-outline" size={20} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Unlock with {biometricLabel}</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* PIN Fallback / Primary Button */}
        {hasPin && (
          <TouchableOpacity
            activeOpacity={0.8}
            style={
              useBiometrics
                ? [styles.secondaryBtn, { borderColor: ft.border }]
                : [styles.primaryBtn, { backgroundColor: ft.primary, shadowColor: ft.primary }]
            }
            onPress={() => setPinModalVisible(true)}
          >
            <Ionicons
              name="keypad-outline"
              size={18}
              color={useBiometrics ? COLORS.textDark : '#FFFFFF'}
            />
            <Text
              style={
                useBiometrics ? styles.secondaryBtnText : styles.primaryBtnText
              }
            >
              Unlock with 4-Digit PIN
            </Text>
          </TouchableOpacity>
        )}

        {/* Fallback if neither enabled (safety escape) */}
        {!useBiometrics && !hasPin && (
          <TouchableOpacity activeOpacity={0.85} style={styles.primaryBtn} onPress={onUnlock}>
            <Ionicons name="lock-open-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Continue to Dashboard</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity onPress={confirmLogout} style={styles.logoutLink}>
          <Ionicons name="log-out-outline" size={15} color={COLORS.danger} />
          <Text style={styles.logoutText}>Sign Out Instead</Text>
        </TouchableOpacity>
      </View>

      <DeliveryPinModal
        visible={pinModalVisible}
        mode="verify"
        userId={partnerId}
        onSuccess={() => {
          setPinModalVisible(false);
          onUnlock();
        }}
        onCancel={() => setPinModalVisible(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.bg,
    zIndex: 999,
  },
  topSafe: {
    flex: 0,
    backgroundColor: COLORS.bg,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0,
  },
  inner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 26,
  },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    marginBottom: 24,
  },
  lockPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 1,
  },
  avatarRing: {
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 3,
    borderColor: '#FECDD3',
    padding: 4,
    backgroundColor: '#FFFFFF',
    marginBottom: 18,
    shadowColor: COLORS.pink,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 6,
  },
  avatar: {
    flex: 1,
    borderRadius: 50,
    backgroundColor: COLORS.pink,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 40,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.textDark,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.pink,
    marginTop: 4,
  },
  hint: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 24,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 16,
    width: '100%',
  },
  statusText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 15,
    paddingVertical: 15,
    marginBottom: 12,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    paddingVertical: 14,
    marginBottom: 12,
  },
  secondaryBtnText: {
    color: COLORS.textDark,
    fontSize: 14.5,
    fontWeight: '800',
  },
  logoutLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  logoutText: {
    color: COLORS.danger,
    fontSize: 13.5,
    fontWeight: '700',
  },
});
