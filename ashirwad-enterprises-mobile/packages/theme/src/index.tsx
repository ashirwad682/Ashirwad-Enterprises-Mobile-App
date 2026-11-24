import React, { createContext, useContext, useState, useMemo } from 'react';

export const BrandColors = {
  saffron: '#ff671f',
  navy: '#0a1d53',
  amber: '#f9b23d',
  blue: '#1d4ed8',
  green: '#046a38',
  emerald: '#16a34a',
  danger: '#dc2626',
  warning: '#f59e0b',
  white: '#ffffff',
  darkBg: '#0f172a',
  darkCard: '#131b2e',
  darkBorder: '#26334d',
  lightBg: '#f2f2f7',
  lightCard: '#ffffff',
  lightBorder: 'rgba(60, 60, 67, 0.12)',
};

export const Gradients = {
  tricolor: ['#ff671f', '#f9b23d', '#1d4ed8', '#046a38'],
  night: ['#0a1d53', '#004b93', '#0a1d53'],
  soft: ['#fff7ed', '#eff6ff', '#f0fdf4'],
  saffronGold: ['#ff671f', '#f9b23d'],
  premiumGold: ['#fef3c7', '#fde68a'],
};

export interface ThemeColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  card: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  success: string;
  danger: string;
  warning: string;
  // ✦ Liquid Glass Design Tokens (iOS 27-inspired)
  glassDeep: string;
  glassStandard: string;
  glassElevated: string;
  glassInteractive: string;
  glassBorder: string;
  glassBorderSubtle: string;
  glassSpecular: string;
  glassShadowColor: string;
  ambientGlow: string;
  ambientAzure: string;
  ambientAmber: string;
}

export const lightTheme: ThemeColors = {
  primary: BrandColors.saffron,
  secondary: BrandColors.navy,
  accent: BrandColors.amber,
  background: '#f0ebe1',
  card: 'rgba(255, 255, 255, 0.78)',
  border: 'rgba(255, 255, 255, 0.75)',
  textPrimary: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  success: BrandColors.emerald,
  danger: BrandColors.danger,
  warning: BrandColors.warning,
  // Liquid Glass Light Tokens
  glassDeep: 'rgba(255, 255, 255, 0.54)',
  glassStandard: 'rgba(255, 255, 255, 0.78)',
  glassElevated: 'rgba(255, 255, 255, 0.88)',
  glassInteractive: 'rgba(255, 255, 255, 0.94)',
  glassBorder: 'rgba(255, 255, 255, 0.75)',
  glassBorderSubtle: 'rgba(15, 23, 42, 0.07)',
  glassSpecular: 'rgba(255, 255, 255, 0.95)',
  glassShadowColor: '#0f172a',
  ambientGlow: 'rgba(255, 103, 31, 0.12)',
  ambientAzure: 'rgba(29, 78, 216, 0.08)',
  ambientAmber: 'rgba(249, 178, 61, 0.10)',
};

export const darkTheme: ThemeColors = {
  primary: BrandColors.saffron,
  secondary: '#38bdf8',
  accent: BrandColors.amber,
  background: '#090d16',
  card: 'rgba(22, 33, 56, 0.78)',
  border: 'rgba(255, 255, 255, 0.15)',
  textPrimary: '#f8fafc',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  success: '#34d399',
  danger: '#f87171',
  warning: '#fbbf24',
  // Liquid Glass Dark Tokens
  glassDeep: 'rgba(19, 27, 46, 0.55)',
  glassStandard: 'rgba(22, 33, 56, 0.78)',
  glassElevated: 'rgba(28, 41, 70, 0.88)',
  glassInteractive: 'rgba(34, 50, 84, 0.94)',
  glassBorder: 'rgba(255, 255, 255, 0.15)',
  glassBorderSubtle: 'rgba(255, 255, 255, 0.08)',
  glassSpecular: 'rgba(255, 255, 255, 0.28)',
  glassShadowColor: '#000000',
  ambientGlow: 'rgba(255, 103, 31, 0.16)',
  ambientAzure: 'rgba(29, 78, 216, 0.14)',
  ambientAmber: 'rgba(249, 178, 61, 0.12)',
};

export interface ThemeContextType {
  isDark: boolean;
  theme: ThemeColors;
  toggleTheme: () => void;
  setDarkMode: (val: boolean) => void;
  compactMode: boolean;
  setCompactMode: (val: boolean) => void;
  highContrast: boolean;
  setHighContrast: (val: boolean) => void;
  smoothAnimations: boolean;
  setSmoothAnimations: (val: boolean) => void;
}

const themeMemoryStore = new Map<string, string>();
const safeStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      const { NativeModules } = require('react-native');
      const hasExpoSecureStore = Boolean(
        NativeModules?.ExpoSecureStore ||
        (global as any)?.expo?.modules?.ExpoSecureStore
      );
      if (hasExpoSecureStore) {
        const SecureStore = require('expo-secure-store');
        return await SecureStore.getItemAsync(key);
      }
    } catch (_) {}
    return themeMemoryStore.get(key) || null;
  },
  async setItem(key: string, val: string): Promise<void> {
    try {
      const { NativeModules } = require('react-native');
      const hasExpoSecureStore = Boolean(
        NativeModules?.ExpoSecureStore ||
        (global as any)?.expo?.modules?.ExpoSecureStore
      );
      if (hasExpoSecureStore) {
        const SecureStore = require('expo-secure-store');
        await SecureStore.setItemAsync(key, val);
        return;
      }
    } catch (_) {}
    themeMemoryStore.set(key, val);
  },
};

const ThemeContext = createContext<ThemeContextType>({
  isDark: false,
  theme: lightTheme,
  toggleTheme: () => {},
  setDarkMode: () => {},
  compactMode: false,
  setCompactMode: () => {},
  highContrast: false,
  setHighContrast: () => {},
  smoothAnimations: true,
  setSmoothAnimations: () => {},
});

export const ThemeProvider: React.FC<{ children?: React.ReactNode; initialDark?: boolean }> = ({
  children,
  initialDark = false,
}) => {
  const [isDark, setIsDark] = useState(initialDark);
  const [compactMode, setCompactModeState] = useState(false);
  const [highContrast, setHighContrastState] = useState(false);
  const [smoothAnimations, setSmoothAnimationsState] = useState(true);

  // Load persisted theme preferences
  React.useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const storedTheme = await safeStorage.getItem('theme_mode');
        if (storedTheme && isMounted) {
          setIsDark(storedTheme === 'dark');
        }
        const storedCompact = await safeStorage.getItem('theme_compact_mode');
        if (storedCompact !== null && isMounted) {
          setCompactModeState(storedCompact === 'true');
        }
        const storedContrast = await safeStorage.getItem('theme_high_contrast');
        if (storedContrast !== null && isMounted) {
          setHighContrastState(storedContrast === 'true');
        }
        const storedAnim = await safeStorage.getItem('theme_smooth_animations');
        if (storedAnim !== null && isMounted) {
          setSmoothAnimationsState(storedAnim !== 'false');
        }
      } catch (_) {}
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const toggleTheme = React.useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      safeStorage.setItem('theme_mode', next ? 'dark' : 'light');
      return next;
    });
  }, []);

  const setDarkMode = React.useCallback((val: boolean) => {
    setIsDark(val);
    safeStorage.setItem('theme_mode', val ? 'dark' : 'light');
  }, []);

  const setCompactMode = React.useCallback((val: boolean) => {
    setCompactModeState(val);
    safeStorage.setItem('theme_compact_mode', val ? 'true' : 'false');
  }, []);

  const setHighContrast = React.useCallback((val: boolean) => {
    setHighContrastState(val);
    safeStorage.setItem('theme_high_contrast', val ? 'true' : 'false');
  }, []);

  const setSmoothAnimations = React.useCallback((val: boolean) => {
    setSmoothAnimationsState(val);
    safeStorage.setItem('theme_smooth_animations', val ? 'true' : 'false');
  }, []);

  const theme = useMemo(() => {
    const base = isDark ? darkTheme : lightTheme;
    if (!highContrast) return base;

    // High Contrast Outlines: High-visibility outlines for outdoor warehouse operations
    return {
      ...base,
      border: isDark ? '#ffffff' : '#0f172a',
      glassBorder: isDark ? 'rgba(255, 255, 255, 0.95)' : 'rgba(15, 23, 42, 0.95)',
      glassBorderSubtle: isDark ? 'rgba(255, 255, 255, 0.60)' : 'rgba(15, 23, 42, 0.60)',
      textSecondary: isDark ? '#f8fafc' : '#0f172a',
      textMuted: isDark ? '#cbd5e1' : '#1e293b',
    };
  }, [isDark, highContrast]);

  return (
    <ThemeContext.Provider
      value={{
        isDark,
        theme,
        toggleTheme,
        setDarkMode,
        compactMode,
        setCompactMode,
        highContrast,
        setHighContrast,
        smoothAnimations,
        setSmoothAnimations,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
