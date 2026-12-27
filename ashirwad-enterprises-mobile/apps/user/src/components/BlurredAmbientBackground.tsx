import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Dimensions, Platform } from 'react-native';
import { useTheme } from '@ashirwad/theme';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface OrbProps {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  translateX: any;
  translateY: any;
  scale: any;
  shadowColor: string;
  shadowOpacity: number;
  coreColor: string;
  innerColor: string;
  midColor: string;
  midOuterColor: string;
  outerColor: string;
  maxDiameter?: number;
}

const DiffusedOrb: React.FC<OrbProps> = ({
  top,
  bottom,
  left,
  right,
  translateX,
  translateY,
  scale,
  shadowColor,
  shadowOpacity,
  coreColor,
  innerColor,
  midColor,
  midOuterColor,
  outerColor,
  maxDiameter = 480,
}) => {
  const d5 = maxDiameter;
  const d4 = Math.round(maxDiameter * 0.8);
  const d3 = Math.round(maxDiameter * 0.6);
  const d2 = Math.round(maxDiameter * 0.4);
  const d1 = Math.round(maxDiameter * 0.22);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.orbWrapper,
        {
          width: d5,
          height: d5,
          top,
          bottom,
          left,
          right,
          transform: [{ translateX }, { translateY }, { scale }],
          // iOS Hardware Gaussian shadow blur
          shadowColor,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity,
          shadowRadius: Platform.OS === 'ios' ? 85 : 0,
        },
      ]}
    >
      {/* Concentric radial diffusion layers: Gaussian approximation with soft exponential alpha falloff */}
      {/* Layer 5: Ultrawide ambient mist */}
      <View
        style={[
          styles.featherLayer,
          {
            width: d5,
            height: d5,
            borderRadius: d5 / 2,
            backgroundColor: outerColor,
          },
        ]}
      />
      {/* Layer 4: Wide diffusion field */}
      <View
        style={[
          styles.featherLayer,
          {
            width: d4,
            height: d4,
            borderRadius: d4 / 2,
            backgroundColor: midOuterColor,
          },
        ]}
      />
      {/* Layer 3: Soft ambient glow */}
      <View
        style={[
          styles.featherLayer,
          {
            width: d3,
            height: d3,
            borderRadius: d3 / 2,
            backgroundColor: midColor,
          },
        ]}
      />
      {/* Layer 2: Inner luminous bloom */}
      <View
        style={[
          styles.featherLayer,
          {
            width: d2,
            height: d2,
            borderRadius: d2 / 2,
            backgroundColor: innerColor,
          },
        ]}
      />
      {/* Layer 1: Radiant core */}
      <View
        style={[
          styles.featherLayer,
          {
            width: d1,
            height: d1,
            borderRadius: d1 / 2,
            backgroundColor: coreColor,
          },
        ]}
      />
    </Animated.View>
  );
};

export const BlurredAmbientBackground: React.FC = () => {
  const { isDark } = useTheme();

  const orb1Anim = useRef(new Animated.Value(0)).current;
  const orb2Anim = useRef(new Animated.Value(0)).current;
  const orb3Anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loopFloat = (val: any, duration: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.timing(val, {
            toValue: 1,
            duration,
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration,
            useNativeDriver: true,
          }),
        ])
      );
    };

    const float1 = loopFloat(orb1Anim, 9500);
    const float2 = loopFloat(orb2Anim, 11500);
    const float3 = loopFloat(orb3Anim, 13500);

    float1.start();
    float2.start();
    float3.start();

    return () => {
      float1.stop();
      float2.stop();
      float3.stop();
    };
  }, [orb1Anim, orb2Anim, orb3Anim]);

  const orb1TranslateX = orb1Anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 36, -20],
  });
  const orb1TranslateY = orb1Anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, -32, 22],
  });
  const orb1Scale = orb1Anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.12, 0.94],
  });

  const orb2TranslateX = orb2Anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, -38, 26],
  });
  const orb2TranslateY = orb2Anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 34, -26],
  });
  const orb2Scale = orb2Anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.92, 1.1],
  });

  const orb3TranslateX = orb3Anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 28, -32],
  });
  const orb3TranslateY = orb3Anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, -30, 24],
  });
  const orb3Scale = orb3Anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.08, 0.95],
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
      {/* ── 1. Sunlit Warm Amber / Champagne Bloom (Positioned below status bar so top stays crisp clean) ── */}
      <DiffusedOrb
        top={70}
        left={-90}
        translateX={orb1TranslateX}
        translateY={orb1TranslateY}
        scale={orb1Scale}
        maxDiameter={500}
        shadowColor={isDark ? '#f59e0b' : '#ea580c'}
        shadowOpacity={isDark ? 0.45 : 0.4}
        coreColor={isDark ? 'rgba(245, 158, 11, 0.28)' : 'rgba(251, 146, 60, 0.26)'}
        innerColor={isDark ? 'rgba(245, 158, 11, 0.18)' : 'rgba(254, 215, 170, 0.22)'}
        midColor={isDark ? 'rgba(245, 158, 11, 0.11)' : 'rgba(254, 215, 170, 0.15)'}
        midOuterColor={isDark ? 'rgba(245, 158, 11, 0.06)' : 'rgba(254, 215, 170, 0.08)'}
        outerColor={isDark ? 'rgba(245, 158, 11, 0.02)' : 'rgba(254, 215, 170, 0.03)'}
      />

      {/* ── 2. Azure Sky Crystal Blue Bloom (Middle-Right) ── */}
      <DiffusedOrb
        top={240}
        right={-100}
        translateX={orb2TranslateX}
        translateY={orb2TranslateY}
        scale={orb2Scale}
        maxDiameter={480}
        shadowColor={isDark ? '#38bdf8' : '#0284c7'}
        shadowOpacity={isDark ? 0.45 : 0.38}
        coreColor={isDark ? 'rgba(56, 189, 248, 0.24)' : 'rgba(56, 189, 248, 0.22)'}
        innerColor={isDark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(186, 230, 253, 0.20)'}
        midColor={isDark ? 'rgba(56, 189, 248, 0.10)' : 'rgba(186, 230, 253, 0.13)'}
        midOuterColor={isDark ? 'rgba(56, 189, 248, 0.05)' : 'rgba(186, 230, 253, 0.07)'}
        outerColor={isDark ? 'rgba(56, 189, 248, 0.02)' : 'rgba(186, 230, 253, 0.025)'}
      />

      {/* ── 3. Pastel Rose / Soft Peach Bloom (Lower-Left) ── */}
      <DiffusedOrb
        top={600}
        left={-100}
        translateX={orb3TranslateX}
        translateY={orb3TranslateY}
        scale={orb3Scale}
        maxDiameter={520}
        shadowColor={isDark ? '#c084fc' : '#f43f5e'}
        shadowOpacity={isDark ? 0.35 : 0.32}
        coreColor={isDark ? 'rgba(168, 85, 247, 0.20)' : 'rgba(244, 114, 182, 0.22)'}
        innerColor={isDark ? 'rgba(168, 85, 247, 0.13)' : 'rgba(254, 205, 211, 0.18)'}
        midColor={isDark ? 'rgba(168, 85, 247, 0.08)' : 'rgba(254, 205, 211, 0.11)'}
        midOuterColor={isDark ? 'rgba(168, 85, 247, 0.04)' : 'rgba(254, 205, 211, 0.06)'}
        outerColor={isDark ? 'rgba(168, 85, 247, 0.015)' : 'rgba(254, 205, 211, 0.02)'}
      />

      {/* ── 4. Full-Screen Frosted Glass Diffuser Veil ── */}
      {/* Glazes over the orbs cleanly while keeping the top status bar area crisp and colorless */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: isDark
              ? 'rgba(11, 17, 32, 0.55)'
              : 'rgba(255, 255, 255, 0.65)',
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  orbWrapper: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featherLayer: {
    position: 'absolute',
  },
});
