import React, { lazy, Suspense, useState, useEffect, useCallback } from 'react'
import { Link, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import BrandLoadingOverlay from '../components/BrandLoadingOverlay'
import Ashirwad3DLoader from '../components/Ashirwad3DLoader'
import FloatingCart from '../components/FloatingCart'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useBranding } from '../context/BrandingContext'
import { useTheme } from '../theme/ThemeContext'
import { useLanguage } from '../context/LanguageContext'
import { fetchOffers, fetchProducts, fetchUserOrders, fetchNotifications, fetchUserWallet } from '../api/client'

const AshirwadChatbot = lazy(() => import('../components/AshirwadChatbot'))

class DashboardSubErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }
  componentDidCatch(error, info) {
    console.error('[DashboardSubErrorBoundary]', error, info)
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: 32,
          textAlign: 'center',
          background: '#fff',
          borderRadius: 16,
          border: '1px solid #fed7aa',
          boxShadow: '0 4px 16px rgba(234, 88, 12, 0.06)'
        }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>🔄</div>
          <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: '#9a3412' }}>
            Section Temporarily Unavailable
          </h3>
          <p style={{ margin: '0 auto 16px', fontSize: 13, color: '#64748b', maxWidth: 440, lineHeight: 1.5 }}>
            We encountered a temporary network delay loading this section.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, error: null })}
            style={{
              padding: '10px 22px',
              borderRadius: 10,
              border: 'none',
              background: 'linear-gradient(135deg, #004b93, #0284c7)',
              color: '#fff',
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer'
            }}
          >
            Retry Loading
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

function lazyRetry(componentImport) {
  return lazy(async () => {
    try {
      return await componentImport()
    } catch (error) {
      console.warn('Dynamic import chunk load error, attempting automatic retry...', error)
      const hasRetried = window.sessionStorage.getItem('retry_' + componentImport.toString())
      if (!hasRetried) {
        window.sessionStorage.setItem('retry_' + componentImport.toString(), 'true')
        window.location.reload()
        return new Promise(() => {})
      }
      throw error
    }
  })
}

// Lazy-load each dashboard sub-page with automatic chunk retry
const Products = lazyRetry(() => import('./Products'))
const Cart = lazyRetry(() => import('./Cart'))
const Checkout = lazyRetry(() => import('./Checkout'))
const DashboardHome = lazyRetry(() => import('./DashboardHome'))
const Notifications = lazyRetry(() => import('./Notifications'))
const Profile = lazyRetry(() => import('./Profile'))
const Orders = lazyRetry(() => import('./Orders'))
const TrackOrder = lazyRetry(() => import('./TrackOrder'))
const OrderSuccess = lazyRetry(() => import('./OrderSuccess'))
const Analytics = lazyRetry(() => import('./Analytics'))
const UserWallet = lazyRetry(() => import('./UserWallet'))
const PremiumPortal = lazyRetry(() => import('./PremiumPortal'))
const Settings = lazyRetry(() => import('./Settings'))
const RefundDetails = lazyRetry(() => import('./RefundDetails'))

// Fast Preload Handler for instant 0ms tab switching
function preloadSubPage(path) {
  switch (path) {
    case 'home':
      import('./DashboardHome').catch(() => {})
      break
    case 'products':
      import('./Products').catch(() => {})
      break
    case 'orders':
      import('./Orders').catch(() => {})
      break
    case 'track':
      import('./TrackOrder').catch(() => {})
      break
    case 'analytics':
      import('./Analytics').catch(() => {})
      break
    case 'wallet':
      import('./UserWallet').catch(() => {})
      break
    case 'cart':
      import('./Cart').catch(() => {})
      break
    case 'profile':
      import('./Profile').catch(() => {})
      break
    case 'settings':
      import('./Settings').catch(() => {})
      break
    case 'premium':
      import('./PremiumPortal').catch(() => {})
      break
    default:
      break
  }
}

function SubPageFallback() {
  return (
    <div style={{ minHeight: '45vh', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
      <Ashirwad3DLoader message="Loading workspace…" compact={true} minHeight="auto" delayMs={300} />
    </div>
  )
}

const rawBase = (import.meta.env.VITE_API_BASE || '').trim();
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001');

function truncateEmail(value) {
  if (!value) return ''
  if (value.length <= 26) return value
  const [local, domain = ''] = value.split('@')
  return `${local.slice(0, 12)}…@${domain}`
}

function formatDate(value) {
  if (!value) return '—'
  try {
    return new Date(value).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  } catch (err) {
    console.warn('Failed to format date:', err)
    return '—'
  }
}

function HomeOverview({ displayName, isPremium, email, canOrder, createdAt, profilePhotoUrl, refreshing, onRefresh, walletBalance, isDark, t }) {
  const isMobile = useMediaQuery('(max-width: 900px)')
  const status = canOrder
    ? { label: t ? t('overview.verifiedAccount', 'Verified Partner') : 'Verified Partner', tone: '#059669', bg: isDark ? 'rgba(5, 150, 105, 0.15)' : '#ecfdf5', border: isDark ? 'rgba(5, 150, 105, 0.3)' : '#a7f3d0' }
    : { label: t ? t('overview.awaitingVerification', 'Pending KYC') : 'Pending KYC', tone: '#d97706', bg: isDark ? 'rgba(217, 119, 6, 0.15)' : '#fffbeb', border: isDark ? 'rgba(217, 119, 6, 0.3)' : '#fde68a' }

  const avatarInitial = (displayName || 'U').trim().slice(0, 1).toUpperCase()
  const formattedBalance = parseFloat(walletBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <section
      style={{
        background: isDark ? '#111827' : '#ffffff',
        borderRadius: isMobile ? 20 : 24,
        border: isDark ? '1px solid #1f2937' : (isPremium ? '1.5px solid #fbbf24' : '1px solid #ecddc4'),
        padding: isMobile ? '20px 16px' : '24px 28px',
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        gap: isMobile ? 20 : 24,
        alignItems: 'center',
        justifyContent: 'space-between',
        boxShadow: isDark ? '0 12px 30px rgba(0,0,0,0.35)' : (isPremium ? '0 12px 28px rgba(245,158,11,0.08)' : '0 10px 30px rgba(15,23,42,0.04)'),
        textAlign: isMobile ? 'center' : 'left',
        position: 'relative',
        overflow: 'hidden',
        transition: 'all 0.3s ease',
        boxSizing: 'border-box',
        width: '100%'
      }}
    >
      {/* Top subtle accent bar for Premium accounts */}
      {isPremium && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background: 'linear-gradient(90deg, #f59e0b, #fbbf24, #f59e0b)'
        }} />
      )}

      {/* Left: Avatar + Identity Info */}
      <div style={{
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        alignItems: 'center',
        gap: isMobile ? 14 : 20,
        minWidth: 0
      }}>
        {/* Avatar */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <div
            style={{
              width: isMobile ? 80 : 92,
              height: isMobile ? 80 : 92,
              borderRadius: '50%',
              border: isPremium ? '3px solid #f59e0b' : (isDark ? '3px solid #374151' : '3px solid #e2e8f0'),
              background: profilePhotoUrl ? 'transparent' : (isDark ? '#1f2937' : '#f1f5f9'),
              color: isDark ? '#94a3b8' : '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: isMobile ? 26 : 30,
              fontWeight: 800,
              boxShadow: isPremium ? '0 6px 20px rgba(245, 158, 11, 0.2)' : '0 6px 16px rgba(0,0,0,0.06)',
              overflow: 'hidden',
              position: 'relative'
            }}
          >
            {profilePhotoUrl ? (
              <img
                src={profilePhotoUrl}
                alt="Profile"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: 'center 20%',
                  borderRadius: '50%',
                  display: 'block'
                }}
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            ) : avatarInitial}
          </div>
          {canOrder && (
            <span
              title="Verified PepsiCo Partner"
              style={{
                position: 'absolute',
                right: 2,
                bottom: 2,
                width: isMobile ? 22 : 26,
                height: isMobile ? 22 : 26,
                borderRadius: '50%',
                background: '#10b981',
                border: isDark ? '2.5px solid #111827' : '2.5px solid #ffffff',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontSize: isMobile ? 11 : 13,
                fontWeight: 900,
                boxShadow: '0 2px 8px rgba(16, 185, 129, 0.4)'
              }}
            >
              ✓
            </span>
          )}
        </div>

        {/* Text Block */}
        <div style={{ display: 'grid', gap: 6, justifyItems: isMobile ? 'center' : 'start', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: isMobile ? 'center' : 'flex-start' }}>
            <h2 style={{
              margin: 0,
              fontSize: isMobile ? 18 : 22,
              fontWeight: 800,
              color: isDark ? '#f8fafc' : '#0f172a',
              letterSpacing: '-0.3px',
              lineHeight: 1.2
            }}>
              {t ? t('overview.welcomeBack', 'Welcome back,') : 'Welcome back,'}{' '}
              <span style={{ color: '#f0641c' }}>{displayName}</span>
            </h2>
            {isPremium && (
              <Link
                to="/dashboard/premium"
                onMouseEnter={() => preloadSubPage('premium')}
                onTouchStart={() => preloadSubPage('premium')}
                style={{ textDecoration: 'none', display: 'inline-flex' }}
              >
                <span
                  style={{
                    padding: '3px 10px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: '0.03em',
                    background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                    color: '#92400e',
                    border: '1px solid #fcd34d',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    boxShadow: '0 2px 6px rgba(245, 158, 11, 0.15)',
                    transition: 'transform 0.15s ease'
                  }}
                >
                  👑 Premium
                </span>
              </Link>
            )}
          </div>

          {email && (
            <div style={{ fontSize: 13, color: isDark ? '#94a3b8' : '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>✉️</span>
              <span>{truncateEmail(email)}</span>
            </div>
          )}

          {/* Badges / Metadata */}
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 12, flexWrap: 'wrap', justifyContent: isMobile ? 'center' : 'flex-start', marginTop: 2 }}>
            <span
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 700,
                background: status.bg,
                color: status.tone,
                border: `1px solid ${status.border}`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: status.tone }} />
              {status.label}
            </span>
            <span style={{ fontSize: 11.5, color: isDark ? '#64748b' : '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span>📅</span>
              {t ? t('overview.memberSince', 'Partner Since') : 'Partner Since'} {formatDate(createdAt)}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Wallet & Profile Actions */}
      <div style={{
        display: isMobile ? 'grid' : 'flex',
        gridTemplateColumns: isMobile ? '1fr 1fr' : 'auto auto',
        gap: 10,
        alignItems: 'center',
        width: isMobile ? '100%' : 'auto',
        justifyContent: isMobile ? 'center' : 'flex-end',
        boxSizing: 'border-box'
      }}>
        <Link
          to="/dashboard/wallet"
          className="wallet-badge"
          style={{
            padding: '10px 16px',
            borderRadius: 18,
            border: '1.5px solid #fbbf24',
            fontSize: 13,
            fontWeight: 800,
            color: '#92400e',
            textDecoration: 'none',
            background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 60%, #fde68a 100%)',
            textAlign: 'center',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            position: 'relative',
            overflow: 'visible',
            transition: 'transform 0.25s cubic-bezier(.34,1.56,.64,1), box-shadow 0.25s ease',
            minWidth: isMobile ? 0 : 130,
            width: isMobile ? '100%' : 'auto',
            minHeight: 44,
            boxSizing: 'border-box'
          }}
        >
          {/* Shimmer overlay */}
          <span style={{
            position: 'absolute', inset: 0, borderRadius: 18,
            background: 'linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.55) 50%, transparent 65%)',
            backgroundSize: '200% 100%',
            animation: 'walletShimmer 2.4s linear infinite',
            pointerEvents: 'none'
          }} />

          {/* Coin spin */}
          <span style={{
            display: 'inline-block',
            fontSize: 17,
            animation: 'coinSpin 2.2s linear infinite',
            transformStyle: 'preserve-3d'
          }}>🪙</span>

          <span style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.2 }}>
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#a16207', opacity: 0.8 }}>Wallet</span>
            <span style={{
              color: '#b45309',
              fontWeight: 900,
              fontSize: 15,
              animation: 'balancePop 3s ease-in-out infinite'
            }}>
              ₹{parseFloat(walletBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </span>
        </Link>
        <Link
          to="/dashboard/profile"
          style={{
            padding: '12px 18px',
            borderRadius: 16,
            border: isDark ? '1px solid #334155' : '1px solid #d7dee7',
            fontSize: 13,
            fontWeight: 700,
            color: isDark ? '#f8fafc' : '#22324a',
            textDecoration: 'none',
            background: isDark ? '#1a243a' : '#f8fafc',
            boxShadow: isDark ? '0 8px 16px rgba(0,0,0,0.3)' : '0 8px 16px rgba(15,23,42,0.05)',
            textAlign: 'center',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: isMobile ? '100%' : 'auto',
            minHeight: 44,
            boxSizing: 'border-box'
          }}
        >
          {t ? t('settingsNav.profile', 'Profile & Business') : 'Profile & Business'}
        </Link>
      </div>
    </section>
  )
}
function DesktopNavBar() {
  return null
}

function getCachedProfile() {
  try {
    const stored = localStorage.getItem('user_profile')
    return stored ? JSON.parse(stored) : null
  } catch (e) {
    return null
  }
}

export default function UserDashboard() {
  const { distributorTitle } = useBranding()
  const { isDark, theme } = useTheme()
  const { language, t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const [user, setUser] = useState(getCachedProfile)
  const [loading, setLoading] = useState(() => !getCachedProfile())
  const [canOrder, setCanOrder] = useState(() => Boolean(getCachedProfile()?.is_verified))
  const [logoutError, setLogoutError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [unreadNotifCount, setUnreadNotifCount] = useState(0)
  const [walletBalance, setWalletBalance] = useState(0)

  const loadUser = useCallback(async (silent = false) => {
    const currentCached = getCachedProfile()
    const isSilent = silent || Boolean(currentCached)
    if (isSilent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    setLogoutError(null)

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError

      let authUser = sessionData?.session?.user ?? null
      if (!authUser) {
        const { data: userData, error: authError } = await supabase.auth.getUser()
        if (authError) {
          const msg = String(authError.message || '').toLowerCase()
          if (!msg.includes('auth session missing')) {
            throw authError
          }
        }
        authUser = userData?.user ?? null
      }

      if (!authUser) {
        if (!silent) {
          setLoading(false)
        }
        navigate('/login', { replace: true })
        return
      }

      let { data: profile, error: profileError } = await supabase
        .from('users')
        .select('id, email, full_name, phone, is_verified, created_at, updated_at, role, profile_photo_url, profile_photo_path')
        .eq('id', authUser.id)
        .maybeSingle()

      if (profileError) throw profileError

      if (!profile) {
        const fallbackName = (
          authUser.user_metadata?.full_name ||
          authUser.user_metadata?.name ||
          (authUser.email || 'User').split('@')[0] ||
          'User'
        ).trim()

        try {
          await fetch(`${API_BASE}/api/auth/profile`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: authUser.id,
              email: (authUser.email || '').toLowerCase(),
              full_name: fallbackName || 'User'
            })
          })

          const retry = await supabase
            .from('users')
            .select('id, email, full_name, phone, is_verified, created_at, updated_at, role, profile_photo_url, profile_photo_path')
            .eq('id', authUser.id)
            .maybeSingle()

          if (retry.error) throw retry.error
          profile = retry.data || null
        } catch (profileSyncErr) {
          console.warn('User profile recovery failed:', profileSyncErr)
        }
      }

      if (!profile) {
        profile = {
          id: authUser.id,
          email: authUser.email || '',
          full_name: (authUser.user_metadata?.full_name || authUser.user_metadata?.name || (authUser.email || 'User').split('@')[0] || 'User').trim(),
          phone: null,
          is_verified: false,
          created_at: authUser.created_at || new Date().toISOString(),
          updated_at: authUser.updated_at || null,
          role: 'user',
          profile_photo_url: null,
          profile_photo_path: null
        }
      }

      // Resolve profile photo URL without throwing 400 errors
      if (profile?.profile_photo_url && /^https?:\/\//i.test(profile.profile_photo_url)) {
        // Direct public URL already valid
      } else if (profile?.profile_photo_path) {
        try {
          const { data: publicUrlData } = supabase.storage
            .from('user-profile-photos')
            .getPublicUrl(profile.profile_photo_path)
          if (publicUrlData?.publicUrl) {
            profile.profile_photo_url = publicUrlData.publicUrl
          }
        } catch (_) {}
      }

      // Check active premium status from backend subscription engine
      try {
        if (sessionData?.session?.access_token) {
          const rawBase = (import.meta.env.VITE_API_BASE || '').trim()
          const apiBase = rawBase
            ? rawBase.replace(/\/$/, '')
            : (import.meta.env.PROD ? '' : `${window.location.protocol}//${window.location.hostname}:5001`)

          const histResp = await fetch(`${apiBase}/api/user/premium/history`, {
            headers: { Authorization: `Bearer ${sessionData.session.access_token}` }
          })
          if (histResp.ok) {
            const histJson = await histResp.json()
            if (histJson?.isCurrentlyPremium) {
              profile.is_premium = true
              if (!profile.full_name?.includes('[PREMIUM')) {
                profile.full_name = `${profile.full_name || 'Retailer'} [PREMIUM]`.trim()
              }
            } else if (histJson?.isCurrentlyPremium === false) {
              profile.is_premium = false
              profile.full_name = (profile.full_name || '').replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim()
            }
          }
        }
      } catch (_) {}

      setUser(profile)
      setCanOrder(Boolean(profile?.is_verified))
      localStorage.setItem('user_profile', JSON.stringify(profile))

      // Trigger background prefetching to warm up all caches instantly
      try {
        fetchOffers().catch(() => { })
        fetchProducts().catch(() => { })
        fetchUserOrders(profile.id).catch(() => { })
        fetchNotifications(profile.id).catch(() => { })
      } catch (_) { }

      // Fetch wallet balance
      try {
        const w = await fetchUserWallet(sessionData?.session?.access_token, profile.id)
        setWalletBalance(w?.balance || 0)
      } catch (walletErr) {
        setWalletBalance(0)
      }

      // Fetch unread notification count (merge with localStorage read-state)
      try {
        const { data: notifItems } = await supabase
          .from('notifications')
          .select('id, is_read')
          .eq('user_id', profile.id)
        const localKey = `notifications_read_${profile.id}`
        let localReadIds = new Set()
        try {
          const raw = localStorage.getItem(localKey)
          if (raw) {
            const arr = JSON.parse(raw)
            if (Array.isArray(arr)) arr.forEach((id) => localReadIds.add(String(id)))
          }
        } catch { /* ignore */ }
        const unread = (notifItems || []).filter(
          (n) => !Boolean(n.is_read) && !localReadIds.has(String(n.id))
        ).length
        setUnreadNotifCount(unread)
      } catch { /* non-critical: badge just won't show */ }
    } catch (err) {
      console.error('Error loading user data:', err)
      if (!silent) {
        setLogoutError('Unable to load your profile. Please try again.')
      }
    } finally {
      if (silent) {
        setRefreshing(false)
      } else {
        setLoading(false)
      }
    }
  }, [navigate])

  useEffect(() => {
    loadUser(false)
  }, [loadUser])

  // Eagerly preload all sub-page code in background idle time so tab clicks happen in 0ms!
  useEffect(() => {
    const preloadAll = () => {
      preloadSubPage('home')
      preloadSubPage('products')
      preloadSubPage('orders')
      preloadSubPage('track')
      preloadSubPage('analytics')
      preloadSubPage('wallet')
      preloadSubPage('profile')
      preloadSubPage('settings')
    }
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(preloadAll)
    } else {
      setTimeout(preloadAll, 50)
    }
  }, [])

  useEffect(() => {
    const handleProfileUpdate = () => {
      loadUser(true)
    }
    window.addEventListener('profile-updated', handleProfileUpdate)
    window.addEventListener('premium-updated', handleProfileUpdate)
    window.addEventListener('storage', handleProfileUpdate)
    return () => {
      window.removeEventListener('profile-updated', handleProfileUpdate)
      window.removeEventListener('premium-updated', handleProfileUpdate)
      window.removeEventListener('storage', handleProfileUpdate)
    }
  }, [loadUser])

  useEffect(() => {
    const rootEl = document.documentElement
    const bodyEl = document.body
    if (!bodyEl) return

    bodyEl.classList.add('user-dashboard-active')
    rootEl?.classList.add('user-dashboard-active')

    const prevBodyBg = bodyEl.style.background
    const prevHtmlBg = rootEl ? rootEl.style.background : ''

    const bgGradient = isDark
      ? 'linear-gradient(180deg, #0b1120 0%, #0f172a 60%, #0d1527 100%)'
      : 'linear-gradient(180deg, #faf7f2 0%, #fdfbf7 25%, #f7f4ed 70%, #faf7f2 100%)'
    
    bodyEl.style.background = bgGradient
    if (rootEl) {
      rootEl.style.background = isDark ? '#0b1120' : '#faf7f2'
    }

    return () => {
      bodyEl.classList.remove('user-dashboard-active')
      rootEl?.classList.remove('user-dashboard-active')
      bodyEl.style.background = prevBodyBg
      if (rootEl) {
        rootEl.style.background = prevHtmlBg
      }
    }
  }, [isDark])

  const isPremium = Boolean(user?.is_premium || (user?.full_name && (user.full_name.endsWith(' [PREMIUM]') || user.full_name.includes(' [PREMIUM:'))))
  const displayName = isPremium 
    ? user.full_name.replace(/ \[PREMIUM(:\d+)?\]/, '').trim() 
    : (user?.full_name || 'Ashirwad').trim()

  const isMobile = useMediaQuery('(max-width: 900px)')

  const normalisedPath = location.pathname.replace(/\/+$/, '')
  const isHomeView = normalisedPath === '/dashboard' || normalisedPath.endsWith('/home')
  const isCheckoutView = normalisedPath.includes('/checkout')


  const BlockedOrder = () => (
    <div style={{ textAlign: 'center', padding: '36px 16px' }}>
      <h3 style={{ margin: 0, marginBottom: 10, fontSize: 18, color: '#0f172a' }}>Ordering temporarily unavailable</h3>
      <p style={{ color: '#64748b', margin: 0, fontSize: 13, maxWidth: 380, marginInline: 'auto' }}>
        Once your profile is verified by the {distributorTitle} team, you will be able to place orders and access checkout from this dashboard.
      </p>
    </div>
  )

  if (loading) {
    return <BrandLoadingOverlay message="Loading your dashboard…" />
  }

  const isCartView = normalisedPath.includes('/cart');
  const isOrderSuccessView = normalisedPath.includes('/order-success');
  const isWalletView = normalisedPath.includes('/wallet');
  const isPremiumView = normalisedPath.includes('/premium');
  const isSettingsView = normalisedPath.includes('/settings');
  const isTrackView = normalisedPath.includes('/track');
  const showBareSection = isCheckoutView || isCartView || isHomeView || isOrderSuccessView || isWalletView || isPremiumView || isSettingsView || isTrackView

  return (
    <div style={{
      minHeight: '100vh',
      background: 'transparent',
      color: isDark ? '#f8fafc' : '#4b2b17',
      transition: 'all 0.3s ease',
      position: 'relative',
      zIndex: 1
    }}>
      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        @keyframes walletShimmer {
          0%   { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        @keyframes walletPulse {
          0%, 100% { box-shadow: 0 8px 24px rgba(217,119,6,0.18), 0 0 0 0 rgba(251,191,36,0.25); }
          50%       { box-shadow: 0 12px 32px rgba(217,119,6,0.32), 0 0 0 8px rgba(251,191,36,0); }
        }
        @keyframes coinSpin {
          0%   { transform: rotateY(0deg); }
          100% { transform: rotateY(360deg); }
        }
        @keyframes balancePop {
          0%   { transform: scale(1); }
          50%  { transform: scale(1.08); }
          100% { transform: scale(1); }
        }
        .wallet-badge {
          animation: walletPulse 2.8s ease-in-out infinite;
        }
        .wallet-badge:hover .note1 { animation-play-state: paused !important; }
        .wallet-badge:hover { transform: translateY(-3px) scale(1.02) !important; }
      `}</style>
      <div style={{ maxWidth: isSettingsView ? 1440 : 1240, width: '100%', margin: '0 auto', padding: isMobile ? '12px 12px 32px' : '22px 24px 56px', display: 'flex', flexDirection: 'column', gap: isMobile ? 12 : 20, minWidth: 0, boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, alignItems: 'stretch', width: '100%', minWidth: 0 }}>
          <div className="user-dashboard-content-area" style={{ flex: 1, display: 'grid', gap: isCheckoutView || isCartView ? 12 : 20, width: '100%', minWidth: 0 }}>
            {logoutError && !isCheckoutView && !isCartView && (
              <div style={{ background: isDark ? '#1e1b2e' : '#fff', border: '1px solid #fecaca', color: '#b91c1c', padding: '12px 16px', borderRadius: 12, fontSize: 13, boxShadow: '0 12px 24px rgba(248,113,113,0.16)' }}>
                {logoutError}
              </div>
            )}
            {!isCheckoutView && !isCartView && !canOrder && (
              <div style={{ background: isDark ? '#1e2022' : '#fff', border: '1px solid #fde68a', color: '#d97706', padding: '12px 16px', borderRadius: 12, fontSize: 13, boxShadow: '0 12px 24px rgba(251,191,36,0.18)' }}>
                {t('overview.awaitingVerification', 'Ordering will unlock once your profile is verified.')}
              </div>
            )}
            {isHomeView && !isCheckoutView && !isCartView && (
              <div data-section="profile" className="home-overview-container">
                <HomeOverview
                  displayName={displayName}
                  isPremium={isPremium}
                  email={user?.email}
                  canOrder={canOrder}
                  createdAt={user?.created_at}
                  profilePhotoUrl={user?.profile_photo_url}
                  refreshing={refreshing}
                  onRefresh={() => loadUser(true)}
                  walletBalance={walletBalance}
                  isDark={isDark}
                  t={t}
                />
              </div>
            )}
            <section
              data-section="dashboard-content"
              style={{
                background: showBareSection ? 'transparent' : (isDark ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.85)'),
                backdropFilter: showBareSection ? 'none' : 'blur(20px)',
                WebkitBackdropFilter: showBareSection ? 'none' : 'blur(20px)',
                borderRadius: showBareSection ? 0 : 20,
                border: showBareSection ? 'none' : (isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid rgba(226, 218, 204, 0.75)'),
                padding: showBareSection ? 0 : (isMobile ? 12 : 28),
                boxShadow: showBareSection ? 'none' : (isDark ? '0 18px 40px rgba(0,0,0,0.40)' : '0 14px 34px -4px rgba(140, 126, 108, 0.08)'),
                transition: 'all 0.3s ease',
                width: '100%',
                minWidth: 0,
                boxSizing: 'border-box'
              }}
            >
              <DashboardSubErrorBoundary>
                <Suspense fallback={<SubPageFallback />}>
                  <Routes>
                    <Route index element={<Navigate to="home" replace />} />
                    <Route path="home" element={<div data-section="dashboard-home"><DashboardHome /></div>} />
                    <Route path="products" element={<div data-section="products"><Products /></div>} />
                    <Route path="orders" element={<div data-section="orders"><Orders userId={user?.id} /></div>} />
                    <Route path="track" element={<div data-section="track"><TrackOrder userId={user?.id} /></div>} />
                    <Route path="track-order" element={<div data-section="track"><TrackOrder userId={user?.id} /></div>} />
                    <Route path="analytics" element={<Navigate to="/dashboard/settings?tab=analytics" replace />} />
                    <Route path="wallet" element={<UserWallet userId={user?.id} />} />
                    <Route path="order-success" element={<OrderSuccess />} />
                    <Route path="cart" element={<div data-section="cart"><Cart /></div>} />
                    <Route path="profile" element={<div data-section="profile"><Profile userId={user?.id} /></div>} />
                    <Route path="notifications" element={<Notifications userId={user?.id} />} />
                    <Route path="settings" element={<div data-section="settings"><Settings userId={user?.id} /></div>} />
                    <Route path="refunds" element={<Navigate to="/dashboard/settings?tab=refunds" replace />} />
                    <Route path="refund-tracking" element={<Navigate to="/dashboard/settings?tab=refunds" replace />} />
                    <Route path="checkout" element={<div data-section="checkout">{canOrder ? <Checkout /> : <BlockedOrder />}</div>} />
                    <Route path="premium" element={<PremiumPortal user={user} isPremium={isPremium} />} />
                    <Route path="refunds/:refundId" element={<RefundDetails />} />
                    <Route path="refund-status/:refundId" element={<RefundDetails />} />
                    <Route path="refund-status" element={<RefundDetails />} />
                    <Route path="*" element={<Navigate to="home" replace />} />
                  </Routes>
                </Suspense>
              </DashboardSubErrorBoundary>
            </section>
          </div>
        </div>
      </div>
      {/* Floating AI Chat Assistant & Floating Cart */}
      <FloatingCart />
      <Suspense fallback={null}>
        <AshirwadChatbot user={{ ...user, wallet_balance: walletBalance }} canOrder={canOrder} />
      </Suspense>
    </div>
  );
}
