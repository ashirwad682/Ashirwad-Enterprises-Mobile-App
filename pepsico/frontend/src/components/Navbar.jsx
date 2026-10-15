import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import BrandVideoLogo from './BrandVideoLogo'
import LogoColorSync from './LogoColorSync'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useBranding } from '../context/BrandingContext'
import NotificationBell from './NotificationBell'

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
  { to: '/dashboard', label: 'Dashboard' }
]

const MENU_ID = 'primary-navigation'

export default function Navbar() {
  const { distributorTitle } = useBranding()
  // Use the static logo image for color extraction
  const logoPoster = '/ashirwad_logo.png';
  const { pathname } = useLocation()
  const navigate = useNavigate()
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
  const isMobile = useMediaQuery('(max-width: 900px)')
  const profileMenuRef = useRef(null)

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

  return (
    <header className="site-header">
      {/* Sync theme with logo */}
      <LogoColorSync logoUrl={logoPoster} />
      <div className="site-header__inner">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          style={{ flex: 1, minWidth: 0 }}
        >
          <Link to="/" className="site-header__brand" style={{ gap: isMobile ? 10 : 14, minWidth: 0, alignItems: 'center' }}>
            <BrandVideoLogo
              width={isMobile ? 58 : 72}
              height={isMobile ? 38 : 46}
              style={{
                borderRadius: 12,
                boxShadow: '0 6px 18px rgba(10,29,83,0.14)',
                flexShrink: 0
              }}
            />
            <div className="site-header__brand-text" style={{ minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div style={{ fontSize: isMobile ? 14 : 17, fontWeight: 900, color: '#9a6b2e', letterSpacing: '0.8px', lineHeight: 1.1 }}>ASHIRWAD</div>
              <div style={{ fontWeight: 800, fontSize: isMobile ? 8.5 : 10.5, letterSpacing: isMobile ? '2px' : '3.2px', textTransform: 'uppercase', lineHeight: 1.1, color: '#9a6b2e' }}>ENTERPRISES</div>

              {/* Diamond divider — matches logo style */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, margin: '3px 0' }}>
                <div style={{ flex: 1, height: 1.2, background: 'rgba(154, 107, 46, 0.5)' }} />
                <span style={{ fontSize: 7, lineHeight: 1, color: '#9a6b2e' }}>◆</span>
                <div style={{ flex: 1, height: 1.2, background: 'rgba(154, 107, 46, 0.5)' }} />
              </div>
              <div className="site-header__brand-subtext" style={{ fontSize: isMobile ? 8.5 : 10.5, fontWeight: 900, letterSpacing: '1.4px', color: '#2c3e50', textTransform: 'uppercase', lineHeight: 1.1 }}>{distributorTitle}</div>
            </div>
          </Link>
        </motion.div>

        {isMobile && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
            {user && (
              <>
                <NotificationBell userId={user.id} />
                <button
                  type="button"
                  onClick={handleProfileNavigate}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    background: profilePhotoUrl ? 'transparent' : 'linear-gradient(135deg, var(--brand-saffron) 0%, rgba(4, 106, 56, 0.8) 100%)',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 800,
                    fontSize: 13,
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
              onClick={() => setMenuOpen((prev) => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 36,
                height: 36,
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
                <span style={{ fontSize: 16, fontWeight: 700, color: '#0284c7' }}>✕</span>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3.5, width: 16, alignItems: 'center' }}>
                  <div style={{ height: 2, background: '#475569', width: 16, borderRadius: 1 }} />
                  <div style={{ height: 2, background: '#475569', width: 16, borderRadius: 1 }} />
                  <div style={{ height: 2, background: '#475569', width: 16, borderRadius: 1 }} />
                </div>
              )}
            </button>
          </div>
        )}

        <AnimatePresence>
          {isMobile && menuOpen && (
            <motion.div
              key="mobile-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                setMenuOpen(false)
                setProfileMenuOpen(false)
              }}
              style={{
                position: 'fixed',
                inset: 0,
                top: 'var(--header-height, 68px)',
                background: 'rgba(10, 29, 83, 0.25)',
                backdropFilter: 'blur(10px)',
                WebkitBackdropFilter: 'blur(10px)',
                zIndex: 998
              }}
            />
          )}

          {(!isMobile || menuOpen) && (
            <motion.div
              key="primary-menu"
              id={MENU_ID}
              className="site-header__menu"
              initial={isMobile ? { opacity: 0, y: -16, scale: 0.98 } : false}
              animate={isMobile ? { opacity: 1, y: 0, scale: 1 } : false}
              exit={isMobile ? { opacity: 0, y: -16, scale: 0.98 } : undefined}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <nav className="site-nav">
                <div className="site-nav__list">
                  {NAV_LINKS.map((link) => (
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

                  {!user && (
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

                {!user ? (
                  <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} className="site-nav__cta">
                    <Link
                      to="/register"
                      className="btn"
                      style={{
                        padding: '10px 24px',
                        fontSize: 14,
                        background: 'linear-gradient(135deg, var(--brand-saffron) 0%, var(--brand-amber) 100%)',
                        boxShadow: '0 14px 32px rgba(255,103,31,0.24)'
                      }}
                      onClick={isMobile ? () => setMenuOpen(false) : undefined}
                    >
                      Get Started
                    </Link>
                  </motion.div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: isMobile ? '100%' : undefined }}>
                    {!isMobile && (
                      <NotificationBell userId={user.id} />
                    )}
                    <motion.div
                      ref={profileMenuRef}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="site-header__profile"
                      style={{ position: 'relative', width: isMobile ? '100%' : undefined }}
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
                        padding: isMobile ? '9px 14px 9px 9px' : '4px 14px 4px 5px',
                        borderRadius: isMobile ? 18 : 999,
                        border: profileMenuOpen
                          ? '1px solid rgba(0, 75, 147, 0.35)'
                          : '1px solid rgba(255, 255, 255, 0.8)',
                        background: isMobile
                          ? (profileMenuOpen ? 'rgba(255, 255, 255, 0.48)' : 'rgba(255, 255, 255, 0.32)')
                          : (profileMenuOpen ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 255, 255, 0.65)'),
                        backdropFilter: 'blur(28px) saturate(200%)',
                        WebkitBackdropFilter: 'blur(28px) saturate(200%)',
                        boxShadow: profileMenuOpen 
                          ? '0 12px 28px rgba(0, 75, 147, 0.12), inset 0 1px 1.5px rgba(255, 255, 255, 0.95)' 
                          : '0 4px 18px rgba(10, 29, 83, 0.05), inset 0 1px 1px rgba(255, 255, 255, 0.85)',
                        cursor: 'pointer',
                        transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
                      }}
                      onMouseEnter={(e) => {
                        if (!profileMenuOpen) {
                          e.currentTarget.style.borderColor = 'rgba(0, 75, 147, 0.25)'
                          e.currentTarget.style.boxShadow = '0 6px 20px rgba(10, 29, 83, 0.08), inset 0 1px 1.5px rgba(255, 255, 255, 0.95)'
                          e.currentTarget.style.transform = 'translateY(-1px)'
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!profileMenuOpen) {
                          e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.8)'
                          e.currentTarget.style.boxShadow = '0 4px 18px rgba(10, 29, 83, 0.05), inset 0 1px 1px rgba(255, 255, 255, 0.85)'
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
                          style={{
                            position: 'absolute',
                            ...(isMobile
                              ? { bottom: 'calc(100% + 10px)', left: 0, right: 0 }
                              : { top: 'calc(100% + 8px)', right: 0 }),
                            background: isMobile
                              ? 'rgba(255, 255, 255, 0.52)'
                              : 'rgba(255, 255, 255, 0.78)',
                            backdropFilter: 'blur(36px) saturate(220%)',
                            WebkitBackdropFilter: 'blur(36px) saturate(220%)',
                            borderRadius: 22,
                            border: '1px solid rgba(255, 255, 255, 0.85)',
                            boxShadow: '0 24px 56px -12px rgba(10, 29, 83, 0.2), 0 4px 20px rgba(0, 0, 0, 0.04), inset 0 1px 1.5px rgba(255, 255, 255, 0.95)',
                            padding: '8px',
                            minWidth: isMobile ? 'auto' : 255,
                            zIndex: 99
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
                              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.85)';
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
                              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.85)';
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
                )}
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  )
}

function NavItem({ to, children, isActive, onNavigate, special, isMobile }) {
  return (
    <motion.div whileHover={{ y: isMobile ? 0 : -2 }} whileTap={{ scale: 0.98 }}>
      <Link
        to={to}
        onClick={onNavigate}
        className={classNames('site-nav__link', special && 'site-nav__link--special', isActive && 'site-nav__link--active')}
      >
        <span>{children}</span>
        {isMobile && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: isActive ? 0.9 : 0.45 }}>
            <polyline points="9 18 15 12 9 6" />
          </svg>
        )}
      </Link>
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
