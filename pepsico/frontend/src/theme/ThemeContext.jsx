import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { initPaletteEngine } from '../lib/videoPaletteEngine';

// Initialize dynamic video palette engine immediately
initPaletteEngine();

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem('app_theme') || localStorage.getItem('user_theme') || 'light';
    } catch {
      return 'light';
    }
  });

  const [palette, setPalette] = useState({
    primary: '#0f172a',
    secondary: '#64748b',
    accent: '#1d4ed8',
    background: '#fff',
    text: '#0f172a',
  });

  const applyThemeToDOM = useCallback((currentTheme) => {
    const isDark = currentTheme === 'dark';
    const root = document.documentElement;

    root.setAttribute('data-theme', currentTheme);
    if (isDark) {
      root.classList.add('dark');
      root.classList.add('dark-theme');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.classList.remove('dark-theme');
      root.style.colorScheme = 'light';
    }
  }, []);

  const setTheme = useCallback((newTheme) => {
    const valid = newTheme === 'dark' ? 'dark' : 'light';
    setThemeState(valid);
    try {
      localStorage.setItem('app_theme', valid);
      localStorage.setItem('user_theme', valid);
      applyThemeToDOM(valid);
      window.dispatchEvent(new CustomEvent('theme-updated', { detail: valid }));
    } catch (e) {
      console.warn('Failed to persist theme:', e);
    }
  }, [applyThemeToDOM]);

  useEffect(() => {
    applyThemeToDOM(theme);

    const handleThemeChange = (e) => {
      if (e?.detail && (e.detail === 'light' || e.detail === 'dark')) {
        setThemeState(e.detail);
        applyThemeToDOM(e.detail);
      } else {
        const stored = localStorage.getItem('app_theme') || 'light';
        setThemeState(stored);
        applyThemeToDOM(stored);
      }
    };

    window.addEventListener('theme-updated', handleThemeChange);
    window.addEventListener('storage', handleThemeChange);
    return () => {
      window.removeEventListener('theme-updated', handleThemeChange);
      window.removeEventListener('storage', handleThemeChange);
    };
  }, [theme, applyThemeToDOM]);

  useEffect(() => {
    Object.entries(palette).forEach(([key, value]) => {
      document.documentElement.style.setProperty(`--${key}`, value);
    });
  }, [palette]);

  useEffect(() => {
    try {
      const savedFooterBg = localStorage.getItem('app_brand_footer_bg');
      if (savedFooterBg) {
        document.documentElement.style.setProperty('--brand-footer-bg', savedFooterBg);
        document.documentElement.style.setProperty('--brand-gradient-night', savedFooterBg);
      }
      const savedPalette = localStorage.getItem('app_brand_palette');
      if (savedPalette) {
        const parsed = JSON.parse(savedPalette);
        if (parsed.saffron) document.documentElement.style.setProperty('--brand-saffron', parsed.saffron);
        if (parsed.green) document.documentElement.style.setProperty('--brand-green', parsed.green);
        if (parsed.navy) document.documentElement.style.setProperty('--brand-navy', parsed.navy);
        if (parsed.accent) document.documentElement.style.setProperty('--brand-accent', parsed.accent);
      }
    } catch (_) {}
  }, []);

  const defaultPalette = {
    primary: '#0a1d53',
    secondary: '#004b93',
    accent: '#ff671f',
    background: '#f8fafc',
    text: '#0f172a',
  };

  const updatePaletteFromLogo = async (logoUrl) => {
    try {
      const { extractPaletteFromImage } = await import('./extractPaletteFromImage');
      const paletteArr = await extractPaletteFromImage(logoUrl, 5);
      if (!paletteArr || paletteArr.length < 3) throw new Error('Palette extraction failed');
      setPalette({
        primary: paletteArr[0] || defaultPalette.primary,
        secondary: paletteArr[1] || defaultPalette.secondary,
        accent: paletteArr[2] || defaultPalette.accent,
        background: '#f8fafc',
        text: '#0f172a',
      });
    } catch (e) {
      setPalette(defaultPalette);
      if (typeof window !== 'undefined' && window.console) {
        console.warn('Theme color extraction failed, using default palette.', e);
      }
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, isDark: theme === 'dark', palette, setPalette, updatePaletteFromLogo }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    const fallbackTheme = typeof window !== 'undefined' ? (localStorage.getItem('app_theme') || 'light') : 'light';
    return {
      theme: fallbackTheme,
      setTheme: () => {},
      isDark: fallbackTheme === 'dark',
      palette: {},
      setPalette: () => {},
      updatePaletteFromLogo: () => {}
    };
  }
  return ctx;
}
