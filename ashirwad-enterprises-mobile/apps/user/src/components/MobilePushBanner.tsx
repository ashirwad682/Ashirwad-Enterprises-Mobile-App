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
import { pushNotificationService, PushNotification } from '../services/PushNotificationService';

const { width } = Dimensions.get('window');

export const MobilePushBanner: React.FC<{ onNavigate?: (screen: string, params?: any) => void }> = ({
  onNavigate,
}) => {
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
        style={styles.bannerCard}
        activeOpacity={0.92}
        onPress={handlePress}
      >
        {/* Banner Header: App Name & Timestamp */}
        <View style={styles.headerRow}>
          <View style={styles.appIdentity}>
            <View style={styles.miniLogo}>
              <Text style={{ fontSize: 11, color: '#fbbf24' }}>✨</Text>
            </View>
            <Text style={styles.appName}>ASHIRWAD ENTERPRISES</Text>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.timeNow}>now</Text>
          </View>

          <TouchableOpacity
            style={styles.closeBtn}
            onPress={(e) => {
              e.stopPropagation();
              dismissBanner();
            }}
          >
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Banner Content */}
        <View style={styles.bodyRow}>
          <View style={styles.iconCircle}>
            <Text style={{ fontSize: 20 }}>{badge.icon}</Text>
          </View>

          <View style={styles.textColumn}>
            <Text style={styles.titleText} numberOfLines={1}>
              {currentNotif.title}
            </Text>
            <Text style={styles.messageText} numberOfLines={2}>
              {currentNotif.body}
            </Text>
          </View>

          <View style={styles.arrowColumn}>
            <Text style={styles.arrowText}>›</Text>
          </View>
        </View>

        {/* Drag Indicator Bar */}
        <View style={styles.dragBar} />
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 44 : 20,
    left: 12,
    right: 12,
    zIndex: 99999,
    alignItems: 'center',
  },
  bannerCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#0c1322f5',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(214, 184, 128, 0.45)',
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 14,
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
    marginBottom: 6,
  },
  appIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniLogo: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  appName: {
    color: '#d6b880',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  bulletDot: {
    color: '#64748b',
    fontSize: 10,
  },
  timeNow: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '500',
  },
  closeBtn: {
    padding: 4,
  },
  closeText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700',
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  textColumn: {
    flex: 1,
  },
  titleText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  messageText: {
    color: '#cbd5e1',
    fontSize: 12,
    lineHeight: 16,
  },
  arrowColumn: {
    paddingLeft: 4,
  },
  arrowText: {
    color: '#d6b880',
    fontSize: 20,
    fontWeight: '800',
  },
  dragBar: {
    width: 36,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 6,
  },
});
