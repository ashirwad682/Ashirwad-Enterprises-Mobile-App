import React, { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { registerBrandVideo } from '../lib/videoPaletteEngine'

const VIDEO_SOURCES = [
  '/images/gurunanak_jayanti_logo.mp4',
  '/gurunanak_jayanti_logo.mp4',
  '/images/gurunanak_jayanti_logo_mobile.mp4',
  '/images/chhat_puja_logo.mp4',
  '/images/rath_video_logo.mp4'
]

export default function DynamicGlassBackground({ children, className = '' }) {
  const videoRef = useRef(null)
  const [sourceIdx, setSourceIdx] = useState(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      const mIdx = VIDEO_SOURCES.findIndex(s => s.includes('mobile') || s.includes('fast'))
      return mIdx >= 0 ? mIdx : 0
    }
    return 0
  })

  // ✦ Auto-start playback and connect with ambient palette engine
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    video.muted = true
    video.defaultMuted = true
    video.playsInline = true
    video.setAttribute('muted', '')
    video.setAttribute('playsinline', '')
    video.setAttribute('autoplay', '')

    const tryPlay = () => {
      if (video && video.paused) {
        const p = video.play()
        if (p !== undefined) {
          p.catch(() => {})
        }
      }
    }

    tryPlay()

    video.addEventListener('canplay', tryPlay)
    video.addEventListener('loadeddata', tryPlay)

    // Unlock playback on first user gesture if browser autoplay blocked
    const handleGesture = () => {
      tryPlay()
      window.removeEventListener('click', handleGesture)
      window.removeEventListener('touchstart', handleGesture)
      window.removeEventListener('keydown', handleGesture)
    }
    window.addEventListener('click', handleGesture, { passive: true })
    window.addEventListener('touchstart', handleGesture, { passive: true })
    window.addEventListener('keydown', handleGesture, { passive: true })

    const unregister = registerBrandVideo(video)

    return () => {
      video.removeEventListener('canplay', tryPlay)
      video.removeEventListener('loadeddata', tryPlay)
      window.removeEventListener('click', handleGesture)
      window.removeEventListener('touchstart', handleGesture)
      window.removeEventListener('keydown', handleGesture)
      if (typeof unregister === 'function') unregister()
    }
  }, [sourceIdx])

  const handleVideoError = () => {
    if (sourceIdx < VIDEO_SOURCES.length - 1) {
      setSourceIdx((prev) => prev + 1)
    }
  }

  return (
    <div
      className={`dynamic-glass-viewport ${className}`}
      style={{
        position: 'relative',
        minHeight: '100dvh',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'clamp(16px, 4vh, 36px) clamp(12px, 3vw, 20px)',
        overflowX: 'hidden',
        overflowY: 'auto',
        boxSizing: 'border-box'
      }}
    >
      {/* ✦ LAYER 1: Full-Screen Cinematic Brand Video Logo Ambient Background */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
          backgroundColor: '#0c1a2e',
          contain: 'strict',
          willChange: 'transform'
        }}
      >
        <video
          ref={videoRef}
          src={VIDEO_SOURCES[sourceIdx]}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          poster="/images/video_logo_poster.jpg"
          onError={handleVideoError}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'brightness(0.9) contrast(1.05)',
            transform: 'scale(1.01)',
            willChange: 'opacity'
          }}
        >
          {VIDEO_SOURCES.map((src, i) => (
            <source key={i} src={src} type="video/mp4" />
          ))}
        </video>

        {/* Ambient Dark Gradient Vignette for perfect text readability and depth */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'radial-gradient(ellipse at center, rgba(12, 26, 46, 0.04) 0%, rgba(10, 20, 36, 0.50) 100%)',
            pointerEvents: 'none'
          }}
        />

        {/* Subtle Atmospheric Top Light Wash */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '240px',
            background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, transparent 100%)',
            pointerEvents: 'none'
          }}
        />
      </div>

      {/* ✦ Main Form Card Viewport */}
      <div style={{ position: 'relative', zIndex: 1, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        {children}
      </div>

      {/* Pulsing Live Indicator Keyframe, High-Visibility Placeholders & Animated Brand Button */}
      <style>{`
        @keyframes pulseGlow {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(0.85); }
        }

        /* ✦ Signature Website Brand Animated CTA Button */
        @keyframes brandBtnGradientFlow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }

        @keyframes brandBtnRaySweep {
          0% { transform: translateX(-150%) skewX(-25deg); opacity: 0; }
          15% { opacity: 0.85; }
          40% { transform: translateX(250%) skewX(-25deg); opacity: 0.85; }
          41%, 100% { opacity: 0; transform: translateX(250%) skewX(-25deg); }
        }

        @keyframes brandBtnAuraGlow {
          0%, 100% {
            box-shadow: 0 8px 24px rgba(255, 103, 31, 0.42), 0 0 12px rgba(249, 178, 61, 0.28), inset 0 1px 1.5px rgba(255, 255, 255, 0.65);
          }
          50% {
            box-shadow: 0 12px 34px rgba(255, 103, 31, 0.68), 0 0 24px rgba(249, 178, 61, 0.55), inset 0 1px 1.5px rgba(255, 255, 255, 0.85);
          }
        }

        .brand-animated-btn {
          background: linear-gradient(135deg, #ff671f 0%, #ea580c 35%, #f9b23d 70%, #ff671f 100%) !important;
          background-size: 240% 240% !important;
          animation: brandBtnGradientFlow 4s ease infinite, brandBtnAuraGlow 2.5s infinite ease-in-out !important;
          border: 1.2px solid rgba(255, 255, 255, 0.45) !important;
          position: relative !important;
          overflow: hidden !important;
          color: #ffffff !important;
          font-weight: 800 !important;
          letter-spacing: 0.03em !important;
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45) !important;
        }

        .brand-animated-btn::after {
          content: '';
          position: absolute;
          top: -20%;
          left: 0;
          width: 50%;
          height: 140%;
          background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.55) 50%, transparent 100%);
          animation: brandBtnRaySweep 2.8s infinite cubic-bezier(0.4, 0, 0.2, 1);
          pointer-events: none;
        }

        .brand-animated-btn:hover:not(:disabled) {
          filter: brightness(1.08);
        }

        /* Crystal-Clear, High-Contrast Placeholders in Glass Cards */
        .dynamic-glass-viewport input::placeholder,
        .dynamic-glass-viewport textarea::placeholder,
        .glass-auth-input::placeholder {
          color: rgba(255, 255, 255, 0.90) !important;
          opacity: 1 !important;
          font-weight: 500 !important;
          letter-spacing: 0.02em;
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
        }
        .dynamic-glass-viewport input::-webkit-input-placeholder,
        .dynamic-glass-viewport textarea::-webkit-input-placeholder,
        .glass-auth-input::-webkit-input-placeholder {
          color: rgba(255, 255, 255, 0.90) !important;
          opacity: 1 !important;
          font-weight: 500 !important;
          letter-spacing: 0.02em;
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
        }
        .dynamic-glass-viewport input::-moz-placeholder,
        .dynamic-glass-viewport textarea::-moz-placeholder,
        .glass-auth-input::-moz-placeholder {
          color: rgba(255, 255, 255, 0.90) !important;
          opacity: 1 !important;
          font-weight: 500 !important;
          letter-spacing: 0.02em;
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
        }
        .dynamic-glass-viewport input:-ms-input-placeholder,
        .dynamic-glass-viewport textarea:-ms-input-placeholder,
        .glass-auth-input:-ms-input-placeholder {
          color: rgba(255, 255, 255, 0.90) !important;
          opacity: 1 !important;
          font-weight: 500 !important;
          letter-spacing: 0.02em;
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
        }
      `}</style>
    </div>
  )
}

/**
 * ✦ SplitDateTimeBar
 * Balanced header row with Date on the LEFT side of the Logo, Brand Logo in the CENTER,
 * and Live Time on the RIGHT side of the Logo.
 */
export function SplitDateTimeBar({ showLogo = true, logoSize = 52, style = {} }) {
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date())
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  const monthShort = now.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()
  const dayName = now.toLocaleDateString('en-US', { weekday: 'long' })
  const formattedDate = now.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })

  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  })

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 'clamp(6px, 1.8vw, 10px)',
        marginBottom: 16,
        width: '100%',
        boxSizing: 'border-box',
        color: '#ffffff',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        ...style
      }}
    >
      {/* LEFT SIDE: Date with Authentic Calendar Flip-Badge */}
      <div style={{
        flex: 1,
        minWidth: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 7,
        padding: '6px 8px',
        borderRadius: 14,
        background: 'rgba(255, 255, 255, 0.04)',
        border: '1px solid rgba(255, 255, 255, 0.22)',
        boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.2), 0 2px 8px rgba(0, 0, 0, 0.12)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        boxSizing: 'border-box'
      }}>
        {/* Calendar Flip Badge */}
        <div style={{
          width: 28,
          height: 28,
          borderRadius: 7,
          background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.20) 0%, rgba(255, 255, 255, 0.08) 100%)',
          border: '1px solid rgba(255, 255, 255, 0.40)',
          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.18)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-start',
          overflow: 'hidden',
          flexShrink: 0
        }}>
          {/* Calendar top red banner */}
          <div style={{
            width: '100%',
            height: 8.5,
            background: 'linear-gradient(90deg, #ef4444 0%, #dc2626 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <span style={{ fontSize: 6, color: '#ffffff', fontWeight: 900, letterSpacing: '0.04em', lineHeight: 1 }}>
              {monthShort}
            </span>
          </div>
          {/* Day number */}
          <span style={{ fontSize: 11, fontWeight: 900, color: '#ffffff', lineHeight: 1.15, marginTop: 1, textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}>
            {now.getDate()}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span style={{
            fontSize: 8.5,
            fontWeight: 800,
            color: 'rgba(255, 255, 255, 0.78)',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            lineHeight: 1.1,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            {dayName}
          </span>
          <span style={{
            fontSize: 11,
            fontWeight: 800,
            color: '#ffffff',
            letterSpacing: '0.02em',
            lineHeight: 1.25,
            textShadow: '0 1px 3px rgba(0, 0, 0, 0.45)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            {formattedDate}
          </span>
        </div>
      </div>

      {/* CENTER: Official Brand Logo Badge */}
      {showLogo && (
        <Link
          to="/"
          style={{
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
          title="Ashirwad Enterprises Home"
        >
          <BrandLogoBadge size={logoSize} style={{ margin: 0 }} />
        </Link>
      )}

      {/* RIGHT SIDE: Time with Live Indicator & Alarm Badge */}
      <div style={{
        flex: 1,
        minWidth: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 7,
        padding: '6px 8px',
        borderRadius: 14,
        background: 'rgba(255, 255, 255, 0.04)',
        border: '1px solid rgba(255, 255, 255, 0.22)',
        boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.2), 0 2px 8px rgba(0, 0, 0, 0.12)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        boxSizing: 'border-box'
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, lineHeight: 1.1 }}>
            <span
              style={{
                display: 'inline-block',
                width: 6,
                height: 6,
                borderRadius: '50%',
                backgroundColor: '#22c55e',
                boxShadow: '0 0 8px #22c55e, 0 0 12px rgba(34, 197, 94, 0.7)',
                animation: 'pulseGlow 1.8s infinite ease-in-out'
              }}
            />
            <span style={{
              fontSize: 8.5,
              fontWeight: 800,
              color: '#4ade80',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              textShadow: '0 0 6px rgba(74, 222, 128, 0.5)'
            }}>
              LIVE
            </span>
          </div>
          <span style={{
            fontSize: 11.5,
            fontWeight: 800,
            color: '#ffffff',
            letterSpacing: '0.02em',
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.25,
            fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, monospace",
            textShadow: '0 1px 3px rgba(0, 0, 0, 0.45)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            {formattedTime}
          </span>
        </div>

        {/* Alarm Clock Badge Icon */}
        <div style={{
          width: 28,
          height: 28,
          borderRadius: 7,
          background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.20) 0%, rgba(255, 255, 255, 0.08) 100%)',
          border: '1px solid rgba(255, 255, 255, 0.40)',
          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.18)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 13,
          flexShrink: 0
        }}>
          ⏰
        </div>
      </div>
    </div>
  )
}

/**
 * ✦ GlassRememberMe
 * Ultra-smooth, professional animated checkbox for "Remember me".
 * Replaces native OS checkboxes with a polished custom glass checkbox:
 * - Vibrant Saffron-Amber brand gradient when checked
 * - Pure white animated SVG spring checkmark (no dark native tick)
 * - Frosted glass border and subtle depth when unchecked
 * - Keyboard accessible (Space/Enter) + smooth hover & active micro-interactions
 */
export function GlassRememberMe({
  checked,
  onChange,
  label = 'Remember me',
  id = 'remember-me-toggle',
  style = {}
}) {
  const [isFocused, setIsFocused] = useState(false)

  const toggle = () => {
    if (typeof onChange === 'function') {
      onChange(!checked)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      toggle()
    }
  }

  return (
    <label
      htmlFor={id}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        cursor: 'pointer',
        userSelect: 'none',
        fontSize: 13,
        color: 'rgba(255, 255, 255, 0.92)',
        fontWeight: 500,
        position: 'relative',
        transition: 'color 0.15s ease',
        ...style
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.color = '#ffffff'
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.color = 'rgba(255, 255, 255, 0.92)'
      }}
    >
      {/* Hidden real input for accessibility */}
      <input
        type="checkbox"
        id={id}
        checked={Boolean(checked)}
        onChange={(e) => {
          if (typeof onChange === 'function') {
            onChange(e.target.checked)
          }
        }}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onKeyDown={handleKeyDown}
        style={{
          position: 'absolute',
          opacity: 0,
          width: 0,
          height: 0,
          pointerEvents: 'none'
        }}
      />

      {/* Custom Animated Checkbox Box */}
      <motion.span
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.9 }}
        transition={{ type: 'spring', stiffness: 500, damping: 25 }}
        style={{
          width: 18,
          height: 18,
          borderRadius: 5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: checked
            ? 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)'
            : 'rgba(255, 255, 255, 0.08)',
          border: checked
            ? '1.5px solid #ff9248'
            : isFocused
            ? '1.5px solid rgba(255, 255, 255, 0.85)'
            : '1.5px solid rgba(255, 255, 255, 0.40)',
          boxShadow: checked
            ? '0 2px 10px rgba(255, 103, 31, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.4)'
            : isFocused
            ? '0 0 0 3px rgba(255, 255, 255, 0.25)'
            : 'inset 0 1px 2px rgba(0, 0, 0, 0.2)',
          cursor: 'pointer',
          flexShrink: 0,
          transition: 'background 0.2s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.2s ease, box-shadow 0.2s ease'
        }}
      >
        <AnimatePresence>
          {checked && (
            <motion.svg
              key="check"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 550, damping: 28 }}
              width="11"
              height="11"
              viewBox="0 0 12 12"
              fill="none"
              style={{ pointerEvents: 'none' }}
            >
              <path
                d="M2.5 6.2L4.8 8.8L9.5 3.5"
                stroke="#ffffff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </motion.svg>
          )}
        </AnimatePresence>
      </motion.span>

      <span>{label}</span>
    </label>
  )
}

/**
 * ✦ BrandLogoBadge
 * Displays the official Ashirwad Enterprises brand logo emblem with gold glow and glass border.
 * Replaces the small video box at the card header with the authoritative static corporate brand logo.
 */
export function BrandLogoBadge({ size = 52, style = {} }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        margin: '0 auto',
        borderRadius: '50%',
        padding: 3,
        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.18) 0%, rgba(212, 155, 56, 0.35) 100%)',
        border: '1.5px solid rgba(220, 192, 140, 0.7)',
        boxShadow: '0 8px 22px rgba(0, 0, 0, 0.35), 0 0 16px rgba(212, 155, 56, 0.28)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        boxSizing: 'border-box',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
        ...style
      }}
    >
      <img
        src="/ashirwad_logo.png"
        alt="Ashirwad Enterprises Brand Logo"
        onError={(e) => {
          e.currentTarget.src = '/ashirwad_logo_icon.png'
        }}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          borderRadius: '50%',
          filter: 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.25))'
        }}
      />
    </div>
  )
}
