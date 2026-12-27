import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Alert,
  Linking,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFestivalTheme } from '../context/FestivalThemeContext';
import { deliveryApi, persistentCache } from '@ashirwad/api';
import {
  AppLockService,
  AppLockConfig,
  AppLockTimeoutSeconds,
  BiometricService,
} from '@ashirwad/auth';
import { DeliveryPinModal, PinModalMode } from '../components/DeliveryPinModal';

const SETTINGS_STORAGE_KEY = 'ashirwad_delivery_settings_v1';

const COLORS = {
  bg: '#FDF4F5',
  heroBg: '#FFF9F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#FFFDFB',
  primary: '#2563EB',
  primarySoft: '#EFF6FF',
  pink: '#FF5C77',
  pinkSoft: '#FFF1F2',
  indigo: '#4F46E5',
  indigoSoft: '#EEF2FF',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  emerald: '#059669',
  emeraldSoft: '#ECFDF5',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  textDark: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#F0E6DE',
  borderLight: '#F7F1EC',
};

export interface DeliverySettings {
  dispatchAlerts: boolean;
  cutoffReminder: boolean;
  soundHaptics: boolean;
  defaultMapsApp: 'google' | 'apple';
  highAccuracyGps: boolean;
  autoSyncQueue: boolean;
}

const DEFAULT_SETTINGS: DeliverySettings = {
  dispatchAlerts: true,
  cutoffReminder: true,
  soundHaptics: true,
  defaultMapsApp: 'google',
  highAccuracyGps: true,
  autoSyncQueue: true,
};

export const DeliverySettingsScreen: React.FC<{
  partner?: any;
  navigation?: any;
  onLogout?: () => void;
  onLockAppNow?: () => void;
}> = ({ partner, navigation, onLogout, onLockAppNow }) => {
  const ft = useFestivalTheme();
  const partnerId = partner?.id || partner?.delivery_partner_id || '';
  const [settings, setSettings] = useState<DeliverySettings>(() => {
    const saved = persistentCache.getSync<DeliverySettings>(SETTINGS_STORAGE_KEY);
    return { ...DEFAULT_SETTINGS, ...(saved || {}) };
  });

  // App Lock state (mirrors user app AppLockService)
  const [appLockCfg, setAppLockCfg] = useState<AppLockConfig | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioLabel, setBioLabel] = useState('Face ID / Biometrics');
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [pinModalMode, setPinModalMode] = useState<PinModalMode>('create');
  const [pendingAction, setPendingAction] = useState<'enable_lock' | 'disable_lock' | null>(null);

  const loadAppLock = useCallback(async () => {
    if (!partnerId) return;
    const [cfg, cap] = await Promise.all([
      AppLockService.getConfig(partnerId),
      BiometricService.getCapabilities(),
    ]);
    setAppLockCfg(cfg);
    setBioAvailable(Boolean(cap.available));
    if (cap.displayName && cap.displayName !== 'None') setBioLabel(cap.displayName);
  }, [partnerId]);

  useEffect(() => {
    loadAppLock();
  }, [loadAppLock]);

  const handleToggleAppLock = async (nextVal: boolean) => {
    if (!partnerId) return;
    if (nextVal) {
      const cfg = await AppLockService.getConfig(partnerId);
      if (cfg.hasPin || cfg.useBiometrics) {
        await AppLockService.setEnabled(partnerId, true);
        await loadAppLock();
      } else {
        setPendingAction('enable_lock');
        setPinModalMode('create');
        setPinModalVisible(true);
      }
      return;
    }

    const cfg = await AppLockService.getConfig(partnerId);
    if (cfg.hasPin) {
      setPendingAction('disable_lock');
      setPinModalMode('verify');
      setPinModalVisible(true);
    } else {
      await AppLockService.setEnabled(partnerId, false);
      await loadAppLock();
    }
  };

  const handleToggleBiometrics = async (nextVal: boolean) => {
    if (!partnerId) return;
    if (nextVal) {
      if (!bioAvailable) {
        Alert.alert('Biometrics Unavailable', 'Set up Face ID or Touch ID in iPhone Settings first.');
        return;
      }
      const result = await BiometricService.authenticate({
        promptMessage: `Enable ${bioLabel} for Ashirwad Delivery`,
      });
      if (!result.success) return;
      await AppLockService.setUseBiometrics(partnerId, true);
      await AppLockService.setEnabled(partnerId, true);
      await loadAppLock();
    } else {
      await AppLockService.setUseBiometrics(partnerId, false);
      await loadAppLock();
    }
  };

  const handleSelectLockTimeout = async (seconds: AppLockTimeoutSeconds) => {
    if (!partnerId) return;
    await AppLockService.setLockTimeout(partnerId, seconds);
    await loadAppLock();
  };

  const handlePinModalSuccess = async () => {
    setPinModalVisible(false);
    if (pendingAction === 'enable_lock' && partnerId) {
      await AppLockService.setEnabled(partnerId, true);
    } else if (pendingAction === 'disable_lock' && partnerId) {
      await AppLockService.setEnabled(partnerId, false);
    }
    setPendingAction(null);
    await loadAppLock();
  };

  // Real DB sync diagnostics state
  const [pinging, setPinging] = useState(false);
  const [dbStatus, setDbStatus] = useState<{ ok: boolean; latencyMs: number; checkedAt: string } | null>(null);
  const [cutoffTimeStr, setCutoffTimeStr] = useState('17:30');

  useEffect(() => {
    persistentCache.set(SETTINGS_STORAGE_KEY, settings, 365 * 24 * 60 * 60 * 1000);
  }, [settings]);

  const checkDatabaseHealth = useCallback(async () => {
    setPinging(true);
    try {
      const [ping, blockCfg] = await Promise.all([
        deliveryApi.pingDatabase(),
        deliveryApi.getDashboardBlockingConfig().catch(() => null),
      ]);
      setDbStatus({
        ok: ping.ok,
        latencyMs: ping.latencyMs,
        checkedAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }),
      });
      if (blockCfg?.blockTime) {
        setCutoffTimeStr(blockCfg.blockTime);
      }
    } finally {
      setPinging(false);
    }
  }, []);

  useEffect(() => {
    checkDatabaseHealth();
  }, [checkDatabaseHealth]);

  const toggleSetting = (key: keyof DeliverySettings) => {
    setSettings((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const setMapsApp = (app: 'google' | 'apple') => {
    setSettings((prev) => ({
      ...prev,
      defaultMapsApp: app,
    }));
  };

  const handleSyncAllNow = async () => {
    setPinging(true);
    try {
      const pid = partner?.id || partner?.delivery_partner_id;
      if (pid) {
        await Promise.all([
          deliveryApi.getProfile(pid),
          deliveryApi.getAssignedOrders(pid, true),
          deliveryApi.getStats(pid, true),
        ]);
      }
      await checkDatabaseHealth();
      Alert.alert('Sync Complete', 'Orders, profile, and cutoff settings are synced with the database.');
    } catch {
      Alert.alert('Sync Notice', 'Unable to complete full sync right now.');
    } finally {
      setPinging(false);
    }
  };

  const handleClearCache = () => {
    Alert.alert(
      'Clear Local Cache',
      'This clears cached orders and route data. Your login session will remain active.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Cache',
          style: 'destructive',
          onPress: () => {
            try {
              persistentCache.invalidate('delivery:');
              persistentCache.invalidate('orders:');
              Alert.alert('Cache Cleared', 'Fresh data will be loaded on next refresh.');
            } catch {
              Alert.alert('Cache Cleared', 'Local cache reset cleanly.');
            }
          },
        },
      ]
    );
  };

  const handleCallSupport = () => {
    Linking.openURL('tel:+919999999999').catch(() => {
      Alert.alert('Central Dispatch', 'Contact Patna Central Depot supervisor for urgent support.');
    });
  };

  const handleEmailSupport = () => {
    Linking.openURL('mailto:support@ashirwadenterprises.com?subject=Delivery%20Partner%20Support').catch(
      () => {
        Alert.alert('Support Email', 'support@ashirwadenterprises.com');
      }
    );
  };

  const handleResetDefaults = () => {
    setSettings(DEFAULT_SETTINGS);
    Alert.alert('Defaults Restored', 'All app preferences have been reset to recommended defaults.');
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: ft.bg }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero Summary Card */}
      <View style={[styles.heroCard, { backgroundColor: ft.heroBg, borderColor: ft.border }]}>
        <View style={[styles.heroIconWrap, { backgroundColor: ft.primarySoft, borderColor: ft.primaryBorder }]}>
          <Ionicons name="settings" size={22} color={ft.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>App Settings</Text>
          <Text style={styles.heroSub} numberOfLines={1}>
            {partner?.name || 'Delivery Partner'} • {partner?.assigned_area || 'Patna Urban'}
          </Text>
        </View>
        <View style={styles.savedPill}>
          <View style={styles.savedDot} />
          <Text style={styles.savedText}>Synced</Text>
        </View>
      </View>

      {/* Live Database & Sync Diagnostics */}
      <View style={styles.card}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionLabel}>LIVE DATABASE & SYNC</Text>
          <View
            style={[
              styles.connBadge,
              dbStatus?.ok ? styles.connBadgeOk : styles.connBadgeWarn,
            ]}
          >
            <View
              style={[
                styles.connDot,
                { backgroundColor: dbStatus?.ok ? COLORS.emerald : COLORS.amber },
              ]}
            />
            <Text
              style={[
                styles.connText,
                { color: dbStatus?.ok ? COLORS.emerald : COLORS.amber },
              ]}
            >
              {pinging ? 'Checking...' : dbStatus?.ok ? `Online • ${dbStatus.latencyMs}ms` : 'Offline'}
            </Text>
          </View>
        </View>

        <View style={styles.diagRow}>
          <View style={styles.diagBox}>
            <Text style={styles.diagLbl}>DAILY CUTOFF</Text>
            <Text style={styles.diagVal}>{cutoffTimeStr} IST</Text>
          </View>
          <View style={styles.diagBox}>
            <Text style={styles.diagLbl}>LAST CHECKED</Text>
            <Text style={styles.diagVal}>{dbStatus?.checkedAt || '—'}</Text>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.syncNowBtn}
          onPress={handleSyncAllNow}
          disabled={pinging}
        >
          {pinging ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="cloud-done-outline" size={16} color="#FFFFFF" />
              <Text style={styles.syncNowText}>Sync Orders & Profile Now</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* App Lock & Biometrics (Same as User App) */}
      <View style={styles.card}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionLabel}>APP LOCK & BIOMETRICS</Text>
          <View
            style={[
              styles.connBadge,
              appLockCfg?.enabled ? styles.connBadgeOk : styles.connBadgeWarn,
            ]}
          >
            <View
              style={[
                styles.connDot,
                { backgroundColor: appLockCfg?.enabled ? COLORS.emerald : COLORS.amber },
              ]}
            />
            <Text
              style={[
                styles.connText,
                { color: appLockCfg?.enabled ? COLORS.emerald : COLORS.amber },
              ]}
            >
              {appLockCfg?.enabled ? 'Protected' : 'Off'}
            </Text>
          </View>
        </View>

        <View style={styles.settingRow}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.primarySoft }]}>
            <Ionicons name="lock-closed-outline" size={17} color={COLORS.primary} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Enable App Lock</Text>
            <Text style={styles.rowSub}>Require PIN or Face ID on open & resume</Text>
          </View>
          <Switch
            value={Boolean(appLockCfg?.enabled)}
            onValueChange={handleToggleAppLock}
            trackColor={{ false: '#E2E8F0', true: '#BFDBFE' }}
            thumbColor={appLockCfg?.enabled ? COLORS.primary : '#94A3B8'}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.emeraldSoft }]}>
            <Ionicons name="scan-outline" size={17} color={COLORS.emerald} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>{bioLabel} Unlock</Text>
            <Text style={styles.rowSub}>
              {bioAvailable ? 'Fast biometric unlock enabled' : 'Not configured on this device'}
            </Text>
          </View>
          <Switch
            value={Boolean(appLockCfg?.useBiometrics)}
            onValueChange={handleToggleBiometrics}
            trackColor={{ false: '#E2E8F0', true: '#A7F3D0' }}
            thumbColor={appLockCfg?.useBiometrics ? COLORS.emerald : '#94A3B8'}
          />
        </View>

        <TouchableOpacity
          style={styles.linkRow}
          activeOpacity={0.75}
          onPress={() => {
            setPendingAction(null);
            setPinModalMode(appLockCfg?.hasPin ? 'change' : 'create');
            setPinModalVisible(true);
          }}
        >
          <View style={[styles.rowIcon, { backgroundColor: COLORS.indigoSoft }]}>
            <Ionicons name="keypad-outline" size={17} color={COLORS.indigo} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>
              {appLockCfg?.hasPin ? 'Change 4-Digit App PIN' : 'Set 4-Digit App PIN'}
            </Text>
            <Text style={styles.rowSub}>
              {appLockCfg?.hasPin ? 'PIN configured securely' : 'Create a backup unlock PIN'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
        </TouchableOpacity>

        {appLockCfg?.enabled && (
          <View style={styles.timeoutBlock}>
            <Text style={styles.timeoutLabel}>Auto-Lock Delay</Text>
            <View style={styles.timeoutRow}>
              {(
                [
                  { sec: 0, label: 'Now' },
                  { sec: 30, label: '30s' },
                  { sec: 60, label: '1m' },
                  { sec: 300, label: '5m' },
                ] as Array<{ sec: AppLockTimeoutSeconds; label: string }>
              ).map((opt) => {
                const selected = appLockCfg.lockTimeoutSeconds === opt.sec;
                return (
                  <TouchableOpacity
                    key={opt.sec}
                    activeOpacity={0.8}
                    onPress={() => handleSelectLockTimeout(opt.sec)}
                    style={[styles.timeoutChip, selected && styles.timeoutChipActive]}
                  >
                    <Text
                      style={[
                        styles.timeoutChipText,
                        selected && styles.timeoutChipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {onLockAppNow && (
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.lockNowBtn}
                onPress={onLockAppNow}
              >
                <Ionicons name="lock-closed" size={15} color={COLORS.primary} />
                <Text style={styles.lockNowText}>Lock App Now</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {/* Account & Security */}
      <View style={styles.card}>
        <Text style={styles.sectionLabel}>ACCOUNT & SECURITY</Text>

        <TouchableOpacity
          style={styles.linkRow}
          onPress={() => navigation?.navigate?.('Profile')}
          activeOpacity={0.75}
        >
          <View style={[styles.rowIcon, { backgroundColor: COLORS.pinkSoft }]}>
            <Ionicons name="person-outline" size={17} color={COLORS.pink} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Profile, Documents & Bank</Text>
            <Text style={styles.rowSub}>Manage KYC & payout account</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.linkRow, styles.lastRow]}
          onPress={() => navigation?.navigate?.('ChangePassword')}
          activeOpacity={0.75}
        >
          <View style={[styles.rowIcon, { backgroundColor: COLORS.indigoSoft }]}>
            <Ionicons name="key-outline" size={17} color={COLORS.indigo} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Reset / Change Password</Text>
            <Text style={styles.rowSub} numberOfLines={1}>
              Use last password or 6-digit email OTP
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Notifications & Alerts */}
      <View style={styles.card}>
        <Text style={styles.sectionLabel}>NOTIFICATIONS & ALERTS</Text>

        <View style={styles.settingRow}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.pinkSoft }]}>
            <Ionicons name="notifications-outline" size={17} color={COLORS.pink} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Dispatch Order Alerts</Text>
            <Text style={styles.rowSub}>Alert when new orders are assigned</Text>
          </View>
          <Switch
            value={settings.dispatchAlerts}
            onValueChange={() => toggleSetting('dispatchAlerts')}
            trackColor={{ false: '#E2E8F0', true: '#BFDBFE' }}
            thumbColor={settings.dispatchAlerts ? COLORS.primary : '#94A3B8'}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.amberSoft }]}>
            <Ionicons name="alarm-outline" size={17} color={COLORS.amber} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Cash Cutoff Reminder</Text>
            <Text style={styles.rowSub}>Notify 30 min before {cutoffTimeStr} cutoff</Text>
          </View>
          <Switch
            value={settings.cutoffReminder}
            onValueChange={() => toggleSetting('cutoffReminder')}
            trackColor={{ false: '#E2E8F0', true: '#BFDBFE' }}
            thumbColor={settings.cutoffReminder ? COLORS.primary : '#94A3B8'}
          />
        </View>

        <View style={[styles.settingRow, styles.lastRow]}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.indigoSoft }]}>
            <Ionicons name="volume-high-outline" size={17} color={COLORS.indigo} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Sound & Haptics</Text>
            <Text style={styles.rowSub}>Feedback on handover & check-in</Text>
          </View>
          <Switch
            value={settings.soundHaptics}
            onValueChange={() => toggleSetting('soundHaptics')}
            trackColor={{ false: '#E2E8F0', true: '#BFDBFE' }}
            thumbColor={settings.soundHaptics ? COLORS.primary : '#94A3B8'}
          />
        </View>
      </View>

      {/* Navigation & GPS */}
      <View style={styles.card}>
        <Text style={styles.sectionLabel}>NAVIGATION & GPS</Text>

        <View style={styles.mapsSelectBlock}>
          <Text style={styles.mapsLabel}>Preferred Navigation App</Text>
          <View style={styles.mapsToggleRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              style={[
                styles.mapOptionBtn,
                settings.defaultMapsApp === 'google' && styles.mapOptionActive,
              ]}
              onPress={() => setMapsApp('google')}
            >
              <Ionicons
                name="navigate-circle"
                size={17}
                color={settings.defaultMapsApp === 'google' ? '#FFFFFF' : COLORS.primary}
              />
              <Text
                style={[
                  styles.mapOptionText,
                  settings.defaultMapsApp === 'google' && styles.mapOptionTextActive,
                ]}
              >
                Google Maps
              </Text>
            </TouchableOpacity>

            {Platform.OS === 'ios' && (
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.mapOptionBtn,
                  settings.defaultMapsApp === 'apple' && styles.mapOptionActive,
                ]}
                onPress={() => setMapsApp('apple')}
              >
                <Ionicons
                  name="map"
                  size={16}
                  color={settings.defaultMapsApp === 'apple' ? '#FFFFFF' : COLORS.pink}
                />
                <Text
                  style={[
                    styles.mapOptionText,
                    settings.defaultMapsApp === 'apple' && styles.mapOptionTextActive,
                  ]}
                >
                  Apple Maps
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.settingRow}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.emeraldSoft }]}>
            <Ionicons name="locate-outline" size={17} color={COLORS.emerald} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>High-Accuracy GPS</Text>
            <Text style={styles.rowSub}>Best precision for geofence & routing</Text>
          </View>
          <Switch
            value={settings.highAccuracyGps}
            onValueChange={() => toggleSetting('highAccuracyGps')}
            trackColor={{ false: '#E2E8F0', true: '#BFDBFE' }}
            thumbColor={settings.highAccuracyGps ? COLORS.primary : '#94A3B8'}
          />
        </View>

        <View style={[styles.settingRow, styles.lastRow]}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.primarySoft }]}>
            <Ionicons name="sync-outline" size={17} color={COLORS.primary} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Auto-Sync Dispatch Queue</Text>
            <Text style={styles.rowSub}>Refresh orders automatically every 25s</Text>
          </View>
          <Switch
            value={settings.autoSyncQueue}
            onValueChange={() => toggleSetting('autoSyncQueue')}
            trackColor={{ false: '#E2E8F0', true: '#BFDBFE' }}
            thumbColor={settings.autoSyncQueue ? COLORS.primary : '#94A3B8'}
          />
        </View>
      </View>

      {/* Support & Help */}
      <View style={styles.card}>
        <Text style={styles.sectionLabel}>SUPPORT & HELP</Text>

        <TouchableOpacity style={styles.linkRow} onPress={handleCallSupport} activeOpacity={0.75}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.emeraldSoft }]}>
            <Ionicons name="call-outline" size={17} color={COLORS.emerald} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Call Central Dispatch</Text>
            <Text style={styles.rowSub}>Patna Central Depot (Marufganj)</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.linkRow, styles.lastRow]}
          onPress={handleEmailSupport}
          activeOpacity={0.75}
        >
          <View style={[styles.rowIcon, { backgroundColor: COLORS.primarySoft }]}>
            <Ionicons name="mail-outline" size={17} color={COLORS.primary} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Email Partner Support</Text>
            <Text style={styles.rowSub}>support@ashirwadenterprises.com</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Storage & App Info */}
      <View style={styles.card}>
        <Text style={styles.sectionLabel}>STORAGE & APP INFO</Text>

        <TouchableOpacity style={styles.linkRow} onPress={handleClearCache} activeOpacity={0.75}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.amberSoft }]}>
            <Ionicons name="trash-outline" size={17} color={COLORS.amber} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Clear Local Cache</Text>
            <Text style={styles.rowSub}>Refresh stored orders without signing out</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.linkRow} onPress={handleResetDefaults} activeOpacity={0.75}>
          <View style={[styles.rowIcon, { backgroundColor: COLORS.indigoSoft }]}>
            <Ionicons name="refresh-outline" size={17} color={COLORS.indigo} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Reset Preferences</Text>
            <Text style={styles.rowSub}>Restore recommended default settings</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
        </TouchableOpacity>

        <View style={[styles.settingRow, styles.lastRow]}>
          <View style={[styles.rowIcon, { backgroundColor: '#F1F5F9' }]}>
            <Ionicons name="information-circle-outline" size={17} color={COLORS.textSecondary} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={styles.rowTitle}>Ashirwad Delivery App</Text>
            <Text style={styles.rowSub}>Version 1.0.0 • Production Build</Text>
          </View>
          <View style={styles.upToDateBadge}>
            <Text style={styles.upToDateText}>Latest</Text>
          </View>
        </View>
      </View>

      {onLogout && (
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.logoutBtn}
          onPress={() => {
            Alert.alert('Sign Out', 'Are you sure you want to log out of the Delivery Partner portal?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Log Out', style: 'destructive', onPress: onLogout },
            ]);
          }}
        >
          <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
          <Text style={styles.logoutBtnText}>Sign Out of Account</Text>
        </TouchableOpacity>
      )}

      <DeliveryPinModal
        visible={pinModalVisible}
        mode={pinModalMode}
        userId={partnerId}
        onSuccess={handlePinModalSuccess}
        onCancel={() => {
          setPinModalVisible(false);
          setPendingAction(null);
        }}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 52,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.heroBg,
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: '#F3E5D8',
    marginBottom: 14,
  },
  heroIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.textDark,
  },
  heroSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 2,
  },
  savedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.emeraldSoft,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  savedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.emerald,
  },
  savedText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  connBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  connBadgeOk: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: '#A7F3D0',
  },
  connBadgeWarn: {
    backgroundColor: COLORS.amberSoft,
    borderColor: '#FDE68A',
  },
  connDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  connText: {
    fontSize: 10,
    fontWeight: '800',
  },
  diagRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  diagBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  diagLbl: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  diagVal: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textDark,
    marginTop: 2,
  },
  syncNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 11,
  },
  syncNowText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  lastRow: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextCol: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  rowSub: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  mapsSelectBlock: {
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    marginBottom: 4,
  },
  mapsLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 8,
  },
  mapsToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  mapOptionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  mapOptionActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  mapOptionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  mapOptionTextActive: {
    color: '#FFFFFF',
  },
  upToDateBadge: {
    backgroundColor: COLORS.emeraldSoft,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  upToDateText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1.2,
    borderColor: '#FECACA',
    borderRadius: 16,
    paddingVertical: 14,
    marginTop: 2,
  },
  logoutBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.danger,
  },
  timeoutBlock: {
    paddingTop: 12,
  },
  timeoutLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  timeoutRow: {
    flexDirection: 'row',
    gap: 8,
  },
  timeoutChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  timeoutChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  timeoutChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  timeoutChipTextActive: {
    color: '#FFFFFF',
  },
  lockNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: 11,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  lockNowText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
  },
});
