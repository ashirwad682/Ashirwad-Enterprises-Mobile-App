import React, { useState } from 'react'
import { useCart } from '../context/CartContext'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useMediaQuery } from '../lib/useMediaQuery'

export default function FloatingCart() {
  const { state } = useCart()
  const location = useLocation()
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 640px)')
  const isTablet = useMediaQuery('(max-width: 1024px)')
  const [isHovered, setIsHovered] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(() => Boolean(typeof window !== 'undefined' && window.__ashirwadChatOpen))

  // Seamlessly hide floating cart whenever chatbot window is open so they never overlap
  React.useEffect(() => {
    const handleChatToggle = (e) => {
      setIsChatOpen(Boolean(e.detail?.isOpen))
    }
    window.addEventListener('ashirwad-chatbot-toggle', handleChatToggle)
    return () => window.removeEventListener('ashirwad-chatbot-toggle', handleChatToggle)
  }, [])

  const cartPath = '/dashboard/cart'
  const checkoutPath = '/dashboard/checkout'

  // Non-shopping routes where floating cart must be hidden
  const hiddenRoutes = [
    '/dashboard/cart',
    '/dashboard/checkout',
    '/dashboard/orders',
    '/dashboard/track',
    '/dashboard/track-order',
    '/dashboard/analytics',
    '/dashboard/wallet',
    '/dashboard/order-success',
    '/dashboard/profile',
    '/dashboard/notifications',
    '/dashboard/settings',
    '/dashboard/premium',
    '/dashboard/support',
    '/cart',
    '/checkout',
    '/login',
    '/register',
    '/admin',
    '/delivery-login',
    '/warehouse-login',
    '/manager-login'
  ]

  // Strictly hide on landing page, root, and public marketing routes
  if (
    location.pathname === '/' ||
    location.pathname === '' ||
    location.pathname.startsWith('/about') ||
    location.pathname.startsWith('/contact') ||
    location.pathname.startsWith('/privacy') ||
    location.pathname.startsWith('/terms') ||
    location.pathname.startsWith('/shipping') ||
    location.pathname.startsWith('/return') ||
    location.pathname.startsWith('/refund') ||
    location.pathname.startsWith('/support') ||
    location.pathname.startsWith('/promotions') ||
    location.pathname.startsWith('/promotion')
  ) {
    return null
  }

  const isHiddenRoute = hiddenRoutes.some(route => location.pathname.startsWith(route))
  if (isHiddenRoute) {
    return null
  }

  // Active shopping pages (only inside customer dashboard)
  const isShoppingRoute = 
    location.pathname === '/dashboard/products' || 
    location.pathname === '/dashboard/home' || 
    location.pathname === '/dashboard' || 
    location.pathname === '/dashboard/' ||
    location.pathname.startsWith('/dashboard/products')

  if (!isShoppingRoute) {
    return null
  }

  // Gracefully hide when AI Chatbot modal is open so it never gets obscured
  if (isChatOpen) {
    return null
  }

  const items = Object.values(state?.items || {})
  const totalUniqueProducts = items.length
  const totalUnits = items.reduce((sum, item) => sum + Number(item?.qty || 0), 0)

  // Calculate gross total (before slab discounts) to show live wholesale savings
  const grossTotal = items.reduce((sum, { product, qty }) => {
    return sum + (Number(product?.price || 0) * Number(qty || 0))
  }, 0)

  const finalTotal = state?.total || 0
  const totalSavings = Math.max(0, grossTotal - finalTotal)
  const hasItems = totalUniqueProducts > 0

  const handlePillClick = (e) => {
    navigate(cartPath)
  }

  return (
    <div
      style={{
        position: 'fixed',
        bottom: isMobile ? 14 : 20,
        right: isMobile ? 74 : 86,
        zIndex: 99990,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        pointerEvents: 'auto',
        fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif"
      }}
      onMouseEnter={() => !isMobile && setIsHovered(true)}
      onMouseLeave={() => !isMobile && setIsHovered(false)}
    >
      <style>{`
        @keyframes cartAuraRotate {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes cartAuraPulse {
          0%, 100% { transform: scale(0.96); opacity: 0.55; }
          50% { transform: scale(1.08); opacity: 0.88; }
        }
        @keyframes floatingCartLauncher {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-3.5px); }
        }
        @keyframes cartLogoSheen {
          0%, 65% { transform: translateX(-140%) rotate(25deg); opacity: 0; }
          72% { opacity: 0.85; }
          82% { transform: translateX(140%) rotate(25deg); opacity: 0.85; }
          88%, 100% { opacity: 0; }
        }
        .cart-aura-ring {
          position: absolute;
          inset: -3.5px;
          border-radius: 50%;
          background: conic-gradient(from 0deg, #ff671f, #f97316, #fb923c, #f59e0b, #ea580c, #ff671f);
          animation: cartAuraRotate 3.8s linear infinite;
          z-index: 0;
          opacity: 0.85;
          filter: blur(2.5px);
          -webkit-mask: radial-gradient(circle, transparent 65%, black 72%);
          mask: radial-gradient(circle, transparent 65%, black 72%);
          pointer-events: none;
        }
        .cart-aura-ring-glow {
          position: absolute;
          inset: -7px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(255, 103, 31, 0.40) 25%, rgba(234, 88, 12, 0.20) 55%, transparent 72%);
          animation: cartAuraPulse 2.8s ease-in-out infinite;
          z-index: -1;
          filter: blur(6px);
          pointer-events: none;
        }
        .cart-sheen-sweep {
          position: absolute;
          top: -20%;
          left: -20%;
          width: 140%;
          height: 140%;
          background: linear-gradient(90deg, transparent 20%, rgba(255, 255, 255, 0.7) 50%, transparent 80%);
          animation: cartLogoSheen 5.5s ease-in-out infinite;
          pointer-events: none;
          z-index: 3;
        }
        .floating-cart-btn {
          cursor: pointer;
          outline: none;
          user-select: none;
          -webkit-user-select: none;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.72) 0%, rgba(255, 247, 237, 0.55) 50%, rgba(254, 215, 170, 0.38) 100%) !important;
          backdrop-filter: blur(24px) saturate(200%) !important;
          -webkit-backdrop-filter: blur(24px) saturate(200%) !important;
          border: 1.5px solid rgba(255, 255, 255, 0.90) !important;
          box-shadow: 0 8px 24px -2px rgba(234, 88, 12, 0.28), 0 2px 8px rgba(15, 23, 42, 0.08), inset 0 1.5px 2px rgba(255, 255, 255, 0.95), inset 0 -1.5px 2px rgba(234, 88, 12, 0.15) !important;
          transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1) !important;
        }
        .floating-cart-btn:hover {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.82) 0%, rgba(255, 247, 237, 0.68) 50%, rgba(254, 215, 170, 0.50) 100%) !important;
          border-color: rgba(255, 255, 255, 1) !important;
          box-shadow: 0 12px 30px -2px rgba(234, 88, 12, 0.38), 0 4px 12px rgba(15, 23, 42, 0.10), inset 0 1.5px 2px rgba(255, 255, 255, 1), inset 0 -1.5px 2px rgba(234, 88, 12, 0.20) !important;
        }
          -webkit-tap-highlight-color: transparent;
        }
      `}</style>

      {/* Hover Quick Preview Card (Desktop & Tablet) */}
      <AnimatePresence>
        {isHovered && !isMobile && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{
              width: 310,
              marginBottom: 10,
              background: 'rgba(255, 255, 255, 0.88)',
              backdropFilter: 'blur(28px) saturate(200%)',
              WebkitBackdropFilter: 'blur(28px) saturate(200%)',
              border: '1.5px solid rgba(254, 215, 170, 0.90)',
              borderRadius: 20,
              boxShadow: '0 20px 48px -8px rgba(10, 29, 83, 0.14), 0 8px 24px -4px rgba(234, 88, 12, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
              padding: '14px 16px',
              color: '#0f172a',
              overflow: 'hidden',
              zIndex: 99992
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 8, marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 800, letterSpacing: '0.4px', color: '#ea580c', textTransform: 'uppercase' }}>
                  Wholesale Cart
                </span>
                {hasItems && (
                  <span style={{ background: '#fff7ed', color: '#ea580c', fontSize: 10.5, fontWeight: 800, padding: '2px 7px', borderRadius: 10, border: '1px solid rgba(255, 103, 31, 0.3)' }}>
                    {totalUnits} {totalUnits === 1 ? 'unit' : 'units'}
                  </span>
                )}
              </div>
              <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
                {hasItems ? `${totalUniqueProducts} ${totalUniqueProducts === 1 ? 'item' : 'items'}` : 'Empty'}
              </span>
            </div>

            {/* Items List or Empty State */}
            {hasItems ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 160, overflowY: 'auto', paddingRight: 2 }}>
                {items.slice(0, 3).map(({ product, qty, slab }) => {
                  const unitPrice = Number(product?.price || 0)
                  return (
                    <div key={product?.id || Math.random()} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', background: 'rgba(248, 250, 252, 0.95)', border: '1px solid #f1f5f9', borderRadius: 10 }}>
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: '#fff', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0, padding: 2 }}>
                        {product?.image_url ? (
                          <img src={product.image_url} alt={product?.name || 'Product'} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                        ) : (
                          <span style={{ fontSize: 14 }}>🥤</span>
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {product?.name || 'Product'}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          Qty: <strong style={{ color: '#0f172a' }}>{qty}</strong> × ₹{unitPrice}
                        </div>
                      </div>
                      {slab && (
                        <span style={{ fontSize: 9, background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', fontWeight: 800, padding: '2px 5px', borderRadius: 5 }}>
                          SLAB
                        </span>
                      )}
                    </div>
                  )
                })}
                {items.length > 3 && (
                  <div style={{ fontSize: 11, color: '#ea580c', textAlign: 'center', fontWeight: 600, padding: '2px 0' }}>
                    + {items.length - 3} more items in cart
                  </div>
                )}
              </div>
            ) : (
              <div style={{ padding: '16px 8px', textAlign: 'center', color: '#64748b' }}>
                <div style={{ fontSize: 24, marginBottom: 4 }}>🛒</div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>Your cart is empty</div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Add wholesale packs to unlock slab tiers</div>
              </div>
            )}

            {/* Savings notification */}
            {hasItems && totalSavings > 0 && (
              <div style={{ marginTop: 8, padding: '6px 9px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, color: '#047857', fontWeight: 700 }}>
                  ✨ Slab Tier Savings:
                </span>
                <span style={{ fontSize: 12, color: '#047857', fontWeight: 900 }}>
                  -₹{totalSavings.toLocaleString('en-IN')}
                </span>
              </div>
            )}

            {/* Action Buttons */}
            <div style={{ display: 'grid', gridTemplateColumns: hasItems ? '1fr 1fr' : '1fr', gap: 7, marginTop: 10 }}>
              <button
                type="button"
                onClick={() => navigate(cartPath)}
                style={{
                  padding: '8px 10px',
                  borderRadius: 9,
                  border: '1.5px solid #e2e8f0',
                  background: '#f8fafc',
                  color: '#334155',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = '#ea580c'}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = '#e2e8f0'}
              >
                {hasItems ? 'View Cart' : 'Open Cart'}
              </button>
              {hasItems && (
                <button
                  type="button"
                  onClick={() => navigate(checkoutPath)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 9,
                    border: 'none',
                    background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                    color: '#fff',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 3px 12px rgba(234, 88, 12, 0.35)'
                  }}
                >
                  Checkout ➔
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Floating Cart Launcher: Matching Twin Orb with Animated Aura & Glow */}
      <motion.div
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.93 }}
        style={{
          position: 'relative',
          width: isMobile ? 44 : 48,
          height: isMobile ? 44 : 48,
          pointerEvents: 'auto',
          animation: 'floatingCartLauncher 3.5s ease-in-out infinite'
        }}
      >
        {/* Soft Ambient Radial Glow */}
        <div className="cart-aura-ring-glow" />

        {/* Animated Conic Spectrum Ring */}
        <div className="cart-aura-ring" />

        <button
          type="button"
          className="floating-cart-btn"
          onClick={handlePillClick}
          aria-label={hasItems ? `Cart with ${totalUnits} units, total ₹${finalTotal}` : 'Open wholesale cart'}
          style={{
            position: 'relative',
            zIndex: 1,
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.72) 0%, rgba(255, 247, 237, 0.55) 50%, rgba(254, 215, 170, 0.38) 100%)',
            backdropFilter: 'blur(24px) saturate(200%)',
            WebkitBackdropFilter: 'blur(24px) saturate(200%)',
            border: '1.5px solid rgba(255, 255, 255, 0.90)',
            boxShadow: '0 8px 24px -2px rgba(234, 88, 12, 0.28), 0 2px 8px rgba(15, 23, 42, 0.08), inset 0 1.5px 2px rgba(255, 255, 255, 0.95), inset 0 -1.5px 2px rgba(234, 88, 12, 0.15)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            outline: 'none',
            overflow: 'hidden',
            padding: 0
          }}
        >
          {/* Light Sheen Sweep Overlay */}
          <div className="cart-sheen-sweep" />

          {/* Saffron Wholesale Shopping Bag SVG Icon */}
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'transparent',
              borderRadius: '50%',
              padding: 2,
              position: 'relative',
              zIndex: 2
            }}
          >
            <svg
              width={isMobile ? 20 : 22}
              height={isMobile ? 20 : 22}
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              style={{ filter: 'drop-shadow(0 1.5px 2px rgba(234, 88, 12, 0.25))' }}
            >
              <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4H6z" stroke="#ea580c" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M3 6h18" stroke="#ea580c" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M16 10a4 4 0 01-8 0" stroke="#ea580c" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
        </button>

        {/* Dynamic Counter Badge with Spring Pop Physics */}
        {hasItems && (
          <motion.div
            key={`badge-${totalUnits}`}
            initial={{ scale: 1.35, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', damping: 12, stiffness: 400 }}
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              zIndex: 3,
              background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
              color: '#ffffff',
              borderRadius: 999,
              minWidth: 19,
              height: 19,
              padding: '0 4.5px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 10,
              fontWeight: 900,
              border: '2px solid #ffffff',
              boxShadow: '0 2px 8px rgba(234, 88, 12, 0.45)',
              pointerEvents: 'none'
            }}
          >
            {totalUnits}
          </motion.div>
        )}
      </motion.div>
    </div>
  )
}
