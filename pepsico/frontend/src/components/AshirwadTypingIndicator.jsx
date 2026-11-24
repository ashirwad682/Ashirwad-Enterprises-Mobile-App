import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

/**
 * AshirwadTypingIndicator
 * A high-end, 3D animated typing & thought indicator for Ashirwad AI Assistant.
 * 
 * Features:
 * - 3D Gyroscopic animated floating Ashirwad Enterprises logo coin with depth physics
 * - Dual rotating cyber-gold and electric-cyan micro-orbital rings
 * - Specular light sweep across the 3D logo emblem
 * - Synchronized floor depth shadow that scales with 3D levitation
 * - Holographic gradient text shimmer for "Ashirwad AI is typing"
 * - Intelligent rotating AI thought phase sub-indicators ("Analyzing inventory...", "Synthesizing...", etc.)
 * - 3D bouncing sphere beads with specular highlights and micro-bounce shadows
 * - Ultra-premium glassmorphic pill with iridescent border glow and backdrop blur
 */
export default function AshirwadTypingIndicator({
  customMessage = null,
  showPhases = true,
  userQuery = '',
  onCancel = null
}) {
  const [phaseIndex, setPhaseIndex] = useState(0)

  // Enterprise dynamic AI thought phases tailored to user question
  const getDynamicPhases = (query) => {
    const lower = String(query || '').toLowerCase().trim()
    if (/\b(?:order|track|driver|delivery\s*partner|status|last\s*order|recent\s*order)\b/i.test(lower)) {
      return [
        'Retrieving latest order details…',
        'Checking Patna Central Hub dispatch status…',
        'Synthesizing order tracking…'
      ]
    }
    if (/\b(?:stock|inventory|product|catalog|available|pepsi|sting|dew|lays)\b/i.test(lower)) {
      return [
        'Checking Patna warehouse inventory levels…',
        'Verifying SKU stock & wholesale pricing…',
        'Synthesizing stock breakdown…'
      ]
    }
    if (/\b(?:discount|slab|offer|deal|final\s*price|calculate|how\s*much\s*i\s*pay)\b/i.test(lower)) {
      return [
        'Fetching active wholesale volume slabs…',
        'Calculating discount tier thresholds…',
        'Synthesizing net payable pricing…'
      ]
    }
    if (/\b(?:invoice|tax|gst|bill)\b/i.test(lower)) {
      return [
        'Accessing GST tax invoice guidelines…',
        'Verifying digital invoice records…',
        'Synthesizing step-by-step instructions…'
      ]
    }
    if (/\b(?:date|time|timing|schedule)\b/i.test(lower)) {
      return [
        'Verifying Indian Standard Time & calendar…',
        'Checking Patna warehouse operating status…',
        'Synthesizing date response…'
      ]
    }
    return [
      'Connecting to live distributor database…',
      'Analyzing catalog & promotional offers…',
      'Synthesizing verified solution…'
    ]
  }

  const AI_PHASES = getDynamicPhases(userQuery)

  useEffect(() => {
    if (!showPhases) return
    setPhaseIndex(0)
    const interval = setInterval(() => {
      setPhaseIndex((prev) => (prev + 1) % AI_PHASES.length)
    }, 2000)
    return () => clearInterval(interval)
  }, [showPhases, userQuery])

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.94 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        gap: 6,
        padding: '9px 14px 9px 10px',
        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.97) 0%, rgba(255, 247, 237, 0.94) 55%, rgba(254, 242, 242, 0.92) 100%)',
        backdropFilter: 'blur(20px) saturate(190%)',
        WebkitBackdropFilter: 'blur(20px) saturate(190%)',
        borderRadius: 20,
        border: '1.5px solid rgba(254, 215, 170, 0.85)',
        boxShadow: '0 10px 28px -6px rgba(234, 88, 12, 0.16), 0 3px 10px rgba(0, 0, 0, 0.04), inset 0 1px 1.5px rgba(255, 255, 255, 0.95)',
        position: 'relative',
        maxWidth: '92%',
        width: 'fit-content',
        overflow: 'hidden',
        userSelect: 'none',
        marginBottom: 4
      }}
      role="status"
      aria-live="polite"
      aria-label="Ashirwad AI is typing"
    >
      <style>{`
        @keyframes typingLogoLevitate {
          0%, 100% {
            transform: translateY(0px) rotateX(10deg) rotateY(-12deg);
          }
          50% {
            transform: translateY(-5px) rotateX(4deg) rotateY(14deg);
          }
        }
        @keyframes typingShadowScale {
          0%, 100% {
            transform: scale(0.85);
            opacity: 0.35;
          }
          50% {
            transform: scale(1.15);
            opacity: 0.18;
          }
        }
        @keyframes typingOrbitRingX {
          0% { transform: rotateX(68deg) rotateZ(0deg); }
          100% { transform: rotateX(68deg) rotateZ(360deg); }
        }
        @keyframes typingOrbitRingY {
          0% { transform: rotateY(68deg) rotateZ(360deg); }
          100% { transform: rotateY(68deg) rotateZ(0deg); }
        }
        @keyframes typingSpecularSheen {
          0% {
            transform: translateX(-150%) rotate(25deg);
          }
          35%, 100% {
            transform: translateX(180%) rotate(25deg);
          }
        }
        @keyframes typingPulseHalo {
          0%, 100% {
            transform: scale(0.9);
            opacity: 0.4;
          }
          50% {
            transform: scale(1.25);
            opacity: 0.85;
          }
        }
        @keyframes typingTextShimmer {
          0% { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        @keyframes typingBallBounce {
          0%, 100% {
            transform: translateY(0px) scale(0.95);
            box-shadow: 0 1px 3px rgba(234, 88, 12, 0.3);
          }
          50% {
            transform: translateY(-6px) scale(1.15);
            box-shadow: 0 6px 12px rgba(234, 88, 12, 0.45);
          }
        }
        @keyframes typingTopBeam {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(250%); }
        }
        .ashirwad-typing-shimmer {
          background: linear-gradient(
            90deg,
            #c2410c 0%,
            #ea580c 20%,
            #f59e0b 40%,
            #ea580c 60%,
            #b91c1c 80%,
            #c2410c 100%
          );
          background-size: 200% auto;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          animation: typingTextShimmer 3s linear infinite;
        }
      `}</style>

      {/* Top subtle animated laser shimmer line */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 2,
          overflow: 'hidden',
          background: 'rgba(254, 215, 170, 0.4)',
          zIndex: 1
        }}
      >
        <div
          style={{
            width: '45%',
            height: '100%',
            background: 'linear-gradient(90deg, transparent, #ea580c, #f59e0b, transparent)',
            animation: 'typingTopBeam 2.4s ease-in-out infinite'
          }}
        />
      </div>

      {/* Main Row: 3D Logo + Text + 3D Bouncing Spheres */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, zIndex: 2 }}>
        {/* 3D Animated Logo Stage */}
        <div
          style={{
            position: 'relative',
            width: 34,
            height: 34,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            perspective: 400,
            WebkitPerspective: 400,
            transformStyle: 'preserve-3d',
            WebkitTransformStyle: 'preserve-3d',
            flexShrink: 0
          }}
        >
          {/* Pulsing Energy Aura */}
          <div
            style={{
              position: 'absolute',
              width: 32,
              height: 32,
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(234, 88, 12, 0.45) 0%, rgba(249, 115, 22, 0.15) 50%, transparent 70%)',
              filter: 'blur(4px)',
              animation: 'typingPulseHalo 2.6s ease-in-out infinite',
              pointerEvents: 'none',
              zIndex: 0
            }}
          />

          {/* 3D Gyroscopic Orbital Ring 1: Gold / Amber */}
          <div
            style={{
              position: 'absolute',
              width: 38,
              height: 38,
              borderRadius: '50%',
              border: '1.5px dashed rgba(245, 158, 11, 0.75)',
              boxShadow: '0 0 8px rgba(245, 158, 11, 0.35)',
              animation: 'typingOrbitRingX 6s linear infinite',
              pointerEvents: 'none',
              zIndex: 1
            }}
          />

          {/* 3D Gyroscopic Orbital Ring 2: Cyan / Blue */}
          <div
            style={{
              position: 'absolute',
              width: 35,
              height: 35,
              borderRadius: '50%',
              border: '1.5px solid rgba(2, 132, 199, 0.55)',
              borderTopColor: '#38bdf8',
              borderBottomColor: '#0284c7',
              animation: 'typingOrbitRingY 4.5s linear infinite',
              pointerEvents: 'none',
              zIndex: 1
            }}
          />

          {/* 3D Floating Coin / Medal Container */}
          <div
            style={{
              position: 'relative',
              width: 27,
              height: 27,
              borderRadius: '50%',
              background: '#ffffff',
              border: '1.5px solid #fed7aa',
              boxShadow: '0 4px 12px rgba(234, 88, 12, 0.22), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              transformStyle: 'preserve-3d',
              WebkitTransformStyle: 'preserve-3d',
              animation: 'typingLogoLevitate 3.2s ease-in-out infinite',
              zIndex: 2
            }}
          >
            {/* The Authentic Ashirwad Logo Icon */}
            <img
              src="/image.webp"
              alt="Ashirwad Logo"
              width="24"
              height="24"
              loading="lazy"
              decoding="async"
              onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }}
              style={{
                width: '88%',
                height: '88%',
                objectFit: 'contain',
                borderRadius: '50%',
                display: 'block'
              }}
            />

            {/* Specular Light Sweep Sheen */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                background: 'linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.85) 50%, transparent)',
                transform: 'translateX(-150%) rotate(25deg)',
                animation: 'typingSpecularSheen 2.6s ease-in-out infinite',
                pointerEvents: 'none'
              }}
            />
          </div>

          {/* Dynamic 3D Floor Shadow */}
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              width: 18,
              height: 4,
              borderRadius: '50%',
              background: 'radial-gradient(ellipse, rgba(194, 65, 12, 0.45) 0%, transparent 70%)',
              animation: 'typingShadowScale 3.2s ease-in-out infinite',
              pointerEvents: 'none',
              zIndex: 0
            }}
          />
        </div>

        {/* Text & Activity Column */}
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, justifyContent: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              className="ashirwad-typing-shimmer"
              style={{
                fontSize: 12,
                fontWeight: 800,
                letterSpacing: '-0.2px',
                lineHeight: 1.2
              }}
            >
              {customMessage || 'Ashirwad AI is typing'}
            </span>

            {/* 3D Floating Bouncing Beads */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 2 }}>
              <span
                style={{
                  width: 5.5,
                  height: 5.5,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle at 35% 35%, #fed7aa 0%, #f97316 45%, #c2410c 100%)',
                  animation: 'typingBallBounce 1.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite'
                }}
              />
              <span
                style={{
                  width: 5.5,
                  height: 5.5,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle at 35% 35%, #fed7aa 0%, #ea580c 45%, #9a3412 100%)',
                  animation: 'typingBallBounce 1.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite 0.22s'
                }}
              />
              <span
                style={{
                  width: 5.5,
                  height: 5.5,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle at 35% 35%, #fed7aa 0%, #dc2626 45%, #7f1d1d 100%)',
                  animation: 'typingBallBounce 1.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite 0.44s'
                }}
              />
            </div>
          </div>

          {/* Dynamic AI Thought Phase (Smooth Rotating Sub-indicator) */}
          {showPhases && (
            <div style={{ height: 14, overflow: 'hidden', marginTop: 1, display: 'flex', alignItems: 'center' }}>
              <AnimatePresence mode="wait">
                <motion.span
                  key={phaseIndex}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.22 }}
                  style={{
                    fontSize: 9.5,
                    fontWeight: 600,
                    color: '#94a3b8',
                    letterSpacing: '0.1px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    whiteSpace: 'nowrap'
                  }}
                >
                  <span
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: '50%',
                      background: '#ea580c',
                      display: 'inline-block',
                      boxShadow: '0 0 5px rgba(234, 88, 12, 0.8)'
                    }}
                  />
                  {AI_PHASES[phaseIndex]}
                </motion.span>
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}
