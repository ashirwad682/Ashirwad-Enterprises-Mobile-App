import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export const DEFAULT_LIQUID_GLASS = {
  enabled: false,
  transparency: 0.25, // 0 = Clear, 1 = Tinted
  blur: 32, // px: 0 - 60
  tintColor: '#ffffff',
  tintOpacity: 0.2, // 0 - 1
  borderOpacity: 0.35, // 0 - 1
  shadowIntensity: 0.25, // 0 - 1
  intensity: 1.0, // 0.5 - 1.5
  applyTo: {
    cards: true,
    buttons: true,
    navigation: true,
    modals: true,
    searchBars: true,
    floatingControls: true,
    notifications: true,
    author: true,
    other: true
  }
};

const STORAGE_KEY = 'app_liquid_glass_settings';

const LiquidGlassContext = createContext({
  settings: DEFAULT_LIQUID_GLASS,
  updateLiquidGlass: () => {},
  resetToDefaults: () => {}
});

function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string') return { r: 255, g: 255, b: 255 };
  let c = hex.trim().replace(/^#/, '');
  if (c.length === 3) {
    c = c.split('').map(char => char + char).join('');
  }
  const num = parseInt(c, 16);
  if (isNaN(num)) return { r: 255, g: 255, b: 255 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

export function LiquidGlassProvider({ children }) {
  const [settings, setSettingsState] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          ...DEFAULT_LIQUID_GLASS,
          ...parsed,
          applyTo: {
            ...DEFAULT_LIQUID_GLASS.applyTo,
            ...(parsed.applyTo || {})
          }
        };
      }
    } catch (_) {}
    return DEFAULT_LIQUID_GLASS;
  });

  const applyToDOM = useCallback((cfg) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;

    if (!cfg.enabled) {
      root.setAttribute('data-liquid-glass', 'false');
      root.removeAttribute('data-lg-cards');
      root.removeAttribute('data-lg-buttons');
      root.removeAttribute('data-lg-nav');
      root.removeAttribute('data-lg-modals');
      root.removeAttribute('data-lg-search');
      root.removeAttribute('data-lg-floating');
      root.removeAttribute('data-lg-notifications');
      root.removeAttribute('data-lg-author');
      root.removeAttribute('data-lg-other');
      return;
    }

    root.setAttribute('data-liquid-glass', 'true');

    // Calculate background RGBA based on tint and transparency
    const { r, g, b } = hexToRgb(cfg.tintColor);
    // As transparency goes up (towards tinted), background alpha increases
    const alpha = Math.min(0.92, Math.max(0.08, 0.12 + cfg.transparency * 0.65));
    const borderAlpha = Math.min(0.95, Math.max(0.1, cfg.borderOpacity * 0.9));
    const shadowAlpha = Math.min(0.8, Math.max(0.05, cfg.shadowIntensity * 0.45));
    const blurPx = Math.max(0, Math.min(60, cfg.blur || 32));

    root.style.setProperty('--lg-transparency', String(cfg.transparency));
    root.style.setProperty('--lg-blur', `${blurPx}px`);
    root.style.setProperty('--lg-tint-color', cfg.tintColor);
    root.style.setProperty('--lg-bg', `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`);
    root.style.setProperty('--lg-border-opacity', String(cfg.borderOpacity));
    root.style.setProperty('--lg-border-color', `rgba(255, 255, 255, ${borderAlpha.toFixed(2)})`);
    root.style.setProperty('--lg-border', `1px solid rgba(255, 255, 255, ${borderAlpha.toFixed(2)})`);
    root.style.setProperty('--lg-shadow', `0 16px 48px -8px rgba(0, 0, 0, ${shadowAlpha.toFixed(2)}), 0 0 0 1px rgba(255, 255, 255, ${(borderAlpha * 0.5).toFixed(2)}), inset 0 1px 2px rgba(255, 255, 255, 0.7)`);
    root.style.setProperty('--lg-backdrop-filter', `blur(${blurPx}px) saturate(180%)`);
    root.style.setProperty('--lg-intensity', String(cfg.intensity || 1.0));

    // Target Component Data Attributes
    const a = cfg.applyTo || {};
    root.setAttribute('data-lg-cards', a.cards ? 'true' : 'false');
    root.setAttribute('data-lg-buttons', a.buttons ? 'true' : 'false');
    root.setAttribute('data-lg-nav', a.navigation ? 'true' : 'false');
    root.setAttribute('data-lg-modals', a.modals ? 'true' : 'false');
    root.setAttribute('data-lg-search', a.searchBars ? 'true' : 'false');
    root.setAttribute('data-lg-floating', a.floatingControls ? 'true' : 'false');
    root.setAttribute('data-lg-notifications', a.notifications ? 'true' : 'false');
    root.setAttribute('data-lg-author', (a.author ?? a.other) ? 'true' : 'false');
    root.setAttribute('data-lg-other', a.other ? 'true' : 'false');
  }, []);

  // Update Settings
  const updateLiquidGlass = useCallback((partial) => {
    setSettingsState((prev) => {
      const updated = {
        ...prev,
        ...partial,
        applyTo: {
          ...prev.applyTo,
          ...(partial.applyTo || {})
        }
      };

      // Defer side effects outside render cycle via queueMicrotask
      queueMicrotask(() => {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
          window.dispatchEvent(new CustomEvent('liquid-glass-updated', { detail: updated }));
        } catch (err) {
          console.warn('[LiquidGlass] Storage save error:', err);
        }

        applyToDOM(updated);

        // Persist to backend global fallback asynchronously without triggering blocking loaders
        fetch('/api/settings/liquid-glass', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Silent-Fetch': 'true'
          },
          body: JSON.stringify(updated)
        }).catch(() => {});
      });

      return updated;
    });
  }, [applyToDOM]);

  const resetToDefaults = useCallback(() => {
    updateLiquidGlass(DEFAULT_LIQUID_GLASS);
  }, [updateLiquidGlass]);

  // Initial load and listeners
  useEffect(() => {
    applyToDOM(settings);

    // Try fetching from backend global config if local isn't set
    const fetchBackendConfig = async () => {
      try {
        const res = await fetch('/api/settings/liquid-glass', {
          headers: { 'X-Silent-Fetch': 'true' }
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.data) {
            const hasLocal = localStorage.getItem(STORAGE_KEY);
            if (!hasLocal) {
              setSettingsState(json.data);
              applyToDOM(json.data);
            }
          }
        }
      } catch (_) {}
    };
    fetchBackendConfig();

    const handleUpdate = (e) => {
      if (e?.detail) {
        setSettingsState(e.detail);
        applyToDOM(e.detail);
      } else {
        try {
          const stored = localStorage.getItem(STORAGE_KEY);
          if (stored) {
            const parsed = JSON.parse(stored);
            setSettingsState(parsed);
            applyToDOM(parsed);
          }
        } catch (_) {}
      }
    };

    window.addEventListener('liquid-glass-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener('liquid-glass-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [applyToDOM]);

  return (
    <LiquidGlassContext.Provider value={{ settings, updateLiquidGlass, resetToDefaults }}>
      {children}
    </LiquidGlassContext.Provider>
  );
}

export function useLiquidGlass() {
  const context = useContext(LiquidGlassContext);
  if (!context) {
    return {
      settings: DEFAULT_LIQUID_GLASS,
      updateLiquidGlass: () => {},
      resetToDefaults: () => {}
    };
  }
  return context;
}
