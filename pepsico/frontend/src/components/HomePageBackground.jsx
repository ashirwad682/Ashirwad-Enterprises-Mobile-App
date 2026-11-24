import React from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../theme/ThemeContext';

/**
 * HomePageBackground
 * Unified visual background foundation modeled directly from the Home page (Landing.jsx).
 *
 * Visual Features:
 * 1. Warm off-white / light cream multi-stop atmospheric gradient canvas (#faf7f2 -> #fdfbf7 -> #f7f4ed -> #faf7f2)
 *    Dark mode: #0b1120 -> #0f172a -> #0d1527
 * 2. Subtle perspective mesh grid texture (48px x 48px with soft radial vignette mask)
 * 3. Signature ambient lighting glow blooms:
 *    - Saffron / gold warm aura (top-left)
 *    - Sapphire / navy cool aura (bottom-right)
 *    - Emerald / green fresh aura (center-right)
 * 4. Ultra-smooth, GPU-accelerated fixed backdrop with zero layout shifts on desktop, tablet, and mobile.
 */
export default function HomePageBackground() {
  const { isDark } = useTheme();
  const { pathname } = useLocation();

  // Authentication portals (Login, Register, etc.) render their own full-screen cinematic video portal
  const isAuthPortal = pathname === '/login'
    || pathname === '/register'
    || pathname === '/admin/login'
    || pathname === '/admin'
    || pathname === '/manager-login'
    || pathname === '/warehouse-login'
    || pathname === '/delivery-login';

  if (isAuthPortal) {
    return null;
  }

  return (
    <div
      className="home-ambient-background-layer no-print"
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 0,
        overflow: 'hidden',
        contain: 'strict',
      }}
    >
      {/* 1. Base Gradient Canvas */}
      <div
        className="home-ambient-base"
        style={{
          position: 'absolute',
          inset: 0,
          background: isDark
            ? 'linear-gradient(180deg, #0b1120 0%, #0f172a 60%, #0d1527 100%)'
            : 'linear-gradient(180deg, #f0ebe1 0%, #f6f2ea 25%, #ece6db 70%, #f0ebe1 100%)',
          transition: 'background 0.5s ease',
        }}
      />

      {/* 2. Delicate Home Page Perspective Mesh Grid */}
      <div
        className="home-ambient-grid"
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: isDark
            ? 'linear-gradient(rgba(255, 255, 255, 0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.035) 1px, transparent 1px)'
            : 'linear-gradient(rgba(226, 218, 204, 0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(226, 218, 204, 0.22) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          opacity: isDark ? 0.45 : 0.75,
          maskImage: 'radial-gradient(ellipse at 50% 35%, black 45%, transparent 85%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 50% 35%, black 45%, transparent 85%)',
        }}
      />

      {/* 3. Ambient Lighting Glow Bloom: Saffron / Sunlit Warm Amber (Top-Left) */}
      <div
        className="home-ambient-orb"
        style={{
          position: 'absolute',
          top: '-8%',
          left: '-6%',
          width: '45vw',
          height: '45vw',
          maxWidth: '620px',
          maxHeight: '620px',
          minWidth: '280px',
          minHeight: '280px',
          borderRadius: '50%',
          background: isDark
            ? 'radial-gradient(circle, rgba(245, 158, 11, 0.24) 0%, rgba(251, 146, 60, 0.12) 40%, transparent 70%)'
            : 'radial-gradient(circle, rgba(251, 146, 60, 0.22) 0%, rgba(254, 215, 170, 0.14) 40%, transparent 70%)',
          filter: 'blur(50px)',
        }}
      />

      {/* 4. Ambient Lighting Glow Bloom: Radiant Azure Sky Crystal Blue (Upper-Right) */}
      <div
        className="home-ambient-orb"
        style={{
          position: 'absolute',
          top: '12%',
          right: '-4%',
          width: '42vw',
          height: '42vw',
          maxWidth: '560px',
          maxHeight: '560px',
          minWidth: '260px',
          minHeight: '260px',
          borderRadius: '50%',
          background: isDark
            ? 'radial-gradient(circle, rgba(56, 189, 248, 0.26) 0%, rgba(186, 230, 253, 0.12) 45%, transparent 70%)'
            : 'radial-gradient(circle, rgba(56, 189, 248, 0.24) 0%, rgba(186, 230, 253, 0.16) 45%, transparent 70%)',
          filter: 'blur(45px)',
        }}
      />

      {/* 5. Ambient Lighting Glow Bloom: Pastel Rose / Soft Peach (Lower-Left) */}
      <div
        className="home-ambient-orb"
        style={{
          position: 'absolute',
          bottom: '5%',
          left: '-6%',
          width: '46vw',
          height: '46vw',
          maxWidth: '600px',
          maxHeight: '600px',
          minWidth: '280px',
          minHeight: '280px',
          borderRadius: '50%',
          background: isDark
            ? 'radial-gradient(circle, rgba(168, 85, 247, 0.18) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(244, 114, 182, 0.18) 0%, rgba(254, 205, 211, 0.10) 45%, transparent 70%)',
          filter: 'blur(55px)',
        }}
      />

      {/* 6. Ambient Lighting Glow Bloom: Emerald / Fresh Accent (Center-Right) */}
      <div
        className="home-ambient-orb"
        style={{
          position: 'absolute',
          top: '46%',
          right: '8%',
          width: '36vw',
          height: '36vw',
          maxWidth: '480px',
          maxHeight: '480px',
          minWidth: '220px',
          minHeight: '220px',
          borderRadius: '50%',
          background: isDark
            ? 'radial-gradient(circle, rgba(16, 185, 129, 0.08) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(4, 106, 56, 0.045) 0%, transparent 70%)',
          filter: 'blur(45px)',
        }}
      />
    </div>
  );
}
