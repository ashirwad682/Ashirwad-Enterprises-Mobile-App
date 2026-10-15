import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
  Platform,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';

const Easing = (Animated as any).Easing || {
  inOut: (fn: any) => fn,
  quad: (t: number) => t * t,
  linear: (t: number) => t,
  sin: (t: number) => t,
  cubic: (t: number) => t * t * t,
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const TELEMETRY_MESSAGES = [
  'Loading your wholesale workspace…',
  'Synchronizing wholesale B2B catalog…',
  'Verifying distributor partner credentials…',
  'Establishing secure high-speed link…',
  'Workspace ready ✓',
];

interface Ashirwad3DLoaderProps {
  message?: string;
  subMessage?: string;
  fullscreen?: boolean;
}

export const Ashirwad3DLoader: React.FC<Ashirwad3DLoaderProps> = ({
  message,
  subMessage = 'AUTHORIZED DISTRIBUTOR PARTNER',
  fullscreen = true,
}) => {
  const { theme, isDark } = useTheme();
  const [telemetryIdx, setTelemetryIdx] = useState(0);

  // Levitation physics animation
  const floatAnim = useRef(new Animated.Value(0)).current;
  // Gyroscopic orbital ring 1 rotation
  const rotateAnim1 = useRef(new Animated.Value(0)).current;
  // Gyroscopic orbital ring 2 rotation
  const rotateAnim2 = useRef(new Animated.Value(0)).current;
  // Pulsing divine aura
  const pulseAnim = useRef(new Animated.Value(0)).current;
  // Shimmering progress bar
  const progressAnim = useRef(new Animated.Value(0)).current;

  // Cycle telemetry messages
  useEffect(() => {
    if (message) return;
    const interval = setInterval(() => {
      setTelemetryIdx((prev) => (prev + 1) % TELEMETRY_MESSAGES.length);
    }, 650);
    return () => clearInterval(interval);
  }, [message]);

  useEffect(() => {
    // 1. Floating levitation loop
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -12,
          duration: 2200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // 2. Gyroscopic orbital ring 1 (clockwise)
    Animated.loop(
      Animated.timing(rotateAnim1, {
        toValue: 1,
        duration: 9000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // 3. Gyroscopic orbital ring 2 (counter-clockwise)
    Animated.loop(
      Animated.timing(rotateAnim2, {
        toValue: 1,
        duration: 6500,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // 4. Pulsing aura
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // 5. Progress bar loop
    Animated.loop(
      Animated.sequence([
        Animated.timing(progressAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(progressAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const spin1 = rotateAnim1.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const spin2 = rotateAnim2.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'],
  });

  const tiltX = floatAnim.interpolate({
    inputRange: [-12, 0],
    outputRange: ['10deg', '3deg'],
  });

  const tiltY = floatAnim.interpolate({
    inputRange: [-12, 0],
    outputRange: ['-6deg', '6deg'],
  });

  const auraScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1.15],
  });

  const auraOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.75],
  });

  const shadowScale = floatAnim.interpolate({
    inputRange: [-12, 0],
    outputRange: [0.85, 1],
  });

  const shadowOpacity = floatAnim.interpolate({
    inputRange: [-12, 0],
    outputRange: [0.15, 0.3],
  });

  const progressTranslate = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-140, 140],
  });

  return (
    <View style={[styles.container, fullscreen && styles.fullscreen, { backgroundColor: isDark ? '#0f172a' : '#ffffff' }]}>
      {/* Divine Background Glow Bloom */}
      <Animated.View
        style={[
          styles.glowAura,
          {
            transform: [{ scale: auraScale }],
            opacity: auraOpacity,
          },
        ]}
      />

      {/* Floating 3D Seal Assembly with 3D gyroscopic tilt */}
      <Animated.View
        style={[
          styles.stage,
          {
            transform: [
              { translateY: floatAnim },
              { rotateX: tiltX },
              { rotateY: tiltY },
            ],
          },
        ]}
      >
        {/* Orbital Gyroscopic Ring 1 (Gold/Amber dashed) */}
        <Animated.View
          style={[
            styles.orbitalRing1,
            {
              transform: [{ rotate: spin1 }],
            },
          ]}
        />

        {/* Orbital Gyroscopic Ring 2 (Navy/Sky Blue solid) */}
        <Animated.View
          style={[
            styles.orbitalRing2,
            {
              transform: [{ rotate: spin2 }],
            },
          ]}
        />

        {/* Floating Energy Beacon (Amber) */}
        <Animated.View style={[styles.energyBeacon1, { opacity: auraOpacity }]} />

        {/* Floating Energy Beacon (Crimson) */}
        <Animated.View style={[styles.energyBeacon2, { opacity: auraOpacity }]} />

        {/* Master Scalloped Seal Medal */}
        <View style={styles.sealMedal}>
          {/* 24 Scalloped Outer Rim Petals */}
          {Array.from({ length: 24 }).map((_, i) => {
            const angle = (i * 360) / 24;
            const rad = (angle * Math.PI) / 180;
            const petalX = 73 + 70 * Math.cos(rad) - 9;
            const petalY = 73 + 70 * Math.sin(rad) - 9;
            return (
              <View
                key={i}
                style={[
                  styles.scallopPetal,
                  {
                    left: petalX,
                    top: petalY,
                  },
                ]}
              />
            );
          })}

          {/* Inner Golden Ring */}
          <View style={styles.sealInnerGoldRing}>
            {/* Inner Crimson Ring */}
            <View style={styles.sealInnerCrimsonRing}>
              {/* Top Arched Title */}
              <Text style={styles.sealTopText}>ASHIRWAD ENTERPRISES</Text>

              {/* Central Hexagonal Crimson Banner */}
              <View style={styles.sealBannerOuter}>
                <View style={styles.sealBannerInner}>
                  <Text style={styles.sealBannerText}>ASHIRWAD</Text>
                </View>
              </View>

              {/* Lower Subtitle */}
              <Text style={styles.sealBottomText}>ENTERPRISES</Text>
            </View>
          </View>
        </View>
      </Animated.View>

      {/* Realistic Floor Depth Shadow */}
      <Animated.View
        style={[
          styles.floorShadow,
          {
            transform: [{ scaleX: shadowScale }],
            opacity: shadowOpacity,
          },
        ]}
      />

      {/* Brand Text & Live Status Message */}
      <View style={styles.infoBlock}>
        <Text style={styles.brandTitle}>ASHIRWAD ENTERPRISES</Text>
        <Text style={[styles.subTitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>{subMessage}</Text>

        <View style={styles.statusRow}>
          <View style={styles.statusDot} />
          <Text style={[styles.messageText, { color: isDark ? '#f1f5f9' : '#1e293b' }]}>
            {message || TELEMETRY_MESSAGES[telemetryIdx]}
          </Text>
        </View>

        {/* High-Tech Shimmering Progress Bar */}
        <View style={[styles.progressBarTrack, { backgroundColor: isDark ? '#334155' : '#e2e8f0' }]}>
          <Animated.View
            style={[
              styles.progressBarFill,
              {
                transform: [{ translateX: progressTranslate }],
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  fullscreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#f8fafc',
    zIndex: 99999,
  },
  glowAura: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
  },
  stage: {
    width: 180,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  orbitalRing1: {
    position: 'absolute',
    width: 195,
    height: 195,
    borderRadius: 97.5,
    borderWidth: 2,
    borderColor: 'rgba(245, 158, 11, 0.65)',
  },
  orbitalRing2: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 2,
    borderColor: 'rgba(2, 132, 199, 0.45)',
    borderTopColor: '#38bdf8',
    borderBottomColor: '#0284c7',
  },
  energyBeacon1: {
    position: 'absolute',
    top: 10,
    right: 16,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#fbbf24',
    shadowColor: '#fbbf24',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  energyBeacon2: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#ef4444',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  scallopPetal: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    zIndex: -1,
  },
  sealMedal: {
    width: 146,
    height: 146,
    borderRadius: 73,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sealInnerGoldRing: {
    width: 136,
    height: 136,
    borderRadius: 68,
    borderWidth: 2,
    borderColor: '#fbbf24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealInnerCrimsonRing: {
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 2,
    borderColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  sealTopText: {
    fontSize: 7.5,
    fontWeight: '900',
    color: '#0369a1',
    letterSpacing: 1,
    textAlign: 'center',
  },
  sealBannerOuter: {
    width: '100%',
    backgroundColor: '#f59e0b',
    paddingVertical: 1.5,
    paddingHorizontal: 4,
    shadowColor: '#b91c1c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  sealBannerInner: {
    backgroundColor: '#dc2626',
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealBannerText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  sealBottomText: {
    fontSize: 8,
    fontWeight: '900',
    color: '#dc2626',
    letterSpacing: 2,
    textAlign: 'center',
  },
  floorShadow: {
    width: 120,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#0f172a',
    marginTop: 10,
  },
  infoBlock: {
    marginTop: 22,
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#b91c1c',
    letterSpacing: 1.2,
  },
  subTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 1,
    marginTop: 3,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#dc2626',
  },
  messageText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1e293b',
  },
  progressBarTrack: {
    width: 180,
    height: 4,
    backgroundColor: '#e2e8f0',
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 14,
  },
  progressBarFill: {
    width: 80,
    height: '100%',
    backgroundColor: '#dc2626',
    borderRadius: 2,
  },
});
