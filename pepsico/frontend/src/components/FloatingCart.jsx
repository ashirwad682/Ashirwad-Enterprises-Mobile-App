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
    '/warehouse-login'
  ]

  const isHiddenRoute = hiddenRoutes.some(route => location.pathname.startsWith(route))
  if (isHiddenRoute) {
    return null
  }

  // Active shopping pages
  const isShoppingRoute = 
    location.pathname === '/dashboard/products' || 
    location.pathname === '/dashboard/home' || 
    location.pathname === '/dashboard' || 
    location.pathname === '/dashboard/' ||
    location.pathname === '/' ||
    location.pathname === '/products' ||
    location.pathname.startsWith('/dashboard/products')

  if (!isShoppingRoute) {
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
        bottom: isMobile ? 16 : 24,
        right: isMobile ? 72 : (isTablet ? 82 : 90),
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
        @keyframes orbBreathGlow {
          0%, 100% {
            box-shadow: 0 6px 20px -2px rgba(255, 103, 31, 0.38), 0 2px 8px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(255, 255, 255, 0.95);
          }
          50% {
            box-shadow: 0 10px 28px 2px rgba(255, 103, 31, 0.55), 0 4px 14px rgba(15, 23, 42, 0.12), 0 0 0 2.5px rgba(255, 103, 31, 0.4);
          }
        }
        @keyframes lightSheenSweep {
          0% { transform: translateX(-150%) rotate(25deg); }
          45%, 100% { transform: translateX(200%) rotate(25deg); }
        }
        .cart-light-sheen {
          position: absolute;
          top: 0;
          left: 0;
          width: 45%;
          height: 100%;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.7), transparent);
          transform: skewX(-20deg);
          animation: lightSheenSweep 3.5s infinite ease-in-out;
          pointer-events: none;
        }
        .floating-cart-btn {
          cursor: pointer;
          outline: none;
          user-select: none;
          -webkit-user-select: none;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
        }
        .floating-cart-btn:active {
          transform: scale(0.94);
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
              background: 'rgba(255, 255, 255, 0.97)',
              backdropFilter: 'blur(24px) saturate(180%)',
              WebkitBackdropFilter: 'blur(24px) saturate(180%)',
              border: '1.5px solid rgba(255, 103, 31, 0.38)',
              borderRadius: 20,
              boxShadow: '0 20px 48px -8px rgba(15, 23, 42, 0.16), 0 8px 24px -4px rgba(255, 103, 31, 0.2), 0 0 0 1px rgba(255, 255, 255, 0.95)',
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

      {/* Main Floating Cart Button: Circular Orb -> Smoothly Expands on Hover -> Click to Redirect */}
      <motion.button
        type="button"
        className="floating-cart-btn"
        layout
        onClick={handlePillClick}
        whileHover={{ scale: 1.05, y: -2 }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: 'spring', damping: 22, stiffness: 350 }}
        style={{
          position: 'relative',
          borderRadius: 999,
          background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.98) 0%, rgba(255, 248, 240, 0.96) 100%)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '2px solid #ff671f',
          height: isMobile ? 48 : 52,
          minWidth: isMobile ? 48 : 52,
          padding: (isHovered && !isMobile)
            ? '0 16px 0 8px'
            : (isMobile ? '0 7px' : '0 8px'),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: (isHovered && !isMobile) ? 10 : 0,
          color: '#0f172a',
          overflow: 'hidden',
          animation: 'orbBreathGlow 2.8s infinite ease-in-out',
          boxSizing: 'border-box',
          zIndex: 99991,
          boxShadow: '0 6px 20px -2px rgba(255, 103, 31, 0.38)'
        }}
        aria-label={hasItems ? `Cart with ${totalUnits} units, total ₹${finalTotal}` : 'Open cart'}
      >
        {/* Light Shimmer Sweep */}
        <div className="cart-light-sheen" />

        {/* Cart Icon Orb Container with Concentric Soft Halo & Animated Badge */}
        <div 
          style={{ 
            position: 'relative', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          {/* Concentric Halo Background */}
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(255, 103, 31, 0.16) 0%, rgba(255, 103, 31, 0.08) 100%)',
              borderRadius: '50%',
              width: isMobile ? 34 : 36,
              height: isMobile ? 34 : 36,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1.5px solid rgba(255, 103, 31, 0.45)',
              boxShadow: 'inset 0 0 0 2px rgba(255, 103, 31, 0.1), 0 2px 6px rgba(255, 103, 31, 0.15)'
            }}
          >
            {/* Clean Saffron Shopping Bag Icon */}
            <svg width={isMobile ? 18 : 20} height={isMobile ? 18 : 20} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4H6z" stroke="#ea580c" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M3 6h18" stroke="#ea580c" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M16 10a4 4 0 01-8 0" stroke="#ea580c" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>

          {/* Dynamic Counter Badge with Spring Pop Physics */}
          {hasItems && (
            <motion.div
              key={`badge-${totalUnits}`}
              initial={{ scale: 1.35, rotate: -10 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', damping: 12, stiffness: 400 }}
              style={{
                position: 'absolute',
                top: -5,
                right: -6,
                background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                color: '#ffffff',
                borderRadius: 999,
                minWidth: 19,
                height: 19,
                padding: '0 4.5px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 9.5,
                fontWeight: 900,
                border: '2px solid #ffffff',
                boxShadow: '0 2px 6px rgba(234, 88, 12, 0.5)'
              }}
            >
              {totalUnits}
            </motion.div>
          )}
        </div>

        {/* Smooth Unfolding Content on Hover (Desktop) */}
        <AnimatePresence>
          {isHovered && !isMobile && (
            <motion.div
              key="cart-expanded-content"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                overflow: 'hidden',
                whiteSpace: 'nowrap'
              }}
            >
              {/* Cart Pricing & Info */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.5,
                  whiteSpace: 'nowrap',
                  justifyContent: 'center',
                  textAlign: 'left'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: 9.5, color: '#ea580c', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase', lineHeight: 1 }}>
                    CART
                  </span>
                  {hasItems && totalSavings > 0 && (
                    <span style={{ fontSize: 8, background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '1px 4px', borderRadius: 4, fontWeight: 900, lineHeight: 1 }}>
                      SAVE ₹{totalSavings}
                    </span>
                  )}
                </div>
                <motion.span
                  key={`total-${finalTotal}`}
                  initial={{ opacity: 0.7, y: -2 }}
                  animate={{ opacity: 1, y: 0 }}
                  style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.2px', lineHeight: 1.1 }}
                >
                  {hasItems ? `₹${finalTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : 'View Cart'}
                </motion.span>
              </div>

              {/* Action Arrow Icon */}
              <motion.div
                animate={{ x: 2 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  background: 'rgba(255, 103, 31, 0.12)',
                  border: '1px solid rgba(255, 103, 31, 0.35)',
                  color: '#ea580c',
                  fontSize: 12,
                  fontWeight: 900,
                  marginLeft: 1
                }}
              >
                ➔
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  )
}
