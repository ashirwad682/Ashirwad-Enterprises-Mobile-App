import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Dimensions,
  Platform,
  SafeAreaView,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { pushNotificationService, PushNotification } from '../services/PushNotificationService';

const { width } = Dimensions.get('window');

export const MobilePushBanner: React.FC<{ onNavigate?: (screen: string, params?: any) => void }> = ({
  onNavigate,
}) => {
  const { isDark } = useTheme();
  const [currentNotif, setCurrentNotif] = useState<PushNotification | null>(null);
  const translateY = useRef(new Animated.Value(-150)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimerRef = useRef<any>(null);

  useEffect(() => {
    const unsubscribe = pushNotificationService.subscribe((notif) => {
      // Clear previous timer if any
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }

      setCurrentNotif(notif);

      // Slide down animation
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          tension: 80,
          friction: 9,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      // Auto dismiss after 4.5 seconds
      hideTimerRef.current = setTimeout(() => {
        dismissBanner();
      }, 4500);
    });

    return () => {
      unsubscribe();
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  const dismissBanner = () => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -150,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setCurrentNotif(null);
    });
  };

  if (!currentNotif) return null;

  const handlePress = () => {
    dismissBanner();
    if (currentNotif.data?.screen && onNavigate) {
      onNavigate(currentNotif.data.screen, currentNotif.data);
    }
  };

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case 'order':
        return { icon: '📦', label: 'Order Update' };
      case 'delivery':
        return { icon: '🚚', label: 'Live Dispatch' };
      case 'wallet':
        return { icon: '🪙', label: 'Wallet & Pay' };
      case 'promo':
        return { icon: '🔥', label: 'Wholesale Deal' };
      case 'payment':
        return { icon: '💳', label: 'Payment' };
      case 'announcement':
        return { icon: '📢', label: 'Announcement' };
      case 'inventory':
        return { icon: '📊', label: 'Inventory' };
      default:
        return { icon: '🛡️', label: 'Security' };
    }
  };

  const badge = getCategoryBadge(currentNotif.category);

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateY }],
          opacity,
        },
      ]}
    >
      <TouchableOpacity
        style={[
          styles.bannerCard,
          isDark ? styles.bannerCardDark : styles.bannerCardLight,
        ]}
        activeOpacity={0.92}
        onPress={handlePress}
      >
        {/* Banner Header: App Name & Timestamp */}
        <View style={styles.headerRow}>
          <View style={styles.appIdentity}>
            <View style={[styles.miniLogo, isDark ? styles.miniLogoDark : styles.miniLogoLight]}>
              <Text style={{ fontSize: 11, color: isDark ? '#fbbf24' : '#ea580c' }}>✨</Text>
            </View>
            <Text style={[styles.appName, isDark ? styles.appNameDark : styles.appNameLight]}>
              ASHIRWAD ENTERPRISES
            </Text>
            <Text style={[styles.bulletDot, isDark ? styles.bulletDotDark : styles.bulletDotLight]}>•</Text>
            <Text style={[styles.timeNow, isDark ? styles.timeNowDark : styles.timeNowLight]}>now</Text>
          </View>

          <TouchableOpacity
            style={styles.closeBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={(e) => {
              e.stopPropagation();
              dismissBanner();
            }}
          >
            <Text style={[styles.closeText, isDark ? styles.closeTextDark : styles.closeTextLight]}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Banner Content */}
        <View style={styles.bodyRow}>
          <View style={[styles.iconCircle, isDark ? styles.iconCircleDark : styles.iconCircleLight]}>
            <Text style={{ fontSize: 20 }}>{badge.icon}</Text>
          </View>

          <View style={styles.textColumn}>
            <Text
              style={[styles.titleText, isDark ? styles.titleTextDark : styles.titleTextLight]}
              numberOfLines={1}
            >
              {currentNotif.title}
            </Text>
            <Text
              style={[styles.messageText, isDark ? styles.messageTextDark : styles.messageTextLight]}
              numberOfLines={2}
            >
              {currentNotif.body}
            </Text>
          </View>

          <View style={styles.arrowColumn}>
            <Text style={[styles.arrowText, isDark ? styles.arrowTextDark : styles.arrowTextLight]}>›</Text>
          </View>
        </View>

        {/* Drag Indicator Bar */}
        <View style={[styles.dragBar, isDark ? styles.dragBarDark : styles.dragBarLight]} />
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 46 : 22,
    left: 12,
    right: 12,
    zIndex: 99999,
    alignItems: 'center',
  },
  bannerCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1.5,
    paddingTop: 11,
    paddingBottom: 8,
    paddingHorizontal: 15,
  },
  bannerCardLight: {
    backgroundColor: '#ffffff',
    borderColor: '#fed7aa',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
  bannerCardDark: {
    backgroundColor: '#0c1322f5',
    borderColor: 'rgba(214, 184, 128, 0.45)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  appIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniLogo: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniLogoLight: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  miniLogoDark: {
    backgroundColor: '#1e293b',
  },
  appName: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  appNameLight: {
    color: '#c2410c',
  },
  appNameDark: {
    color: '#d6b880',
  },
  bulletDot: {
    fontSize: 10,
  },
  bulletDotLight: {
    color: '#cbd5e1',
  },
  bulletDotDark: {
    color: '#64748b',
  },
  timeNow: {
    fontSize: 10,
    fontWeight: '600',
  },
  timeNowLight: {
    color: '#64748b',
  },
  timeNowDark: {
    color: '#94a3b8',
  },
  closeBtn: {
    padding: 4,
  },
  closeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  closeTextLight: {
    color: '#94a3b8',
  },
  closeTextDark: {
    color: '#94a3b8',
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconCircleLight: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  iconCircleDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  textColumn: {
    flex: 1,
  },
  titleText: {
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  titleTextLight: {
    color: '#0f172a',
  },
  titleTextDark: {
    color: '#ffffff',
  },
  messageText: {
    fontSize: 12,
    lineHeight: 16.5,
    fontWeight: '500',
  },
  messageTextLight: {
    color: '#475569',
  },
  messageTextDark: {
    color: '#cbd5e1',
  },
  arrowColumn: {
    paddingLeft: 4,
  },
  arrowText: {
    fontSize: 20,
    fontWeight: '800',
  },
  arrowTextLight: {
    color: '#ea580c',
  },
  arrowTextDark: {
    color: '#d6b880',
  },
  dragBar: {
    width: 36,
    height: 3,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 7,
  },
  dragBarLight: {
    backgroundColor: '#e2e8f0',
  },
  dragBarDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
});
