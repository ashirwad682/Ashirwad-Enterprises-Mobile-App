import React, { useEffect, useRef, useState, lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence, useScroll, useTransform } from 'framer-motion'
import BrandVideoLogo from '../components/BrandVideoLogo'
import ProductImageShowcase from '../components/ProductImageShowcase'
import { useMediaQuery } from '../lib/useMediaQuery'
import { parseProductMetadata, deriveBrand, CountdownTimer } from '../lib/productMetadata'
import { useBranding } from '../context/BrandingContext'
import { registerBrandVideo } from '../lib/videoPaletteEngine'
import { prefetchRoute, preloadCriticalRoutes, getPrefetchProps } from '../lib/routePrefetch'
import { AUTHENTIC_DATABASE_PRODUCTS, getAuthenticProductImage } from '../data/productImages'
import { fetchProducts, fetchOffers, fetchPublicStats } from '../api/client'

// Heavy below-the-fold and overlay components lazy-loaded for lightning-fast FCP & LCP
const BiharOperationsMap = lazy(() => import('../components/BiharOperationsMap'))
const AshirwadChatbot = lazy(() => import('../components/AshirwadChatbot'))

const FALLBACK_PALETTE = {
  saffron: { r: 255, g: 103, b: 31 },
  white: { r: 255, g: 255, b: 255 },
  green: { r: 4, g: 106, b: 56 },
  navy: { r: 10, g: 29, b: 83 },
  amber: { r: 249, g: 178, b: 61 }
}

const CLUSTER_TARGETS = {
  saffron: [255, 103, 31],
  white: [255, 255, 255],
  green: [4, 106, 56],
  navy: [10, 29, 83]
}

const rawBase = (import.meta.env.VITE_API_BASE || '').trim();
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001');

export default function Landing() {
  const { distributorTitle, authorizedTitle } = useBranding()
  const heroVideoRef = useRef(null)
  useDynamicPalette(heroVideoRef)
  const isMobile = useMediaQuery('(max-width: 768px)')
  const isTablet = useMediaQuery('(min-width: 769px) and (max-width: 1024px)')

  // Global Scroll Physics Tracking
  const { scrollY } = useScroll()
  const [showScrollTop, setShowScrollTop] = useState(false)
  const [loadChatbot, setLoadChatbot] = useState(false)

  useEffect(() => {
    // Warm up critical navigation routes during browser idle time for instant click transitions
    preloadCriticalRoutes()

    // Load heavy interactive chatbot when CPU is idle, preventing main thread contention during initial paint
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(() => setLoadChatbot(true), { timeout: 2500 })
      return () => window.cancelIdleCallback(handle)
    } else {
      const timer = setTimeout(() => setLoadChatbot(true), 1800)
      return () => clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    return scrollY.on('change', (latest) => {
      setShowScrollTop(latest > 420)
    })
  }, [scrollY])

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = typeof window !== 'undefined' ? localStorage.getItem('user_profile') : null
      return stored ? JSON.parse(stored) : null
    } catch (_) {
      return null
    }
  })

  const [authState, setAuthState] = useState(() => {
    try {
      const stored = typeof window !== 'undefined' ? localStorage.getItem('user_profile') : null
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed?.id) {
          return {
            isLoggedIn: true,
            link: '/dashboard',
            label: 'Go to Dashboard'
          }
        }
      }
    } catch (_) {}
    return {
      isLoggedIn: false,
      link: '/register',
      label: 'Get Started'
    }
  })

  const [upcomingProducts, setUpcomingProducts] = useState(() => {
    if (!Array.isArray(AUTHENTIC_DATABASE_PRODUCTS)) return []
    return AUTHENTIC_DATABASE_PRODUCTS
      .filter(p => {
        const meta = parseProductMetadata(p.description)
        return meta.status === 'coming_soon'
      })
      .map(p => ({
        ...p,
        image_url: p.image_url || p.image || getAuthenticProductImage(p.name, p.image || p.image_url)
      }))
  })
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [offersCount, setOffersCount] = useState(0)
  const [allProducts, setAllProducts] = useState(null)

  useEffect(() => {
    let isMounted = true
    const fetchUpcoming = async () => {
      try {
        const data = await fetchProducts()
        if (isMounted && Array.isArray(data)) {
          setAllProducts(data)
          const comingSoon = data.filter(p => {
            const meta = parseProductMetadata(p.description)
            return meta.status === 'coming_soon'
          })
          if (comingSoon.length > 0) {
            setUpcomingProducts(comingSoon)
          }
        }
      } catch (err) {
        console.error('Error fetching upcoming products:', err)
      } finally {
        if (isMounted) setLoadingProducts(false)
      }
    }
    const fetchOffersCount = async () => {
      try {
        const data = await fetchOffers()
        if (isMounted) {
          setOffersCount(Array.isArray(data) ? data.length : 0)
        }
      } catch (err) {
        console.error('Error fetching offers:', err)
      }
    }
    fetchUpcoming()
    fetchOffersCount()
    return () => { isMounted = false }
  }, [])

  const handleNotifyMe = async (productId) => {
    try {
      const userProfileStr = localStorage.getItem('user_profile')
      let userId = null
      if (userProfileStr) {
        const profile = JSON.parse(userProfileStr)
        userId = profile.id
      }

      if (!userId) {
        alert('🔔 Please register or log in first to receive notifications!')
        window.location.href = '/login'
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

      alert('🔔 Perfect! We will notify you as soon as this product becomes available!')
    } catch (err) {
      alert(`Error subscribing: ${err.message}`)
    }
  }

  useEffect(() => {
    let mounted = true
    import('../lib/supabaseClient').then(({ supabase }) => {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!mounted) return
        const stored = typeof window !== 'undefined' ? localStorage.getItem('user_profile') : null
        const profile = stored ? JSON.parse(stored) : null
        if (session?.user) {
          setCurrentUser(profile || session.user)
          setAuthState({
            isLoggedIn: true,
            link: '/dashboard',
            label: 'Go to Dashboard'
          })
        } else if (!stored) {
          setCurrentUser(null)
          setAuthState({
            isLoggedIn: false,
            link: '/register',
            label: 'Get Started'
          })
        } else {
          setCurrentUser(profile)
        }
      })

      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!mounted) return
        const stored = typeof window !== 'undefined' ? localStorage.getItem('user_profile') : null
        const profile = stored ? JSON.parse(stored) : null
        if (session?.user) {
          setCurrentUser(profile || session.user)
          setAuthState({
            isLoggedIn: true,
            link: '/dashboard',
            label: 'Go to Dashboard'
          })
        } else if (!stored) {
          setCurrentUser(null)
          setAuthState({
            isLoggedIn: false,
            link: '/register',
            label: 'Get Started'
          })
        }
      })

      return () => {
        subscription?.unsubscribe()
      }
    })

    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    const style = document.createElement('style')
    style.innerHTML = `
      @keyframes floatEffect {
        0%, 100% { transform: translateY(0px) rotate(0deg); }
        50% { transform: translateY(-16px) rotate(1deg); }
      }
      @keyframes slowGlow {
        0%, 100% { opacity: 0.5; filter: blur(40px); }
        50% { opacity: 0.85; filter: blur(55px); }
      }
      @keyframes marquee {
        0% { transform: translateX(0%); }
        100% { transform: translateX(-50%); }
      }
      @keyframes mapDash {
        to { stroke-dashoffset: -40; }
      }
      @keyframes neonPulse {
        0%, 100% { transform: scale(1); box-shadow: 0 0 10px rgba(255,103,31,0.4); }
        50% { transform: scale(1.2); box-shadow: 0 0 25px rgba(255,103,31,0.7); }
      }
      @keyframes heroSculptureFloat {
        0%, 100% {
          transform: perspective(1200px) rotateX(0deg) rotateY(0deg) rotateZ(0deg);
        }
        25% {
          transform: perspective(1200px) rotateX(3deg) rotateY(3.5deg) rotateZ(0.8deg);
        }
        50% {
          transform: perspective(1200px) rotateX(0deg) rotateY(-3.5deg) rotateZ(-0.8deg);
        }
        75% {
          transform: perspective(1200px) rotateX(-3deg) rotateY(2deg) rotateZ(0.5deg);
        }
      }
      .hero-sculpture-3d {
        animation: heroSculptureFloat 12s ease-in-out infinite;
        transform-style: preserve-3d;
        will-change: transform;
      }
      .glowing-bg-circle {
        animation: slowGlow 8s infinite ease-in-out;
      }
      .premium-hero-card {
        background: rgba(255, 255, 255, 0.02);
        backdrop-filter: blur(25px);
        -webkit-backdrop-filter: blur(25px);
        border: 1px solid rgba(255, 255, 255, 0.1);
        box-shadow: 0 40px 90px rgba(0, 0, 0, 0.35);
      }
      .premium-glass-card {
        background: rgba(255, 255, 255, 0.72);
        backdrop-filter: blur(24px);
        -webkit-backdrop-filter: blur(24px);
        border: 1px solid rgba(255, 255, 255, 0.5);
        box-shadow: 0 15px 40px rgba(10, 29, 83, 0.02);
        transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .ticker-container {
        overflow: hidden;
        white-space: nowrap;
        display: flex;
        align-items: center;
        background: rgba(255, 103, 31, 0.05);
        border-top: 1px solid rgba(255, 103, 31, 0.12);
        border-bottom: 1px solid rgba(255, 103, 31, 0.12);
        padding: 14px 0;
        height: 48px;
        box-sizing: border-box;
        contain: layout;
      }
      .ticker-track {
        display: flex;
        animation: marquee 28s linear infinite;
        width: max-content;
      }
      .ticker-item {
        padding: 0 35px;
        font-weight: 800;
        font-size: 13px;
        letter-spacing: 0.7px;
        text-transform: uppercase;
        color: var(--brand-navy);
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .float-anim {
        animation: floatEffect 8s infinite ease-in-out;
      }
      .glow-bezel-frame {
        border: 8px solid rgba(255,255,255,0.06);
        box-shadow: 0 0 0 1px rgba(255,255,255,0.15), 0 30px 80px rgba(0,0,0,0.3);
        background: rgba(255,255,255,0.03);
      }
      .glow-node {
        animation: neonPulse 2s infinite ease-in-out;
      }
    `
    document.head.appendChild(style)
    return () => document.head.removeChild(style)
  }, [])

  return (
    <div style={{ position: 'relative', background: 'var(--bg-page)', overflowX: 'hidden' }}>
      {/* Interactive Floating Quick Scroll-to-Top Indicator */}
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            initial={{ opacity: 0, y: 24, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.85 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            whileHover={{ scale: 1.08, y: -2, boxShadow: '0 14px 30px rgba(255, 103, 31, 0.35)' }}
            whileTap={{ scale: 0.95 }}
            aria-label="Scroll to top"
            style={{
              position: 'fixed',
              bottom: isMobile ? 84 : 94,
              right: isMobile ? 16 : 28,
              zIndex: 999,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 18px',
              borderRadius: 999,
              background: 'rgba(10, 29, 83, 0.88)',
              color: '#ffffff',
              border: '1.5px solid rgba(255, 103, 31, 0.45)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              boxShadow: '0 10px 30px rgba(10, 29, 83, 0.32), inset 0 1px 1px rgba(255, 255, 255, 0.25)',
              cursor: 'pointer',
              fontSize: 12.5,
              fontWeight: 800,
              letterSpacing: '0.4px',
              textTransform: 'uppercase'
            }}
          >
            <span style={{ fontSize: 14 }}>↑</span>
            <span>Top</span>
          </motion.button>
        )}
      </AnimatePresence>
      
      {/* 1. HERO SECTION (With dynamic anti-gravity particles field) */}
      <Hero videoRef={heroVideoRef} isMobile={isMobile} isTablet={isTablet} authState={authState} />

      {/* 2. TICKER RIBBON */}
      <LiveAnnouncementTicker isMobile={isMobile} upcomingCount={upcomingProducts.length} offersCount={offersCount} />

      {/* 2.5 PRODUCT IMAGE SHOWCASE (Pure Product Images 3D Rotating Gallery) */}
      <ProductImageShowcase isMobile={isMobile} authState={authState} productsList={allProducts} />

      {/* 3. UPCOMING PRODUCTS SECTION (With 3D Tilt Cards & layout filtering) */}
      <UpcomingProductsSection
        isMobile={isMobile}
        products={upcomingProducts}
        onSelectProduct={setSelectedProduct}
        onNotify={handleNotifyMe}
      />

      {/* 4. KEY B2B METRICS SHOWCASE */}
      <StatsShowcase isMobile={isMobile} />

      {/* 5. 3D ROUTE MAP & PIPELINE INTEL (Bihar map route tracker) */}
      <RouteIntelligenceSection isMobile={isMobile} />

      {/* 6. SERVICES & TECHNOLOGY INVENTORY */}
      <ServicesSection isMobile={isMobile} />

      {/* 7. HERITAGE & STORY PROFILE */}
      <AboutSection isMobile={isMobile} />

      {/* 8. WHY RETAILERS TRUST US */}
      <WhyChooseSection isMobile={isMobile} />

      {/* 9. BRAND STORY NARRATIVE */}
      <BrandStorySection isMobile={isMobile} />
      
      {/* 10. PARTNER CTA & FOOTER */}
      <CallToActionSection isMobile={isMobile} />

      {/* Upcoming Product Details Modal */}
      {selectedProduct && (() => {
        const meta = parseProductMetadata(selectedProduct.description)
        const brand = deriveBrand(selectedProduct.name)
        const hasLaunchDate = Boolean(meta.expected_launch_date)
        
        return (
          <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', background: 'rgba(10, 20, 45, 0.6)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: isMobile ? 10 : 16
          }} onClick={() => setSelectedProduct(null)}>
            <div style={{
              background: '#fff',
              borderRadius: 32,
              maxWidth: isMobile ? 360 : 440,
              width: '100%',
              maxHeight: '85vh',
              boxShadow: '0 30px 70px rgba(15, 23, 42, 0.3)',
              border: '1px solid #ebd2aa',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }} onClick={e => e.stopPropagation()}>
              
              {/* Close Button */}
              <div style={{ position: 'absolute', top: 14, right: 14, zIndex: 10 }}>
                <button
                  onClick={() => setSelectedProduct(null)}
                  style={{
                    background: 'rgba(255, 255, 255, 0.95)',
                    border: '1.5px solid #94a3b8',
                    borderRadius: '50%',
                    width: 34,
                    height: 34,
                    fontSize: 22,
                    color: '#1e293b',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                    transition: 'all 0.2s'
                  }}
                >
                  &times;
                </button>
              </div>

              {/* Scrollable Content Container */}
              <div style={{ overflowY: 'auto', padding: isMobile ? '20px' : '28px', width: '100%', height: '100%' }}>
                {/* Banner / Main Image */}
                <div style={{ width: '100%', height: isMobile ? 180 : 220, borderRadius: 20, marginBottom: 20, background: 'linear-gradient(180deg, #ffffff 0%, #f8f6f0 100%)', border: '1px solid #ebd2aa', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {meta.banner_url ? (
                    <img src={meta.banner_url} alt="banner" width="400" height="220" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : selectedProduct.image_url ? (
                    <img src={selectedProduct.image_url} alt={selectedProduct.name} width="400" height="220" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 12, boxSizing: 'border-box' }} />
                  ) : (
                    <div style={{ width: 100, height: 100, borderRadius: '50%', background: '#e2e8f0', color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 30 }}>
                      {(selectedProduct.name || '?').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>

                {/* Gallery thumbnails */}
                {meta.gallery && meta.gallery.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, overflowX: 'auto', marginBottom: 16, paddingBottom: 4 }}>
                    {meta.gallery.map((img, idx) => (
                      <img
                        key={idx}
                        src={img}
                        alt="gallery thumbnail"
                        width="60"
                        height="45"
                        loading="lazy"
                        decoding="async"
                        style={{ width: 60, height: 45, objectFit: 'cover', borderRadius: 8, border: '1px solid #ebd2aa', cursor: 'pointer' }}
                      />
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ background: '#f1f5f9', color: '#334155', fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 6 }}>{brand}</span>
                  <span style={{ fontSize: 10, color: '#94a3b8' }}>•</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'capitalize' }}>{selectedProduct.category}</span>
                </div>

                <h2 style={{ margin: 0, fontSize: isMobile ? 20 : 22, fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>{selectedProduct.name}</h2>
                
                <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.6, margin: '12px 0 16px' }}>
                  {meta.description || 'Preview features and launch date details.'}
                </div>

                {meta.features && meta.features.length > 0 && (
                  <div style={{ borderTop: '1px solid #ebd2aa', paddingTop: 10, marginBottom: 14 }}>
                    <h3 style={{ margin: '0 0 6px 0', fontSize: 11, fontWeight: 800, color: '#9a3412', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Key Highlights</h3>
                    <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: '#334155', display: 'grid', gap: 3 }}>
                      {meta.features.map((f, i) => (
                        <li key={i} style={{ lineHeight: 1.4 }}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {meta.specifications && Object.keys(meta.specifications).length > 0 && (
                  <div style={{ borderTop: '1px solid #ebd2aa', paddingTop: 10, marginBottom: 14 }}>
                    <h3 style={{ margin: '0 0 6px 0', fontSize: 11, fontWeight: 800, color: '#9a3412', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Specifications</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, background: '#fdfbf7', padding: 10, borderRadius: 10, border: '1px solid #ebd2aa' }}>
                      {Object.entries(meta.specifications).map(([k, v]) => (
                        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f5ebd6', paddingBottom: 2, fontSize: 11 }}>
                          <span style={{ color: '#475569' }}>{k}</span>
                          <span style={{ fontWeight: 700, color: '#1e293b' }}>{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Coming Soon Alert Card */}
                <div style={{ display: 'grid', gap: 10, background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 16, padding: 16, textAlign: 'center' }}>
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
              </div>
            </div>
          </div>
        )
      })()}

      {/* Official AI Assistant Chatbot with Guest OTP and Authenticated access (Deferred for instantaneous LCP) */}
      {loadChatbot && (
        <Suspense fallback={null}>
          <AshirwadChatbot user={currentUser} canOrder={Boolean(currentUser)} />
        </Suspense>
      )}
    </div>
  )
}

const TiltCard = React.forwardRef(({ children, className, style, ...props }, ref) => {
  const [coords, setCoords] = useState({ rX: 0, rY: 0, glowX: 50, glowY: 50 });
  const handleMouseMove = (e) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const xc = rect.width / 2;
    const yc = rect.height / 2;
    const rX = ((yc - y) / yc) * 8; 
    const rY = ((x - xc) / xc) * 8;
    const glowX = (x / rect.width) * 100;
    const glowY = (y / rect.height) * 100;
    setCoords({ rX, rY, glowX, glowY });
  };
  const handleMouseLeave = () => {
    setCoords({ rX: 0, rY: 0, glowX: 50, glowY: 50 });
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        position: 'relative',
        contain: 'layout paint',
        transform: `perspective(1000px) rotateX(${coords.rX}deg) rotateY(${coords.rY}deg)`,
        transition: 'transform 0.15s ease-out, box-shadow 0.15s ease-out',
        ...style
      }}
      className={className}
      {...props}
    >
      <div style={{
        position: 'absolute',
        inset: 0,
        borderRadius: 'inherit',
        background: `radial-gradient(circle at ${coords.glowX}% ${coords.glowY}%, rgba(255,255,255,0.15) 0%, transparent 60%)`,
        pointerEvents: 'none',
        zIndex: 5
      }} />
      {children}
    </motion.div>
  );
});
TiltCard.displayName = 'TiltCard';

function Hero({ videoRef, isMobile, isTablet, authState }) {
  const { authorizedTitle } = useBranding()
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const handleHeroMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setMousePos({ x, y });
  };

  const handleHeroMouseLeave = () => {
    setMousePos({ x: 0, y: 0 });
  };

  return (
    <section 
      onMouseMove={handleHeroMouseMove}
      onMouseLeave={handleHeroMouseLeave}
      style={{
        position: 'relative',
        padding: isMobile ? '96px 16px 36px' : isTablet ? '104px 20px 44px' : '120px 24px 60px',
        background: 'var(--brand-gradient-night)',
        color: 'var(--brand-white)',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        minHeight: isMobile ? 'auto' : '85vh'
      }}
    >

      {/* Perspective grids */}
      <div style={{
        position: 'absolute',
        inset: 0,
        opacity: 0.08,
        backgroundImage: 'linear-gradient(rgba(255,255,255,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.15) 1px, transparent 1px)',
        backgroundSize: '40px 40px',
        transform: `perspective(800px) rotateX(60deg) translateY(${mousePos.y * -30}px) translateX(${mousePos.x * -30}px)`,
        transformOrigin: 'top center',
        transition: 'transform 0.25s ease-out',
        zIndex: 0
      }} />

      <div className="glowing-bg-circle" style={{ position: 'absolute', top: '-10%', left: '-10%', width: '40vw', height: '40vw', borderRadius: '50%', background: 'radial-gradient(circle, rgba(255, 103, 31, 0.25), transparent 70%)', filter: 'blur(35px)', zIndex: 0 }} />
      <div className="glowing-bg-circle" style={{ position: 'absolute', bottom: '-10%', right: '-10%', width: '40vw', height: '40vw', borderRadius: '50%', background: 'radial-gradient(circle, rgba(4, 106, 56, 0.25), transparent 70%)', filter: 'blur(35px)', animationDelay: '2s', zIndex: 0 }} />

      {/* Hero Content Container - Rendered immediately for 0ms Element Render Delay */}
      <div 
        style={{ maxWidth: 840, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: isMobile ? 18 : 32, position: 'relative', zIndex: 1, width: '100%' }}
      >
        {/* LOGO BLOCK WITH BADGES (World-Class 8D preserve-3d floating sculpture - Zero render delay for LCP) */}
        <div 
          className="hero-sculpture-3d"
          style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center', 
            gap: isMobile ? 10 : 16,
            transformStyle: isMobile ? 'flat' : 'preserve-3d',
            transform: isMobile ? 'none' : `perspective(1200px) rotateX(${mousePos.y * -20}deg) rotateY(${mousePos.x * 20}deg)`,
            transition: 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
          }}
        >
          {/* Top Badge: Floating medium depth */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 20px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(8px)', fontSize: 13, fontWeight: 700, color: '#ffb088', letterSpacing: '0.5px', transform: isMobile ? 'none' : 'translateZ(35px)', transformStyle: isMobile ? 'flat' : 'preserve-3d' }}>
            Ashirwad Enterprises
          </div>

          {/* Central Logo Bezel: Dynamic Brand Video Logo across all devices */}
          {/* Central Logo Bezel: Unified Brand Video Logo across all devices */}
          <BrandVideoLogo
            variant="hero"
            isMobile={isMobile}
            isTablet={isTablet}
            ref={videoRef}
          />

          {/* Bottom Badge: Floating medium depth */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 20px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(8px)', fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '0.5px', transform: isMobile ? 'none' : 'translateZ(35px)', transformStyle: isMobile ? 'flat' : 'preserve-3d' }}>
            {authorizedTitle}
          </div>
        </div>

        {/* CONTENT & LINKS BLOCK */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center', 
            gap: 20
          }}
        >
          <motion.h1 style={{ fontSize: isMobile ? '2.2rem' : '3.6rem', lineHeight: 1.15, fontWeight: 900, letterSpacing: '-0.02em', margin: 0 }}>
            Next-Generation <br/>
            <span style={{ color: '#fed7aa', background: 'linear-gradient(135deg, var(--brand-saffron) 0%, var(--brand-amber) 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>B2B Route Logistics</span>
          </motion.h1>

          <motion.p style={{ fontSize: isMobile ? 15 : 18, color: 'rgba(255,255,255,0.85)', lineHeight: 1.6, margin: 0, maxWidth: 640 }}>
            Empowering regional retailers with automatic slab calculations, attendance route logs, and digital supply predictability.
          </motion.p>

          <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: 16, width: isMobile ? '100%' : 'auto', justifyContent: 'center', marginTop: 12 }}>
            {authState?.isLoggedIn ? (
              <Link 
                to="/dashboard" 
                {...getPrefetchProps('/dashboard')}
                style={{ 
                  padding: '16px 36px', 
                  borderRadius: 14, 
                  fontSize: 16, 
                  fontWeight: 800, 
                  background: 'linear-gradient(135deg, var(--brand-saffron) 0%, var(--brand-amber) 100%)', 
                  color: '#fff', 
                  textAlign: 'center', 
                  textDecoration: 'none', 
                  boxShadow: '0 20px 40px rgba(240, 100, 28, 0.25)', 
                  transition: 'all 0.3s',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link 
                  to="/login" 
                  {...getPrefetchProps('/login')}
                  style={{ 
                    padding: '16px 36px', 
                    borderRadius: 14, 
                    fontSize: 16, 
                    fontWeight: 800, 
                    background: 'linear-gradient(135deg, var(--brand-saffron) 0%, var(--brand-amber) 100%)', 
                    color: '#fff', 
                    textAlign: 'center', 
                    textDecoration: 'none', 
                    boxShadow: '0 20px 40px rgba(240, 100, 28, 0.25)', 
                    transition: 'all 0.3s',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  Login
                </Link>
                <Link 
                  to="/register" 
                  {...getPrefetchProps('/register')}
                  style={{ 
                    padding: '14px 32px', 
                    borderRadius: 14, 
                    fontSize: 16, 
                    fontWeight: 700, 
                    color: '#fff', 
                    border: '1.5px solid rgba(255,255,255,0.4)', 
                    background: 'rgba(255,255,255,0.12)', 
                    backdropFilter: 'blur(10px)', 
                    textAlign: 'center', 
                    textDecoration: 'none', 
                    transition: 'all 0.3s',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  Get Started
                </Link>
              </>
            )}
            <a href="#upcoming" style={{ padding: '14px 32px', borderRadius: 14, fontSize: 16, fontWeight: 700, color: '#fff', border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(10px)', textAlign: 'center', textDecoration: 'none', transition: 'all 0.3s', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              Browse Upcoming
            </a>
          </div>
        </motion.div>
      </div>
    </section>
  )
}

function LiveAnnouncementTicker({ isMobile, upcomingCount, offersCount }) {
  const items = [
    `✨ ${offersCount > 0 ? `${offersCount} ` : ''}Exclusive wholesale offers applied dynamically`,
    `🚀 ${upcomingCount || 0} upcoming launches scheduled this month`,
    '🔒 Verified route handovers & secure OTP checks',
    '⚡ Slab pricing discounts integrated directly'
  ]

  return (
    <div className="ticker-container">
      <div className="ticker-track">
        {[...items, ...items].map((text, idx) => (
          <div key={idx} className="ticker-item">
            {text}
          </div>
        ))}
      </div>
    </div>
  )
}

function UpcomingProductsSection({ isMobile, products, onSelectProduct, onNotify }) {
  const [activeCategory, setActiveCategory] = useState('all')
  if (products.length === 0) {
    return (
      <section
        id="upcoming"
        style={{
          background: '#fdfbf7',
          padding: isMobile ? '60px 16px' : '90px 24px',
          borderBottom: '1px solid #ebd2aa',
          minHeight: isMobile ? 520 : 580,
          contain: 'layout'
        }}
      />
    )
  }

  const categories = ['all', ...new Set(products.map(p => p.category?.toLowerCase()).filter(Boolean))]
  const filteredProducts = activeCategory === 'all'
    ? products
    : products.filter(p => p.category?.toLowerCase() === activeCategory)

  return (
    <section id="upcoming" style={{ background: '#fdfbf7', padding: isMobile ? '60px 16px' : '90px 24px', borderBottom: '1px solid #ebd2aa', minHeight: isMobile ? 520 : 580, contain: 'layout' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <motion.div
          initial={{ opacity: 0, y: 36 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          style={{ textAlign: 'center', marginBottom: 36 }}
        >
          <motion.span
            initial={{ opacity: 0, scale: 0.85 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
            style={{ display: 'inline-block', padding: '6px 14px', borderRadius: 999, background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: 12, fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', marginBottom: 12 }}
          >
            Coming Soon
          </motion.span>
          <h2 style={{ fontSize: isMobile ? '2rem' : '2.5rem', fontWeight: 900, color: '#0f172a', margin: '0 0 12px 0' }}>Upcoming Launches</h2>
          <p style={{ fontSize: 16, color: '#475569', maxWidth: 600, margin: '0 auto', lineHeight: 1.6 }}>
            Subscribe to notifications for newly scheduled PepsiCo assortments. Click any product card for expectations and dynamic countdowns.
          </p>
        </motion.div>

        {/* Categories Tab Navigation */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.18 }}
          style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 40, flexWrap: 'wrap' }}
        >
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              style={{
                padding: '8px 18px',
                borderRadius: 999,
                border: activeCategory === cat ? '1px solid #9a3412' : '1px solid #cbd5e1',
                background: activeCategory === cat ? 'linear-gradient(135deg, #c2410c 0%, #9a3412 100%)' : '#fff',
                color: activeCategory === cat ? '#fff' : '#334155',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                textTransform: 'uppercase',
                boxShadow: activeCategory === cat ? '0 8px 16px rgba(154,52,18,0.2)' : 'none',
                transition: 'all 0.3s'
              }}
            >
              {cat}
            </button>
          ))}
        </motion.div>

        {/* Animated Products List with 3D Tilt Cards */}
        <div 
          style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', 
            gap: 28,
            minHeight: isMobile ? 380 : 440
          }}
        >
          <AnimatePresence>
            {filteredProducts.map(p => {
              const meta = parseProductMetadata(p.description)
              const brand = deriveBrand(p.name)
              const hasLaunchDate = Boolean(meta.expected_launch_date)

              return (
                <TiltCard
                  key={p.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  onClick={() => onSelectProduct(p)}
                  style={{
                    background: '#fff',
                    border: '1px solid #ebd2aa',
                    borderRadius: 24,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: '0 4px 12px rgba(57, 44, 27, 0.03)'
                  }}
                >
                  <div style={{ position: 'absolute', top: 16, left: 16, zIndex: 2, background: '#1d4ed8', color: '#fff', fontSize: 10, fontWeight: 800, padding: '4px 10px', borderRadius: 999 }}>
                    🚀 Launching Soon
                  </div>

                  {hasLaunchDate && (
                    <div style={{ position: 'absolute', top: 16, right: 16, zIndex: 2, background: 'rgba(255,255,255,0.95)', border: '1px solid #ebd2aa', color: '#1e293b', fontSize: 10, fontWeight: 700, padding: '4px 10px', borderRadius: 8 }}>
                      Launch: {new Date(meta.expected_launch_date).toLocaleDateString('en-IN')}
                    </div>
                  )}

                  <div style={{ height: 220, background: '#fdfbf7', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                    {p.image_url ? (
                      <img 
                        src={p.image_url} 
                        alt={p.name} 
                        width="240" 
                        height="200" 
                        loading="lazy" 
                        decoding="async"
                        style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain', filter: 'drop-shadow(0 10px 10px rgba(15, 23, 42, 0.08))' }} 
                      />
                    ) : (
                      <span style={{ fontSize: 48 }}>🥤</span>
                    )}
                  </div>

                  <div style={{ padding: 20, display: 'flex', flexDirection: 'column', flex: 1, gap: 10 }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span style={{ background: '#f1f5f9', color: '#334155', fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 6 }}>{brand}</span>
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>•</span>
                      <span style={{ color: '#475569', fontSize: 11, fontWeight: 600 }}>{p.category}</span>
                    </div>

                    <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: 0 }}>{p.name}</h3>
                    <p style={{ fontSize: 13, color: '#475569', margin: 0, lineHeight: 1.5, flex: 1 }}>
                      {meta.description && meta.description.length > 70 ? `${meta.description.slice(0, 67)}…` : meta.description || 'Preview details, gallery and features.'}
                    </p>

                    {hasLaunchDate && (
                      <div style={{ borderTop: '1px solid #f5ebd6', paddingTop: 10 }}>
                        <CountdownTimer targetDate={meta.expected_launch_date} />
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                      <button
                        disabled
                        style={{
                          flex: 1.2,
                          padding: '10px 12px',
                          borderRadius: 12,
                          border: 'none',
                          background: '#f1f5f9',
                          color: '#1e293b',
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: 'not-allowed'
                        }}
                      >
                        Coming Soon
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onNotify(p.id)
                        }}
                        style={{
                          flex: 1,
                          padding: '10px 12px',
                          borderRadius: 12,
                          border: '1px solid #1d4ed8',
                          background: '#fff',
                          color: '#1d4ed8',
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: 'pointer',
                          transition: 'all 0.2s'
                        }}
                      >
                        🔔 Notify
                      </button>
                    </div>
                  </div>
                </TiltCard>
              )
            })}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}

function StatsShowcase({ isMobile }) {
  const [statsData, setStatsData] = useState({
    retailers: '17+',
    routes: '20+',
    accuracy: '100%',
    support: '24/7',
    loading: false
  })

  useEffect(() => {
    let isMounted = true
    const fetchStats = async () => {
      try {
        const data = await fetchPublicStats()
        if (isMounted && data && data.success) {
          setStatsData({
            retailers: data.retailersDisplay || (data.retailersCount ? `${data.retailersCount}+` : '17+'),
            routes: data.routesDisplay || (data.activeRoutesCount ? `${data.activeRoutesCount}+` : '20+'),
            accuracy: data.accuracyDisplay || data.deliveryAccuracy || '100%',
            support: data.coverageDisplay || '24/7',
            loading: false
          })
        }
      } catch (err) {
        console.error('Error fetching live operational statistics from DB:', err)
      }
    }
    fetchStats()
    return () => { isMounted = false }
  }, [])

  const stats = [
    { value: statsData.retailers, label: 'Retailers Served', icon: '🏪', color: '#c2410c' },
    { value: statsData.routes, label: 'Active Routes', icon: '🛣️', color: '#047857' },
    { value: statsData.accuracy, label: 'Delivery Accuracy', icon: '🎯', color: '#1d4ed8' },
    { value: statsData.support, label: 'Support Coverage', icon: '⚡', color: '#b45309' }
  ]

  return (
    <section style={{ background: '#ffffff', padding: isMobile ? '50px 16px' : '75px 20px', borderBottom: '1px solid #ebd2aa', position: 'relative', overflow: 'hidden', minHeight: isMobile ? 420 : 220, contain: 'layout' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 24 }}>
          {stats.map((s, i) => (
            <TiltCard
              key={i}
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              whileHover={{ y: -6, boxShadow: `0 18px 40px ${s.color}25` }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              style={{
                padding: '30px 24px',
                borderRadius: 24,
                background: 'linear-gradient(145deg, #ffffff 0%, #fdfbf7 100%)',
                border: '1.5px solid #ebd2aa',
                boxShadow: '0 8px 24px rgba(57, 44, 27, 0.04)',
                textAlign: 'center',
                position: 'relative',
                overflow: 'hidden',
                minHeight: 180
              }}
            >
              {/* Top Accent Color Bar */}
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3.5, background: s.color }} />
              <div style={{ width: 54, height: 54, borderRadius: 16, background: `${s.color}14`, color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, margin: '0 auto 16px', boxShadow: `0 8px 18px ${s.color}20` }}>
                {s.icon}
              </div>
              <div
                style={{ fontSize: 36, fontWeight: 900, color: '#0f172a', margin: '0 0 6px 0', letterSpacing: '-0.02em' }}
              >
                {s.value}
              </div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.6px' }}>{s.label}</div>
            </TiltCard>
          ))}
        </div>
      </div>
    </section>
  )
}

function RouteIntelligenceSection({ isMobile }) {
  const { scrollYProgress } = useScroll()
  const orbY1 = useTransform(scrollYProgress, [0.35, 0.65], [-35, 45])
  const orbY2 = useTransform(scrollYProgress, [0.35, 0.65], [35, -45])

  return (
    <section id="route-intelligence" style={{
      background: 'linear-gradient(180deg, #f8fafc 0%, #eff6ff 50%, #f8fafc 100%)',
      color: '#0f172a',
      padding: isMobile ? '60px 16px' : '90px 24px',
      position: 'relative',
      overflow: 'hidden',
      borderBottom: '1px solid rgba(10, 29, 83, 0.08)'
    }}>
      <motion.div style={{ y: orbY1, position: 'absolute', top: '10%', right: '10%', width: '400px', height: '400px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(255, 103, 31, 0.12), transparent 70%)', filter: 'blur(45px)', pointerEvents: 'none' }} />
      <motion.div style={{ y: orbY2, position: 'absolute', bottom: '10%', left: '5%', width: '350px', height: '350px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(0, 75, 147, 0.12), transparent 70%)', filter: 'blur(45px)', pointerEvents: 'none' }} />
      
      <div style={{ maxWidth: 1240, margin: '0 auto', position: 'relative', zIndex: 1 }}>
        <motion.div 
          initial={{ opacity: 0, y: 35 }} 
          whileInView={{ opacity: 1, y: 0 }} 
          viewport={{ once: true, amount: 0.25 }} 
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          style={{ textAlign: 'center', maxWidth: 840, margin: '0 auto 40px auto' }}
        >
          <motion.span
            initial={{ opacity: 0, scale: 0.88 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 999, background: 'rgba(154, 52, 18, 0.08)', border: '1px solid rgba(154, 52, 18, 0.22)', fontSize: 12, fontWeight: 800, color: '#9a3412', textTransform: 'uppercase', marginBottom: 16 }}
          >
            <span>🗺️</span> Bihar Operations Map
          </motion.span>
          <h2 style={{ fontSize: isMobile ? '2.1rem' : '3rem', fontWeight: 900, color: '#0f172a', margin: '0 0 16px 0', lineHeight: 1.15, letterSpacing: '-0.02em' }}>
            Real-Time Pipeline Intelligence
          </h2>
          <p style={{ fontSize: isMobile ? 15 : 17, color: '#334155', lineHeight: 1.7, margin: '0 auto' }}>
            Statewide distribution coverage across all 38 districts of Bihar. Operating from our Patna Central Logistics Command Hub with live satellite corridor telemetries, scheduled wholesale dispatches, and geofenced attendance verification.
          </p>
        </motion.div>

        {/* Authentic Interactive Bihar Operations Command Center */}
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.98 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.75, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        >
          <Suspense fallback={
            <div style={{
              minHeight: isMobile ? 320 : 480,
              background: 'linear-gradient(135deg, rgba(255,255,255,0.8) 0%, rgba(248,250,252,0.9) 100%)',
              borderRadius: 24,
              border: '1.5px solid rgba(10, 29, 83, 0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#64748b',
              fontWeight: 600,
              fontSize: 14
            }}>
              Loading Operations Telemetry...
            </div>
          }>
            <BiharOperationsMap isMobile={isMobile} />
          </Suspense>
        </motion.div>
      </div>
    </section>
  )
}

function ServicesSection({ isMobile }) {
  const services = [
    {
      icon: '⚡',
      title: 'Smart Order Placement',
      description: 'Curated assortments launched directly by B2B administrators to partner and retailer client dashboards.'
    },
    {
      icon: '🚛',
      title: 'Fulfilment Intelligence',
      description: 'Attendance validated delivery partners, live OTP confirmation, and route mapping safeguards shipments.'
    },
    {
      icon: '📊',
      title: 'Inventory Command',
      description: 'Centralized product catalogue with automated stock alert states, custom specifications and price management.'
    }
  ]

  return (
    <section id="services" style={{ background: '#ffffff', scrollMarginTop: 90, padding: isMobile ? '60px 16px' : '90px 24px', borderBottom: '1px solid #ebd2aa' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <motion.div
          initial={{ opacity: 0, y: 35 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          style={{ textAlign: 'center', marginBottom: 48 }}
        >
          <motion.span
            initial={{ opacity: 0, scale: 0.88 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
            style={{ display: 'inline-block', padding: '5px 12px', borderRadius: 999, background: 'rgba(4, 106, 56, 0.08)', border: '1px solid rgba(4, 106, 56, 0.25)', fontSize: 11, fontWeight: 800, color: '#046a38', textTransform: 'uppercase', marginBottom: 12 }}
          >
            Capabilities
          </motion.span>
          <h2 style={{ fontSize: isMobile ? '2rem' : '2.5rem', fontWeight: 900, color: '#0f172a', margin: '0 0 12px 0' }}>B2B Logistics Services</h2>
          <p style={{ fontSize: 15, color: '#334155', maxWidth: 580, margin: '0 auto' }}>
            Centralized operations engine built to handle large scale beverage and snack distributions.
          </p>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
          {services.map((s, idx) => (
            <TiltCard 
              key={idx} 
              className="premium-glass-card"
              initial={{ opacity: 0, y: 40, scale: 0.95 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              whileHover={{ y: -8, boxShadow: '0 24px 50px rgba(10, 29, 83, 0.09)' }}
              transition={{ duration: 0.65, delay: idx * 0.12, ease: [0.16, 1, 0.3, 1] }}
              style={{ padding: '32px 28px', borderRadius: 24, display: 'flex', flexDirection: 'column', gap: 16 }}
            >
              <div style={{ width: 56, height: 56, borderRadius: 16, background: 'linear-gradient(135deg, rgba(154,52,18,0.08) 0%, rgba(4,106,56,0.08) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, color: '#9a3412', border: '1px solid rgba(154,52,18,0.2)' }}>
                {s.icon}
              </div>
              <h3 style={{ fontSize: 19, fontWeight: 800, color: '#0f172a', margin: 0 }}>{s.title}</h3>
              <p style={{ fontSize: 14, color: '#334155', margin: 0, lineHeight: 1.7 }}>{s.description}</p>
            </TiltCard>
          ))}
        </div>
      </div>
    </section>
  )
}

function AboutSection({ isMobile }) {
  const { distributorTitle } = useBranding()
  return (
    <section id="about" style={{ background: '#fdfbf7', scrollMarginTop: 90, padding: isMobile ? '60px 16px' : '90px 24px', borderBottom: '1px solid #ebd2aa' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto', display: 'grid', gap: isMobile ? 32 : 56, gridTemplateColumns: isMobile ? '1fr' : '1.1fr 0.9fr', alignItems: 'center' }}>
        <motion.div 
          initial={{ opacity: 0, x: isMobile ? 0 : -35, y: isMobile ? 25 : 0 }} 
          whileInView={{ opacity: 1, x: 0, y: 0 }} 
          viewport={{ once: true, amount: 0.3 }} 
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        >
          <span style={{ display: 'inline-block', padding: '5px 12px', borderRadius: 999, background: '#ffedd5', border: '1px solid #fed7aa', fontSize: 11, fontWeight: 800, color: '#7c2d12', textTransform: 'uppercase', marginBottom: 16 }}>
            Our Heritage
          </span>
          <h2 style={{ fontSize: isMobile ? '2rem' : '2.6rem', fontWeight: 900, color: '#0f172a', margin: '0 0 20px 0', lineHeight: 1.2 }}>
            Ashirwad Enterprises
          </h2>
          <p style={{ fontSize: 16, color: '#334155', lineHeight: 1.8, marginBottom: 18 }}>
            For over two decades, Ashirwad Enterprises has stood as a hallmark of last-mile excellence and supply dependability. As an authorized {distributorTitle.toLowerCase()}, we combine decades-long community partnerships with advanced digital systems to streamline ordering and logistics.
          </p>
          <p style={{ fontSize: 15, color: '#334155', lineHeight: 1.8, marginBottom: 28 }}>
            We support localized retail hubs, quick fulfillment turnarounds, and complete visibility across every billing and stock assignment.
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ padding: '8px 16px', borderRadius: 10, background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: 12, fontWeight: 700, color: '#1e40af' }}>✓ PepsiCo B2B Compliance</span>
            <span style={{ padding: '8px 16px', borderRadius: 10, background: '#ecfdf5', border: '1px solid #a7f3d0', fontSize: 12, fontWeight: 700, color: '#065f46' }}>✓ Verified Partner Fleet</span>
          </div>
        </motion.div>

        <div style={{ display: 'grid', gap: 16 }}>
          {[
            { title: 'Predictable Logistics', desc: 'Real-time route assignments and attendance checks ensure delivery schedules are consistently met.', icon: '🚚' },
            { title: 'Transparent Invoicing', desc: 'Consolidated B2B ledger, automated slab discount application, and GST billing compatibility.', icon: '🧾' },
            { title: 'Regional Footprint', desc: 'Comprehensive coverage of rural and urban routes, serving supermarkets and corner stores alike.', icon: '📍' }
          ].map((item, idx) => (
            <TiltCard 
              key={idx} 
              initial={{ opacity: 0, x: isMobile ? 0 : 35, y: isMobile ? 25 : 0 }}
              whileInView={{ opacity: 1, x: 0, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.65, delay: idx * 0.12, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -4, boxShadow: '0 14px 30px rgba(10, 29, 83, 0.08)' }}
              style={{ display: 'flex', gap: 16, padding: '20px', borderRadius: 18, background: '#fff', border: '1px solid #ebd2aa', boxShadow: '0 4px 12px rgba(57, 44, 27, 0.01)' }}
            >
              <span style={{ fontSize: 24, padding: '8px', borderRadius: 10, background: '#fdfbf7', border: '1px solid #f5ebd6', alignSelf: 'flex-start' }}>{item.icon}</span>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: '0 0 6px 0' }}>{item.title}</h3>
                <p style={{ fontSize: 13, color: '#334155', margin: 0, lineHeight: 1.6 }}>{item.desc}</p>
              </div>
            </TiltCard>
          ))}
        </div>
      </div>
    </section>
  )
}

function WhyChooseSection({ isMobile }) {
  const points = [
    { title: 'Brand Consistency', desc: 'Every touchpoint follows the authorized PepsiCo visual design guidelines.' },
    { title: 'Slab Bulk Discounting', desc: 'Automatic calculation of bulk offers and pricing brackets upon checkout.' },
    { title: 'Attendance Route Protection', desc: 'Strict tracking of active delivery agents ensures secure B2B transaction flows.' }
  ]

  return (
    <section id="why" style={{ background: '#fdfbf7', scrollMarginTop: 90, padding: isMobile ? '60px 16px' : '90px 24px', borderBottom: '1px solid #ebd2aa' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <motion.div 
          initial={{ opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.6 }}
          style={{ textAlign: 'center', marginBottom: 48 }}
        >
          <span style={{ display: 'inline-block', padding: '5px 12px', borderRadius: 999, background: '#ffedd5', border: '1px solid #fed7aa', fontSize: 11, fontWeight: 800, color: '#7c2d12', textTransform: 'uppercase', marginBottom: 12 }}>
            Confidence & Trust
          </span>
          <h2 style={{ fontSize: isMobile ? '2rem' : '2.5rem', fontWeight: 900, color: '#0f172a', margin: '0' }}>Why B2B Retailers Trust Us</h2>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24 }}>
          {points.map((p, idx) => (
            <TiltCard 
              key={idx}
              initial={{ opacity: 0, y: 35, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.6, delay: idx * 0.12, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -6, boxShadow: '0 16px 36px rgba(10, 29, 83, 0.09)' }}
              style={{ padding: '28px 24px', borderRadius: 20, background: '#fff', border: '1px solid #ebd2aa', boxShadow: '0 4px 12px rgba(57, 44, 27, 0.01)' }}
            >
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'linear-gradient(135deg, rgba(154,52,18,0.1) 0%, rgba(180,83,9,0.1) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: '#9a3412', fontWeight: 800, marginBottom: 16 }}>
                0{idx + 1}
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '0 0 10px 0' }}>{p.title}</h3>
              <p style={{ fontSize: 14, color: '#334155', margin: 0, lineHeight: 1.6 }}>{p.desc}</p>
            </TiltCard>
          ))}
        </div>
      </div>
    </section>
  )
}

function BrandStorySection({ isMobile }) {
  return (
    <section id="brand-story" style={{
      background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
      color: '#0f172a',
      padding: isMobile ? '70px 16px' : '100px 24px',
      position: 'relative',
      overflow: 'hidden',
      borderBottom: '1px solid rgba(10, 29, 83, 0.08)'
    }}>
      <motion.div 
        className="glowing-bg-circle" 
        animate={{ scale: [1, 1.15, 1], rotate: [0, 90, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        style={{ position: 'absolute', top: '15%', left: '8%', width: '320px', height: '320px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(255, 103, 31, 0.09), transparent 70%)', filter: 'blur(35px)', pointerEvents: 'none' }} 
      />
      <motion.div 
        className="glowing-bg-circle" 
        animate={{ scale: [1.15, 1, 1.15], rotate: [0, -90, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        style={{ position: 'absolute', bottom: '10%', right: '8%', width: '360px', height: '360px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(4, 106, 56, 0.09), transparent 70%)', filter: 'blur(40px)', pointerEvents: 'none' }} 
      />

      <motion.div 
        initial={{ opacity: 0, y: 35 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
        style={{ maxWidth: 900, margin: '0 auto', textAlign: 'center', position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: 24 }}
      >
        <div>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#7c2d12', letterSpacing: '2px', textTransform: 'uppercase' }}>Distributor Identity</span>
          <h2 style={{ fontSize: isMobile ? '2rem' : '2.6rem', fontWeight: 900, color: '#0f172a', margin: '10px 0 20px' }}>Our Brand Narrative</h2>
          
          <motion.div 
            whileHover={{ scale: 1.03, y: -2 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            style={{ display: 'inline-block', padding: '16px 28px', borderRadius: 20, background: '#ffffff', border: '1.5px solid #e2e8f0', boxShadow: '0 14px 30px rgba(10, 29, 83, 0.06)' }}
          >
            <span style={{ fontSize: isMobile ? 18 : 22, fontWeight: 800, letterSpacing: '0.5px', color: '#0f172a' }}>🚀 Supply Security. Route Integrity. Retailer Growth.</span>
          </motion.div>
        </div>

        <p style={{ fontSize: isMobile ? 15 : 18, lineHeight: 1.8, color: '#334155', maxWidth: 720, margin: '0 auto' }}>
          Our branding represents more than aesthetics. It stands as a promise of continuous stock availability, secure last-mile cash handovers, and dedicated service channels that fuel grocery store expansions.
        </p>
      </motion.div>
    </section>
  )
}

function CallToActionSection({ isMobile }) {
  return (
    <section id="contact" style={{ background: '#ffffff', scrollMarginTop: 90, padding: isMobile ? '60px 16px' : '90px 24px' }}>
      <motion.div 
        initial={{ opacity: 0, y: 35, scale: 0.98 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        style={{ maxWidth: 800, margin: '0 auto', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 20 }}
      >
        <span style={{ display: 'inline-block', alignSelf: 'center', padding: '5px 14px', borderRadius: 999, background: '#ffedd5', border: '1px solid #fed7aa', fontSize: 11, fontWeight: 800, color: '#7c2d12', textTransform: 'uppercase' }}>
          Get In Touch
        </span>
        <h2 style={{ fontSize: isMobile ? '2rem' : '2.5rem', fontWeight: 900, color: '#0f172a', margin: 0 }}>Partner With Us</h2>
        <p style={{ fontSize: 16, color: '#334155', lineHeight: 1.7, maxWidth: 600, margin: '0 auto' }}>
          Expand your inventory options and secure bulk wholesale bracket offers with Ashirwad Enterprises. Reach out to our B2B route managers.
        </p>

        <div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap', marginTop: 12 }}>
          <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
            <Link 
              to="/contact" 
              {...getPrefetchProps('/contact')}
              style={{ display: 'inline-block', padding: '16px 36px', borderRadius: 14, fontSize: 16, fontWeight: 800, background: 'linear-gradient(135deg, #c2410c 0%, #9a3412 100%)', color: '#fff', textDecoration: 'none', boxShadow: '0 20px 40px rgba(154, 52, 18, 0.25)', transition: 'all 0.3s' }}
            >
              Contact Us
            </Link>
          </motion.div>
          <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
            <a href="mailto:ashirwadenterprisesbihar@gmail.com" style={{ display: 'inline-block', padding: '15px 32px', borderRadius: 14, fontSize: 16, fontWeight: 700, color: '#7c2d12', border: '1.5px solid #7c2d12', background: '#ffffff', textDecoration: 'none', transition: 'all 0.3s' }}>
              Email Leadership
            </a>
          </motion.div>
        </div>
      </motion.div>
    </section>
  )
}

function useDynamicPalette(videoRef) {
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const unregister = registerBrandVideo(video)
    return () => unregister()
  }, [videoRef])
}
