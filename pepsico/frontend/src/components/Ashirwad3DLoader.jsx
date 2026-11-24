import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

/**
 * Ashirwad3DLoader - Advanced 3D/8D Inspired Loading Experience
 * Features:
 * - Official 24-petal scalloped stamp seal with crimson ribbon & gold trim
 * - 3D Gyroscopic dual orbital rings with floating energy beacons
 * - Dynamic 3D perspective levitation physics with realistic floor depth shadow
 * - Anti-flicker delay timer (avoids flashing on instant-loading cached content)
 * - Smooth Framer Motion entrance & exit transitions
 * - Fully responsive across mobile, tablet, and desktop
 */
export default function Ashirwad3DLoader({
  message = 'Loading your workspace…',
  subMessage = 'AUTHORIZED DISTRIBUTOR PARTNER',
  compact = false,
  minHeight = '420px',
  delayMs = 120, // Anti-flicker threshold: only render if loading exceeds 120ms
  fullscreen = false,
  showText = true,
  showProgressBar = true,
  padding = null,
  isSpeaking = false,
  isListening = false,
  isThinking = false,
  onClick = null
}) {
  const [shouldRender, setShouldRender] = useState(delayMs <= 0)

  useEffect(() => {
    if (delayMs <= 0) {
      setShouldRender(true)
      return
    }
    const timer = setTimeout(() => {
      setShouldRender(true)
    }, delayMs)
    return () => clearTimeout(timer)
  }, [delayMs])

  if (!shouldRender) {
    return null
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        onClick={onClick}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: fullscreen ? '100vh' : minHeight,
          width: '100%',
          padding: padding !== null ? padding : (compact ? '20px 16px' : '36px 24px'),
          position: fullscreen ? 'fixed' : 'relative',
          top: fullscreen ? 0 : 'auto',
          left: fullscreen ? 0 : 'auto',
          right: fullscreen ? 0 : 'auto',
          bottom: fullscreen ? 0 : 'auto',
          zIndex: fullscreen ? 99999 : 'auto',
          background: fullscreen ? 'rgba(248, 250, 252, 0.96)' : 'transparent',
          backdropFilter: fullscreen ? 'blur(16px)' : 'none',
          WebkitBackdropFilter: fullscreen ? 'blur(16px)' : 'none',
          perspective: 1200,
          WebkitPerspective: 1200,
          boxSizing: 'border-box',
          cursor: onClick ? 'pointer' : 'default'
        }}
        role="status"
        aria-live="polite"
        aria-label={message}
      >
        <style>{`
          @keyframes sealFloat3D {
            0%, 100% {
              transform: translateY(0px) rotateX(12deg) rotateY(-10deg) scale(1);
            }
            50% {
              transform: translateY(-12px) rotateX(4deg) rotateY(10deg) scale(1.02);
            }
          }
          @keyframes sealSpecularSweep {
            0% {
              transform: translateX(-160%) rotate(25deg);
            }
            40%, 100% {
              transform: translateX(190%) rotate(25deg);
            }
          }
          @keyframes orbitGyroX {
            0% { transform: rotateX(68deg) rotateZ(0deg); }
            100% { transform: rotateX(68deg) rotateZ(360deg); }
          }
          @keyframes orbitGyroY {
            0% { transform: rotateY(68deg) rotateZ(360deg); }
            100% { transform: rotateY(68deg) rotateZ(0deg); }
          }
          @keyframes pulseAura {
            0%, 100% { transform: scale(0.92); opacity: 0.35; }
            50% { transform: scale(1.18); opacity: 0.8; }
          }
          @keyframes goldTextShine {
            0% { background-position: -200% 0; }
            100% { background-position: 200% 0; }
          }
          .ashirwad-3d-title {
            background: linear-gradient(135deg, #b91c1c 0%, #dc2626 30%, #f59e0b 50%, #dc2626 70%, #991b1b 100%);
            background-size: 200% auto;
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            animation: goldTextShine 3.5s linear infinite;
          }
        `}</style>

        {/* Master 3D Stage */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            transformStyle: 'preserve-3d',
            WebkitTransformStyle: 'preserve-3d'
          }}
        >
          {/* Divine Background Glow Bloom */}
          <div
            style={{
              position: 'absolute',
              width: compact ? 200 : 280,
              height: compact ? 200 : 280,
              borderRadius: '50%',
              background: isSpeaking
                ? 'radial-gradient(circle, rgba(234, 88, 12, 0.28) 0%, rgba(2, 132, 199, 0.2) 35%, rgba(10, 29, 83, 0) 70%)'
                : isListening
                  ? 'radial-gradient(circle, rgba(16, 185, 129, 0.25) 0%, rgba(56, 189, 248, 0.18) 35%, rgba(10, 29, 83, 0) 70%)'
                  : isThinking
                    ? 'radial-gradient(circle, rgba(245, 158, 11, 0.3) 0%, rgba(220, 38, 38, 0.2) 35%, rgba(10, 29, 83, 0) 70%)'
                    : 'radial-gradient(circle, rgba(220, 38, 38, 0.18) 0%, rgba(245, 158, 11, 0.12) 35%, rgba(10, 29, 83, 0) 70%)',
              filter: 'blur(20px)',
              animation: isSpeaking
                ? 'pulseAura 1.8s ease-in-out infinite'
                : isThinking
                  ? 'pulseAura 1.2s ease-in-out infinite'
                  : isListening
                    ? 'pulseAura 2.2s ease-in-out infinite'
                    : 'pulseAura 3s ease-in-out infinite',
              pointerEvents: 'none',
              zIndex: 0
            }}
          />

          {/* 3D Seal Assembly with 3D Float Animation */}
          <div
            style={{
              position: 'relative',
              width: compact ? 130 : 175,
              height: compact ? 130 : 175,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transformStyle: 'preserve-3d',
              WebkitTransformStyle: 'preserve-3d',
              animation: isSpeaking
                ? 'sealFloat3D 2.5s ease-in-out infinite'
                : isThinking
                  ? 'sealFloat3D 1.8s ease-in-out infinite'
                  : isListening
                    ? 'sealFloat3D 3.5s ease-in-out infinite'
                    : 'sealFloat3D 4.5s ease-in-out infinite'
            }}
          >
            {/* 3D Gyroscopic Orbital Ring (Gold/Amber) */}
            <div
              style={{
                position: 'absolute',
                width: '120%',
                height: '120%',
                borderRadius: '50%',
                border: '2px dashed rgba(245, 158, 11, 0.65)',
                boxShadow: '0 0 20px rgba(245, 158, 11, 0.3)',
                animation: isSpeaking
                  ? 'orbitGyroX 4.5s linear infinite'
                  : isThinking
                    ? 'orbitGyroX 2.2s linear infinite'
                    : isListening
                      ? 'orbitGyroX 6s linear infinite'
                      : 'orbitGyroX 10s linear infinite',
                pointerEvents: 'none'
              }}
            />

            {/* 3D Gyroscopic Orbital Ring (Navy / Blue) */}
            <div
              style={{
                position: 'absolute',
                width: '108%',
                height: '108%',
                borderRadius: '50%',
                border: '2px solid rgba(2, 132, 199, 0.4)',
                borderTopColor: '#38bdf8',
                borderBottomColor: '#0284c7',
                animation: isSpeaking
                  ? 'orbitGyroY 3.5s linear infinite'
                  : isThinking
                    ? 'orbitGyroY 1.8s linear infinite'
                    : isListening
                      ? 'orbitGyroY 5s linear infinite'
                      : 'orbitGyroY 7s linear infinite',
                pointerEvents: 'none'
              }}
            />

            {/* Main Scalloped 3D Medal Seal */}
            <div
              style={{
                position: 'relative',
                width: compact ? 115 : 150,
                height: compact ? 115 : 150,
                borderRadius: '50%',
                background: '#ffffff',
                boxShadow: '0 20px 45px -8px rgba(15, 23, 42, 0.22), 0 0 0 1px rgba(226, 232, 240, 0.9), inset 0 2px 4px rgba(255, 255, 255, 0.9)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                transformStyle: 'preserve-3d',
                WebkitTransformStyle: 'preserve-3d',
                zIndex: 3
              }}
            >
              {/* Scalloped Vector Graphics Logo Seal */}
              <svg
                viewBox="0 0 240 240"
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'block'
                }}
              >
                <defs>
                  {/* Upper Text Arc Path */}
                  <path
                    id="textArcTop"
                    d="M 38 120 A 82 82 0 0 1 202 120"
                    fill="none"
                  />
                  {/* Crimson Ribbon Gradient */}
                  <linearGradient id="crimsonBannerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#b91c1c" />
                    <stop offset="35%" stopColor="#dc2626" />
                    <stop offset="65%" stopColor="#ef4444" />
                    <stop offset="100%" stopColor="#b91c1c" />
                  </linearGradient>

                  {/* Gold Trim Gradient */}
                  <linearGradient id="goldTrimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fef08a" />
                    <stop offset="30%" stopColor="#fbbf24" />
                    <stop offset="70%" stopColor="#d97706" />
                    <stop offset="100%" stopColor="#92400e" />
                  </linearGradient>

                  {/* Scalloped Edge Shape Definition (24 Petals) */}
                  <path
                    id="scallopedEdge"
                    d="
                      M 120 10
                      C 126 10, 131 15, 137 16
                      C 143 17, 150 14, 155 17
                      C 160 20, 163 27, 168 31
                      C 173 35, 180 34, 184 39
                      C 188 44, 188 51, 192 56
                      C 196 61, 203 64, 206 70
                      C 209 76, 206 83, 208 89
                      C 210 95, 216 100, 217 106
                      C 218 112, 214 118, 214 124
                      C 214 130, 218 136, 217 142
                      C 216 148, 210 153, 208 159
                      C 206 165, 209 172, 206 178
                      C 203 184, 196 187, 192 192
                      C 188 197, 188 204, 184 209
                      C 180 214, 173 213, 168 217
                      C 163 221, 160 228, 155 231
                      C 150 234, 143 231, 137 232
                      C 131 233, 126 238, 120 238
                      C 114 238, 109 233, 103 232
                      C 97 231, 90 234, 85 231
                      C 80 228, 77 221, 72 217
                      C 67 213, 60 214, 56 209
                      C 52 204, 52 197, 48 192
                      C 44 187, 37 184, 34 178
                      C 31 172, 34 165, 32 159
                      C 30 153, 24 148, 23 142
                      C 22 136, 26 130, 26 124
                      C 26 118, 22 112, 23 106
                      C 24 100, 30 95, 32 89
                      C 34 83, 31 76, 34 70
                      C 37 64, 44 61, 48 56
                      C 52 51, 52 44, 56 39
                      C 60 34, 67 35, 72 31
                      C 77 27, 80 20, 85 17
                      C 90 14, 97 17, 103 16
                      C 109 15, 114 10, 120 10 Z
                    "
                  />
                </defs>

                {/* Scalloped White Medal Base */}
                <use href="#scallopedEdge" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />

                {/* Inner Circular Red Border Ring */}
                <circle
                  cx="120"
                  cy="120"
                  r="82"
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="2.5"
                  strokeDasharray="none"
                />

                {/* Upper Arched Blue Text: ASHIRWAD ENTERPRISES */}
                <text
                  fontSize="12.5"
                  fontWeight="900"
                  fill="#0369a1"
                  letterSpacing="1.2"
                  style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                >
                  <textPath href="#textArcTop" startOffset="50%" textAnchor="middle">
                    ASHIRWAD ENTERPRISES
                  </textPath>
                </text>

                {/* Central Crimson Hexagonal Ribbon Banner */}
                {/* Outer Gold Border for Ribbon */}
                <polygon
                  points="18,120 40,84 200,84 222,120 200,156 40,156"
                  fill="url(#goldTrimGrad)"
                  filter="drop-shadow(0 4px 6px rgba(185,28,28,0.35))"
                />
                {/* Inner Crimson Banner Body */}
                <polygon
                  points="22,120 42,88 198,88 218,120 198,152 42,152"
                  fill="url(#crimsonBannerGrad)"
                />

                {/* Center Embossed Bold Typography: ASHIRWAD */}
                <text
                  x="120"
                  y="129"
                  textAnchor="middle"
                  fontSize="27"
                  fontWeight="900"
                  fill="#ffffff"
                  letterSpacing="1.8"
                  style={{
                    fontFamily: 'system-ui, -apple-system, sans-serif',
                    filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.45))'
                  }}
                >
                  ASHIRWAD
                </text>

                {/* Registered Trademark Symbol ® */}
                <text
                  x="195"
                  y="166"
                  fontSize="9"
                  fontWeight="800"
                  fill="#0369a1"
                >
                  ®
                </text>

                {/* Lower Bold Red Typography: ENTERPRISES */}
                <text
                  x="120"
                  y="186"
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="900"
                  fill="#dc2626"
                  letterSpacing="2.4"
                  style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                >
                  ENTERPRISES
                </text>
              </svg>

              {/* Specular 3D Light Sheen Sweep Overlay */}
              <div
                style={{
                  position: 'absolute',
                  top: '-50%',
                  left: '-50%',
                  width: '200%',
                  height: '200%',
                  background: 'linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.7) 50%, transparent 60%)',
                  animation: 'sealSpecularSweep 3.2s infinite ease-in-out',
                  pointerEvents: 'none',
                  zIndex: 5
                }}
              />
            </div>

            {/* Floating Energy Particle 1 */}
            <motion.div
              animate={{
                scale: [1, 1.3, 1],
                opacity: [0.6, 1, 0.6]
              }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                position: 'absolute',
                top: 8,
                right: 14,
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: '#fbbf24',
                boxShadow: '0 0 10px #fbbf24',
                zIndex: 6
              }}
            />

            {/* Floating Energy Particle 2 */}
            <motion.div
              animate={{
                scale: [1.3, 0.9, 1.3],
                opacity: [0.8, 0.4, 0.8]
              }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                position: 'absolute',
                bottom: 12,
                left: 12,
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: '#ef4444',
                boxShadow: '0 0 8px #ef4444',
                zIndex: 6
              }}
            />
          </div>

          {/* 3D Realistic Soft Floor Shadow */}
          <div
            style={{
              width: compact ? 95 : 135,
              height: 14,
              background: 'radial-gradient(ellipse, rgba(15, 23, 42, 0.2) 0%, rgba(15, 23, 42, 0) 70%)',
              borderRadius: '50%',
              marginTop: 8,
              filter: 'blur(4px)'
            }}
          />

          {/* Brand Text & Live Status Message */}
          {showText && (
            <div style={{ marginTop: 18, textAlign: 'center', display: 'grid', gap: 6 }}>
              <div
                className="ashirwad-3d-title"
                style={{
                  fontSize: compact ? 15 : 18,
                  fontWeight: 900,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  filter: 'drop-shadow(0 2px 4px rgba(220, 38, 38, 0.15))'
                }}
              >
                Ashirwad Enterprises
              </div>

              <div
                style={{
                  fontSize: compact ? 10 : 11,
                  fontWeight: 700,
                  color: '#64748b',
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase'
                }}
              >
                {subMessage}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  marginTop: 4,
                  fontSize: compact ? 13 : 14,
                  fontWeight: 600,
                  color: '#1e293b'
                }}
              >
                <span
                  style={{
                    display: 'inline-block',
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: '#dc2626',
                    boxShadow: '0 0 8px #dc2626'
                  }}
                />
                <span>{message}</span>
              </div>
            </div>
          )}

          {/* High-Tech Shimmering Progress Bar */}
          {showProgressBar && (
            <div
              style={{
                width: compact ? 160 : 220,
                height: 4,
                background: '#e2e8f0',
                borderRadius: 999,
                overflow: 'hidden',
                marginTop: 14,
                position: 'relative',
                boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)'
              }}
            >
              <motion.div
                animate={{
                  x: ['-100%', '100%']
                }}
                transition={{
                  duration: 1.3,
                  repeat: Infinity,
                  ease: 'easeInOut'
                }}
                style={{
                  width: '55%',
                  height: '100%',
                  background: 'linear-gradient(90deg, #0284c7 0%, #dc2626 50%, #f59e0b 100%)',
                  borderRadius: 999,
                  boxShadow: '0 0 8px rgba(220, 38, 38, 0.6)'
                }}
              />
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
