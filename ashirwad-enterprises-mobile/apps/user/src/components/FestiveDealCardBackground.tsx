import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, StyleSheet } from 'react-native';
import { DealCardFestivalTheme } from '@ashirwad/utils';

export interface FestiveDealCardBackgroundProps {
  theme: DealCardFestivalTheme | null;
}

const STRING_BULB_POSITIONS = ['6%', '18%', '30%', '42%', '54%', '66%', '78%', '90%'] as const;

const STARBURST_RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

const FireworkBurst: React.FC<{
  color: string;
  secondaryColor: string;
  top: string | number;
  left?: string | number;
  right?: string | number;
  size: number;
  delayMs: number;
}> = ({ color, secondaryColor, top, left, right, size, delayMs }) => {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delayMs),
        Animated.timing(anim, {
          toValue: 1,
          duration: 2100,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(anim, {
          toValue: 0,
          duration: 100,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [anim, delayMs]);

  const scale = anim.interpolate({
    inputRange: [0, 0.2, 0.85, 1],
    outputRange: [0.15, 0.72, 1.28, 1.4],
  });
  const opacity = anim.interpolate({
    inputRange: [0, 0.15, 0.65, 1],
    outputRange: [0, 0.95, 0.55, 0],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.burstContainer,
        {
          top: top as any,
          left: left as any,
          right: right as any,
          width: size,
          height: size,
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      {/* Glowing radial core */}
      <View
        style={{
          width: size * 0.26,
          height: size * 0.26,
          borderRadius: size * 0.13,
          backgroundColor: secondaryColor,
          opacity: 0.7,
        }}
      />
      {/* 8-ray firework sparkles */}
      {STARBURST_RAYS.map((deg) => (
        <View
          key={deg}
          style={[
            styles.rayArm,
            {
              width: size,
              height: 2,
              transform: [{ rotate: `${deg}deg` }],
            },
          ]}
        >
          <View style={[styles.sparkTip, { backgroundColor: color }]} />
          <View style={[styles.sparkTipSmall, { backgroundColor: secondaryColor }]} />
        </View>
      ))}
    </Animated.View>
  );
};

const DriftingParticle: React.FC<{
  color: string;
  left: string;
  size: number;
  duration: number;
  delayMs: number;
  direction?: 'up' | 'down';
}> = ({ color, left, size, duration, delayMs, direction = 'up' }) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delayMs),
        Animated.timing(progress, {
          toValue: 1,
          duration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [progress, duration, delayMs]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: direction === 'up' ? [125, -20] : [-15, 130],
  });
  const translateX = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 8, -5],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.2, 0.8, 1],
    outputRange: [0, 0.85, 0.65, 0],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: left as any,
        top: 0,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity,
        transform: [{ translateY }, { translateX }],
      }}
    />
  );
};

/**
 * Video-style GPU-animated festival card backdrop.
 * Smoothly cross-fades in 4 days before a festival and transitions smoothly back
 * to the default card surface after the festival concludes.
 */
export const FestiveDealCardBackground: React.FC<FestiveDealCardBackgroundProps> = ({ theme }) => {
  const containerFade = useRef(new Animated.Value(theme ? 1 : 0)).current;
  const shimmerPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(containerFade, {
      toValue: theme ? 1 : 0,
      duration: 950,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, [Boolean(theme), theme?.id]);

  useEffect(() => {
    if (!theme) return undefined;
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerPulse, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerPulse, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [theme?.id]);

  if (!theme) return null;

  const colors = theme.particleColors?.length ? theme.particleColors : ['#fbbf24', '#f472b6', '#38bdf8'];
  const glowOpacity = shimmerPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.72],
  });
  const bulbTwinkleA = shimmerPulse.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.45, 1, 0.45],
  });
  const bulbTwinkleB = shimmerPulse.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.4, 1],
  });

  const isFireworks = theme.animationStyle === 'fireworks';
  const isSnow = theme.animationStyle === 'snow';
  const isTricolor = theme.animationStyle === 'tricolor';

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: containerFade,
          backgroundColor: theme.bgPrimary,
          overflow: 'hidden',
        },
      ]}
    >
      {/* Rich Diagonal Ambient Glow Layer */}
      <Animated.View
        style={[
          styles.secondaryWash,
          {
            backgroundColor: theme.bgSecondary,
            opacity: glowOpacity,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ambientHaloRight,
          {
            backgroundColor: colors[0],
            opacity: shimmerPulse.interpolate({
              inputRange: [0, 1],
              outputRange: [0.12, 0.28],
            }),
          },
        ]}
      />

      {/* Top Warm String Lights / Festive Garland */}
      <View style={styles.stringWire} />
      {STRING_BULB_POSITIONS.map((leftPos, idx) => (
        <Animated.View
          key={leftPos}
          style={[
            styles.fairyBulb,
            {
              left: leftPos as any,
              backgroundColor: colors[idx % colors.length],
              opacity: idx % 2 === 0 ? bulbTwinkleA : bulbTwinkleB,
            },
          ]}
        />
      ))}

      {/* Tricolor Horizon Accent Bands for National Holidays */}
      {isTricolor && (
        <>
          <View style={[styles.tricolorBand, { top: 0, backgroundColor: 'rgba(255, 153, 51, 0.22)' }]} />
          <View style={[styles.tricolorBand, { bottom: 0, backgroundColor: 'rgba(19, 136, 8, 0.22)' }]} />
        </>
      )}

      {/* Fireworks Multi-Burst Layer (New Year & Celebrations) */}
      {(isFireworks || theme.animationStyle === 'lanterns') && (
        <>
          <FireworkBurst
            color={colors[0]}
            secondaryColor={colors[1] || colors[0]}
            top={12}
            right={18}
            size={68}
            delayMs={0}
          />
          <FireworkBurst
            color={colors[2] || colors[0]}
            secondaryColor={colors[0]}
            top={48}
            right={96}
            size={52}
            delayMs={750}
          />
          <FireworkBurst
            color={colors[1] || colors[0]}
            secondaryColor={colors[3] || colors[0]}
            top={22}
            left={42}
            size={44}
            delayMs={1350}
          />
        </>
      )}

      {/* Drifting Luminous Particles (Bokeh / Sparkles / Embers / Snowflakes / Gulal) */}
      <DriftingParticle
        color={colors[0]}
        left="12%"
        size={isFireworks ? 5 : 7}
        duration={3600}
        delayMs={0}
        direction={isSnow ? 'down' : 'up'}
      />
      <DriftingParticle
        color={colors[1 % colors.length]}
        left="28%"
        size={isSnow ? 6 : 8}
        duration={4200}
        delayMs={500}
        direction={isSnow ? 'down' : 'up'}
      />
      <DriftingParticle
        color={colors[2 % colors.length]}
        left="48%"
        size={6}
        duration={3900}
        delayMs={1100}
        direction={isSnow ? 'down' : 'up'}
      />
      <DriftingParticle
        color={colors[0]}
        left="66%"
        size={9}
        duration={4400}
        delayMs={300}
        direction={isSnow ? 'down' : 'up'}
      />
      <DriftingParticle
        color={colors[3 % colors.length]}
        left="82%"
        size={5}
        duration={3500}
        delayMs={900}
        direction={isSnow ? 'down' : 'up'}
      />
      <DriftingParticle
        color={colors[1 % colors.length]}
        left="91%"
        size={7}
        duration={4100}
        delayMs={1500}
        direction={isSnow ? 'down' : 'up'}
      />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  secondaryWash: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: -30,
    width: '68%',
    borderTopLeftRadius: 120,
    borderBottomLeftRadius: 80,
  },
  ambientHaloRight: {
    position: 'absolute',
    bottom: -45,
    right: -35,
    width: 150,
    height: 150,
    borderRadius: 75,
  },
  stringWire: {
    position: 'absolute',
    top: 3,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  fairyBulb: {
    position: 'absolute',
    top: 2,
    width: 6,
    height: 6,
    borderRadius: 3,
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 4,
  },
  tricolorBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 28,
  },
  burstContainer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rayArm: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sparkTip: {
    width: 7,
    height: 2.5,
    borderRadius: 1.25,
  },
  sparkTipSmall: {
    width: 5,
    height: 2,
    borderRadius: 1,
  },
});
