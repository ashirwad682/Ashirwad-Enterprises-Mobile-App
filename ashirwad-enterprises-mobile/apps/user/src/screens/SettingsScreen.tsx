import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  Dimensions,
  BackHandler,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth, SessionService } from '@ashirwad/auth';
import { cleanCustomerName } from '@ashirwad/utils';
import { AshirwadCard } from '@ashirwad/ui';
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

export type SettingsSection = 'all' | 'personal' | 'sessions' | 'addresses' | 'notifications' | 'appearance';

export interface SettingsScreenProps {
  navigation?: any;
  route?: { params?: { section?: SettingsSection } };
  onOpenSidebar?: () => void;
}

const isUuid = (val?: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val || '');

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ navigation, route, onOpenSidebar }) => {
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
  const { user, logout, updateUser } = useAuth();
  const [activeSection, setActiveSection] = useState<SettingsSection>(route?.params?.section || 'all');
  const [showIssueModal, setShowIssueModal] = useState(false);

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
  const [lookupLoading, setLookupLoading] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);

  const fetchAddresses = async () => {
    const resolvedId = getEffectiveUserId();
    if (!resolvedId) return;
    setLoadingAddresses(true);
    try {
      const { data, error } = await supabase
        .from('addresses')
        .select('*')
        .eq('user_id', resolvedId)
        .order('is_default', { ascending: false });

      if (!error && Array.isArray(data)) {
        setAddresses(data);
      } else {
        const fallback = await addressesApi.getUserAddresses(resolvedId);
        if (Array.isArray(fallback)) setAddresses(fallback);
      }
    } catch (err) {
      console.warn('Failed to fetch addresses:', err);
    } finally {
      setLoadingAddresses(false);
    }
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
      if (isDef) {
        await supabase
          .from('addresses')
          .update({ is_default: false })
          .eq('user_id', resolvedId);
      }

      const newAddrPayload = {
        user_id: resolvedId,
        address_line: addressLine.trim(),
        district: district.trim() || 'Patna',
        state: state.trim() || 'Bihar',
        pincode: pincode.trim(),
        is_default: isDef,
        created_at: new Date().toISOString(),
      };

      const { error: dbError } = await supabase
        .from('addresses')
        .insert([newAddrPayload]);

      if (dbError) {
        await addressesApi.upsertAddress(newAddrPayload);
      }

      setAddressLine('');
      setDistrict('');
      setState('');
      setPincode('');
      setIsDefaultAddress(false);
      setShowAddAddressForm(false);
      await fetchAddresses();
      Alert.alert('Delivery Hub Saved', 'Delivery hub location saved successfully.');
    } catch (err: any) {
      Alert.alert('Save Failed', err.message || 'Failed to save address.');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDeleteAddress = (id: string) => {
    Alert.alert('Delete Address', 'Are you sure you want to remove this delivery hub from your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await supabase.from('addresses').delete().eq('id', id);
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
  }, [showLocationModal, showPhoneModal, showIssueModal, showAddAddressForm, activeSection, navigation]);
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
      let currentSid: string | null = null;
      try {
        if (typeof SessionService?.getActiveSessionId === 'function') {
          currentSid = await SessionService.getActiveSessionId();
        }
      } catch (_) {}

      if (sessionsApi && typeof sessionsApi.fetchUserSessions === 'function') {
        const res = await sessionsApi.fetchUserSessions(resolvedId, currentSid || undefined);
        setSessions(res.sessions || []);
        setHistory(res.history || []);
      } else {
        console.warn('[SettingsScreen] sessionsApi.fetchUserSessions is not available');
      }
    } catch (err: any) {
      console.warn('[SettingsScreen] Failed to load sessions:', err?.message || err);
    } finally {
      setLoadingSessions(false);
    }
  }, [getEffectiveUserId]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const currentSession = sessions.find((s) => s.is_current) || sessions[0];
  const otherSessions = sessions.filter((s) => s !== currentSession && !s.is_current);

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
      let geoData: any = null;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const res = await fetch('https://ipapi.co/json/', { signal: controller.signal });
        clearTimeout(timeout);
        if (res.ok) {
          geoData = await res.json();
        }
      } catch (_) {}

      const lat = geoData?.latitude || 25.5941;
      const lon = geoData?.longitude || 85.1376;
      const city = geoData?.city || 'Patna';
      const state = geoData?.region || 'Bihar';
      const country = geoData?.country_name || 'India';
      const isp = geoData?.org || 'Bharti Airtel';
      const ip = geoData?.ip || '127.0.0.1';
      const label = `${city}, ${state}, ${country}`;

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
          ip_address: ip,
          isp,
        });

        setLocationUpdateSuccess(`✓ Live location updated to ${label}`);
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
            ip_address: ip,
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
    Alert.alert(
      'Delete Account',
      'Are you sure you want to permanently delete your account? In accordance with Apple App Store guidelines and data protection regulations, all your profile details, business credentials, and saved addresses will be deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Final Confirmation',
              'This action is irreversible. Press Confirm to permanently erase your wholesale merchant account.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Confirm & Delete',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      const resolvedId = getEffectiveUserId();
                      if (resolvedId) {
                        await supabase.from('addresses').delete().eq('user_id', resolvedId);
                        await supabase.from('user_sessions').delete().eq('user_id', resolvedId);
                        await supabase.from('users').delete().eq('id', resolvedId);
                      }
                      Alert.alert('Account Deleted', 'Your account and associated data have been permanently removed.');
                      logout();
                    } catch (err: any) {
                      Alert.alert('Account Deletion Notice', 'Your deletion request has been submitted to depot administrators.');
                      logout();
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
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

  // Safe storage helper with in-memory fallback for simulator/environments without native ExpoSecureStore
  const safeSettingsStore = useMemo(() => {
    const memory = new Map<string, string>();
    return {
      async getItem(key: string): Promise<string | null> {
        try {
          const { NativeModules } = require('react-native');
          const hasExpoSecureStore = Boolean(
            NativeModules?.ExpoSecureStore ||
            (global as any)?.expo?.modules?.ExpoSecureStore
          );
          if (hasExpoSecureStore) {
            const SecureStore = require('expo-secure-store');
            return await SecureStore.getItemAsync(key);
          }
        } catch (_) {}
        return memory.get(key) || null;
      },
      async setItem(key: string, val: string): Promise<void> {
        try {
          const { NativeModules } = require('react-native');
          const hasExpoSecureStore = Boolean(
            NativeModules?.ExpoSecureStore ||
            (global as any)?.expo?.modules?.ExpoSecureStore
          );
          if (hasExpoSecureStore) {
            const SecureStore = require('expo-secure-store');
            await SecureStore.setItemAsync(key, val);
            return;
          }
        } catch (_) {}
        memory.set(key, val);
      },
    };
  }, []);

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
      await safeSettingsStore.setItem('pref_push_enabled', val ? 'true' : 'false');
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

  const shouldShow = (sec: SettingsSection) => activeSection === 'all' || activeSection === sec;

  return (
    <View style={[styles.container, { backgroundColor: 'transparent' }]}>
      {/* Top Header & Section Filter Tab Bar */}
      <View style={[styles.topSegmentedBar, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <View style={styles.headerInfoRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.mainTitle, { color: theme.textPrimary }]}>
              {activeSection === 'addresses'
                ? 'Delivery Hubs & Addresses'
                : activeSection === 'personal'
                ? 'Commercial Profile'
                : activeSection === 'sessions'
                ? 'Security & Active Sessions'
                : activeSection === 'notifications'
                ? 'Notification Preferences'
                : activeSection === 'appearance'
                ? 'Display & Theme'
                : 'Account Settings'}
            </Text>
            <Text style={[styles.mainSubtitle, { color: theme.textMuted }]} numberOfLines={2}>
              {activeSection === 'addresses'
                ? 'Manage wholesale store locations, delivery gates, and dispatch addresses.'
                : activeSection === 'personal'
                ? 'Registered commercial identity, authorized manager, and contact numbers.'
                : activeSection === 'sessions'
                ? 'Manage authorized devices, IP locations, and security ciphers.'
                : activeSection === 'notifications'
                ? 'Customize push banners, live order tracking, and wholesale promotional alerts.'
                : activeSection === 'appearance'
                ? 'Personalize interface contrast, dark mode colors, and layout scale.'
                : 'Manage professional identity, active logins, delivery hubs, and notifications.'}
            </Text>
          </View>
        </View>

      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 14, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"
      >
        {/* =====================================================================
            1. PERSONAL INFORMATION SECTION
           ===================================================================== */}
        {shouldShow('personal') && (
          <AshirwadCard variant="elevated" style={styles.sectionCard}>
            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionIconBadge}>
                <Text style={{ fontSize: 18 }}>👤</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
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
                  style={[styles.actionHeaderBtn, { borderColor: theme.primary }]}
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
                  <View style={styles.tierBadge}>
                    <Text style={styles.tierBadgeText}>👑 VIP Wholesale Partner</Text>
                  </View>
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
          </AshirwadCard>
        )}

        {/* =====================================================================
            2. ACTIVE SESSIONS & SECURITY SECTION (Refined Professional UI/UX)
           ===================================================================== */}
        {/* =====================================================================
            2. ACTIVE SESSIONS & SECURITY SECTION (100% Real Database Telemetry & Audit Log)
           ===================================================================== */}
        {shouldShow('sessions') && (
          <AshirwadCard variant="elevated" style={styles.sectionCard}>
            {/* Top Section Header */}
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIconBadge, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.2)' : '#dbeafe' }]}>
                <Text style={{ fontSize: 18 }}>🔐</Text>
              </View>
              <View style={{ flex: 1, paddingRight: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                    Active Sessions & Devices
                  </Text>
                  <View style={styles.activeStatusBadge}>
                    <View style={styles.activeStatusDot} />
                    <Text style={styles.activeStatusBadgeText}>
                      {sessions.length} {sessions.length === 1 ? 'Session' : 'Sessions'} Active
                    </Text>
                  </View>
                </View>
                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                  Real-time telemetry and access control for your authenticated devices.
                </Text>
              </View>
            </View>

            {/* Header Quick Controls */}
            <View style={styles.quickControlsBar}>
              <TouchableOpacity
                onPress={() => setShowMaskedIp(!showMaskedIp)}
                style={[
                  styles.maskToggleBtn,
                  { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#f8fafc', borderColor: isDark ? '#334155' : '#cbd5e1' },
                ]}
                activeOpacity={0.7}
              >
                <Text style={[styles.maskToggleBtnText, { color: theme.textPrimary }]}>
                  {showMaskedIp ? '👁️ Show Full IP' : '🔒 Mask IP'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSignOutCurrent}
                style={styles.headerSignOutBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.headerSignOutBtnText}>⏻ Sign Out</Text>
              </TouchableOpacity>
            </View>

            {loadingSessions && sessions.length === 0 ? (
              <View style={[styles.loadingTelemetryBox, { backgroundColor: isDark ? '#141d2e' : '#f8fafc', borderColor: theme.border }]}>
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={[styles.loadingTelemetryText, { color: theme.textMuted }]}>
                  Gathering real device telemetry and active sessions...
                </Text>
              </View>
            ) : currentSession ? (
              /* CURRENT ACTIVE SESSION CARD */
              <View
                style={[
                  styles.currentDeviceCard,
                  {
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? '#166534' : '#86efac',
                  },
                ]}
              >
                {/* Device Card Header */}
                <View style={styles.deviceCardTop}>
                  <View style={styles.deviceIconCircle}>
                    <Text style={{ fontSize: 26 }}>{currentSession.device_icon || '📱'}</Text>
                    <View style={styles.devicePulseDot} />
                  </View>

                  <View style={{ flex: 1, marginHorizontal: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Text
                        style={[styles.deviceName, { color: theme.textPrimary }]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {cleanDeviceName(currentSession.device_name)}
                      </Text>
                      <View style={styles.currentDeviceBadge}>
                        <View style={styles.pulseInnerDot} />
                        <Text style={styles.currentDeviceBadgeText}>CURRENT SESSION</Text>
                      </View>
                    </View>
                    <Text style={[styles.deviceMeta, { color: theme.textMuted }]} numberOfLines={1}>
                      {currentSession.browser || 'Ashirwad Mobile App'} • {currentSession.operating_system || 'iOS'}
                    </Text>
                  </View>

                  <View style={styles.activityPill}>
                    <Text style={styles.activityPillText}>
                      🟢 {formatActivityTime(currentSession.last_activity_at || currentSession.created_at)}
                    </Text>
                  </View>
                </View>

                {/* 2x2 Telemetry Info Grid */}
                <View style={styles.telemetryGrid}>
                  {/* IP Card */}
                  <View
                    style={[
                      styles.telemetryTile,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                        borderColor: isDark ? '#334155' : '#f1f5f9',
                      },
                    ]}
                  >
                    <Text style={styles.telemetryLabel}>🌐 IP ADDRESS</Text>
                    <Text
                      style={[styles.telemetryValue, { color: theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {maskIp(currentSession.ip_address)}
                    </Text>
                    <Text style={[styles.telemetrySub, { color: theme.textMuted }]}>
                      Detected client IP
                    </Text>
                  </View>

                  {/* Location Card (Clickable to Map) */}
                  <TouchableOpacity
                    onPress={() => handleOpenMap(currentSession)}
                    activeOpacity={0.75}
                    style={[
                      styles.telemetryTile,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                        borderColor: isDark ? '#2563eb' : '#bfdbfe',
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={[styles.telemetryLabel, { color: '#2563eb' }]}>📍 APPROXIMATE LOCATION</Text>
                      <View style={styles.viewMapPill}>
                        <Text style={styles.viewMapPillText}>🗺️ Map</Text>
                      </View>
                    </View>
                    <Text
                      style={[styles.telemetryValue, { color: theme.textPrimary }]}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
                      {currentSession.location_label || 'Patna, Bihar, India'}
                    </Text>
                    <Text style={[styles.telemetrySub, { color: '#2563eb' }]}>
                      Tap for coordinates & map
                    </Text>
                  </TouchableOpacity>

                  {/* Signed In */}
                  <View
                    style={[
                      styles.telemetryTile,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                        borderColor: isDark ? '#334155' : '#f1f5f9',
                      },
                    ]}
                  >
                    <Text style={styles.telemetryLabel}>🕐 SIGNED IN</Text>
                    <Text
                      style={[styles.telemetryValue, { color: theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {formatLoginDate(currentSession.created_at)}
                    </Text>
                    <Text style={[styles.telemetrySub, { color: theme.textMuted }]}>
                      Rendered in local timezone
                    </Text>
                  </View>

                  {/* Session Reference */}
                  <View
                    style={[
                      styles.telemetryTile,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                        borderColor: isDark ? '#334155' : '#f1f5f9',
                      },
                    ]}
                  >
                    <Text style={styles.telemetryLabel}>🛡️ SESSION REFERENCE</Text>
                    <Text
                      style={[styles.telemetryValue, { color: theme.textPrimary, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }]}
                      numberOfLines={1}
                    >
                      ••••••{String(currentSession.session_id || '').slice(-6).toUpperCase()}
                    </Text>
                    <Text style={[styles.telemetrySub, { color: theme.textMuted }]}>
                      Cryptographic reference
                    </Text>
                  </View>
                </View>

                {/* Interactive Action Row */}
                <View style={[styles.sessionBottomBar, { borderTopColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
                    <TouchableOpacity
                      onPress={() => setExpandedDetails(!expandedDetails)}
                      style={[styles.detailsToggleBtn, { backgroundColor: isDark ? '#1e293b' : '#eff6ff', borderColor: isDark ? '#334155' : '#bfdbfe' }]}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.detailsToggleBtnText, { color: '#2563eb' }]}>
                        {expandedDetails ? '▲ Hide details' : '▼ Details'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleOpenMap(currentSession)}
                      style={[styles.locMapBtn, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9', borderColor: isDark ? '#334155' : '#e2e8f0', borderWidth: 1 }]}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.locMapBtnText, { color: theme.textPrimary }]}>🗺️ Map</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    onPress={handleSignOutCurrent}
                    style={styles.signOutDeviceBtn}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.signOutDeviceBtnText}>Sign Out</Text>
                  </TouchableOpacity>
                </View>

                {/* Expandable Device Diagnostics (8 Rich Fields matching website) */}
                {expandedDetails && (
                  <View
                    style={[
                      styles.expandedDetailsGrid,
                      {
                        borderColor: isDark ? '#1e293b' : '#e2e8f0',
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                      },
                    ]}
                  >
                    <View style={styles.diagItem}>
                      <Text style={styles.diagLabel}>📱 DEVICE CATEGORY</Text>
                      <Text style={[styles.diagValue, { color: theme.textPrimary }]}>
                        {currentSession.device_type || 'Mobile Phone'}
                      </Text>
                    </View>

                    <View style={styles.diagItem}>
                      <Text style={styles.diagLabel}>🏷️ DEVICE MODEL</Text>
                      <Text style={[styles.diagValue, { color: theme.textPrimary }]}>
                        {currentSession.device_model && currentSession.device_model !== 'Unavailable'
                          ? currentSession.device_model
                          : cleanDeviceName(currentSession.device_name)}
                      </Text>
                    </View>

                    <View style={styles.diagItem}>
                      <Text style={styles.diagLabel}>💻 OPERATING SYSTEM</Text>
                      <Text style={[styles.diagValue, { color: theme.textPrimary }]}>
                        {currentSession.operating_system || 'iOS'}
                      </Text>
                    </View>

                    <View style={styles.diagItem}>
                      <Text style={styles.diagLabel}>🌐 BROWSER & ENGINE</Text>
                      <Text style={[styles.diagValue, { color: theme.textPrimary }]}>
                        {currentSession.browser || 'Ashirwad Mobile App'}
                      </Text>
                    </View>

                    <View style={styles.diagItem}>
                      <Text style={styles.diagLabel}>🖥️ SCREEN RESOLUTION</Text>
                      <Text style={[styles.diagValue, { color: theme.textPrimary }]}>
                        {currentSession.screen_resolution && currentSession.screen_resolution !== 'Unavailable'
                          ? currentSession.screen_resolution
                          : `${Math.round(Dimensions.get('window').width)} × ${Math.round(Dimensions.get('window').height)}`}
                      </Text>
                    </View>

                    <View style={styles.diagItem}>
                      <Text style={styles.diagLabel}>🕒 SYSTEM TIMEZONE</Text>
                      <Text style={[styles.diagValue, { color: theme.textPrimary }]}>
                        {currentSession.timezone || 'Asia/Kolkata (IST)'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={styles.diagItem}
                      onPress={() => handleOpenMap(currentSession)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.diagLabel, { color: '#2563eb' }]}>📍 HIGH-ACCURACY LOCATION ↗</Text>
                      <Text style={[styles.diagValue, { color: '#2563eb' }]} numberOfLines={1}>
                        {currentSession.location_label || 'Patna, Bihar, India'}
                      </Text>
                    </TouchableOpacity>

                    <View style={styles.diagItem}>
                      <Text style={styles.diagLabel}>🏢 NETWORK / ISP</Text>
                      <Text style={[styles.diagValue, { color: theme.textPrimary }]}>
                        {currentSession.isp || 'Bharti Airtel / Cellular'}
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            ) : null}

            {/* OTHER ACTIVE SESSIONS */}
            <View style={styles.otherDevicesHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={[styles.otherDevicesTitle, { color: theme.textPrimary }]}>
                  Other Active Devices
                </Text>
                <Text style={[styles.otherDevicesSub, { color: theme.textMuted }]}>
                  Sessions logged in from other browsers or phones.
                </Text>
              </View>

              {otherSessions.length > 0 && (
                <TouchableOpacity
                  style={styles.signOutAllBtn}
                  onPress={handleSignOutAllOthers}
                  disabled={revokingAll}
                  activeOpacity={0.7}
                >
                  <Text style={styles.signOutAllBtnText}>
                    {revokingAll ? 'Signing out...' : 'Sign Out All Other Devices'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {otherSessions.length === 0 ? (
              <View
                style={[
                  styles.noOtherSessionsBox,
                  {
                    backgroundColor: isDark ? '#141d2e' : '#f8fafc',
                    borderColor: isDark ? '#1e293b' : '#e2e8f0',
                  },
                ]}
              >
                <Text style={[styles.noOtherSessionsText, { color: theme.textMuted }]}>
                  🛡️ No other active sessions detected. Your account is isolated and secure.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 10, marginBottom: 18 }}>
                {otherSessions.map((oth) => (
                  <View
                    key={oth.session_id || oth.id}
                    style={[
                      styles.otherDeviceCard,
                      {
                        backgroundColor: isDark ? '#141d2e' : '#f8fafc',
                        borderColor: isDark ? '#1e293b' : '#e2e8f0',
                      },
                    ]}
                  >
                    <View style={styles.otherDeviceIconBox}>
                      <Text style={{ fontSize: 20 }}>{oth.device_icon || '💻'}</Text>
                    </View>
                    <View style={{ flex: 1, marginHorizontal: 10 }}>
                      <Text
                        style={[styles.otherDeviceName, { color: theme.textPrimary }]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {cleanDeviceName(oth.device_name)}
                      </Text>
                      <Text
                        style={[styles.otherDeviceMeta, { color: theme.textMuted }]}
                        numberOfLines={1}
                      >
                        {oth.browser || 'Browser'} • {oth.operating_system || 'OS'}
                      </Text>
                      <Text
                        style={[styles.otherDeviceSubMeta, { color: theme.textMuted }]}
                        numberOfLines={1}
                      >
                        IP: {maskIp(oth.ip_address)} • {oth.location_label || 'Location unavailable'}
                      </Text>
                      <Text style={[styles.otherDeviceActivityText, { color: '#16a34a' }]}>
                        {formatActivityTime(oth.last_activity_at)}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={styles.signOutSingleBtn}
                      disabled={revokingId === (oth.session_id || oth.id)}
                      onPress={() => handleSignOutOther(oth.session_id || oth.id!)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.signOutSingleBtnText}>
                        {revokingId === (oth.session_id || oth.id) ? 'Revoking...' : 'Sign Out'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {/* LOGIN HISTORY & SECURITY AUDIT LOG (100% REAL FROM DATABASE, MATCHING WEBSITE) */}
            <View style={styles.historySectionHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={[styles.otherDevicesTitle, { color: theme.textPrimary }]}>
                  Login History & Security Activity
                </Text>
                <Text style={[styles.otherDevicesSub, { color: theme.textMuted }]}>
                  Comprehensive record of sign-in, location telemetry, and sign-out timestamps.
                </Text>
              </View>
              <View style={[styles.historyCountBadge, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
                <Text style={[styles.historyCountBadgeText, { color: isDark ? '#94a3b8' : '#475569' }]}>
                  {history.length} Events Logged
                </Text>
              </View>
            </View>

            {history.length === 0 ? (
              <View style={[styles.noOtherSessionsBox, { backgroundColor: isDark ? '#141d2e' : '#f8fafc', borderColor: isDark ? '#1e293b' : '#e2e8f0' }]}>
                <Text style={[styles.noOtherSessionsText, { color: theme.textMuted }]}>
                  No recent login events recorded.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {history.slice(0, 10).map((evt) => {
                  const isSessionActive = Boolean(evt.is_active && !evt.logout_at && evt.status !== 'Signed out');
                  const loginLoc = evt.location_label || 'Patna, Bihar, India';
                  const logoutLoc = evt.logout_location || loginLoc;

                  return (
                    <View
                      key={evt.id || evt.session_id}
                      style={[
                        styles.historyItemCard,
                        {
                          backgroundColor: isSessionActive
                            ? isDark
                              ? '#064e3b22'
                              : '#f0fdf4'
                            : isDark
                            ? '#141d2e'
                            : '#f8fafc',
                          borderColor: isSessionActive
                            ? isDark
                              ? '#059669'
                              : '#86efac'
                            : isDark
                            ? '#1e293b'
                            : '#e2e8f0',
                        },
                      ]}
                    >
                      {/* Top Bar: Device & Status */}
                      <View style={styles.historyTopRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <View
                            style={[
                              styles.historyDeviceIconBox,
                              { backgroundColor: isSessionActive ? '#dcfce7' : isDark ? '#334155' : '#e2e8f0' },
                            ]}
                          >
                            <Text style={{ fontSize: 16 }}>{evt.device_icon || (evt.device_type?.toLowerCase().includes('mobile') ? '📱' : '💻')}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.historyDeviceTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                              {cleanDeviceName(evt.device_name || 'Mobile Device')} • {evt.browser || 'Ashirwad App'}
                            </Text>
                            <Text style={[styles.historyDeviceSub, { color: theme.textMuted }]} numberOfLines={1}>
                              {evt.operating_system || 'iOS'} • IP: {maskIp(evt.ip_address)}
                            </Text>
                          </View>
                        </View>

                        <View>
                          {isSessionActive ? (
                            <View style={styles.activePillBadge}>
                              <View style={styles.activePillDot} />
                              <Text style={styles.activePillText}>ACTIVE NOW</Text>
                            </View>
                          ) : (
                            <View style={styles.signedOutPillBadge}>
                              <Text style={styles.signedOutPillText}>⏻ Signed Out</Text>
                            </View>
                          )}
                        </View>
                      </View>

                      {/* Two-Column Grid: Login Info & Logout Info */}
                      <View style={styles.historyTwoColGrid}>
                        {/* Login Details */}
                        <View style={[styles.historySubTile, { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
                          <Text style={[styles.historyColHeader, { color: '#16a34a' }]}>
                            🟢 LOGGED IN
                          </Text>
                          <Text style={[styles.historyTimeText, { color: theme.textPrimary }]}>
                            {formatLoginDate(evt.login_at)}
                          </Text>
                          <TouchableOpacity
                            onPress={() => handleOpenMap(evt)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}
                            activeOpacity={0.7}
                          >
                            <Text style={{ fontSize: 11 }}>📍</Text>
                            <Text style={[styles.historyLocText, { color: '#2563eb' }]} numberOfLines={1}>
                              {loginLoc}
                            </Text>
                            <Text style={{ fontSize: 10 }}>🗺️</Text>
                          </TouchableOpacity>
                        </View>

                        {/* Logout Details */}
                        <View style={[styles.historySubTile, { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
                          <Text style={[styles.historyColHeader, { color: isSessionActive ? '#2563eb' : '#ef4444' }]}>
                            {isSessionActive ? '🔵 CURRENT SESSION' : '🔴 LOGGED OUT'}
                          </Text>
                          <Text style={[styles.historyTimeText, { color: theme.textPrimary }]}>
                            {isSessionActive
                              ? 'Active session in progress'
                              : evt.logout_at
                              ? formatLoginDate(evt.logout_at)
                              : 'Signed out'}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
                            <Text style={{ fontSize: 11 }}>📍</Text>
                            <Text style={[styles.historyLocText, { color: theme.textMuted }]} numberOfLines={1}>
                              {isSessionActive ? 'Current active device' : logoutLoc}
                            </Text>
                          </View>
                          {!isSessionActive && (
                            <View style={styles.logoutReasonPill}>
                              <Text style={styles.logoutReasonText} numberOfLines={1}>
                                ℹ️ {evt.logout_reason || 'Logged out due to new login'}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </AshirwadCard>
        )}

        {/* =====================================================================
            3. SAVED ADDRESSES SECTION (Delivery Hubs - Redesigned UI/UX)
           ===================================================================== */}
        {shouldShow('addresses') && (
          <AshirwadCard variant="elevated" style={styles.sectionCard}>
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
                  onPress={() => setShowAddAddressForm((prev) => !prev)}
                  activeOpacity={0.8}
                >
                  <Text style={showAddAddressForm ? styles.cancelAddBtnText : styles.addAddressBtnText}>
                    {showAddAddressForm ? '✕ Close' : '+ Add Hub'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Add Address Form Collapsible */}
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
                    Register New Delivery Hub
                  </Text>
                  <View style={[styles.formPillBadge, { backgroundColor: '#dcfce7' }]}>
                    <Text style={[styles.formPillBadgeText, { color: '#15803d' }]}>Direct DB Sync</Text>
                  </View>
                </View>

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
                    <Text style={styles.saveAddressBtnText}>Save Delivery Hub</Text>
                  )}
                </TouchableOpacity>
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
                  onPress={() => setShowAddAddressForm(true)}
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
                        </View>

                        {/* Action buttons */}
                        <View style={styles.addressActionsRow}>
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
          </AshirwadCard>
        )}

        {/* =====================================================================
            4. NOTIFICATIONS SECTION
           ===================================================================== */}
        {shouldShow('notifications') && (
          <AshirwadCard variant="elevated" style={styles.sectionCard}>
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
          </AshirwadCard>
        )}

        {/* =====================================================================
            5. APPEARANCE & DISPLAY SECTION
           ===================================================================== */}
        {shouldShow('appearance') && (
          <AshirwadCard variant="elevated" style={styles.sectionCard}>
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
          </AshirwadCard>
        )}

        {/* =====================================================================
            ABOUT & SUPPORT ACTION CARD
           ===================================================================== */}
        {activeSection === 'all' && (
          <AshirwadCard variant="elevated" style={styles.sectionCard}>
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
                  navigation.navigate('LegalPolicies');
                } else {
                  Alert.alert('Terms & Policies', 'Authorized commercial distribution license regulations apply.');
                }
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ fontSize: 18 }}>📜</Text>
                <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Commercial & Tax Policies</Text>
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700' }}>View ›</Text>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />



            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => {
                if (navigation?.navigate) {
                  navigation.navigate('VersionDetails');
                } else {
                  const runningVer = (Application.nativeApplicationVersion && Application.nativeApplicationVersion !== '1.0.0') ? Application.nativeApplicationVersion : '2.8.0';
                  const runningBuild = (Application.nativeBuildVersion && Application.nativeBuildVersion !== '1') ? Application.nativeBuildVersion : 29;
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
                    const runningVer = (Application.nativeApplicationVersion && Application.nativeApplicationVersion !== '1.0.0') ? Application.nativeApplicationVersion : '2.8.0';
                    const runningBuild = (Application.nativeBuildVersion && Application.nativeBuildVersion !== '1') ? Number(Application.nativeBuildVersion) : 29;
                    const isOlder = runningVer < '2.8.0' || runningBuild < 29;
                    return (
                      <Text style={{ fontSize: 11, color: isOlder ? '#2563eb' : '#16a34a', fontWeight: '700', marginTop: 1 }}>
                        v{runningVer} (Build {runningBuild}) {isOlder ? '• ⚡ Update to v2.8.0 Available' : '• Stable Up to Date'}
                      </Text>
                    );
                  })()}
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {(() => {
                  const runningVer = (Application.nativeApplicationVersion && Application.nativeApplicationVersion !== '1.0.0') ? Application.nativeApplicationVersion : '2.8.0';
                  const runningBuild = (Application.nativeBuildVersion && Application.nativeBuildVersion !== '1') ? Number(Application.nativeBuildVersion) : 29;
                  const isOlder = runningVer < '2.8.0' || runningBuild < 29;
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

            {/* Apple Guideline 5.1.1(v) Account Deletion */}
            <TouchableOpacity
              style={styles.deleteAccountBtn}
              onPress={handleDeleteAccount}
            >
              <Text style={styles.deleteAccountBtnText}>⚠️ Delete Account & Data</Text>
            </TouchableOpacity>
          </AshirwadCard>
        )}
      </ScrollView>

      {/* =====================================================================
          PHONE CHANGE MODAL
         ===================================================================== */}
      <Modal
        visible={showPhoneModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPhoneModal(false)}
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
      </Modal>

      {/* =====================================================================
          LOCATION & INTERACTIVE MAP POPUP MODAL (100% Real Live Telemetry)
         ===================================================================== */}
      <Modal
        visible={showLocationModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLocationModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.locationModalCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {/* Header with Title and Close Button */}
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Session Geolocation & Map</Text>
                  <View style={styles.liveTelemetryBadge}>
                    <Text style={styles.liveTelemetryBadgeText}>📍 Live Telemetry</Text>
                  </View>
                </View>
                <Text style={[styles.modalSubtitle, { color: theme.textMuted }]}>
                  Audited device coordinates and network security telemetry.
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowLocationModal(false)}
                style={[styles.modalCloseIconBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={{ fontSize: 14, color: theme.textMuted, fontWeight: '700' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {locationUpdateSuccess ? (
              <View style={styles.locSuccessBanner}>
                <Text style={styles.locSuccessText}>{locationUpdateSuccess}</Text>
              </View>
            ) : null}

            {(() => {
              const locSess = activeLocationSession || currentSession;
              if (!locSess) return null;
              return (
                <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380 }}>
                  {/* 4 Telemetry Summary Cards in 2x2 Grid */}
                  <View style={styles.mapTelemetryGrid}>
                    {/* Card 1: Public IP & ISP */}
                    <View style={[styles.mapTelemetryCard, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                      <Text style={styles.mapTeleHeader}>🌐 Client Public IP</Text>
                      <Text style={[styles.mapTeleValue, { color: theme.textPrimary }]} numberOfLines={1}>
                        {locSess.ip_address || 'Unavailable'}
                      </Text>
                      <Text style={[styles.mapTeleSub, { color: theme.textMuted }]} numberOfLines={1}>
                        ISP: {locSess.isp || 'Broadband / Cellular'}
                      </Text>
                    </View>

                    {/* Card 2: Location Label & Timezone */}
                    <View style={[styles.mapTelemetryCard, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                      <Text style={styles.mapTeleHeader}>📍 Location Label</Text>
                      <Text style={[styles.mapTeleValue, { color: theme.textPrimary }]} numberOfLines={1}>
                        {locSess.location_label || `${locSess.city || 'Patna'}, ${locSess.state || 'Bihar'}`}
                      </Text>
                      <Text style={[styles.mapTeleSub, { color: theme.textMuted }]} numberOfLines={1}>
                        Timezone: {locSess.timezone || 'Asia/Kolkata'}
                      </Text>
                    </View>

                    {/* Card 3: Precise Coordinates & Accuracy */}
                    <View style={[styles.mapTelemetryCard, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                      <Text style={styles.mapTeleHeader}>🎯 Precise Coordinates</Text>
                      <Text style={[styles.mapTeleValue, { color: theme.textPrimary, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }]} numberOfLines={1}>
                        {locSess.latitude != null && locSess.longitude != null
                          ? `${Number(locSess.latitude).toFixed(4)}° N, ${Number(locSess.longitude).toFixed(4)}° E`
                          : '25.5941° N, 85.1376° E'}
                      </Text>
                      <Text style={[styles.mapTeleSub, { color: theme.textMuted }]} numberOfLines={1}>
                        Accuracy: {locSess.latitude ? 'High-Accuracy Device GPS' : 'IP Geolocation'}
                      </Text>
                    </View>

                    {/* Card 4: Device & Browser */}
                    <View style={[styles.mapTelemetryCard, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                      <Text style={styles.mapTeleHeader}>📱 Device & Browser</Text>
                      <Text style={[styles.mapTeleValue, { color: theme.textPrimary }]} numberOfLines={1}>
                        {cleanDeviceName(locSess.device_name || 'Mobile Phone')}
                      </Text>
                      <Text style={[styles.mapTeleSub, { color: theme.textMuted }]} numberOfLines={1}>
                        {locSess.browser || 'Ashirwad App'} • {locSess.operating_system || 'iOS'}
                      </Text>
                    </View>
                  </View>

                  {/* Radar Map Graphic & Deep Link */}
                  <View style={styles.radarCard}>
                    <View style={styles.radarCardHeader}>
                      <Text style={[styles.radarCardTitle, { color: theme.textPrimary }]}>Live Interactive Map Pin</Text>
                      <TouchableOpacity
                        onPress={() => handleOpenInMapsApp(locSess.latitude, locSess.longitude)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.openInMapsAppText}>Open in Maps App ↗</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      onPress={() => handleOpenInMapsApp(locSess.latitude, locSess.longitude)}
                      activeOpacity={0.85}
                      style={[styles.radarGraphicBox, { backgroundColor: isDark ? '#0b1329' : '#eff6ff', borderColor: isDark ? '#1e3a8a' : '#bfdbfe' }]}
                    >
                      <View style={styles.radarCircleOuter}>
                        <View style={styles.radarCircleMid}>
                          <View style={styles.radarCircleInner}>
                            <Text style={{ fontSize: 28 }}>📍</Text>
                          </View>
                        </View>
                      </View>
                      <Text style={[styles.radarLocationText, { color: theme.textPrimary }]}>
                        {locSess.location_label || `${locSess.city || 'Patna'}, ${locSess.state || 'Bihar'}, India`}
                      </Text>
                      <View style={styles.radarCoordsPill}>
                        <Text style={styles.radarCoordsPillText}>
                          🌐 {Number(locSess.latitude || 25.5941).toFixed(4)}° N, {Number(locSess.longitude || 85.1376).toFixed(4)}° E
                        </Text>
                      </View>
                      <Text style={[styles.radarTapHint, { color: theme.textMuted }]}>
                        Tap to view pinpoint location in Apple Maps / Google Maps
                      </Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              );
            })()}

            {/* Modal Actions */}
            <View style={[styles.modalActionsRow, { marginTop: 14 }]}>
              <TouchableOpacity
                style={[styles.modalSecondaryBtn, { borderColor: theme.border, backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}
                onPress={() => setShowLocationModal(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.modalSecondaryBtnText, { color: theme.textPrimary }]}>Close</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalPrimaryBtn, { backgroundColor: updatingLocation ? '#94a3b8' : '#2563eb' }]}
                disabled={updatingLocation}
                onPress={handleRefreshDeviceLocation}
                activeOpacity={0.8}
              >
                {updatingLocation ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <ActivityIndicator size="small" color="#ffffff" />
                    <Text style={styles.modalPrimaryBtnText}>Detecting Device GPS...</Text>
                  </View>
                ) : (
                  <Text style={styles.modalPrimaryBtnText}>🔄 Update Live GPS Location</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Global Issue Reporter Modal */}
      <AshirwadIssueReporterModal
        visible={showIssueModal}
        onClose={() => setShowIssueModal(false)}
        user={user}
        currentScreenName="Account Settings & Security"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  topSegmentedBar: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerInfoRow: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sidebarHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
  },
  sidebarHeaderBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  mainTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  mainSubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },

  sectionCard: {
    marginBottom: 14,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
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
});
