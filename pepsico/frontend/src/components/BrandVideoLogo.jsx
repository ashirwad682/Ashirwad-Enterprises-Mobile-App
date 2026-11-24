import React, { forwardRef, useEffect, useMemo, useRef, useState } from 'react'
import { registerBrandVideo } from '../lib/videoPaletteEngine'

// 1. Full High-Definition Hero Stream (Desktop & Tablet: 1280x720, FastStart Progressive)
const HERO_DESKTOP_SOURCES = [
  '/images/gurunanak_jayanti_logo.mp4',
  '/gurunanak_jayanti_logo.mp4',
  '/images/Ashirwad%20Enterprises%20GuruNanak%20Janti.mp4',
  '/Ashirwad%20Enterprises%20GuruNanak%20Janti.mp4',
  '/images/gurunanak_jayanti_logo_mobile.mp4',
  '/gurunanak_jayanti_logo_mobile.mp4',
  '/images/chhat_puja_logo.mp4',
  '/images/rath_video_logo.mp4'
]

// 2. High-Efficiency Mobile Hero Stream (640x360 FastStart, 2.77 MB — 2x retina density on mobile, 50% faster load)
const HERO_MOBILE_SOURCES = [
  '/images/gurunanak_jayanti_logo_mobile.mp4',
  '/gurunanak_jayanti_logo_mobile.mp4',
  '/images/gurunanak_jayanti_logo.mp4',
  '/gurunanak_jayanti_logo.mp4',
  '/images/chhat_puja_logo.mp4',
  '/images/rath_video_logo.mp4'
]

// 3. Ultra-Fast Badge Stream (Header, Footer, About, Contact, Modals - sizes 36px to 106px)
// 400x224 FastStart stream: only 330 KB, buffers in ~30ms, 4x pixel oversampling on 36-72px badges!
const BADGE_SOURCES = [
  '/images/gurunanak_jayanti_logo_fast.mp4',
  '/gurunanak_jayanti_logo_fast.mp4',
  '/images/gurunanak_jayanti_logo_mobile.mp4',
  '/gurunanak_jayanti_logo_mobile.mp4',
  '/images/gurunanak_jayanti_logo.mp4',
  '/images/chhat_puja_logo.mp4',
  '/images/rath_video_logo.mp4'
]

const DEFAULT_NAVBAR_POSTER = '/images/navbar_video_logo_poster.jpg'
const DEFAULT_HERO_POSTER = '/images/video_logo_poster.jpg'

const BrandVideoLogo = forwardRef(function BrandVideoLogo({
  variant = 'badge', // 'badge' | 'hero'
  size,
  width,
  height,
  aspectRatio,
  fit = 'cover',
  style,
  className,
  poster,
  isMobile = false,
  isTablet = false,
  ...rest
}, forwardedRef) {
  const containerRef = useRef(null)
  const internalRef = useRef(null)
  const videoRef = forwardedRef || internalRef

  const [isPlaying, setIsPlaying] = useState(false)
  const [videoError, setVideoError] = useState(false)
  const [activeSrcIndex, setActiveSrcIndex] = useState(0)

  const isHero = variant === 'hero'
  const isMobileViewport = isMobile || (typeof window !== 'undefined' && window.innerWidth < 768)

  // Smart source selection based on variant and device
  const sources = useMemo(() => {
    if (isHero) {
      return isMobileViewport ? HERO_MOBILE_SOURCES : HERO_DESKTOP_SOURCES
    }
    return BADGE_SOURCES
  }, [isHero, isMobileViewport])

  const defaultPoster = isHero ? DEFAULT_HERO_POSTER : DEFAULT_NAVBAR_POSTER
  const resolvedPoster = poster || defaultPoster

  // Viewport-aware visibility: Hero is always eager, badges use IntersectionObserver
  const [isInViewport, setIsInViewport] = useState(() => {
    if (typeof window === 'undefined') return true
    if (isHero) return true
    // If IntersectionObserver is unsupported, default to visible
    return !('IntersectionObserver' in window)
  })

  // Viewport IntersectionObserver to eliminate below-the-fold network and GPU load
  useEffect(() => {
    if (isHero) {
      setIsInViewport(true)
      return
    }

    const container = containerRef.current
    if (!container || !('IntersectionObserver' in window)) {
      setIsInViewport(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry.isIntersecting) {
          setIsInViewport(true)
          const el = typeof videoRef === 'function' ? null : videoRef?.current
          if (el && el.paused) {
            el.play().catch(() => {})
          }
        } else {
          // Pause offscreen videos to save mobile CPU, GPU, memory, and battery
          const el = typeof videoRef === 'function' ? null : videoRef?.current
          if (el && !el.paused) {
            try { el.pause() } catch (_) {}
          }
        }
      },
      {
        root: null,
        rootMargin: '300px 0px', // Buffer 300px ahead of scroll so it's ready when user reaches it
        threshold: 0.01
      }
    )

    observer.observe(container)
    return () => observer.disconnect()
  }, [isHero, videoRef])

  // Handle Autoplay & Media Lifecycle (non-blocking, event-driven)
  useEffect(() => {
    if (!isInViewport) return

    const el = typeof videoRef === 'function' ? null : videoRef?.current
    if (!el) return

    // Explicit native DOM attributes for unconditional autoplay
    el.muted = true
    el.defaultMuted = true
    el.playsInline = true
    el.setAttribute('muted', '')
    el.setAttribute('playsinline', '')
    el.setAttribute('webkit-playsinline', '')
    el.setAttribute('x5-playsinline', '')

    let isPlayPending = false

    const safePlay = () => {
      if (!el || isPlayPending) return
      el.muted = true
      el.defaultMuted = true
      if (el.paused) {
        isPlayPending = true
        const playPromise = el.play()
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              isPlayPending = false
              setIsPlaying(true)
              setVideoError(false)
            })
            .catch(() => {
              isPlayPending = false
            })
        } else {
          isPlayPending = false
          setIsPlaying(true)
        }
      } else {
        setIsPlaying(true)
      }
    }

    // Deferred non-blocking playback attempt (gives main thread breathing room for DOM paint)
    const timer = setTimeout(() => {
      safePlay()
    }, isHero ? 20 : 60)

    // Register with dynamic brand color palette engine
    const unregisterPalette = isHero ? registerBrandVideo(el) : () => {}

    // Lifecycle events: play the moment data arrives
    const onReady = () => safePlay()
    const onPlaying = () => {
      setIsPlaying(true)
      setVideoError(false)
    }

    el.addEventListener('loadedmetadata', onReady)
    el.addEventListener('loadeddata', onReady)
    el.addEventListener('canplay', onReady)
    el.addEventListener('canplaythrough', onReady)
    el.addEventListener('playing', onPlaying)

    // Passive unlock on user interaction across touch, click, scroll
    const onUserInteraction = () => safePlay()

    window.addEventListener('touchstart', onUserInteraction, { passive: true })
    window.addEventListener('touchend', onUserInteraction, { passive: true })
    window.addEventListener('click', onUserInteraction, { passive: true })
    window.addEventListener('scroll', onUserInteraction, { passive: true })
    window.addEventListener('orientationchange', onUserInteraction, { passive: true })
    document.addEventListener('visibilitychange', onUserInteraction, { passive: true })

    return () => {
      clearTimeout(timer)
      unregisterPalette()
      el.removeEventListener('loadedmetadata', onReady)
      el.removeEventListener('loadeddata', onReady)
      el.removeEventListener('canplay', onReady)
      el.removeEventListener('canplaythrough', onReady)
      el.removeEventListener('playing', onPlaying)
      window.removeEventListener('touchstart', onUserInteraction)
      window.removeEventListener('touchend', onUserInteraction)
      window.removeEventListener('click', onUserInteraction)
      window.removeEventListener('scroll', onUserInteraction)
      window.removeEventListener('orientationchange', onUserInteraction)
      document.removeEventListener('visibilitychange', onUserInteraction)
    }
  }, [videoRef, activeSrcIndex, isInViewport, isHero])

  const handleContainerClick = () => {
    const el = typeof videoRef === 'function' ? null : videoRef?.current
    if (el) {
      el.muted = true
      if (videoError) {
        setVideoError(false)
        setActiveSrcIndex(0)
      }
      el.play()
        .then(() => {
          setIsPlaying(true)
          setVideoError(false)
        })
        .catch(() => {})
    }
  }

  const handleVideoError = () => {
    if (activeSrcIndex < sources.length - 1) {
      setActiveSrcIndex((prev) => prev + 1)
    } else {
      setVideoError(true)
      setIsPlaying(false)
    }
  }

  // --- RENDERING VARIANT 1: HERO SCULPTURE ---
  if (isHero) {
    const heroOuterRadius = isMobileViewport ? 24 : isTablet ? 30 : 36
    const heroInnerRadius = isMobileViewport ? 18 : isTablet ? 22 : 28

    return (
      <div
        ref={containerRef}
        className="glow-bezel-frame float-anim"
        onClick={handleContainerClick}
        style={{
          position: 'relative',
          display: 'inline-block',
          borderRadius: heroOuterRadius,
          padding: isMobileViewport ? 6 : isTablet ? 7 : 8,
          transform: (isMobileViewport || isTablet) ? 'scale(1.02)' : 'translateZ(70px) scale(1.04)',
          transformStyle: (isMobileViewport || isTablet) ? 'flat' : 'preserve-3d',
          cursor: 'pointer',
          maxWidth: '100%',
          ...style
        }}
      >
        <div
          style={{
            position: 'relative',
            width: isMobileViewport
              ? 'min(340px, calc(100vw - 32px))'
              : isTablet
                ? 'clamp(330px, 46vw, 420px)'
                : 'clamp(380px, 34vw, 460px)',
            maxHeight: isMobileViewport ? '55vh' : '65vh',
            aspectRatio: '16 / 9',
            borderRadius: heroInnerRadius,
            overflow: 'hidden',
            boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
            background: '#0a1d53',
            WebkitMaskImage: '-webkit-radial-gradient(white, black)',
            transform: 'translate3d(0, 0, 0)',
            WebkitTransform: 'translate3d(0, 0, 0)'
          }}
        >
          {/* Instant Pre-rendered Poster Underlay (0ms display, zero CLS) */}
          <img
            src={resolvedPoster}
            alt="Ashirwad Enterprises"
            loading="eager"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              borderRadius: heroInnerRadius,
              zIndex: 1,
              opacity: isPlaying ? 0 : 1,
              transition: 'opacity 0.3s ease-out'
            }}
          />

          {isInViewport && (
            <video
              ref={(node) => {
                if (node) {
                  node.muted = true
                  node.defaultMuted = true
                  node.playsInline = true
                  node.setAttribute('muted', '')
                  node.setAttribute('playsinline', '')
                  node.setAttribute('webkit-playsinline', '')
                  node.setAttribute('x5-playsinline', '')
                }
                if (typeof forwardedRef === 'function') {
                  forwardedRef(node)
                } else if (forwardedRef) {
                  forwardedRef.current = node
                }
                internalRef.current = node
              }}
              className="hero-brand-video"
              src={sources[activeSrcIndex]}
              poster={resolvedPoster}
              autoPlay
              loop
              muted
              defaultMuted
              playsInline
              webkit-playsinline="true"
              x5-playsinline="true"
              disablePictureInPicture
              disableRemotePlayback
              controls={false}
              preload="metadata"
              onError={handleVideoError}
              onLoadedMetadata={(e) => {
                e.currentTarget.muted = true
                e.currentTarget.play().then(() => {
                  setIsPlaying(true)
                  setVideoError(false)
                }).catch(() => {})
              }}
              onLoadedData={(e) => {
                e.currentTarget.muted = true
                e.currentTarget.play().then(() => {
                  setIsPlaying(true)
                  setVideoError(false)
                }).catch(() => {})
              }}
              onCanPlay={(e) => {
                e.currentTarget.muted = true
                e.currentTarget.play().then(() => {
                  setIsPlaying(true)
                  setVideoError(false)
                }).catch(() => {})
              }}
              onPlaying={() => {
                setIsPlaying(true)
                setVideoError(false)
              }}
              onTimeUpdate={(e) => {
                if (e.currentTarget.currentTime > 0.1 && !isPlaying) {
                  setIsPlaying(true)
                }
              }}
              onEnded={(e) => {
                e.currentTarget.currentTime = 0
                e.currentTarget.play().catch(() => {})
              }}
              aria-label="Ashirwad Enterprises Brand Video Logo"
              style={{
                position: 'relative',
                zIndex: 2,
                width: '100%',
                height: '100%',
                borderRadius: heroInnerRadius,
                objectFit: 'cover',
                display: 'block',
                pointerEvents: 'none',
                opacity: isPlaying ? 1 : 0.95,
                transform: 'translateZ(0)',
                WebkitTransform: 'translateZ(0)',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden'
              }}
              {...rest}
            />
          )}

          {/* Graceful Fallback if all sources error */}
          {videoError && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 4,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <img
                src={resolvedPoster}
                alt="Ashirwad Enterprises"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  background: 'rgba(10, 29, 83, 0.75)',
                  border: '1px solid rgba(255, 255, 255, 0.4)',
                  padding: '8px 16px',
                  borderRadius: 999,
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <span>▶</span> Tap to Play
              </div>
            </div>
          )}

          {/* Crystal-Clear Perimeter Glass Rim (preserves 100% video clarity and richness) */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.15)',
              pointerEvents: 'none',
              borderRadius: heroInnerRadius,
              zIndex: 3
            }}
          />
        </div>
      </div>
    )
  }

  // --- RENDERING VARIANT 2: STANDARD / BADGE MODE (Navbar, Footer, Modals, About, Contact) ---
  const numericSize = typeof size === 'number' ? size : null
  const resolvedWidth = width || (numericSize ? `${Math.round(numericSize * 1.45)}px` : size) || '72px'
  const resolvedHeight = height || (numericSize ? `${numericSize}px` : undefined)
  const outerRadius = style?.borderRadius !== undefined ? style.borderRadius : 12
  const innerRadius = Math.max(
    4,
    (typeof outerRadius === 'number' ? outerRadius - 2 : parseInt(outerRadius, 10) - 2) || 10
  )

  return (
    <div
      ref={containerRef}
      onClick={handleContainerClick}
      style={{
        width: resolvedWidth,
        height: resolvedHeight || 'auto',
        aspectRatio: !resolvedHeight ? (aspectRatio || '16 / 10') : undefined,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 2,
        borderRadius: outerRadius,
        background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.45) 0%, rgba(217, 119, 6, 0.3) 50%, rgba(10, 29, 83, 0.25) 100%)',
        boxShadow: '0 8px 24px -4px rgba(10, 29, 83, 0.18), 0 2px 6px rgba(0, 0, 0, 0.08), inset 0 1px 1px rgba(255, 255, 255, 0.6)',
        flexShrink: 0,
        position: 'relative',
        cursor: 'pointer',
        ...style
      }}
      className={className}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: innerRadius,
          overflow: 'hidden',
          position: 'relative',
          background: '#0a1d53',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          WebkitMaskImage: '-webkit-radial-gradient(white, black)',
          transform: 'translate3d(0, 0, 0)',
          WebkitTransform: 'translate3d(0, 0, 0)'
        }}
      >
        {/* Instant 15 KB Lightweight Poster Underlay */}
        <img
          src={resolvedPoster}
          alt="Ashirwad Enterprises"
          loading="lazy"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: fit,
            zIndex: 1,
            opacity: isPlaying ? 0 : 1,
            transition: 'opacity 0.25s ease-out'
          }}
        />

        {isInViewport && (
          <video
            ref={(node) => {
              if (node) {
                node.muted = true
                node.defaultMuted = true
                node.playsInline = true
                node.setAttribute('muted', '')
                node.setAttribute('playsinline', '')
                node.setAttribute('webkit-playsinline', '')
                node.setAttribute('x5-playsinline', '')
              }
              if (typeof forwardedRef === 'function') {
                forwardedRef(node)
              } else if (forwardedRef) {
                forwardedRef.current = node
              }
              internalRef.current = node
            }}
            src={sources[activeSrcIndex]}
            poster={resolvedPoster}
            autoPlay
            loop
            muted
            defaultMuted
            playsInline
            webkit-playsinline="true"
            x5-playsinline="true"
            disablePictureInPicture
            disableRemotePlayback
            controls={false}
            preload="metadata"
            onError={handleVideoError}
            onLoadedMetadata={(e) => {
              e.currentTarget.muted = true
              e.currentTarget.play().then(() => {
                setIsPlaying(true)
                setVideoError(false)
              }).catch(() => {})
            }}
            onLoadedData={(e) => {
              e.currentTarget.muted = true
              e.currentTarget.play().then(() => {
                setIsPlaying(true)
                setVideoError(false)
              }).catch(() => {})
            }}
            onCanPlay={(e) => {
              e.currentTarget.muted = true
              e.currentTarget.play().then(() => {
                setIsPlaying(true)
                setVideoError(false)
              }).catch(() => {})
            }}
            onPlaying={() => {
              setIsPlaying(true)
              setVideoError(false)
            }}
            onTimeUpdate={(e) => {
              if (e.currentTarget.currentTime > 0.1 && !isPlaying) {
                setIsPlaying(true)
              }
            }}
            onEnded={(e) => {
              e.currentTarget.currentTime = 0
              e.currentTarget.play().catch(() => {})
            }}
            aria-label="Ashirwad Enterprises Animated Brand Video Logo"
            style={{
              position: 'relative',
              zIndex: 2,
              width: '100%',
              height: '100%',
              objectFit: fit,
              display: 'block',
              pointerEvents: 'none',
              opacity: isPlaying ? 1 : 0.95,
              transform: 'translateZ(0)',
              WebkitTransform: 'translateZ(0)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden'
            }}
            {...rest}
          />
        )}

        {/* Graceful Fallback if all sources error */}
        {videoError && (
          <img
            src={resolvedPoster}
            alt="Ashirwad Enterprises"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: fit,
              zIndex: 3
            }}
          />
        )}

        {/* Crystal-Clear Perimeter Glass Rim */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.18)',
            pointerEvents: 'none',
            borderRadius: innerRadius,
            zIndex: 3
          }}
        />
      </div>
    </div>
  )
})

export default BrandVideoLogo
