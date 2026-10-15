/**
 * Professional Dynamic Video Logo Palette Engine
 * Extracts, smooths (via LERP), and synchronizes brand colors
 * from playing brand video logo elements across the entire website.
 * Persists to localStorage to ensure instant, smooth rendering after refresh.
 */

const STORAGE_PALETTE_KEY = 'app_brand_palette';
const STORAGE_FOOTER_KEY = 'app_brand_footer_bg';

// Calibrated baseline brand palette aligned with Ashirwad / PepsiCo identity
export const BASELINE_PALETTE = {
  saffron: { r: 255, g: 103, b: 31 },
  green: { r: 4, g: 106, b: 56 },
  navy: { r: 10, g: 29, b: 83 },
  accent: { r: 249, g: 178, b: 61 },
  white: { r: 255, g: 255, b: 255 }
};

const CLUSTER_TARGETS = {
  saffron: [255, 103, 31],
  white: [255, 255, 255],
  green: [4, 106, 56],
  navy: [10, 29, 83]
};

// Current interpolated palette state
let currentPalette = { ...BASELINE_PALETTE };
let isInitialized = false;
let activeVideo = null;
let samplingTimer = null;
let offscreenCanvas = null;
let offscreenContext = null;

export function toRgb({ r, g, b }) {
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

export function toRgba({ r, g, b }, alpha) {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
}

export function mixColors(colorA, colorB, weight = 0.5) {
  const w = Math.min(Math.max(weight, 0), 1);
  return {
    r: Math.round(colorA.r * (1 - w) + colorB.r * w),
    g: Math.round(colorA.g * (1 - w) + colorB.g * w),
    b: Math.round(colorA.b * (1 - w) + colorB.b * w)
  };
}

function lerpColor(curr, target, factor = 0.35) {
  return {
    r: curr.r + (target.r - curr.r) * factor,
    g: curr.g + (target.g - curr.g) * factor,
    b: curr.b + (target.b - curr.b) * factor
  };
}

/**
 * Apply the palette to document.documentElement CSS variables
 * and persist to localStorage for zero-flash page refreshes.
 */
export function applyPaletteToDOM(palette, persist = true) {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  const saffronRgb = toRgb(palette.saffron);
  const greenRgb = toRgb(palette.green);
  const navyRgb = toRgb(palette.navy);
  const accentRgb = toRgb(palette.accent);
  const whiteRgb = toRgb(palette.white || BASELINE_PALETTE.white);

  root.style.setProperty('--brand-saffron', saffronRgb);
  root.style.setProperty('--brand-green', greenRgb);
  root.style.setProperty('--brand-white', whiteRgb);
  root.style.setProperty('--brand-navy', navyRgb);
  root.style.setProperty('--brand-accent', accentRgb);

  // Gradients
  root.style.setProperty('--brand-gradient', `linear-gradient(135deg, ${saffronRgb} 0%, ${greenRgb} 100%)`);
  root.style.setProperty('--brand-gradient-soft', `linear-gradient(180deg, ${toRgba(palette.saffron, 0.12)} 0%, ${toRgba(palette.green, 0.16)} 100%)`);
  root.style.setProperty('--gradient-secondary', `linear-gradient(135deg, ${toRgba(palette.saffron, 0.18)} 0%, ${toRgba(palette.white || BASELINE_PALETTE.white, 0.3)} 45%, ${toRgba(palette.green, 0.18)} 100%)`);
  root.style.setProperty('--gradient-accent', `linear-gradient(135deg, ${toRgba(palette.green, 0.2)} 0%, ${toRgba(palette.navy, 0.2)} 100%)`);
  root.style.setProperty('--brand-glow', toRgba(palette.saffron, 0.2));

  // Tints & surfaces
  const pageTint = mixColors(palette.white || BASELINE_PALETTE.white, palette.green, 0.12);
  const cardTint = mixColors(palette.white || BASELINE_PALETTE.white, palette.saffron, 0.06);
  const textPrimary = mixColors(palette.navy, palette.white || BASELINE_PALETTE.white, 0.12);
  const textSecondary = mixColors(palette.navy, palette.white || BASELINE_PALETTE.white, 0.28);
  const textMuted = mixColors(palette.navy, palette.white || BASELINE_PALETTE.white, 0.4);

  root.style.setProperty('--bg-page', toRgb(pageTint));
  root.style.setProperty('--bg-card', toRgb(cardTint));
  root.style.setProperty('--text-primary', toRgb(textPrimary));
  root.style.setProperty('--text-secondary', toRgb(textSecondary));
  root.style.setProperty('--text-muted', toRgb(textMuted));
  root.style.setProperty('--border-light', toRgba(palette.navy, 0.09));
  root.style.setProperty('--border-medium', toRgba(palette.navy, 0.18));

  // Dynamic consistent footer gradient synced with video logo
  const navyDark = mixColors(palette.navy, { r: 10, g: 18, b: 35 }, 0.45);
  const navyMid = mixColors(palette.navy, { r: 0, g: 50, b: 110 }, 0.25);
  const navyGreenTint = mixColors(palette.navy, palette.green, 0.18);
  const footerGradient = `linear-gradient(135deg, ${toRgb(navyDark)} 0%, ${toRgb(navyMid)} 50%, ${toRgb(navyGreenTint)} 100%)`;

  root.style.setProperty('--brand-footer-bg', footerGradient);
  root.style.setProperty('--brand-gradient-night', footerGradient);

  if (persist && typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_FOOTER_KEY, footerGradient);
      localStorage.setItem(STORAGE_PALETTE_KEY, JSON.stringify({
        saffron: saffronRgb,
        green: greenRgb,
        navy: navyRgb,
        accent: accentRgb,
        gradient: `linear-gradient(135deg, ${saffronRgb} 0%, ${greenRgb} 100%)`,
        gradientSoft: `linear-gradient(180deg, ${toRgba(palette.saffron, 0.12)} 0%, ${toRgba(palette.green, 0.16)} 100%)`,
        footerBg: footerGradient
      }));
    } catch (_) {}
  }
}

/**
 * Initialize palette from localStorage or baseline.
 * Call synchronously or at app startup.
 */
export function initPaletteEngine() {
  if (isInitialized || typeof window === 'undefined') return;
  isInitialized = true;

  try {
    const savedFooter = localStorage.getItem(STORAGE_FOOTER_KEY);
    const savedPalette = localStorage.getItem(STORAGE_PALETTE_KEY);

    if (savedPalette) {
      const parsed = JSON.parse(savedPalette);
      // Parse RGB values to numbers
      const parseRgbStr = (str) => {
        const match = str && str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return match ? { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]) } : null;
      };

      currentPalette = {
        saffron: parseRgbStr(parsed.saffron) || BASELINE_PALETTE.saffron,
        green: parseRgbStr(parsed.green) || BASELINE_PALETTE.green,
        navy: parseRgbStr(parsed.navy) || BASELINE_PALETTE.navy,
        accent: parseRgbStr(parsed.accent) || BASELINE_PALETTE.accent,
        white: BASELINE_PALETTE.white
      };
    }

    applyPaletteToDOM(currentPalette, false);

    if (savedFooter) {
      document.documentElement.style.setProperty('--brand-footer-bg', savedFooter);
      document.documentElement.style.setProperty('--brand-gradient-night', savedFooter);
    }
  } catch (_) {
    applyPaletteToDOM(BASELINE_PALETTE, false);
  }
}

function getClosestCluster(pixel) {
  let closestKey = 'saffron';
  let closestDist = Number.POSITIVE_INFINITY;
  for (const [key, target] of Object.entries(CLUSTER_TARGETS)) {
    const dist = (pixel[0] - target[0]) ** 2 + (pixel[1] - target[1]) ** 2 + (pixel[2] - target[2]) ** 2;
    if (dist < closestDist) {
      closestDist = dist;
      closestKey = key;
    }
  }
  return closestKey;
}

/**
 * Sample the given video element and smoothly interpolate the palette.
 */
function sampleVideoFrame(video) {
  if (!video || video.paused || video.ended || !video.videoWidth || !video.videoHeight) {
    return;
  }

  if (!offscreenCanvas) {
    offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = 48;
    offscreenCanvas.height = 48;
    offscreenContext = offscreenCanvas.getContext('2d', { willReadFrequently: true });
  }

  if (!offscreenContext) return;

  try {
    offscreenContext.drawImage(video, 0, 0, 48, 48);
    const imageData = offscreenContext.getImageData(0, 0, 48, 48);
    const data = imageData.data;

    const buckets = {
      saffron: { r: 0, g: 0, b: 0, count: 0 },
      white: { r: 0, g: 0, b: 0, count: 0 },
      green: { r: 0, g: 0, b: 0, count: 0 },
      navy: { r: 0, g: 0, b: 0, count: 0 }
    };

    const len = data.length;
    // Sample every 4th pixel for high speed
    for (let i = 0; i < len; i += 16) {
      const a = data[i + 3];
      if (a < 150) continue;
      const pixel = [data[i], data[i + 1], data[i + 2]];
      const clusterKey = getClosestCluster(pixel);
      const b = buckets[clusterKey];
      b.r += pixel[0];
      b.g += pixel[1];
      b.b += pixel[2];
      b.count++;
    }

    const target = {
      saffron: buckets.saffron.count > 0
        ? { r: buckets.saffron.r / buckets.saffron.count, g: buckets.saffron.g / buckets.saffron.count, b: buckets.saffron.b / buckets.saffron.count }
        : BASELINE_PALETTE.saffron,
      white: buckets.white.count > 0
        ? { r: buckets.white.r / buckets.white.count, g: buckets.white.g / buckets.white.count, b: buckets.white.b / buckets.white.count }
        : BASELINE_PALETTE.white,
      green: buckets.green.count > 0
        ? { r: buckets.green.r / buckets.green.count, g: buckets.green.g / buckets.green.count, b: buckets.green.b / buckets.green.count }
        : BASELINE_PALETTE.green,
      navy: buckets.navy.count > 0
        ? { r: buckets.navy.r / buckets.navy.count, g: buckets.navy.g / buckets.navy.count, b: buckets.navy.b / buckets.navy.count }
        : BASELINE_PALETTE.navy
    };
    target.accent = mixColors(target.saffron, BASELINE_PALETTE.accent, 0.35);

    // Smooth LERP transition: glide 30% towards new frame target
    currentPalette = {
      saffron: lerpColor(currentPalette.saffron, target.saffron, 0.3),
      green: lerpColor(currentPalette.green, target.green, 0.3),
      navy: lerpColor(currentPalette.navy, target.navy, 0.3),
      accent: lerpColor(currentPalette.accent, target.accent, 0.3),
      white: BASELINE_PALETTE.white
    };

    applyPaletteToDOM(currentPalette, true);
  } catch (_) {}
}

const registeredVideos = new Set();

function startGlobalSampling() {
  if (samplingTimer) return;
  samplingTimer = window.setInterval(() => {
    // Pick the first playing video
    for (const v of registeredVideos) {
      if (v && !v.paused && !v.ended && v.videoWidth > 0) {
        sampleVideoFrame(v);
        return;
      }
    }
  }, 1600);
}

function stopGlobalSamplingIfIdle() {
  if (registeredVideos.size === 0 && samplingTimer) {
    window.clearInterval(samplingTimer);
    samplingTimer = null;
  }
}

/**
 * Register any video element (Navbar, Hero, Footer, etc.) to drive the palette.
 * Returns an unregister function.
 */
export function registerBrandVideo(videoElement) {
  if (!videoElement) return () => {};

  initPaletteEngine();
  registeredVideos.add(videoElement);
  startGlobalSampling();

  const handlePlay = () => {
    sampleVideoFrame(videoElement);
    startGlobalSampling();
  };

  videoElement.addEventListener('play', handlePlay);

  return () => {
    videoElement.removeEventListener('play', handlePlay);
    registeredVideos.delete(videoElement);
    stopGlobalSamplingIfIdle();
  };
}
