import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, StyleSheet, Dimensions } from 'react-native';
import { useTheme } from '@ashirwad/theme';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface FloatingParticleConfig {
  left: number;
  size: number;
  duration: number;
  delay: number;
  colorDark: string;
  colorLight: string;
  driftX: number;
}

const PARTICLES: FloatingParticleConfig[] = [
  { left: 0.1, size: 5, duration: 9500, delay: 0, colorDark: 'rgba(251, 146, 60, 0.55)', colorLight: 'rgba(234, 88, 12, 0.28)', driftX: 16 },
  { left: 0.24, size: 4, duration: 11200, delay: 1400, colorDark: 'rgba(96, 165, 250, 0.5)', colorLight: 'rgba(37, 99, 235, 0.22)', driftX: -14 },
  { left: 0.42, size: 6, duration: 10400, delay: 2600, colorDark: 'rgba(250, 204, 21, 0.45)', colorLight: 'rgba(217, 119, 6, 0.22)', driftX: 18 },
  { left: 0.58, size: 4, duration: 12000, delay: 800, colorDark: 'rgba(52, 211, 153, 0.45)', colorLight: 'rgba(5, 150, 105, 0.2)', driftX: -16 },
  { left: 0.72, size: 5, duration: 9800, delay: 3400, colorDark: 'rgba(251, 146, 60, 0.45)', colorLight: 'rgba(234, 88, 12, 0.22)', driftX: 12 },
  { left: 0.86, size: 4, duration: 11600, delay: 1900, colorDark: 'rgba(129, 140, 248, 0.5)', colorLight: 'rgba(79, 70, 229, 0.2)', driftX: -18 },
  { left: 0.34, size: 3.5, duration: 13000, delay: 4200, colorDark: 'rgba(255, 255, 255, 0.45)', colorLight: 'rgba(245, 158, 11, 0.28)', driftX: 10 },
  { left: 0.66, size: 3.5, duration: 12400, delay: 5000, colorDark: 'rgba(56, 189, 248, 0.45)', colorLight: 'rgba(2, 132, 199, 0.22)', driftX: -12 },
];

export const AnimatedAuthBackground: React.FC<{
  children?: React.ReactNode;
}> = ({ children }) => {
  const { isDark } = useTheme();

  // Ambient drifting aurora orbs
  const orb1 = useRef(new Animated.Value(0)).current;
  const orb2 = useRef(new Animated.Value(0)).current;
  const orb3 = useRef(new Animated.Value(0)).current;
  const orb4 = useRef(new Animated.Value(0)).current;

  // Rotating subtle orbital rings
  const ringRotateA = useRef(new Animated.Value(0)).current;
  const ringRotateB = useRef(new Animated.Value(0)).current;

  // Diagonal shimmer sweep
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  // Floating particles
  const particleAnims = useRef(PARTICLES.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const createOrbLoop = (val: Animated.Value, duration: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(val, {
            toValue: 1,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );

    const loops = [
      createOrbLoop(orb1, 7000),
      createOrbLoop(orb2, 9000),
      createOrbLoop(orb3, 10500),
      createOrbLoop(orb4, 8200),
      Animated.loop(
        Animated.timing(ringRotateA, {
          toValue: 1,
          duration: 32000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      ),
      Animated.loop(
        Animated.timing(ringRotateB, {
          toValue: 1,
          duration: 44000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      ),
      Animated.loop(
        Animated.sequence([
          Animated.delay(1500),
          Animated.timing(shimmerAnim, {
            toValue: 1,
            duration: 6500,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.delay(2500),
          Animated.timing(shimmerAnim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      ),
    ];

    const particleLoops = particleAnims.map((anim, i) => {
      const cfg = PARTICLES[i];
      return Animated.loop(
        Animated.sequence([
          Animated.delay(cfg.delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: cfg.duration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      );
    });

    loops.forEach((l) => l.start());
    particleLoops.forEach((l) => l.start());

    return () => {
      loops.forEach((l) => l.stop());
      particleLoops.forEach((l) => l.stop());
    };
  }, [orb1, orb2, orb3, orb4, ringRotateA, ringRotateB, shimmerAnim, particleAnims]);

  const spinA = ringRotateA.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const spinB = ringRotateB.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'],
  });

  const shimmerX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-SCREEN_WIDTH * 1.4, SCREEN_WIDTH * 1.4],
  });

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: isDark ? '#060b16' : '#f4efe6' },
      ]}
    >
      {/* ── Drifting Aurora Orbs ── */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orb,
          {
            top: -90,
            left: -80,
            width: 340,
            height: 340,
            borderRadius: 170,
            backgroundColor: isDark ? 'rgba(234, 88, 12, 0.24)' : 'rgba(251, 146, 60, 0.26)',
            transform: [
              { translateX: orb1.interpolate({ inputRange: [0, 1], outputRange: [0, 52] }) },
              { translateY: orb1.interpolate({ inputRange: [0, 1], outputRange: [0, 38] }) },
              { scale: orb1.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] }) },
            ],
          },
        ]}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.orb,
          {
            top: SCREEN_HEIGHT * 0.16,
            right: -120,
            width: 360,
            height: 360,
            borderRadius: 180,
            backgroundColor: isDark ? 'rgba(37, 99, 235, 0.26)' : 'rgba(56, 189, 248, 0.24)',
            transform: [
              { translateX: orb2.interpolate({ inputRange: [0, 1], outputRange: [0, -48] }) },
              { translateY: orb2.interpolate({ inputRange: [0, 1], outputRange: [0, 56] }) },
              { scale: orb2.interpolate({ inputRange: [0, 1], outputRange: [1.04, 0.92] }) },
            ],
          },
        ]}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.orb,
          {
            bottom: -100,
            left: -40,
            width: 380,
            height: 380,
            borderRadius: 190,
            backgroundColor: isDark ? 'rgba(16, 185, 129, 0.18)' : 'rgba(52, 211, 153, 0.2)',
            transform: [
              { translateX: orb3.interpolate({ inputRange: [0, 1], outputRange: [0, 62] }) },
              { translateY: orb3.interpolate({ inputRange: [0, 1], outputRange: [0, -44] }) },
              { scale: orb3.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.12] }) },
            ],
          },
        ]}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.orb,
          {
            bottom: SCREEN_HEIGHT * 0.28,
            left: SCREEN_WIDTH * 0.22,
            width: 240,
            height: 240,
            borderRadius: 120,
            backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(251, 191, 36, 0.2)',
            transform: [
              { translateX: orb4.interpolate({ inputRange: [0, 1], outputRange: [-28, 30] }) },
              { translateY: orb4.interpolate({ inputRange: [0, 1], outputRange: [24, -26] }) },
              { scale: orb4.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.15] }) },
            ],
          },
        ]}
      />

      {/* ── Subtle Rotating Orbital Geometry Behind Brand Crest ── */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbitalRing,
          {
            width: 380,
            height: 380,
            borderRadius: 190,
            top: -120,
            left: (SCREEN_WIDTH - 380) / 2,
            borderColor: isDark ? 'rgba(251, 191, 36, 0.11)' : 'rgba(217, 119, 6, 0.12)',
            transform: [{ rotate: spinA }],
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbitalRingDashed,
          {
            width: 290,
            height: 290,
            borderRadius: 145,
            top: -75,
            left: (SCREEN_WIDTH - 290) / 2,
            borderColor: isDark ? 'rgba(96, 165, 250, 0.13)' : 'rgba(37, 99, 235, 0.1)',
            transform: [{ rotate: spinB }],
          },
        ]}
      />

      {/* ── Subtle Diagonal Specular Light Sweep ── */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.shimmerBeam,
          {
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(255, 255, 255, 0.35)',
            transform: [{ translateX: shimmerX }, { rotate: '22deg' }],
          },
        ]}
      />

      {/* ── Rising Ambient Light Particles ── */}
      {PARTICLES.map((cfg, idx) => {
        const anim = particleAnims[idx];
        const translateY = anim.interpolate({
          inputRange: [0, 1],
          outputRange: [SCREEN_HEIGHT + 20, -40],
        });
        const translateX = anim.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [0, cfg.driftX, -cfg.driftX * 0.5],
        });
        const opacity = anim.interpolate({
          inputRange: [0, 0.12, 0.85, 1],
          outputRange: [0, 0.85, 0.8, 0],
        });
        return (
          <Animated.View
            key={`p-${idx}`}
            pointerEvents="none"
            style={[
              styles.particle,
              {
                left: SCREEN_WIDTH * cfg.left,
                width: cfg.size,
                height: cfg.size,
                borderRadius: cfg.size / 2,
                backgroundColor: isDark ? cfg.colorDark : cfg.colorLight,
                opacity,
                transform: [{ translateY }, { translateX }],
              },
            ]}
          />
        );
      })}

      {/* ── Soft Foreground Tint Veil for Crisp Readability ── */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: isDark ? 'rgba(6, 11, 22, 0.22)' : 'rgba(248, 244, 237, 0.24)',
          },
        ]}
      />

      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  orb: {
    position: 'absolute',
  },
  orbitalRing: {
    position: 'absolute',
    borderWidth: 1,
  },
  orbitalRingDashed: {
    position: 'absolute',
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  shimmerBeam: {
    position: 'absolute',
    top: -SCREEN_HEIGHT * 0.3,
    left: 0,
    width: 110,
    height: SCREEN_HEIGHT * 1.6,
  },
  particle: {
    position: 'absolute',
    top: 0,
  },
});
