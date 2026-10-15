import React, { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'

export default function PublicPromotionPage() {
  const { slug } = useParams()
  const [promo, setPromo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [minimizedBar, setMinimizedBar] = useState(false)

  useEffect(() => {
    let isMounted = true
    async function fetchPromo() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/public/promotions/public/${encodeURIComponent(slug)}`)
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error('Promotion not found or has been archived.')
          }
          throw new Error(`Failed to load promotion (${res.status})`)
        }
        const json = await res.json()
        if (isMounted) {
          // API returns { success, expired, data: {...} } for active promotions
          // or { success, expired: true, title, message } for expired ones
          if (json.expired) {
            setPromo({ expired: true, title: json.title, message: json.message })
          } else if (json.data) {
            setPromo(json.data)
          } else {
            // Fallback: use the response directly (legacy format)
            setPromo(json)
          }
        }
      } catch (err) {
        console.error('[PublicPromotionPage] Load error:', err)
        if (isMounted) {
          setError(err.message || 'Unable to load promotion details.')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    if (slug) {
      fetchPromo()
    }
    return () => {
      isMounted = false
    }
  }, [slug])

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #0b1329 0%, #1d2b53 100%)',
        color: '#fff',
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
      }}>
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
          style={{
            width: 48,
            height: 48,
            border: '4px solid rgba(255, 255, 255, 0.15)',
            borderTopColor: '#38bdf8',
            borderRadius: '50%',
            marginBottom: 20
          }}
        />
        <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '0.5px' }}>
          Loading Festive Experience...
        </div>
        <div style={{ fontSize: 13, color: 'rgba(255, 255, 255, 0.6)', marginTop: 6 }}>
          Ashirwad Enterprises • Official PepsiCo Distributor
        </div>
      </div>
    )
  }

  if (error || !promo) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0a0f1d',
        color: '#fff',
        padding: 24,
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        textAlign: 'center'
      }}>
        <div style={{
          maxWidth: 480,
          background: 'rgba(255, 255, 255, 0.04)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: 24,
          padding: '40px 32px',
          backdropFilter: 'blur(20px)',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)'
        }}>
          <div style={{ fontSize: 56, marginBottom: 16 }}>🎁</div>
          <h2 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 10px 0', color: '#f8fafc' }}>
            Promotion Unavailable
          </h2>
          <p style={{ fontSize: 14, color: '#94a3b8', lineHeight: 1.6, margin: '0 0 24px 0' }}>
            {error || 'This special promotion link is invalid, expired, or has not yet been published.'}
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link
              to="/dashboard"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 24px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, #0284c7, #0369a1)',
                color: '#fff',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: 14,
                boxShadow: '0 8px 20px rgba(2, 132, 199, 0.4)'
              }}
            >
              <span>🛒 Browse Products</span>
            </Link>
            <Link
              to="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 24px',
                borderRadius: 12,
                background: 'rgba(255, 255, 255, 0.08)',
                color: '#e2e8f0',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: 14
              }}
            >
              <span>🏠 Home Page</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // Construct isolated srcDoc
  const safeTitle = (promo.title || promo.name || 'Special Promotion').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const srcDoc = `<!DOCTYPE html>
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
    body { font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif; -webkit-font-smoothing: antialiased; }
    ${promo.css_content || ''}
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

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 9990,
      background: '#000',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden'
    }}>
      {/* Optional Expired Notice Banner */}
      {promo.expired && (
        <div style={{
          position: 'relative',
          zIndex: 9999,
          background: 'linear-gradient(90deg, #dc2626, #b91c1c)',
          color: '#fff',
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 13,
          fontWeight: 600,
          boxShadow: '0 4px 15px rgba(220, 38, 38, 0.4)',
          flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>⌛</span>
            <span>This limited-time promotional campaign has concluded. Pricing & offers shown below may no longer be active.</span>
          </div>
          <Link
            to="/dashboard"
            style={{
              padding: '4px 12px',
              borderRadius: 6,
              background: '#fff',
              color: '#dc2626',
              fontWeight: 700,
              fontSize: 12,
              textDecoration: 'none',
              whiteSpace: 'nowrap'
            }}
          >
            Check Active Catalog →
          </Link>
        </div>
      )}

      {/* Subtle Floating Navigation Bar */}
      <div style={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        zIndex: 9998,
        display: 'flex',
        alignItems: 'center',
        gap: 10
      }}>
        {minimizedBar ? (
          <button
            onClick={() => setMinimizedBar(false)}
            title="Expand Ashirwad Store Menu"
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #0284c7, #004b87)',
              border: '1px solid rgba(255, 255, 255, 0.3)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 20,
              cursor: 'pointer',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)'
            }}
          >
            🛒
          </button>
        ) : (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 14px',
            background: 'rgba(15, 23, 42, 0.88)',
            backdropFilter: 'blur(16px)',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            borderRadius: 999,
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.4)',
            color: '#fff',
            fontSize: 12
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#38bdf8' }}>
              <span style={{ fontSize: 14 }}>⚡</span>
              <span>Ashirwad Enterprises</span>
            </div>
            <span style={{ color: 'rgba(255, 255, 255, 0.2)' }}>|</span>
            <Link
              to="/dashboard"
              style={{
                color: '#fff',
                textDecoration: 'none',
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'linear-gradient(135deg, #0284c7, #0369a1)',
                transition: 'all 0.2s ease'
              }}
            >
              Order Online
            </Link>
            <Link
              to="/contact"
              style={{
                color: '#cbd5e1',
                textDecoration: 'none',
                fontWeight: 500,
                padding: '4px 8px'
              }}
            >
              Distributor Contact
            </Link>
            <button
              onClick={() => setMinimizedBar(true)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'rgba(255, 255, 255, 0.4)',
                cursor: 'pointer',
                fontSize: 14,
                padding: '2px 6px',
                lineHeight: 1
              }}
              title="Minimize bar"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Isolated Sandboxed Iframe — fills entire viewport */}
      <iframe
        id="promo-sandbox-viewport"
        title={safeTitle}
        srcDoc={srcDoc}
        sandbox="allow-scripts allow-forms allow-modals allow-popups"
        style={{
          flex: 1,
          width: '100%',
          border: 'none',
          display: 'block',
          backgroundColor: '#fff'
        }}
      />
    </div>
  )
}
