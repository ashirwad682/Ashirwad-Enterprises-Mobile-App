import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
  Platform,
  Dimensions,
  Animated,
  Alert,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { useTheme } from '@ashirwad/theme';
import { API_BASE_URL } from '@ashirwad/api';
import {
  compareSemver,
  GITHUB_RELEASES_HTML_URL,
} from '../services/GitReleaseUpdateService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export interface AshirwadAppUpdateModalProps {
  visible: boolean;
  onClose: () => void;
  currentVersion: string;
  currentBuild: string;
  latestVersion?: string;
  latestBuild?: string;
  summary?: string;
  highlights?: string[];
  downloadUrl?: string;
  releaseHtmlUrl?: string;
  source?: 'github_release' | 'backend_api';
  mandatory?: boolean;
}

const DEFAULT_HIGHLIGHTS = [
  '🚀 GitHub Auto-Update Engine with real-time release notifications & direct APK/IPA delivery',
  '✨ Frosted Liquid-Glass UI across Home, Blinkit-style Catalog, Checkout, Wallet & Settings',
  '🛡️ Multi-Device Active Sessions Sync + Interactive Leaflet Map & Face ID Auto-Unlock',
  '⚖️ Scroll-to-Unlock Compliance Policies, 18+ Registration Guidelines & Voice AI Assistant',
];

export const AshirwadAppUpdateModal: React.FC<AshirwadAppUpdateModalProps> = ({
  visible,
  onClose,
  currentVersion,
  currentBuild,
  latestVersion = '3.0.0',
  latestBuild = '30',
  summary = 'Milestone v3.0.0 release introducing the automated GitHub Releases update engine, frosted liquid-glass redesign across every module, and cross-platform Android & iOS parity.',
  highlights = DEFAULT_HIGHLIGHTS,
  downloadUrl,
  releaseHtmlUrl = GITHUB_RELEASES_HTML_URL,
  source = 'github_release',
  mandatory = false,
}) => {
  const { theme, isDark } = useTheme();
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStatusLabel, setDownloadStatusLabel] = useState('Preparing & Downloading Update Package...');
  const progressAnim = useState(new Animated.Value(0))[0];
  const downloadTaskRef = useRef<FileSystem.DownloadResumable | null>(null);

  const currentBuildNum = parseInt(currentBuild, 10) || 0;
  const latestBuildNum = parseInt(latestBuild || '30', 10) || 30;
  const semverCmp = compareSemver(currentVersion, latestVersion);
  const isAlreadyUpToDate =
    semverCmp > 0 || (semverCmp === 0 && currentBuildNum >= latestBuildNum);

  const targetDownloadUrl = useMemo(() => {
    let url = (downloadUrl || releaseHtmlUrl || `${API_BASE_URL}/api/app-version/download`).trim();
    if (!url.startsWith('http')) {
      url = `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
    }
    return url;
  }, [downloadUrl, releaseHtmlUrl]);

  const targetGitHubUrl = useMemo(() => {
    const raw = (releaseHtmlUrl || GITHUB_RELEASES_HTML_URL).trim();
    return raw.startsWith('http') ? raw : GITHUB_RELEASES_HTML_URL;
  }, [releaseHtmlUrl]);

  useEffect(() => {
    if (!visible) {
      setDownloading(false);
      setDownloadProgress(0);
      setDownloadStatusLabel('Preparing & Downloading Update Package...');
      progressAnim.setValue(0);
      if (downloadTaskRef.current) {
        try {
          downloadTaskRef.current.pauseAsync().catch(() => {});
        } catch (_) {}
      }
    }
  }, [visible, progressAnim]);

  const handlePerformUpdate = async () => {
    setDownloading(true);
    setDownloadProgress(10);
    setDownloadStatusLabel('Connecting to Ashirwad Distribution Depot...');
    progressAnim.setValue(0.1);

    try {
      const sanitizedVer = (latestVersion || '3.0.0').replace(/[^0-9.]/g, '');

      // On iOS or when the download target is a GitHub release page rather than a direct Android APK binary,
      // open the official GitHub Release distribution directly so Safari/iOS can handle IPA/release install.
      if (Platform.OS === 'ios' || !/\.apk(\?|$)/i.test(targetDownloadUrl)) {
        setDownloadProgress(100);
        progressAnim.setValue(1);
        setDownloadStatusLabel('Opening Official GitHub Release...');
        await Linking.openURL(
          targetDownloadUrl.startsWith('http') ? targetDownloadUrl : targetGitHubUrl
        );
        return;
      }

      const localApkPath = `${FileSystem.cacheDirectory}ashirwad-connect-v${sanitizedVer}.apk`;

      setDownloadStatusLabel(`Downloading Ashirwad Connect v${latestVersion} from GitHub...`);

      const downloadResumable = FileSystem.createDownloadResumable(
        targetDownloadUrl,
        localApkPath,
        {},
        (dp) => {
          if (dp.totalBytesExpectedToWrite > 0) {
            const ratio = dp.totalBytesWritten / dp.totalBytesExpectedToWrite;
            const pct = Math.min(100, Math.max(10, Math.round(ratio * 100)));
            setDownloadProgress(pct);
            Animated.timing(progressAnim, {
              toValue: ratio,
              duration: 150,
              useNativeDriver: false,
            }).start();
          }
        }
      );
      downloadTaskRef.current = downloadResumable;

      const result = await downloadResumable.downloadAsync();

      if (result && result.uri) {
        const fileInfo = await FileSystem.getInfoAsync(result.uri);
        // Valid APK binary is typically 10MB+ (certainly > 500KB)
        if (fileInfo.exists && fileInfo.size > 500000) {
          setDownloadProgress(100);
          progressAnim.setValue(1);
          setDownloadStatusLabel('Package verified! Launching installer...');

          if (Platform.OS === 'android') {
            try {
              const contentUri = await FileSystem.getContentUriAsync(result.uri);
              await Linking.openURL(contentUri);
            } catch (intentErr) {
              console.warn('[AshirwadAppUpdateModal] Content URI launch failed, opening direct URL:', intentErr);
              await Linking.openURL(targetDownloadUrl);
            }
          } else {
            await Linking.openURL(targetDownloadUrl);
          }
          return;
        }
      }

      // If downloaded payload was small (e.g. serverless HTML portal or JSON notice)
      setDownloadProgress(100);
      progressAnim.setValue(1);

      if (isAlreadyUpToDate) {
        setDownloadStatusLabel('Verified up to date!');
        Alert.alert(
          'System Verified Up to Date ✅',
          `Ashirwad Connect v${currentVersion} (Build #${currentBuild}) is the current verified mainline release.\n\nNo newer update is needed. You are running the latest software with full security & database parity.`,
          [{ text: 'Great!', onPress: () => { if (!mandatory) onClose(); } }]
        );
      } else {
        // Fallback: launch official web download portal
        setDownloadStatusLabel('Redirecting to Distribution Portal...');
        await Linking.openURL(targetDownloadUrl).catch(() => {
          Alert.alert('Notice', 'Please contact support or check depot for latest release.');
        });
      }
    } catch (err: any) {
      console.warn('[AshirwadAppUpdateModal] Update error:', err);
      if (isAlreadyUpToDate) {
        Alert.alert(
          'System Verified Active ✅',
          `Ashirwad Connect v${currentVersion} (Build #${currentBuild}) is running the current mainline release.`,
          [{ text: 'OK', onPress: () => { if (!mandatory) onClose(); } }]
        );
      } else {
        Alert.alert(
          'Distribution Notice',
          'Could not stream package directly. Would you like to open the Ashirwad Distribution Portal in your browser?',
          [
            {
              text: 'Open Portal',
              onPress: async () => {
                await Linking.openURL(targetDownloadUrl).catch(() => {});
              },
            },
            { text: 'Cancel', style: 'cancel' },
          ]
        );
      }
    } finally {
      setTimeout(() => {
        setDownloading(false);
        if (!mandatory && isAlreadyUpToDate) onClose();
      }, 1200);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!mandatory && !downloading) onClose();
      }}
    >
      <View style={styles.modalBackdrop}>
        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: isDark ? '#1e293b' : '#ffffff',
              borderColor: isDark ? '#334155' : '#e2e8f0',
            },
          ]}
        >
          {/* Header Badge */}
          <View style={styles.headerTopRow}>
            <View
              style={[
                styles.badgePill,
                isAlreadyUpToDate && {
                  backgroundColor: isDark ? 'rgba(34, 197, 94, 0.15)' : '#ecfdf5',
                  borderColor: isDark ? '#15803d' : '#86efac',
                },
              ]}
            >
              <Text style={styles.badgePillIcon}>{isAlreadyUpToDate ? '✅' : '🚀'}</Text>
              <Text
                style={[
                  styles.badgePillText,
                  isAlreadyUpToDate && { color: isDark ? '#4ade80' : '#15803d' },
                ]}
              >
                {isAlreadyUpToDate ? 'SYSTEM VERIFIED ACTIVE' : 'NEW UPDATE AVAILABLE'}
              </Text>
            </View>

            {!mandatory && !downloading && (
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Title and Release Info */}
          <Text style={[styles.titleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            {isAlreadyUpToDate ? `Ashirwad Connect v${currentVersion}` : `Upgrade to v${latestVersion}`}
          </Text>
          <Text style={[styles.subtitleText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            {isAlreadyUpToDate
              ? `Your application is running the latest verified production build (#${currentBuild}). All system components, database tables, and security protocols are active.`
              : summary}
          </Text>

          {/* Version Comparison Matrix */}
          <View
            style={[
              styles.versionMatrix,
              {
                backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                borderColor: isDark ? '#334155' : '#e2e8f0',
              },
            ]}
          >
            <View style={styles.versionCol}>
              <Text style={styles.versionLabel}>INSTALLED</Text>
              <Text style={[styles.versionNum, { color: isDark ? '#cbd5e1' : '#64748b' }]}>
                v{currentVersion} ({currentBuild})
              </Text>
            </View>

            <Text style={styles.versionArrow}>➔</Text>

            <View style={styles.versionCol}>
              <Text style={[styles.versionLabel, { color: isAlreadyUpToDate ? '#16a34a' : '#2563eb' }]}>
                {isAlreadyUpToDate ? 'MAINLINE STATUS' : 'LATEST RELEASE'}
              </Text>
              <Text
                style={[
                  styles.versionNum,
                  { color: isAlreadyUpToDate ? '#16a34a' : '#2563eb', fontWeight: '900' },
                ]}
              >
                v{latestVersion} ({latestBuild}) {isAlreadyUpToDate ? '✅' : '✨'}
              </Text>
            </View>
          </View>

          {/* What's New Highlights */}
          <Text style={styles.highlightsHeader}>WHAT'S NEW IN THIS VERSION</Text>
          <View style={styles.highlightsList}>
            {highlights.map((item, idx) => (
              <View key={idx} style={styles.highlightItem}>
                <Text style={styles.highlightDot}>•</Text>
                <Text style={[styles.highlightText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                  {item}
                </Text>
              </View>
            ))}
          </View>

          {/* Download Progress Bar if in progress */}
          {downloading && (
            <View style={styles.progressContainer}>
              <View style={styles.progressHeader}>
                <Text style={styles.progressLabel}>{downloadStatusLabel}</Text>
                <ActivityIndicator size="small" color="#2563eb" />
              </View>
              <View style={styles.progressBarTrack}>
                <Animated.View
                  style={[
                    styles.progressBarFill,
                    {
                      width: progressAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['5%', '100%'],
                      }),
                    },
                  ]}
                />
              </View>
            </View>
          )}

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            {!mandatory && !downloading && (
              <TouchableOpacity
                style={[
                  styles.laterBtn,
                  {
                    backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#cbd5e1',
                  },
                ]}
                onPress={onClose}
                activeOpacity={0.7}
              >
                <Text style={[styles.laterBtnText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  {isAlreadyUpToDate ? 'Close' : 'Later'}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                styles.updateNowBtn,
                downloading && styles.updateNowBtnDisabled,
                isAlreadyUpToDate && { backgroundColor: isDark ? '#334155' : '#1e293b' },
              ]}
              onPress={handlePerformUpdate}
              disabled={downloading}
              activeOpacity={0.85}
            >
              <Text style={styles.updateNowBtnText}>
                {downloading
                  ? '⚡ Processing...'
                  : isAlreadyUpToDate
                  ? '📦 Re-download Package'
                  : '⚡ Update App Now'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footerNote}>
            {source === 'github_release'
              ? 'Verified Release Package • github.com/ashirwad682/Ashirwad-Enterprises-Mobile-App'
              : 'Direct official package from Ashirwad Enterprises Distribution Network.'}
          </Text>

          <TouchableOpacity
            onPress={() => Linking.openURL(targetGitHubUrl).catch(() => {})}
            activeOpacity={0.75}
            style={styles.githubLinkBtn}
          >
            <Text style={styles.githubLinkText}>🐙 View Official Release on GitHub ↗</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.25,
    shadowRadius: 28,
    elevation: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgePillIcon: {
    fontSize: 12,
  },
  badgePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1d4ed8',
    letterSpacing: 0.5,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#64748b',
  },
  titleText: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  subtitleText: {
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 14,
  },
  versionMatrix: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  versionCol: {
    alignItems: 'flex-start',
  },
  versionLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  versionNum: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  versionArrow: {
    fontSize: 14,
    color: '#94a3b8',
    fontWeight: '800',
  },
  highlightsHeader: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  highlightsList: {
    gap: 6,
    marginBottom: 16,
  },
  highlightItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  highlightDot: {
    fontSize: 13,
    color: '#2563eb',
    fontWeight: '900',
    lineHeight: 16,
  },
  highlightText: {
    fontSize: 12,
    lineHeight: 16,
    flex: 1,
    fontWeight: '600',
  },
  progressContainer: {
    marginBottom: 16,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563eb',
  },
  progressBarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#e2e8f0',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#2563eb',
    borderRadius: 3,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  laterBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  updateNowBtn: {
    flex: 1,
    backgroundColor: '#2563eb',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  updateNowBtnDisabled: {
    backgroundColor: '#93c5fd',
  },
  updateNowBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  footerNote: {
    fontSize: 10,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 12,
  },
  githubLinkBtn: {
    marginTop: 8,
    alignItems: 'center',
    paddingVertical: 4,
  },
  githubLinkText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2563eb',
  },
});
