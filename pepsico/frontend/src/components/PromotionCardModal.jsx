import React, { useEffect, useState, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'

/**
 * Helper to extract promotion slug from full URL or relative path
 * e.g. "http://localhost:5173/promotions/dussehra-2026" -> "dussehra-2026"
 * or "/promotions/dussehra-2026" -> "dussehra-2026"
 * or "dussehra-2026" -> "dussehra-2026"
 */
export function extractPromotionSlug(url) {
  if (!url || typeof url !== 'string') return null
  const clean = url.trim()
  const match = clean.match(/\/promotions?\/([a-zA-Z0-9_-]+)/)
  if (match) return match[1]
  if (/^[a-zA-Z0-9_-]+$/.test(clean) && !clean.startsWith('http') && !clean.startsWith('/')) {
    return clean
  }
  return null
}

export default function PromotionCardModal({
  isOpen,
  onClose,
  slug,
  actionLink,
  initialData = null
}) {
  const [loading, setLoading] = useState(false)
  const [promo, setPromo] = useState(initialData)
  const [error, setError] = useState(null)

  // Determine effective slug
  const resolvedSlug = useMemo(() => {
    if (slug) return slug
    if (actionLink) return extractPromotionSlug(actionLink)
    return null
  }, [slug, actionLink])

  useEffect(() => {
    if (!isOpen) return

    // Prevent background scrolling while modal is open
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen || !resolvedSlug) return

    let isMounted = true
    async function fetchPromo() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/public/promotions/public/${encodeURIComponent(resolvedSlug)}`)
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error('Promotion template not found or is no longer active.')
          }
          throw new Error(`Failed to load promotion (HTTP ${res.status})`)
        }
        const json = await res.json()
        if (isMounted) {
          if (json.expired) {
            setPromo({ expired: true, title: json.title, message: json.message })
          } else if (json.data) {
            setPromo(json.data)
          } else {
            setPromo(json)
          }
        }
      } catch (err) {
        console.error('[PromotionCardModal] Load error:', err)
        if (isMounted) {
          setError(err.message || 'Unable to load promotional campaign.')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    fetchPromo()

    return () => {
      isMounted = false
    }
  }, [isOpen, resolvedSlug])

  // Construct iframe srcDoc
  const safeTitle = (promo?.title || promo?.template_name || 'Exclusive Promotion')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  const srcDoc = useMemo(() => {
    if (!promo || (!promo.html_content && !promo.css_content)) return ''
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle} | Ashirwad Enterprises</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; min-height: 100%; }
    body {
      font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
      background: linear-gradient(135deg, rgba(254, 249, 231, 0.65) 0%, rgba(235, 248, 255, 0.65) 100%);
    }
    ${promo.css_content || ''}

    /* iOS 27 Liquid Glass Aesthetic Overrides */
    .hero-banner {
      background: rgba(255, 255, 255, 0.82) !important;
      backdrop-filter: blur(24px) saturate(190%) !important;
      -webkit-backdrop-filter: blur(24px) saturate(190%) !important;
      border: 1px solid rgba(255, 255, 255, 0.88) !important;
      box-shadow: 0 16px 40px rgba(0, 75, 147, 0.08), inset 0 1px 1.5px rgba(255, 255, 255, 0.95) !important;
    }
    .timer-box {
      background: rgba(248, 250, 252, 0.7) !important;
      backdrop-filter: blur(16px) saturate(180%) !important;
      -webkit-backdrop-filter: blur(16px) saturate(180%) !important;
      border: 1px solid rgba(255, 255, 255, 0.85) !important;
      box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.9), 0 4px 12px rgba(0, 0, 0, 0.03) !important;
    }
    .brand-card {
      background: rgba(255, 255, 255, 0.78) !important;
      backdrop-filter: blur(20px) saturate(180%) !important;
      -webkit-backdrop-filter: blur(20px) saturate(180%) !important;
      border: 1px solid rgba(255, 255, 255, 0.8) !important;
      box-shadow: 0 10px 28px rgba(0, 75, 147, 0.06), inset 0 1px 1px rgba(255, 255, 255, 0.9) !important;
    }
    .modal-content {
      background: rgba(255, 255, 255, 0.88) !important;
      backdrop-filter: blur(32px) saturate(200%) !important;
      -webkit-backdrop-filter: blur(32px) saturate(200%) !important;
      border: 1px solid rgba(255, 255, 255, 0.9) !important;
      box-shadow: 0 30px 70px rgba(0, 0, 0, 0.2), inset 0 1px 2px rgba(255, 255, 255, 0.95) !important;
    }
    .cta-button {
      backdrop-filter: blur(12px) !important;
      -webkit-backdrop-filter: blur(12px) !important;
      box-shadow: 0 10px 28px rgba(217, 119, 6, 0.45), inset 0 1px 1.5px rgba(255, 255, 255, 0.5) !important;
    }
  </style>
</head>
<body>
  ${promo.html_content || ''}
  <script>
    try {
      ${promo.javascript_content || promo.js_content || ''}
    } catch (err) {
      console.warn('[Promotional Script Error]:', err);
    }
  <\/script>
</body>
</html>`
  }, [promo, safeTitle])

  if (!isOpen) return null

  const modalNode = (
    <AnimatePresence>
      {isOpen && (
        <div
          id="promotion-card-modal-overlay"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100vw',
            height: '100vh',
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
            backgroundColor: 'rgba(15, 23, 42, 0.48)',
            backdropFilter: 'blur(20px) saturate(180%)',
            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
            overflow: 'hidden'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose?.()
          }}
        >
          {/* Card Container with iOS 27 Liquid Glass Finish */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: 960,
              height: '86vh',
              maxHeight: 840,
              margin: 'auto',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: 28,
              background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.88) 0%, rgba(248, 250, 252, 0.72) 100%)',
              border: '1px solid rgba(255, 255, 255, 0.85)',
              backdropFilter: 'blur(40px) saturate(200%)',
              WebkitBackdropFilter: 'blur(40px) saturate(200%)',
              boxShadow: '0 32px 75px -15px rgba(0, 75, 147, 0.32), 0 0 0 1px rgba(255, 255, 255, 0.6), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
              overflow: 'hidden'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Glass Header Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 20px',
                background: 'rgba(255, 255, 255, 0.68)',
                borderBottom: '1px solid rgba(255, 255, 255, 0.65)',
                backdropFilter: 'blur(24px) saturate(190%)',
                WebkitBackdropFilter: 'blur(24px) saturate(190%)',
                flexShrink: 0
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '4px 12px',
                    borderRadius: 999,
                    background: 'rgba(2, 132, 199, 0.1)',
                    color: '#004b93',
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: '0.3px',
                    textTransform: 'uppercase',
                    border: '1px solid rgba(2, 132, 199, 0.25)',
                    backdropFilter: 'blur(10px)'
                  }}
                >
                  <span>🎉</span>
                  <span>Special Promotion</span>
                </span>

                <h3
                  style={{
                    margin: 0,
                    fontSize: 14.5,
                    fontWeight: 800,
                    color: '#0f172a',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    letterSpacing: '-0.01em'
                  }}
                  title={promo?.title || 'Promotion View'}
                >
                  {promo?.title || (loading ? 'Loading offer...' : 'Promotion Preview')}
                </h3>
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={onClose}
                title="Close promotion card (Esc)"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  border: '1px solid rgba(255, 255, 255, 0.9)',
                  background: 'rgba(255, 255, 255, 0.7)',
                  backdropFilter: 'blur(12px)',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05), inset 0 1px 1px rgba(255, 255, 255, 0.9)',
                  color: '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  fontSize: 15,
                  lineHeight: 1,
                  flexShrink: 0,
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#fee2e2'
                  e.currentTarget.style.color = '#dc2626'
                  e.currentTarget.style.borderColor = '#fca5a5'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.7)'
                  e.currentTarget.style.color = '#475569'
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.9)'
                }}
              >
                ✕
              </button>
            </div>

            {/* Card Content / Iframe Body */}
            <div
              style={{
                flex: 1,
                position: 'relative',
                width: '100%',
                height: '100%',
                overflow: 'hidden',
                backgroundColor: 'rgba(255, 255, 255, 0.45)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)'
              }}
            >
              {loading && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    zIndex: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(255, 255, 255, 0.85)',
                    backdropFilter: 'blur(16px)',
                    gap: 12
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      border: '3px solid rgba(2, 132, 199, 0.15)',
                      borderTopColor: '#0284c7',
                      animation: 'spin 0.8s linear infinite'
                    }}
                  />
                  <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                    Loading Festive Experience...
                  </p>
                  <span style={{ fontSize: 11.5, color: '#64748b' }}>
                    Ashirwad Enterprises • Official PepsiCo Distributor
                  </span>
                </div>
              )}

              {error && (
                <div
                  style={{
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 30,
                    textAlign: 'center'
                  }}
                >
                  <div style={{ fontSize: 44, marginBottom: 12 }}>🎁</div>
                  <h4 style={{ margin: '0 0 8px 0', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                    Promotion Unavailable
                  </h4>
                  <p style={{ margin: '0 0 20px 0', fontSize: 13, color: '#64748b', maxWidth: 380, lineHeight: 1.5 }}>
                    {error}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    style={{
                      padding: '10px 22px',
                      borderRadius: 12,
                      background: 'linear-gradient(135deg, #0284c7, #004b87)',
                      color: '#fff',
                      border: 'none',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Back to Dashboard
                  </button>
                </div>
              )}

              {!loading && !error && srcDoc && (
                <iframe
                  title={safeTitle}
                  srcDoc={srcDoc}
                  sandbox="allow-scripts allow-forms allow-modals allow-popups"
                  style={{
                    width: '100%',
                    height: '100%',
                    border: 'none',
                    display: 'block',
                    background: 'transparent'
                  }}
                />
              )}
            </div>


          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )

  return typeof document !== 'undefined'
    ? createPortal(modalNode, document.body)
    : modalNode
}
