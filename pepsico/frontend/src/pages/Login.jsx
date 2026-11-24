import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { motion } from 'framer-motion'
import DynamicGlassBackground, { SplitDateTimeBar, GlassRememberMe, BrandLogoBadge } from '../components/DynamicGlassBackground'
import {
  recordSessionTelemetry,
  requestDeviceGpsLocation,
  watchDeviceGpsLocation
} from '../lib/sessionTelemetry'
import { useBranding } from '../context/BrandingContext'

const rawApiBase = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5001');
const API_BASE = rawApiBase.replace(/\/$/, ''); // Remove trailing slash if present

export default function Login() {
  const { authorizedTitle } = useBranding()
  const [email, setEmail] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('remembered_user_email') || ''
    }
    return ''
  })
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [resetLoading, setResetLoading] = useState(false)
  const [rememberMe, setRememberMe] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('remember_me_preference') !== 'false'
    }
    return true
  })
  const navigate = useNavigate()
  const location = useLocation()
  const errorRef = useRef(null)
  const passwordInputRef = useRef(null)

  // Smooth auto-focus: if email is already remembered, focus password input
  useEffect(() => {
    if (email && passwordInputRef.current) {
      const timer = setTimeout(() => {
        passwordInputRef.current?.focus()
      }, 250)
      return () => clearTimeout(timer)
    }
  }, [])

  const handleRememberMeChange = (checked) => {
    setRememberMe(checked)
    try {
      localStorage.setItem('remember_me_preference', checked ? 'true' : 'false')
      if (checked && email.trim()) {
        localStorage.setItem('remembered_user_email', email.trim().toLowerCase())
      } else if (!checked) {
        localStorage.removeItem('remembered_user_email')
      }
    } catch (_) {}
  }

  // ✦ Location Verification State
  // Status: 'requesting' | 'granted' | 'denied'
  const [locationStatus, setLocationStatus] = useState('requesting')
  const [locationData, setLocationData] = useState(null)
  const [locationError, setLocationError] = useState(null)
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false)

  // Auto-scroll to error when it appears
  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [error])

  // ✦ Request Live Device GPS Location (Strict Accurate Hardware Enforcement)
  const requestLocation = async (isBackground = false) => {
    if (!isBackground) {
      setLocationStatus('requesting')
      setLocationError(null)
    } else {
      setIsUpdatingLocation(true)
    }

    try {
      const gpsResult = await requestDeviceGpsLocation(true) // strict hardware GPS
      if (gpsResult && gpsResult.latitude && gpsResult.longitude && gpsResult.is_gps) {
        setLocationData(gpsResult)
        setLocationStatus('granted')
        setLocationError(null)
      } else {
        throw new Error('Valid GPS coordinates could not be retrieved.')
      }
    } catch (gpsErr) {
      console.warn('[Login] Device GPS unavailable/denied:', gpsErr?.message)
      // Strictly lock out login and clear stale location if GPS permission denied or unavailable
      setLocationData(null)
      setLocationStatus('denied')
      try {
        sessionStorage.removeItem('pep_gps_location')
      } catch (_) {}
      setLocationError(
        gpsErr?.message || 'Device location permission is mandatory. Please allow location access in your browser to sign in.'
      )
    } finally {
      setIsUpdatingLocation(false)
    }
  }

  useEffect(() => {
    // Initial fetch with strict GPS requirement
    requestLocation()

    // Setup live watchPosition so continuous location changes are tracked
    const cleanupWatch = watchDeviceGpsLocation(
      (newLoc) => {
        if (newLoc && newLoc.latitude && newLoc.is_gps) {
          setLocationData(newLoc)
          setLocationStatus('granted')
          setLocationError(null)
        }
      },
      (err) => {
        if (err?.code === 1) { // PERMISSION_DENIED
          setLocationData(null)
          setLocationStatus('denied')
          try {
            sessionStorage.removeItem('pep_gps_location')
          } catch (_) {}
        }
      }
    )

    // Listen to live permission changes (e.g. when user toggles permission in Chrome address bar or site settings)
    if (typeof navigator !== 'undefined' && navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' }).then(permissionStatus => {
        // Immediate status check
        if (permissionStatus.state === 'denied') {
          setLocationStatus('denied')
          setLocationData(null)
          try {
            sessionStorage.removeItem('pep_gps_location')
          } catch (_) {}
        } else if (permissionStatus.state === 'granted') {
          requestLocation()
        }

        permissionStatus.onchange = () => {
          if (permissionStatus.state === 'granted') {
            requestLocation()
          } else if (permissionStatus.state === 'denied') {
            setLocationStatus('denied')
            setLocationData(null)
            try {
              sessionStorage.removeItem('pep_gps_location')
            } catch (_) {}
            setLocationError('Location permission is blocked. Please click the lock or location icon in your browser address bar to allow location.')
          } else if (permissionStatus.state === 'prompt') {
            setLocationStatus('prompt')
            setLocationData(null)
            requestLocation()
          }
        }
      }).catch(() => {})
    }

    // Check if user was logged out due to new login on another device
    const notice = sessionStorage.getItem('session_revoked_notice')
    if (notice) {
      setError(notice)
      sessionStorage.removeItem('session_revoked_notice')
    }

    return () => {
      cleanupWatch()
    }
  }, [])

  // Strict check: only genuine GPS with latitude and longitude allows login
  const isLocationGranted = locationStatus === 'granted' && Boolean(locationData?.latitude && locationData?.longitude && locationData?.is_gps)

  // Forgot password handler
  async function handleForgotPassword(e) {
    e.preventDefault();
    setError(null);
    setResetSent(false);
    setResetLoading(true);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setError('Please enter your email to reset password.');
      setResetLoading(false);
      return;
    }

    try {
      // Check if email is registered in public.users table
      const checkRes = await fetch(`${API_BASE}/api/auth/check-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail })
      });

      if (!checkRes.ok) {
        const errorData = await checkRes.json().catch(() => ({}));
        throw new Error(errorData.error || 'Email address is not registered.');
      }

      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: window.location.origin + '/reset-password'
      });

      if (error) {
        throw new Error(error.message || 'Failed to send reset email.');
      } else {
        setResetSent(true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setResetLoading(false);
    }
  }

  // Redirect to dashboard if already logged in (e.g., after Google OAuth)
  useEffect(() => {
    let mounted = true;
    // If user was redirected here with a revocation notice, do not auto-redirect back to dashboard
    if (sessionStorage.getItem('session_revoked_notice')) {
      return;
    }
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      if (sessionStorage.getItem('session_revoked_notice')) return;
      if (session?.user) {
        recordSessionTelemetry(session.user.id, locationData).catch(() => {});
        navigate('/dashboard', { replace: true });
      } else {
        supabase.auth.getUser().then(({ data }) => {
          if (!mounted) return;
          if (sessionStorage.getItem('session_revoked_notice')) return;
          if (data.user) {
            recordSessionTelemetry(data.user.id, locationData).catch(() => {});
            navigate('/dashboard', { replace: true });
          }
        });
      }
    });
    return () => { mounted = false };
  }, [navigate]); // Only trigger on navigate mount, not on every continuous coordinate change

  async function resolveActiveLocation() {
    if (locationData && locationData.latitude && locationData.longitude && locationData.is_gps) {
      return locationData
    }
    try {
      const gps = await requestDeviceGpsLocation(true)
      if (gps && gps.latitude && gps.longitude && gps.is_gps) {
        setLocationData(gps)
        setLocationStatus('granted')
        setLocationError(null)
        return gps
      }
    } catch (_) {}

    setLocationData(null)
    setLocationStatus('denied')
    return null
  }

  async function signIn(e) {
    e.preventDefault()
    setError(null)

    const trimmedEmail = email.trim().toLowerCase()
    const trimmedPassword = password.trim()
    
    if (!trimmedEmail || !trimmedPassword) {
      setError('Email and password are required')
      return
    }

    setLoading(true)

    // ✦ Strict GPS location verification gate: never allow login without genuine GPS
    if (!isLocationGranted) {
      const activeLoc = await resolveActiveLocation()
      if (!activeLoc || !activeLoc.latitude || !activeLoc.is_gps) {
        setLoading(false)
        setError('📍 Accurate device GPS location is strictly required to sign in. Please allow location access in your browser to proceed.')
        setLocationStatus('denied')
        return
      }
    }

    const { data, error } = await supabase.auth.signInWithPassword({ 
      email: trimmedEmail, 
      password: trimmedPassword 
    })
    
    setLoading(false)
    
    if (error) {
      const msg = error.message.toLowerCase()
      if (msg.includes('email not confirmed')) {
        setError('Your email needs to be confirmed. Please contact admin to verify your account.')
      } else if (msg.includes('invalid login credentials') || msg.includes('invalid') || msg.includes('credentials')) {
        setError('Invalid email or password. Please check and try again.')
      } else if (msg.includes('user not found')) {
        setError('No account found with this email. Please register first.')
      } else if (msg.includes('email')) {
        setError('Email issue: ' + error.message)
      } else {
        setError(error.message || 'Login failed. Please try again.')
      }
      return
    }

    if (!data?.user) {
      setError('Login failed. Please try again.')
      return
    }

    // ✦ Single-Session Enforcement
    try {
      await supabase.auth.signOut({ scope: 'others' })
    } catch (_) {}

    // Pre-cache user profile (including premium status) so dashboard opens instantly
    try {
      const { data: dbProfile } = await supabase
        .from('users')
        .select('full_name, profile_photo_url, profile_photo_path')
        .eq('id', data.user.id)
        .maybeSingle()

      const fullName = dbProfile?.full_name || (data.user.user_metadata?.full_name || data.user.user_metadata?.name || (data.user.email || 'User').split('@')[0] || 'User').trim()
      const isPremiumUser = Boolean(fullName && (fullName.includes('[PREMIUM]') || fullName.includes('[PREMIUM:')))

      const initialProfile = {
        id: data.user.id,
        email: (data.user.email || '').toLowerCase(),
        full_name: fullName,
        profile_photo_url: dbProfile?.profile_photo_url || '',
        profile_photo_path: dbProfile?.profile_photo_path || '',
        role: 'user',
        is_verified: true,
        is_premium: isPremiumUser
      }
      localStorage.setItem('user_profile', JSON.stringify(initialProfile))
    } catch (_) {}

    // ✦ Record live telemetry with verified GPS/Network location for fresh login
    try {
      await recordSessionTelemetry(data.user.id, activeLoc || locationData, true);
    } catch (_) {}

    // ✦ Remember Me Persistence (auto-fills email on next visit if checked)
    try {
      if (rememberMe) {
        localStorage.setItem('remembered_user_email', trimmedEmail)
        localStorage.setItem('remember_me_preference', 'true')
      } else {
        localStorage.removeItem('remembered_user_email')
        localStorage.setItem('remember_me_preference', 'false')
      }
    } catch (_) {}

    navigate('/dashboard')
  }

  // Google Sign-In handler (Strict GPS Location Enforcement)
  async function handleGoogleSignIn(e) {
    e.preventDefault();
    setError(null);

    if (!isLocationGranted) {
      const activeLoc = await resolveActiveLocation();
      if (!activeLoc || !activeLoc.latitude || !activeLoc.is_gps) {
        setError('📍 Accurate device GPS location is required to sign in with Google. Please allow location access in your browser to proceed.');
        setLocationStatus('denied');
        return;
      }
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google' });
      if (error) throw error;
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
      setLoading(false);
    }
  }

  return (
    <DynamicGlassBackground>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        style={{ width: '100%', maxWidth: 430, position: 'relative', zIndex: 1 }}
      >
        <div style={{
          background: 'rgba(255, 255, 255, 0.04)',
          backdropFilter: 'blur(7px)',
          WebkitBackdropFilter: 'blur(7px)',
          borderRadius: 28,
          border: '1.5px solid rgba(255, 255, 255, 0.32)',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.5)',
          padding: 'clamp(20px, 5vw, 26px) clamp(16px, 4vw, 26px)',
          boxSizing: 'border-box',
          color: '#ffffff'
        }}>
          {/* Unified Live Date - Brand Logo - Live Time Header */}
          <SplitDateTimeBar />

          {/* Brand Title & Headings */}
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            <Link to="/" style={{ textDecoration: 'none', display: 'inline-block' }}>
              <h2 style={{
                margin: 0,
                color: '#d49b38',
                fontSize: 19,
                fontWeight: 800,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                fontFamily: "'Inter', sans-serif",
                textShadow: '0 1px 3px rgba(0, 0, 0, 0.35)'
              }}>
                Ashirwad Enterprises
              </h2>
            </Link>

            <div style={{
              width: 36,
              height: 2,
              background: 'linear-gradient(90deg, transparent, #d6b880, transparent)',
              margin: '7px auto 8px',
              borderRadius: 2
            }} />

            <p style={{
              color: 'rgba(255, 255, 255, 0.82)',
              margin: '0 0 3px 0',
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: '0.14em',
              textTransform: 'uppercase'
            }}>
              {authorizedTitle}
            </p>
            <p style={{
              color: 'rgba(255, 255, 255, 0.92)',
              margin: 0,
              fontSize: 13,
              fontWeight: 500
            }}>
              Sign in to your account
            </p>
          </div>

          {/* ✦ STRICT LOCATION VERIFICATION CARD */}
          <div style={{ marginBottom: 16 }}>
            {locationStatus === 'requesting' && !isLocationGranted ? (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                padding: '11px 14px',
                borderRadius: 14,
                background: 'rgba(59, 130, 246, 0.12)',
                border: '1px solid rgba(59, 130, 246, 0.35)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)'
              }}>
                <span style={{
                  display: 'inline-block',
                  width: 14,
                  height: 14,
                  border: '2px solid rgba(59, 130, 246, 0.4)',
                  borderTopColor: '#60a5fa',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite'
                }} />
                <span style={{ fontSize: 12, color: '#93c5fd', fontWeight: 600 }}>
                  Detecting live accurate GPS location...
                </span>
              </div>
            ) : !isLocationGranted ? (
              <div style={{
                padding: '12px 14px',
                borderRadius: 14,
                background: 'rgba(239, 68, 68, 0.16)',
                border: '1.2px solid rgba(248, 113, 113, 0.45)',
                boxShadow: '0 4px 16px rgba(220, 38, 38, 0.15)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)'
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span style={{ fontSize: 18, lineHeight: 1 }}>📍</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fca5a5' }}>
                      Device Location Access Required
                    </div>
                    <div style={{ fontSize: 11, color: '#fee2e2', marginTop: 3, lineHeight: 1.45 }}>
                      Sign-in is locked until your browser permits live device GPS location verification.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => requestLocation()}
                  style={{
                    width: '100%',
                    marginTop: 10,
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                    color: '#ffffff',
                    fontSize: 12,
                    fontWeight: 700,
                    border: '1px solid rgba(254, 202, 202, 0.35)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    boxShadow: '0 2px 8px rgba(220, 38, 38, 0.35)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <span>📍 Allow / Retry Location Access</span>
                </button>
              </div>
            ) : locationData ? (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.12) 0%, rgba(16, 185, 129, 0.06) 100%)',
                border: '1px solid rgba(134, 239, 172, 0.35)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
                transition: 'all 0.3s ease'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span style={{ fontSize: 15, flexShrink: 0 }}>📍</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#86efac',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      textShadow: '0 1px 2px rgba(0,0,0,0.4)'
                    }}>
                      {locationData.location_label || `${locationData.city || ''}, ${locationData.state || ''}, ${locationData.country || ''}`.replace(/^, |, $/g, '') || 'Live Verified GPS'}
                    </div>
                    <div style={{ fontSize: 10, color: 'rgba(255, 255, 255, 0.85)', marginTop: 1 }}>
                      GPS: {Number(locationData.latitude).toFixed(4)}°, {Number(locationData.longitude).toFixed(4)}° {locationData.accuracy ? `(±${locationData.accuracy}m)` : ''} • Security Active
                    </div>
                  </div>
                </div>
                <span style={{
                  fontSize: 10,
                  fontWeight: 800,
                  color: isUpdatingLocation ? '#93c5fd' : '#4ade80',
                  background: isUpdatingLocation ? 'rgba(59, 130, 246, 0.25)' : 'rgba(34, 197, 94, 0.22)',
                  border: isUpdatingLocation ? '1px solid rgba(147, 197, 253, 0.4)' : '1px solid rgba(74, 222, 128, 0.4)',
                  padding: '2px 7px',
                  borderRadius: 999,
                  flexShrink: 0,
                  transition: 'all 0.2s ease'
                }}>
                  {isUpdatingLocation ? '• UPDATING…' : '✓ VERIFIED'}
                </span>
              </div>
            ) : null}
          </div>

          {/* Spinner animation */}
          <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>

          {/* Login Form */}
          <form onSubmit={signIn} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ position: 'relative' }}>
                <input
                  type="email"
                  className="glass-auth-input"
                  placeholder="User Name / Email"
                  value={email}
                  onChange={(e) => {
                    const val = e.target.value
                    setEmail(val)
                    if (rememberMe && val.trim()) {
                      try {
                        localStorage.setItem('remembered_user_email', val.trim().toLowerCase())
                      } catch (_) {}
                    }
                  }}
                  required
                  disabled={loading}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '12px 42px 12px 16px',
                    border: '1.2px solid rgba(255, 255, 255, 0.35)',
                    borderRadius: 14,
                    fontSize: 16,
                    color: '#ffffff',
                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                    cursor: loading ? 'not-allowed' : 'text',
                    outline: 'none',
                    transition: 'border-color 0.2s ease, background-color 0.2s ease'
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = 'rgba(255, 255, 255, 0.85)';
                    e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.09)';
                    e.target.style.boxShadow = '0 0 0 3px rgba(56, 189, 248, 0.25)';
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = 'rgba(255, 255, 255, 0.35)';
                    e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
                    e.target.style.boxShadow = 'none';
                  }}
                />
                <span style={{
                  position: 'absolute',
                  right: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  opacity: 0.8,
                  pointerEvents: 'none',
                  fontSize: 16
                }}>
                  👤
                </span>
              </div>
            </div>

            <div>
              <div style={{ position: 'relative' }}>
                <input
                  ref={passwordInputRef}
                  type={showPassword ? 'text' : 'password'}
                  className="glass-auth-input"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '12px 42px 12px 16px',
                    border: '1.2px solid rgba(255, 255, 255, 0.35)',
                    borderRadius: 14,
                    fontSize: 16,
                    color: '#ffffff',
                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                    cursor: loading ? 'not-allowed' : 'text',
                    outline: 'none',
                    transition: 'border-color 0.2s ease, background-color 0.2s ease'
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = 'rgba(255, 255, 255, 0.85)';
                    e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.09)';
                    e.target.style.boxShadow = '0 0 0 3px rgba(56, 189, 248, 0.25)';
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = 'rgba(255, 255, 255, 0.35)';
                    e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
                    e.target.style.boxShadow = 'none';
                  }}
                />
                <span
                  onClick={() => setShowPassword((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    cursor: 'pointer',
                    userSelect: 'none',
                    fontSize: 16,
                    color: '#ffffff',
                    opacity: 0.85,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 4
                  }}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={0}
                  role="button"
                >
                  {showPassword ? '🙈' : '👁️'}
                </span>
              </div>
            </div>

            {/* Remember Me & Forgot Password Row (Matching reference design) */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '2px 0 2px' }}>
              <GlassRememberMe
                checked={rememberMe}
                onChange={handleRememberMeChange}
                id="user-remember-me"
              />

              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={resetLoading}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#93c5fd',
                  cursor: resetLoading ? 'not-allowed' : 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  padding: 0,
                  textDecoration: 'none'
                }}
              >
                {resetLoading ? 'Sending...' : 'Forgot password?'}
              </button>
            </div>

            {location.state?.deactivationNotice && !error && (
              <div style={{
                background: 'rgba(22, 101, 52, 0.35)',
                border: '1.5px solid rgba(134, 239, 172, 0.4)',
                color: '#dcfce7',
                padding: '10px 14px',
                borderRadius: 12,
                fontSize: 12.5,
                lineHeight: 1.5,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                marginBottom: 4
              }}>
                <span style={{ fontSize: 16 }}>🔒</span>
                <div>
                  <strong>Account Paused Successfully.</strong>
                  <div style={{ fontSize: 11.5, color: '#86efac', marginTop: 2 }}>
                    {location.state?.duration ? `Paused for: ${location.state.duration}. ` : ''}
                    Simply enter your email and password below to instantly reactivate and log back in.
                  </div>
                </div>
              </div>
            )}

            {error && <div ref={errorRef} className="alert error" style={{ fontSize: 12.5, padding: '8px 12px', borderRadius: 8, background: 'rgba(239, 68, 68, 0.25)', border: '1px solid rgba(248, 113, 113, 0.4)', color: '#fee2e2' }}>{error}</div>}
            {resetSent && <div className="alert success" style={{ fontSize: 12.5, padding: '8px 12px', borderRadius: 8, background: 'rgba(34, 197, 94, 0.25)', border: '1px solid rgba(134, 239, 172, 0.4)', color: '#dcfce7' }}>Password reset email sent! Check your inbox.</div>}

            {/* Primary Animated Brand Button (Disabled until accurate device GPS is granted) */}
            <motion.button
              type="submit"
              disabled={loading || !isLocationGranted}
              className={isLocationGranted ? "brand-animated-btn" : ""}
              whileHover={!loading && isLocationGranted ? { scale: 1.025 } : {}}
              whileTap={!loading && isLocationGranted ? { scale: 0.975 } : {}}
              style={{
                width: '100%',
                padding: '13px 18px',
                borderRadius: 14,
                fontSize: 16,
                cursor: (loading || !isLocationGranted) ? 'not-allowed' : 'pointer',
                marginTop: 4,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.25s ease',
                ...(!isLocationGranted ? {
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1.2px solid rgba(255, 255, 255, 0.18)',
                  color: 'rgba(255, 255, 255, 0.45)',
                  boxShadow: 'none'
                } : {})
              }}
            >
              <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {loading ? (
                  <>
                    <span style={{
                      display: 'inline-block',
                      width: 16,
                      height: 16,
                      border: '2px solid rgba(255, 255, 255, 0.35)',
                      borderTopColor: '#ffffff',
                      borderRadius: '50%',
                      animation: 'spin 0.8s linear infinite'
                    }} />
                    <span>Signing in...</span>
                  </>
                ) : !isLocationGranted ? (
                  <>
                    <span style={{ fontSize: 14 }}>🔒</span>
                    <span style={{ fontWeight: 600 }}>Allow Location to Login</span>
                  </>
                ) : (
                  <>
                    <span>Login</span>
                    <span style={{ fontSize: 16, display: 'inline-block' }}>➔</span>
                  </>
                )}
              </span>
            </motion.button>
          </form>

          {/* OR Divider */}
          <div style={{ display: 'flex', alignItems: 'center', margin: '16px 0 14px', gap: 10 }}>
            <div style={{ flex: 1, height: 1, backgroundColor: 'rgba(255, 255, 255, 0.25)' }} />
            <span style={{ fontSize: 10.5, color: 'rgba(255, 255, 255, 0.65)', fontWeight: 600, letterSpacing: '0.06em' }}>OR</span>
            <div style={{ flex: 1, height: 1, backgroundColor: 'rgba(255, 255, 255, 0.25)' }} />
          </div>

          {/* Google Sign In Section (Gated by GPS Location) */}
          <div>
            <motion.button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading || !isLocationGranted}
              whileHover={!loading && isLocationGranted ? { scale: 1.015, backgroundColor: 'rgba(255, 255, 255, 0.22)' } : {}}
              whileTap={!loading && isLocationGranted ? { scale: 0.98 } : {}}
              style={{
                width: '100%',
                padding: '11px 16px',
                borderRadius: 14,
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1.2px solid rgba(255, 255, 255, 0.28)',
                color: !isLocationGranted ? 'rgba(255, 255, 255, 0.4)' : '#ffffff',
                opacity: !isLocationGranted ? 0.45 : 1,
                fontSize: 13.5,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                cursor: (loading || !isLocationGranted) ? 'not-allowed' : 'pointer',
                boxShadow: !isLocationGranted ? 'none' : '0 4px 14px rgba(0, 0, 0, 0.15)',
                transition: 'all 0.2s ease'
              }}
              title={!isLocationGranted ? "Accurate GPS device location permission is required to sign in" : "Sign in with Google"}
            >
              <svg width="17" height="17" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>Sign in with Google</span>
            </motion.button>
          </div>

          {/* Registration Link (matching reference image) */}
          <div style={{ marginTop: 18, textAlign: 'center', fontSize: 13, color: 'rgba(255, 255, 255, 0.85)' }}>
            Don't have an account?{' '}
            <Link to="/register" style={{ color: '#ffffff', fontWeight: 700, textDecoration: 'underline' }}>
              Signup
            </Link>
          </div>
        </div>
      </motion.div>
    </DynamicGlassBackground>
  )
}
