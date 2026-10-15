import React, { forwardRef, useEffect, useRef } from 'react'
import { registerBrandVideo } from '../lib/videoPaletteEngine'

const VIDEO_SRC_CLEAN = '/images/rath_video_logo.mp4'
const VIDEO_SRC_ENCODED = '/images/RATH%20LOADING%20VIDEO%20.mp4'
const VIDEO_SRC_RAW = '/images/RATH LOADING VIDEO .mp4'

const BrandVideoLogo = forwardRef(function BrandVideoLogo({
  size,
  width,
  height,
  aspectRatio,
  fit = 'cover',
  style,
  className,
  ...rest
}, forwardedRef) {
  const internalRef = useRef(null)
  const videoRef = forwardedRef || internalRef

  // Resolve responsive or explicit dimensions with default rectangular aspect ratio (16 / 10)
  const resolvedWidth = width || (typeof size === 'number' ? `${Math.round(size * 1.45)}px` : size) || '72px'
  const resolvedHeight = height || (typeof size === 'number' ? `${size}px` : undefined)

  useEffect(() => {
    const el = typeof videoRef === 'function' ? null : videoRef?.current
    if (el) {
      el.muted = true
      el.defaultMuted = true
      el.setAttribute('playsinline', 'true')
      el.setAttribute('webkit-playsinline', 'true')
      el.setAttribute('x5-playsinline', 'true')

      const tryPlay = () => {
        if (el && el.paused) {
          el.muted = true
          el.play().catch(() => {})
        }
      }

      tryPlay()

      const unregisterPalette = registerBrandVideo(el)

      // Aggressive unlock for Mobile WebKit / iOS Safari
      const handleUserInteraction = () => {
        tryPlay()
      }

      window.addEventListener('touchstart', handleUserInteraction, { passive: true })
      window.addEventListener('click', handleUserInteraction, { passive: true })
      window.addEventListener('scroll', handleUserInteraction, { passive: true })

      return () => {
        unregisterPalette()
        window.removeEventListener('touchstart', handleUserInteraction)
        window.removeEventListener('click', handleUserInteraction)
        window.removeEventListener('scroll', handleUserInteraction)
      }
    }
  }, [videoRef])

  return (
    <div
      style={{
        width: resolvedWidth,
        height: resolvedHeight || 'auto',
        aspectRatio: !resolvedHeight ? (aspectRatio || '16 / 10') : undefined,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 2,
        borderRadius: 12,
        background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.45) 0%, rgba(217, 119, 6, 0.3) 50%, rgba(10, 29, 83, 0.25) 100%)',
        boxShadow: '0 8px 24px -4px rgba(10, 29, 83, 0.18), 0 2px 6px rgba(0, 0, 0, 0.08), inset 0 1px 1px rgba(255, 255, 255, 0.6)',
        flexShrink: 0,
        position: 'relative',
        ...style
      }}
      className={className}
    >
      <div style={{
        width: '100%',
        height: '100%',
        borderRadius: 10,
        overflow: 'hidden',
        position: 'relative',
        background: '#0a1d53',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <video
          ref={videoRef}
          src={VIDEO_SRC_CLEAN}
          autoPlay
          loop
          muted
          playsInline
          webkit-playsinline="true"
          x5-playsinline="true"
          disablePictureInPicture
          disableRemotePlayback
          controls={false}
          preload="auto"
          onLoadedMetadata={(e) => {
            e.currentTarget.muted = true
            e.currentTarget.play().catch(() => {})
          }}
          onLoadedData={(e) => {
            e.currentTarget.muted = true
            e.currentTarget.play().catch(() => {})
          }}
          onCanPlay={(e) => {
            e.currentTarget.muted = true
            e.currentTarget.play().catch(() => {})
          }}
          aria-label="Ashirwad Enterprises Animated Brand Logo"
          style={{
            width: '100%',
            height: '100%',
            objectFit: fit,
            display: 'block',
            pointerEvents: 'none'
          }}
          {...rest}
        >
          <source src={VIDEO_SRC_CLEAN} type="video/mp4" />
          <source src="/rath_video_logo.mp4" type="video/mp4" />
          <source src={VIDEO_SRC_ENCODED} type="video/mp4" />
          <source src={VIDEO_SRC_RAW} type="video/mp4" />
        </video>

        {/* Polished Glass Sheen Specular Highlight */}
        <div style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0.04) 40%, transparent 60%, rgba(0, 0, 0, 0.12) 100%)',
          pointerEvents: 'none',
          borderRadius: 10
        }} />
      </div>
    </div>
  )
})

export default BrandVideoLogo
