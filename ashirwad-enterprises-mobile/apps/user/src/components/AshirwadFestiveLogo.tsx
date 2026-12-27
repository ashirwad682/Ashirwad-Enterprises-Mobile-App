import React, { useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, ImageStyle, StyleProp } from 'react-native';
import {
  festiveLogoService,
  ResolvedFestiveLogoState,
} from '../services/FestiveLogoService';

const BUNDLED_ASHIRWAD_LOGO = require('../../assets/ashirwad_logo_icon.png');

export interface AshirwadFestiveLogoProps {
  size?: number;
  shape?: 'circle' | 'rounded';
  backgroundColor?: string;
  imageStyle?: StyleProp<ImageStyle>;
  /** Optional override for local preview/testing without waiting for active window */
  forcePreset?: 'new_year' | 'diwali' | 'holi' | 'chhath' | 'tricolor' | 'makar_sankranti' | null;
}

/**
 * Renders the locked Ashirwad Enterprises central emblem with an outer white-space ring
 * reserved for remote-configured festive overlays (and safe offline white-space decorations).
 */
export const AshirwadFestiveLogo: React.FC<AshirwadFestiveLogoProps> = ({
  size = 44,
  shape = 'circle',
  backgroundColor = '#ffffff',
  imageStyle,
  forcePreset = null,
}) => {
  const [festiveState, setFestiveState] = useState<ResolvedFestiveLogoState>(() =>
    festiveLogoService.getSnapshotSync()
  );
  const [overlayFailed, setOverlayFailed] = useState(false);

  useEffect(() => {
    const unsub = festiveLogoService.subscribe((next) => {
      setFestiveState(next);
      setOverlayFailed(false);
    });
    festiveLogoService.resolveActiveFestiveLogo();
    return unsub;
  }, []);

  const activePreset = forcePreset || (festiveState.isActive ? festiveState.themePreset : null);
  const isFestive = Boolean(forcePreset || festiveState.isActive);

  // Reserve outer white-space margin (~17% each side -> ~66% center emblem) during active festival windows
  const centerLogoSize = isFestive ? Math.round(size * 0.68) : Math.round(size * 0.88);
  const radius = shape === 'circle' ? size / 2 : Math.round(size * 0.24);
  const overlayUri = !overlayFailed
    ? festiveState.localOverlayUri || null
    : null;

  const renderWhiteSpaceMarginDecorations = () => {
    if (!isFestive || overlayUri) return null;

    const dotSmall = Math.max(2.5, Math.round(size * 0.065));
    const starSize = Math.max(7, Math.round(size * 0.16));

    if (activePreset === 'new_year') {
      return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {/* Top-left gold celebration burst on white margin */}
          <Text
            style={[
              styles.marginOrnament,
              { top: Math.round(size * 0.04), left: Math.round(size * 0.08), fontSize: starSize, color: '#d97706' },
            ]}
          >
            ✦
          </Text>
          {/* Top-right golden star */}
          <Text
            style={[
              styles.marginOrnament,
              { top: Math.round(size * 0.04), right: Math.round(size * 0.08), fontSize: starSize, color: '#ea580c' },
            ]}
          >
            ✨
          </Text>
          {/* Confetti accents strictly along outer white perimeter */}
          <View
            style={[
              styles.confettiDot,
              {
                width: dotSmall,
                height: dotSmall,
                borderRadius: dotSmall / 2,
                backgroundColor: '#2563eb',
                top: Math.round(size * 0.22),
                left: Math.round(size * 0.05),
              },
            ]}
          />
          <View
            style={[
              styles.confettiDot,
              {
                width: dotSmall,
                height: dotSmall,
                borderRadius: dotSmall / 2,
                backgroundColor: '#f59e0b',
                bottom: Math.round(size * 0.18),
                right: Math.round(size * 0.06),
              },
            ]}
          />
          <View
            style={[
              styles.confettiDot,
              {
                width: dotSmall,
                height: dotSmall,
                borderRadius: dotSmall / 2,
                backgroundColor: '#dc2626',
                bottom: Math.round(size * 0.08),
                left: Math.round(size * 0.16),
              },
            ]}
          />
          {size >= 52 && (
            <View style={[styles.yearPill, { bottom: Math.round(size * 0.03) }]}>
              <Text style={[styles.yearPillText, { fontSize: Math.max(7, Math.round(size * 0.13)) }]}>
                {festiveState.activeEntry?.badge_label || '2027'}
              </Text>
            </View>
          )}
        </View>
      );
    }

    const themeGlyph =
      activePreset === 'diwali'
        ? '🪔'
        : activePreset === 'holi'
          ? '🎨'
          : activePreset === 'chhath'
            ? '🌅'
            : activePreset === 'makar_sankranti'
              ? '🪁'
              : '✨';

    const ringAccent =
      activePreset === 'diwali'
        ? '#f59e0b'
        : activePreset === 'holi'
          ? '#ec4899'
          : activePreset === 'tricolor'
            ? '#16a34a'
            : '#ea580c';

    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Text
          style={[
            styles.marginOrnament,
            { top: Math.round(size * 0.03), left: Math.round(size * 0.08), fontSize: starSize },
          ]}
        >
          {themeGlyph}
        </Text>
        <View
          style={[
            styles.confettiDot,
            {
              width: dotSmall,
              height: dotSmall,
              borderRadius: dotSmall / 2,
              backgroundColor: ringAccent,
              bottom: Math.round(size * 0.1),
              right: Math.round(size * 0.1),
            },
          ]}
        />
      </View>
    );
  };

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor,
        },
      ]}
    >
      {/* Locked central Ashirwad Enterprises logo — always visible & unobstructed */}
      <Image
        source={BUNDLED_ASHIRWAD_LOGO}
        style={[
          {
            width: centerLogoSize,
            height: centerLogoSize,
            zIndex: 2,
          },
          imageStyle,
        ]}
        resizeMode="contain"
      />

      {/* Remote cached transparent festive overlay placed in outer white-space ring */}
      {overlayUri && (
        <Image
          source={{ uri: overlayUri }}
          style={[
            StyleSheet.absoluteFillObject,
            { width: size, height: size, borderRadius: radius, zIndex: 3 },
          ]}
          resizeMode="contain"
          onError={() => setOverlayFailed(true)}
        />
      )}

      {/* Offline / CDN-resilient white-space margin festival decorations */}
      {renderWhiteSpaceMarginDecorations()}
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  marginOrnament: {
    position: 'absolute',
    zIndex: 3,
    fontWeight: '900',
  },
  confettiDot: {
    position: 'absolute',
    zIndex: 3,
  },
  yearPill: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: '#fef3c7',
    borderColor: '#f59e0b',
    borderWidth: 0.75,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    zIndex: 3,
  },
  yearPillText: {
    color: '#b45309',
    fontWeight: '900',
    letterSpacing: 0.3,
  },
});

export default AshirwadFestiveLogo;
