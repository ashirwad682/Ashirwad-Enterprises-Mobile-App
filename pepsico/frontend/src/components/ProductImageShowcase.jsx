import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { getAuthenticProductImage, AUTHENTIC_DATABASE_PRODUCTS } from '../data/productImages'
import { fetchProducts } from '../api/client'
import { supabase } from '../lib/supabaseClient'

const rawBase = (import.meta.env.VITE_API_BASE || '').trim()
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

/**
 * Fisher-Yates shuffle to randomize an array
 */
function shuffleArray(array) {
  const arr = [...array]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function getInitialShowcaseProducts() {
  if (!Array.isArray(AUTHENTIC_DATABASE_PRODUCTS)) return []
  return AUTHENTIC_DATABASE_PRODUCTS
    .filter((p) => {
      const stock = Number(p.stock ?? 0)
      const hasImg = Boolean(p.image || p.image_url)
      return stock > 0 && hasImg
    })
    .map((p) => ({
      ...p,
      resolvedImage: getAuthenticProductImage(p.name, p.image || p.image_url)
    }))
    .filter((p) => Boolean(p.resolvedImage))
}

/**
 * ProductImageShowcase
 * Premium Landing Page Section displaying ONLY authentic product images
 * with automated randomized rotation, 3D gallery stage transitions,
 * and context-aware authentication navigation.
 */
export default function ProductImageShowcase({ isMobile, authState, productsList }) {
  const navigate = useNavigate()
  const [products, setProducts] = useState(() => {
    const initial = getInitialShowcaseProducts()
    return initial.length > 0 ? shuffleArray(initial) : []
  })
  const [loading, setLoading] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isHovered, setIsHovered] = useState(false)
  const timerRef = useRef(null)

  // 1. Process or fetch products from database, filter active in-stock items with authentic images, and randomize
  useEffect(() => {
    let isMounted = true

    function processProducts(data) {
      if (Array.isArray(data) && data.length > 0) {
        const validProducts = data
          .filter((p) => {
            const stock = Number(p.stock ?? 0)
            const hasImg = Boolean(p.image || p.image_url)
            return stock > 0 && hasImg
          })
          .map((p) => {
            const authenticImg = getAuthenticProductImage(p.name, p.image || p.image_url)
            return {
              ...p,
              resolvedImage: authenticImg
            }
          })
          .filter((p) => Boolean(p.resolvedImage))

        if (isMounted && validProducts.length > 0) {
          const randomized = shuffleArray(validProducts)
          setProducts(randomized)
          setCurrentIndex(0)
        }
      }
    }

    if (productsList && Array.isArray(productsList) && productsList.length > 0) {
      processProducts(productsList)
      return () => { isMounted = false }
    }

    async function fetchShowcaseProducts() {
      try {
        const data = await fetchProducts()
        if (isMounted) processProducts(data)
      } catch (err) {
        console.error('Error fetching showcase products:', err)
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    fetchShowcaseProducts()
    return () => {
      isMounted = false
    }
  }, [productsList])

  // 2. Automated continuous rotation timer (3.8s interval)
  useEffect(() => {
    if (products.length <= 1) return

    // Auto rotate continuously unless user is actively hovering
    if (!isHovered) {
      timerRef.current = setInterval(() => {
        setCurrentIndex((prev) => (prev + 1) % products.length)
      }, 3800)
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [products.length, isHovered, currentIndex])

  // 3. Click-to-Product Navigation Handler
  const handleProductClick = async (product) => {
    if (!product) return

    try {
      // Check if user is logged in
      const userProfile = localStorage.getItem('user_profile')
      let loggedIn = Boolean(userProfile) || Boolean(authState?.isLoggedIn)

      if (!loggedIn) {
        const { data: { session } } = await supabase.auth.getSession()
        if (session?.user) {
          loggedIn = true
        }
      }

      const targetPath = `/dashboard/products?search=${encodeURIComponent(product.name)}&id=${encodeURIComponent(product.id)}`

      if (loggedIn) {
        // Redirect directly to exact product's details page inside User Dashboard
        navigate(targetPath)
      } else {
        // If not logged in, follow existing authentication behavior (redirect to login)
        navigate('/login', { state: { from: targetPath } })
      }
    } catch (err) {
      console.warn('Navigation error in showcase:', err)
      navigate('/login')
    }
  }

  // Pre-calculate current and adjacent items for 3D stage depth
  const currentProduct = products[currentIndex]
  const prevProduct = products[(currentIndex - 1 + products.length) % products.length]
  const nextProduct = products[(currentIndex + 1) % products.length]

  if (products.length === 0) {
    return (
      <section
        style={{
          position: 'relative',
          width: '100%',
          minHeight: isMobile ? 380 : 490,
          contain: 'strict'
        }}
        aria-label="Product Image Showcase Loading"
      />
    )
  }

  return (
    <section
      style={{
        position: 'relative',
        width: '100%',
        minHeight: isMobile ? 380 : 490,
        contain: 'layout',
        padding: isMobile ? '36px 16px 44px' : '56px 24px 68px',
        overflow: 'hidden',
        background: 'linear-gradient(180deg, rgba(253, 248, 240, 0.6) 0%, rgba(255, 255, 255, 0.95) 50%, rgba(248, 250, 252, 0.7) 100%)',
        userSelect: 'none'
      }}
      aria-label="Product Image Showcase"
    >
      <style>{`
        @keyframes showcaseFloat {
          0%, 100% {
            transform: translateY(0px) rotate(0deg);
          }
          50% {
            transform: translateY(-8px) rotate(0.5deg);
          }
        }
        @keyframes showcaseGlowPulse {
          0%, 100% {
            opacity: 0.45;
          }
          50% {
            opacity: 0.85;
          }
        }
        @keyframes pedestalSheen {
          0% {
            transform: translateX(-150%) rotate(25deg);
          }
          35%, 100% {
            transform: translateX(200%) rotate(25deg);
          }
        }
        .showcase-stage-card {
          transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s ease;
        }
        .showcase-stage-card:hover {
          transform: translateY(-6px) scale(1.02);
          box-shadow: 0 25px 60px -10px rgba(234, 88, 12, 0.22), 0 10px 24px rgba(0, 0, 0, 0.06);
        }
      `}</style>

      {/* Ambient background bloom */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          width: isMobile ? 320 : 580,
          height: isMobile ? 320 : 440,
          transform: 'translate(-50%, -50%) translateZ(0)',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(249, 115, 22, 0.12) 0%, rgba(2, 132, 199, 0.06) 45%, transparent 70%)',
          filter: 'blur(50px)',
          animation: 'showcaseGlowPulse 6s ease-in-out infinite',
          pointerEvents: 'none',
          zIndex: 0,
          contain: 'strict',
          willChange: 'opacity'
        }}
      />

      <div
        style={{
          maxWidth: 1200,
          margin: '0 auto',
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center'
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* 3D Gallery Carousel Stage */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            maxWidth: isMobile ? '100%' : 860,
            height: isMobile ? 290 : 390,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            perspective: 1000,
            WebkitPerspective: 1000
          }}
        >
          {/* Left Peripheral Preview Image (Desktop only) */}
          {!isMobile && prevProduct && (
            <div
              onClick={() => handleProductClick(prevProduct)}
              style={{
                position: 'absolute',
                left: 10,
                width: 170,
                height: 230,
                borderRadius: 24,
                background: 'rgba(255, 255, 255, 0.65)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: '1px solid rgba(255, 255, 255, 0.8)',
                boxShadow: '0 12px 30px rgba(15, 23, 42, 0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                cursor: 'pointer',
                opacity: 0.5,
                transform: 'scale(0.85) translateX(-20px) rotateY(14deg)',
                transition: 'all 0.4s ease',
                zIndex: 1
              }}
              title="View Product"
            >
              <img
                src={prevProduct.resolvedImage}
                alt=""
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  filter: 'grayscale(30%) saturate(0.9) drop-shadow(0 8px 12px rgba(0,0,0,0.1))'
                }}
              />
            </div>
          )}

          {/* Centerpiece Hero Product Image (Pure Image Presentation) */}
          <div
            className="showcase-stage-card"
            onClick={() => handleProductClick(currentProduct)}
            style={{
              position: 'relative',
              width: isMobile ? '88%' : 370,
              height: isMobile ? 260 : 340,
              borderRadius: isMobile ? 24 : 32,
              background: 'linear-gradient(145deg, rgba(255, 255, 255, 0.96) 0%, rgba(255, 250, 245, 0.9) 60%, rgba(248, 250, 252, 0.88) 100%)',
              backdropFilter: 'blur(25px) saturate(180%)',
              WebkitBackdropFilter: 'blur(25px) saturate(180%)',
              border: '1.5px solid rgba(254, 215, 170, 0.85)',
              boxShadow: '0 20px 50px -10px rgba(234, 88, 12, 0.16), 0 8px 24px rgba(15, 23, 42, 0.05), inset 0 1px 2px rgba(255, 255, 255, 0.95)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: isMobile ? '20px' : '28px',
              cursor: 'pointer',
              zIndex: 3,
              overflow: 'hidden'
            }}
            title="Click to view product details"
          >
            {/* Top specular accent line */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 3,
                background: 'linear-gradient(90deg, transparent, #ea580c 40%, #f59e0b 60%, transparent)',
                opacity: 0.85
              }}
            />

            {/* Specular sheen beam across pedestal */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                background: 'linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.6) 50%, transparent)',
                transform: 'translateX(-150%) rotate(25deg)',
                animation: 'pedestalSheen 5s ease-in-out infinite',
                pointerEvents: 'none'
              }}
            />

            {/* 3D Floating Product Image Container */}
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                animation: 'showcaseFloat 4.2s ease-in-out infinite'
              }}
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={currentProduct?.id || currentIndex}
                  src={currentProduct?.resolvedImage}
                  alt=""
                  initial={{ opacity: 0, scale: 0.86, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 1.08, y: -8 }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    objectPosition: 'center',
                    filter: 'drop-shadow(0 16px 24px rgba(15, 23, 42, 0.18)) saturate(1.08) contrast(1.04)',
                    display: 'block'
                  }}
                />
              </AnimatePresence>
            </div>

            {/* Dynamic floor reflection / shadow */}
            <div
              style={{
                position: 'absolute',
                bottom: 12,
                left: '50%',
                transform: 'translateX(-50%)',
                width: '65%',
                height: 10,
                borderRadius: '50%',
                background: 'radial-gradient(ellipse, rgba(15, 23, 42, 0.14) 0%, transparent 70%)',
                filter: 'blur(4px)',
                pointerEvents: 'none'
              }}
            />
          </div>

          {/* Right Peripheral Preview Image (Desktop only) */}
          {!isMobile && nextProduct && (
            <div
              onClick={() => handleProductClick(nextProduct)}
              style={{
                position: 'absolute',
                right: 10,
                width: 170,
                height: 230,
                borderRadius: 24,
                background: 'rgba(255, 255, 255, 0.65)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: '1px solid rgba(255, 255, 255, 0.8)',
                boxShadow: '0 12px 30px rgba(15, 23, 42, 0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                cursor: 'pointer',
                opacity: 0.5,
                transform: 'scale(0.85) translateX(20px) rotateY(-14deg)',
                transition: 'all 0.4s ease',
                zIndex: 1
              }}
              title="View Product"
            >
              <img
                src={nextProduct.resolvedImage}
                alt=""
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  filter: 'grayscale(30%) saturate(0.9) drop-shadow(0 8px 12px rgba(0,0,0,0.1))'
                }}
              />
            </div>
          )}
        </div>

        {/* Minimal Navigation Pagination Dots (Images only, no text) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            marginTop: 18,
            zIndex: 2
          }}
        >
          {products.slice(0, Math.min(10, products.length)).map((p, idx) => {
            const isActive = idx === currentIndex % Math.min(10, products.length)
            return (
              <button
                key={p.id || idx}
                onClick={() => setCurrentIndex(idx)}
                type="button"
                style={{
                  width: isActive ? 24 : 8,
                  height: 8,
                  borderRadius: 999,
                  background: isActive
                    ? 'linear-gradient(90deg, #c2410c 0%, #9a3412 100%)'
                    : '#94a3b8',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
                  boxShadow: isActive ? '0 0 8px rgba(154, 52, 18, 0.45)' : 'none'
                }}
                aria-label={`Slide ${idx + 1}`}
              />
            )
          })}
        </div>
      </div>
    </section>
  )
}
