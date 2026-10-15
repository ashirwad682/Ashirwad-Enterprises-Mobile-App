import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Image,
} from 'react-native';

interface AshirwadChatbotLauncherProps {
  onPress: () => void;
  hasUnread?: boolean;
}

export const AshirwadChatbotLauncher: React.FC<AshirwadChatbotLauncherProps> = ({
  onPress,
  hasUnread = false,
}) => {
  // Continuous rotation for the multi-color aura ring
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // 360 degree continuous rotation
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 4000,
        useNativeDriver: true,
      })
    ).start();

    // Subtle gentle breathing pulse on the online green dot
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.35,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.92,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 4,
      useNativeDriver: true,
    }).start();
  };

  return (
    <View style={styles.container} pointerEvents="box-none">
      {/* 1. Status Pill Badge: "🟢 Ashirwad AI Assistant • Online" */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        style={styles.pillBadge}
      >
        <Animated.View
          style={[
            styles.greenDot,
            { transform: [{ scale: pulseAnim }] },
          ]}
        />
        <Text style={styles.pillText}>Ashirwad AI Chatbot 24/7 • Online</Text>
      </TouchableOpacity>

      {/* 2. Floating Circular Medallion with Rotating Gradient Aura Ring */}
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <TouchableOpacity
          activeOpacity={0.9}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={onPress}
          style={styles.buttonWrapper}
          accessibilityLabel="Open Ashirwad AI Assistant"
        >
          {/* Animated Rotating Multi-Color Aura Ring */}
          <Animated.View
            style={[
              styles.auraRing,
              { transform: [{ rotate: spin }] },
            ]}
          >
            <View style={styles.auraSegmentOrange} />
            <View style={styles.auraSegmentAmber} />
            <View style={styles.auraSegmentCrimson} />
            <View style={styles.auraSegmentGold} />
          </Animated.View>

          {/* Central Circular Seal Medallion */}
          <View style={styles.innerMedallion}>
            <Image
              source={require('../../assets/ashirwad_logo_icon.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />

            {/* Red Unread Notification Badge */}
            {hasUnread && <View style={styles.unreadDot} />}
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 124,
    right: 16,
    alignItems: 'flex-end',
    gap: 6,
    zIndex: 90,
  },
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  greenDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#22c55e',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.2,
  },
  buttonWrapper: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  auraRing: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
    overflow: 'hidden',
  },
  auraSegmentOrange: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '50%',
    backgroundColor: '#f97316',
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    opacity: 0.9,
  },
  auraSegmentAmber: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: '100%',
    height: '50%',
    backgroundColor: '#c2410c',
    borderBottomLeftRadius: 27,
    borderBottomRightRadius: 27,
    opacity: 0.9,
  },
  auraSegmentCrimson: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: '50%',
    height: '100%',
    backgroundColor: '#ea580c',
    opacity: 0.8,
  },
  auraSegmentGold: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: '50%',
    height: '100%',
    backgroundColor: '#d97706',
    opacity: 0.8,
  },
  innerMedallion: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 6,
    overflow: 'hidden',
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  unreadDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#ef4444',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
});
