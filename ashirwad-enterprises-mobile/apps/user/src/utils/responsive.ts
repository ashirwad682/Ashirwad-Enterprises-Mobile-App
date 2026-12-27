import { useMemo } from 'react';
import { Dimensions, PixelRatio, useWindowDimensions } from 'react-native';

const BASE_WIDTH = 390; // iPhone 14/15/16 baseline

export interface ResponsiveMetrics {
  width: number;
  height: number;
  isSmallPhone: boolean;   // <= 360dp (compact Android / iPhone SE / mini)
  isCompactPhone: boolean; // <= 390dp
  isLargePhone: boolean;   // >= 428dp (Pro Max / Plus / Ultra)
  isTablet: boolean;       // >= 768dp
  scaleFactor: number;
  horizontalPadding: number;
  cardPadding: number;
  contentMaxWidth: number;
  scale: (size: number) => number;
  ms: (size: number, factor?: number) => number;
}

/**
 * Pure computation helper usable both inside hooks and synchronous helpers.
 */
export function computeResponsiveMetrics(width: number, height: number): ResponsiveMetrics {
  const safeW = Math.max(320, width || BASE_WIDTH);
  const safeH = Math.max(568, height || 844);

  const isSmallPhone = safeW <= 365;
  const isCompactPhone = safeW <= 390;
  const isLargePhone = safeW >= 428 && safeW < 768;
  const isTablet = safeW >= 768;

  // Clamp scale factor so phones 320..440+ stay crisp without oversized/microscopic UI
  const rawScale = safeW / BASE_WIDTH;
  const scaleFactor = Math.max(0.86, Math.min(isTablet ? 1.12 : 1.08, rawScale));

  const scale = (size: number) => Math.round(PixelRatio.roundToNearestPixel(size * scaleFactor));
  const ms = (size: number, factor = 0.45) =>
    Math.round(PixelRatio.roundToNearestPixel(size + (size * scaleFactor - size) * factor));

  const horizontalPadding = isSmallPhone ? 12 : isTablet ? 24 : 16;
  const cardPadding = isSmallPhone ? 14 : isTablet ? 22 : 16;
  const contentMaxWidth = isTablet ? Math.min(680, safeW - 32) : safeW;

  return {
    width: safeW,
    height: safeH,
    isSmallPhone,
    isCompactPhone,
    isLargePhone,
    isTablet,
    scaleFactor,
    horizontalPadding,
    cardPadding,
    contentMaxWidth,
    scale,
    ms,
  };
}

/**
 * Live responsive hook reacting immediately to orientation, foldable, or window resizes.
 */
export function useResponsiveLayout(): ResponsiveMetrics {
  const { width, height } = useWindowDimensions();
  return useMemo(() => computeResponsiveMetrics(width, height), [width, height]);
}

export function getInitialResponsiveMetrics(): ResponsiveMetrics {
  const { width, height } = Dimensions.get('window');
  return computeResponsiveMetrics(width, height);
}
