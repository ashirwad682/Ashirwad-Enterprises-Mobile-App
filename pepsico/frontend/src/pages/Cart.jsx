import React, { useState, useMemo, useEffect, useCallback, useRef, forwardRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useLoading } from '../context/LoadingContext'
import { motion, AnimatePresence, animate } from 'framer-motion'
import { useMediaQuery } from '../lib/useMediaQuery'
import { fetchOffers, fetchProductSlabs, fetchProducts } from '../api/client'
import { supabase } from '../lib/supabaseClient'
import { resolveApplicableSlab, calculateSlabDiscountAmount, formatSlabRuleText, isSlabActive } from '../lib/slabUtils'
import { parseProductMetadata, deriveBrand } from '../lib/productMetadata'

function formatCurrency(val) {
  const num = Number(val || 0)
  return num.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2
  })
}

function getBrandStyles(brandName = '') {
  const key = String(brandName || '').toLowerCase()
  if (key.includes('pepsi')) return { bg: '#e0f2fe', text: '#0369a1', border: '#bae6fd', icon: '🥤' }
  if (key.includes('dew')) return { bg: '#f0fdf4', text: '#15803d', border: '#bbf7d0', icon: '⚡' }
  if (key.includes('lay')) return { bg: '#fffbeb', text: '#b45309', border: '#fde68a', icon: '🥔' }
  if (key.includes('cheetos')) return { bg: '#fff7ed', text: '#ea580c', border: '#fed7aa', icon: '🐆' }
  if (key.includes('doritos')) return { bg: '#fef2f2', text: '#dc2626', border: '#fecaca', icon: '🔺' }
  if (key.includes('kurkure')) return { bg: '#fff7ed', text: '#c2410c', border: '#fed7aa', icon: '🌶️' }
  if (key.includes('sting')) return { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca', icon: '⚡' }
  if (key.includes('gatorade')) return { bg: '#fff7ed', text: '#c2410c', border: '#fed7aa', icon: '🏃' }
  if (key.includes('aquafina')) return { bg: '#ecfeff', text: '#0891b2', border: '#a5f3fc', icon: '💧' }
  if (key.includes('tropicana') || key.includes('slice')) return { bg: '#fffbeb', text: '#d97706', border: '#fde68a', icon: '🥭' }
  if (key.includes('7up') || key.includes('seven')) return { bg: '#f0fdf4', text: '#16a34a', border: '#bbf7d0', icon: '🍋' }
  return { bg: '#f1f5f9', text: '#475569', border: '#e2e8f0', icon: '📦' }
}

/* ───────────────────────── helpers (unchanged business logic) ───────────────────────── */

function normalizeOfferForCart(offer) {
  if (!offer) return null
  return {
    ...offer,
    id: offer.id || offer.offer_id || null,
    title: offer.title || offer.name || null,
    message: offer.message || offer.description || null,
    productId: offer.productId || offer.product_id || null,
    discountType: String(offer.discountType || offer.discount_type || '').trim().toLowerCase(),
    discountValue: Number(offer.discountValue ?? offer.discount_value ?? 0) || 0,
    minimumAmount: Number(offer.minimumAmount ?? offer.minimum_amount ?? 0) || 0
  }
}

function calculateAdminOfferSavings(offer, items, slabAdjustedSubtotal) {
  const normalized = normalizeOfferForCart(offer)
  if (!normalized || slabAdjustedSubtotal <= 0) return 0
  if (slabAdjustedSubtotal < normalized.minimumAmount) return 0

  const baseItems = normalized.productId
    ? items.filter(({ product }) => String(product?.id || '') === String(normalized.productId))
    : items

  const eligibleItems = baseItems.filter(({ slab, qty }) => {
    if (slab && qty >= Number(slab.min_quantity || 0)) return false
    return true
  })

  if (!eligibleItems.length) return 0

  const eligibleTotal = eligibleItems.reduce((sum, { product, qty }) => {
    return sum + (Number(product?.price || 0) * Number(qty || 0))
  }, 0)

  const discountValue = (normalized.discountType === 'percent' || normalized.discountType === 'percentage')
    ? eligibleTotal * (normalized.discountValue / 100)
    : normalized.discountValue * eligibleItems.reduce((sum, { qty }) => sum + Number(qty || 0), 0)

  return Math.min(slabAdjustedSubtotal, Math.max(0, discountValue))
}

/* ───────────────────────── Animated counter ───────────────────────── */
function AnimatedPrice({ value, prefix = '₹' }) {
  const ref = useRef(null)
  const prev = useRef(value)

  useEffect(() => {
    const from = prev.current
    prev.current = value
    if (!ref.current) return
    const ctrl = animate(from, value, {
      duration: 0.4,
      ease: 'easeOut',
      onUpdate(v) {
        if (ref.current) ref.current.textContent = prefix + v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      }
    })
    return () => ctrl.stop()
  }, [value, prefix])

  return <span ref={ref}>{prefix}{value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
}

/* ───────────────────────── Product image with fallback ───────────────────────── */
function ProductImage({ src, name }) {
  const [err, setErr] = useState(false)
  const initials = (name || '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()

  if (!src || err) {
    return (
      <div style={{
        width: '100%', height: '100%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
        borderRadius: 'inherit',
        fontSize: 20, fontWeight: 800, color: '#64748b', letterSpacing: 1
      }}>
        {initials || 'PEP'}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={name}
      onError={() => setErr(true)}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        borderRadius: 'inherit',
        padding: 4,
        transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      loading="lazy"
    />
  )
}

/* ───────────────────────── B2B Quantity Controller ───────────────────────── */
function QtyStepper({ qty, onInc, onDec, onAddBulk, onSubBulk, maxStock = 999999 }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      {/* Primary - / + stepper */}
      <div style={{
        display: 'inline-flex',
        alignItems: 'center',
        borderRadius: 14,
        border: '1.5px solid rgba(10, 29, 83, 0.12)',
        background: '#ffffff',
        boxShadow: '0 2px 8px rgba(10, 29, 83, 0.04)',
        padding: '2px 4px'
      }}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.86 }}
          whileHover={{ backgroundColor: '#f8fafc' }}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onDec()
          }}
          aria-label="Decrease quantity"
          style={{
            width: 34,
            height: 34,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: 'none',
            borderRadius: 10,
            background: 'transparent',
            cursor: 'pointer',
            fontSize: 18,
            fontWeight: 700,
            color: '#ff671f',
            userSelect: 'none'
          }}
        >
          −
        </motion.button>

        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={qty}
            initial={{ y: 6, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -6, opacity: 0 }}
            transition={{ duration: 0.15 }}
            style={{
              minWidth: 42,
              textAlign: 'center',
              fontWeight: 800,
              fontSize: 15,
              color: '#0f172a',
              padding: '0 4px',
              userSelect: 'none'
            }}
          >
            {qty}
          </motion.span>
        </AnimatePresence>

        <motion.button
          type="button"
          whileTap={{ scale: 0.86 }}
          whileHover={{ backgroundColor: '#f8fafc' }}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            if (qty < maxStock) onInc()
          }}
          disabled={qty >= maxStock}
          aria-label="Increase quantity"
          style={{
            width: 34,
            height: 34,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: 'none',
            borderRadius: 10,
            background: 'transparent',
            cursor: qty >= maxStock ? 'not-allowed' : 'pointer',
            fontSize: 18,
            fontWeight: 700,
            color: '#ff671f',
            opacity: qty >= maxStock ? 0.4 : 1,
            userSelect: 'none'
          }}
        >
          +
        </motion.button>
      </div>

      {/* Quick subtract pills: -10, -50, -100 */}
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {[10, 50, 100].map(bump => {
          const isAtMin = qty <= 1
          return (
            <motion.button
              key={`sub-${bump}`}
              type="button"
              whileHover={!isAtMin ? { scale: 1.05, backgroundColor: '#fef2f2' } : {}}
              whileTap={!isAtMin ? { scale: 0.94 } : {}}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (!isAtMin && onSubBulk) onSubBulk(bump)
              }}
              disabled={isAtMin}
              title={`Quick decrease -${bump} units`}
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: isAtMin ? '#94a3b8' : '#dc2626',
                background: isAtMin ? '#f8fafc' : '#ffffff',
                border: `1px solid ${isAtMin ? '#e2e8f0' : '#fecaca'}`,
                padding: '6px 9px',
                borderRadius: 8,
                cursor: isAtMin ? 'not-allowed' : 'pointer',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                userSelect: 'none',
                opacity: isAtMin ? 0.5 : 1,
                transition: 'all 0.15s ease'
              }}
            >
              −{bump}
            </motion.button>
          )
        })}
      </div>

      {/* Quick add pills: +10, +50, +100 */}
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {[10, 50, 100].map(bump => {
          const isAtMax = maxStock > 0 && qty >= maxStock
          return (
            <motion.button
              key={`add-${bump}`}
              type="button"
              whileHover={!isAtMax ? { scale: 1.05, backgroundColor: '#fff7ed' } : {}}
              whileTap={!isAtMax ? { scale: 0.94 } : {}}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (!isAtMax && onAddBulk) onAddBulk(bump)
              }}
              disabled={isAtMax}
              title={`Quick add +${bump} units`}
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: isAtMax ? '#94a3b8' : '#ea580c',
                background: '#ffffff',
                border: `1px solid ${isAtMax ? '#e2e8f0' : '#fed7aa'}`,
                padding: '6px 9px',
                borderRadius: 8,
                cursor: isAtMax ? 'not-allowed' : 'pointer',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                userSelect: 'none',
                opacity: isAtMax ? 0.5 : 1,
                transition: 'all 0.15s ease'
              }}
            >
              +{bump}
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

/* ───────────────────────── Modern Cart Item Card ───────────────────────── */
const CartItemCard = forwardRef(function CartItemCard({
  product,
  qty,
  slab,
  allSlabs = [],
  nextSlab = null,
  qtyNeededForNext = 0,
  slab_discount = 0,
  rawTotal = 0,
  totalAfter = 0,
  hasSlabOffers = false,
  index,
  dispatch,
  isMobile,
  selected = true
}, ref) {
  const price = Number(product.price || 0)
  const mrp = Number(product.mrp || 0)
  const brandName = deriveBrand(product.name || '')
  const brandStyle = getBrandStyles(brandName)
  const meta = parseProductMetadata(product.description)
  const maxStock = (product.stock !== undefined && product.stock !== null) ? Number(product.stock) : 999999

  const handleRemove = useCallback(() => {
    dispatch({ type: 'remove_product', id: product.id })
  }, [dispatch, product.id])

  const slabRule = slab ? (slab.rule_text || formatSlabRuleText(slab) || (slab.discount_type === 'percent'
    ? `${Number(slab.discount_value)}% off on ${Number(slab.min_quantity)}+ Qty`
    : `₹${Number(slab.discount_value).toFixed(2)} off per unit on ${Number(slab.min_quantity)}+ Qty`)) : ''

  const handleQtyChange = useCallback((newQty) => {
    if (newQty <= 0) {
      dispatch({ type: 'remove_product', id: product.id })
      return
    }
    if (maxStock > 0 && newQty > maxStock) return

    const newSlab = resolveApplicableSlab(allSlabs, newQty)
    dispatch({
      type: 'set_qty',
      id: product.id,
      qty: newQty,
      product,
      slab: newSlab,
      slabs: allSlabs
    })
  }, [allSlabs, dispatch, product, maxStock])

  const handleAddBulk = useCallback((amount) => {
    handleQtyChange(qty + amount)
  }, [handleQtyChange, qty])

  const handleSubBulk = useCallback((amount) => {
    handleQtyChange(Math.max(1, qty - amount))
  }, [handleQtyChange, qty])

  const hasActiveSlab = Boolean(slab && slab_discount > 0)
  const savingsPct = rawTotal > 0 ? Math.round((slab_discount / rawTotal) * 100) : 0

  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{
        opacity: selected ? 1 : 0.72,
        y: 0,
        scale: 1,
        transition: { delay: Math.min(index * 0.04, 0.2), type: 'spring', stiffness: 280, damping: 24 }
      }}
      exit={{ opacity: 0, scale: 0.92, x: isMobile ? -140 : -80, transition: { duration: 0.2 } }}
      whileHover={{ y: -2, boxShadow: '0 12px 30px rgba(10, 29, 83, 0.08), 0 2px 6px rgba(0, 0, 0, 0.04)' }}
      style={{
        borderRadius: 20,
        background: selected ? '#ffffff' : '#f8fafc',
        border: selected ? (hasActiveSlab ? '1.5px solid #93c5fd' : '1px solid #e2e8f0') : '1.5px dashed #cbd5e1',
        boxShadow: selected ? '0 4px 20px rgba(10, 29, 83, 0.04), 0 1px 3px rgba(0, 0, 0, 0.02)' : 'none',
        position: 'relative',
        overflow: 'hidden',
        transition: 'border-color 0.2s, box-shadow 0.2s, background-color 0.2s, opacity 0.2s'
      }}
    >
      {/* Top accent badge indicator */}
      {selected && hasActiveSlab && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background: 'linear-gradient(90deg, #2563eb 0%, #06b6d4 100%)'
        }} />
      )}

      <div style={{
        padding: isMobile ? 14 : 20,
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        gap: isMobile ? 14 : 18,
        alignItems: isMobile ? 'stretch' : 'flex-start'
      }}>
        {/* Selection Checkbox */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          alignSelf: isMobile ? 'flex-start' : 'center',
          flexShrink: 0
        }}>
          <button
            type="button"
            role="checkbox"
            aria-checked={selected}
            aria-label={`Select ${product.name} for checkout`}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              dispatch({ type: 'toggle_select', id: product.id })
            }}
            style={{
              width: 24,
              height: 24,
              borderRadius: 7,
              border: selected ? '2px solid #ff671f' : '2px solid #94a3b8',
              background: selected ? '#ff671f' : '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              padding: 0,
              boxShadow: selected ? '0 2px 6px rgba(255, 103, 31, 0.28)' : 'none'
            }}
            title={selected ? 'Deselect product (save for future)' : 'Select product for checkout'}
          >
            {selected && (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            )}
          </button>
        </div>

        {/* Left: Product media & badge */}
        <div style={{
          display: 'flex',
          flexDirection: isMobile ? 'row' : 'column',
          alignItems: isMobile ? 'center' : 'flex-start',
          gap: 12,
          flexShrink: 0
        }}>
          <div style={{
            width: isMobile ? 84 : 96,
            height: isMobile ? 84 : 96,
            borderRadius: 16,
            background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
            border: '1px solid #e2e8f0',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative'
          }}>
            <ProductImage src={product.image_url} name={product.name} />
          </div>

          {/* Brand tag */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 10.5,
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
              padding: '3px 8px',
              borderRadius: 6,
              background: brandStyle.bg,
              color: brandStyle.text,
              border: `1px solid ${brandStyle.border}`,
              whiteSpace: 'nowrap'
            }}>
              <span>{brandStyle.icon}</span>
              <span>{brandName}</span>
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: '#16a34a' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
              <span>In Stock</span>
            </div>
          </div>
        </div>

        {/* Center: Details and Slab logic */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 style={{
                  margin: 0,
                  fontSize: isMobile ? 16 : 17,
                  fontWeight: 800,
                  color: selected ? '#0f172a' : '#64748b',
                  lineHeight: 1.3
                }}>
                  {product.name}
                </h3>
                {!selected && (
                  <span style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#64748b',
                    background: '#e2e8f0',
                    padding: '2px 8px',
                    borderRadius: 6
                  }}>
                    Saved for future
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                {mrp > 0 && (
                  <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 500 }}>
                    MRP ₹{mrp.toFixed(2)} / piece
                  </span>
                )}
                {meta.specifications?.['Units per Case'] && (
                  <>
                    <span style={{ color: '#cbd5e1' }}>•</span>
                    <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                      📦 {meta.specifications['Units per Case']} pieces / unit
                    </span>
                  </>
                )}
                <span style={{ color: '#cbd5e1' }}>•</span>
                <span style={{ fontSize: 12, color: selected ? '#0a1d53' : '#94a3b8', fontWeight: 700 }}>
                  Wholesale: ₹{price.toLocaleString('en-IN', { minimumFractionDigits: 2 })}/unit
                </span>
              </div>
            </div>

            {/* Desktop Price Header */}
            {!isMobile && (
              <div style={{ textAlign: 'right', minWidth: 120 }}>
                <div style={{
                  fontWeight: 900,
                  fontSize: 20,
                  color: selected ? '#0f172a' : '#94a3b8',
                  letterSpacing: -0.3
                }}>
                  <AnimatedPrice value={hasActiveSlab ? totalAfter : rawTotal} />
                </div>
                {!selected ? (
                  <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>
                    Not in checkout total
                  </span>
                ) : hasActiveSlab ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, marginTop: 2 }}>
                    <span style={{ fontSize: 12, color: '#94a3b8', textDecoration: 'line-through', fontWeight: 500 }}>
                      ₹{rawTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#15803d',
                      background: '#dcfce7',
                      padding: '2px 7px',
                      borderRadius: 6,
                      border: '1px solid #bbf7d0'
                    }}>
                      Save ₹{formatCurrency(slab_discount)} ({savingsPct}%)
                    </span>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* ─── DYNAMIC SLAB OFFER VISUALIZER ─── */}
          {hasSlabOffers && (
            <div style={{
              marginTop: 12,
              padding: '12px 14px',
              borderRadius: 14,
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: 10
            }}>
              {/* 1. All available slab tiers */}
              <div>
                <div style={{
                  fontSize: 11,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: 0.6,
                  color: '#475569',
                  marginBottom: 6,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5
                }}>
                  <span>🏷️ Wholesale Slab Tiers (Click to select):</span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {allSlabs.map((s, idx) => {
                    const nextTier = allSlabs[idx + 1]
                    const tierRange = nextTier
                      ? `${s.min_quantity}–${Number(nextTier.min_quantity) - 1} units`
                      : `${s.min_quantity}+ units`
                    const tierBenefit = s.discount_type === 'percent'
                      ? `${Number(s.discount_value)}% OFF`
                      : `₹${Number(s.discount_value)}/unit OFF`
                    const isTierActive = slab && Number(slab.min_quantity) === Number(s.min_quantity)

                    return (
                      <motion.button
                        key={s.id || idx}
                        type="button"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          if (qty < Number(s.min_quantity)) {
                            handleQtyChange(Number(s.min_quantity))
                          }
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '5px 12px',
                          borderRadius: 8,
                          fontSize: 11.5,
                          fontWeight: isTierActive ? 800 : 600,
                          border: isTierActive ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                          background: isTierActive ? 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)' : '#ffffff',
                          color: isTierActive ? '#ffffff' : '#334155',
                          cursor: qty < Number(s.min_quantity) ? 'pointer' : 'default',
                          boxShadow: isTierActive ? '0 2px 8px rgba(37, 99, 235, 0.28)' : '0 1px 2px rgba(0,0,0,0.03)',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {isTierActive && <span>✓</span>}
                        <span>{tierRange}</span>
                        <span style={{ opacity: isTierActive ? 0.9 : 0.6 }}>→</span>
                        <span>{tierBenefit}</span>
                      </motion.button>
                    )
                  })}
                </div>
              </div>

              {/* 2. Active Slab Applied Breakdown */}
              {hasActiveSlab && (
                <motion.div
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  style={{
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #eff6ff 0%, #e0f2fe 100%)',
                    border: '1px solid #bfdbfe'
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    fontSize: 12.5,
                    fontWeight: 800,
                    color: '#1d4ed8',
                    marginBottom: 4
                  }}>
                    <span>🎯 {slabRule}</span>
                    <span style={{ color: '#15803d', background: '#dcfce7', padding: '1px 7px', borderRadius: 6 }}>
                      Saved ₹{formatCurrency(slab_discount)}
                    </span>
                  </div>

                  <div style={{
                    fontSize: 11.5,
                    color: '#475569',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '2px 8px'
                  }}>
                    <span>Rate: ₹{formatCurrency(price)}</span>
                    <span style={{ color: '#cbd5e1' }}>•</span>
                    <span>Raw: ₹{formatCurrency(rawTotal)}</span>
                    <span style={{ color: '#cbd5e1' }}>•</span>
                    <span style={{ color: '#16a34a', fontWeight: 700 }}>Discount: −₹{formatCurrency(slab_discount)}</span>
                    <span style={{ color: '#cbd5e1' }}>•</span>
                    <span style={{ color: '#1d4ed8', fontWeight: 800 }}>Net: ₹{formatCurrency(totalAfter)}</span>
                  </div>
                </motion.div>
              )}

              {/* 3. Next Slab Unlock Incentive */}
              {nextSlab && (
                <div style={{
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
                  border: '1px solid #bbf7d0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10
                }}>
                  <div style={{ fontSize: 12, color: '#166534', fontWeight: 600 }}>
                    ⚡ Add <strong style={{ color: '#15803d', fontWeight: 800 }}>{qtyNeededForNext} more units</strong> to unlock <strong>{nextSlab.discount_type === 'percent' ? `${nextSlab.discount_value}% OFF` : `₹${nextSlab.discount_value}/unit OFF`}</strong> ({nextSlab.min_quantity}+ units)!
                  </div>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      handleQtyChange(Number(nextSlab.min_quantity))
                    }}
                    style={{
                      background: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 8,
                      padding: '5px 12px',
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                      boxShadow: '0 2px 6px rgba(22, 163, 74, 0.25)',
                      whiteSpace: 'nowrap',
                      flexShrink: 0
                    }}
                  >
                    + Add {qtyNeededForNext}
                  </motion.button>
                </div>
              )}
            </div>
          )}

          {/* Bottom Row: Quantity Stepper + Remove button */}
          <div style={{
            display: 'flex',
            flexDirection: isMobile ? 'column' : 'row',
            justifyContent: 'space-between',
            alignItems: isMobile ? 'stretch' : 'center',
            gap: 12,
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid #f1f5f9'
          }}>
            {/* Mobile price row */}
            {isMobile && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Item Total</span>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 900, fontSize: 19, color: selected ? '#0f172a' : '#94a3b8' }}>
                    <AnimatedPrice value={hasActiveSlab ? totalAfter : rawTotal} />
                  </div>
                  {!selected ? (
                    <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>
                      Not in checkout total
                    </span>
                  ) : hasActiveSlab ? (
                    <span style={{ fontSize: 11, color: '#16a34a', fontWeight: 700 }}>
                      Saved ₹{formatCurrency(slab_discount)}
                    </span>
                  ) : null}
                </div>
              </div>
            )}

            {/* Stepper with -10, -50, -100 and +10, +50, +100 volume buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Quantity:</span>
              <QtyStepper
                qty={qty}
                onInc={() => handleQtyChange(qty + 1)}
                onDec={() => handleQtyChange(qty - 1)}
                onAddBulk={handleAddBulk}
                onSubBulk={handleSubBulk}
                maxStock={maxStock}
              />
            </div>

            {/* Remove button */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.02, backgroundColor: '#fef2f2', color: '#dc2626' }}
              whileTap={{ scale: 0.95 }}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                handleRemove()
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                background: 'transparent',
                border: '1px solid #fee2e2',
                borderRadius: 10,
                padding: '6px 12px',
                fontSize: 12,
                fontWeight: 600,
                color: '#ef4444',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                alignSelf: isMobile ? 'flex-end' : 'center'
              }}
              title="Remove item from cart"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M5.5 2h5a1 1 0 011 1H4.5a1 1 0 011-1zM3 4.5h10l-.7 8.4a1.5 1.5 0 01-1.5 1.35H5.2a1.5 1.5 0 01-1.5-1.35L3 4.5z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/><path d="M2 4.5h12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
              <span>Remove</span>
            </motion.button>
          </div>
        </div>
      </div>
    </motion.div>
  )
})

/* ───────────────────────── Empty Cart State ───────────────────────── */
function EmptyCartState({ navigate }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 220, damping: 22 }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '80px 24px',
        textAlign: 'center',
        minHeight: '60vh'
      }}
    >
      <motion.div
        animate={{ y: [0, -10, 0] }}
        transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
        style={{
          width: 130,
          height: 130,
          borderRadius: 36,
          background: 'linear-gradient(135deg, #fff7ed 0%, #eff6ff 50%, #f0fdf4 100%)',
          border: '2px solid rgba(255, 103, 31, 0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 12px 36px rgba(255, 103, 31, 0.12)',
          marginBottom: 28
        }}
      >
        <span style={{ fontSize: 56 }}>🛒</span>
      </motion.div>

      <h2 style={{ fontWeight: 900, fontSize: 28, color: '#0f172a', margin: 0, letterSpacing: -0.6 }}>
        Your Cart is Empty
      </h2>
      <p style={{ color: '#64748b', fontSize: 15, maxWidth: 380, marginTop: 10, lineHeight: 1.6 }}>
        You haven't added any products to your wholesale dispatch yet. Explore our portfolio to unlock bulk slab pricing!
      </p>

      <motion.button
        whileHover={{ scale: 1.03, boxShadow: '0 8px 26px rgba(255, 103, 31, 0.3)' }}
        whileTap={{ scale: 0.97 }}
        onClick={() => navigate('/dashboard/products')}
        style={{
          marginTop: 28,
          padding: '14px 36px',
          borderRadius: 14,
          background: 'linear-gradient(135deg, #ff671f 0%, #fb923c 100%)',
          color: '#ffffff',
          fontWeight: 800,
          fontSize: 15,
          border: 'none',
          cursor: 'pointer',
          boxShadow: '0 4px 18px rgba(255, 103, 31, 0.22)',
          display: 'flex',
          alignItems: 'center',
          gap: 8
        }}
      >
        <span>Explore Catalog</span>
        <span>→</span>
      </motion.button>
    </motion.div>
  )
}

/* ───────────────────────── MAIN CART PAGE ───────────────────────── */
export default function Cart() {
  const { state, dispatch } = useCart()
  const { startLoading, stopLoading, showError } = useLoading()
  const items = useMemo(() => Object.values(state.items || {}), [state.items])
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 640px)')
  const isTablet = useMediaQuery('(max-width: 1024px)')

  const [offers, setOffers] = useState([])
  const [offerLoadError, setOfferLoadError] = useState(null)
  const [productSlabsById, setProductSlabsById] = useState({})
  const [refreshing, setRefreshing] = useState(false)
  const [cartSyncError, setCartSyncError] = useState(null)
  const [showClearConfirm, setShowClearConfirm] = useState(false)

  const slabsCacheRef = useRef({})
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    if (document.documentElement) document.documentElement.scrollTop = 0
    if (document.body) document.body.scrollTop = 0
    return () => {
      isMountedRef.current = false
    }
  }, [])

  // Stable string primitive for product IDs
  const productIdsKey = useMemo(() => {
    return Array.from(new Set(items.map(item => String(item.product?.id || '')).filter(Boolean))).sort().join(',')
  }, [items])

  // Unified cart refresh / sync function
  const loadCartData = useCallback(async (isUserInitiated = false) => {
    if (items.length === 0) {
      if (isMountedRef.current) {
        setProductSlabsById({})
        setRefreshing(false)
      }
      return
    }

    if (isMountedRef.current) {
      setRefreshing(true)
      setCartSyncError(null)
    }

    const reqId = isUserInitiated
      ? startLoading('cart_sync', 'Syncing cart with latest prices & offers…', { blocking: false })
      : null

    try {
      const currentProductIds = Array.from(
        new Set(items.map(item => String(item.product?.id || '')).filter(Boolean))
      )

      const [slabsResults, productsResult, offersResult] = await Promise.allSettled([
        Promise.all(currentProductIds.map(async (productId) => {
          try {
            const slabs = await fetchProductSlabs(productId)
            return [productId, Array.isArray(slabs) ? slabs : []]
          } catch (err) {
            console.warn(`Error loading slabs for ${productId}:`, err)
            return [productId, slabsCacheRef.current[productId]?.slabs || []]
          }
        })),

        fetchProducts({ forceRefresh: isUserInitiated }).catch(err => {
          console.warn('Error refreshing product list for cart:', err)
          return null
        }),

        (async () => {
          let userId = null
          try {
            const authResult = await supabase.auth.getSession()
            userId = authResult?.data?.session?.user?.id || null
          } catch (authErr) {
            console.warn('Auth lookup failed in cart load:', authErr)
          }
          return fetchOffers(userId)
        })().catch(err => {
          console.warn('Error fetching offers for cart:', err)
          return []
        })
      ])

      if (!isMountedRef.current) return

      // 1. Process Slabs
      if (slabsResults.status === 'fulfilled' && Array.isArray(slabsResults.value)) {
        const slabsMap = {}
        for (const [pId, slabs] of slabsResults.value) {
          slabsMap[pId] = { loaded: true, slabs }
          slabsCacheRef.current[pId] = { loaded: true, slabs }
          if (slabs.length > 0) {
            dispatch({ type: 'update_item_slabs', productId: pId, slabs })
          }
        }
        setProductSlabsById(prev => ({ ...prev, ...slabsMap }))
      }

      // 2. Process latest product price & stock updates
      if (productsResult.status === 'fulfilled' && Array.isArray(productsResult.value) && productsResult.value.length > 0) {
        const pMap = {}
        for (const prod of productsResult.value) {
          if (prod?.id) pMap[String(prod.id)] = prod
        }
        dispatch({ type: 'refresh_products', productsMap: pMap })
      }

      // 3. Process active Admin Offers
      if (offersResult.status === 'fulfilled') {
        setOffers(Array.isArray(offersResult.value) ? offersResult.value : [])
        setOfferLoadError(null)
      } else {
        setOfferLoadError(offersResult.reason?.message || 'Failed to load offers')
      }

    } catch (err) {
      console.error('Cart sync error:', err)
      const msg = err?.message || 'Failed to sync cart data'
      if (isMountedRef.current) {
        setCartSyncError(msg)
      }
      if (isUserInitiated) {
        showError(msg, () => loadCartData(true))
      }
    } finally {
      if (isMountedRef.current) {
        setRefreshing(false)
      }
      if (reqId) stopLoading(reqId)
    }
  }, [items, dispatch, startLoading, stopLoading, showError])

  // Sync data on mount or ID changes
  const prevProductIdsKeyRef = useRef(null)
  useEffect(() => {
    if (productIdsKey === '') {
      setProductSlabsById({})
      prevProductIdsKeyRef.current = ''
      return
    }

    if (prevProductIdsKeyRef.current !== productIdsKey) {
      prevProductIdsKeyRef.current = productIdsKey
      loadCartData(false)
    }
  }, [productIdsKey, loadCartData])

  // Resolve all cart items dynamically with backend slab logic
  const resolvedCartItems = useMemo(() => {
    return items.map((item) => {
      const qty = Number(item.qty || 0)
      const price = Number(item.product?.price || 0)
      const productId = String(item.product?.id || '')
      const slabEntry = productSlabsById[productId]

      const candidateSlabs = slabEntry?.loaded
        ? slabEntry.slabs
        : (item.slabs || (Array.isArray(item.product?.slabs) ? item.product.slabs : (item.slab ? [item.slab] : [])))

      // Filter active slabs
      const activeSlabs = candidateSlabs
        .filter(s => isSlabActive(s))
        .sort((a, b) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0))

      // Determine currently applicable slab
      const currentSlab = resolveApplicableSlab(activeSlabs, qty) || null
      const slabDiscount = calculateSlabDiscountAmount({ price, quantity: qty, slab: currentSlab })
      const rawTotal = price * qty
      const totalAfter = Math.max(0, rawTotal - slabDiscount)

      // Next slab target calculation
      const nextSlab = activeSlabs.find(s => Number(s.min_quantity || 0) > qty) || null
      const qtyNeededForNext = nextSlab ? (Number(nextSlab.min_quantity) - qty) : 0

      return {
        ...item,
        price,
        rawTotal,
        slab: currentSlab,
        slab_discount: slabDiscount,
        totalAfter,
        allSlabs: activeSlabs,
        hasSlabOffers: activeSlabs.length > 0,
        nextSlab,
        qtyNeededForNext,
        selected: item.selected !== false
      }
    })
  }, [items, productSlabsById])

  // Filter selected cart items for checkout calculations
  const selectedCartItems = useMemo(() => {
    return resolvedCartItems.filter(item => item.selected !== false)
  }, [resolvedCartItems])

  // Compute raw subtotal for selected products
  const rawSubtotal = useMemo(() => {
    return selectedCartItems.reduce((sum, item) => sum + item.rawTotal, 0)
  }, [selectedCartItems])

  // Total slab savings for selected products
  const totalSlabSavings = useMemo(() => {
    return selectedCartItems.reduce((sum, item) => sum + item.slab_discount, 0)
  }, [selectedCartItems])

  // Cart total after slab discount for selected products
  const slabAdjustedSubtotal = useMemo(() => {
    return Math.max(0, rawSubtotal - totalSlabSavings)
  }, [rawSubtotal, totalSlabSavings])

  const totalItemCount = useMemo(() => {
    return items.reduce((sum, item) => sum + Number(item.qty || 0), 0)
  }, [items])

  const selectedItemCount = useMemo(() => {
    return selectedCartItems.reduce((sum, item) => sum + Number(item.qty || 0), 0)
  }, [selectedCartItems])

  const allSelected = useMemo(() => {
    return items.length > 0 && selectedCartItems.length === items.length
  }, [items.length, selectedCartItems.length])

  const isIndeterminate = useMemo(() => {
    return selectedCartItems.length > 0 && selectedCartItems.length < items.length
  }, [selectedCartItems.length, items.length])

  const bestAutoOffer = useMemo(() => {
    if (selectedCartItems.length === 0) return null
    let bestOffer = null
    let bestSavings = 0

    for (const offer of offers) {
      const savings = calculateAdminOfferSavings(offer, selectedCartItems, slabAdjustedSubtotal)
      if (savings > bestSavings) {
        bestSavings = savings
        bestOffer = offer
      }
    }

    return bestOffer ? { offer: normalizeOfferForCart(bestOffer), savings: Number(bestSavings.toFixed(2)) } : null
  }, [offers, selectedCartItems, slabAdjustedSubtotal])

  const netPayable = useMemo(() => {
    const adminSavings = bestAutoOffer ? bestAutoOffer.savings : 0
    return Math.max(0, slabAdjustedSubtotal - adminSavings)
  }, [slabAdjustedSubtotal, bestAutoOffer])

  const totalAllSavings = useMemo(() => {
    const adminSavings = bestAutoOffer ? bestAutoOffer.savings : 0
    return totalSlabSavings + adminSavings
  }, [totalSlabSavings, bestAutoOffer])

  if (items.length === 0) {
    return <EmptyCartState navigate={navigate} />
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      style={{
        padding: isMobile ? '0 0 120px 0' : '0 0 50px 0',
        maxWidth: 1280,
        margin: '0 auto'
      }}
    >
      {/* ─── Hero Header & Breadcrumb ─── */}
      <div style={{ marginBottom: 24 }}>
        <div style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'stretch' : 'center',
          gap: 16
        }}>
          {/* Back button & Title */}
          <div>
            <motion.button
              type="button"
              whileHover={{ x: -3 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => navigate('/dashboard/products')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 700,
                color: '#475569',
                cursor: 'pointer',
                marginBottom: 12,
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                transition: 'all 0.15s ease'
              }}
            >
              <span>←</span>
              <span>Back to Products</span>
            </motion.button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <h1 style={{
                fontSize: isMobile ? 26 : 32,
                fontWeight: 900,
                color: '#0f172a',
                margin: 0,
                letterSpacing: -0.8
              }}>
                Wholesale Cart
              </h1>

              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 12px',
                borderRadius: 999,
                background: 'linear-gradient(135deg, #0a1d53 0%, #1e40af 100%)',
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 800,
                boxShadow: '0 2px 8px rgba(10, 29, 83, 0.2)'
              }}>
                <span>📦</span>
                <span>{totalItemCount} {totalItemCount === 1 ? 'Unit' : 'Units'}</span>
                <span style={{ opacity: 0.7 }}>•</span>
                <span>{items.length} {items.length === 1 ? 'Product' : 'Products'}</span>
              </div>
            </div>
          </div>

          {/* Action buttons: Refresh and Clear Cart */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, position: 'relative' }}>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={(e) => {
                e.preventDefault()
                loadCartData(true)
              }}
              disabled={refreshing}
              style={{
                background: '#ffffff',
                border: '1.5px solid #e2e8f0',
                borderRadius: 12,
                padding: '9px 18px',
                fontSize: 13,
                fontWeight: 700,
                color: '#334155',
                cursor: refreshing ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                transition: 'all 0.15s ease',
                opacity: refreshing ? 0.7 : 1
              }}
              title="Sync latest live prices, stock and offers"
            >
              <motion.span
                animate={refreshing ? { rotate: 360 } : { rotate: 0 }}
                transition={refreshing ? { repeat: Infinity, duration: 0.8, ease: 'linear' } : { duration: 0.2 }}
                style={{ display: 'inline-flex', fontSize: 16, fontWeight: 800 }}
              >
                ↻
              </motion.span>
              <span>{refreshing ? 'Syncing...' : 'Refresh Cart'}</span>
            </motion.button>

            {/* Clear Cart with confirmation popover */}
            <div style={{ position: 'relative' }}>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02, backgroundColor: '#fef2f2', borderColor: '#fecaca' }}
                whileTap={{ scale: 0.96 }}
                onClick={(e) => {
                  e.preventDefault()
                  setShowClearConfirm(prev => !prev)
                }}
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #fee2e2',
                  borderRadius: 12,
                  padding: '9px 18px',
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#ef4444',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  boxShadow: '0 2px 6px rgba(239,68,68,0.04)',
                  transition: 'all 0.15s ease'
                }}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M5.5 2h5a1 1 0 011 1H4.5a1 1 0 011-1zM3 4.5h10l-.7 8.4a1.5 1.5 0 01-1.5 1.35H5.2a1.5 1.5 0 01-1.5-1.35L3 4.5z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/><path d="M2 4.5h12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
                <span>Clear Cart</span>
              </motion.button>

              {/* Confirmation Popover */}
              <AnimatePresence>
                {showClearConfirm && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.92, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.92, y: 6 }}
                    transition={{ duration: 0.15 }}
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 'calc(100% + 8px)',
                      zIndex: 50,
                      width: 260,
                      padding: 16,
                      background: '#ffffff',
                      borderRadius: 16,
                      border: '1.5px solid #fecaca',
                      boxShadow: '0 12px 30px rgba(0,0,0,0.15)',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                      Clear all items?
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                      This will remove all {totalItemCount} items from your wholesale dispatch.
                    </div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={() => setShowClearConfirm(false)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 8,
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          color: '#475569',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowClearConfirm(false)
                          dispatch({ type: 'clear' })
                        }}
                        style={{
                          padding: '6px 14px',
                          borderRadius: 8,
                          border: 'none',
                          background: '#dc2626',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Yes, Clear
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Cart Items & Checkout Action ─── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Admin / VIP Offer Banner */}
          {bestAutoOffer && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              style={{
                padding: '16px 20px',
                borderRadius: 18,
                background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)',
                border: '1.5px solid #86efac',
                boxShadow: '0 4px 14px rgba(22, 163, 74, 0.08)',
                display: 'flex',
                alignItems: 'center',
                gap: 14
              }}
            >
              <div style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: 20,
                flexShrink: 0,
                boxShadow: '0 4px 10px rgba(22, 163, 74, 0.25)'
              }}>
                👑
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.6, color: '#15803d', marginBottom: 2 }}>
                  VIP Wholesale Promo Active
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#166534' }}>
                  {bestAutoOffer.offer.title || bestAutoOffer.offer.message || 'VIP Deal'} — Instant Saving: <span style={{ fontWeight: 900, color: '#15803d' }}>₹{bestAutoOffer.savings.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                <div style={{ fontSize: 11.5, color: '#16a34a', marginTop: 2, fontWeight: 500 }}>
                  ✓ Validated against wholesale guidelines & applied automatically at checkout
                </div>
              </div>
            </motion.div>
          )}

          {/* Sync error alert */}
          {(cartSyncError || (offerLoadError && !bestAutoOffer)) && (
            <div style={{
              padding: '12px 16px',
              borderRadius: 14,
              border: '1.5px solid #fecaca',
              background: '#fef2f2',
              color: '#991b1b',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>⚠️</span>
                <span>{cartSyncError || offerLoadError}</span>
              </div>
              <button
                type="button"
                onClick={() => loadCartData(true)}
                disabled={refreshing}
                style={{
                  background: '#ef4444',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: refreshing ? 'not-allowed' : 'pointer'
                }}
              >
                ↻ Retry
              </button>
            </div>
          )}

          {/* ─── Select All & Selection Status Bar ─── */}
          <div style={{
            padding: '12px 18px',
            borderRadius: 16,
            background: '#ffffff',
            border: '1.5px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            boxShadow: '0 2px 8px rgba(10, 29, 83, 0.04)'
          }}>
            <label style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12,
              cursor: 'pointer',
              userSelect: 'none',
              fontSize: 14,
              fontWeight: 700,
              color: '#0f172a'
            }}>
              <button
                type="button"
                role="checkbox"
                aria-checked={allSelected ? 'true' : isIndeterminate ? 'mixed' : 'false'}
                onClick={(e) => {
                  e.preventDefault()
                  dispatch({ type: 'select_all', selected: !allSelected })
                }}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  border: (allSelected || isIndeterminate) ? '2px solid #ff671f' : '2px solid #94a3b8',
                  background: (allSelected || isIndeterminate) ? '#ff671f' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                  transition: 'all 0.15s ease'
                }}
              >
                {allSelected ? (
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                    <path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                ) : isIndeterminate ? (
                  <div style={{ width: 8, height: 2.5, background: '#ffffff', borderRadius: 1 }} />
                ) : null}
              </button>
              <span>
                Select All ({selectedCartItems.length} of {items.length} products selected for checkout)
              </span>
            </label>

            <button
              type="button"
              onClick={() => dispatch({ type: 'select_all', selected: !allSelected })}
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                color: '#ff671f',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                padding: '6px 14px',
                transition: 'all 0.15s ease'
              }}
            >
              {allSelected ? 'Deselect All' : 'Select All'}
            </button>
          </div>

          {/* Cart Item Cards list */}
          <AnimatePresence mode="popLayout">
            {resolvedCartItems.map((item, i) => (
              <CartItemCard
                key={item.product.id}
                product={item.product}
                qty={item.qty}
                slab={item.slab}
                allSlabs={item.allSlabs}
                nextSlab={item.nextSlab}
                qtyNeededForNext={item.qtyNeededForNext}
                slab_discount={item.slab_discount}
                rawTotal={item.rawTotal}
                totalAfter={item.totalAfter}
                hasSlabOffers={item.hasSlabOffers}
                index={i}
                dispatch={dispatch}
                isMobile={isMobile}
                selected={item.selected !== false}
              />
            ))}
          </AnimatePresence>

          {/* Warning banner when no products are selected */}
          {selectedCartItems.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              style={{
                marginTop: 8,
                padding: '14px 18px',
                borderRadius: 14,
                background: '#fffbeb',
                border: '1.5px solid #fde68a',
                color: '#b45309',
                fontSize: 13.5,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                boxShadow: '0 2px 8px rgba(180, 83, 9, 0.06)'
              }}
            >
              <span style={{ fontSize: 20 }}>⚠️</span>
              <span>Please select at least one product to proceed to checkout.</span>
            </motion.div>
          )}

          {/* ─── Bottom Total & Proceed to Checkout Card ─── */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 260, damping: 24 }}
            style={{
              marginTop: 16,
              padding: isMobile ? '18px 20px' : '22px 28px',
              borderRadius: 20,
              background: '#ffffff',
              border: '1.5px solid #e2e8f0',
              boxShadow: '0 8px 30px rgba(10, 29, 83, 0.06)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexDirection: isMobile ? 'column' : 'row',
              gap: 16
            }}
          >
            <div style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 12,
              width: isMobile ? '100%' : 'auto',
              justifyContent: isMobile ? 'space-between' : 'flex-start'
            }}>
              <div>
                <span style={{ fontSize: 16, fontWeight: 700, color: '#64748b' }}>
                  Total Amount ({selectedCartItems.length} selected):
                </span>
                {totalSlabSavings > 0 && selectedCartItems.length > 0 && (
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#16a34a', marginTop: 2 }}>
                    Wholesale Slab Savings: ₹{formatCurrency(totalSlabSavings)}
                  </div>
                )}
              </div>
              <div style={{ fontSize: isMobile ? 24 : 28, fontWeight: 900, color: selectedCartItems.length > 0 ? '#ff671f' : '#94a3b8', letterSpacing: -0.6 }}>
                <AnimatedPrice value={slabAdjustedSubtotal} />
              </div>
            </div>

            <motion.button
              type="button"
              disabled={selectedCartItems.length === 0}
              whileHover={selectedCartItems.length > 0 ? { scale: 1.02, boxShadow: '0 8px 24px rgba(255, 103, 31, 0.35)' } : {}}
              whileTap={selectedCartItems.length > 0 ? { scale: 0.97 } : {}}
              onClick={(e) => {
                e.preventDefault()
                if (selectedCartItems.length === 0) return
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
                if (document.documentElement) document.documentElement.scrollTop = 0
                if (document.body) document.body.scrollTop = 0
                navigate('/dashboard/checkout')
              }}
              style={{
                padding: '14px 36px',
                borderRadius: 14,
                background: selectedCartItems.length > 0
                  ? 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)'
                  : '#cbd5e1',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: 16,
                border: 'none',
                cursor: selectedCartItems.length > 0 ? 'pointer' : 'not-allowed',
                boxShadow: selectedCartItems.length > 0 ? '0 4px 18px rgba(255, 103, 31, 0.25)' : 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                letterSpacing: -0.2,
                width: isMobile ? '100%' : 'auto',
                opacity: selectedCartItems.length > 0 ? 1 : 0.7
              }}
            >
              <span>Proceed to Checkout {selectedCartItems.length > 0 ? `(${selectedCartItems.length})` : ''}</span>
              <span style={{ fontSize: 18 }}>→</span>
            </motion.button>
          </motion.div>
      </div>
    </motion.div>
  )
}
