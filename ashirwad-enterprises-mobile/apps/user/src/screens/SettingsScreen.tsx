import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Switch,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  Platform,
  Linking,
  Image,
  KeyboardAvoidingView,
  useWindowDimensions,
  BackHandler,
  AppState,
  Keyboard,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import {
  useAuth,
  SessionService,
  BiometricService,
  BiometricCapabilities,
  AppLockService,
  AppLockTimeoutSeconds,
  safeStore,
} from '@ashirwad/auth';
import { pushNotificationService } from '../services/PushNotificationService';
import {
  requestStrictDeviceGpsLocation,
  extractCleanPincode,
} from '../services/liveLocationService';
import { cleanCustomerName, isCustomerPremium } from '@ashirwad/utils';
import * as Application from 'expo-application';
import {
  userApi,
  addressesApi,
  supabase,
  sessionsApi,
  SessionRecord,
  LoginHistoryRecord,
} from '@ashirwad/api';
import { AshirwadIssueReporterModal } from '../components/AshirwadIssueReporterModal';
import { AshirwadPinModal, PinModalMode } from '../components/AshirwadPinModal';
import { AshirwadDeleteAccountModal } from '../components/AshirwadDeleteAccountModal';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';
import { AshirwadActiveSessionsSection } from '../components/AshirwadActiveSessionsSection';
import { AshirwadSessionMapModal } from '../components/AshirwadSessionMapModal';
import {
  AddressPinPickerModal,
  AddressPinStatusCard,
  ConfirmedPinResult,
} from '../components/AddressPinPickerModal';
import { compareSemver } from '../services/GitReleaseUpdateService';
import { useResponsiveLayout } from '../utils/responsive';


interface DeliveryAddress {
  id: string;
  user_id?: string;
  address_line: string;
  district?: string;
  city?: string;
  state: string;
  pincode: string;
  is_default?: boolean;
}

export type SessionItem = SessionRecord;

export type SettingsSection =
  | 'all'
  | 'personal'
  | 'applock'
  | 'sessions'
  | 'addresses'
  | 'notifications'
  | 'appearance'
  | 'support'
  | 'danger';

const SECTION_META: Record<
  SettingsSection,
  { title: string; subtitle: string; badge: string; accent: string; icon: string; desc: string }
> = {
  all: {
    title: 'Settings & Preferences',
    subtitle: 'Partner Control Workspace',
    badge: 'OVERVIEW HUB',
    accent: '#004b93',
    icon: '⚙️',
    desc: 'Centralized control for partner identity, biometric app lock, session audits, delivery hubs & notifications.',
  },
  personal: {
    title: 'Commercial Profile',
    subtitle: 'Identity & Contact Channels',
    badge: '01 · COMMERCIAL PROFILE',
    accent: '#ea580c',
    icon: '👤',
    desc: 'Manage your authorized B2B partner name, registered account email, and verified WhatsApp mobile number.',
  },
  applock: {
    title: 'App Lock & Biometrics',
    subtitle: 'Face ID, Fingerprint & 4-Digit PIN',
    badge: '02 · SECURITY & LOCK',
    accent: '#059669',
    icon: '🛡️',
    desc: 'Protect wholesale orders and wallet access with automatic biometric verification and backup PIN lock.',
  },
  sessions: {
    title: 'Sessions & Audit Log',
    subtitle: 'Devices, Telemetry & Sign-Ins',
    badge: '03 · ACCESS TELEMETRY',
    accent: '#0284c7',
    icon: '🔐',
    desc: 'Monitor active devices, masked IP locations, GPS telemetry, and full authentication sign-in history.',
  },
  addresses: {
    title: 'Delivery Hubs',
    subtitle: 'Verified Outlets & Dispatch Gates',
    badge: '04 · DELIVERY HUBS',
    accent: '#2563eb',
    icon: '📍',
    desc: 'Configure primary warehouse and shop destinations, verify serviceability pincodes, and set default gate.',
  },
  notifications: {
    title: 'Notification Channels',
    subtitle: 'Push, Order Alerts & WhatsApp',
    badge: '05 · ALERTS & CHANNELS',
    accent: '#d97706',
    icon: '🔔',
    desc: 'Customize real-time push alerts, dispatch updates, promotional slab drops, sound & WhatsApp notices.',
  },
  appearance: {
    title: 'Appearance & Display',
    subtitle: 'Theme, Density & Contrast',
    badge: '06 · DISPLAY PREFERENCES',
    accent: '#7c3aed',
    icon: '🎨',
    desc: 'Tailor dark or light glass surfaces, compact catalog cards, high-contrast legibility & smooth motion.',
  },
  support: {
    title: 'Support & Compliance',
    subtitle: 'Help Desk, Policies & Releases',
    badge: '07 · SUPPORT & LEGAL',
    accent: '#059669',
    icon: 'ℹ️',
    desc: 'Connect with commercial support, report technical issues, read standalone legal policies & release notes.',
  },
  danger: {
    title: 'Account Deletion',
    subtitle: 'Permanent Removal & Email OTP',
    badge: 'DANGER ZONE · IRREVERSIBLE',
    accent: '#dc2626',
    icon: '⚠️',
    desc: 'Permanently erase account access and revoke credentials using registered Email OTP confirmation.',
  },
};

export interface SettingsScreenProps {
  navigation?: any;
  route?: { params?: { section?: SettingsSection } };
  onOpenSidebar?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  companyName?: string;
}

const isUuid = (val?: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val || '');

interface GlassSectionCardProps {
  children: React.ReactNode;
  isDark: boolean;
  variant?: 'default' | 'danger';
  style?: any;
}

const GlassSectionCard: React.FC<GlassSectionCardProps> = ({
  children,
  isDark,
  variant = 'default',
  style,
}) => {
  const isDanger = variant === 'danger';
  return (
    <View
      style={[
        styles.glassSectionCard,
        {
          backgroundColor: isDanger
            ? isDark
              ? 'rgba(40, 14, 18, 0.82)'
              : 'rgba(255, 245, 245, 0.90)'
            : isDark
            ? 'rgba(15, 23, 42, 0.78)'
            : 'rgba(255, 255, 255, 0.84)',
          borderColor: isDanger
            ? isDark
              ? 'rgba(248, 113, 113, 0.35)'
              : 'rgba(252, 165, 165, 0.85)'
            : isDark
            ? 'rgba(255, 255, 255, 0.14)'
            : 'rgba(255, 255, 255, 0.95)',
        },
        style,
      ]}
    >
      <View
        style={[
          styles.topSpecularStreak,
          {
            backgroundColor: isDark
              ? 'rgba(255, 255, 255, 0.20)'
              : 'rgba(255, 255, 255, 0.95)',
          },
        ]}
      />
      <View
        style={[
          styles.innerGlassBevel,
          {
            borderColor: isDanger
              ? isDark
                ? 'rgba(248, 113, 113, 0.12)'
                : 'rgba(254, 202, 202, 0.65)'
              : isDark
              ? 'rgba(255, 255, 255, 0.08)'
              : 'rgba(255, 255, 255, 0.70)',
          },
        ]}
      />
      {children}
    </View>
  );
};

interface SectionDividerProps {
  badge: string;
  accentColor: string;
  bgTint: string;
  borderTint: string;
  rightText?: string;
  isDark: boolean;
}

const SectionDivider: React.FC<SectionDividerProps> = ({
  badge,
  accentColor,
  bgTint,
  borderTint,
  rightText,
  isDark,
}) => (
  <View style={styles.sectionDividerContainer}>
    <View style={[styles.sectionDividerBadge, { backgroundColor: bgTint, borderColor: borderTint }]}>
      <Text style={[styles.sectionDividerBadgeText, { color: accentColor }]} numberOfLines={1}>
        {badge}
      </Text>
    </View>
    <View
      style={[
        styles.sectionDividerLine,
        { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(148,163,184,0.28)' },
      ]}
    />
    {rightText ? (
      <Text
        style={[
          styles.sectionDividerRightText,
          { color: isDark ? '#94a3b8' : '#64748b' },
        ]}
        numberOfLines={1}
      >
        {rightText}
      </Text>
    ) : null}
  </View>
);

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  navigation,
  route,
  onOpenSidebar,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  companyName = 'ASHIRWAD ENTERPRISES',
}) => {
  const {
    theme,
    isDark,
    toggleTheme,
    compactMode,
    setCompactMode,
    highContrast,
    setHighContrast,
    smoothAnimations,
    setSmoothAnimations,
  } = useTheme();
  const {
    user,
    logout,
    updateUser,
    activeSessionId,
    appLockConfig,
    lockApp,
    refreshAppLockConfig,
    setBiometricPromptActive,
  } = useAuth();
  const [activeSection, setActiveSection] = useState<SettingsSection>(route?.params?.section || 'all');
  const [openedFromHub, setOpenedFromHub] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const responsive = useResponsiveLayout();
  const [showIssueModal, setShowIssueModal] = useState(false);

  // Sync whenever Sidebar navigates directly to a dedicated Settings section
  useEffect(() => {
    const paramSec = route?.params?.section || 'all';
    setActiveSection(paramSec);
    setOpenedFromHub(false);
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
  }, [route?.params?.section]);

  const openSection = useCallback((sec: SettingsSection, fromHub = false) => {
    setOpenedFromHub(fromHub && sec !== 'all');
    setActiveSection(sec);
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  // App Lock & Biometric States
  const [bioCaps, setBioCaps] = useState<BiometricCapabilities | null>(null);
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [pinModalMode, setPinModalMode] = useState<PinModalMode>('create');
  const [pendingPinAction, setPendingPinAction] = useState<'enable_lock' | 'disable_lock' | 'change_pin' | null>(null);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);

  useEffect(() => {
    BiometricService.getCapabilities().then(setBioCaps).catch(() => {});
    if (user?.id) {
      refreshAppLockConfig().catch(() => {});
    }
  }, [user?.id]);

  const handleToggleAppLock = async (nextVal: boolean) => {
    const uid = user?.id;
    if (!uid) return;

    if (nextVal) {
      const cfg = await AppLockService.getConfig(uid);
      if (cfg.hasPin) {
        await AppLockService.setEnabled(uid, true);
        if (bioCaps?.available && !cfg.useBiometrics) {
          await AppLockService.setUseBiometrics(uid, true);
        }
        await refreshAppLockConfig();
        Alert.alert(
          'App Lock Enabled',
          `Ashirwad Connect will automatically lock when closed${bioCaps?.available ? ` using ${bioCaps.displayName} or your 4-digit App PIN` : ' using your 4-digit App PIN'}.`
        );
      } else {
        setPendingPinAction('enable_lock');
        setPinModalMode('create');
        setPinModalVisible(true);
      }
      return;
    }

    // Disabling App Lock requires verifying current Biometric or App PIN first
    const cfg = await AppLockService.getConfig(uid);
    if (cfg.useBiometrics && bioCaps?.available) {
      setBiometricPromptActive(true);
      try {
        const res = await BiometricService.authenticate({
          promptMessage: `Verify ${bioCaps.displayName} to disable App Lock`,
          cancelLabel: cfg.hasPin ? 'Use App PIN' : 'Cancel',
          fallbackLabel: cfg.hasPin ? 'Use App PIN' : 'Use App PIN',
          disableDeviceFallback: true,
          biometricsSecurityLevel: 'weak',
        });
        if (res.success) {
          await AppLockService.setEnabled(uid, false);
          await refreshAppLockConfig();
          return;
        }
      } finally {
        setTimeout(() => setBiometricPromptActive(false), 350);
      }
    }

    if (cfg.hasPin) {
      setPendingPinAction('disable_lock');
      setPinModalMode('verify');
      setPinModalVisible(true);
    } else {
      await AppLockService.setEnabled(uid, false);
      await refreshAppLockConfig();
    }
  };

  const handleToggleAppLockBiometrics = async (nextVal: boolean) => {
    const uid = user?.id;
    if (!uid) return;

    if (nextVal) {
      const caps = await BiometricService.getCapabilities();
      setBioCaps(caps);
      if (!caps.available) {
        Alert.alert(
          'Biometrics Not Set Up',
          caps.hasHardware
            ? `Please enroll ${Platform.OS === 'ios' ? 'Face ID / Touch ID' : 'Fingerprint or Face Unlock'} in your device Settings first.`
            : 'This device does not support biometric hardware. Your 4-digit App Lock PIN will be used instead.'
        );
        return;
      }

      setBiometricPromptActive(true);
      try {
        const res = await BiometricService.authenticate({
          promptMessage: `Verify ${caps.displayName} for Ashirwad Connect`,
          cancelLabel: 'Cancel',
          disableDeviceFallback: true,
          biometricsSecurityLevel: 'weak',
        });
        if (!res.success) {
          if (!res.cancelled) {
            Alert.alert('Verification Failed', res.error || `Could not verify ${caps.displayName}.`);
          }
          return;
        }
      } finally {
        setTimeout(() => setBiometricPromptActive(false), 350);
      }

      await AppLockService.setUseBiometrics(uid, true);
      const cfg = await AppLockService.getConfig(uid);
      if (!cfg.enabled) {
        await AppLockService.setEnabled(uid, true);
      }
      await refreshAppLockConfig();

      if (!cfg.hasPin) {
        Alert.alert(
          `${caps.displayName} Enabled`,
          'Create a 4-digit backup App PIN so you can still unlock if biometrics ever fail.',
          [
            { text: 'Later', style: 'cancel' },
            {
              text: 'Create 4-Digit PIN',
              onPress: () => {
                setPendingPinAction('enable_lock');
                setPinModalMode('create');
                setPinModalVisible(true);
              },
            },
          ]
        );
      }
      return;
    }

    const cfg = await AppLockService.getConfig(uid);
    if (cfg.enabled && !cfg.hasPin) {
      Alert.alert(
        'Backup PIN Required',
        'Please set a 4-digit App Lock PIN before disabling biometrics so you do not lose access to App Lock.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Set 4-Digit PIN',
            onPress: () => {
              setPendingPinAction('enable_lock');
              setPinModalMode('create');
              setPinModalVisible(true);
            },
          },
        ]
      );
      return;
    }

    await AppLockService.setUseBiometrics(uid, false);
    await refreshAppLockConfig();
  };

  const handleOpenPinSetup = () => {
    if (appLockConfig?.hasPin) {
      setPendingPinAction('change_pin');
      setPinModalMode('change');
    } else {
      setPendingPinAction('enable_lock');
      setPinModalMode('create');
    }
    setPinModalVisible(true);
  };

  const handleSelectAutoLockDelay = async (seconds: AppLockTimeoutSeconds) => {
    if (!user?.id) return;
    await AppLockService.setLockTimeout(user.id, seconds);
    await refreshAppLockConfig();
  };

  // Track resolved database UUID (protects against custom string IDs like google-usr-...)
  const [dbUuid, setDbUuid] = useState<string | null>(
    isUuid(user?.id) ? user!.id : null
  );

  const getEffectiveUserId = useCallback((): string => {
    return dbUuid || (isUuid(user?.id) ? user!.id : (user?.id || ''));
  }, [dbUuid, user?.id]);

  // Sync active section when opened via sidebar navigation
  useEffect(() => {
    if (route?.params?.section) {
      setActiveSection(route.params.section);
    }
  }, [route?.params?.section]);

  // =========================================================================
  // 1. PERSONAL INFORMATION (EDIT NAME & PHONE WITH DIRECT DATABASE SYNC)
  // =========================================================================
  const [fullName, setFullName] = useState(cleanCustomerName(user?.full_name) || '');
  const [isEditingName, setIsEditingName] = useState(false);
  const [savingName, setSavingName] = useState(false);

  // Phone modal
  const [phone, setPhone] = useState(user?.phone || '');
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [newPhoneInput, setNewPhoneInput] = useState(phone);
  const [savingPhone, setSavingPhone] = useState(false);

  useEffect(() => {
    async function loadUserData() {
      if (!user) return;
      try {
        let query = supabase.from('users').select('*');
        if (isUuid(user.id)) {
          query = query.eq('id', user.id);
        } else if (user.email) {
          query = query.eq('email', user.email.toLowerCase().trim());
        } else {
          return;
        }

        const { data } = await query.maybeSingle();
        if (data) {
          if (data.id && isUuid(data.id)) {
            setDbUuid(data.id);
            if (updateUser && user.id !== data.id) {
              updateUser({ id: data.id });
            }
          }
          if (data.full_name) {
            const clean = data.full_name.replace(/\[\s*PREMIUM\s*\]/gi, '').trim();
            setFullName(clean);
          }
          if (data.phone) {
            setPhone(data.phone);
            setNewPhoneInput(data.phone);
          }
        } else if (user) {
          if (user.full_name) {
            setFullName(cleanCustomerName(user.full_name));
          }
          if (user.phone) {
            setPhone(user.phone);
            setNewPhoneInput(user.phone);
          }
        }
      } catch (e) {}
    }
    loadUserData();
  }, [user?.id, user?.email]);

  const handleSaveName = async () => {
    if (!fullName.trim()) {
      Alert.alert('Validation Error', 'Full name cannot be empty.');
      return;
    }
    setSavingName(true);
    try {
      let resolvedId = dbUuid || (isUuid(user?.id) ? user?.id : null);
      let dbUser: any = null;

      if (resolvedId) {
        const { data } = await supabase
          .from('users')
          .select('id, full_name, is_premium')
          .eq('id', resolvedId)
          .maybeSingle();
        dbUser = data;
      } else if (user?.email) {
        const { data } = await supabase
          .from('users')
          .select('id, full_name, is_premium')
          .eq('email', user.email.toLowerCase().trim())
          .maybeSingle();
        dbUser = data;
        if (dbUser?.id && isUuid(dbUser.id)) {
          resolvedId = dbUser.id;
          setDbUuid(dbUser.id);
          updateUser && updateUser({ id: dbUser.id });
        }
      }

      const isPrem = dbUser?.is_premium || dbUser?.full_name?.includes('[PREMIUM]') || user?.is_premium;
      const newDbName = isPrem ? `${fullName.trim()} [PREMIUM]` : fullName.trim();

      if (resolvedId) {
        const { error: dbError } = await supabase
          .from('users')
          .update({
            full_name: newDbName,
            updated_at: new Date().toISOString(),
          })
          .eq('id', resolvedId);

        if (dbError) throw dbError;
        await userApi.updateProfile(resolvedId, { full_name: newDbName }, user?.email);
      } else if (user?.email) {
        const { error: dbError } = await supabase
          .from('users')
          .update({
            full_name: newDbName,
            updated_at: new Date().toISOString(),
          })
          .eq('email', user.email.toLowerCase().trim());

        if (dbError) throw dbError;
      }

      if (updateUser) {
        updateUser({ full_name: fullName.trim() });
      }
      setIsEditingName(false);
      Alert.alert('Profile Updated', 'Your full name has been saved successfully.');
    } catch (err: any) {
      Alert.alert('Update Failed', err.message || 'Failed to update name. Please try again.');
    } finally {
      setSavingName(false);
    }
  };

  const handleSavePhone = async () => {
    const cleanPhone = newPhoneInput.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      Alert.alert('Invalid Number', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    setSavingPhone(true);
    try {
      let resolvedId = dbUuid || (isUuid(user?.id) ? user?.id : null);
      if (!resolvedId && user?.email) {
        const { data: found } = await supabase
          .from('users')
          .select('id')
          .eq('email', user.email.toLowerCase().trim())
          .maybeSingle();
        if (found?.id && isUuid(found.id)) {
          resolvedId = found.id;
          setDbUuid(found.id);
          updateUser && updateUser({ id: found.id });
        }
      }

      if (resolvedId) {
        const { error: dbError } = await supabase
          .from('users')
          .update({
            phone: cleanPhone,
            updated_at: new Date().toISOString(),
          })
          .eq('id', resolvedId);

        if (dbError) throw dbError;
        await userApi.updateProfile(resolvedId, { phone: cleanPhone }, user?.email);
      } else if (user?.email) {
        const { error: dbError } = await supabase
          .from('users')
          .update({
            phone: cleanPhone,
            updated_at: new Date().toISOString(),
          })
          .eq('email', user.email.toLowerCase().trim());

        if (dbError) throw dbError;
      }

      setPhone(cleanPhone);
      setShowPhoneModal(false);
      if (updateUser) {
        updateUser({ phone: cleanPhone });
      }
      Alert.alert('Phone Number Saved', 'Your phone number has been updated successfully.');
    } catch (err: any) {
      Alert.alert('Update Failed', err.message || 'Failed to update phone number. Please try again.');
    } finally {
      setSavingPhone(false);
    }
  };

  // =========================================================================
  // 2. SAVED ADDRESSES & DELIVERY HUBS (WITH DIRECT DATABASE SYNC)
  // =========================================================================
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [showAddAddressForm, setShowAddAddressForm] = useState(false);

  // Address form fields
  const [addressLine, setAddressLine] = useState('');
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [isDefaultAddress, setIsDefaultAddress] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressLat, setAddressLat] = useState<number | null>(null);
  const [addressLng, setAddressLng] = useState<number | null>(null);
  const [addressLocationSource, setAddressLocationSource] = useState<'gps_pin' | 'manual_pin' | null>(null);
  const [pinPickerVisible, setPinPickerVisible] = useState(false);
  const [pinGpsStatus, setPinGpsStatus] = useState<'idle' | 'locating' | 'granted' | 'denied' | 'unavailable'>('idle');
  const [pinGpsError, setPinGpsError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);

  const fetchAddresses = async () => {
    const resolvedId = getEffectiveUserId();
    if (!resolvedId) return;
    setLoadingAddresses(true);
    try {
      const merged = await addressesApi.getUserAddresses(resolvedId, true);
      if (Array.isArray(merged)) {
        setAddresses(merged);
      }
    } catch (err) {
      console.warn('Failed to fetch addresses:', err);
    } finally {
      setLoadingAddresses(false);
    }
  };

  const detectLiveAddressPin = async (fillBlankFields = true, forceOverwriteLocation = false) => {
    setPinGpsStatus('locating');
    setPinGpsError(null);
    try {
      const res = await requestStrictDeviceGpsLocation(true);
      if (res.ok && res.location) {
        const { latitude, longitude, city, state: revState, street, postcode, label } = res.location;
        const cleanPin = extractCleanPincode(postcode);
        setAddressLat(Number(latitude.toFixed(6)));
        setAddressLng(Number(longitude.toFixed(6)));
        setAddressLocationSource('gps_pin');
        setPinGpsStatus('granted');
        if (fillBlankFields || forceOverwriteLocation) {
          if (city && city !== 'Unavailable') {
            setDistrict((prev) => (forceOverwriteLocation || !prev.trim() ? city : prev));
          }
          if (revState && revState !== 'Unavailable') {
            setState((prev) => (forceOverwriteLocation || !prev.trim() ? revState : prev));
          }
          if (cleanPin) {
            setPincode((prev) => (forceOverwriteLocation || !prev.trim() ? cleanPin : prev));
          }
          const streetSuggestion = street || (label && label !== 'Patna, Bihar, India' ? label : '');
          if (streetSuggestion) {
            setAddressLine((prev) => (!prev.trim() ? streetSuggestion : prev));
          }
        }
      } else {
        setPinGpsStatus(res.status === 'denied' ? 'denied' : 'unavailable');
        setPinGpsError(
          res.error || 'Location permission denied or GPS unavailable. Enter address manually & place the pin on the map.'
        );
      }
    } catch {
      setPinGpsStatus('unavailable');
      setPinGpsError('Unable to detect GPS location. Enter address manually & place your pin on the map.');
    }
  };

  const handleOpenAddAddressForm = () => {
    setEditingAddressId(null);
    setAddressLine('');
    setDistrict('');
    setState('');
    setPincode('');
    setIsDefaultAddress(addresses.length === 0);
    setAddressLat(null);
    setAddressLng(null);
    setAddressLocationSource(null);
    setPinGpsError(null);
    setShowAddAddressForm(true);
    detectLiveAddressPin(true);
  };

  const handleOpenEditAddressForm = (addr: any) => {
    setEditingAddressId(addr?.id || null);
    setAddressLine(addr?.address_line || '');
    setDistrict(addr?.district || addr?.city || 'Patna');
    setState(addr?.state || 'Bihar');
    setPincode(String(addr?.pincode || ''));
    setIsDefaultAddress(Boolean(addr?.is_default));
    const lat = addr?.latitude !== null && addr?.latitude !== undefined ? Number(addr.latitude) : NaN;
    const lng = addr?.longitude !== null && addr?.longitude !== undefined ? Number(addr.longitude) : NaN;
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
      setAddressLat(lat);
      setAddressLng(lng);
      setAddressLocationSource(addr?.location_source === 'gps_pin' ? 'gps_pin' : 'manual_pin');
      setPinGpsStatus('granted');
      setPinGpsError(null);
    } else {
      setAddressLat(null);
      setAddressLng(null);
      setAddressLocationSource(null);
      setPinGpsStatus('idle');
      setPinGpsError(null);
      detectLiveAddressPin(false);
    }
    setShowAddAddressForm(true);
  };

  useEffect(() => {
    fetchAddresses();
  }, [user?.id, dbUuid]);

  const handlePincodeChange = async (text: string) => {
    const cleanPin = text.replace(/\D/g, '').slice(0, 6);
    setPincode(cleanPin);

    if (cleanPin.length === 6) {
      setLookupLoading(true);
      if (cleanPin.startsWith('800') || cleanPin.startsWith('801')) {
        setDistrict('Patna');
        setState('Bihar');
        setLookupLoading(false);
        return;
      } else if (cleanPin.startsWith('842')) {
        setDistrict('Muzaffarpur');
        setState('Bihar');
        setLookupLoading(false);
        return;
      } else if (cleanPin.startsWith('823')) {
        setDistrict('Gaya');
        setState('Bihar');
        setLookupLoading(false);
        return;
      } else if (cleanPin.startsWith('560')) {
        setDistrict('Bengaluru');
        setState('Karnataka');
        setLookupLoading(false);
        return;
      }

      try {
        const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
        const data = await res.json();
        if (data && data[0]?.Status === 'Success' && data[0]?.PostOffice?.length > 0) {
          const po = data[0].PostOffice[0];
          if (po.District) setDistrict(po.District);
          if (po.State) setState(po.State);
        }
      } catch (err) {
        if (cleanPin.startsWith('8')) {
          setDistrict('Patna');
          setState('Bihar');
        }
      } finally {
        setLookupLoading(false);
      }
    }
  };

  const handleSaveAddress = async () => {
    if (!addressLine.trim()) {
      Alert.alert('Required Field', 'Please enter Address Line (Shop / Building / Street).');
      return;
    }
    if (!pincode.trim() || pincode.length < 6) {
      Alert.alert('Required Field', 'Please enter a valid 6-digit pincode.');
      return;
    }
    const resolvedId = getEffectiveUserId();

    setSavingAddress(true);
    try {
      const isDef = isDefaultAddress || addresses.length === 0;
      await addressesApi.upsertAddress({
        id: editingAddressId || undefined,
        user_id: resolvedId,
        address_line: addressLine.trim(),
        district: district.trim() || 'Patna',
        state: state.trim() || 'Bihar',
        pincode: pincode.trim(),
        is_default: isDef,
        latitude: addressLat,
        longitude: addressLng,
        location_source: addressLocationSource || (addressLat && addressLng ? 'manual_pin' : null),
      });

      const wasEditing = Boolean(editingAddressId);
      setEditingAddressId(null);
      setAddressLine('');
      setDistrict('');
      setState('');
      setPincode('');
      setAddressLat(null);
      setAddressLng(null);
      setAddressLocationSource(null);
      setIsDefaultAddress(false);
      setShowAddAddressForm(false);
      await fetchAddresses();
      Alert.alert(
        wasEditing ? 'Delivery Hub Updated ✓' : 'Delivery Hub Saved ✓',
        addressLat && addressLng
          ? 'Delivery hub address and confirmed map pin saved successfully.'
          : 'Delivery hub location saved successfully.'
      );
    } catch (err: any) {
      Alert.alert('Save Failed', err.message || 'Failed to save address.');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDeleteAddress = (id: string) => {
    const resolvedId = getEffectiveUserId();
    Alert.alert('Delete Address', 'Are you sure you want to remove this delivery hub from your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await addressesApi.deleteAddress(id, resolvedId);
            await fetchAddresses();
            Alert.alert('Address Removed', 'The delivery hub has been removed from your account.');
          } catch (e) {
            Alert.alert('Error', 'Failed to remove address.');
          }
        },
      },
    ]);
  };

  const handleSetDefaultAddress = async (id: string) => {
    const resolvedId = getEffectiveUserId();
    try {
      await supabase.from('addresses').update({ is_default: false }).eq('user_id', resolvedId);
      await supabase.from('addresses').update({ is_default: true }).eq('id', id);
      await fetchAddresses();
      Alert.alert('Default Updated', 'This address is now set as your primary delivery hub.');
    } catch (err) {
      Alert.alert('Error', 'Failed to set default address.');
    }
  };

  // =========================================================================
  // 3. ACTIVE SESSIONS & SECURITY
  // =========================================================================
  const [showMaskedIp, setShowMaskedIp] = useState(false);
  const [expandedDetails, setExpandedDetails] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [activeLocationSession, setActiveLocationSession] = useState<SessionRecord | LoginHistoryRecord | any | null>(null);

  // Android Hardware Back Button Handling (Dismiss modals & sub-sections)
  useEffect(() => {
    const handleBack = () => {
      if (showDeleteAccountModal) {
        setShowDeleteAccountModal(false);
        return true;
      }
      if (pinModalVisible) {
        setPinModalVisible(false);
        setPendingPinAction(null);
        return true;
      }
      if (showLocationModal) {
        setShowLocationModal(false);
        return true;
      }
      if (showPhoneModal) {
        setShowPhoneModal(false);
        return true;
      }
      if (showIssueModal) {
        setShowIssueModal(false);
        return true;
      }
      if (showAddAddressForm) {
        setShowAddAddressForm(false);
        return true;
      }
      if (activeSection !== 'all') {
        setActiveSection('all');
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
  }, [showDeleteAccountModal, pinModalVisible, showLocationModal, showPhoneModal, showIssueModal, showAddAddressForm, activeSection, navigation]);
  const [updatingLocation, setUpdatingLocation] = useState(false);
  const [locationUpdateSuccess, setLocationUpdateSuccess] = useState('');
  const [revokingId, setRevokingId] = useState('');
  const [revokingAll, setRevokingAll] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(true);

  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [history, setHistory] = useState<LoginHistoryRecord[]>([]);

  const loadSessions = useCallback(async () => {
    const resolvedId = getEffectiveUserId();
    if (!resolvedId) {
      setLoadingSessions(false);
      return;
    }

    try {
      setLoadingSessions(true);
      let currentSid: string | null = activeSessionId || null;
      try {
        if (!currentSid && typeof SessionService?.getActiveSessionId === 'function') {
          currentSid = await SessionService.getActiveSessionId();
        }
      } catch (_) {}

      // Website parity: heartbeat THIS device's active session (non-revoking)
      // while simultaneously fetching all active browser & phone sessions from DB + API.
      let localCurrentRecord: any = null;
      if (user && typeof SessionService?.ensureCurrentSessionTelemetry === 'function') {
        localCurrentRecord = await SessionService.ensureCurrentSessionTelemetry(
          user,
          resolvedId
        ).catch(() => null);
        if (localCurrentRecord?.session_id) {
          currentSid = localCurrentRecord.session_id;
        }
      }

      if (sessionsApi && typeof sessionsApi.fetchUserSessions === 'function') {
        const res = await sessionsApi.fetchUserSessions(resolvedId, currentSid || undefined);
        const fetchedList = Array.isArray(res.sessions) ? res.sessions : [];
        const matchedDbCurrent = currentSid
          ? fetchedList.find((s) => s.session_id === currentSid)
          : undefined;

        const mergedCurrent: SessionRecord | undefined = matchedDbCurrent
          ? { ...(localCurrentRecord || {}), ...matchedDbCurrent, is_current: true }
          : localCurrentRecord
            ? { ...localCurrentRecord, is_current: true }
            : undefined;

        const others = fetchedList
          .filter((s) => s.session_id !== (mergedCurrent?.session_id || currentSid))
          .map((s) => ({ ...s, is_current: false }));

        const finalSessions = mergedCurrent ? [mergedCurrent, ...others] : others;
        setSessions(finalSessions);
        setHistory(res.history || []);
      } else if (localCurrentRecord) {
        setSessions([{ ...localCurrentRecord, is_current: true }]);
      } else {
        console.warn('[SettingsScreen] sessionsApi.fetchUserSessions is not available');
      }
    } catch (err: any) {
      console.warn('[SettingsScreen] Failed to load sessions:', err?.message || err);
    } finally {
      setLoadingSessions(false);
    }
  }, [getEffectiveUserId, activeSessionId, user]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  // Re-sync live active devices whenever user opens Active Sessions or brings app to foreground
  useEffect(() => {
    if (activeSection === 'sessions' || activeSection === 'all') {
      loadSessions();
    }
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && (activeSection === 'sessions' || activeSection === 'all')) {
        loadSessions();
      }
    });
    return () => {
      sub.remove();
    };
  }, [activeSection, loadSessions]);

  const currentSession = sessions.find((s) => s.is_current);
  const otherSessions = sessions.filter((s) => s !== currentSession);

  const formatActivityTime = (isoString?: string) => {
    if (!isoString) return 'Active now';
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 2) return 'Active now';
    if (diffMins < 60) return `Active ${diffMins} minutes ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `Active ${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    return `Last active ${new Date(isoString).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}`;
  };

  const formatLoginDate = (isoString?: string) => {
    if (!isoString) return 'Just now';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return String(isoString);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const maskIp = (ip = '') => {
    if (!ip) return 'Unavailable';
    if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return ip;
    if (!showMaskedIp) return ip;
    const parts = ip.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.xxx.xxx.${parts[3]}`;
    }
    return ip;
  };

  const cleanDeviceName = (name?: string) => {
    if (!name) return 'Mobile Device';
    return name.replace(/\(Current Device\)/gi, '').trim();
  };

  const handleSignOutCurrent = () => {
    Alert.alert(
      'Sign Out Current Session',
      'Are you sure you want to sign out and terminate this session?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            const resolvedId = getEffectiveUserId();
            const sid = currentSession?.session_id;
            if (sid && resolvedId) {
              await sessionsApi.revokeSession(resolvedId, sid, 'Signed out by user');
              await SessionService.terminateSession(sid, resolvedId, 'Signed out by user');
            }
            await logout();
            navigation?.navigate('Login');
          },
        },
      ]
    );
  };

  const handleSignOutOther = (sessionId: string) => {
    const resolvedId = getEffectiveUserId();
    if (!resolvedId || !sessionId) return;

    Alert.alert('Sign Out Device', 'Terminate session on this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Terminate',
        style: 'destructive',
        onPress: async () => {
          setRevokingId(sessionId);
          try {
            const ok = await sessionsApi.revokeSession(resolvedId, sessionId, 'Signed out by user');
            if (ok) {
              Alert.alert('Session Terminated', 'Device session has been safely terminated.');
              await loadSessions();
            } else {
              Alert.alert('Notice', 'Unable to terminate session. Please try again.');
            }
          } catch {
            Alert.alert('Error', 'Failed to communicate with session server.');
          } finally {
            setRevokingId('');
          }
        },
      },
    ]);
  };

  const handleSignOutAllOthers = () => {
    const resolvedId = getEffectiveUserId();
    if (!resolvedId || !currentSession?.session_id) return;

    Alert.alert(
      'Sign Out All Other Devices',
      'Terminate all active sessions on other browsers or phones?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out All',
          style: 'destructive',
          onPress: async () => {
            setRevokingAll(true);
            try {
              const ok = await sessionsApi.revokeAllOtherSessions(resolvedId, currentSession.session_id);
              if (ok) {
                Alert.alert('Sessions Terminated', 'All other active sessions have been safely terminated.');
                await loadSessions();
              } else {
                Alert.alert('Notice', 'Unable to terminate other sessions.');
              }
            } catch {
              Alert.alert('Error', 'Failed to communicate with session server.');
            } finally {
              setRevokingAll(false);
            }
          },
        },
      ]
    );
  };

  const handleOpenMap = (session: any) => {
    setActiveLocationSession(session || currentSession);
    setLocationUpdateSuccess('');
    setShowLocationModal(true);
  };

  const handleOpenInMapsApp = (lat?: number, lon?: number) => {
    const targetLat = lat || activeLocationSession?.latitude || 25.5941;
    const targetLon = lon || activeLocationSession?.longitude || 85.1376;
    const url = Platform.select({
      ios: `maps:0,0?q=${targetLat},${targetLon}`,
      android: `geo:0,0?q=${targetLat},${targetLon}`,
      default: `https://www.google.com/maps?q=${targetLat},${targetLon}`,
    });
    Linking.openURL(url!).catch(() => {
      Linking.openURL(`https://www.google.com/maps?q=${targetLat},${targetLon}`);
    });
  };

  const handleRefreshDeviceLocation = async () => {
    setUpdatingLocation(true);
    setLocationUpdateSuccess('');
    const resolvedId = getEffectiveUserId();
    const sid = activeLocationSession?.session_id || currentSession?.session_id;

    try {
      const gpsRes = await requestStrictDeviceGpsLocation(true);
      if (!gpsRes.ok || !gpsRes.location) {
        Alert.alert(
          'Hardware GPS Required',
          gpsRes.error || 'Please enable Device Location Access to update your exact GPS coordinates.'
        );
        return;
      }

      const { latitude: lat, longitude: lon, city, state, country, location_label: label, accuracy } =
        gpsRes.location;

      let isp = activeLocationSession?.isp || currentSession?.isp || 'Mobile / Cellular';
      let ip = activeLocationSession?.ip_address || currentSession?.ip_address || '';
      try {
        const res = await fetch('https://ipwho.is/');
        if (res.ok) {
          const geoData = await res.json();
          if (geoData?.ip) ip = geoData.ip;
          if (geoData?.connection?.isp) isp = geoData.connection.isp;
        }
      } catch (_) {}

      if (resolvedId && sid) {
        await sessionsApi.updateLiveLocation({
          userId: resolvedId,
          sessionId: sid,
          latitude: lat,
          longitude: lon,
          city,
          state,
          country,
          location_label: label,
          ip_address: ip || undefined,
          isp,
        });

        setLocationUpdateSuccess(
          `✓ Hardware GPS updated to ${label}${accuracy ? ` (±${accuracy}m)` : ''}`
        );
        await loadSessions();
        if (activeLocationSession) {
          setActiveLocationSession((prev: any) => ({
            ...prev,
            latitude: lat,
            longitude: lon,
            city,
            state,
            country,
            location_label: label,
            ip_address: ip || prev?.ip_address,
            isp,
          }));
        }
      }
    } catch (err: any) {
      Alert.alert('Location Update', err?.message || 'Unable to update location');
    } finally {
      setUpdatingLocation(false);
    }
  };

  const handleDeleteAccount = () => {
    setShowDeleteAccountModal(true);
  };

  // =========================================================================
  // 4. NOTIFICATIONS & PREFERENCES (PERSISTED VIA SAFE STORAGE)
  // =========================================================================
  const [pushEnabled, setPushEnabled] = useState(true);
  const [orderTrackingAlerts, setOrderTrackingAlerts] = useState(true);
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [promoAlerts, setPromoAlerts] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [whatsAppUpdates, setWhatsAppUpdates] = useState(true);

  // Unified persistent settings store backed by @ashirwad/auth safeStore
  const safeSettingsStore = useMemo(
    () => ({
      async getItem(key: string): Promise<string | null> {
        return safeStore.getItemAsync(key);
      },
      async setItem(key: string, val: string): Promise<void> {
        await safeStore.setItemAsync(key, val);
      },
    }),
    []
  );

  // Load notification preferences on mount
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const s0 = await safeSettingsStore.getItem('pref_push_enabled');
        if (s0 !== null && isMounted) setPushEnabled(s0 === 'true');
        const s1 = await safeSettingsStore.getItem('pref_order_alerts');
        if (s1 !== null && isMounted) setOrderTrackingAlerts(s1 === 'true');
        const s2 = await safeSettingsStore.getItem('pref_sms_enabled');
        if (s2 !== null && isMounted) setSmsEnabled(s2 === 'true');
        const s3 = await safeSettingsStore.getItem('pref_promo_alerts');
        if (s3 !== null && isMounted) setPromoAlerts(s3 === 'true');
        const s4 = await safeSettingsStore.getItem('pref_sound_enabled');
        if (s4 !== null && isMounted) setSoundEnabled(s4 === 'true');
        const s5 = await safeSettingsStore.getItem('pref_whatsapp_updates');
        if (s5 !== null && isMounted) setWhatsAppUpdates(s5 === 'true');
      } catch (_) {}
    })();
    return () => {
      isMounted = false;
    };
  }, [safeSettingsStore]);

  const handleTogglePush = async (val: boolean) => {
    setPushEnabled(val);
    try {
      const res = await pushNotificationService.setPushEnabled(val, getEffectiveUserId());
      if (val && res.permissionDenied) {
        setPushEnabled(false);
        Alert.alert(
          'Notification Permission Required',
          'Allow Notifications for Ashirwad Connect in your device Settings to receive alerts in your mobile notification tray.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
          ]
        );
      }
    } catch (_) {}
  };
  const handleToggleOrderAlerts = async (val: boolean) => {
    setOrderTrackingAlerts(val);
    try {
      await safeSettingsStore.setItem('pref_order_alerts', val ? 'true' : 'false');
    } catch (_) {}
  };
  const handleToggleSms = async (val: boolean) => {
    setSmsEnabled(val);
    try {
      await safeSettingsStore.setItem('pref_sms_enabled', val ? 'true' : 'false');
    } catch (_) {}
  };
  const handleTogglePromo = async (val: boolean) => {
    setPromoAlerts(val);
    try {
      await safeSettingsStore.setItem('pref_promo_alerts', val ? 'true' : 'false');
    } catch (_) {}
  };
  const handleToggleSound = async (val: boolean) => {
    setSoundEnabled(val);
    try {
      await safeSettingsStore.setItem('pref_sound_enabled', val ? 'true' : 'false');
    } catch (_) {}
  };
  const handleToggleWhatsApp = async (val: boolean) => {
    setWhatsAppUpdates(val);
    try {
      await safeSettingsStore.setItem('pref_whatsapp_updates', val ? 'true' : 'false');
    } catch (_) {}
  };

  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isPremium = isCustomerPremium(user);
  const shouldShow = (sec: SettingsSection) => activeSection === sec;
  const currentMeta = SECTION_META[activeSection] || SECTION_META.all;
  const activeChannelCount = [
    pushEnabled,
    orderTrackingAlerts,
    smsEnabled,
    promoAlerts,
    soundEnabled,
    whatsAppUpdates,
  ].filter(Boolean).length;

  const handleHeaderBack = useCallback(() => {
    if (openedFromHub && activeSection !== 'all') {
      openSection('all', false);
      return true;
    }
    if (navigation?.goBack) navigation.goBack();
    else if (navigation?.navigate) navigation.navigate('Profile');
    return true;
  }, [openedFromHub, activeSection, openSection, navigation]);

  useEffect(() => {
    if (!(openedFromHub && activeSection !== 'all')) return;
    const onBack = () => {
      openSection('all', false);
      return true;
    };
    const unreg = navigation?.registerBackHandler?.(onBack);
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => {
      unreg?.();
      sub.remove();
    };
  }, [openedFromHub, activeSection, openSection, navigation]);

  return (
    <View style={[styles.screenContainer, { backgroundColor: 'transparent' }]}>
      {/* Matching HomeScreen Blurred Ambient Liquid Glass Background */}
      <BlurredAmbientBackground />

      {/* ── Unified Brand Global Header (Updates Dynamically Per Settings Page) ── */}
      <AshirwadGlobalHeader
        showBack={true}
        onBack={handleHeaderBack}
        onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
        onOpenNotifications={onOpenNotifications || (() => navigation?.navigate?.('Notifications'))}
        unreadNotificationsCount={unreadNotificationsCount}
        companyName={companyName}
        territory={currentMeta.title}
        showNotificationBell={true}
        rightActionText={
          activeSection !== 'all'
            ? 'All Hub'
            : appLockConfig?.enabled
              ? '🔒 Lock'
              : undefined
        }
        onRightAction={
          activeSection !== 'all'
            ? () => openSection('all', false)
            : appLockConfig?.enabled
              ? lockApp
              : undefined
        }
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 0}
      >
        <ScrollView
          ref={scrollViewRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 150 }}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled={true}
          scrollEventThrottle={16}
          decelerationRate="normal"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          overScrollMode="always"
        >
        {/* =====================================================================
            0. EXECUTIVE SETTINGS OVERVIEW HUB (ONLY ON 'all' OVERVIEW PAGE)
           ===================================================================== */}
        {activeSection === 'all' && (
          <>
            <GlassSectionCard isDark={isDark}>
              <View style={styles.consoleProfileRow}>
                <View style={styles.consoleAvatarSquircle}>
                  {user?.profile_photo_url ? (
                    <Image source={{ uri: user.profile_photo_url }} style={styles.consoleAvatarImg} />
                  ) : (
                    <Text style={styles.consoleAvatarLetter}>
                      {(fullName || 'A').charAt(0).toUpperCase()}
                    </Text>
                  )}
                  <View style={styles.consoleAvatarCheck}>
                    <Text style={styles.consoleAvatarCheckText}>✓</Text>
                  </View>
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.consoleNameRow}>
                    <Text
                      style={[styles.consoleUserName, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                      numberOfLines={1}
                    >
                      {fullName || 'Ashirwad Retailer'}
                    </Text>
                    {isPremium ? (
                      <View style={styles.vipGoldChip}>
                        <Text style={styles.vipGoldChipText}>👑 VIP GOLD</Text>
                      </View>
                    ) : (
                      <View style={styles.verifiedPartnerPill}>
                        <Text style={styles.verifiedPartnerText}>● Verified</Text>
                      </View>
                    )}
                  </View>

                  <Text style={[styles.consoleUserEmail, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
                    {user?.email || 'No registered email'}
                  </Text>

                  <View style={styles.consoleMetaRow}>
                    <View
                      style={[
                        styles.consoleZoneChip,
                        { backgroundColor: isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(241, 245, 249, 0.9)' },
                      ]}
                    >
                      <Text style={[styles.consoleZoneText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                        ⚙️ 8 Dedicated Pages
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Integrated Settings Status Glass Pod */}
              <View
                style={[
                  styles.consoleStatusPod,
                  {
                    backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.74)',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(226, 218, 204, 0.70)',
                  },
                ]}
              >
                <TouchableOpacity
                  style={styles.consoleStatCell}
                  activeOpacity={0.75}
                  onPress={() => openSection('applock', true)}
                >
                  <Text style={[styles.consoleStatLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    APP LOCK
                  </Text>
                  <Text
                    style={[
                      styles.consoleStatValue,
                      { color: appLockConfig?.enabled ? '#059669' : '#f59e0b' },
                    ]}
                    numberOfLines={1}
                  >
                    {appLockConfig?.enabled ? 'Protected' : 'Not Active'}
                  </Text>
                </TouchableOpacity>

                <View style={[styles.consoleStatSep, { backgroundColor: isDark ? '#334155' : '#e2e8f0' }]} />

                <TouchableOpacity
                  style={styles.consoleStatCell}
                  activeOpacity={0.75}
                  onPress={() => openSection('sessions', true)}
                >
                  <Text style={[styles.consoleStatLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    SESSIONS
                  </Text>
                  <Text style={[styles.consoleStatValue, { color: theme.textPrimary }]} numberOfLines={1}>
                    {sessions.length} Active
                  </Text>
                </TouchableOpacity>

                <View style={[styles.consoleStatSep, { backgroundColor: isDark ? '#334155' : '#e2e8f0' }]} />

                <TouchableOpacity
                  style={styles.consoleStatCell}
                  activeOpacity={0.75}
                  onPress={() => openSection('addresses', true)}
                >
                  <Text style={[styles.consoleStatLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    DELIVERY HUBS
                  </Text>
                  <Text style={[styles.consoleStatValue, { color: '#2563eb' }]} numberOfLines={1}>
                    {addresses.length} {addresses.length === 1 ? 'Hub' : 'Hubs'}
                  </Text>
                </TouchableOpacity>
              </View>
            </GlassSectionCard>

            {/* Professional Grouped Settings Directory (Each Item Opens Its Separate Dedicated Page) */}
            {[
              {
                groupTitle: 'ACCOUNT & SECURITY',
                items: [
                  {
                    key: 'personal' as SettingsSection,
                    icon: '👤',
                    title: 'Commercial Profile',
                    subtitle: 'Authorized name, registered email & mobile',
                    pill: 'Verified',
                    pillColor: '#f0641c',
                  },
                  {
                    key: 'applock' as SettingsSection,
                    icon: '🛡️',
                    title: 'App Lock & Biometrics',
                    subtitle: `${bioCaps?.available ? `${bioCaps.displayName} & ` : ''}4-digit PIN security`,
                    pill: appLockConfig?.enabled ? 'Protected' : 'Off',
                    pillColor: appLockConfig?.enabled ? '#059669' : '#64748b',
                  },
                  {
                    key: 'sessions' as SettingsSection,
                    icon: '🔐',
                    title: 'Active Sessions & Audit Log',
                    subtitle: 'Signed-in devices, GPS telemetry & history',
                    pill: `${sessions.length} Active`,
                    pillColor: '#0284c7',
                  },
                ],
              },
              {
                groupTitle: 'DELIVERY & PREFERENCES',
                items: [
                  {
                    key: 'addresses' as SettingsSection,
                    icon: '📍',
                    title: 'Delivery Hubs & Addresses',
                    subtitle: 'Outlet locations, pincodes & primary hub',
                    pill: `${addresses.length} Hubs`,
                    pillColor: '#2563eb',
                  },
                  {
                    key: 'notifications' as SettingsSection,
                    icon: '🔔',
                    title: 'Notifications & Channels',
                    subtitle: 'Push, SMS, WhatsApp & sound controls',
                    pill: `${activeChannelCount}/6 On`,
                    pillColor: '#d97706',
                  },
                  {
                    key: 'appearance' as SettingsSection,
                    icon: '🎨',
                    title: 'Appearance & Display',
                    subtitle: 'Light/Dark theme, contrast & layout density',
                    pill: isDark ? 'Dark' : 'Light',
                    pillColor: '#7c3aed',
                  },
                ],
              },
              {
                groupTitle: 'SUPPORT, LEGAL & ACCOUNT',
                items: [
                  {
                    key: 'support' as SettingsSection,
                    icon: 'ℹ️',
                    title: 'Support, Legal & Version',
                    subtitle: 'Hotline, issue reporter, policies & releases',
                    pill: 'v3.0.0',
                    pillColor: '#059669',
                  },
                  {
                    key: 'danger' as SettingsSection,
                    icon: '⚠️',
                    title: 'Account Deletion (Danger Zone)',
                    subtitle: 'Permanent credential removal via Email OTP',
                    pill: 'OTP',
                    pillColor: '#dc2626',
                    isDanger: true,
                  },
                ],
              },
            ].map((group) => (
              <React.Fragment key={group.groupTitle}>
                <View style={styles.directoryGroupHeader}>
                  <Text style={styles.directoryGroupTitle}>{group.groupTitle}</Text>
                </View>
                <GlassSectionCard isDark={isDark} style={{ paddingVertical: 6 }}>
                  {group.items.map((item, idx) => (
                    <TouchableOpacity
                      key={item.key}
                      activeOpacity={0.72}
                      onPress={() => openSection(item.key, true)}
                      style={[
                        styles.directoryRow,
                        idx < group.items.length - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(226,218,204,0.65)',
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.directoryIconCircle,
                          { backgroundColor: `${item.pillColor}18` },
                        ]}
                      >
                        <Text style={{ fontSize: 17 }}>{item.icon}</Text>
                      </View>
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text
                          style={[
                            styles.directoryRowTitle,
                            { color: (item as any).isDanger ? '#dc2626' : isDark ? '#f8fafc' : '#0f172a' },
                          ]}
                        >
                          {item.title}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.directoryRowSub, { color: isDark ? '#94a3b8' : '#64748b' }]}
                        >
                          {item.subtitle}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.directoryStatusPill,
                          { backgroundColor: `${item.pillColor}18` },
                        ]}
                      >
                        <Text style={[styles.directoryStatusText, { color: item.pillColor }]}>
                          {item.pill}
                        </Text>
                      </View>
                      <Text style={[styles.directoryChevron, { color: isDark ? '#64748b' : '#94a3b8' }]}>
                        ›
                      </Text>
                    </TouchableOpacity>
                  ))}
                </GlassSectionCard>
              </React.Fragment>
            ))}
          </>
        )}

        {/* =====================================================================
            1. PERSONAL INFORMATION SECTION
           ===================================================================== */}
        {shouldShow('personal') && (
          <>
            {activeSection === 'all' && (
              <SectionDivider
                badge="01 · COMMERCIAL PROFILE"
                accentColor="#f0641c"
                bgTint="rgba(240, 100, 28, 0.14)"
                borderTint="rgba(240, 100, 28, 0.30)"
                rightText="Verified Identity"
                isDark={isDark}
              />
            )}
            <GlassSectionCard isDark={isDark}>
            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionIconBadge}>
                <Text style={{ fontSize: 18 }}>👤</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0, paddingRight: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary, flexShrink: 1 }]}>
                    Professional Information
                  </Text>
                  <View style={styles.sectionStatusPill}>
                    <Text style={styles.sectionStatusPillText}>Verified</Text>
                  </View>
                </View>
                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                  Your registered commercial identity, authorized manager, and contact numbers.
                </Text>
              </View>

              {!isEditingName ? (
                <TouchableOpacity
                  style={[styles.actionHeaderBtn, { borderColor: theme.primary, flexShrink: 0 }]}
                  onPress={() => setIsEditingName(true)}
                >
                  <Text style={[styles.actionHeaderBtnText, { color: theme.primary }]}>✏️ Edit Name</Text>
                </TouchableOpacity>
              ) : (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity
                    style={styles.cancelHeaderBtn}
                    onPress={() => setIsEditingName(false)}
                    disabled={savingName}
                  >
                    <Text style={styles.cancelHeaderBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.saveHeaderBtn, { backgroundColor: theme.primary }]}
                    onPress={handleSaveName}
                    disabled={savingName}
                  >
                    {savingName ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.saveHeaderBtnText}>✓ Save</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* User Profile Mini Banner */}
            <View style={[styles.profileBannerBox, { backgroundColor: isDark ? '#141d2e' : '#f8fafc', borderColor: theme.border }]}>
              <View style={styles.profileAvatarCircle}>
                <Text style={styles.profileAvatarText}>
                  {fullName.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() || 'AE'}
                </Text>
                <View style={styles.avatarOnlineDot} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.bannerUserName, { color: theme.textPrimary }]}>{fullName}</Text>
                <Text style={[styles.bannerUserEmail, { color: theme.textMuted }]}>{user?.email || 'No registered email'}</Text>
                <View style={styles.badgeRow}>
                  {isPremium ? (
                    <View style={styles.tierBadge}>
                      <Text style={styles.tierBadgeText}>👑 VIP Wholesale Partner</Text>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.tierBadge,
                        {
                          backgroundColor: isDark ? 'rgba(148, 163, 184, 0.16)' : '#f1f5f9',
                          borderColor: isDark ? 'rgba(148, 163, 184, 0.28)' : '#cbd5e1',
                        },
                      ]}
                    >
                      <Text style={[styles.tierBadgeText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                        ● Standard Wholesale
                      </Text>
                    </View>
                  )}
                  <View style={styles.territoryBadge}>
                    <Text style={styles.territoryBadgeText}>📍 Patna Central Zone</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Inputs & Fields Grid */}
            <View style={styles.fieldsGrid}>
              {/* Full Name */}
              <View style={styles.fieldBox}>
                <Text style={[styles.inputLabel, { color: theme.textMuted }]}>AUTHORIZED FULL NAME</Text>
                <TextInput
                  style={[
                    styles.textInput,
                    {
                      color: theme.textPrimary,
                      borderColor: isEditingName ? theme.primary : theme.border,
                      backgroundColor: isEditingName
                        ? isDark
                          ? '#1e293b'
                          : '#ffffff'
                        : isDark
                        ? '#0f172a'
                        : '#f8fafc',
                    },
                  ]}
                  editable={isEditingName}
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Enter full name"
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Primary Email */}
              <View style={styles.fieldBox}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>PRIMARY REGISTERED EMAIL</Text>
                  <View style={styles.verifiedBadge}>
                    <Text style={styles.verifiedBadgeText}>✓ Auth Verified</Text>
                  </View>
                </View>
                <TextInput
                  style={[
                    styles.textInput,
                    {
                      color: '#64748b',
                      borderColor: theme.border,
                      backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                    },
                  ]}
                  editable={false}
                  value={user?.email || 'No registered email'}
                />
              </View>
            </View>

            {/* Unified Phone Number & WhatsApp Channel */}
            <View style={[styles.phoneChannelCard, { backgroundColor: isDark ? '#141d2e' : '#f0fdf4', borderColor: '#86efac' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={[styles.phoneIconCircle, { backgroundColor: 'rgba(34, 197, 94, 0.15)' }]}>
                  <Text style={{ fontSize: 20 }}>📱</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Text style={[styles.phoneText, { color: theme.textPrimary }]}>
                      {phone ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : '+91 62756 45837'}
                    </Text>
                    <View style={styles.whatsAppBadge}>
                      <View style={styles.greenDot} />
                      <Text style={styles.whatsAppBadgeText}>WhatsApp Verified</Text>
                    </View>
                  </View>
                  <Text style={[styles.phoneDesc, { color: theme.textMuted }]}>
                    Configured for real-time dispatch alerts, digital tax invoices, and instant OTP delivery.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.changePhoneBtn}
                onPress={() => {
                  setNewPhoneInput(phone);
                  setShowPhoneModal(true);
                }}
              >
                <Text style={styles.changePhoneBtnText}>✏️ Change Number</Text>
              </TouchableOpacity>
            </View>
          </GlassSectionCard>
          </>
        )}

        {/* =====================================================================
            2. APP LOCK & BIOMETRIC SECURITY SECTION
           ===================================================================== */}
        {shouldShow('applock') && (
          <>
            {activeSection === 'all' && (
              <SectionDivider
                badge="02 · APP LOCK & BIOMETRICS"
                accentColor="#059669"
                bgTint="rgba(5, 150, 105, 0.14)"
                borderTint="rgba(5, 150, 105, 0.30)"
                rightText={appLockConfig?.enabled ? 'Protected' : 'Disabled'}
                isDark={isDark}
              />
            )}
            <GlassSectionCard isDark={isDark}>
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIconBadge, { backgroundColor: isDark ? 'rgba(255, 103, 31, 0.2)' : '#fff7ed' }]}>
                <Text style={{ fontSize: 18 }}>🛡️</Text>
              </View>
              <View style={{ flex: 1, paddingRight: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                    App Lock & Biometric Security
                  </Text>
                  <View
                    style={[
                      styles.sectionStatusPill,
                      {
                        backgroundColor: appLockConfig?.enabled
                          ? isDark
                            ? 'rgba(34, 197, 94, 0.18)'
                            : '#dcfce7'
                          : isDark
                          ? '#1e293b'
                          : '#f1f5f9',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.sectionStatusPillText,
                        { color: appLockConfig?.enabled ? '#16a34a' : theme.textMuted },
                      ]}
                    >
                      {appLockConfig?.enabled ? '● Protected' : 'Off'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                  Automatically locks Ashirwad Connect when closed or minimized using {bioCaps?.available ? `${bioCaps.displayName} & ` : ''}4-digit PIN.
                </Text>
              </View>
            </View>

            <View style={styles.toggleList}>
              {/* Master App Lock Toggle */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>🔒</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>Enable App Lock</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Always requires verification whenever the app is closed & reopened.
                  </Text>
                </View>
                <Switch
                  value={Boolean(appLockConfig?.enabled)}
                  onValueChange={handleToggleAppLock}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />

              {/* Platform-Adaptive Biometrics Toggle */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>
                    {bioCaps?.biometricType === 'face_id' || bioCaps?.biometricType === 'face_unlock' ? '🪪' : '👆'}
                  </Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>
                    {bioCaps?.available
                      ? `Unlock with ${bioCaps.displayName}`
                      : Platform.OS === 'ios'
                      ? 'Face ID / Touch ID Unlock'
                      : 'Fingerprint / Face Unlock'}
                  </Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    {bioCaps?.available
                      ? `${bioCaps.displayName} detected & ready on this device.`
                      : bioCaps?.hasHardware
                      ? 'Biometrics not enrolled in device Settings. Fallback PIN is active.'
                      : 'Hardware biometrics unavailable; 4-digit App Lock PIN will be used.'}
                  </Text>
                </View>
                <Switch
                  value={Boolean(appLockConfig?.useBiometrics && bioCaps?.available)}
                  onValueChange={handleToggleAppLockBiometrics}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />

              {/* 4-Digit Backup / Primary App Lock PIN */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>🔢</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>
                    4-Digit Backup App PIN
                  </Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    {appLockConfig?.hasPin
                      ? 'Configured • Unlocks app whenever Face ID or Fingerprint fails.'
                      : 'Not created yet • Required as fallback if biometrics do not match.'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={handleOpenPinSetup}
                  style={[
                    styles.appLockPinBtn,
                    {
                      backgroundColor: isDark ? 'rgba(255, 103, 31, 0.16)' : '#fff7ed',
                      borderColor: isDark ? 'rgba(255, 103, 31, 0.4)' : '#fed7aa',
                    },
                  ]}
                  activeOpacity={0.75}
                >
                  <Text style={styles.appLockPinBtnText}>
                    {appLockConfig?.hasPin ? 'Change PIN' : 'Create PIN'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Auto-Lock Timing Chips + Test Lock Now */}
              {appLockConfig?.enabled && (
                <>
                  <View style={[styles.divider, { backgroundColor: theme.border }]} />
                  <View style={{ paddingVertical: 10 }}>
                    <Text style={[styles.toggleLabel, { color: theme.textPrimary, marginBottom: 4 }]}>
                      Auto-Lock Delay When Minimized
                    </Text>
                    <Text style={[styles.toggleDesc, { color: theme.textMuted, marginBottom: 10 }]}>
                      Note: Closing the app always locks immediately on next launch.
                    </Text>
                    <View style={styles.autoLockChipsRow}>
                      {[
                        { label: 'Immediately', val: 0 as AppLockTimeoutSeconds },
                        { label: '30 sec', val: 30 as AppLockTimeoutSeconds },
                        { label: '1 min', val: 60 as AppLockTimeoutSeconds },
                        { label: '5 min', val: 300 as AppLockTimeoutSeconds },
                      ].map((opt) => {
                        const selected = (appLockConfig.lockTimeoutSeconds ?? 0) === opt.val;
                        return (
                          <TouchableOpacity
                            key={opt.val}
                            activeOpacity={0.75}
                            onPress={() => handleSelectAutoLockDelay(opt.val)}
                            style={[
                              styles.autoLockChip,
                              {
                                backgroundColor: selected
                                  ? '#ff671f'
                                  : isDark
                                  ? '#1e293b'
                                  : '#f1f5f9',
                                borderColor: selected
                                  ? '#ff671f'
                                  : isDark
                                  ? '#334155'
                                  : '#cbd5e1',
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.autoLockChipText,
                                { color: selected ? '#ffffff' : theme.textPrimary },
                              ]}
                            >
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <TouchableOpacity
                      onPress={lockApp}
                      activeOpacity={0.8}
                      style={[
                        styles.testLockBtn,
                        {
                          backgroundColor: isDark ? 'rgba(59, 130, 246, 0.14)' : '#eff6ff',
                          borderColor: isDark ? 'rgba(59, 130, 246, 0.35)' : '#bfdbfe',
                        },
                      ]}
                    >
                      <Text style={styles.testLockBtnText}>🔒 Lock App Now (Test Lock Screen)</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          </GlassSectionCard>
          </>
        )}

        {/* =====================================================================
            3. ACTIVE SESSIONS & SECURITY SECTION (Redesigned Frosted Glass UI + Live Map)
           ===================================================================== */}
        {shouldShow('sessions') && (
          <>
            {activeSection === 'all' && (
              <SectionDivider
                badge="03 · SESSIONS & AUDIT LOG"
                accentColor="#0284c7"
                bgTint="rgba(2, 132, 199, 0.14)"
                borderTint="rgba(2, 132, 199, 0.30)"
                rightText={`${sessions.length} Active`}
                isDark={isDark}
              />
            )}
            <AshirwadActiveSessionsSection
              isDark={isDark}
              theme={theme}
              sessions={sessions}
              history={history}
              currentSession={currentSession}
              otherSessions={otherSessions}
              loadingSessions={loadingSessions}
              showMaskedIp={showMaskedIp}
              expandedDetails={expandedDetails}
              revokingId={revokingId}
              revokingAll={revokingAll}
              updatingLocation={updatingLocation}
              onToggleMaskIp={() => setShowMaskedIp(!showMaskedIp)}
              onToggleExpandedDetails={() => setExpandedDetails(!expandedDetails)}
              onRefreshSessions={loadSessions}
              onSyncCurrentGps={handleRefreshDeviceLocation}
              onOpenMap={handleOpenMap}
              onSignOutCurrent={handleSignOutCurrent}
              onSignOutOther={handleSignOutOther}
              onSignOutAllOthers={handleSignOutAllOthers}
              formatActivityTime={formatActivityTime}
              formatLoginDate={formatLoginDate}
              maskIp={maskIp}
              cleanDeviceName={cleanDeviceName}
            />
          </>
        )}

        {/* =====================================================================
            4. SAVED ADDRESSES SECTION (Delivery Hubs - Redesigned UI/UX)
           ===================================================================== */}
        {shouldShow('addresses') && (
          <>
            {activeSection === 'all' && (
              <SectionDivider
                badge="04 · DELIVERY HUBS & ADDRESSES"
                accentColor="#2563eb"
                bgTint="rgba(37, 99, 235, 0.14)"
                borderTint="rgba(37, 99, 235, 0.30)"
                rightText={`${addresses.length} ${addresses.length === 1 ? 'Hub' : 'Hubs'}`}
                isDark={isDark}
              />
            )}
            <GlassSectionCard isDark={isDark}>
            {/* Redesigned Section Header without any overlap */}
            <View style={styles.hubHeaderContainer}>
              <View style={styles.hubHeaderTopRow}>
                <View style={styles.hubHeaderTitleGroup}>
                  <View style={[styles.hubIconBadge, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff' }]}>
                    <Text style={{ fontSize: 20 }}>📍</Text>
                  </View>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <View style={styles.hubTitleBadgeRow}>
                      <Text style={[styles.sectionTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                        Delivery Hubs
                      </Text>
                      <View style={[styles.countBadge, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.25)' : '#dbeafe' }]}>
                        <Text style={[styles.countBadgeText, { color: isDark ? '#93c5fd' : '#1d4ed8' }]}>
                          {addresses.length} {addresses.length === 1 ? 'Hub' : 'Hubs'}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                      Wholesale store locations & dispatch drops
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    showAddAddressForm ? styles.cancelAddBtn : styles.addAddressBtn,
                    !showAddAddressForm && { backgroundColor: theme.primary },
                  ]}
                  onPress={() => {
                    if (showAddAddressForm) {
                      setShowAddAddressForm(false);
                      setEditingAddressId(null);
                    } else {
                      handleOpenAddAddressForm();
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={showAddAddressForm ? styles.cancelAddBtnText : styles.addAddressBtnText}>
                    {showAddAddressForm ? '✕ Close' : '+ Add Hub'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Add / Edit Address Form Collapsible */}
            {showAddAddressForm && (
              <View
                style={[
                  styles.addAddressFormContainer,
                  {
                    backgroundColor: isDark ? '#141d2e' : '#f8fafc',
                    borderColor: isDark ? '#1e3a5f' : '#e2e8f0',
                  },
                ]}
              >
                <View style={styles.formTitleRow}>
                  <Text style={[styles.formHeaderTitle, { color: theme.textPrimary }]}>
                    {editingAddressId ? 'Edit Delivery Hub & Pin' : 'Register New Delivery Hub'}
                  </Text>
                  <View style={[styles.formPillBadge, { backgroundColor: '#dcfce7' }]}>
                    <Text style={[styles.formPillBadgeText, { color: '#15803d' }]}>GPS Pin Sync</Text>
                  </View>
                </View>

                <AddressPinStatusCard
                  latitude={addressLat}
                  longitude={addressLng}
                  locationSource={addressLocationSource}
                  gpsStatus={pinGpsStatus}
                  gpsError={pinGpsError}
                  onOpenMapPicker={() => setPinPickerVisible(true)}
                  onRequestLiveGps={() => detectLiveAddressPin(true, true)}
                />

                {/* Address Line */}
                <View style={styles.formField}>
                  <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                    SHOP / PREMISE ADDRESS (BUILDING, LANDMARK)
                  </Text>
                  <TextInput
                    style={[
                      styles.textInput,
                      {
                        color: theme.textPrimary,
                        borderColor: isDark ? '#334155' : theme.border,
                        backgroundColor: isDark ? '#1e293b' : '#ffffff',
                      },
                    ]}
                    placeholder="e.g. Shop No. 14, Main Market, Ashok Rajpath"
                    placeholderTextColor="#94a3b8"
                    value={addressLine}
                    onChangeText={setAddressLine}
                  />
                </View>

                {/* District and State Grid */}
                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                      DISTRICT / CITY {lookupLoading && <Text style={{ color: '#d97706' }}>(Resolving...)</Text>}
                    </Text>
                    <TextInput
                      style={[
                        styles.textInput,
                        {
                          color: theme.textPrimary,
                          borderColor: isDark ? '#334155' : theme.border,
                          backgroundColor: isDark ? '#1e293b' : '#ffffff',
                        },
                      ]}
                      placeholder="e.g. Patna"
                      placeholderTextColor="#94a3b8"
                      value={district}
                      onChangeText={setDistrict}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>STATE</Text>
                    <TextInput
                      style={[
                        styles.textInput,
                        {
                          color: theme.textPrimary,
                          borderColor: isDark ? '#334155' : theme.border,
                          backgroundColor: isDark ? '#1e293b' : '#ffffff',
                        },
                      ]}
                      placeholder="e.g. Bihar"
                      placeholderTextColor="#94a3b8"
                      value={state}
                      onChangeText={setState}
                    />
                  </View>
                </View>

                {/* Pincode & Default Checkbox */}
                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>PINCODE (6-DIGIT)</Text>
                    <TextInput
                      style={[
                        styles.textInput,
                        {
                          color: theme.textPrimary,
                          borderColor: isDark ? '#334155' : theme.border,
                          backgroundColor: isDark ? '#1e293b' : '#ffffff',
                        },
                      ]}
                      placeholder="e.g. 800001"
                      placeholderTextColor="#94a3b8"
                      keyboardType="number-pad"
                      maxLength={6}
                      value={pincode}
                      onChangeText={handlePincodeChange}
                    />
                  </View>

                  <TouchableOpacity
                    style={styles.defaultCheckRow}
                    onPress={() => setIsDefaultAddress(!isDefaultAddress)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.checkBox, isDefaultAddress && { backgroundColor: theme.primary, borderColor: theme.primary }]}>
                      {isDefaultAddress && <Text style={styles.checkMark}>✓</Text>}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.checkLabel, { color: theme.textPrimary }]}>
                        Primary Hub
                      </Text>
                      <Text style={[styles.checkSubLabel, { color: theme.textMuted }]}>
                        Default dispatch
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>

                {/* Save Address Button */}
                <TouchableOpacity
                  style={[styles.saveAddressBtn, { backgroundColor: theme.primary }]}
                  onPress={handleSaveAddress}
                  disabled={savingAddress}
                  activeOpacity={0.85}
                >
                  {savingAddress ? (
                    <ActivityIndicator color="#ffffff" size="small" />
                  ) : (
                    <Text style={styles.saveAddressBtnText}>
                      {editingAddressId ? 'Update Delivery Hub' : 'Save Delivery Hub'}
                    </Text>
                  )}
                </TouchableOpacity>

                <AddressPinPickerModal
                  visible={pinPickerVisible}
                  initialLatitude={addressLat}
                  initialLongitude={addressLng}
                  initialSource={addressLocationSource}
                  addressHint={{ street: addressLine, district, state, pincode }}
                  onConfirm={(res: ConfirmedPinResult) => {
                    const pinMoved =
                      addressLat === null ||
                      addressLng === null ||
                      Math.abs(addressLat - res.latitude) > 0.0005 ||
                      Math.abs(addressLng - res.longitude) > 0.0005;
                    const shouldRefreshLocationFields = !editingAddressId || pinMoved;

                    setAddressLat(res.latitude);
                    setAddressLng(res.longitude);
                    setAddressLocationSource(res.location_source);
                    setPinGpsStatus('granted');
                    setPinGpsError(null);

                    const cleanPin = extractCleanPincode(res.suggestedPincode);
                    if (res.suggestedDistrict && res.suggestedDistrict !== 'Unavailable') {
                      setDistrict((prev) =>
                        shouldRefreshLocationFields || !prev.trim() ? res.suggestedDistrict! : prev
                      );
                    }
                    if (res.suggestedState && res.suggestedState !== 'Unavailable') {
                      setState((prev) =>
                        shouldRefreshLocationFields || !prev.trim() ? res.suggestedState! : prev
                      );
                    }
                    if (cleanPin) {
                      setPincode((prev) => (shouldRefreshLocationFields || !prev.trim() ? cleanPin : prev));
                    }
                    if (res.suggestedStreet) {
                      setAddressLine((prev) => (!prev.trim() ? res.suggestedStreet! : prev));
                    }
                    setPinPickerVisible(false);
                  }}
                  onClose={() => setPinPickerVisible(false)}
                />
              </View>
            )}

            {/* Addresses List */}
            {loadingAddresses ? (
              <ActivityIndicator color={theme.primary} style={{ marginVertical: 20 }} />
            ) : addresses.length === 0 ? (
              <View style={[styles.emptyAddressBox, { backgroundColor: isDark ? '#141d2e' : '#f8fafc', borderColor: theme.border }]}>
                <View style={[styles.emptyIconCircle, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.15)' : '#eff6ff' }]}>
                  <Text style={{ fontSize: 32 }}>📍</Text>
                </View>
                <Text style={[styles.emptyAddressTitle, { color: theme.textPrimary }]}>
                  No Saved Delivery Hubs
                </Text>
                <Text style={[styles.emptyAddressSub, { color: theme.textMuted }]}>
                  Add your primary shop location or warehouse gate to speed up checkout and order dispatch.
                </Text>
                <TouchableOpacity
                  style={[styles.addFirstAddressBtn, { backgroundColor: theme.primary }]}
                  onPress={handleOpenAddAddressForm}
                  activeOpacity={0.8}
                >
                  <Text style={styles.addFirstAddressBtnText}>+ Add First Delivery Hub</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                {addresses.map((addr) => {
                  const isDef = !!addr.is_default;
                  return (
                    <View
                      key={addr.id}
                      style={[
                        styles.addressCard,
                        {
                          backgroundColor: isDark ? '#141d2e' : '#ffffff',
                          borderColor: isDef ? (isDark ? '#3b82f6' : '#2563eb') : (isDark ? '#1e293b' : '#e2e8f0'),
                          borderWidth: isDef ? 1.8 : 1,
                        },
                        isDef && styles.defaultCardShadow,
                      ]}
                    >
                      {/* Top Status Banner for Default Hub */}
                      {isDef && (
                        <View style={[styles.defaultHubTopBanner, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.15)' : '#eff6ff' }]}>
                          <View style={styles.defaultBadgeGroup}>
                            <View style={styles.defaultDot} />
                            <Text style={styles.defaultBadgeTitle}>PRIMARY DISPATCH HUB</Text>
                          </View>
                          <Text style={styles.defaultBadgeTag}>Default</Text>
                        </View>
                      )}

                      <View style={styles.addressCardBody}>
                        {/* Address details */}
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text style={[styles.addrLineText, { color: theme.textPrimary }]}>
                            {addr.address_line}
                          </Text>
                          <View style={styles.addrMetaRow}>
                            <Text style={{ fontSize: 13, marginRight: 4 }}>📍</Text>
                            <Text style={[styles.addrMetaText, { color: theme.textMuted }]}>
                              {addr.district || 'Patna'}, {addr.state}
                            </Text>
                            <View style={[styles.pinPill, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
                              <Text style={[styles.pinPillText, { color: theme.textPrimary }]}>
                                PIN: {addr.pincode}
                              </Text>
                            </View>
                          </View>
                          {Number.isFinite(Number((addr as any).latitude)) && Number.isFinite(Number((addr as any).longitude)) && Number((addr as any).latitude) !== 0 ? (
                            <Text style={{ fontSize: 11, fontWeight: '700', color: isDark ? '#6ee7b7' : '#047857', marginTop: 4 }}>
                              📌 Doorstep Pin: {Number((addr as any).latitude).toFixed(5)}, {Number((addr as any).longitude).toFixed(5)}
                            </Text>
                          ) : (
                            <Text style={{ fontSize: 11, fontWeight: '600', color: isDark ? '#fbbf24' : '#b45309', marginTop: 4 }}>
                              🗺️ Tap Edit to set doorstep map pin
                            </Text>
                          )}
                        </View>

                        {/* Action buttons */}
                        <View style={styles.addressActionsRow}>
                          <TouchableOpacity
                            style={[
                              styles.deleteAddrBtn,
                              {
                                backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff',
                                borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
                              },
                            ]}
                            onPress={() => handleOpenEditAddressForm(addr)}
                            activeOpacity={0.7}
                          >
                            <Text style={styles.deleteAddrIcon}>✏️</Text>
                          </TouchableOpacity>
                          {!isDef && (
                            <TouchableOpacity
                              style={[
                                styles.setDefaultBtn,
                                {
                                  backgroundColor: isDark ? 'rgba(255, 103, 31, 0.12)' : '#fff7ed',
                                  borderColor: isDark ? 'rgba(255, 103, 31, 0.35)' : '#fed7aa',
                                },
                              ]}
                              onPress={() => handleSetDefaultAddress(addr.id)}
                              activeOpacity={0.7}
                            >
                              <Text style={[styles.setDefaultBtnText, { color: '#ea580c' }]}>
                                Set Default
                              </Text>
                            </TouchableOpacity>
                          )}

                          <TouchableOpacity
                            style={[
                              styles.deleteAddrBtn,
                              {
                                backgroundColor: isDark ? 'rgba(239, 68, 68, 0.14)' : '#fef2f2',
                                borderColor: isDark ? 'rgba(239, 68, 68, 0.28)' : '#fee2e2',
                              },
                            ]}
                            onPress={() => handleDeleteAddress(addr.id)}
                            activeOpacity={0.7}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Text style={styles.deleteAddrIcon}>🗑️</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </GlassSectionCard>
          </>
        )}

        {/* =====================================================================
            5. NOTIFICATIONS SECTION
           ===================================================================== */}
        {shouldShow('notifications') && (
          <>
            {activeSection === 'all' && (
              <SectionDivider
                badge="05 · NOTIFICATIONS & CHANNELS"
                accentColor="#d97706"
                bgTint="rgba(217, 119, 6, 0.14)"
                borderTint="rgba(217, 119, 6, 0.30)"
                rightText={`${activeChannelCount} Active`}
                isDark={isDark}
              />
            )}
            <GlassSectionCard isDark={isDark}>
            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(245, 158, 11, 0.12)' }]}>
                <Text style={{ fontSize: 18 }}>🔔</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                    Notifications & Alerts
                  </Text>
                  <View style={[styles.sectionStatusPill, { backgroundColor: '#fef3c7' }]}>
                    <Text style={[styles.sectionStatusPillText, { color: '#b45309' }]}>Channels</Text>
                  </View>
                </View>
                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                  Customize push banners, live order tracking, and wholesale promotional alerts.
                </Text>
              </View>
            </View>

            {/* Toggle Rows List */}
            <View style={styles.toggleList}>
              {/* Push Notifications */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>📲</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>Push Notifications</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Instant heads-up banner alerts for warehouse dispatch, route packing, and doorstep OTP.
                  </Text>
                </View>
                <Switch
                  value={pushEnabled}
                  onValueChange={handleTogglePush}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />



              {/* Order Tracking Alerts */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>🚚</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>Order Tracking Alerts</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Receive milestone updates as consignment moves from Central Depot to delivery vehicle.
                  </Text>
                </View>
                <Switch
                  value={orderTrackingAlerts}
                  onValueChange={handleToggleOrderAlerts}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />



              {/* SMS Delivery Updates */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>💬</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>SMS Order Updates</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Fallback text messages sent to registered mobile upon delivery partner arrival.
                  </Text>
                </View>
                <Switch
                  value={smsEnabled}
                  onValueChange={handleToggleSms}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />



              {/* Wholesale Slab Deals */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>🔥</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>Wholesale Volume Slabs</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Priority notices when wholesale tier slabs (5+, 10+, 25+ cases) are updated.
                  </Text>
                </View>
                <Switch
                  value={promoAlerts}
                  onValueChange={handleTogglePromo}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />



              {/* Sound & Haptic Alerts */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>🔊</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>Sound & Vibration</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Audible tone and haptic feedback when a high-priority dispatch notice arrives.
                  </Text>
                </View>
                <Switch
                  value={soundEnabled}
                  onValueChange={handleToggleSound}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />



              {/* WhatsApp Order Invoices */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>🟢</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>WhatsApp Invoices</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Automatically dispatch PDF Tax Invoices to your verified WhatsApp number.
                  </Text>
                </View>
                <Switch
                  value={whatsAppUpdates}
                  onValueChange={handleToggleWhatsApp}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>
            </View>
          </GlassSectionCard>
          </>
        )}

        {/* =====================================================================
            6. APPEARANCE & DISPLAY SECTION
           ===================================================================== */}
        {shouldShow('appearance') && (
          <>
            {activeSection === 'all' && (
              <SectionDivider
                badge="06 · APPEARANCE & DISPLAY"
                accentColor="#7c3aed"
                bgTint="rgba(124, 58, 237, 0.14)"
                borderTint="rgba(124, 58, 237, 0.30)"
                rightText={isDark ? 'Dark Theme' : 'Light Theme'}
                isDark={isDark}
              />
            )}
            <GlassSectionCard isDark={isDark}>
            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(139, 92, 246, 0.12)' }]}>
                <Text style={{ fontSize: 18 }}>🎨</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                    Appearance & Display
                  </Text>
                  <View style={[styles.sectionStatusPill, { backgroundColor: '#f3e8ff' }]}>
                    <Text style={[styles.sectionStatusPillText, { color: '#7e22ce' }]}>Theme</Text>
                  </View>
                </View>
                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                  Personalize your interface contrast, dark mode colors, and typography scaling.
                </Text>
              </View>
            </View>

            {/* Visual Theme Selection Cards */}
            <View style={styles.themeSelectorRow}>
              {/* Light Mode Card */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => isDark && toggleTheme()}
                style={[
                  styles.themeSelectCard,
                  {
                    backgroundColor: '#ffffff',
                    borderColor: !isDark ? theme.primary : '#cbd5e1',
                    borderWidth: !isDark ? 2.5 : 1,
                  },
                ]}
              >
                <View style={styles.themeIconBox}>
                  <Text style={{ fontSize: 24 }}>☀️</Text>
                </View>
                <Text style={[styles.themeCardTitle, { color: '#0f172a' }]}>Light Theme</Text>
                <Text style={styles.themeCardDesc}>Clean daylight commercial contrast</Text>
                {!isDark && (
                  <View style={[styles.activeThemeCheck, { backgroundColor: theme.primary }]}>
                    <Text style={styles.activeThemeCheckText}>✓ Active</Text>
                  </View>
                )}
              </TouchableOpacity>

              {/* Dark Mode Card */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => !isDark && toggleTheme()}
                style={[
                  styles.themeSelectCard,
                  {
                    backgroundColor: '#0f172a',
                    borderColor: isDark ? theme.primary : '#334155',
                    borderWidth: isDark ? 2.5 : 1,
                  },
                ]}
              >
                <View style={styles.themeIconBox}>
                  <Text style={{ fontSize: 24 }}>🌙</Text>
                </View>
                <Text style={[styles.themeCardTitle, { color: '#ffffff' }]}>Dark Theme</Text>
                <Text style={[styles.themeCardDesc, { color: '#94a3b8' }]}>OLED deep slate night palette</Text>
                {isDark && (
                  <View style={[styles.activeThemeCheck, { backgroundColor: theme.primary }]}>
                    <Text style={styles.activeThemeCheckText}>✓ Active</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {/* Additional Display Options */}
            <View style={[styles.toggleList, { marginTop: 14 }]}>
              {/* Compact Mode */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>📐</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>Compact Catalog Layout</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Condense product cards to view more wholesale inventory items simultaneously.
                  </Text>
                </View>
                <Switch
                  value={compactMode}
                  onValueChange={setCompactMode}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />



              {/* High Contrast Mode */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>🔆</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>High Contrast Outlines</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Strengthen card outlines and text contrast for warehouse outdoor sunlight visibility.
                  </Text>
                </View>
                <Switch
                  value={highContrast}
                  onValueChange={setHighContrast}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />



              {/* Smooth Animations */}
              <View style={styles.toggleRow}>
                <View style={styles.toggleIconCircle}>
                  <Text style={{ fontSize: 18 }}>⚡</Text>
                </View>
                <View style={styles.toggleTextContainer}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>Fluid 60FPS Animations</Text>
                  <Text style={[styles.toggleDesc, { color: theme.textMuted }]}>
                    Hardware-accelerated screen transitions and micro-interaction animations.
                  </Text>
                </View>
                <Switch
                  value={smoothAnimations}
                  onValueChange={setSmoothAnimations}
                  trackColor={{ false: '#cbd5e1', true: theme.primary }}
                />
              </View>
            </View>
          </GlassSectionCard>
          </>
        )}

        {/* =====================================================================
            7. ABOUT & SUPPORT ACTION CARD
           ===================================================================== */}
        {shouldShow('support') && (
          <>
            {activeSection === 'all' && (
              <SectionDivider
                badge="07 · SUPPORT, LEGAL & VERSION"
                accentColor="#059669"
                bgTint="rgba(5, 150, 105, 0.14)"
                borderTint="rgba(5, 150, 105, 0.30)"
                rightText="Commercial Help"
                isDark={isDark}
              />
            )}
            <GlassSectionCard isDark={isDark}>
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIconBadge, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
                <Text style={{ fontSize: 18 }}>ℹ️</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>About & Commercial Support</Text>
                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                  Ashirwad Enterprises • Authorised Wholesale Beverage Distributor
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.actionRow}
              onPress={() =>
                Alert.alert(
                  'Commercial Hotline',
                  'Distribution Hub: Patna, Bihar\nPhone: +91 70043 09630\nEmail: ashirwadenterprisesbihar@gmail.com\nOperating Hours: 8:00 AM – 9:00 PM IST'
                )
              }
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ fontSize: 18 }}>📞</Text>
                <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Commercial Hotline & Support</Text>
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700' }}>Contact ›</Text>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => setShowIssueModal(true)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ fontSize: 18 }}>🚨</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Report Technical Issue</Text>
                  <View style={{ backgroundColor: '#ea580c', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5 }}>
                    <Text style={{ color: '#fff', fontSize: 9, fontWeight: '900' }}>NEW</Text>
                  </View>
                </View>
              </View>
              <Text style={{ color: '#ea580c', fontSize: 13, fontWeight: '700' }}>Report ›</Text>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />



            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => {
                if (navigation?.navigate) {
                  navigation.navigate('Refunds');
                }
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ fontSize: 18 }}>🛡️</Text>
                <View>
                  <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Refund Status & Tracking</Text>
                  <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 1 }}>Payment protection & auto-refunds</Text>
                </View>
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700' }}>Track ›</Text>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => {
                if (navigation?.navigate) {
                  navigation.navigate('TermsConditions');
                } else {
                  Alert.alert('Terms & Policies', 'Authorized commercial distribution license regulations apply.');
                }
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ fontSize: 18 }}>📜</Text>
                <View>
                  <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Legal & Commercial Policies</Text>
                  <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 1 }}>
                    Terms, Privacy, Shipping & Return Policies
                  </Text>
                </View>
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700' }}>Open ›</Text>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />



            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => {
                if (navigation?.navigate) {
                  navigation.navigate('VersionDetails');
                } else {
                  const runningVer = (Application.nativeApplicationVersion && Application.nativeApplicationVersion !== '1.0.0') ? Application.nativeApplicationVersion : '3.0.0';
                  const runningBuild = (Application.nativeBuildVersion && Application.nativeBuildVersion !== '1') ? Application.nativeBuildVersion : 30;
                  Alert.alert(
                    'Ashirwad Connect',
                    `Version ${runningVer} (Build ${runningBuild})\nProduction Release • Bihar & Eastern Region`
                  );
                }
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ fontSize: 18 }}>📱</Text>
                <View>
                  <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>App Version & Release Notes</Text>
                  {(() => {
                    const runningVer = (Application.nativeApplicationVersion && Application.nativeApplicationVersion !== '1.0.0') ? Application.nativeApplicationVersion : '3.0.0';
                    const runningBuild = (Application.nativeBuildVersion && Application.nativeBuildVersion !== '1') ? Number(Application.nativeBuildVersion) : 30;
                    const isOlder = compareSemver(runningVer, '3.0.0') < 0 || runningBuild < 30;
                    return (
                      <Text style={{ fontSize: 11, color: isOlder ? '#2563eb' : '#16a34a', fontWeight: '700', marginTop: 1 }}>
                        v{runningVer} (Build {runningBuild}) {isOlder ? '• ⚡ Update to v3.0.0 Available' : '• Stable Up to Date'}
                      </Text>
                    );
                  })()}
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {(() => {
                  const runningVer = (Application.nativeApplicationVersion && Application.nativeApplicationVersion !== '1.0.0') ? Application.nativeApplicationVersion : '3.0.0';
                  const runningBuild = (Application.nativeBuildVersion && Application.nativeBuildVersion !== '1') ? Number(Application.nativeBuildVersion) : 30;
                  const isOlder = compareSemver(runningVer, '3.0.0') < 0 || runningBuild < 30;
                  if (!isOlder) return null;
                  return (
                    <View style={{ backgroundColor: '#2563eb', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }}>
                      <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '900' }}>UPDATE</Text>
                    </View>
                  );
                })()}
                <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700' }}>Details ›</Text>
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />


            <TouchableOpacity
              style={styles.logoutBtn}
              onPress={() => {
                Alert.alert('Sign Out', 'Are you sure you want to end your session?', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
                ]);
              }}
            >
              <Text style={styles.logoutBtnText}>🚪 Sign Out Account</Text>
            </TouchableOpacity>
          </GlassSectionCard>
          </>
        )}

        {/* =====================================================================
            8. DANGER ZONE: PERMANENT ACCOUNT DELETION (WITH REGISTERED EMAIL OTP)
           ===================================================================== */}
        {shouldShow('danger') && (
          <>
            <SectionDivider
              badge="⚠️ DANGER ZONE • PERMANENT DELETION"
              accentColor="#dc2626"
              bgTint="rgba(220, 38, 38, 0.14)"
              borderTint="rgba(220, 38, 38, 0.30)"
              rightText="Email OTP Required"
              isDark={isDark}
            />
            <GlassSectionCard isDark={isDark} variant="danger">
              <View style={styles.sectionHeaderRow}>
                <View style={[styles.sectionIconBadge, { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.22)' : '#fee2e2' }]}>
                  <Text style={{ fontSize: 18 }}>⚠️</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sectionTitle, { color: '#dc2626' }]}>
                    Permanent Account Deletion
                  </Text>
                  <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                    Permanently delete your account, profile data, and login credentials via 6-digit Email OTP verification. Once deleted, a final confirmation email with device, time region, IP & location details will be sent.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.deleteAccountBtn}
                onPress={handleDeleteAccount}
                activeOpacity={0.8}
              >
                <Text style={styles.deleteAccountBtnText}>⚠️ Delete Account & Credentials Permanently</Text>
              </TouchableOpacity>
            </GlassSectionCard>
          </>
        )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* =====================================================================
          PHONE CHANGE MODAL
         ===================================================================== */}
      <Modal
        visible={showPhoneModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowPhoneModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Update Phone Number</Text>
            <Text style={[styles.modalSubtitle, { color: theme.textMuted }]}>
              Enter a valid 10-digit Indian mobile number for automated WhatsApp dispatch alerts and OTP delivery.
            </Text>

            <View style={styles.phoneInputRow}>
              <View style={[styles.countryCodeBox, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9', borderColor: theme.border }]}>
                <Text style={[styles.countryCodeText, { color: theme.textPrimary }]}>🇮🇳 +91</Text>
              </View>
              <TextInput
                style={[
                  styles.phoneInputField,
                  { color: theme.textPrimary, borderColor: theme.border, backgroundColor: isDark ? '#0f172a' : '#ffffff' },
                ]}
                keyboardType="phone-pad"
                maxLength={10}
                placeholder="6275645837"
                placeholderTextColor="#94a3b8"
                value={newPhoneInput}
                onChangeText={setNewPhoneInput}
              />
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { borderColor: theme.border }]}
                onPress={() => setShowPhoneModal(false)}
                disabled={savingPhone}
              >
                <Text style={[styles.modalCancelText, { color: theme.textMuted }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalSaveBtn, { backgroundColor: theme.primary }]}
                onPress={handleSavePhone}
                disabled={savingPhone}
              >
                {savingPhone ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.modalSaveText}>✓ Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* =====================================================================
          INTERACTIVE SESSION GEOLOCATION & MAP MODAL (Real Leaflet Pan/Zoom + Satellite)
         ===================================================================== */}
      <AshirwadSessionMapModal
        visible={showLocationModal}
        session={activeLocationSession || currentSession || null}
        updatingLocation={updatingLocation}
        locationUpdateSuccess={locationUpdateSuccess}
        onClose={() => setShowLocationModal(false)}
        onRefreshLocation={handleRefreshDeviceLocation}
      />

      {/* Global Issue Reporter Modal */}
      <AshirwadIssueReporterModal
        visible={showIssueModal}
        onClose={() => setShowIssueModal(false)}
        user={user}
        currentScreenName="Account Settings & Security"
      />

      {/* App Lock 4-Digit PIN Setup / Change / Verify Modal */}
      {user?.id && (
        <AshirwadPinModal
          visible={pinModalVisible}
          mode={pinModalMode}
          userId={user.id}
          title={
            pendingPinAction === 'disable_lock'
              ? 'Verify PIN to Disable Lock'
              : pendingPinAction === 'change_pin'
              ? 'Change 4-Digit App PIN'
              : 'Create 4-Digit App Lock PIN'
          }
          subtitle={
            pendingPinAction === 'disable_lock'
              ? 'Enter your App Lock PIN to confirm turning off protection.'
              : 'Used when closing/reopening the app or if Face ID / Fingerprint fails.'
          }
          onSuccess={async () => {
            if (pendingPinAction === 'disable_lock') {
              await AppLockService.setEnabled(user.id, false);
            } else if (pendingPinAction === 'enable_lock') {
              await AppLockService.setEnabled(user.id, true);
              if (bioCaps?.available) {
                await AppLockService.setUseBiometrics(user.id, true);
              }
            }
            await refreshAppLockConfig();
            setPinModalVisible(false);
            const actionDone = pendingPinAction;
            setPendingPinAction(null);
            if (actionDone === 'enable_lock') {
              Alert.alert(
                'App Lock Active',
                `Your 4-digit App Lock PIN is saved${bioCaps?.available ? ` alongside ${bioCaps.displayName}` : ''}. The app will automatically lock whenever closed.`
              );
            } else if (actionDone === 'change_pin') {
              Alert.alert('PIN Updated', 'Your 4-digit App Lock PIN has been updated.');
            }
          }}
          onCancel={() => {
            setPinModalVisible(false);
            setPendingPinAction(null);
          }}
        />
      )}

      {/* Permanent Account Deletion via Registered Email OTP */}
      {getEffectiveUserId() ? (
        <AshirwadDeleteAccountModal
          visible={showDeleteAccountModal}
          onClose={() => setShowDeleteAccountModal(false)}
          userId={getEffectiveUserId()}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  topNavBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 10 : 10,
    paddingBottom: 10,
    minHeight: 56,
    borderBottomWidth: 1,
    zIndex: 20,
  },
  topBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBackArrow: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: -2,
  },
  topHeaderTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  topHeaderSubtitle: {
    fontSize: 11,
    marginTop: 1,
    fontWeight: '600',
  },
  glassSectionCard: {
    marginHorizontal: 12,
    marginBottom: 14,
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 16,
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  topSpecularStreak: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1.5,
    borderRadius: 1,
    zIndex: 10,
  },
  innerGlassBevel: {
    position: 'absolute',
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    borderRadius: 23,
    borderWidth: 1,
    pointerEvents: 'none',
    zIndex: 1,
  },
  consoleProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginBottom: 14,
  },
  consoleAvatarSquircle: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#f0641c',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    shadowColor: '#f0641c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  consoleAvatarImg: {
    width: 52,
    height: 52,
    borderRadius: 16,
  },
  consoleAvatarLetter: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
  },
  consoleAvatarCheck: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  consoleAvatarCheckText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
  },
  consoleNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  consoleUserName: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  vipGoldChip: {
    backgroundColor: '#fef3c7',
    borderColor: '#f59e0b',
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  vipGoldChipText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#b45309',
  },
  verifiedPartnerPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  verifiedPartnerText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#059669',
  },
  consoleUserEmail: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  consoleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  consoleZoneChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  consoleZoneText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  consoleQuickLockPill: {
    backgroundColor: 'rgba(5, 150, 105, 0.14)',
    borderColor: 'rgba(5, 150, 105, 0.35)',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
  },
  consoleQuickLockText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
  },
  consoleStatusPod: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  consoleStatCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  consoleStatLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  consoleStatValue: {
    fontSize: 12.5,
    fontWeight: '900',
  },
  consoleStatSep: {
    width: 1,
    height: 24,
  },
  sectionFilterWrapper: {
    marginHorizontal: 12,
    marginBottom: 14,
  },
  segmentedSectionScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 4,
    gap: 6,
  },
  segmentedTabPill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedTabPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  sectionDividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginTop: 4,
    marginBottom: 8,
    gap: 8,
  },
  sectionDividerBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  sectionDividerBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  sectionDividerLine: {
    flex: 1,
    height: 1,
  },
  sectionDividerRightText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  sectionIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: '800',
  },
  sectionStatusPill: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  sectionStatusPillText: {
    color: '#15803d',
    fontSize: 10,
    fontWeight: '800',
  },
  sectionSubtitle: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
  },

  actionHeaderBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionHeaderBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  cancelHeaderBtn: {
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  cancelHeaderBtnText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  saveHeaderBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  saveHeaderBtnText: { fontSize: 11, fontWeight: '800', color: '#ffffff' },

  // Profile mini banner
  profileBannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
  },
  profileAvatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ff671f',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  profileAvatarText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
  },
  avatarOnlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  bannerUserName: {
    fontSize: 16,
    fontWeight: '900',
  },
  bannerUserEmail: {
    fontSize: 12,
    marginTop: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  tierBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#f59e0b',
  },
  tierBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
  },
  territoryBadge: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  territoryBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#2563eb',
  },

  // Fields Grid
  fieldsGrid: {
    gap: 12,
    marginBottom: 14,
  },
  fieldBox: {},
  inputLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  verifiedBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verifiedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803d',
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 13.5,
    fontWeight: '600',
  },

  // Phone Channel Card
  phoneChannelCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  phoneIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneText: {
    fontSize: 15,
    fontWeight: '800',
  },
  whatsAppBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  whatsAppBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803d',
  },
  phoneDesc: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  changePhoneBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  changePhoneBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },

  // Sessions & Security UI
  activeStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 12,
    gap: 5,
  },
  activeStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  activeStatusBadgeText: {
    color: '#15803d',
    fontSize: 10.5,
    fontWeight: '800',
  },
  quickControlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginBottom: 12,
  },
  maskToggleBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  maskToggleBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  headerSignOutBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSignOutBtnText: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '800',
  },
  loadingTelemetryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  loadingTelemetryText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  currentDeviceCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 16,
  },
  deviceCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  deviceIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 103, 31, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  devicePulseDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#16a34a',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  deviceName: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  currentDeviceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ff671f',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    alignSelf: 'center',
  },
  pulseInnerDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#ffffff',
    marginRight: 4,
  },
  currentDeviceBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  deviceMeta: {
    fontSize: 11.5,
    marginTop: 2,
  },
  activityPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(22, 163, 74, 0.1)',
  },
  activityPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#16a34a',
  },
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  telemetryTile: {
    width: '48.5%',
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  telemetryLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
  },
  telemetryValue: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 2,
  },
  telemetrySub: {
    fontSize: 9.5,
    marginTop: 2,
  },
  viewMapPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(37, 99, 235, 0.1)',
  },
  viewMapPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#2563eb',
  },
  liveGreenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  sessionBottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  detailsToggleBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  detailsToggleBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  locMapBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
  },
  locMapBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563eb',
  },
  signOutDeviceBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)',
  },
  signOutDeviceBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#ef4444',
  },
  expandedDetailsGrid: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  diagItem: {
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(150, 150, 150, 0.1)',
  },
  diagLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  diagValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  expandedDetailsBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  detailRowText: {
    fontSize: 11.5,
    lineHeight: 17,
  },
  boldText: {
    fontWeight: '800',
  },

  otherDevicesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    marginTop: 6,
  },
  otherDevicesTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  otherDevicesSub: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  signOutAllBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    flexShrink: 0,
  },
  signOutAllBtnText: {
    color: '#ef4444',
    fontSize: 11.5,
    fontWeight: '800',
  },
  noOtherSessionsBox: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 16,
  },
  noOtherSessionsText: {
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '600',
    lineHeight: 18,
  },
  otherDeviceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  otherDeviceIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otherDeviceName: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  otherDeviceMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  otherDeviceSubMeta: {
    fontSize: 10.5,
    marginTop: 1,
  },
  otherDeviceActivityText: {
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 2,
  },
  signOutSingleBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)',
    borderRadius: 8,
  },
  signOutSingleBtnText: {
    color: '#ef4444',
    fontSize: 11.5,
    fontWeight: '700',
  },

  // Login History & Security Audit Log
  historySectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 12,
  },
  historyCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  historyCountBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  historyItemCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  historyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  historyDeviceIconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyDeviceTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  historyDeviceSub: {
    fontSize: 10.5,
    marginTop: 1,
  },
  activePillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(22, 163, 74, 0.12)',
  },
  activePillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  activePillText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#16a34a',
    letterSpacing: 0.5,
  },
  signedOutPillBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(100, 116, 139, 0.12)',
  },
  signedOutPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
  },
  historyTwoColGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  historySubTile: {
    flex: 1,
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  historyColHeader: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  historyTimeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  historyLocText: {
    fontSize: 10,
    fontWeight: '600',
    flex: 1,
  },
  logoutReasonPill: {
    marginTop: 6,
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  logoutReasonText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#ef4444',
  },

  // ==================== DELIVERY HUBS & ADDRESSES ====================
  hubHeaderContainer: {
    marginBottom: 16,
  },
  hubHeaderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  hubHeaderTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  hubIconBadge: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubTitleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  addAddressBtn: {
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 10,
    shadowColor: '#ff671f',
    shadowOpacity: 0.25,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  addAddressBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  cancelAddBtn: {
    backgroundColor: '#cbd5e1',
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 10,
  },
  cancelAddBtnText: {
    color: '#1e293b',
    fontSize: 12,
    fontWeight: '700',
  },

  // Add Address Form
  addAddressFormContainer: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
    gap: 12,
  },
  formTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  formHeaderTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  formPillBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  formPillBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  formField: {},
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 5,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  defaultCheckRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },
  checkLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  checkSubLabel: {
    fontSize: 10,
    marginTop: 1,
  },
  saveAddressBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 6,
    shadowColor: '#ff671f',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  saveAddressBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },

  // Empty Address Box
  emptyAddressBox: {
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyAddressTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  emptyAddressSub: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 17,
    maxWidth: 280,
  },
  addFirstAddressBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
  },
  addFirstAddressBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },

  // Address Cards
  addressCard: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  defaultCardShadow: {
    shadowColor: '#3b82f6',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  defaultHubTopBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(59, 130, 246, 0.2)',
  },
  defaultBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  defaultDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2563eb',
  },
  defaultBadgeTitle: {
    fontSize: 10,
    fontWeight: '900',
    color: '#2563eb',
    letterSpacing: 0.6,
  },
  defaultBadgeTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#2563eb',
  },
  addressCardBody: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
  },
  addrLineText: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  addrMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 4,
    gap: 4,
  },
  addrMetaText: {
    fontSize: 12,
    fontWeight: '500',
  },
  pinPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    marginLeft: 4,
  },
  pinPillText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  addressActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  setDefaultBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  setDefaultBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  deleteAddrBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAddrIcon: {
    fontSize: 14,
  },

  // Notifications Toggles
  toggleList: { gap: 10 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleTextContainer: { flex: 1 },
  toggleLabel: { fontSize: 13.5, fontWeight: '700' },
  toggleDesc: { fontSize: 11, lineHeight: 15, marginTop: 1 },
  divider: { height: 1, opacity: 0.6, marginVertical: 2 },

  // Appearance
  themeSelectorRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 6,
  },
  themeSelectCard: {
    flex: 1,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    position: 'relative',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  themeIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  themeCardTitle: { fontSize: 14, fontWeight: '800' },
  themeCardDesc: { fontSize: 10.5, textAlign: 'center', marginTop: 2, lineHeight: 14 },
  activeThemeCheck: {
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  activeThemeCheckText: { color: '#ffffff', fontSize: 10, fontWeight: '800' },

  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  rowLabel: { fontSize: 13.5, fontWeight: '700' },
  logoutBtn: {
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  logoutBtnText: { color: '#ef4444', fontSize: 13.5, fontWeight: '800' },
  deleteAccountBtn: {
    marginTop: 8,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    backgroundColor: 'rgba(239, 68, 68, 0.04)',
  },
  deleteAccountBtnText: {
    color: '#dc2626',
    fontSize: 12.5,
    fontWeight: '700',
  },

  // Modals
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalSubtitle: { fontSize: 12, marginTop: 4, marginBottom: 16, lineHeight: 16 },
  phoneInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginBottom: 20,
  },
  countryCodeBox: {
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  countryCodeText: { fontSize: 14, fontWeight: '800' },
  phoneInputField: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '700',
  },
  modalBtnRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  modalCancelBtn: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
  },
  modalCancelText: { fontSize: 12, fontWeight: '700' },
  modalSaveBtn: {
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  modalSaveText: { fontSize: 12, fontWeight: '800', color: '#ffffff' },

  mapGraphicBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  mapLocationTitle: { fontSize: 15, fontWeight: '800', textAlign: 'center' },
  mapCoords: { fontSize: 11, marginTop: 2, textAlign: 'center' },
  mapDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  mapDetailLabel: { fontSize: 11 },
  mapDetailValue: { fontSize: 11, fontWeight: '700' },

  // Interactive Live Telemetry Map Modal Styles
  locationModalCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  liveTelemetryBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  liveTelemetryBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
  },
  modalCloseIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locSuccessBanner: {
    backgroundColor: 'rgba(22, 163, 74, 0.1)',
    borderColor: 'rgba(22, 163, 74, 0.25)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  locSuccessText: {
    color: '#15803d',
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  mapTelemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  mapTelemetryCard: {
    width: '48.5%',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  mapTeleHeader: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    marginBottom: 2,
  },
  mapTeleValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  mapTeleSub: {
    fontSize: 9.5,
    marginTop: 2,
  },
  radarCard: {
    marginBottom: 10,
  },
  radarCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  radarCardTitle: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  openInMapsAppText: {
    color: '#2563eb',
    fontSize: 11.5,
    fontWeight: '800',
  },
  radarGraphicBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  radarCircleOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  radarCircleMid: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(37, 99, 235, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarCircleInner: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(37, 99, 235, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarLocationText: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
  },
  radarCoordsPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: 'rgba(37, 99, 235, 0.1)',
    marginBottom: 6,
  },
  radarCoordsPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#2563eb',
  },
  radarTapHint: {
    fontSize: 10,
    textAlign: 'center',
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  modalSecondaryBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSecondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  modalPrimaryBtn: {
    flex: 2,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563eb',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  modalPrimaryBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  appLockPinBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1.2,
  },
  appLockPinBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ea580c',
  },
  autoLockChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  autoLockChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  autoLockChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  testLockBtn: {
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testLockBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#2563eb',
  },
  allSettingsPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  allSettingsPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  sectionPageBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionPageIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sectionPageBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    marginBottom: 4,
  },
  sectionPageBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  sectionPageBannerTitle: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  sectionPageBannerDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  directoryGroupHeader: {
    paddingHorizontal: 18,
    marginTop: 14,
    marginBottom: 6,
  },
  directoryGroupTitle: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#64748b',
    letterSpacing: 0.9,
  },
  directoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    gap: 10,
  },
  directoryIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  directoryRowTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  directoryRowSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  directoryStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    flexShrink: 0,
  },
  directoryStatusText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  directoryChevron: {
    fontSize: 20,
    fontWeight: '700',
    marginLeft: 2,
  },
});
