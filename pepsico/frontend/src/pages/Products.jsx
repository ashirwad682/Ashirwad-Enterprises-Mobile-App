import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { fetchProducts, fetchProductSlabs, fetchAllSlabs, getCachedDataSync, fetchOffers, fetchBrands } from '../api/client'
import { useCart } from '../context/CartContext'
import { motion, AnimatePresence } from 'framer-motion'
import { useMediaQuery } from '../lib/useMediaQuery'
import { parsePremiumStatus, fetchUserPremiumStatus } from '../lib/premiumUtils'
import Ashirwad3DLoader from '../components/Ashirwad3DLoader'

const rawBase = (import.meta.env.VITE_API_BASE || '').trim();
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : 'http://localhost:5001';

import {
  BRAND_MATCHERS,
  parseProductMetadata,
  deriveBrand,
  CountdownTimer,
  formatDescriptionText,
  getProductImages
} from '../lib/productMetadata'

export {
  BRAND_MATCHERS,
  parseProductMetadata,
  deriveBrand,
  CountdownTimer,
  formatDescriptionText,
  getProductImages
}

const offerDotStyle = `
@keyframes dotPing {
  0% {
    transform: scale(1);
    opacity: 1;
  }
  70% {
    transform: scale(2.2);
    opacity: 0;
  }
  100% {
    transform: scale(2.2);
    opacity: 0;
  }
}
@keyframes buttonPulseGlow {
  0% {
    box-shadow: 0 0 0 0 rgba(240, 100, 28, 0.25);
  }
  70% {
    box-shadow: 0 0 0 5px rgba(240, 100, 28, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(240, 100, 28, 0);
  }
}
.animated-offer-dot-container {
  position: relative;
  display: inline-flex;
  width: 7px;
  height: 7px;
  margin-left: 2px;
}
.animated-offer-dot-ping {
  position: absolute;
  top: 0;
  left: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #ef4444;
  opacity: 0.75;
  animation: dotPing 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
}
.animated-offer-dot-solid {
  position: relative;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #ef4444;
}
.mrp-btn-has-offer {
  animation: buttonPulseGlow 2s infinite ease-in-out;
}
`;

function buildSku(product) {
  const name = product?.name || ''
  const cleaned = name.replace(/[^a-zA-Z0-9 ]/g, ' ').trim()
  const parts = cleaned.split(/\s+/).filter(Boolean)
  const prefix = parts.slice(0, 3).map((part) => part.slice(0, 3).toUpperCase()).join('-') || 'PROD'
  const sizeMatch = name.match(/(\d+)\s*(ml|l|kg|g)/i)
  const size = sizeMatch ? `${sizeMatch[1]}${sizeMatch[2].toUpperCase()}` : (product?.id || '').slice(0, 4).toUpperCase()
  return `SKU-${prefix}-${size || 'GEN'}`
}
function formatCurrency(value) {
  const amount = Number(value || 0)
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
}

function getSlabKey(slab) {
  if (!slab || typeof slab !== 'object') return ''
  if (slab.id !== undefined && slab.id !== null && slab.id !== '') {
    return `id:${slab.id}`
  }
  return `min:${slab.min_quantity || 0}|type:${slab.discount_type || ''}|val:${slab.discount_value || 0}|start:${slab.start_date || ''}|end:${slab.end_date || ''}`
}

function getProductColor(category = '') {
  const key = category.toLowerCase()
  if (key.includes('soft')) return '#2563eb'
  if (key.includes('snack')) return '#f59e0b'
  if (key.includes('energy')) return '#ef4444'
  if (key.includes('water')) return '#0ea5e9'
  if (key.includes('food')) return '#16a34a'
  return '#6366f1'
}

function getBrandStyles(brandName = '') {
  const key = brandName.toLowerCase()
  if (key.includes('pepsi')) return { bg: '#e0f2fe', text: '#0369a1' }
  if (key.includes('dew')) return { bg: '#f0fdf4', text: '#15803d' }
  if (key.includes('lay')) return { bg: '#fffbeb', text: '#b45309' }
  if (key.includes('kurkure')) return { bg: '#fff7ed', text: '#ea580c' }
  if (key.includes('doritos')) return { bg: '#fef2f2', text: '#dc2626' }
  if (key.includes('cheetos')) return { bg: '#fffbeb', text: '#d97706' }
  if (key.includes('sting')) return { bg: '#fef2f2', text: '#b91c1c' }
  if (key.includes('uncle') || key.includes('chipp')) return { bg: '#fffbeb', text: '#b45309' }
  if (key.includes('gatorade')) return { bg: '#fff7ed', text: '#c2410c' }
  if (key.includes('aquafina')) return { bg: '#ecfeff', text: '#0891b2' }
  if (key.includes('7up')) return { bg: '#f0fdf4', text: '#16a34a' }
  if (key.includes('mirinda')) return { bg: '#fff7ed', text: '#ea580c' }
  if (key.includes('tropicana')) return { bg: '#fefce8', text: '#ca8a04' }
  if (key.includes('quaker')) return { bg: '#f5f3ff', text: '#7c3aed' }
  return { bg: '#f1f5f9', text: '#475569' }
}

function BlinkitProductGallery({ product, isCompact, imageLoadErrors, setImageLoadErrors }) {
  const images = useMemo(() => getProductImages(product), [product])
  const [activeIdx, setActiveIdx] = useState(0)
  const [touchStartX, setTouchStartX] = useState(null)
  const [touchEndX, setTouchEndX] = useState(null)

  useEffect(() => {
    setActiveIdx(0)
  }, [product?.id])

  const meta = parseProductMetadata(product?.description)

  if (meta.banner_url && images.length === 0) {
    return (
      <div style={{
        width: '100%',
        height: isCompact ? 180 : 220,
        borderRadius: 18,
        marginBottom: 16,
        background: '#f8fafc',
        border: '1px solid #ebd2aa',
        overflow: 'hidden'
      }}>
        <img src={meta.banner_url} alt="banner" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
    )
  }

  if (!images || images.length === 0) {
    return (
      <div style={{
        width: '100%',
        height: isCompact ? 200 : 240,
        borderRadius: 18,
        marginBottom: 16,
        background: 'linear-gradient(180deg, #ffffff 0%, #f8f6f0 100%)',
        border: '1px solid #ebd2aa',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <div style={{ width: 80, height: 80, borderRadius: '50%', background: '#e2e8f0', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 28 }}>
          {(product?.name || '?').slice(0, 1).toUpperCase()}
        </div>
      </div>
    )
  }

  const safeIdx = (activeIdx >= 0 && activeIdx < images.length) ? activeIdx : 0
  const currentImg = images[safeIdx] || images[0]
  const total = images.length

  const handleTouchStart = (e) => {
    setTouchEndX(null)
    setTouchStartX(e.targetTouches[0].clientX)
  }

  const handleTouchMove = (e) => {
    setTouchEndX(e.targetTouches[0].clientX)
  }

  const handleTouchEnd = () => {
    if (touchStartX === null || touchEndX === null) return
    const diff = touchStartX - touchEndX
    if (diff > 40 && safeIdx < total - 1) {
      setActiveIdx(prev => prev + 1)
    } else if (diff < -40 && safeIdx > 0) {
      setActiveIdx(prev => prev - 1)
    }
  }

  const prevImage = (e) => {
    e.stopPropagation()
    setActiveIdx(prev => (prev > 0 ? prev - 1 : total - 1))
  }

  const nextImage = (e) => {
    e.stopPropagation()
    setActiveIdx(prev => (prev < total - 1 ? prev + 1 : 0))
  }

  return (
    <div style={{ width: '100%', marginBottom: 16 }}>
      {/* Main Image Frame */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          width: '100%',
          height: isCompact ? 210 : 250,
          borderRadius: 18,
          background: 'linear-gradient(180deg, #ffffff 0%, #fbfaf8 100%)',
          border: '1px solid #ebd2aa',
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          userSelect: 'none'
        }}
      >
        <AnimatePresence mode="wait">
          <motion.img
            key={currentImg?.image_url || safeIdx}
            src={currentImg?.image_url}
            alt={product?.name}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onError={() => {
              if (setImageLoadErrors) {
                setImageLoadErrors((prev) => ({ ...prev, [String(product.id)]: true }))
              }
            }}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              objectPosition: 'center',
              display: 'block',
              padding: isCompact ? 10 : 16,
              boxSizing: 'border-box',
              filter: 'saturate(1.08) drop-shadow(0 10px 18px rgba(15, 23, 42, 0.12))'
            }}
          />
        </AnimatePresence>

        {/* Shimmer Light reflection */}
        <motion.div
          initial={{ x: '-130%' }}
          animate={{ x: ['-130%', '150%'] }}
          transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 2, ease: 'linear' }}
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            width: '30%',
            pointerEvents: 'none',
            background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.6), rgba(255,255,255,0))',
            transform: 'skewX(-16deg)'
          }}
        />

        {/* Counter Badge (e.g. 1 / 4) */}
        {total > 1 && (
          <div style={{
            position: 'absolute',
            bottom: 10,
            right: 12,
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            color: '#fff',
            fontSize: 11,
            fontWeight: 800,
            padding: '3px 8px',
            borderRadius: 12,
            letterSpacing: '0.4px',
            boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
          }}>
            {safeIdx + 1} / {total}
          </div>
        )}

        {/* Navigation Arrows */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={prevImage}
              aria-label="Previous image"
              style={{
                position: 'absolute',
                left: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.92)',
                border: '1px solid #cbd5e1',
                boxShadow: '0 4px 10px rgba(0,0,0,0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 900,
                color: '#0f172a',
                transition: 'all 0.15s'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'; e.currentTarget.style.background = '#fff' }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(-50%) scale(1)'; e.currentTarget.style.background = 'rgba(255, 255, 255, 0.92)' }}
            >
              &#10094;
            </button>
            <button
              type="button"
              onClick={nextImage}
              aria-label="Next image"
              style={{
                position: 'absolute',
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.92)',
                border: '1px solid #cbd5e1',
                boxShadow: '0 4px 10px rgba(0,0,0,0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 900,
                color: '#0f172a',
                transition: 'all 0.15s'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'; e.currentTarget.style.background = '#fff' }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(-50%) scale(1)'; e.currentTarget.style.background = 'rgba(255, 255, 255, 0.92)' }}
            >
              &#10095;
            </button>
          </>
        )}
      </div>

      {/* Blinkit Thumbnail Strip */}
      {total > 1 && (
        <div style={{
          display: 'flex',
          gap: 8,
          overflowX: 'auto',
          marginTop: 10,
          padding: '2px 2px',
          alignItems: 'center'
        }}>
          {images.map((img, idx) => {
            const isActive = idx === safeIdx
            return (
              <button
                key={img.id || idx}
                type="button"
                onClick={() => setActiveIdx(idx)}
                onMouseEnter={() => setActiveIdx(idx)}
                style={{
                  width: 52,
                  height: 52,
                  padding: 3,
                  borderRadius: 10,
                  border: isActive ? '2.5px solid #f97316' : '1.5px solid #e2e8f0',
                  background: '#ffffff',
                  cursor: 'pointer',
                  boxShadow: isActive ? '0 0 0 2px rgba(249, 115, 22, 0.25), 0 3px 6px rgba(0,0,0,0.06)' : 'none',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  transition: 'all 0.15s ease',
                  transform: isActive ? 'scale(1.05)' : 'scale(1)',
                  opacity: isActive ? 1 : 0.75
                }}
              >
                <img
                  src={img.image_url}
                  alt={`thumb-${idx}`}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ProductCardImageSlider({
  product,
  viewMode,
  isCompact,
  imageLoadErrors,
  setImageLoadErrors,
  brand,
  slabsLength = 0
}) {
  const images = useMemo(() => getProductImages(product), [product])
  const [activeIdx, setActiveIdx] = useState(0)
  const [isHovered, setIsHovered] = useState(false)
  const [touchStartX, setTouchStartX] = useState(null)
  const [touchEndX, setTouchEndX] = useState(null)

  const total = images.length
  const hasMultiple = total > 1

  // Auto-motion / auto-slide feature ("auto moto")
  useEffect(() => {
    if (!hasMultiple || isHovered) return
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % total)
    }, 2800)
    return () => clearInterval(timer)
  }, [hasMultiple, isHovered, total])

  // Touch swipe handling ("swiing featre")
  const handleTouchStart = (e) => {
    setIsHovered(true)
    setTouchEndX(null)
    setTouchStartX(e.targetTouches[0].clientX)
  }

  const handleTouchMove = (e) => {
    setTouchEndX(e.targetTouches[0].clientX)
  }

  const handleTouchEnd = () => {
    setIsHovered(false)
    if (touchStartX === null || touchEndX === null) return
    const diff = touchStartX - touchEndX
    if (diff > 35) {
      // Swiped left -> next image
      setActiveIdx((prev) => (prev + 1) % total)
    } else if (diff < -35) {
      // Swiped right -> prev image
      setActiveIdx((prev) => (prev > 0 ? prev - 1 : total - 1))
    }
    setTouchStartX(null)
    setTouchEndX(null)
  }

  const handlePrev = (e) => {
    e.stopPropagation()
    setActiveIdx((prev) => (prev > 0 ? prev - 1 : total - 1))
  }

  const handleNext = (e) => {
    e.stopPropagation()
    setActiveIdx((prev) => (prev + 1) % total)
  }

  const currentImage = hasMultiple ? (images[activeIdx] || images[0]) : null
  const currentUrl = currentImage?.image_url || product.image_url
  const hasUsableImage = Boolean(currentUrl) && !Boolean(imageLoadErrors?.[String(product.id)])

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden'
      }}
    >
      {hasUsableImage ? (
        <AnimatePresence mode="wait">
          <motion.img
            key={currentUrl || activeIdx}
            src={currentUrl}
            alt={product.name}
            loading="lazy"
            decoding="async"
            onError={() => {
              if (setImageLoadErrors) {
                setImageLoadErrors((prev) => ({ ...prev, [String(product.id)]: true }))
              }
            }}
            initial={{ opacity: 0.5, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.5, scale: 0.94 }}
            whileHover={{ scale: 1.05 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              objectPosition: 'center',
              display: 'block',
              filter: 'saturate(1.1) contrast(1.05) drop-shadow(0 10px 10px rgba(15, 23, 42, 0.15))'
            }}
          />
        </AnimatePresence>
      ) : (
        <div style={{ width: 66, height: 66, borderRadius: '50%', background: '#e2e8f0', color: '#64748b', fontSize: 24, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {(brand || product.name || '?').slice(0, 1)}
        </div>
      )}

      {/* Shimmer light reflection effect */}
      {hasUsableImage && (
        <motion.div
          initial={{ x: '-135%' }}
          animate={{ x: ['-135%', '145%'] }}
          transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 1.2, ease: 'linear' }}
          style={{ position: 'absolute', top: 0, bottom: 0, width: '30%', pointerEvents: 'none', background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.4), rgba(255,255,255,0))', transform: 'skewX(-14deg)', zIndex: 2 }}
        />
      )}

      {/* Navigation Arrows for multi-image cards */}
      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous photo"
            style={{
              position: 'absolute',
              left: 6,
              top: '50%',
              transform: 'translateY(-50%)',
              width: 26,
              height: 26,
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.92)',
              backdropFilter: 'blur(4px)',
              WebkitBackdropFilter: 'blur(4px)',
              border: '1px solid rgba(203, 213, 225, 0.9)',
              boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              fontSize: 11,
              fontWeight: 900,
              color: '#0f172a',
              zIndex: 6,
              opacity: isHovered ? 1 : 0.65,
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#fff'
              e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.92)'
              e.currentTarget.style.transform = 'translateY(-50%) scale(1)'
            }}
          >
            &#10094;
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next photo"
            style={{
              position: 'absolute',
              right: 6,
              top: '50%',
              transform: 'translateY(-50%)',
              width: 26,
              height: 26,
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.92)',
              backdropFilter: 'blur(4px)',
              WebkitBackdropFilter: 'blur(4px)',
              border: '1px solid rgba(203, 213, 225, 0.9)',
              boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              fontSize: 11,
              fontWeight: 900,
              color: '#0f172a',
              zIndex: 6,
              opacity: isHovered ? 1 : 0.65,
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#fff'
              e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.92)'
              e.currentTarget.style.transform = 'translateY(-50%) scale(1)'
            }}
          >
            &#10095;
          </button>
        </>
      )}

      {/* Pagination Dots indicator */}
      {hasMultiple && (
        <div
          style={{
            position: 'absolute',
            bottom: 8,
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            zIndex: 5,
            background: 'rgba(255, 255, 255, 0.85)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            padding: '2px 6px',
            borderRadius: 10,
            boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Slide ${i + 1}`}
              onClick={(e) => {
                e.stopPropagation()
                setActiveIdx(i)
              }}
              style={{
                width: i === activeIdx ? 14 : 5,
                height: 4,
                borderRadius: 3,
                background: i === activeIdx ? '#f97316' : '#cbd5e1',
                border: 0,
                padding: 0,
                cursor: 'pointer',
                transition: 'all 0.25s ease'
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function isProductNew(createdAt) {
  if (!createdAt) return false
  const productDate = new Date(createdAt)
  const now = new Date()
  const daysOld = (now - productDate) / (1000 * 60 * 60 * 24)
  return daysOld <= 3 // Show "New" badge for 3 days after creation (visible for 3 days, then hidden)
}

function isBestSeller(product) {
  if (!product) return false
  if (typeof product === 'object') {
    return Boolean(product.is_best_seller)
  }
  if (typeof product === 'boolean') return product
  return false
}

function isGroupOutOfStock(group) {
  if (!group) return true
  const activeProduct = group.activeVariant || group.variants?.[0]
  if (!activeProduct) return true
  const meta = parseProductMetadata(activeProduct.description)
  if (meta.status === 'coming_soon') return false // Coming soon items have their own status
  if (meta.status === 'out_of_stock') return true

  // Check total stock across all active variants in this group
  const totalStock = (group.variants || [activeProduct]).reduce((sum, v) => {
    const vMeta = parseProductMetadata(v.description)
    if (vMeta.status === 'out_of_stock' || vMeta.status === 'inactive') return sum
    return sum + Math.max(0, Number(v.stock || 0))
  }, 0)

  return totalStock <= 0
}

// Dynamic catalog freshness & rotation seed
// Generates or retrieves a session-stable seed so products rotate fairly across visits
// without erratic jumping during active browsing or background stock polling
function getCatalogRotationSeed() {
  try {
    const today = new Date().toISOString().slice(0, 10)
    let seed = sessionStorage.getItem('pep_catalog_rotation_seed')
    if (!seed || !seed.startsWith(today)) {
      seed = `${today}_${Math.random().toString(36).substring(2, 7)}`
      sessionStorage.setItem('pep_catalog_rotation_seed', seed)
    }
    return seed
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

// Deterministic pseudo-random variation based on product ID and rotation seed
function getProductRotationJitter(productId, seed) {
  const key = `${productId || ''}_${seed || 'catalog'}`
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash) + key.charCodeAt(i)
    hash |= 0
  }
  return (Math.abs(hash) % 1000) / 1000
}

function getPriorityScore(product, slabsList, rotationSeed = '') {
  let score = 0

  // 1. Freshness & Launch Priority (Tier 1)
  // New launches get the highest priority boost with a smooth decay curve over 3 days
  if (product.created_at) {
    const daysOld = (Date.now() - new Date(product.created_at).getTime()) / (1000 * 60 * 60 * 24)
    if (daysOld <= 3) {
      score += Math.round(500 - Math.min(daysOld, 3) * 50) // 500 down to 350
    }
  }

  // 2. Active Promotions / Bulk Slab Offers (Tier 2 boost: +120)
  if (slabsList && slabsList.length > 0) {
    score += 120
  }

  // 3. Demand & Best Seller Status (Tier 3 boost: +60 plus sales velocity)
  if (isBestSeller(product)) {
    score += 60
  }
  const totalSold = Number(product.recent_sold_24h || product.total_sold || 0)
  // Bounded non-linear sales contribution so high demand items pull upward organically
  // without permanently locking out other relevant items
  score += Math.min(40, Math.round(Math.sqrt(totalSold) * 3))

  // 4. Stock Availability Health Factor (+10)
  const stock = Number(product.stock || 0)
  if (stock > 15) {
    score += 10
  }

  // 5. Controlled Ranking Variation (Freshness & Diversity Jitter: 0 - 25 points)
  // Prevents the same products from permanently occupying top slots while keeping
  // high-priority products securely near the top
  if (rotationSeed) {
    const jitter = getProductRotationJitter(product.id, rotationSeed)
    score += Math.round(jitter * 25)
  }

  return score
}

const FESTIVE = {
  pageBg: '#f7f2e8',
  panelBg: '#fbf5ea',
  cardBg: '#fffdf8',
  border: '#ecdcc4',
  text: '#111827',
  muted: '#6b7280',
  accent: '#ef8e29',
  accentDark: '#dd7415',
  accentSoft: '#fff1dd'
}

export function getBrandLogoSrc(brand) {
  if (!brand) return ''
  if (brand.logo_data_url) return brand.logo_data_url
  if (brand.logo_url) {
    if (brand.logo_url.startsWith('http') || brand.logo_url.startsWith('data:')) {
      return brand.logo_url
    }
    return `${API_BASE}${brand.logo_url}`
  }
  return ''
}

export function BrandLogoDisplay({ brand, size = 64, style = {}, imgStyle = {} }) {
  const [src, setSrc] = useState(() => getBrandLogoSrc(brand))
  const [hasError, setHasError] = useState(false)

  useEffect(() => {
    setSrc(getBrandLogoSrc(brand))
    setHasError(false)
  }, [brand?.id, brand?.logo_data_url, brand?.logo_url])

  const handleError = () => {
    if (!hasError && brand?.logo_data_url && src !== brand.logo_data_url) {
      setSrc(brand.logo_data_url)
    } else if (!hasError && brand?.logo_url && !src.startsWith('http')) {
      setSrc(`${API_BASE}${brand.logo_url}`)
    } else {
      setHasError(true)
    }
  }

  if (hasError || !src) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: 16,
          background: brand?.color ? `${brand.color}15` : '#f1f5f9',
          color: brand?.color || '#0a1d53',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 800,
          fontSize: Math.max(12, Math.floor(size / 3)),
          ...style
        }}
      >
        {brand?.name?.slice(0, 3)?.toUpperCase() || 'LOGO'}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={brand?.name || 'Brand Logo'}
      onError={handleError}
      loading="lazy"
      style={{
        maxWidth: '100%',
        maxHeight: '100%',
        objectFit: 'contain',
        ...imgStyle
      }}
    />
  )
}

export default function Prorducts() {
  const [premiumInfo, setPremiumInfo] = useState({ isPremium: false, remainingDeliveries: 5, membershipId: null, renewalDate: new Date(), estimatedSavings: 0 })
  const [offers, setOffers] = useState([])
  const [showPremiumBanner, setShowPremiumBanner] = useState(true)

  useEffect(() => {
    async function loadOffers() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        const data = await fetchOffers(user?.id || null)
        setOffers(Array.isArray(data) ? data : [])
      } catch (err) {
        console.error('Failed to load offers in products page:', err)
      }
    }
    loadOffers()
  }, [premiumInfo.isPremium])

  const [searchParams, setSearchParams] = useSearchParams()
  const urlBrand = searchParams.get('brand') || ''
  const urlSearch = searchParams.get('search') || ''

  // Brands portfolio state (fetched dynamically from database via /api/brands / app_settings)
  const cachedBrands = getCachedDataSync('brand_catalog')
  const [brands, setBrands] = useState(Array.isArray(cachedBrands) ? cachedBrands : [])
  const [brandsLoading, setBrandsLoading] = useState(!cachedBrands || cachedBrands.length === 0)
  const [selectedBrand, setSelectedBrand] = useState(null)
  const [brandCategoryFilter, setBrandCategoryFilter] = useState('all')
  const [brandSearchQuery, setBrandSearchQuery] = useState('')

  // Load brands dynamically on mount
  useEffect(() => {
    let isMounted = true
    async function loadBrandsList() {
      try {
        setBrandsLoading(true)
        const data = await fetchBrands()
        if (isMounted && Array.isArray(data)) {
          setBrands(data)
        }
      } catch (err) {
        console.warn('Failed to load brands:', err)
      } finally {
        if (isMounted) setBrandsLoading(false)
      }
    }
    loadBrandsList()
    return () => { isMounted = false }
  }, [])

  // Sync selectedBrand with URL query param '?brand='
  useEffect(() => {
    if (!brands || brands.length === 0) return
    if (urlBrand) {
      const matched = brands.find(b =>
        (b.slug && b.slug.toLowerCase() === urlBrand.toLowerCase()) ||
        (b.id && b.id.toLowerCase() === urlBrand.toLowerCase()) ||
        (b.name && b.name.toLowerCase() === urlBrand.toLowerCase())
      )
      if (matched) {
        setSelectedBrand(matched)
      } else {
        setSelectedBrand({ id: urlBrand, name: urlBrand, slug: urlBrand, category: 'Portfolio', product_count: 0 })
      }
    } else {
      setSelectedBrand(null)
    }
  }, [urlBrand, brands])

  const filteredBrands = useMemo(() => {
    return brands.filter(b => {
      const matchesCat = brandCategoryFilter === 'all' ||
        (b.category && b.category.toLowerCase() === brandCategoryFilter.toLowerCase())
      const q = brandSearchQuery.trim().toLowerCase()
      const matchesSearch = !q ||
        (b.name && b.name.toLowerCase().includes(q)) ||
        (b.tagline && b.tagline.toLowerCase().includes(q)) ||
        (b.category && b.category.toLowerCase().includes(q))
      return matchesCat && matchesSearch
    })
  }, [brands, brandCategoryFilter, brandSearchQuery])

  // Products are hidden initially until a brand is selected!
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [searchQuery, setSearchQuery] = useState(urlSearch)

  useEffect(() => {
    if (urlSearch) {
      setSearchQuery(urlSearch)
    }
  }, [urlSearch])
  const [availability, setAvailability] = useState('all')
  const [sortBy, setSortBy] = useState('popularity')
  const rotationSeed = useMemo(() => getCatalogRotationSeed(), [])
  const [viewMode, setViewMode] = useState('grid')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [productSlabs, setProductSlabs] = useState({}) // { [productId]: [slabs] }
  const [selectedCategory, setSelectedCategory] = useState('all')

  const handleNotifyMe = async (productId) => {
    try {
      const userProfileStr = localStorage.getItem('user_profile')
      let userId = null
      if (userProfileStr) {
        const profile = JSON.parse(userProfileStr)
        userId = profile.id
      } else {
        const { data: { session } } = await supabase.auth.getSession()
        userId = session?.user?.id
      }

      if (!userId) {
        alert('Please log in to subscribe for notifications.')
        return
      }

      const res = await fetch(`${API_BASE}/api/products/${productId}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
      })

      if (!res.ok) {
        throw new Error('Failed to subscribe')
      }

      // Proactively update cache
      const updatedProducts = products.map((p) => {
        if (p.id === productId) {
          const rawDesc = p.description || '{}'
          let descObj = {}
          try { descObj = JSON.parse(rawDesc) } catch (_) {}
          const currentNotifications = Array.isArray(descObj.notifications) ? descObj.notifications : []
          if (!currentNotifications.includes(userId)) {
            descObj.notifications = [...currentNotifications, userId]
          }
          return { ...p, description: JSON.stringify(descObj) }
        }
        return p
      })
      setProducts(updatedProducts)
      localStorage.setItem('products', JSON.stringify(updatedProducts))
      alert('You will be notified when this product is back in stock!')
    } catch (err) {
      console.error('Notify subscription failed:', err)
      alert('Notification subscription failed. Please try again.')
    }
  }

  const [selectedVariants, setSelectedVariants] = useState({}) // { [lowercaseName]: variantId }

  const groupedProducts = useMemo(() => {
    const groups = {}
    for (const p of products) {
      const nameKey = (p.name || '').trim().toLowerCase()
      if (!groups[nameKey]) {
        groups[nameKey] = []
      }
      groups[nameKey].push(p)
    }
    return Object.values(groups).map((variants) => {
      variants.sort((a, b) => Number(a.mrp || 0) - Number(b.mrp || 0))
      return {
        name: variants[0].name,
        variants
      }
    })
  }, [products])

  const processedGroups = useMemo(() => {
    return groupedProducts.map((group) => {
      const groupKey = group.name.toLowerCase()
      const selectedId = selectedVariants[groupKey]
      const activeVariant = group.variants.find((v) => v.id === selectedId) || group.variants[0]
      return {
        ...group,
        activeVariant
      }
    })
  }, [groupedProducts, selectedVariants])

  const categories = useMemo(() => {
    const cats = new Set(products.map((p) => p.category).filter(Boolean))
    return ['all', ...Array.from(cats)]
  }, [products])

  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 9

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, availability, selectedCategory, sortBy])


  const { state, dispatch } = useCart()
  const isMobile = useMediaQuery('(max-width: 980px)')
  const isCompact = useMediaQuery('(max-width: 640px)')
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [imageLoadErrors, setImageLoadErrors] = useState({})

  const loadProducts = async (force = false, brandToLoad = selectedBrand) => {
    if (!brandToLoad) {
      setProducts([])
      setLoading(false)
      return
    }

    try {
      if (force || products.length === 0) {
        setLoading(true)
      }
      setError(null)
      const brandKey = brandToLoad.slug || brandToLoad.id || brandToLoad.name
      const data = await fetchProducts({ forceRefresh: force, brand: brandKey })
      if (!Array.isArray(data)) {
        throw new Error('No products available for this brand.')
      }
      setProducts(data)
      setError(null)
      setLastUpdated(new Date())

      // Fetch slabs in a single bulk round-trip
      const now = new Date()
      let allSlabs = []
      try {
        allSlabs = await fetchAllSlabs({ forceRefresh: force })
      } catch (slabErr) {
        console.warn('fetchAllSlabs error, falling back:', slabErr)
      }
      const slabsMap = {}
      for (const product of data) {
        slabsMap[product.id] = []
      }
      for (const slab of (allSlabs || [])) {
        if (slab?.product_id && (!slab.end_date || new Date(slab.end_date) >= now)) {
          if (!slabsMap[slab.product_id]) slabsMap[slab.product_id] = []
          slabsMap[slab.product_id].push(slab)
        }
      }
      setProductSlabs(slabsMap)
    } catch (e) {
      console.error('loadProducts error:', e)
      if (products.length === 0) {
        setError(e.message || 'Unable to load products. Please check your connection and try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  // Load products when selectedBrand changes
  useEffect(() => {
    if (selectedBrand) {
      loadProducts(false, selectedBrand)
    } else {
      setProducts([])
      setLoading(false)
    }
  }, [selectedBrand])

  const handleSelectBrand = (brand) => {
    setSelectedBrand(brand)
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      next.set('brand', brand.slug || brand.id)
      return next
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleReturnToBrands = () => {
    setSelectedBrand(null)
    setProducts([])
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      next.delete('brand')
      return next
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    async function loadPremiumData() {
      try {
        let userProfile = null
        const raw = localStorage.getItem('user_profile')
        if (raw) {
          userProfile = JSON.parse(raw)
        } else {
          const { data: { user } } = await supabase.auth.getUser()
          if (user) {
            userProfile = { id: user.id, full_name: user.user_metadata?.full_name || '' }
          }
        }
        if (userProfile) {
          const baseStatus = parsePremiumStatus(userProfile)
          setPremiumInfo(baseStatus)
          const livePrem = await fetchUserPremiumStatus(userProfile, supabase)
          if (livePrem) {
            setPremiumInfo(livePrem)
          }
        }
      } catch (err) {
        console.warn('Failed to load premium status in Products:', err)
      }
    }
    loadPremiumData()

    // Silent stock refresh every 3 seconds for active brand
    const stockRefreshInterval = setInterval(async () => {
      if (!selectedBrand) return
      try {
        const brandKey = selectedBrand.slug || selectedBrand.id || selectedBrand.name
        const freshData = await fetchProducts({ forceRefresh: true, brand: brandKey })
        if (Array.isArray(freshData) && freshData.length > 0) {
          setProducts(prev => {
            let changed = false
            const updated = prev.map(p => {
              const fresh = freshData.find(f => f.id === p.id)
              if (fresh && (fresh.stock !== p.stock || fresh.image_url !== p.image_url || fresh.description !== p.description)) {
                changed = true
                return { ...p, stock: fresh.stock, image_url: fresh.image_url, description: fresh.description, price: fresh.price, mrp: fresh.mrp }
              }
              return p
            })
            for (const fresh of freshData) {
              if (!prev.find(p => p.id === fresh.id)) {
                changed = true
                updated.push(fresh)
              }
            }
            return changed ? updated : prev
          })
        }
      } catch {
        // Silent fail — don't disrupt user experience
      }
    }, 3000)

    return () => clearInterval(stockRefreshInterval)
  }, [selectedBrand])

  // Refresh products when returning from checkout or cart changes
  useEffect(() => {
    const cartItemCount = Object.keys(state.items).length
    if (cartItemCount === 0 && lastUpdated && selectedBrand) {
      const timeSinceLastUpdate = Date.now() - lastUpdated.getTime()
      if (timeSinceLastUpdate > 2000) {
        loadProducts(true, selectedBrand)
        const raw = localStorage.getItem('user_profile')
        if (raw) {
          fetchUserPremiumStatus(JSON.parse(raw), supabase).then(res => {
            if (res) setPremiumInfo(res)
          }).catch(() => {})
        }
      }
    }
  }, [state.items, lastUpdated, selectedBrand])

  const getProductMembershipPrice = (product) => {
    if (!premiumInfo.isPremium) return null;
    
    // Find the best premium-only offer that applies to this product
    const applicablePremiumOffers = offers.filter(o => {
      const isPremiumOnly = o.isPremiumOnly || o.is_premium_only;
      if (!isPremiumOnly) return false;
      
      const targetProductId = o.productId || o.product_id;
      return !targetProductId || String(targetProductId) === String(product.id);
    });
    
    const basePrice = Number(product.price || 0);
    if (applicablePremiumOffers.length === 0) {
      // Default B2B premium membership 5% discount fallback
      return Math.floor(basePrice * 0.95);
    }
    
    let bestDiscount = 0;
    for (const offer of applicablePremiumOffers) {
      const discountType = String(offer.discountType || offer.discount_type || '').toLowerCase();
      const discountValue = Number(offer.discountValue ?? offer.discount_value ?? 0);
      
      let currentDiscount = 0;
      if (discountType === 'percent' || discountType === 'percentage') {
        currentDiscount = basePrice * (discountValue / 100);
      } else {
        currentDiscount = discountValue;
      }
      
      if (currentDiscount > bestDiscount) {
        bestDiscount = currentDiscount;
      }
    }
    
    return Math.max(0, basePrice - bestDiscount);
  };

  const inventoryStats = useMemo(() => {
    const activeVariants = processedGroups.map((g) => g.activeVariant)
    const total = activeVariants.length
    const inStock = activeVariants.filter((product) => Number(product.stock || 0) > 0).length
    const lowStock = activeVariants.filter((product) => {
      const stock = Number(product.stock || 0)
      return stock > 0 && stock <= 15
    }).length
    const outOfStock = total - inStock
    const avgPrice = total === 0
      ? 0
      : activeVariants.reduce((sum, product) => sum + Number(product.price || 0), 0) / total
    return { total, inStock, lowStock, outOfStock, avgPrice }
  }, [processedGroups])

  const filteredGroups = useMemo(() => {
    return processedGroups
      .filter((group) => {
        const product = group.activeVariant
        const name = product.name || ''
        const category = product.category || ''
        const brand = deriveBrand(name)
        const matchesSearch = name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          category.toLowerCase().includes(searchQuery.toLowerCase()) ||
          brand.toLowerCase().includes(searchQuery.toLowerCase())
        const stock = Number(product.stock || 0)

        const meta = parseProductMetadata(product.description)
        const status = meta.status || (stock > 0 ? 'available' : 'out_of_stock')

        // Hide inactive products completely for regular users
        if (status === 'inactive') return false

        let matchesAvailability = true
        if (availability === 'available') {
          matchesAvailability = status === 'available' && stock > 0
        } else if (availability === 'coming_soon') {
          matchesAvailability = status === 'coming_soon'
        } else if (availability === 'out_of_stock') {
          matchesAvailability = (status === 'out_of_stock' || stock <= 0) && status !== 'coming_soon'
        }

        const matchesCategory = selectedCategory === 'all' || category.toLowerCase() === selectedCategory.toLowerCase()
        return matchesSearch && matchesAvailability && matchesCategory
      })
      .sort((a, b) => {
        // 1. Primary rule: In-stock products always show first; out-of-stock products always show at the last / bottom
        const isOutOfStockA = isGroupOutOfStock(a)
        const isOutOfStockB = isGroupOutOfStock(b)

        if (isOutOfStockA !== isOutOfStockB) {
          return isOutOfStockA ? 1 : -1
        }

        // 2. Secondary rule: Apply selected sort criteria
        // Use the first variant as a stable representative for sorting so card positions do not jump when variant selection changes
        const prodA = a.variants[0]
        const prodB = b.variants[0]
        if (sortBy === 'popularity') {
          const scoreA = getPriorityScore(prodA, productSlabs[prodA.id], rotationSeed)
          const scoreB = getPriorityScore(prodB, productSlabs[prodB.id], rotationSeed)
          if (scoreB !== scoreA) {
            return scoreB - scoreA
          }
          // Dynamic rotational tie-breaker: ensures products with equal baseline priority
          // rotate fairly rather than being permanently locked in rigid alphabetical order
          const jitterA = getProductRotationJitter(prodA.id, rotationSeed)
          const jitterB = getProductRotationJitter(prodB.id, rotationSeed)
          if (jitterB !== jitterA) {
            return jitterB - jitterA
          }
          return (prodA.name || '').localeCompare(prodB.name || '')
        }
        if (sortBy === 'name') return (prodA.name || '').localeCompare(prodB.name || '')
        if (sortBy === 'price-low') return Number(prodA.price || 0) - Number(prodB.price || 0)
        if (sortBy === 'price-high') return Number(prodB.price || 0) - Number(prodA.price || 0)
        if (sortBy === 'stock') return Number(prodB.stock || 0) - Number(prodA.stock || 0)
        if (sortBy === 'category') return (prodA.category || '').localeCompare(prodB.category || '')
        return 0
      })
  }, [processedGroups, searchQuery, availability, selectedCategory, sortBy, productSlabs, rotationSeed])

  const filteredProducts = useMemo(() => filteredGroups.map(g => g.activeVariant), [filteredGroups])

  const totalPages = Math.ceil(filteredGroups.length / itemsPerPage)
  const paginatedGroups = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage
    return filteredGroups.slice(startIndex, startIndex + itemsPerPage)
  }, [filteredGroups, currentPage, itemsPerPage])

  const totalItemsInCart = Object.values(state.items).reduce((sum, item) => sum + item.qty, 0)
  const selectedProductHasImage = Boolean(selectedProduct?.image_url) && !Boolean(imageLoadErrors[String(selectedProduct?.id || '')])
  const activeFilters = [
    searchQuery ? { key: 'search', label: `Search: ${searchQuery}`, onClear: () => setSearchQuery('') } : null,
    availability !== 'all' ? { key: 'availability', label: availability === 'available' ? 'Available only' : availability === 'coming_soon' ? 'Coming soon only' : 'Out of stock only', onClear: () => setAvailability('all') } : null,
    selectedCategory !== 'all' ? { key: 'category', label: `Category: ${selectedCategory}`, onClear: () => setSelectedCategory('all') } : null
  ].filter(Boolean)

  if (selectedBrand && error && products.length === 0) {
    return (
      <div style={{
        maxWidth: 520,
        margin: '60px auto',
        padding: '36px 28px',
        background: '#ffffff',
        borderRadius: 24,
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.06)',
        border: '1px solid #fee2e2',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 16
      }}>
        <div style={{
          width: 56,
          height: 56,
          borderRadius: 16,
          background: '#fee2e2',
          color: '#dc2626',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 26
        }}>
          ⚠️
        </div>
        <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: 0 }}>
          Unable to Load {selectedBrand.name} Products
        </h3>
        <p style={{ fontSize: 14, color: '#64748b', margin: 0, lineHeight: 1.5, maxWidth: 380 }}>
          {error}
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            onClick={() => loadProducts(true, selectedBrand)}
            style={{
              padding: '12px 24px',
              borderRadius: 12,
              border: 'none',
              background: 'linear-gradient(135deg, #f97316, #ea580c)',
              color: '#fff',
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(249, 115, 22, 0.35)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            ↻ Retry Loading
          </button>
          <button
            onClick={handleReturnToBrands}
            style={{
              padding: '12px 24px',
              borderRadius: 12,
              border: '1px solid #cbd5e1',
              background: '#fff',
              color: '#334155',
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            ← Return to All Brands
          </button>
        </div>
      </div>
    )
  }

  if (selectedBrand && loading && products.length === 0) {
    return (
      <div style={{ minHeight: '65vh', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
        <Ashirwad3DLoader 
          message={`Loading ${selectedBrand.name} products catalog…`} 
          subMessage="AUTHORIZED DISTRIBUTOR PARTNER"
          delayMs={80} 
        />
      </div>
    )
  }

  return (
    <>
      <style>{offerDotStyle}</style>
      {/* Product Detail Modal */}
      {selectedProduct && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: isCompact ? 10 : 16
        }} onClick={() => setSelectedProduct(null)}>
          <div style={{
            background: '#fff',
            borderRadius: 24,
            maxWidth: isCompact ? 360 : 440,
            width: '100%',
            maxHeight: '85vh',
            boxShadow: '0 20px 50px rgba(15, 23, 42, 0.22)',
            border: '1px solid #ebd2aa',
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }} onClick={e => e.stopPropagation()}>
            {/* Sticky close button */}
            <div style={{ position: 'absolute', top: 12, right: 12, zIndex: 10 }}>
              <button
                onClick={() => setSelectedProduct(null)}
                style={{
                  background: 'rgba(255, 255, 255, 0.9)',
                  border: '1px solid #e2e8f0',
                  borderRadius: '50%',
                  width: 32,
                  height: 32,
                  fontSize: 20,
                  color: '#94a3b8',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                  transition: 'all 0.2s'
                }}
                onMouseOver={e => {
                  e.currentTarget.style.color = '#0f172a';
                  e.currentTarget.style.borderColor = '#94a3b8';
                }}
                onMouseOut={e => {
                  e.currentTarget.style.color = '#94a3b8';
                  e.currentTarget.style.borderColor = '#e2e8f0';
                }}
              >
                &times;
              </button>
            </div>

            {/* Scrollable Content Container */}
            <div style={{
              overflowY: 'auto',
              padding: isCompact ? '20px' : '28px',
              width: '100%',
              height: '100%'
            }}>
              <BlinkitProductGallery
                product={selectedProduct}
                isCompact={isCompact}
                imageLoadErrors={imageLoadErrors}
                setImageLoadErrors={setImageLoadErrors}
              />

              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
                <span style={{
                  padding: '3px 8px',
                  borderRadius: 6,
                  fontSize: 10,
                  fontWeight: 800,
                  letterSpacing: '0.4px',
                  background: getBrandStyles(deriveBrand(selectedProduct.name)).bg,
                  color: getBrandStyles(deriveBrand(selectedProduct.name)).text,
                  textTransform: 'uppercase'
                }}>
                  {deriveBrand(selectedProduct.name)}
                </span>
                <span style={{ fontSize: 10, fontWeight: 800, color: '#cbd5e1' }}>•</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'capitalize' }}>
                  {selectedProduct.category}
                </span>
              </div>

              <h2 style={{ margin: 0, fontSize: isCompact ? 20 : 22, fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>{selectedProduct.name}</h2>
              {(() => {
                const group = groupedProducts.find((g) => g.variants.some((v) => v.id === selectedProduct.id))
                if (group && group.variants.length > 1) {
                  return (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0 12px 0' }}>
                      {group.variants.map((v) => {
                        const isSelected = v.id === selectedProduct.id
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              setSelectedProduct(v)
                              setSelectedVariants((prev) => ({
                                ...prev,
                                [group.name.toLowerCase()]: v.id
                              }))
                            }}
                            className={productSlabs[v.id] && productSlabs[v.id].length > 0 ? "mrp-btn-has-offer" : ""}
                            style={{
                              padding: '5px 12px',
                              borderRadius: 999,
                              border: isSelected ? '1.5px solid #f0641c' : '1px solid #ecdcc4',
                              background: isSelected ? '#fff8f2' : '#fff',
                              color: isSelected ? '#f0641c' : '#64748b',
                              fontSize: 12,
                              fontWeight: 800,
                              cursor: 'pointer',
                              transition: 'all 0.2s',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            ₹{v.mrp} MRP
                            {productSlabs[v.id] && productSlabs[v.id].length > 0 && (
                              <span className="animated-offer-dot-container">
                                <span className="animated-offer-dot-ping" />
                                <span className="animated-offer-dot-solid" />
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )
                }
                return null
              })()}
              {(() => {
                const meta = parseProductMetadata(selectedProduct.description)
                return (
                  <div style={{ display: 'grid', gap: 14, margin: '8px 0 16px' }}>
                    <div style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6 }}>
                      {meta.description || 'No description available.'}
                    </div>

                    {meta.features.length > 0 && (
                      <div style={{ borderTop: '1px solid #ebd2aa', paddingTop: 10 }}>
                        <h4 style={{ margin: '0 0 6px 0', fontSize: 11, fontWeight: 800, color: '#d66022', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Key Highlights</h4>
                        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: '#334155', display: 'grid', gap: 3 }}>
                          {meta.features.map((f, i) => (
                            <li key={i} style={{ lineHeight: 1.4 }}>{f}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {Object.keys(meta.specifications).length > 0 && (
                      <div style={{ borderTop: '1px solid #ebd2aa', paddingTop: 10 }}>
                        <h4 style={{ margin: '0 0 6px 0', fontSize: 11, fontWeight: 800, color: '#d66022', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Specifications</h4>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, background: '#fdfbf7', padding: 10, borderRadius: 10, border: '1px solid #ebd2aa' }}>
                          {Object.entries(meta.specifications).map(([k, v]) => (
                            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f5ebd6', paddingBottom: 2, fontSize: 11 }}>
                              <span style={{ color: '#64748b' }}>{k}</span>
                              <span style={{ fontWeight: 700, color: '#1e293b' }}>{v}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fdfbf7', border: '1px solid #ebd2aa', borderRadius: 14, padding: '12px 16px', marginBottom: 20 }}>
                <div>
                  <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Unit Price</span>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontWeight: 800, color: '#0f172a', fontSize: 20 }}>₹{selectedProduct.price}</span>
                    {selectedProduct.mrp && (
                      <span style={{ fontSize: 14, color: '#64748b', fontWeight: 600 }}>
                        (MRP: ₹{selectedProduct.mrp}/piece)
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Stock Availability</span>
                  <div style={{ fontSize: 14, fontWeight: 800, color: selectedProduct.stock > 0 ? '#15803d' : '#b91c1c', marginTop: 2 }}>{selectedProduct.stock || 0} Units</div>
                </div>
              </div>

              {(() => {
                const meta = parseProductMetadata(selectedProduct?.description)
                if (meta.status === 'coming_soon') {
                  const hasLaunchDate = Boolean(meta.expected_launch_date)
                  return (
                    <div style={{ display: 'grid', gap: 10, background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 16, padding: 16, textAlign: 'center', margin: '16px 0' }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#1e40af' }}>🚀 Coming Soon</div>
                      <div style={{ fontSize: 12, color: '#1e3a8a' }}>This product is not available for purchase yet.</div>
                      {hasLaunchDate && (
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#f97316' }}>
                          Expected Launch: {new Date(meta.expected_launch_date).toLocaleDateString('en-IN')}
                          <CountdownTimer targetDate={meta.expected_launch_date} />
                        </div>
                      )}
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleNotifyMe(selectedProduct.id)}
                        style={{
                          padding: '10px 16px',
                          borderRadius: 12,
                          border: 'none',
                          background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                          color: '#fff',
                          fontSize: 13,
                          fontWeight: 800,
                          cursor: 'pointer',
                          boxShadow: '0 4px 12px rgba(29, 78, 216, 0.2)'
                        }}
                      >
                        🔔 Notify Me When Available
                      </motion.button>
                    </div>
                  )
                }

                return productSlabs[selectedProduct.id] && productSlabs[selectedProduct.id].length > 0 && (
                  <div style={{
                    background: 'linear-gradient(135deg, #fdfbf7 0%, #faf5ec 100%)',
                    border: '1px dashed #e5d5be',
                    borderRadius: 16,
                    padding: 16,
                    margin: '16px 0',
                    boxShadow: '0 4px 6px rgba(53, 36, 20, 0.01)'
                  }}>
                    <div style={{ fontWeight: 800, fontSize: 12, color: '#d66022', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                      <span>🏷️</span> Available Bulk Slab Offers:
                    </div>
                    <div style={{ display: 'grid', gap: 10 }}>
                      {productSlabs[selectedProduct.id].map((slab, idx) => {
                        const qty = Number(slab.min_quantity);
                        const price = Number(selectedProduct.price);
                        const totalBefore = qty * price;
                        const discountType = slab.discount_type;
                        const discountValue = Number(slab.discount_value);
                        let discount = 0;
                        if (discountType === 'percent') {
                          discount = totalBefore * (discountValue / 100);
                        } else {
                          discount = discountValue * qty;
                        }
                        const totalAfter = totalBefore - discount;
                        const modalStock = Number(selectedProduct.stock || 0)
                        const currentItem = state.items[selectedProduct.id]
                        const currentQty = Number(currentItem?.qty || 0)
                        const slabKey = getSlabKey(slab)
                        const activeSlabKey = getSlabKey(currentItem?.slab)
                        const hasDifferentActiveSlab = Boolean(activeSlabKey) && activeSlabKey !== slabKey
                        const slabCount = activeSlabKey === slabKey && currentQty > 0 ? Math.floor(currentQty / qty) : 0
                        const canIncrease = !hasDifferentActiveSlab && currentQty + qty <= modalStock

                        return (
                          <div key={slab.id || idx} style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                            paddingBottom: idx === productSlabs[selectedProduct.id].length - 1 ? 0 : 10,
                            borderBottom: idx === productSlabs[selectedProduct.id].length - 1 ? 'none' : '1px dashed #ebd2aa'
                          }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: '#1e293b' }}>
                                Buy {qty}+ units
                              </span>
                              <span style={{ fontSize: 11, fontWeight: 800, color: '#16a34a', background: '#dcfce7', padding: '3px 8px', borderRadius: 6 }}>
                                {discountType === 'percent' ? `${discountValue}% off` : `₹${discountValue} off/unit`}
                              </span>
                            </div>
                            {slab.start_date && slab.end_date && (
                              <div style={{ color: '#94a3b8', fontSize: 10 }}>
                                Validity: {new Date(slab.start_date).toLocaleDateString()} to {new Date(slab.end_date).toLocaleDateString()}
                              </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 4 }}>
                              <div style={{ fontSize: 11, color: '#475569' }}>
                                Price: <span style={{ textDecoration: 'line-through' }}>₹{totalBefore}</span>{' '}
                                <span style={{ fontWeight: 800, color: '#f0641c' }}>₹{totalAfter}</span>
                              </div>

                              {slabCount <= 0 ? (
                                <motion.button
                                  type="button"
                                  whileHover={{ scale: 1.02 }}
                                  whileTap={{ scale: 0.98 }}
                                  style={{
                                    padding: '6px 12px',
                                    borderRadius: 8,
                                    border: 'none',
                                    background: (modalStock < qty || hasDifferentActiveSlab)
                                      ? '#e2e8f0'
                                      : 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)',
                                    color: (modalStock < qty || hasDifferentActiveSlab) ? '#94a3b8' : '#fff',
                                    fontSize: 11,
                                    fontWeight: 800,
                                    cursor: (modalStock < qty || hasDifferentActiveSlab) ? 'not-allowed' : 'pointer',
                                    boxShadow: (modalStock < qty || hasDifferentActiveSlab) ? 'none' : '0 2px 4px rgba(240, 100, 28, 0.15)'
                                  }}
                                  onClick={() => dispatch({ type: 'add', product: selectedProduct, qty, maxQty: modalStock, slab })}
                                  disabled={modalStock < qty || hasDifferentActiveSlab}
                                >
                                  {hasDifferentActiveSlab ? 'Locked' : `Add ${qty}`}
                                </motion.button>
                              ) : (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.9 }}
                                    style={{ width: 26, height: 26, borderRadius: 8, border: '1px solid #dc2626', background: '#fff', color: '#dc2626', fontSize: 14, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                    onClick={() => dispatch({
                                      type: 'set_qty',
                                      id: selectedProduct.id,
                                      product: selectedProduct,
                                      qty: currentQty - qty,
                                      slab: currentQty - qty >= qty ? slab : null
                                    })}
                                  >
                                    −
                                  </motion.button>
                                  <span style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', minWidth: 46, textAlign: 'center' }}>
                                    {slabCount} slab{slabCount > 1 ? 's' : ''}
                                  </span>
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.9 }}
                                    style={{ width: 26, height: 26, borderRadius: 8, border: 'none', background: canIncrease ? 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)' : '#e2e8f0', color: canIncrease ? '#fff' : '#cbd5e0', fontSize: 14, fontWeight: 800, cursor: canIncrease ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                    onClick={() => dispatch({ type: 'add', product: selectedProduct, qty, maxQty: modalStock, slab })}
                                    disabled={!canIncrease}
                                  >
                                    +
                                  </motion.button>
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
            </div>
          </div>
        </div>
      )}

      {!selectedBrand ? (
        <div style={{ display: 'grid', gap: 24 }}>
          {/* Hero Header */}
          <motion.section
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            style={{
              background: 'linear-gradient(135deg, #0a1d53 0%, #034694 50%, #002244 100%)',
              borderRadius: 24,
              padding: isMobile ? '28px 20px' : '36px 40px',
              color: '#ffffff',
              position: 'relative',
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(10, 29, 83, 0.15)',
              border: '1px solid rgba(255, 255, 255, 0.1)'
            }}
          >
            <div style={{ position: 'relative', zIndex: 2, maxWidth: 740 }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 12px', borderRadius: 20, background: 'rgba(255, 255, 255, 0.15)', backdropFilter: 'blur(10px)', marginBottom: 14 }}>
                <span style={{ fontSize: 13 }}>⭐</span>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase', color: '#ffedd5' }}>
                  Authorized PepsiCo Distributor
                </span>
              </div>
              <h1 style={{ fontSize: isMobile ? 26 : 34, fontWeight: 900, margin: '0 0 10px', letterSpacing: '-0.02em', lineHeight: 1.15 }}>
                Select a Brand to Explore Products
              </h1>
              <p style={{ margin: 0, fontSize: isMobile ? 13 : 15, color: '#e2e8f0', lineHeight: 1.6, maxWidth: 620 }}>
                Choose from our authorized portfolio of world-class beverages and snacks to view live inventory, bulk slab discounts, and member pricing.
              </p>

              {/* Feature Highlights Bar */}
              <div style={{ display: 'flex', gap: isMobile ? 8 : 16, marginTop: 22, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 12, background: 'rgba(255, 255, 255, 0.1)', fontSize: 12, fontWeight: 700 }}>
                  <span>🏢</span> {brands.length || 12} Official Brands
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 12, background: 'rgba(255, 255, 255, 0.1)', fontSize: 12, fontWeight: 700 }}>
                  <span>⚡</span> Live Stock & Slabs
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 12, background: 'rgba(255, 255, 255, 0.1)', fontSize: 12, fontWeight: 700 }}>
                  <span>👑</span> Premium Member Rates
                </div>
              </div>
            </div>

            {/* Decorative background glow */}
            <div style={{
              position: 'absolute',
              top: -40,
              right: -40,
              width: 260,
              height: 260,
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(240, 100, 28, 0.3) 0%, rgba(240, 100, 28, 0) 70%)',
              pointerEvents: 'none'
            }} />
          </motion.section>

          {/* Brand Category Filter Pills & Search Bar */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#ffffff',
            borderRadius: 18,
            padding: '16px 20px',
            border: '1px solid #ebd2aa',
            boxShadow: '0 4px 12px rgba(44, 36, 22, 0.04)'
          }}>
            {/* Category Pills */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {[
                { key: 'all', label: 'All Brands', count: brands.length },
                { key: 'Beverages', label: '🥤 Beverages', count: brands.filter(b => b.category === 'Beverages').length },
                { key: 'Snacks', label: '🍿 Snacks', count: brands.filter(b => b.category === 'Snacks').length },
              ].map(tab => {
                const isActive = brandCategoryFilter === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setBrandCategoryFilter(tab.key)}
                    style={{
                      padding: '8px 18px',
                      borderRadius: 20,
                      border: isActive ? '1px solid #f0641c' : '1px solid #e2e8f0',
                      background: isActive ? 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)' : '#fff',
                      color: isActive ? '#fff' : '#475569',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      boxShadow: isActive ? '0 4px 10px rgba(240, 100, 28, 0.2)' : 'none'
                    }}
                  >
                    {tab.label} ({tab.count})
                  </button>
                )
              })}
            </div>

            {/* Brand Search Bar */}
            <div style={{ position: 'relative', minWidth: isMobile ? '100%' : 260 }}>
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 14 }}>
                🔍
              </span>
              <input
                type="text"
                placeholder="Filter brands..."
                value={brandSearchQuery}
                onChange={(e) => setBrandSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px 10px 36px',
                  borderRadius: 12,
                  border: '1px solid #ecdcc4',
                  fontSize: 13,
                  outline: 'none',
                  fontFamily: 'inherit',
                  background: '#fafafa'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#f0641c'
                  e.target.style.background = '#fff'
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#ecdcc4'
                  e.target.style.background = '#fafafa'
                }}
              />
              {brandSearchQuery && (
                <button
                  type="button"
                  onClick={() => setBrandSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    fontSize: 16
                  }}
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {/* Brand Cards Grid */}
          {brandsLoading ? (
            <div style={{ minHeight: '40vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Ashirwad3DLoader
                message="Loading authorized brands..."
                subMessage="PEPSICO INDIA PORTFOLIO"
                delayMs={50}
              />
            </div>
          ) : filteredBrands.length > 0 ? (
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? 'repeat(auto-fill, minmax(260px, 1fr))' : 'repeat(auto-fill, minmax(310px, 1fr))',
              gap: 20
            }}>
              {filteredBrands.map((brand, idx) => (
                <motion.div
                  key={brand.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: idx * 0.04 }}
                  whileHover={{ y: -8, scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleSelectBrand(brand)}
                  style={{
                    background: '#ffffff',
                    borderRadius: 22,
                    border: `1.5px solid ${brand.color ? `${brand.color}25` : '#ebd2aa'}`,
                    padding: '24px 22px',
                    display: 'flex',
                    flexDirection: 'column',
                    cursor: 'pointer',
                    position: 'relative',
                    overflow: 'hidden',
                    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.04), 0 1px 3px rgba(0, 0, 0, 0.02)',
                    transition: 'box-shadow 0.25s, border-color 0.25s'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = `0 18px 36px rgba(0, 0, 0, 0.08), 0 0 20px ${brand.color || '#f0641c'}20`
                    e.currentTarget.style.borderColor = brand.color || '#f0641c'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = '0 6px 18px rgba(0, 0, 0, 0.04), 0 1px 3px rgba(0, 0, 0, 0.02)'
                    e.currentTarget.style.borderColor = brand.color ? `${brand.color}25` : '#ebd2aa'
                  }}
                >
                  {/* Top Accent Strip in Brand Color */}
                  <div style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: 4,
                    background: `linear-gradient(90deg, ${brand.color || '#0a1d53'}, ${brand.accent_color || '#f0641c'})`
                  }} />

                  {/* Header: Category Badge & Stock Count */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: brand.category === 'Beverages' ? '#0369a1' : '#b45309',
                      background: brand.category === 'Beverages' ? '#e0f2fe' : '#fef3c7',
                      padding: '4px 10px',
                      borderRadius: 8,
                      letterSpacing: '0.3px',
                      textTransform: 'uppercase'
                    }}>
                      {brand.category === 'Beverages' ? '🥤 Beverages' : '🍿 Snacks'}
                    </span>

                    <span style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: brand.product_count > 0 ? '#15803d' : '#94a3b8',
                      background: brand.product_count > 0 ? '#f0fdf4' : '#f1f5f9',
                      padding: '3px 10px',
                      borderRadius: 8,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5
                    }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: brand.product_count > 0 ? '#22c55e' : '#94a3b8' }} />
                      {brand.product_count} {brand.product_count === 1 ? 'Product' : 'Products'}
                    </span>
                  </div>

                  {/* Central Elevated Logo Canvas */}
                  <div style={{
                    width: '100%',
                    height: 120,
                    background: 'linear-gradient(180deg, #ffffff 0%, #fafafa 100%)',
                    borderRadius: 18,
                    border: '1px solid #f1f5f9',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 16,
                    marginBottom: 16
                  }}>
                    <BrandLogoDisplay
                      brand={brand}
                      size={80}
                      imgStyle={{ maxHeight: 86, maxWidth: 160 }}
                    />
                  </div>

                  {/* Brand Title & Tagline */}
                  <div style={{ marginBottom: 12 }}>
                    <h3 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800, color: '#0f172a' }}>
                      {brand.name}
                    </h3>
                    {brand.tagline && (
                      <div style={{ fontSize: 13, fontWeight: 700, color: brand.color || '#ea580c', fontStyle: 'italic' }}>
                        "{brand.tagline}"
                      </div>
                    )}
                  </div>

                  {/* Brand Description */}
                  <p style={{
                    margin: '0 0 18px',
                    fontSize: 12,
                    color: '#64748b',
                    lineHeight: 1.5,
                    flexGrow: 1
                  }}>
                    {brand.description || `Browse authorized ${brand.name} beverages and snacks with tiered bulk slabs.`}
                  </p>

                  {/* Explore Button CTA */}
                  <div style={{
                    marginTop: 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 18px',
                    borderRadius: 14,
                    background: `linear-gradient(135deg, ${brand.color || '#f7a938'} 0%, ${brand.accent_color || '#f0641c'} 100%)`,
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: 13,
                    boxShadow: `0 4px 12px ${brand.color || '#f0641c'}30`,
                    transition: 'transform 0.2s ease-in-out'
                  }}>
                    <span>Explore {brand.name} Catalog</span>
                    <span style={{ fontSize: 16 }}>→</span>
                  </div>
                </motion.div>
              ))}
            </div>
          ) : (
            <div style={{
              background: '#ffffff',
              borderRadius: 20,
              padding: '48px 24px',
              textAlign: 'center',
              border: '1px solid #ebd2aa'
            }}>
              <div style={{ fontSize: 36, marginBottom: 12 }}>🔍</div>
              <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                No brands match "{brandSearchQuery}"
              </h3>
              <p style={{ margin: 0, color: '#64748b', fontSize: 13 }}>
                Try clearing your search query or selecting a different category filter.
              </p>
              <button
                type="button"
                onClick={() => { setBrandSearchQuery(''); setBrandCategoryFilter('all'); }}
                style={{
                  marginTop: 16,
                  padding: '10px 20px',
                  borderRadius: 12,
                  border: 'none',
                  background: 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer'
                }}
              >
                Reset Filters
              </button>
            </div>
          )}
        </div>
      ) : (
        /* SELECTED BRAND VIEW (STICKY BRAND BAR + HORIZONTAL SWITCHER + PRODUCT CATALOG) */
        <div style={{ display: 'grid', gap: 20 }}>
          {/* Active Brand Context Header */}
          <section style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 16,
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, #ffffff 0%, #faf8f5 100%)',
            border: `1.5px solid ${selectedBrand.color ? `${selectedBrand.color}35` : '#ebd2aa'}`,
            borderRadius: 24,
            padding: isMobile ? '20px' : '24px 28px',
            boxShadow: '0 14px 28px rgba(44, 36, 22, 0.05)',
            position: 'relative',
            overflow: 'hidden'
          }}>
            {/* Top Brand Accent Line */}
            <div style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 4,
              background: `linear-gradient(90deg, ${selectedBrand.color || '#0a1d53'}, ${selectedBrand.accent_color || '#f0641c'})`
            }} />

            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              {/* Back to All Brands Button */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.04, x: -2 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleReturnToBrands}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 18px',
                  borderRadius: 14,
                  border: '1.5px solid #ecdcc4',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.04)',
                  transition: 'all 0.2s'
                }}
              >
                <span style={{ fontSize: 16 }}>←</span>
                <span>All Brands</span>
              </motion.button>

              {/* Brand Logo & Meta */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{
                  width: 58,
                  height: 58,
                  borderRadius: 16,
                  background: '#ffffff',
                  border: '1px solid #f1f5f9',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 6
                }}>
                  <BrandLogoDisplay brand={selectedBrand} size={46} imgStyle={{ maxHeight: 44, maxWidth: 50 }} />
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h1 style={{ margin: 0, fontSize: isMobile ? 22 : 26, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em' }}>
                      {selectedBrand.name}
                    </h1>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: selectedBrand.category === 'Beverages' ? '#0369a1' : '#b45309',
                      background: selectedBrand.category === 'Beverages' ? '#e0f2fe' : '#fef3c7',
                      padding: '2px 8px',
                      borderRadius: 6,
                      textTransform: 'uppercase'
                    }}>
                      {selectedBrand.category}
                    </span>
                    {premiumInfo.isPremium && (
                      <Link to="/dashboard/premium" style={{ textDecoration: 'none', display: 'inline-flex' }}>
                        <span style={{
                          fontSize: 10, fontWeight: 800, color: '#fbbf24', background: '#0a1d53', padding: '3px 8px', borderRadius: 6, textTransform: 'uppercase', letterSpacing: '0.5px'
                        }}>
                          👑 Member Rates
                        </span>
                      </Link>
                    )}
                  </div>
                  <p style={{ margin: '4px 0 0', color: selectedBrand.color || '#64748b', fontSize: 13, fontWeight: 600 }}>
                    {selectedBrand.tagline ? `"${selectedBrand.tagline}"` : `Authorized ${selectedBrand.name} Products Catalog`}
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Action Badges */}
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => loadProducts(true, selectedBrand)}
                disabled={loading}
                style={{
                  padding: '10px 16px',
                  borderRadius: 12,
                  border: 'none',
                  background: loading ? '#e2e8f0' : 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 10px rgba(240, 100, 28, 0.15)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                {loading ? 'Refreshing...' : '🔄 Refresh Stock'}
              </motion.button>
              <div style={{ padding: '10px 16px', borderRadius: 12, border: '1px solid #ebd2aa', background: '#fffcf6', fontSize: 13, fontWeight: 700, color: '#d66022' }}>
                🛒 {totalItemsInCart} in cart
              </div>
              <div style={{ padding: '10px 16px', borderRadius: 12, border: '1px solid #e2e8f0', background: '#fff', fontSize: 13, fontWeight: 700, color: '#475569' }}>
                📦 {filteredProducts.length} items
              </div>
            </div>
          </section>

          {/* Horizontal Brand Switcher Strip */}
          <div
            className="no-scrollbar"
            style={{
              display: 'flex',
              gap: 10,
              overflowX: 'auto',
              padding: '4px 4px 12px',
              margin: '0 -4px',
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
              WebkitOverflowScrolling: 'touch',
              alignItems: 'center'
            }}
          >
            <button
              type="button"
              onClick={handleReturnToBrands}
              style={{
                padding: '8px 16px',
                borderRadius: 20,
                border: '1px dashed #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>←</span> All Brands
            </button>
            {brands.map((b) => {
              const isSelected = selectedBrand?.id === b.id || selectedBrand?.slug === b.slug
              return (
                <motion.button
                  key={b.id}
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleSelectBrand(b)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 14px 6px 8px',
                    borderRadius: 20,
                    border: isSelected
                      ? `2px solid ${b.color || '#f0641c'}`
                      : '1px solid #ecdcc4',
                    background: isSelected
                      ? `linear-gradient(135deg, #ffffff 0%, ${b.color ? b.color + '18' : '#fff5eb'} 100%)`
                      : '#ffffff',
                    color: isSelected ? (b.color || '#0f172a') : '#475569',
                    fontSize: 12,
                    fontWeight: isSelected ? 800 : 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    boxShadow: isSelected
                      ? `0 4px 12px ${b.color || '#f0641c'}25`
                      : '0 2px 4px rgba(53, 36, 20, 0.02)',
                    transition: 'all 0.2s'
                  }}
                >
                  <div style={{
                    width: 24,
                    height: 24,
                    borderRadius: 8,
                    background: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 2,
                    boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
                  }}>
                    <BrandLogoDisplay brand={b} size={20} imgStyle={{ maxHeight: 20, maxWidth: 20 }} />
                  </div>
                  <span>{b.name}</span>
                  {b.product_count > 0 && (
                    <span style={{
                      fontSize: 10,
                      fontWeight: 800,
                      background: isSelected ? (b.color || '#f0641c') : '#f1f5f9',
                      color: isSelected ? '#fff' : '#64748b',
                      padding: '1px 6px',
                      borderRadius: 10
                    }}>
                      {b.product_count}
                    </span>
                  )}
                </motion.button>
              )
            })}
          </div>

        {/* Category Filter Pills */}
        <div
          className="no-scrollbar"
          style={{
            display: 'flex',
            gap: 10,
            overflowX: 'auto',
            padding: '4px 4px 12px',
            margin: '0 -4px',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            WebkitOverflowScrolling: 'touch',
            alignItems: 'center'
          }}
        >
          {categories.map((cat) => {
            const isActive = selectedCategory.toLowerCase() === cat.toLowerCase()
            return (
              <motion.button
                key={cat}
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setSelectedCategory(cat)}
                style={{
                  padding: '10px 20px',
                  borderRadius: 24,
                  border: isActive ? '1px solid #f0641c' : '1px solid #ecdcc4',
                  background: isActive
                    ? 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)'
                    : '#fff',
                  color: isActive ? '#fff' : '#475569',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  boxShadow: isActive
                    ? '0 6px 14px rgba(240, 100, 28, 0.24)'
                    : '0 4px 6px rgba(53, 36, 20, 0.03)',
                  transition: 'color 0.2s, border 0.2s, box-shadow 0.2s'
                }}
              >
                {cat.charAt(0).toUpperCase() + cat.slice(1)}
              </motion.button>
            )
          })}
        </div>

        <section
          style={{
            background: 'rgba(255, 255, 255, 0.65)',
            backdropFilter: 'blur(10px)',
            border: '1px solid #ebd2aa',
            borderRadius: 20,
            padding: isMobile ? 16 : 20,
            display: 'grid',
            gap: 14,
            boxShadow: '0 12px 24px rgba(44, 36, 22, 0.03)'
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(280px, 1fr) auto auto', gap: 12, alignItems: 'center' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <span style={{ position: 'absolute', left: 14, color: '#94a3b8', fontSize: 15 }}>🔍</span>
              <input
                id="product-search"
                type="text"
                placeholder="Search products, SKUs, or brands..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px 12px 40px',
                  border: '1px solid #ecdcc4',
                  borderRadius: 14,
                  fontSize: 14,
                  fontWeight: 500,
                  fontFamily: 'inherit',
                  background: '#fff',
                  outline: 'none',
                  transition: 'border-color 0.2s, box-shadow 0.2s'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#f0641c'
                  e.target.style.boxShadow = '0 0 0 3px rgba(240, 100, 28, 0.12)'
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#ecdcc4'
                  e.target.style.boxShadow = 'none'
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: 12,
                    background: 'none',
                    border: 'none',
                    fontSize: 18,
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: 4
                  }}
                >
                  &times;
                </button>
              )}
            </div>
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              style={{
                width: isMobile ? '100%' : 200,
                padding: '12px 14px',
                border: '1px solid #ecdcc4',
                borderRadius: 14,
                fontSize: 13,
                fontWeight: 600,
                color: '#475569',
                background: '#fff',
                cursor: 'pointer',
                outline: 'none',
                appearance: 'none',
                backgroundImage: 'url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%2364748b\' stroke-width=\'2.5\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M6 9l6 6 6-6\'/%3E%3C/svg%3E")',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 12px center',
                backgroundSize: '14px',
                paddingRight: '36px',
                transition: 'border-color 0.2s'
              }}
              onFocus={(e) => e.target.style.borderColor = '#f0641c'}
              onBlur={(e) => e.target.style.borderColor = '#ecdcc4'}
            >
              <option value="popularity">Sort by: Recommended (Priority)</option>
              <option value="name">Name (A-Z)</option>
              <option value="price-low">Price: Low to High</option>
              <option value="price-high">Price: High to Low</option>
              <option value="stock">Stock: Most First</option>
              <option value="category">Category</option>
            </select>
            <div style={{ display: 'flex', gap: 6, justifyContent: isMobile ? 'flex-start' : 'flex-end' }}>
              {['grid', 'list'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  style={{
                    padding: '10px 16px',
                    borderRadius: 14,
                    border: viewMode === mode ? '1px solid #f0641c' : '1px solid #ecdcc4',
                    background: viewMode === mode ? 'rgba(240, 100, 28, 0.08)' : '#fff',
                    fontSize: 13,
                    fontWeight: 700,
                    color: viewMode === mode ? '#f0641c' : '#64748b',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                  aria-label={`${mode} view`}
                >
                  {mode === 'grid' ? 'Grid View' : 'List View'}
                </button>
              ))}
            </div>
          </div>
          {activeFilters.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {activeFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  onClick={filter.onClear}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 999,
                    border: '1px solid #f4d5ad',
                    background: FESTIVE.accentSoft,
                    fontSize: 12,
                    fontWeight: 700,
                    color: FESTIVE.accentDark,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  {filter.label} <span>&times;</span>
                </button>
              ))}
            </div>
          )}
        </section>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '260px 1fr', gap: 20 }}>
          <aside style={{ display: 'grid', gap: 16, position: isMobile ? 'static' : 'sticky', top: 12, alignSelf: 'start', zIndex: 10 }}>
            <section style={{
              background: 'rgba(255, 255, 255, 0.85)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              border: `1px solid ${FESTIVE.border}`,
              borderRadius: 20,
              padding: 20,
              display: 'grid',
              gap: 16,
              boxShadow: '0 10px 25px rgba(57, 44, 27, 0.04)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #ebd2aa', paddingBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 16 }}>⚙️</span>
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.01em' }}>Filters</h3>
                </div>
                {(searchQuery || availability !== 'all' || selectedCategory !== 'all') && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05, color: '#dd7415' }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      setSearchQuery('')
                      setAvailability('all')
                      setSelectedCategory('all')
                    }}
                    style={{
                      border: 'none',
                      background: 'none',
                      color: FESTIVE.accent,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: 0
                    }}
                  >
                    Reset
                  </motion.button>
                )}
              </div>

              <div style={{ display: 'grid', gap: 10 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Availability</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    { value: 'all', label: 'All items', icon: '📦' },
                    { value: 'available', label: 'Available', icon: '🟢' },
                    { value: 'coming_soon', label: 'Coming Soon', icon: '🚀' },
                    { value: 'out_of_stock', label: 'Out of Stock', icon: '🔴' }
                  ].map((option) => {
                    const isSelected = availability === option.value;
                    return (
                      <motion.button
                        key={option.value}
                        type="button"
                        whileHover={{ x: 4, background: isSelected ? undefined : '#fdfbf7' }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setAvailability(option.value)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '10px 14px',
                          borderRadius: 12,
                          border: isSelected ? '1px solid #f0641c' : '1px solid #ecdcc4',
                          background: isSelected
                            ? 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)'
                            : '#fff',
                          color: isSelected ? '#fff' : '#475569',
                          fontSize: 12,
                          fontWeight: 700,
                          textAlign: 'left',
                          cursor: 'pointer',
                          boxShadow: isSelected
                            ? '0 4px 10px rgba(240, 100, 28, 0.15)'
                            : '0 2px 4px rgba(53, 36, 20, 0.01)',
                          transition: 'color 0.2s, border 0.2s, background 0.2s'
                        }}
                      >
                        <span style={{ fontSize: 13 }}>{option.icon}</span>
                        <span style={{ flex: 1 }}>{option.label}</span>
                        {isSelected && (
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            style={{ fontSize: 10 }}
                          >
                            ✓
                          </motion.span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </section>
          </aside>

          <section style={{ display: 'grid', gap: 16 }}>
            {filteredProducts.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(240px, 1fr))' : '1fr', gap: 16 }}>
                {paginatedGroups.map((group) => {
                  const product = group.activeVariant
                  const quantityInCart = state.items[product.id]?.qty || 0
                  const stock = Number(product.stock || 0)
                  const price = Number(product.price || 0)
                  const isLowStock = stock > 0 && stock <= 15
                  const brand = deriveBrand(product.name)
                  const color = getProductColor(product.category || '')
                  const hasUsableImage = Boolean(product.image_url) && !Boolean(imageLoadErrors[String(product.id)])

                  const slabs = productSlabs[product.id] || []
                  return (
                    <motion.article
                      key={product.id}
                      whileHover={{ y: viewMode === 'grid' ? -8 : 0, boxShadow: '0 20px 35px rgba(53, 36, 20, 0.08)' }}
                      style={{
                        background: '#fff',
                        border: '1px solid #ebd2aa',
                        borderRadius: 20,
                        overflow: 'hidden',
                        boxShadow: '0 4px 6px -1px rgba(0,0,0,0.03), 0 10px 15px -3px rgba(0,0,0,0.02), 0 20px 25px -5px rgba(0,0,0,0.01)',
                        display: 'grid',
                        gap: 0,
                        gridTemplateColumns: viewMode === 'list' && !isCompact ? 'auto 1fr' : '1fr',
                        transition: 'border-color 0.2s, box-shadow 0.2s'
                      }}
                    >
                      {/* Image Container */}
                      <div
                        style={{
                          height: viewMode === 'list' && !isCompact ? 180 : 200,
                          width: viewMode === 'list' && !isCompact ? 210 : '100%',
                          minWidth: viewMode === 'list' && !isCompact ? 200 : 'auto',
                          background: 'linear-gradient(180deg, #ffffff 0%, #fcfbf9 100%)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          position: 'relative',
                          overflow: 'hidden',
                          flexShrink: 0,
                          cursor: 'pointer',
                          borderBottom: viewMode === 'grid' || isCompact ? '1px solid #f3ebd7' : 'none',
                          borderRight: viewMode === 'list' && !isCompact ? '1px solid #f3ebd7' : 'none',
                          padding: 12,
                          boxSizing: 'border-box'
                        }}
                        onClick={() => setSelectedProduct(product)}
                      >
                        <ProductCardImageSlider
                          product={product}
                          viewMode={viewMode}
                          isCompact={isCompact}
                          imageLoadErrors={imageLoadErrors}
                          setImageLoadErrors={setImageLoadErrors}
                          brand={brand}
                          slabsLength={slabs.length}
                        />

                        {/* Top Badges Row (Flex container strictly prevents badges from overlapping) */}
                        <div
                          style={{
                            position: 'absolute',
                            top: 8,
                            left: 8,
                            right: 8,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 6,
                            zIndex: 10,
                            pointerEvents: 'none'
                          }}
                        >
                          {/* Top-Left: Stock Status Pill */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start', minWidth: 0, flexShrink: 1 }}>
                            {(() => {
                              const meta = parseProductMetadata(product.description)
                              const status = meta.status || (stock > 0 ? 'available' : 'out_of_stock')
                              if (status === 'coming_soon') {
                                return (
                                  <div style={{ fontSize: 10, fontWeight: 800, color: '#1d4ed8', background: '#eff6ff', padding: '3px 8px', borderRadius: 999, boxShadow: '0 2px 5px rgba(0,0,0,0.06)', whiteSpace: 'nowrap' }}>
                                    🚀 Coming Soon
                                  </div>
                                )
                              }
                              return (
                                <div style={{ fontSize: 10, fontWeight: 800, color: stock > 0 ? '#15803d' : '#b91c1c', background: stock > 0 ? '#dcfce7' : '#fee2e2', padding: '3px 8px', borderRadius: 999, boxShadow: '0 2px 5px rgba(0,0,0,0.06)', whiteSpace: 'nowrap' }}>
                                  {stock > 0 ? `${stock} available` : 'Out of stock'}
                                </div>
                              )
                            })()}
                          </div>

                          {/* Top-Right: New, Best Seller & Early Access */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end', flexShrink: 0 }}>
                            {isProductNew(product.created_at) ? (
                              <div style={{ fontSize: 10, fontWeight: 800, color: '#fff', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', padding: '3px 8px', borderRadius: 6, boxShadow: '0 2px 6px rgba(5,150,105,0.2)', whiteSpace: 'nowrap' }}>
                                ✨ New
                              </div>
                            ) : (isBestSeller(product) || (group.variants && group.variants.some(v => isBestSeller(v)))) ? (
                              <div style={{ fontSize: 10, fontWeight: 800, color: '#b45309', background: 'linear-gradient(135deg, #fbcfe8 0%, #fbbf24 100%)', padding: '3px 8px', borderRadius: 6, boxShadow: '0 2px 6px rgba(251,191,36,0.2)', whiteSpace: 'nowrap' }}>
                                ⭐ Best Seller
                              </div>
                            ) : null}

                            {/* Premium Early Access Badge */}
                            {(() => {
                              const meta = parseProductMetadata(product.description)
                              if (premiumInfo.isPremium && meta.status === 'coming_soon') {
                                return (
                                  <div style={{ fontSize: 10, fontWeight: 800, color: '#fff', background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)', padding: '3px 8px', borderRadius: 6, boxShadow: '0 2px 6px rgba(124,58,237,0.3)', whiteSpace: 'nowrap' }}>
                                    👑 Early Access
                                  </div>
                                )
                              }
                              return null
                            })()}
                          </div>
                        </div>

                        {/* Bottom Badges Row */}
                        {slabs.length > 0 && (
                          <div
                            style={{
                              position: 'absolute',
                              bottom: 8,
                              right: 8,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                              alignItems: 'flex-end',
                              zIndex: 10,
                              pointerEvents: 'none'
                            }}
                          >
                            <div style={{ fontSize: 10, fontWeight: 800, color: '#fff', background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)', padding: '3px 8px', borderRadius: 6, boxShadow: '0 2px 6px rgba(234,88,12,0.2)', whiteSpace: 'nowrap' }}>
                              🔥 Bulk Offer
                            </div>
                          </div>
                        )}
                      </div>


                      {/* Content Container */}
                      <div style={{ padding: 18, display: 'grid', gap: 10, width: '100%' }}>

                        {/* Category and Brand row */}
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontSize: 10,
                            fontWeight: 800,
                            letterSpacing: '0.4px',
                            background: getBrandStyles(brand).bg,
                            color: getBrandStyles(brand).text,
                            textTransform: 'uppercase'
                          }}>
                            {brand}
                          </span>
                          <span style={{ fontSize: 10, fontWeight: 800, color: '#cbd5e1' }}>•</span>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'capitalize' }}>
                            {product.category || 'Category'}
                          </span>
                        </div>

                        {/* Product Name */}
                        <div>
                          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a', lineHeight: 1.35 }}>{product.name}</h3>
                        </div>

                        {/* Variant Selector Chips */}
                        {group.variants.length > 1 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '4px 0' }}>
                            {group.variants.map((v) => {
                              const isSelected = v.id === product.id
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedVariants((prev) => ({
                                      ...prev,
                                      [group.name.toLowerCase()]: v.id
                                    }))
                                  }}
                                  className={productSlabs[v.id] && productSlabs[v.id].length > 0 ? "mrp-btn-has-offer" : ""}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: 999,
                                    border: isSelected ? '1.5px solid #f0641c' : '1px solid #ecdcc4',
                                    background: isSelected ? '#fff8f2' : '#fff',
                                    color: isSelected ? '#f0641c' : '#64748b',
                                    fontSize: 11,
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5
                                  }}
                                >
                                  ₹{v.mrp} MRP
                                  {productSlabs[v.id] && productSlabs[v.id].length > 0 && (
                                    <span className="animated-offer-dot-container">
                                      <span className="animated-offer-dot-ping" />
                                      <span className="animated-offer-dot-solid" />
                                    </span>
                                  )}
                                </button>
                              )
                            })}
                          </div>
                        )}

                        {/* Description */}
                        <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, minHeight: 36 }}>
                          {(() => {
                            const meta = parseProductMetadata(product.description)
                            const text = meta.description || 'Premium quality product.'
                            return text.length > 80 ? `${text.slice(0, 77)}…` : text
                          })()}
                        </div>

                        {/* Rendering structured features inside card */}
                        {(() => {
                          const meta = parseProductMetadata(product.description)
                          if (meta.features && meta.features.length > 0) {
                            return (
                              <div style={{ padding: '6px 0', borderTop: '1px solid #e2e8f0' }}>
                                <div style={{ fontSize: 10, fontWeight: 700, color: '#64748b', marginBottom: 4 }}>Key Highlights:</div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                  {meta.features.slice(0, 3).map((f, i) => (
                                    <span key={i} style={{ fontSize: 10, background: '#e0f2fe', color: '#0369a1', padding: '2px 6px', borderRadius: 4, fontWeight: 700 }}>✓ {f}</span>
                                  ))}
                                </div>
                              </div>
                            )
                          }
                          return null
                        })()}

                        {/* Rendering specifications inside card */}
                        {(() => {
                          const meta = parseProductMetadata(product.description)
                          if (meta.specifications && Object.keys(meta.specifications).length > 0) {
                            return (
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: '6px 0', borderTop: '1px solid #e2e8f0', fontSize: 11 }}>
                                {Object.entries(meta.specifications).slice(0, 4).map(([k, v]) => (
                                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', background: '#fff', padding: '4px 6px', borderRadius: 4, border: '1px solid #f1f5f9' }}>
                                    <span style={{ color: '#64748b' }}>{k}</span>
                                    <span style={{ fontWeight: 700, color: '#1e293b' }}>{v}</span>
                                  </div>
                                ))}
                              </div>
                            )
                          }
                          return null
                        })()}

                        {/* Slab Offers "Coupon Ticket" Section */}
                        {slabs.length > 0 && (
                          <div style={{
                            background: 'linear-gradient(135deg, #fdfbf7 0%, #faf5ec 100%)',
                            border: '1px dashed #e5d5be',
                            borderRadius: 14,
                            padding: 12,
                            margin: '4px 0',
                            boxShadow: '0 4px 6px rgba(53, 36, 20, 0.01)'
                          }}>
                            <div style={{ fontWeight: 800, fontSize: 11, color: '#d66022', textTransform: 'uppercase', letterSpacing: '0.4px', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                              <span>🏷️</span> Bulk Slab Offers:
                            </div>
                            <div style={{ display: 'grid', gap: 8 }}>
                              {slabs.map((slab, idx) => {
                                const qty = Number(slab.min_quantity);
                                const pr = Number(product.price);
                                const totalBefore = qty * pr;
                                const discountType = slab.discount_type;
                                const discountValue = Number(slab.discount_value);
                                let discount = 0;
                                if (discountType === 'percent') {
                                  discount = totalBefore * (discountValue / 100);
                                } else {
                                  discount = discountValue * qty;
                                }
                                const totalAfter = totalBefore - discount;
                                const currentItem = state.items[product.id]
                                const currentQty = Number(currentItem?.qty || 0)
                                const slabKey = getSlabKey(slab)
                                const activeSlabKey = getSlabKey(currentItem?.slab)
                                const hasDifferentActiveSlab = Boolean(activeSlabKey) && activeSlabKey !== slabKey
                                const slabCount = activeSlabKey === slabKey && currentQty > 0 ? Math.floor(currentQty / qty) : 0
                                const canIncrease = !hasDifferentActiveSlab && currentQty + qty <= stock

                                return (
                                  <div key={slab.id || idx} style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 4,
                                    paddingBottom: idx === slabs.length - 1 ? 0 : 8,
                                    borderBottom: idx === slabs.length - 1 ? 'none' : '1px dashed #ebd2aa'
                                  }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <span style={{ fontSize: 11, fontWeight: 700, color: '#1e293b' }}>
                                        Buy {qty}+ units
                                      </span>
                                      <span style={{ fontSize: 11, fontWeight: 800, color: '#16a34a', background: '#dcfce7', padding: '2px 6px', borderRadius: 4 }}>
                                        {discountType === 'percent' ? `${discountValue}% off` : `₹${discountValue} off/unit`}
                                      </span>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 2 }}>
                                      <div style={{ fontSize: 10, color: '#64748b' }}>
                                        Total: <span style={{ textDecoration: 'line-through' }}>₹{totalBefore}</span>{' '}
                                        <span style={{ fontWeight: 700, color: '#f0641c' }}>₹{totalAfter}</span>
                                      </div>

                                      {slabCount <= 0 ? (
                                        <motion.button
                                          type="button"
                                          whileHover={{ scale: 1.02 }}
                                          whileTap={{ scale: 0.98 }}
                                          style={{
                                            padding: '5px 10px',
                                            borderRadius: 8,
                                            border: 'none',
                                            background: (stock < qty || hasDifferentActiveSlab)
                                              ? '#e2e8f0'
                                              : 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)',
                                            color: (stock < qty || hasDifferentActiveSlab) ? '#94a3b8' : '#fff',
                                            fontSize: 10,
                                            fontWeight: 800,
                                            cursor: (stock < qty || hasDifferentActiveSlab) ? 'not-allowed' : 'pointer',
                                            boxShadow: (stock < qty || hasDifferentActiveSlab) ? 'none' : '0 2px 4px rgba(240, 100, 28, 0.15)'
                                          }}
                                          onClick={() => dispatch({ type: 'add', product, qty, maxQty: stock, slab })}
                                          disabled={stock < qty || hasDifferentActiveSlab}
                                        >
                                          {hasDifferentActiveSlab ? 'Locked' : `Add ${qty}`}
                                        </motion.button>
                                      ) : (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                          <motion.button
                                            type="button"
                                            whileTap={{ scale: 0.9 }}
                                            style={{ width: 22, height: 22, borderRadius: 6, border: '1px solid #dc2626', background: '#fff', color: '#dc2626', fontSize: 13, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                            onClick={() => dispatch({
                                              type: 'set_qty',
                                              id: product.id,
                                              product,
                                              qty: currentQty - qty,
                                              slab: currentQty - qty >= qty ? slab : null
                                            })}
                                          >
                                            −
                                          </motion.button>
                                          <span style={{ fontSize: 11, fontWeight: 800, color: '#0f172a', minWidth: 42, textAlign: 'center' }}>
                                            {slabCount} slab{slabCount > 1 ? 's' : ''}
                                          </span>
                                          <motion.button
                                            type="button"
                                            whileTap={{ scale: 0.9 }}
                                            style={{ width: 22, height: 22, borderRadius: 6, border: 'none', background: canIncrease ? 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)' : '#e2e8f0', color: canIncrease ? '#fff' : '#cbd5e0', fontSize: 13, fontWeight: 800, cursor: canIncrease ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                            onClick={() => dispatch({ type: 'add', product, qty, maxQty: stock, slab })}
                                            disabled={!canIncrease}
                                          >
                                            +
                                          </motion.button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )}

                        {/* Divider */}
                        <div style={{ height: 1, background: '#f1f5f9', margin: '4px 0' }} />

                        {/* Price and Stock Status */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <div>
                            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Unit Price</div>
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                              <span style={{ fontWeight: 800, color: '#0f172a', fontSize: 18 }}>₹{price}</span>
                              {product.mrp && (
                                <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
                                  (MRP: ₹{product.mrp}/piece)
                                </span>
                              )}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Available Stock</div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', marginTop: 2 }}>{stock || 0} Units</div>
                          </div>
                        </div>



                        {/* Add to Cart Section */}
                        {(() => {
                          const meta = parseProductMetadata(product.description)
                          const status = meta.status || (stock > 0 ? 'available' : 'out_of_stock')
                          if (status === 'coming_soon') {
                            const hasLaunchDate = Boolean(meta.expected_launch_date)
                            return (
                              <div style={{ display: 'grid', gap: 8, width: '100%', marginTop: 4 }}>
                                {hasLaunchDate && (
                                  <div style={{ fontSize: 11, fontWeight: 700, color: '#f97316', textAlign: 'center', background: '#fffbeb', border: '1px solid #fed7aa', padding: '6px 12px', borderRadius: 8 }}>
                                    Expected Launch: {new Date(meta.expected_launch_date).toLocaleDateString('en-IN')}
                                    <CountdownTimer targetDate={meta.expected_launch_date} />
                                  </div>
                                )}
                                <div style={{ display: 'flex', gap: 8, width: '100%' }}>
                                  {premiumInfo.isPremium ? (
                                    <motion.button
                                      whileHover={{ scale: 1.02 }}
                                      whileTap={{ scale: 0.98 }}
                                      onClick={() => dispatch({ type: 'add', product, maxQty: 999 })}
                                      style={{
                                        flex: 1.2,
                                        padding: '10px 12px',
                                        borderRadius: 12,
                                        border: 'none',
                                        background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                                        color: '#fff',
                                        fontSize: 12,
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        boxShadow: '0 4px 10px rgba(124,58,237,0.3)'
                                      }}
                                    >
                                      📦 Pre-order
                                    </motion.button>
                                  ) : (
                                    <button
                                      disabled
                                      style={{
                                        flex: 1.2,
                                        padding: '10px 12px',
                                        borderRadius: 12,
                                        border: 'none',
                                        background: '#f1f5f9',
                                        color: '#94a3b8',
                                        fontSize: 11,
                                        fontWeight: 800,
                                        cursor: 'not-allowed'
                                      }}
                                    >
                                      Pre-order (Premium Only)
                                    </button>
                                  )}
                                  <motion.button
                                    whileHover={{ scale: 1.03 }}
                                    whileTap={{ scale: 0.97 }}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleNotifyMe(product.id)
                                    }}
                                    style={{
                                      flex: 1,
                                      padding: '10px 12px',
                                      borderRadius: 12,
                                      border: '1px solid #f0641c',
                                      background: '#fff',
                                      color: '#f0641c',
                                      fontSize: 12,
                                      fontWeight: 800,
                                      cursor: 'pointer'
                                    }}
                                  >
                                    🔔 Notify Me
                                  </motion.button>
                                </div>
                              </div>
                            )
                          }

                          return (
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4, width: '100%' }}>
                              {quantityInCart > 0 ? (
                                <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', flex: 1, width: '100%' }}>
                                  <motion.button
                                    type="button"
                                    whileHover={{ backgroundColor: '#f1f5f9' }}
                                    whileTap={{ scale: 0.95 }}
                                    onClick={() => dispatch({ type: 'remove', id: product.id })}
                                    style={{
                                      width: 38,
                                      height: 38,
                                      borderRadius: 12,
                                      border: '1px solid #e2e8f0',
                                      background: '#f8fafc',
                                      fontSize: 18,
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      color: '#64748b',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center'
                                    }}
                                  >
                                    −
                                  </motion.button>
                                  <div style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{quantityInCart}</div>
                                  <motion.button
                                    type="button"
                                    whileHover={{ scale: quantityInCart >= stock ? 1 : 1.03 }}
                                    whileTap={{ scale: quantityInCart >= stock ? 1 : 0.95 }}
                                    onClick={() => { if (quantityInCart < stock) dispatch({ type: 'add', product, maxQty: stock }) }}
                                    disabled={quantityInCart >= stock}
                                    style={{
                                      width: 38,
                                      height: 38,
                                      borderRadius: 12,
                                      border: 'none',
                                      background: quantityInCart >= stock ? '#e2e8f0' : 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)',
                                      fontSize: 18,
                                      fontWeight: 700,
                                      cursor: quantityInCart >= stock ? 'not-allowed' : 'pointer',
                                      color: quantityInCart >= stock ? '#cbd5e0' : '#fff',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      boxShadow: quantityInCart >= stock ? 'none' : '0 4px 10px rgba(240, 100, 28, 0.2)'
                                    }}
                                  >
                                    +
                                  </motion.button>
                                </div>
                              ) : (
                                <motion.button
                                  type="button"
                                  whileHover={{ scale: stock > 0 ? 1.02 : 1 }}
                                  whileTap={{ scale: stock > 0 ? 0.98 : 1 }}
                                  onClick={() => dispatch({ type: 'add', product, maxQty: stock })}
                                  disabled={stock <= 0}
                                  style={{
                                    flex: 1,
                                    padding: '12px 16px',
                                    borderRadius: 12,
                                    border: 'none',
                                    background: stock > 0 ? 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)' : '#e2e8f0',
                                    color: stock > 0 ? '#fff' : '#94a3b8',
                                    fontSize: 13,
                                    fontWeight: 800,
                                    cursor: stock > 0 ? 'pointer' : 'not-allowed',
                                    boxShadow: stock > 0 ? '0 4px 12px rgba(240, 100, 28, 0.15)' : 'none',
                                    transition: 'background 0.2s'
                                  }}
                                >
                                  {stock > 0 ? '🛒 Add to Cart' : 'Notify Me'}
                                </motion.button>
                              )}
                            </div>
                          )
                        })()}
                      </div>
                    </motion.article>
                  )
                })}
              </div>
            ) : (
              <div style={{ background: FESTIVE.cardBg, border: `1px solid ${FESTIVE.border}`, borderRadius: 20, padding: '54px 24px', textAlign: 'center' }}>
                <div style={{ width: 64, height: 64, margin: '0 auto 16px', borderRadius: 20, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
                  <BrandLogoDisplay brand={selectedBrand} size={50} imgStyle={{ maxHeight: 46, maxWidth: 46 }} />
                </div>
                <h3 style={{ margin: 0, marginBottom: 8, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                  {products.length === 0 ? `No products currently available for ${selectedBrand.name}` : `No ${selectedBrand.name} products match your filters`}
                </h3>
                <p style={{ margin: 0, color: '#64748b', fontSize: 13, maxWidth: 420, marginInline: 'auto' }}>
                  {products.length === 0
                    ? 'Warehouse stock for this brand is arriving soon. You can explore other authorized brands in our catalog.'
                    : 'Try modifying your search keywords or choosing a different availability filter.'}
                </p>
                <button
                  type="button"
                  onClick={handleReturnToBrands}
                  style={{
                    marginTop: 20,
                    padding: '10px 22px',
                    borderRadius: 12,
                    border: 'none',
                    background: 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: 13,
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(240, 100, 28, 0.25)'
                  }}
                >
                  ← Explore Other Brands
                </button>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: isCompact ? 'flex-start' : 'center', justifyContent: 'space-between', flexDirection: isCompact ? 'column' : 'row', gap: 10, color: '#94a3b8', fontSize: 12 }}>
              <span>
                Showing {filteredProducts.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{' '}
                {Math.min(currentPage * itemsPerPage, filteredProducts.length)} of {filteredProducts.length} results
              </span>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 10,
                    border: '1px solid #ecdcc4',
                    background: currentPage === 1 ? '#f8fafc' : '#fff',
                    fontSize: 12,
                    fontWeight: 700,
                    color: currentPage === 1 ? '#cbd5e0' : '#475569',
                    cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                    boxShadow: '0 2px 4px rgba(53, 36, 20, 0.02)',
                    transition: 'all 0.2s'
                  }}
                >
                  Previous
                </button>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', padding: '0 4px' }}>
                  Page {currentPage} of {Math.max(totalPages, 1)}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 10,
                    border: 'none',
                    background: currentPage >= totalPages ? '#e2e8f0' : 'linear-gradient(135deg, #f7a938 0%, #f0641c 100%)',
                    fontSize: 12,
                    fontWeight: 700,
                    color: currentPage >= totalPages ? '#cbd5e0' : '#fff',
                    cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                    boxShadow: currentPage >= totalPages ? 'none' : '0 4px 8px rgba(240, 100, 28, 0.15)',
                    transition: 'all 0.2s'
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
      )}
    </>
  )
}

function SkeletonGrid({ isMobile = false }) {
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="skeleton-3d-shimmer" style={{ height: 48, borderRadius: 16 }} />
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '260px 1fr', gap: 20 }}>
        <div className="skeleton-3d-card skeleton-3d-shimmer" style={{ height: 520, borderRadius: 16 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
          {Array.from({ length: 6 }).map((_, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: index * 0.05 }}
              className="skeleton-3d-card"
            >
              <div className="skeleton-3d-shimmer" style={{ height: 180, borderRadius: 0 }} />
              <div style={{ padding: 16, display: 'grid', gap: 10 }}>
                <div className="skeleton-3d-shimmer" style={{ height: 12, width: '60%', borderRadius: 6 }} />
                <div className="skeleton-3d-shimmer" style={{ height: 18, width: '80%', borderRadius: 6 }} />
                <div className="skeleton-3d-shimmer" style={{ height: 12, width: '100%', borderRadius: 6 }} />
                <div style={{ height: 1, background: '#f1f5f9' }} />
                <div className="skeleton-3d-shimmer" style={{ height: 16, width: '70%', borderRadius: 6 }} />
                <div className="skeleton-3d-shimmer" style={{ height: 40, width: '100%', borderRadius: 10 }} />
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}
