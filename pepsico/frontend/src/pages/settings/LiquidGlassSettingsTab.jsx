import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLiquidGlass, DEFAULT_LIQUID_GLASS } from '../../context/LiquidGlassContext';
import { useTheme } from '../../theme/ThemeContext';

const PRESET_PROFILES = [
  {
    id: 'visionos',
    name: 'Apple VisionOS',
    icon: '🍏',
    desc: 'Deep ethereal blur & crisp luminous border',
    settings: {
      transparency: 0.18,
      blur: 38,
      tintColor: '#ffffff',
      borderOpacity: 0.45,
      shadowIntensity: 0.28,
      intensity: 1.15
    }
  },
  {
    id: 'ios18',
    name: 'iOS 18 Frosted',
    icon: '📱',
    desc: 'Balanced translucency & tactile depth',
    settings: {
      transparency: 0.32,
      blur: 28,
      tintColor: '#ffffff',
      borderOpacity: 0.35,
      shadowIntensity: 0.22,
      intensity: 1.0
    }
  },
  {
    id: 'obsidian',
    name: 'Midnight Obsidian',
    icon: '🌌',
    desc: 'Sleek dark tint with subtle neon edge',
    settings: {
      transparency: 0.65,
      blur: 42,
      tintColor: '#0f172a',
      borderOpacity: 0.30,
      shadowIntensity: 0.45,
      intensity: 1.2
    }
  },
  {
    id: 'crystal',
    name: 'Pure Crystal',
    icon: '💎',
    desc: 'Ultra-clear glass with radiant highlights',
    settings: {
      transparency: 0.08,
      blur: 18,
      tintColor: '#ffffff',
      borderOpacity: 0.65,
      shadowIntensity: 0.18,
      intensity: 1.05
    }
  },
  {
    id: 'oceanic',
    name: 'Oceanic Cyan',
    icon: '🌊',
    desc: 'Vibrant Pepsi blue-infused refraction',
    settings: {
      transparency: 0.25,
      blur: 32,
      tintColor: '#0284c7',
      borderOpacity: 0.40,
      shadowIntensity: 0.30,
      intensity: 1.1
    }
  },
  {
    id: 'emerald',
    name: 'Emerald Frosted',
    icon: '🌿',
    desc: 'Organic translucent emerald glow',
    settings: {
      transparency: 0.28,
      blur: 34,
      tintColor: '#046a38',
      borderOpacity: 0.38,
      shadowIntensity: 0.28,
      intensity: 1.0
    }
  }
];

const TINT_PALETTE = [
  { name: 'Pure White', color: '#ffffff' },
  { name: 'Ice Cyan', color: '#e0f2fe' },
  { name: 'Sky Blue', color: '#0284c7' },
  { name: 'Midnight', color: '#0f172a' },
  { name: 'Royal Navy', color: '#0a1d53' },
  { name: 'Golden Saffron', color: '#ff671f' },
  { name: 'Emerald', color: '#046a38' }
];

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

export default function LiquidGlassSettingsTab({ settings: userSettings, onUpdate, showToast }) {
  const { settings: lgSettings, updateLiquidGlass, resetToDefaults } = useLiquidGlass();
  const { isDark } = useTheme();

  // Search input state for interactive sandbox preview
  const [searchPreviewText, setSearchPreviewText] = useState('');
  const [liveTestToast, setLiveTestToast] = useState(null);

  // Active settings merge
  const raw = userSettings?.liquidGlass || lgSettings || {};
  const activeSettings = {
    ...DEFAULT_LIQUID_GLASS,
    ...raw,
    tintColor: raw.tintColor || DEFAULT_LIQUID_GLASS.tintColor,
    transparency: typeof raw.transparency === 'number' ? raw.transparency : DEFAULT_LIQUID_GLASS.transparency,
    blur: typeof raw.blur === 'number' ? raw.blur : DEFAULT_LIQUID_GLASS.blur,
    borderOpacity: typeof raw.borderOpacity === 'number' ? raw.borderOpacity : DEFAULT_LIQUID_GLASS.borderOpacity,
    shadowIntensity: typeof raw.shadowIntensity === 'number' ? raw.shadowIntensity : DEFAULT_LIQUID_GLASS.shadowIntensity,
    intensity: typeof raw.intensity === 'number' ? raw.intensity : DEFAULT_LIQUID_GLASS.intensity,
    applyTo: {
      ...DEFAULT_LIQUID_GLASS.applyTo,
      author: true,
      ...(raw.applyTo || {})
    }
  };

  const handleChange = (partial) => {
    const updated = {
      ...activeSettings,
      ...partial,
      applyTo: {
        ...activeSettings.applyTo,
        ...(partial.applyTo || {})
      }
    };
    updateLiquidGlass(updated);
    if (onUpdate) {
      onUpdate({ liquidGlass: updated });
    }
  };

  const handleToggle = () => {
    const nextState = !activeSettings.enabled;
    handleChange({ enabled: nextState });
    if (showToast) {
      showToast(nextState ? '✨ Liquid Glass effect activated' : 'Liquid Glass effect deactivated');
    }
  };

  const handleApplyPreset = (preset) => {
    handleChange({
      ...preset.settings,
      enabled: true
    });
    if (showToast) {
      showToast(`Applied ${preset.name} preset ✨`);
    }
  };

  const handleComponentToggle = (key) => {
    const nextApplyTo = {
      ...activeSettings.applyTo,
      [key]: !activeSettings.applyTo[key]
    };
    handleChange({ applyTo: nextApplyTo });
  };

  const handleReset = () => {
    resetToDefaults();
    if (onUpdate) {
      onUpdate({ liquidGlass: DEFAULT_LIQUID_GLASS });
    }
    if (showToast) {
      showToast('🔄 Liquid Glass reset to Apple defaults');
    }
  };

  const handleTestLiveNotification = () => {
    setLiveTestToast({
      id: Date.now(),
      title: '🔔 Order #PEP-84920 Out for Delivery',
      body: 'Assigned to Express Courier • Est. delivery today 02:30 PM',
      time: 'Just now'
    });
    setTimeout(() => {
      setLiveTestToast(null);
    }, 4500);
    if (showToast) {
      showToast('🔔 Live Liquid Glass notification triggered!');
    }
  };

  // Preview styling calculations
  const { r, g, b } = hexToRgb(activeSettings.tintColor);
  const alpha = Math.min(0.92, Math.max(0.08, 0.12 + activeSettings.transparency * 0.65));
  const borderAlpha = Math.min(0.95, Math.max(0.1, activeSettings.borderOpacity * 0.9));
  const shadowAlpha = Math.min(0.8, Math.max(0.05, activeSettings.shadowIntensity * 0.45));
  const blurPx = Math.max(0, Math.min(60, activeSettings.blur || 32));

  const previewBg = activeSettings.enabled
    ? `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`
    : 'rgba(255, 255, 255, 0.12)';
  const previewBorder = activeSettings.enabled
    ? `1px solid rgba(255, 255, 255, ${borderAlpha.toFixed(2)})`
    : '1px solid rgba(255, 255, 255, 0.2)';
  const previewBlur = activeSettings.enabled ? `${blurPx}px` : '0px';
  const previewShadow = activeSettings.enabled
    ? `0 16px 40px rgba(0, 0, 0, ${shadowAlpha.toFixed(2)}), inset 0 1px 2px rgba(255, 255, 255, 0.65)`
    : 'none';

  return (
    <div style={{
      width: '100%',
      maxWidth: 1240,
      margin: '0 auto',
      display: 'flex',
      flexDirection: 'column',
      gap: 24,
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    }}>
      {/* ─── STUDIO COCKPIT HEADER ─── */}
      <div style={{
        background: isDark
          ? 'linear-gradient(135deg, rgba(19, 27, 46, 0.95) 0%, rgba(15, 23, 42, 0.98) 100%)'
          : 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
        borderRadius: 24,
        padding: '24px 30px',
        border: isDark ? '1px solid #26334d' : '1px solid #e2e8f0',
        boxShadow: isDark ? '0 12px 36px rgba(0,0,0,0.35)' : '0 4px 20px rgba(0,0,0,0.03)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 20
      }}>
        {/* Title & Glowing Orb */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{
            position: 'relative',
            width: 52,
            height: 52,
            borderRadius: 16,
            background: activeSettings.enabled
              ? `linear-gradient(135deg, ${activeSettings.tintColor || '#0284c7'}, #004b87)`
              : (isDark ? '#1e293b' : '#f1f5f9'),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 24,
            boxShadow: activeSettings.enabled
              ? `0 0 24px ${activeSettings.tintColor || '#0284c7'}66, inset 0 1px 2px rgba(255,255,255,0.6)`
              : 'none',
            transition: 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)'
          }}>
            🫧
            {activeSettings.enabled && (
              <span style={{
                position: 'absolute',
                top: -3,
                right: -3,
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: '#22c55e',
                boxShadow: '0 0 10px #22c55e',
                border: '2px solid #ffffff'
              }} />
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{
                margin: 0,
                fontSize: 22,
                fontWeight: 900,
                color: isDark ? '#f8fafc' : '#0f172a',
                letterSpacing: '-0.03em'
              }}>
                Liquid Glass Studio
              </h1>
              <span style={{
                padding: '3px 9px',
                borderRadius: 20,
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.04em',
                background: activeSettings.enabled ? 'rgba(34, 197, 94, 0.15)' : (isDark ? '#334155' : '#e2e8f0'),
                color: activeSettings.enabled ? '#16a34a' : (isDark ? '#94a3b8' : '#64748b'),
                border: activeSettings.enabled ? '1px solid rgba(34, 197, 94, 0.3)' : 'none'
              }}>
                {activeSettings.enabled ? 'ENGINE ACTIVE' : 'SYSTEM DEFAULT'}
              </span>
            </div>
            <p style={{
              margin: '4px 0 0',
              fontSize: 13,
              color: isDark ? '#94a3b8' : '#64748b',
              lineHeight: 1.4
            }}>
              Next-Gen Apple VisionOS & iOS Translucent Interface Engine. Controls backdrop blur, refraction tint, borders, notifications, and author surfaces.
            </p>
          </div>
        </div>

        {/* Master Switch */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{
              fontSize: 13,
              fontWeight: 800,
              color: activeSettings.enabled ? '#16a34a' : (isDark ? '#94a3b8' : '#64748b')
            }}>
              {activeSettings.enabled ? 'Enabled' : 'Disabled'}
            </div>
            <div style={{ fontSize: 11, color: isDark ? '#64748b' : '#94a3b8' }}>
              Master Glass Layer
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggle}
            aria-label="Toggle Liquid Glass"
            style={{
              width: 60,
              height: 34,
              borderRadius: 34,
              background: activeSettings.enabled
                ? 'linear-gradient(135deg, #34c759 0%, #28a745 100%)'
                : (isDark ? '#334155' : '#cbd5e1'),
              border: 'none',
              cursor: 'pointer',
              position: 'relative',
              padding: 3,
              boxShadow: activeSettings.enabled ? '0 4px 16px rgba(52, 199, 89, 0.4)' : 'none',
              transition: 'background 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
          >
            <motion.div
              animate={{ x: activeSettings.enabled ? 26 : 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 32 }}
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: '#ffffff',
                boxShadow: '0 2px 6px rgba(0,0,0,0.25)'
              }}
            />
          </button>
        </div>
      </div>

      {/* ─── QUICK PRESET PROFILES BAR ─── */}
      <div style={{
        background: isDark ? '#131b2e' : '#ffffff',
        borderRadius: 20,
        padding: '16px 20px',
        border: isDark ? '1px solid #26334d' : '1px solid #e2e8f0',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        overflowX: 'auto',
        scrollbarWidth: 'none'
      }}>
        <div style={{
          fontSize: 12,
          fontWeight: 800,
          color: isDark ? '#94a3b8' : '#475569',
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          whiteSpace: 'nowrap',
          paddingRight: 8,
          borderRight: isDark ? '1px solid #26334d' : '1px solid #e2e8f0'
        }}>
          ✨ Quick Presets
        </div>

        <div style={{ display: 'flex', gap: 10, flex: 1, overflowX: 'auto' }}>
          {PRESET_PROFILES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleApplyPreset(preset)}
              style={{
                padding: '8px 14px',
                borderRadius: 14,
                border: isDark ? '1px solid #26334d' : '1px solid #e2e8f0',
                background: isDark ? '#1a243a' : '#f8fafc',
                color: isDark ? '#f1f5f9' : '#1e293b',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                fontSize: 12.5,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#0284c7';
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = isDark ? '#26334d' : '#e2e8f0';
                e.currentTarget.style.transform = 'none';
              }}
            >
              <span>{preset.icon}</span>
              <span>{preset.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ─── DUAL-PANE COCKPIT GRID ─── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
        gap: 24,
        alignItems: 'start'
      }}>
        {/* ════════ LEFT PANE: LIVE INTERACTIVE SANDBOX ════════ */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 20
        }}>
          {/* Main Showcase Card */}
          <div style={{
            background: '#090d16',
            borderRadius: 28,
            padding: '24px 22px 30px',
            boxShadow: '0 25px 60px rgba(0,0,0,0.45)',
            border: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            position: 'relative',
            overflow: 'hidden'
          }}>
            {/* Header / Sandbox Status */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 4px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#38bdf8', boxShadow: '0 0 8px #38bdf8' }} />
                <span style={{ color: '#94a3b8', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Interactive Live Sandbox
                </span>
              </div>
              <span style={{ color: '#64748b', fontSize: 11.5, fontWeight: 600 }}>
                Cupertino Preview Node
              </span>
            </div>

            {/* Apple Park Card Container */}
            <div style={{
              borderRadius: 22,
              overflow: 'hidden',
              background: '#161c2b',
              boxShadow: '0 16px 40px rgba(0,0,0,0.5)',
              border: '1px solid rgba(255,255,255,0.1)',
              position: 'relative'
            }}>
              {/* Apple Park Hero Image */}
              <div style={{ width: '100%', height: 210, overflow: 'hidden', position: 'relative' }}>
                <img
                  src="/images/apple_park_preview.jpg"
                  alt="Apple Park Cupertino"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block'
                  }}
                />
                <div style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.65) 100%)'
                }} />
                
                {/* Overlaid Author & Official Distributor Glass Badge */}
                <div style={{
                  position: 'absolute',
                  top: 14,
                  left: 14,
                  padding: '6px 12px',
                  borderRadius: 14,
                  background: previewBg,
                  backdropFilter: `blur(${previewBlur}) saturate(180%)`,
                  WebkitBackdropFilter: `blur(${previewBlur}) saturate(180%)`,
                  border: previewBorder,
                  boxShadow: previewShadow,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: '#ffffff',
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: '0.02em'
                }}>
                  <span>🛡️</span>
                  <span>Author: Ashirwad Enterprises • Verified Distributor</span>
                </div>
              </div>

              {/* Bottom Card Info & Overlaid Glass Controls */}
              <div style={{ padding: '18px 20px 22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                  <h3 style={{ margin: 0, color: '#ffffff', fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>
                    Welcome to Apple Park
                  </h3>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#38bdf8', padding: '2px 8px', borderRadius: 10, background: 'rgba(56, 189, 248, 0.15)' }}>
                    VisionOS Glass
                  </span>
                </div>
                <div style={{ color: '#94a3b8', fontSize: 14, fontWeight: 600, marginBottom: 12 }}>
                  Cupertino, California • Headquarters
                </div>
                <p style={{ margin: 0, color: '#cbd5e1', fontSize: 13, lineHeight: 1.45 }}>
                  Learn about the design, architectural curvature, and translucent glass aesthetics powering the next generation of user interfaces.
                </p>

                {/* Overlaid Interactive Glass Elements */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  marginTop: 18
                }}>
                  {/* Circular Glass Button */}
                  <button
                    type="button"
                    title="Menu Action"
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      background: previewBg,
                      backdropFilter: `blur(${previewBlur}) saturate(180%)`,
                      WebkitBackdropFilter: `blur(${previewBlur}) saturate(180%)`,
                      border: previewBorder,
                      boxShadow: previewShadow,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      fontSize: 18,
                      cursor: 'pointer',
                      flexShrink: 0,
                      transition: 'all 0.2s ease'
                    }}
                  >
                    ☰
                  </button>

                  {/* Pill Glass Search Input */}
                  <div style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 22,
                    background: previewBg,
                    backdropFilter: `blur(${previewBlur}) saturate(180%)`,
                    WebkitBackdropFilter: `blur(${previewBlur}) saturate(180%)`,
                    border: previewBorder,
                    boxShadow: previewShadow,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '0 16px',
                    transition: 'all 0.2s ease'
                  }}>
                    <span style={{ fontSize: 14, opacity: 0.8 }}>🔍</span>
                    <input
                      type="text"
                      value={searchPreviewText}
                      onChange={(e) => setSearchPreviewText(e.target.value)}
                      placeholder="Interactive glass search..."
                      style={{
                        background: 'transparent',
                        border: 'none',
                        outline: 'none',
                        color: '#ffffff',
                        fontSize: 13.5,
                        fontWeight: 600,
                        width: '100%'
                      }}
                    />
                  </div>
                </div>

                {/* Live Glass Notification Preview Card */}
                <div style={{
                  marginTop: 16,
                  padding: '12px 16px',
                  borderRadius: 16,
                  background: previewBg,
                  backdropFilter: `blur(${previewBlur}) saturate(180%)`,
                  WebkitBackdropFilter: `blur(${previewBlur}) saturate(180%)`,
                  border: previewBorder,
                  boxShadow: previewShadow,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  transition: 'all 0.2s ease'
                }}>
                  <div style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #0284c7 0%, #004b87 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    fontSize: 16,
                    flexShrink: 0
                  }}>
                    🔔
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: '#ffffff', fontSize: 13, fontWeight: 800 }}>
                        Order #PEP-84920 Out for Delivery
                      </span>
                      <span style={{ color: '#94a3b8', fontSize: 10.5 }}>2m ago</span>
                    </div>
                    <div style={{ color: '#cbd5e1', fontSize: 11.5, marginTop: 2 }}>
                      Out for delivery via Ashirwad Logistics Network • Liquid Glass Active
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ─── Clear vs. Tinted Capsule Slider ─── */}
            <div style={{
              background: '#161c2b',
              borderRadius: 24,
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.05)'
            }}>
              {/* Clear Wireframe Icon */}
              <button
                type="button"
                title="Set to Clear (Higher transparency)"
                onClick={() => handleChange({ transparency: 0.10 })}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: activeSettings.transparency <= 0.25 ? 1 : 0.45,
                  transition: 'opacity 0.2s ease'
                }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="7" width="13" height="13" rx="3" />
                  <path d="M9 3h10a2 2 0 0 1 2 2v10" />
                </svg>
              </button>

              {/* Slider Track */}
              <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={activeSettings.transparency}
                  onChange={(e) => handleChange({ transparency: parseFloat(e.target.value) })}
                  style={{
                    width: '100%',
                    appearance: 'none',
                    WebkitAppearance: 'none',
                    background: 'rgba(255, 255, 255, 0.2)',
                    height: 6,
                    borderRadius: 3,
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                />
                <style>{`
                  input[type="range"]::-webkit-slider-thumb {
                    -webkit-appearance: none;
                    appearance: none;
                    width: 28px;
                    height: 18px;
                    border-radius: 12px;
                    background: #ffffff;
                    cursor: pointer;
                    box-shadow: 0 2px 6px rgba(0,0,0,0.4);
                    transition: transform 0.1s ease;
                  }
                  input[type="range"]::-webkit-slider-thumb:hover {
                    transform: scale(1.08);
                  }
                `}</style>
              </div>

              {/* Tinted Solid Icon */}
              <button
                type="button"
                title="Set to Tinted (Higher opacity)"
                onClick={() => handleChange({ transparency: 0.85 })}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: activeSettings.transparency >= 0.7 ? 1 : 0.45,
                  transition: 'opacity 0.2s ease'
                }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="#ffffff">
                  <rect x="2" y="7" width="13" height="13" rx="3" />
                  <path d="M9 3h10a2 2 0 0 1 2 2v10" fill="none" stroke="#ffffff" strokeWidth="2" />
                </svg>
              </button>

              <span style={{ color: '#38bdf8', fontSize: 12, fontWeight: 800, minWidth: 42, textAlign: 'right' }}>
                {Math.round(activeSettings.transparency * 100)}%
              </span>
            </div>

            <p style={{
              margin: 0,
              textAlign: 'center',
              fontSize: 12,
              color: '#94a3b8',
              lineHeight: 1.4
            }}>
              Clear increases transparency; tinted enriches contrast and legibility across high-density content.
            </p>
          </div>
        </div>

        {/* ════════ RIGHT PANE: PRECISION OPTICS & MATRIX ════════ */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 20
        }}>
          {/* Glass Parameters Fine-Tuning */}
          <div style={{
            background: isDark ? '#131b2e' : '#ffffff',
            borderRadius: 24,
            padding: '24px 26px',
            border: isDark ? '1px solid #26334d' : '1px solid #e2e8f0',
            boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 2px 10px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: 20
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: isDark ? '#f8fafc' : '#0f172a' }}>
                Glass Optics & Refraction
              </h2>
              <span style={{ fontSize: 12, color: isDark ? '#94a3b8' : '#64748b' }}>
                Real-Time Hardware Accelerated
              </span>
            </div>

            {/* Blur Slider */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <label style={{ fontSize: 13, fontWeight: 700, color: isDark ? '#cbd5e1' : '#334155' }}>
                  Backdrop Blur Radius
                </label>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0284c7' }}>
                  {activeSettings.blur}px
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="60"
                step="1"
                value={activeSettings.blur}
                onChange={(e) => handleChange({ blur: parseInt(e.target.value, 10) })}
                style={{ width: '100%', cursor: 'pointer' }}
              />
            </div>

            {/* Tint Color Swatches + Custom Picker */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <label style={{ fontSize: 13, fontWeight: 700, color: isDark ? '#cbd5e1' : '#334155' }}>
                  Refraction Tint Palette
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, color: isDark ? '#94a3b8' : '#64748b' }}>Hex:</span>
                  <input
                    type="color"
                    value={activeSettings.tintColor || '#ffffff'}
                    onChange={(e) => handleChange({ tintColor: e.target.value })}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 6,
                      border: 'none',
                      cursor: 'pointer',
                      padding: 0,
                      background: 'none'
                    }}
                  />
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#0284c7' }}>
                    {activeSettings.tintColor}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {TINT_PALETTE.map((p) => {
                  const isSelected = (activeSettings.tintColor || '#ffffff').toLowerCase() === (p.color || '').toLowerCase();
                  return (
                    <button
                      key={p.color}
                      type="button"
                      onClick={() => handleChange({ tintColor: p.color })}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 12,
                        border: isSelected ? '2px solid #0284c7' : (isDark ? '1px solid #334155' : '1px solid #cbd5e1'),
                        background: isSelected ? (isDark ? '#082f49' : '#e0f2fe') : (isDark ? '#1e293b' : '#f8fafc'),
                        display: 'flex',
                        alignItems: 'center',
                        gap: 7,
                        cursor: 'pointer',
                        fontSize: 12,
                        fontWeight: 700,
                        color: isDark ? '#f8fafc' : '#0f172a',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span style={{
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        background: p.color,
                        border: '1px solid rgba(0,0,0,0.15)'
                      }} />
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Border Luminous Opacity Slider */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <label style={{ fontSize: 13, fontWeight: 700, color: isDark ? '#cbd5e1' : '#334155' }}>
                  Specular Rim Border Opacity
                </label>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0284c7' }}>
                  {Math.round(activeSettings.borderOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={activeSettings.borderOpacity}
                onChange={(e) => handleChange({ borderOpacity: parseFloat(e.target.value) })}
                style={{ width: '100%', cursor: 'pointer' }}
              />
            </div>

            {/* Shadow Depth Slider */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <label style={{ fontSize: 13, fontWeight: 700, color: isDark ? '#cbd5e1' : '#334155' }}>
                  Volumetric Shadow Depth
                </label>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0284c7' }}>
                  {Math.round(activeSettings.shadowIntensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={activeSettings.shadowIntensity}
                onChange={(e) => handleChange({ shadowIntensity: parseFloat(e.target.value) })}
                style={{ width: '100%', cursor: 'pointer' }}
              />
            </div>

            {/* Intensity Multiplier Slider */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <label style={{ fontSize: 13, fontWeight: 700, color: isDark ? '#cbd5e1' : '#334155' }}>
                  Glass Refraction Multiplier
                </label>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0284c7' }}>
                  {activeSettings.intensity?.toFixed(1) || '1.0'}x
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={activeSettings.intensity || 1.0}
                onChange={(e) => handleChange({ intensity: parseFloat(e.target.value) })}
                style={{ width: '100%', cursor: 'pointer' }}
              />
            </div>
          </div>

          {/* ─── Target Component Matrix (8 Categories) ─── */}
          <div style={{
            background: isDark ? '#131b2e' : '#ffffff',
            borderRadius: 24,
            padding: '24px 26px',
            border: isDark ? '1px solid #26334d' : '1px solid #e2e8f0',
            boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 2px 10px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: 16
          }}>
            <div>
              <h2 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 800, color: isDark ? '#f8fafc' : '#0f172a' }}>
                Component Target Matrix
              </h2>
              <p style={{ margin: 0, fontSize: 13, color: isDark ? '#94a3b8' : '#64748b' }}>
                Enable or disable liquid glass rendering for individual interface layers.
              </p>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: 10
            }}>
              {[
                { key: 'cards', label: 'Cards & Containers', icon: '🃏' },
                { key: 'buttons', label: 'Buttons & Controls', icon: '🔘' },
                { key: 'navigation', label: 'Navigation & Sidebar', icon: '🧭' },
                { key: 'modals', label: 'Modals & Dialogs', icon: '🪟' },
                { key: 'searchBars', label: 'Search Bars & Inputs', icon: '🔍' },
                { key: 'floatingControls', label: 'Floating Cart & Hub', icon: '🎈' },
                { key: 'notifications', label: 'Notifications & Alerts', icon: '🔔' },
                { key: 'author', label: 'Author & Distributor Badges', icon: '🛡️' }
              ].map((item) => {
                const isEnabled = activeSettings.applyTo?.[item.key] ?? true;
                return (
                  <div
                    key={item.key}
                    onClick={() => handleComponentToggle(item.key)}
                    style={{
                      cursor: 'pointer',
                      padding: '11px 14px',
                      borderRadius: 14,
                      border: isEnabled ? '1.5px solid #0284c7' : (isDark ? '1px solid #26334d' : '1px solid #e2e8f0'),
                      background: isEnabled ? (isDark ? '#082f49' : '#f0f9ff') : (isDark ? '#182238' : '#fafafa'),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <span style={{ fontSize: 17 }}>{item.icon}</span>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: isDark ? '#f1f5f9' : '#1e293b' }}>
                        {item.label}
                      </span>
                    </div>
                    <div style={{
                      width: 18,
                      height: 18,
                      borderRadius: '50%',
                      background: isEnabled ? '#0284c7' : 'transparent',
                      border: isEnabled ? 'none' : (isDark ? '2px solid #475569' : '2px solid #cbd5e1'),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      fontSize: 10.5,
                      fontWeight: 900
                    }}>
                      {isEnabled && '✓'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ─── Studio Action Dock ─── */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12
          }}>
            <button
              type="button"
              onClick={handleTestLiveNotification}
              style={{
                padding: '11px 18px',
                borderRadius: 12,
                border: '1px solid #0284c7',
                background: isDark ? 'rgba(2, 132, 199, 0.15)' : '#e0f2fe',
                color: '#0284c7',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                transition: 'all 0.15s ease'
              }}
            >
              <span>🔔</span>
              <span>Test Live Notification</span>
            </button>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={handleReset}
                style={{
                  padding: '11px 18px',
                  borderRadius: 12,
                  border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                  background: isDark ? '#1e293b' : '#ffffff',
                  color: isDark ? '#cbd5e1' : '#475569',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                Reset to Apple Defaults
              </button>

              <button
                type="button"
                onClick={() => {
                  if (showToast) showToast('✅ Liquid Glass settings saved globally!');
                }}
                style={{
                  padding: '11px 22px',
                  borderRadius: 12,
                  border: 'none',
                  background: 'linear-gradient(135deg, #0284c7 0%, #004b87 100%)',
                  color: '#ffffff',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
                  transition: 'all 0.15s ease'
                }}
              >
                Save & Apply
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── LIVE FLOATING GLASS TEST NOTIFICATION TOAST ─── */}
      <AnimatePresence>
        {liveTestToast && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 450, damping: 30 }}
            className="toast glass-toast"
            style={{
              position: 'fixed',
              bottom: 30,
              right: 30,
              maxWidth: 380,
              padding: '14px 18px',
              borderRadius: 20,
              background: previewBg,
              backdropFilter: `blur(${previewBlur}) saturate(180%)`,
              WebkitBackdropFilter: `blur(${previewBlur}) saturate(180%)`,
              border: previewBorder,
              boxShadow: previewShadow,
              zIndex: 999999,
              display: 'flex',
              alignItems: 'center',
              gap: 12
            }}
          >
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #0284c7 0%, #004b87 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: 18,
              flexShrink: 0
            }}>
              🔔
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: isDark ? '#f8fafc' : '#0f172a' }}>
                {liveTestToast.title}
              </div>
              <div style={{ fontSize: 11.5, color: isDark ? '#94a3b8' : '#64748b', marginTop: 2 }}>
                {liveTestToast.body}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveTestToast(null)}
              style={{
                background: 'none',
                border: 'none',
                color: isDark ? '#94a3b8' : '#64748b',
                cursor: 'pointer',
                fontSize: 14,
                padding: 4
              }}
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
