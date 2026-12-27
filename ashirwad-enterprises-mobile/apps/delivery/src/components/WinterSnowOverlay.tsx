import React, { useEffect, useMemo, useRef } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Dimensions,
  Easing,
  AppState,
} from 'react-native';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

interface FlakeSpec {
  id: number;
  x: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
  isStar: boolean;
}

const FLAKE_COUNT = 18;

/**
 * Lightweight, 60 FPS native-driver Winter Snowfall overlay.
 * - Uses `pointerEvents="none"` so touches/scrolls pass straight through.
 * - Pauses automatically when the app goes to background.
 * - Subtle stored snow frost rim rests gently at the top corners.
 */
export const WinterSnowOverlay: React.FC<{ active: boolean }> = ({ active }) => {
  const flakes = useMemo<FlakeSpec[]>(() => {
    const out: FlakeSpec[] = [];
    for (let i = 0; i < FLAKE_COUNT; i++) {
      // Deterministic pseudo-random layout for silky consistency
      const seed = (i * 2654435761) >>> 0;
      const r1 = (seed % 1000) / 1000;
      const r2 = ((seed >>> 10) % 1000) / 1000;
      const r3 = ((seed >>> 20) % 1000) / 1000;
      out.push({
        id: i,
        x: Math.round(r1 * (SCREEN_W - 18)) + 6,
        size: 5 + Math.round(r2 * 7), // 5..12px delicate flakes
        duration: 7000 + Math.round(r3 * 6500), // 7..13.5s calm drift
        delay: Math.round((i / FLAKE_COUNT) * 6500),
        drift: (i % 2 === 0 ? 1 : -1) * (12 + Math.round(r2 * 18)),
        opacity: 0.35 + r3 * 0.42, // subtle, never interferes with reading
        isStar: i % 4 === 0,
      });
    }
    return out;
  }, []);

  if (!active) return null;

  return (
    <View style={styles.container} pointerEvents="none">
      {/* Subtle stored snow frost mounds nestled gently in top-left & top-right corners */}
      <View style={styles.frostTopLeft} />
      <View style={styles.frostTopRight} />

      {flakes.map((flake) => (
        <SnowFlake key={flake.id} spec={flake} />
      ))}
    </View>
  );
};

const SnowFlake: React.FC<{ spec: FlakeSpec }> = ({ spec }) => {
  const progress = useRef(new Animated.Value(0)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const startLoop = () => {
      progress.setValue(0);
      const loop = Animated.loop(
        Animated.sequence([
          Animated.delay(spec.delay),
          Animated.timing(progress, {
            toValue: 1,
            duration: spec.duration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ])
      );
      animRef.current = loop;
      loop.start();
    };

    startLoop();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        startLoop();
      } else {
        animRef.current?.stop();
      }
    });

    return () => {
      animRef.current?.stop();
      sub.remove();
    };
  }, [progress, spec.delay, spec.duration]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-24, SCREEN_H + 24],
  });

  const translateX = progress.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, spec.drift, 0, -spec.drift * 0.7, spec.drift * 0.3],
  });

  const opacity = progress.interpolate({
    inputRange: [0, 0.08, 0.85, 1],
    outputRange: [0, spec.opacity, spec.opacity, 0],
  });

  return (
    <Animated.View
      style={[
        styles.flake,
        {
          left: spec.x,
          width: spec.size,
          height: spec.size,
          borderRadius: spec.size / 2,
          opacity,
          transform: [{ translateY }, { translateX }],
          backgroundColor: spec.isStar ? '#FFFFFF' : '#E0F2FE',
          borderWidth: spec.isStar ? 1 : 0,
          borderColor: 'rgba(186, 230, 253, 0.85)',
        },
      ]}
    />
  );
};

/**
 * Stored snow accumulation cap designed to rest neatly on top of the floating tab bar.
 */
export const StoredSnowCap: React.FC<{ visible: boolean }> = ({ visible }) => {
  if (!visible) return null;
  return (
    <View style={styles.snowCapRow} pointerEvents="none">
      <View style={[styles.snowPuff, { width: 42, height: 10, left: 16 }]} />
      <View style={[styles.snowPuff, { width: 28, height: 8, left: 50 }]} />
      <View style={[styles.snowPuff, { width: 52, height: 11, left: '42%' }]} />
      <View style={[styles.snowPuff, { width: 38, height: 9, right: 20 }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
    overflow: 'hidden',
  },
  flake: {
    position: 'absolute',
    top: 0,
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 3,
  },
  frostTopLeft: {
    position: 'absolute',
    top: -12,
    left: -14,
    width: 96,
    height: 30,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  frostTopRight: {
    position: 'absolute',
    top: -10,
    right: -14,
    width: 82,
    height: 28,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
  snowCapRow: {
    position: 'absolute',
    top: -5,
    left: 0,
    right: 0,
    height: 12,
    zIndex: 5,
  },
  snowPuff: {
    position: 'absolute',
    top: 0,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 0.6,
    borderColor: 'rgba(186, 230, 253, 0.75)',
  },
});
