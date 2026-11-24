import React, { useEffect, useRef, useState, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import BrandVideoLogo from './BrandVideoLogo'
import LogoColorSync from './LogoColorSync'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useBranding } from '../context/BrandingContext'
import { useLanguage } from '../context/LanguageContext'
import NotificationBell from './NotificationBell'
import { useTheme } from '../theme/ThemeContext'
import { prefetchRoute, getPrefetchProps } from '../lib/routePrefetch'

const MENU_ID = 'primary-navigation'

export const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
  { to: '/dashboard', label: 'Dashboard' }
]

export default function Navbar() {
  const { distributorTitle } = useBranding()
  const { t } = useLanguage?.() || { t: (k, def) => def }
  const { isDark, setTheme } = useTheme?.() || { isDark: false, setTheme: () => {} }
  // Use the static logo image for color extraction
  const logoPoster = '/ashirwad_logo.webp';
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const isAdminLoginPage = pathname === '/admin' || pathname === '/admin/' || pathname.startsWith('/admin/login')
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('user_profile')
      if (stored) {
        const profile = JSON.parse(stored)
        if (profile?.id) {
          return {
            id: profile.id,
            email: profile.email,
            user_metadata: { full_name: profile.full_name }
          }
        }
      }
    } catch (_) { }
    return null
  })

  // Dynamic Navigation Links: When user is logged in, show portal links (Products, Orders, Track Order, Analytics) alongside existing links
  // When on Admin Login page, strictly show only Home, About, and Contact
  const navLinks = useMemo(() => {
    if (isAdminLoginPage) {
      return [
        { to: '/', label: t ? t('nav.home', 'Home') : 'Home' },
        { to: '/about', label: t ? t('nav.about', 'About') : 'About' },
        { to: '/contact', label: t ? t('nav.contact', 'Contact') : 'Contact' }
      ]
    }

    const base = [
      { to: '/', label: t ? t('nav.home', 'Home') : 'Home' },
      { to: '/about', label: t ? t('nav.about', 'About') : 'About' },
      { to: '/contact', label: t ? t('nav.contact', 'Contact') : 'Contact' },
      { to: '/dashboard', label: t ? t('nav.dashboard', 'Dashboard') : 'Dashboard' }
    ]

    if (user) {
      return [
        ...base,
        { to: '/dashboard/products', label: t ? t('nav.products', 'Products') : 'Products' },
        { to: '/dashboard/orders', label: t ? t('nav.orders', 'Orders') : 'Orders' },
        { to: '/dashboard/track', label: t ? t('nav.trackOrder', 'Track Order') : 'Track Order' }
      ]
    }

    return base
  }, [user, t, isAdminLoginPage])
  const [profileData, setProfileData] = useState(() => {
    try {
      const stored = localStorage.getItem('user_profile')
      if (stored) {
        return JSON.parse(stored)
      }
    } catch (_) { }
    return null
  })
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [notificationBellOpen, setNotificationBellOpen] = useState(false)
  const leaveTimerRef = useRef(null)
  const isMobile = useMediaQuery('(max-width: 900px)')
  const profileMenuRef = useRef(null)

  // Smart Scroll Hide & Show Behaviour
  const [showHeader, setShowHeader] = useState(true)
  const lastScrollYRef = useRef(0)
  const isTickingRef = useRef(false)

  useEffect(() => {
    lastScrollYRef.current = typeof window !== 'undefined' ? (window.scrollY || document.documentElement.scrollTop || 0) : 0
    const SCROLL_THRESHOLD = 8
    const TOP_ZONE = 30

    const handleScroll = () => {
      if (isTickingRef.current) return
      isTickingRef.current = true

      window.requestAnimationFrame(() => {
        const currentScrollY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0)
        const diff = currentScrollY - lastScrollYRef.current

        // Always keep header visible if menus or dropdowns are open
        if (profileMenuOpen || notificationBellOpen || menuOpen) {
          setShowHeader(true)
          lastScrollYRef.current = currentScrollY
          isTickingRef.current = false
          return
        }

        // Always show when within the top zone of the page
        if (currentScrollY <= TOP_ZONE) {
          setShowHeader(true)
          lastScrollYRef.current = currentScrollY
          isTickingRef.current = false
          return
        }

        // Apply scroll movement threshold to prevent jitter
        if (Math.abs(diff) >= SCROLL_THRESHOLD) {
          if (diff > 0 && currentScrollY > 70) {
            // Scrolling down -> smoothly slide header up out of view
            setShowHeader(false)
          } else if (diff < 0) {
            // Scrolling up -> slide header back down into position
            setShowHeader(true)
          }
          lastScrollYRef.current = currentScrollY
        }

        isTickingRef.current = false
      })
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [profileMenuOpen, notificationBellOpen, menuOpen])

  // Always reset to visible on route transition
  useEffect(() => {
    setShowHeader(true)
    lastScrollYRef.current = 0
  }, [pathname])

  const handleMouseEnter = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current)
    }
    setIsHovered(true)
  }

  const handleMouseLeave = () => {
    leaveTimerRef.current = setTimeout(() => {
      setIsHovered(false)
    }, 280)
  }

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current)
    }
  }, [])

  const isExpanded = !isMobile || isHovered || profileMenuOpen || notificationBellOpen || menuOpen

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return
      if (session?.user) {
        setUser(session.user)
      } else {
        supabase.auth.getUser().then(({ data }) => {
          if (!mounted) return
          setUser(data?.user || null)
        })
      }
    })

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        setUser(session?.user || null)
      }
      if (event === 'SIGNED_OUT') {
        setUser(null)
        setProfileData(null)
        localStorage.removeItem('user_profile')
      }
    })

    return () => {
      mounted = false
      listener?.subscription?.unsubscribe()
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadProfileData() {
      if (!user?.id) {
        setProfileData(null)
        return
      }

      try {
        const { data, error } = await supabase
          .from('users')
          .select('full_name, profile_photo_url, profile_photo_path')
          .eq('id', user.id)
          .maybeSingle()

        if (error) {
          throw error
        }

        let signedPhotoUrl = data?.profile_photo_url || ''

        // If not a full URL yet, resolve via public storage URL
        if (!signedPhotoUrl && data?.profile_photo_path) {
          try {
            const { data: publicUrlData } = supabase.storage
              .from('user-profile-photos')
              .getPublicUrl(data.profile_photo_path)
            if (publicUrlData?.publicUrl) {
              signedPhotoUrl = publicUrlData.publicUrl
            }
          } catch (_) {}
        }

        if (!cancelled) {
          setProfileData(data ? { ...data, profile_photo_url: signedPhotoUrl } : null)
        }
      } catch (err) {
        if (!cancelled) {
          setProfileData(null)
        }
      }
    }

    loadProfileData()

    return () => {
      cancelled = true
    }
  }, [user?.id, pathname])

  useEffect(() => {
    if (!isMobile) {
      setMenuOpen(false)
    }
  }, [isMobile])

  useEffect(() => {
    setMenuOpen(false)
    setProfileMenuOpen(false)
  }, [pathname])

  // Body scroll lock on mobile when drawer is open
  useEffect(() => {
    if (isMobile && menuOpen) {
      const originalOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = originalOverflow || 'auto'
      }
    }
  }, [isMobile, menuOpen])

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!menuOpen) return
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [menuOpen])

  useEffect(() => {
    if (!profileMenuOpen) return

    const handleClickOutside = (event) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setProfileMenuOpen(false)
      }
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [profileMenuOpen])

  const handleProfileNavigate = () => {
    setProfileMenuOpen(false)
    setMenuOpen(false)
    navigate('/dashboard/profile')
  }

  const handleLogout = async () => {
    setProfileMenuOpen(false)
    setMenuOpen(false)
    try {
      await supabase.auth.signOut()
      navigate('/login', { replace: true })
    } catch (err) {
      console.error('Failed to sign out', err)
    }
  }

  const hideNavbar = pathname.startsWith('/admin/dashboard')
    || pathname.startsWith('/delivery-dashboard')
    || pathname.startsWith('/delevery')
    || pathname.startsWith('/manager-dashboard')
    || pathname.startsWith('/warehouse-dashboard')
    || pathname.startsWith('/verify')
    || pathname === '/warehouse'
    || pathname === '/warehouse-login'
    || pathname === '/login'
    || pathname === '/reset-password'
    || pathname === '/delivery-login'
    || pathname === '/register'
    || pathname === '/manager-login'
    || pathname === '/manager-password-reset'
    || pathname === '/delivery-reset-password'

  if (hideNavbar) return null;

  const displayName = profileData?.full_name || user?.user_metadata?.full_name || 'User'
  const isPremium = Boolean(
    profileData?.is_premium ||
    (displayName && (displayName.includes('[PREMIUM]') || displayName.includes('[PREMIUM:')))
  )
  const cleanDisplayName = isPremium ? displayName.replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim() : displayName
  const profilePhotoUrl = profileData?.profile_photo_url || ''
  const profileInitial = (cleanDisplayName || user?.email || 'U').charAt(0).toUpperCase()
  const isLanding = pathname === '/'
  const isSettingsActive = pathname.startsWith('/dashboard/settings') || pathname.startsWith('/settings')
  const handleSettingsToggle = (e) => {
    e?.preventDefault?.()
    if (isSettingsActive) {
      navigate('/dashboard')
    } else {
      navigate('/dashboard/settings')
    }
  }

  return (
    <>
      <header id="site-header" data-section="header" className={`site-header ${isLanding ? 'site-header--landing' : ''} ${showHeader ? 'site-header--visible' : 'site-header--hidden'}`}>
      {/* Sync theme with logo */}
      <LogoColorSync logoUrl={logoPoster} />
      <motion.div
        layout
        className="site-header__inner"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={() => {
          if (!isExpanded && !isMobile) setIsHovered(true)
        }}
        transition={{
          layout: { type: 'spring', stiffness: 360, damping: 30, mass: 0.8 }
        }}
        style={{
          width: isMobile ? '100%' : 'max-content',
          maxWidth: isMobile ? 'min(540px, calc(100vw - 24px))' : (isExpanded ? 'min(1440px, calc(100vw - 32px))' : 'max-content'),
          cursor: isExpanded ? 'default' : 'pointer'
        }}
      >
        {/* Brand Lockup — Always visible */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, minWidth: 0 }}>
          <Link 
            to="/" 
            {...getPrefetchProps('/')}
            className="site-header__brand" 
            style={{ gap: isMobile ? 8 : 10, minWidth: 0, alignItems: 'center', textDecoration: 'none' }}
          >
            <BrandVideoLogo
              width={isMobile ? 36 : 46}
              height={isMobile ? 24 : 32}
              style={{
                borderRadius: 8,
                boxShadow: '0 2px 8px rgba(10,29,83,0.14)',
                flexShrink: 0
              }}
            />
            <div className="site-header__brand-text" style={{ minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', whiteSpace: 'nowrap' }}>
              <div style={{ fontSize: isMobile ? 10 : 12, fontWeight: 900, color: '#9a6b2e', letterSpacing: '0.6px', lineHeight: 1.1, whiteSpace: 'nowrap' }}>ASHIRWAD</div>
              <div style={{ fontWeight: 800, fontSize: isMobile ? 6 : 7.5, letterSpacing: isMobile ? '1.5px' : '2.2px', textTransform: 'uppercase', lineHeight: 1.1, color: '#9a6b2e', whiteSpace: 'nowrap' }}>ENTERPRISES</div>

              {/* Diamond divider — matches logo style */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 3, margin: '1.5px 0 1px' }}>
                <div style={{ width: 10, height: 1, background: 'rgba(154, 107, 46, 0.5)' }} />
                <span style={{ fontSize: 5, lineHeight: 1, color: '#9a6b2e' }}>◆</span>
                <div style={{ width: 10, height: 1, background: 'rgba(154, 107, 46, 0.5)' }} />
              </div>
              <div className="site-header__brand-subtext" style={{ fontSize: isMobile ? 6 : 7, fontWeight: 900, letterSpacing: '1px', color: '#2c3e50', textTransform: 'uppercase', lineHeight: 1.1, whiteSpace: 'nowrap' }}>{distributorTitle || 'Authorized'}</div>
            </div>
          </Link>
        </div>

        {isMobile && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4.5, marginLeft: 'auto', flexShrink: 0 }}>
            {!isAdminLoginPage && user && (
              <>
                <NotificationBell userId={user.id} />
                <Link
                  to={isSettingsActive ? '/dashboard' : '/dashboard/settings'}
                  onClick={handleSettingsToggle}
                  title={isSettingsActive ? 'Close Settings (Back to Dashboard)' : 'Settings'}
                  aria-label={isSettingsActive ? 'Close Settings' : 'Settings'}
                  style={{
                    position: 'relative',
                    width: 32,
                    height: 32,
                    minWidth: 32,
                    minHeight: 32,
                    borderRadius: '50%',
                    border: isSettingsActive
                      ? '2px solid #ea580c'
                      : (isDark ? '1px solid rgba(51, 65, 85, 0.8)' : '1px solid rgba(226, 232, 240, 0.95)'),
                    background: isDark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(255, 255, 255, 0.85)',
                    backdropFilter: 'blur(20px) saturate(180%)',
                    WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                    color: isSettingsActive ? '#ea580c' : (isDark ? '#e2e8f0' : '#334155'),
                    display: 'grid',
                    placeItems: 'center',
                    boxShadow: isSettingsActive
                      ? (isDark ? '0 0 0 3px rgba(234, 88, 12, 0.25), 0 2px 8px rgba(0, 0, 0, 0.25)' : '0 0 0 3px rgba(234, 88, 12, 0.18), 0 2px 8px rgba(234, 88, 12, 0.08)')
                      : '0 2px 8px rgba(15, 23, 42, 0.05), inset 0 1px 1px rgba(255, 255, 255, 0.8)',
                    textDecoration: 'none',
                    flexShrink: 0,
                    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                  }}
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      transform: isSettingsActive ? 'rotate(45deg)' : 'rotate(0deg)',
                      transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
                    }}
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </Link>
                <button
                  type="button"
                  onClick={handleProfileNavigate}
                  aria-label="User Profile"
                  style={{
                    width: 32,
                    height: 32,
                    minWidth: 32,
                    minHeight: 32,
                    borderRadius: '50%',
                    background: profilePhotoUrl ? 'transparent' : 'linear-gradient(135deg, var(--brand-saffron) 0%, rgba(4, 106, 56, 0.8) 100%)',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 800,
                    fontSize: 11,
                    border: '1.5px solid #e2e8f0',
                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
                    cursor: 'pointer',
                    padding: 0,
                    overflow: 'hidden',
                    position: 'relative',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {profilePhotoUrl ? (
                    <img
                      src={profilePhotoUrl}
                      alt="Profile"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 15%', transform: 'scale(1.08)', transformOrigin: 'center 30%', borderRadius: '50%', display: 'block' }}
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  ) : profileInitial}
                </button>
              </>
            )}
            <button
              type="button"
              className="site-header__toggle"
              aria-expanded={menuOpen}
              aria-controls={MENU_ID}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((prev) => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 32,
                height: 32,
                minWidth: 32,
                minHeight: 32,
                padding: 0,
                borderRadius: '50%',
                background: menuOpen ? '#f0f9ff' : 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
                border: menuOpen ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
                color: menuOpen ? '#0284c7' : '#475569',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              <span className="sr-only">Toggle navigation</span>
              {menuOpen ? (
                <span style={{ fontSize: 13, fontWeight: 700, color: '#0284c7' }}>✕</span>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2.5, width: 13, alignItems: 'center' }}>
                  <div style={{ height: 1.8, background: '#475569', width: 13, borderRadius: 1 }} />
                  <div style={{ height: 1.8, background: '#475569', width: 13, borderRadius: 1 }} />
                  <div style={{ height: 1.8, background: '#475569', width: 13, borderRadius: 1 }} />
                </div>
              )}
            </button>
          </div>
        )}

        <AnimatePresence>
          {/* Desktop Primary Menu */}
          {!isMobile && isExpanded && (
            <motion.div
              key="primary-menu"
              id={MENU_ID}
              className="site-header__menu"
              initial={{ opacity: 0, x: 20, filter: 'blur(4px)' }}
              animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, x: 14, filter: 'blur(4px)' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <nav className="site-nav">
                <div className="site-nav__list">
                  {navLinks.map((link) => (
                    <NavItem
                      key={link.to}
                      to={link.to}
                      isActive={isRouteActive(pathname, link.to)}
                      onNavigate={isMobile ? () => setMenuOpen(false) : undefined}
                      isMobile={isMobile}
                    >
                      {link.label}
                    </NavItem>
                  ))}

                  {!isAdminLoginPage && !user && (
                    <NavItem
                      to="/login"
                      isActive={isRouteActive(pathname, '/login')}
                      onNavigate={isMobile ? () => setMenuOpen(false) : undefined}
                      isMobile={isMobile}
                    >
                      Login
                    </NavItem>
                  )}
                </div>

                {!isAdminLoginPage && (!user ? (
                  <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className="site-nav__cta">
                    <Link
                      to="/register"
                      {...getPrefetchProps('/register')}
                      className="haven-pill-btn"
                      onClick={isMobile ? () => setMenuOpen(false) : undefined}
                    >
                      Get Started
                    </Link>
                  </motion.div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: isMobile ? '100%' : undefined, flexShrink: 0 }}>
                    {!isMobile && (
                      <>
                        <NotificationBell userId={user.id} onOpenChange={setNotificationBellOpen} />
                        <Link
                          to={isSettingsActive ? '/dashboard' : '/dashboard/settings'}
                          {...getPrefetchProps(isSettingsActive ? '/dashboard' : '/dashboard/settings')}
                          onClick={handleSettingsToggle}
                          title={isSettingsActive ? 'Close Settings (Back to Dashboard)' : 'Settings'}
                          aria-label={isSettingsActive ? 'Close Settings' : 'Settings'}
                          style={{
                            position: 'relative',
                            width: 38,
                            height: 38,
                            borderRadius: '50%',
                            border: isSettingsActive
                              ? '2px solid #ea580c'
                              : '1px solid rgba(255, 255, 255, 0.75)',
                            background: isSettingsActive
                              ? (isDark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(255, 255, 255, 0.85)')
                              : 'rgba(255, 255, 255, 0.65)',
                            backdropFilter: 'blur(20px) saturate(180%)',
                            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                            boxShadow: isSettingsActive
                              ? (isDark ? '0 0 0 3px rgba(234, 88, 12, 0.25), 0 2px 8px rgba(0, 0, 0, 0.25)' : '0 0 0 3px rgba(234, 88, 12, 0.18), 0 2px 8px rgba(234, 88, 12, 0.08)')
                              : '0 2px 8px rgba(15, 23, 42, 0.04), inset 0 1px 1px rgba(255, 255, 255, 0.9)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            color: isSettingsActive ? '#ea580c' : '#1e293b',
                            textDecoration: 'none',
                            transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                            flexShrink: 0
                          }}
                          onMouseEnter={(e) => {
                            if (!isSettingsActive) {
                              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.95)'
                              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.88)'
                              e.currentTarget.style.boxShadow = '0 4px 14px rgba(15, 23, 42, 0.08), inset 0 1px 1px #ffffff'
                              e.currentTarget.style.transform = 'translateY(-1px)'
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isSettingsActive) {
                              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.75)'
                              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.65)'
                              e.currentTarget.style.boxShadow = '0 2px 8px rgba(15, 23, 42, 0.04), inset 0 1px 1px rgba(255, 255, 255, 0.9)'
                              e.currentTarget.style.transform = 'none'
                            }
                          }}
                        >
                          <svg
                            width="20"
                            height="20"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            style={{
                              transform: isSettingsActive ? 'rotate(45deg)' : 'rotate(0deg)',
                              transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
                            }}
                          >
                            <circle cx="12" cy="12" r="3" />
                            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                          </svg>
                        </Link>
                      </>
                    )}
                    <motion.div
                      ref={profileMenuRef}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="site-header__profile"
                      style={{ position: 'relative', width: isMobile ? '100%' : undefined, flexShrink: 0 }}
                    >
                    <button
                      type="button"
                      onClick={() => setProfileMenuOpen((prev) => !prev)}
                      style={{
                        position: 'relative',
                        width: isMobile ? '100%' : 'auto',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: isMobile ? '8px 12px 8px 8px' : '3px 12px 3px 4px',
                        borderRadius: isMobile ? 18 : 999,
                        border: profileMenuOpen
                          ? '1.5px solid rgba(0, 75, 147, 0.45)'
                          : '1px solid rgba(255, 255, 255, 0.75)',
                        background: isMobile
                          ? (profileMenuOpen ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.55)')
                          : (profileMenuOpen ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.65)'),
                        backdropFilter: 'blur(20px) saturate(180%)',
                        WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                        boxShadow: profileMenuOpen 
                          ? '0 6px 18px rgba(0, 75, 147, 0.12), inset 0 1px 1px #ffffff' 
                          : '0 2px 8px rgba(15, 23, 42, 0.04), inset 0 1px 1px rgba(255, 255, 255, 0.9)',
                        cursor: 'pointer',
                        transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                      }}
                      onMouseEnter={(e) => {
                        if (!profileMenuOpen) {
                          e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.95)'
                          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.88)'
                          e.currentTarget.style.boxShadow = '0 4px 14px rgba(15, 23, 42, 0.08), inset 0 1px 1px #ffffff'
                          e.currentTarget.style.transform = 'translateY(-1px)'
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!profileMenuOpen) {
                          e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.75)'
                          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.65)'
                          e.currentTarget.style.boxShadow = '0 2px 8px rgba(15, 23, 42, 0.04), inset 0 1px 1px rgba(255, 255, 255, 0.9)'
                          e.currentTarget.style.transform = 'none'
                        }
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                        {/* Avatar with Status Ring & Online Indicator */}
                        <div style={{ position: 'relative', width: 38, height: 38, flexShrink: 0 }}>
                          <div
                            className="site-header__profile-initial"
                            style={{
                              background: profilePhotoUrl ? '#f1f5f9' : 'linear-gradient(135deg, #0a1d53 0%, #004b93 100%)',
                              overflow: 'hidden',
                              position: 'relative',
                              borderRadius: '50%',
                              width: '100%',
                              height: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              boxShadow: '0 0 0 2px #ffffff, 0 2px 8px rgba(10, 29, 83, 0.15)',
                              color: '#ffffff',
                              fontWeight: 800,
                              fontSize: 14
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
                                  objectPosition: 'center 15%',
                                  transform: 'scale(1.08)',
                                  transformOrigin: 'center 30%',
                                  borderRadius: '50%',
                                  display: 'block'
                                }}
                                onError={(e) => { e.target.style.display = 'none'; }}
                              />
                            ) : profileInitial}
                          </div>
                          {/* Crisp Emerald Online Dot */}
                          <div style={{
                            position: 'absolute',
                            bottom: 0,
                            right: 0,
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            background: '#10b981',
                            border: '2px solid #ffffff',
                            boxShadow: '0 0 6px rgba(16, 185, 129, 0.7)'
                          }} />
                        </div>

                        {/* User Info with Clean Typography & Full Email */}
                        <div className="site-header__profile-meta" style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                          <div style={{
                            fontWeight: 800,
                            fontSize: 13.5,
                            color: '#0f172a',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            letterSpacing: '-0.01em',
                            lineHeight: 1.2
                          }}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {cleanDisplayName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')}
                            </span>
                            {isPremium && (
                              <span
                                title="Premium B2B Partner"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 12,
                                  lineHeight: 1,
                                  flexShrink: 0
                                }}
                              >
                                👑
                              </span>
                            )}
                          </div>
                          <span style={{
                            fontSize: 11.5,
                            color: '#64748b',
                            marginTop: 1.5,
                            fontWeight: 500,
                            maxWidth: isMobile ? 180 : 190,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}>
                            {user.email}
                          </span>
                        </div>
                      </div>

                      {/* Dropdown Chevron in Glass Pill */}
                      <div style={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: profileMenuOpen ? 'rgba(0, 75, 147, 0.1)' : 'rgba(10, 29, 83, 0.04)',
                        flexShrink: 0,
                        transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                      }}>
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 20 20"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                          style={{
                            transform: profileMenuOpen ? 'rotate(180deg)' : 'none',
                            transition: 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
                          }}
                        >
                          <path d="M5 7.5L10 12.5L15 7.5" stroke={profileMenuOpen ? '#004b93' : '#64748b'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>
                    </button>

                    {/* iOS 27 Ultra Glass Dropdown Flyout */}
                    <AnimatePresence>
                      {profileMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: isMobile ? 10 : 8, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: isMobile ? 8 : 6, scale: 0.96 }}
                          transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                          className="profile-dropdown-panel"
                          style={{
                            position: 'absolute',
                            ...(isMobile
                              ? { bottom: 'calc(100% + 10px)', left: 0, right: 0 }
                              : { top: 'calc(100% + 8px)', right: 0 }),
                            background: '#ffffff',
                            backgroundColor: '#ffffff',
                            borderRadius: 22,
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 25px 60px -12px rgba(15, 23, 42, 0.28), 0 0 0 1px rgba(0, 0, 0, 0.06)',
                            padding: '8px',
                            minWidth: isMobile ? 'auto' : 255,
                            zIndex: 999999
                          }}
                        >
                          {/* Item 1: View Profile */}
                          <button
                            type="button"
                            onClick={handleProfileNavigate}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 12px',
                              background: 'transparent',
                              border: 'none',
                              borderRadius: 14,
                              cursor: 'pointer',
                              transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = '#f8fafc';
                              e.currentTarget.style.boxShadow = '0 2px 10px rgba(10, 29, 83, 0.05)';
                              e.currentTarget.style.transform = 'translateY(-1px)';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'transparent';
                              e.currentTarget.style.boxShadow = 'none';
                              e.currentTarget.style.transform = 'none';
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                              <div style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                background: 'linear-gradient(135deg, rgba(0, 75, 147, 0.1) 0%, rgba(10, 29, 83, 0.06) 100%)',
                                color: '#004b93',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: '1px solid rgba(0, 75, 147, 0.15)',
                                flexShrink: 0
                              }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                                  <circle cx="12" cy="7" r="4" />
                                </svg>
                              </div>
                              <div>
                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.01em' }}>
                                  View Profile
                                </div>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 500, marginTop: 1 }}>
                                  Account details & credentials
                                </div>
                              </div>
                            </div>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="9 18 15 12 9 6" />
                            </svg>
                          </button>

                          {/* Item 2: Settings & Security */}
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              setMenuOpen(false);
                              navigate('/dashboard/settings');
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 12px',
                              background: 'transparent',
                              border: 'none',
                              borderRadius: 14,
                              cursor: 'pointer',
                              transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
                              marginTop: 2
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = '#f8fafc';
                              e.currentTarget.style.boxShadow = '0 2px 10px rgba(10, 29, 83, 0.05)';
                              e.currentTarget.style.transform = 'translateY(-1px)';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'transparent';
                              e.currentTarget.style.boxShadow = 'none';
                              e.currentTarget.style.transform = 'none';
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                              <div style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                background: 'linear-gradient(135deg, rgba(10, 29, 83, 0.1) 0%, rgba(0, 75, 147, 0.06) 100%)',
                                color: '#0a1d53',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: '1px solid rgba(10, 29, 83, 0.15)',
                                flexShrink: 0
                              }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="12" cy="12" r="3" />
                                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                                </svg>
                              </div>
                              <div>
                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.01em' }}>
                                  Settings & Security
                                </div>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 500, marginTop: 1 }}>
                                  Preferences, KYC & passwords
                                </div>
                              </div>
                            </div>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="9 18 15 12 9 6" />
                            </svg>
                          </button>

                          {/* Item: Report Issue / Raise Ticket */}
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              setMenuOpen(false);
                              if (typeof window !== 'undefined' && window.__openReportIssue) {
                                window.__openReportIssue({ section: 'Header & Navigation Bar' });
                              }
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 12px',
                              background: 'transparent',
                              border: 'none',
                              borderRadius: 14,
                              cursor: 'pointer',
                              transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = 'rgba(255, 237, 213, 0.65)';
                              e.currentTarget.style.boxShadow = '0 2px 10px rgba(234, 88, 12, 0.08)';
                              e.currentTarget.style.transform = 'translateY(-1px)';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'transparent';
                              e.currentTarget.style.boxShadow = 'none';
                              e.currentTarget.style.transform = 'translateY(0)';
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                              <div style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                background: 'linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%)',
                                border: '1px solid #fdba74',
                                display: 'grid',
                                placeItems: 'center',
                                color: '#c2410c',
                                flexShrink: 0
                              }}>
                                🚨
                              </div>
                              <div>
                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.01em' }}>
                                  Report an Issue
                                </div>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 500, marginTop: 1 }}>
                                  Auto-screenshot & diagnostics
                                </div>
                              </div>
                            </div>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="9 18 15 12 9 6" />
                            </svg>
                          </button>

                          {/* Frosted Divider */}
                          <div style={{ height: 1, background: 'rgba(10, 29, 83, 0.06)', margin: '6px 8px' }} />

                          {/* Item 3: Sign Out */}
                          <button
                            type="button"
                            onClick={handleLogout}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 12px',
                              background: 'transparent',
                              border: 'none',
                              borderRadius: 14,
                              cursor: 'pointer',
                              transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = 'rgba(254, 242, 242, 0.85)';
                              e.currentTarget.style.boxShadow = '0 2px 10px rgba(220, 38, 38, 0.08)';
                              e.currentTarget.style.transform = 'translateY(-1px)';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'transparent';
                              e.currentTarget.style.boxShadow = 'none';
                              e.currentTarget.style.transform = 'none';
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                              <div style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                background: 'rgba(239, 68, 68, 0.08)',
                                color: '#dc2626',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: '1px solid rgba(239, 68, 68, 0.15)',
                                flexShrink: 0
                              }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                  <polyline points="16 17 21 12 16 7" />
                                  <line x1="21" y1="12" x2="9" y2="12" />
                                </svg>
                              </div>
                              <div>
                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#dc2626', letterSpacing: '-0.01em' }}>
                                  Sign out
                                </div>
                                <div style={{ fontSize: 11, color: '#ef4444', fontWeight: 500, marginTop: 1 }}>
                                  End active session
                                </div>
                              </div>
                            </div>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fca5a5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="9 18 15 12 9 6" />
                            </svg>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                  </div>
                ))}
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </header>

    {/* Portalled Mobile Navigation Drawer & Backdrop */}
    {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {isMobile && menuOpen && (
          <>
            <motion.div
              key="mobile-drawer-backdrop"
              className="site-header__mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setMenuOpen(false)
                setProfileMenuOpen(false)
              }}
            />
            <motion.div
              key="mobile-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile Navigation"
              className="site-header__mobile-drawer"
              initial={{ opacity: 0, y: -20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* Drawer Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <BrandVideoLogo
                    width={38}
                    height={26}
                    style={{
                      borderRadius: 8,
                      boxShadow: '0 2px 8px rgba(10,29,83,0.14)',
                      flexShrink: 0
                    }}
                  />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 13, color: '#0f172a', letterSpacing: '-0.01em', textTransform: 'uppercase' }}>
                      Ashirwad Enterprises
                    </div>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: '#ff671f', letterSpacing: '0.04em' }}>
                      AUTHORIZED DISTRIBUTOR
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close menu"
                  style={{
                    width: 44,
                    height: 44,
                    minWidth: 44,
                    minHeight: 44,
                    borderRadius: '50%',
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    fontSize: 16,
                    fontWeight: 700
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Navigation Links - Professional Enterprise List (Icon-Free) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: '6px 0' }}>
                {navLinks.map((link) => {
                  const isActive = isRouteActive(pathname, link.to)
                  return (
                    <Link
                      key={link.to}
                      to={link.to}
                      onClick={() => setMenuOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        borderRadius: 14,
                        textDecoration: 'none',
                        background: isActive
                          ? (isDark ? 'rgba(234, 88, 12, 0.12)' : '#fff8f2')
                          : (isDark ? 'rgba(30, 41, 59, 0.5)' : '#f8fafc'),
                        border: isActive
                          ? '1.5px solid rgba(234, 88, 12, 0.45)'
                          : (isDark ? '1px solid rgba(51, 65, 85, 0.6)' : '1px solid #f1f5f9'),
                        color: isActive ? '#ea580c' : (isDark ? '#e2e8f0' : '#1e293b'),
                        fontWeight: isActive ? 800 : 600,
                        fontSize: 14,
                        transition: 'all 0.18s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {isActive && (
                          <span style={{
                            width: 3.5,
                            height: 14,
                            borderRadius: 99,
                            background: '#ea580c',
                            display: 'inline-block'
                          }} />
                        )}
                        <span style={{ letterSpacing: '-0.01em' }}>{link.label}</span>
                      </div>
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{
                          opacity: isActive ? 1 : (isDark ? 0.4 : 0.35),
                          transform: isActive ? 'translateX(2px)' : 'none',
                          transition: 'transform 0.18s ease'
                        }}
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </Link>
                  )
                })}
              </div>

              {/* User Section or Auth Actions */}
              {!isAdminLoginPage && (user ? (
                <div style={{
                  marginTop: 'auto',
                  paddingTop: 12,
                  borderTop: isDark ? '1px solid #26334d' : '1px solid #f1f5f9',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '11px 14px',
                    borderRadius: 16,
                    background: isDark ? '#1a2438' : 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                    border: isDark ? '1px solid #2d3b55' : '1px solid #e2e8f0'
                  }}>
                    <div style={{ position: 'relative', width: 38, height: 38, flexShrink: 0 }}>
                      <div style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: '50%',
                        overflow: 'hidden',
                        background: profilePhotoUrl ? '#f1f5f9' : 'linear-gradient(135deg, #0a1d53 0%, #004b93 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: 14
                      }}>
                        {profilePhotoUrl ? (
                          <img src={profilePhotoUrl} alt="User" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(e) => { e.target.style.display = 'none'; }} />
                        ) : profileInitial}
                      </div>
                      <div style={{
                        position: 'absolute',
                        bottom: 0,
                        right: 0,
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        background: '#10b981',
                        border: '1.5px solid #ffffff'
                      }} />
                    </div>
                    <div style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 13, fontWeight: 800, color: isDark ? '#ffffff' : '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {cleanDisplayName}
                        </span>
                        {isPremium && (
                          <span style={{
                            fontSize: 9.5,
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: 99,
                            background: 'rgba(234, 88, 12, 0.1)',
                            color: '#ea580c',
                            border: '1px solid rgba(234, 88, 12, 0.25)',
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase'
                          }}>
                            PRO
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: isDark ? '#94a3b8' : '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1 }}>
                        {user.email}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <Link
                      to={isSettingsActive ? '/dashboard' : '/dashboard/settings'}
                      onClick={() => setMenuOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '10px 14px',
                        borderRadius: 12,
                        background: isSettingsActive
                          ? (isDark ? 'rgba(234, 88, 12, 0.12)' : '#fff7ed')
                          : (isDark ? '#1e293b' : '#ffffff'),
                        border: isSettingsActive
                          ? '1.5px solid #ea580c'
                          : (isDark ? '1px solid #334155' : '1px solid #e2e8f0'),
                        fontSize: 13,
                        fontWeight: 700,
                        color: isSettingsActive ? '#ea580c' : (isDark ? '#e2e8f0' : '#334155'),
                        textDecoration: 'none',
                        boxShadow: isSettingsActive
                          ? '0 0 0 2px rgba(234, 88, 12, 0.15)'
                          : '0 1px 3px rgba(15, 23, 42, 0.04)',
                        transition: 'all 0.18s ease'
                      }}
                    >
                      Settings
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false)
                        handleLogout()
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '10px 14px',
                        borderRadius: 12,
                        background: isDark ? 'rgba(239, 68, 68, 0.1)' : '#fef2f2',
                        border: isDark ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid #fecaca',
                        fontSize: 13,
                        fontWeight: 700,
                        color: '#dc2626',
                        cursor: 'pointer',
                        transition: 'all 0.18s ease'
                      }}
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <Link
                    to="/login"
                    {...getPrefetchProps('/login')}
                    onClick={() => setMenuOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '11px',
                      borderRadius: 14,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      fontSize: 14,
                      fontWeight: 700,
                      color: '#1e293b',
                      textDecoration: 'none'
                    }}
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    {...getPrefetchProps('/register')}
                    onClick={() => setMenuOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '11px',
                      borderRadius: 14,
                      background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                      color: '#ffffff',
                      fontSize: 14,
                      fontWeight: 800,
                      textDecoration: 'none',
                      boxShadow: '0 4px 14px rgba(234, 88, 12, 0.25)'
                    }}
                  >
                    Get Started
                  </Link>
                </div>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>,
      document.body
    )}
    </>
  )
}

function NavItem({ to, children, isActive, onNavigate, special, isMobile }) {
  return (
    <motion.div whileHover={{ y: isMobile ? 0 : -1 }} whileTap={{ scale: 0.98 }} style={{ position: 'relative' }}>
      <Link
        to={to}
        {...getPrefetchProps(to)}
        onClick={onNavigate}
        className={classNames('site-nav__link', special && 'site-nav__link--special', isActive && 'site-nav__link--active')}
        style={{
          position: 'relative',
          zIndex: 1,
          color: isActive ? '#0f172a' : '#334155',
          fontWeight: isActive ? 700 : 600,
          textDecoration: 'none',
          borderBottom: 'none',
          outline: 'none',
          boxShadow: 'none',
          border: '1px solid transparent'
        }}
      >
        <span>{children}</span>
        {isMobile && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: isActive ? 0.9 : 0.45 }}>
            <polyline points="9 18 15 12 9 6" />
          </svg>
        )}
      </Link>
      {isActive && !isMobile && (
        <motion.div
          layoutId="havenActivePill"
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 9999,
            background: 'rgba(255, 255, 255, 0.92)',
            boxShadow: '0 2px 10px rgba(15, 23, 42, 0.08), inset 0 1px 1px #ffffff',
            border: '1px solid rgba(255, 255, 255, 0.95)',
            zIndex: 0,
            pointerEvents: 'none'
          }}
        />
      )}
    </motion.div>
  )
}

function isRouteActive(currentPath, targetPath) {
  if (targetPath === '/') {
    return currentPath === '/'
  }
  if (targetPath === '/dashboard') {
    return currentPath === '/dashboard' || currentPath === '/dashboard/home' || currentPath === '/dashboard/'
  }
  if (targetPath === '/dashboard/track') {
    return currentPath.startsWith('/dashboard/track') || currentPath.startsWith('/track')
  }
  if (targetPath === '/dashboard/products') {
    return currentPath.startsWith('/dashboard/products') || currentPath.startsWith('/products')
  }
  if (targetPath === '/dashboard/orders') {
    return currentPath.startsWith('/dashboard/orders') || currentPath.startsWith('/orders')
  }
  if (targetPath === '/dashboard/analytics') {
    return currentPath.startsWith('/dashboard/analytics') || currentPath.startsWith('/analytics')
  }
  return currentPath.startsWith(targetPath)
}

function truncateEmail(value) {
  if (!value) return ''
  if (value.length <= 22) return value
  const [local, domain = ''] = value.split('@')
  return `${local.slice(0, 10)}…@${domain}`
}

function classNames(...values) {
  return values.filter(Boolean).join(' ')
}
