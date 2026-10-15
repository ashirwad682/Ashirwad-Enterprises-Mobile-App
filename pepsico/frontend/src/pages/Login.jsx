import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { motion } from 'framer-motion'
import BrandVideoLogo from '../components/BrandVideoLogo'
import {
  recordSessionTelemetry,
  requestDeviceGpsLocation,
  watchDeviceGpsLocation,
  fetchIpLocationFallback
} from '../lib/sessionTelemetry'
import { useBranding } from '../context/BrandingContext'

const rawApiBase = import.meta.env.VITE_API_BASE || 'http://localhost:5001';
const API_BASE = rawApiBase.replace(/\/$/, ''); // Remove trailing slash if present

export default function Login() {
  const { authorizedTitle } = useBranding()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [resetLoading, setResetLoading] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const errorRef = useRef(null)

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

  // ✦ Request Live Device GPS Location with seamless non-blocking fallback
  const requestLocation = async (isBackground = false) => {
    if (!isBackground && !locationData) {
      setLocationStatus('requesting')
      setLocationError(null)
    } else if (locationData) {
      setIsUpdatingLocation(true)
    }

    try {
      const gpsResult = await requestDeviceGpsLocation()
      if (gpsResult && (gpsResult.latitude || gpsResult.location_label || gpsResult.city)) {
        setLocationData(gpsResult)
        setLocationStatus('granted')
        setLocationError(null)
      } else {
        throw new Error('Valid location coordinates could not be retrieved.')
      }
    } catch (gpsErr) {
      console.warn('[Login] Device GPS unavailable/denied:', gpsErr.message)
      // Never strip existing location if a background update fails
      if (!locationData) {
        // Attempt immediate network/IP geolocation fallback
        try {
          const ipFallback = await fetchIpLocationFallback()
          if (ipFallback) {
            setLocationData(ipFallback)
            setLocationStatus('granted')
            setLocationError(null)
            return
          }
        } catch (_) {}

        setLocationStatus('denied')
        setLocationError(gpsErr.message || 'Location permission is required to sign in. Please enable location access.')
      }
    } finally {
      setIsUpdatingLocation(false)
    }
  }

  // Explicit action for user to use IP/network location
  const handleUseNetworkLocation = async () => {
    setLocationStatus('requesting')
    setLocationError(null)
    try {
      const ipFallback = await fetchIpLocationFallback()
      if (ipFallback) {
        setLocationData(ipFallback)
        setLocationStatus('granted')
        setLocationError(null)
      } else {
        throw new Error('Could not resolve network location.')
      }
    } catch (err) {
      setLocationStatus('denied')
      setLocationError('Unable to determine network location. Please enable location permission.')
    }
  }

  useEffect(() => {
    // Initial fetch
    requestLocation()

    // Setup live watchPosition so continuous location changes are tracked smoothly without locking UI
    const cleanupWatch = watchDeviceGpsLocation(
      (newLoc) => {
        if (newLoc) {
          setLocationData(newLoc)
          setLocationStatus('granted')
          setLocationError(null)
        }
      },
      (err) => {
        console.warn('[Login] Live location watch notice:', err?.message)
      }
    )

    // Listen to live permission changes (e.g. when user toggles permission in Chrome site settings)
    if (typeof navigator !== 'undefined' && navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' }).then(permissionStatus => {
        permissionStatus.onchange = () => {
          if (permissionStatus.state === 'granted') {
            requestLocation()
          } else if (permissionStatus.state === 'denied' && !locationData) {
            setLocationStatus('denied')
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

  const isLocationGranted = locationStatus === 'granted' || !!locationData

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
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      if (session?.user) {
        recordSessionTelemetry(session.user.id, locationData).catch(() => {});
        navigate('/dashboard', { replace: true });
      } else {
        supabase.auth.getUser().then(({ data }) => {
          if (!mounted) return;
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
    if (locationData) return locationData
    try {
      const gps = await requestDeviceGpsLocation()
      if (gps) {
        setLocationData(gps)
        setLocationStatus('granted')
        return gps
      }
    } catch (_) {}

    try {
      const ip = await fetchIpLocationFallback()
      if (ip) {
        setLocationData(ip)
        setLocationStatus('granted')
        return ip
      }
    } catch (_) {}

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

    // Ensure we have active location telemetry (either GPS or Network verified)
    let activeLoc = await resolveActiveLocation()
    if (!activeLoc && locationStatus === 'denied') {
      setLoading(false)
      setError('Location verification is required to sign in. Please enable location or click "Use Network Location".')
      return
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

    navigate('/dashboard')
  }

  // Google Sign-In handler
  async function handleGoogleSignIn(e) {
    e.preventDefault();
    setError(null);

    let activeLoc = await resolveActiveLocation();
    if (!activeLoc && locationStatus === 'denied') {
      setError('Location verification is required to sign in. Please enable location or click "Use Network Location".');
      return;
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
    <div style={{
      minHeight: '100vh',
      width: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px 16px',
      background: 'radial-gradient(ellipse at 50% 15%, #ffffff 0%, #fdfbf7 45%, #f6f0e4 100%)',
      position: 'relative',
      overflow: 'hidden',
      boxSizing: 'border-box'
    }}>
      {/* Subtle Ambient Background Glow Orbs */}
      <div style={{
        position: 'absolute',
        top: '12%',
        left: '50%',
        transform: 'translateX(-50%)',
        width: 480,
        height: 380,
        background: 'radial-gradient(circle, rgba(235, 172, 90, 0.16) 0%, rgba(245, 235, 215, 0.08) 50%, transparent 70%)',
        borderRadius: '50%',
        filter: 'blur(50px)',
        pointerEvents: 'none',
        zIndex: 0
      }} />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        style={{ width: '100%', maxWidth: 430, position: 'relative', zIndex: 1 }}
      >
        <div style={{
          background: 'rgba(255, 255, 255, 0.88)',
          backdropFilter: 'blur(16px) saturate(180%)',
          WebkitBackdropFilter: 'blur(16px) saturate(180%)',
          borderRadius: 24,
          border: '1.5px solid rgba(220, 192, 140, 0.45)',
          boxShadow: '0 20px 48px rgba(160, 120, 50, 0.08), 0 4px 16px rgba(0, 0, 0, 0.03), inset 0 1px 1px rgba(255, 255, 255, 0.95)',
          padding: '28px 28px 24px',
          boxSizing: 'border-box'
        }}>
          {/* Header & Brand Logo */}
          <div style={{ textAlign: 'center', marginBottom: 16 }}>
            <Link to="/" style={{ textDecoration: 'none', display: 'inline-block' }}>
              <BrandVideoLogo
                width={76}
                height={48}
                style={{
                  margin: '0 auto 10px',
                  borderRadius: 13,
                  boxShadow: '0 6px 18px rgba(10,29,83,0.14)',
                  border: '1.5px solid rgba(220, 192, 140, 0.5)'
                }}
              />
              <h2 style={{
                margin: 0,
                color: '#a0712a',
                fontSize: 18.5,
                fontWeight: 800,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                fontFamily: "'Inter', sans-serif"
              }}>
                Ashirwad Enterprises
              </h2>
            </Link>

            <div style={{
              width: 32,
              height: 2,
              background: 'linear-gradient(90deg, transparent, #d6b880, transparent)',
              margin: '6px auto 7px',
              borderRadius: 2
            }} />

            <p style={{
              color: '#4b5563',
              margin: '0 0 3px 0',
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: '0.14em',
              textTransform: 'uppercase'
            }}>
              {authorizedTitle}
            </p>
            <p style={{
              color: '#64748b',
              margin: 0,
              fontSize: 12.5,
              fontWeight: 500
            }}>
              Sign in to your account
            </p>
          </div>

          {/* ✦ LOCATION VERIFICATION CARD */}
          <div style={{ marginBottom: 16 }}>
            {locationStatus === 'requesting' && !locationData ? (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                padding: '10px 14px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.08) 0%, rgba(99, 102, 241, 0.08) 100%)',
                border: '1px solid rgba(59, 130, 246, 0.2)'
              }}>
                <span style={{
                  display: 'inline-block',
                  width: 14,
                  height: 14,
                  border: '2px solid rgba(59, 130, 246, 0.3)',
                  borderTopColor: '#2563eb',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite'
                }} />
                <span style={{ fontSize: 12, color: '#1d4ed8', fontWeight: 600 }}>
                  Detecting live location & verifying device...
                </span>
              </div>
            ) : locationStatus === 'denied' && !locationData ? (
              <div style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
                border: '1px solid #fecaca'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 16 }}>📍</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#991b1b' }}>
                      Device Location Access
                    </div>
                    <div style={{ fontSize: 11, color: '#b91c1c', marginTop: 2 }}>
                      Enable location access or use network location verification to continue.
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button
                    type="button"
                    onClick={() => requestLocation()}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: '#dc2626',
                      color: '#ffffff',
                      fontSize: 11.5,
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4
                    }}
                  >
                    <span>🔓 Allow GPS</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUseNetworkLocation}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: '#1e40af',
                      color: '#ffffff',
                      fontSize: 11.5,
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4
                    }}
                  >
                    <span>🌐 Use Network</span>
                  </button>
                </div>
              </div>
            ) : locationData ? (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '9px 13px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
                border: '1px solid #86efac',
                transition: 'all 0.3s ease'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span style={{ fontSize: 15, flexShrink: 0 }}>📍</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#166534',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>
                      {locationData.location_label || `${locationData.city || ''}, ${locationData.state || ''}, ${locationData.country || ''}`.replace(/^, |, $/g, '') || 'Live Verified Location'}
                    </div>
                    <div style={{ fontSize: 10, color: '#15803d', marginTop: 1 }}>
                      {locationData.latitude ? `GPS: ${Number(locationData.latitude).toFixed(4)}°, ${Number(locationData.longitude).toFixed(4)}°` : 'Live Network Verified'} • Security Active
                    </div>
                  </div>
                </div>
                <span style={{
                  fontSize: 10,
                  fontWeight: 800,
                  color: isUpdatingLocation ? '#1e40af' : '#166534',
                  background: isUpdatingLocation ? '#dbeafe' : '#bbf7d0',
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
          <form onSubmit={signIn} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <div>
              <label style={{
                display: 'block',
                fontSize: 12.5,
                fontWeight: 600,
                color: '#334155',
                marginBottom: 5,
                letterSpacing: '0.01em'
              }}>
                Email Address
              </label>
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 13px',
                  border: '1px solid rgba(203, 213, 225, 0.8)',
                  borderRadius: 10,
                  fontSize: 13.5,
                  color: '#0f172a',
                  backgroundColor: 'rgba(255, 255, 255, 0.75)',
                  cursor: loading ? 'not-allowed' : 'text',
                  backdropFilter: 'blur(8px)',
                  outline: 'none',
                  transition: 'all 0.2s ease'
                }}
              />
            </div>

            <div>
              <label style={{
                display: 'block',
                fontSize: 12.5,
                fontWeight: 600,
                color: '#334155',
                marginBottom: 5,
                letterSpacing: '0.01em'
              }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 38px 10px 13px',
                    border: '1px solid rgba(203, 213, 225, 0.8)',
                    borderRadius: 10,
                    fontSize: 13.5,
                    color: '#0f172a',
                    backgroundColor: 'rgba(255, 255, 255, 0.75)',
                    cursor: loading ? 'not-allowed' : 'text',
                    backdropFilter: 'blur(8px)',
                    outline: 'none',
                    transition: 'all 0.2s ease'
                  }}
                />
                <span
                  onClick={() => setShowPassword((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: 11,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    cursor: 'pointer',
                    userSelect: 'none',
                    fontSize: 15,
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 2
                  }}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={0}
                  role="button"
                >
                  {showPassword ? '🙈' : '👁️'}
                </span>
              </div>

              <div style={{ textAlign: 'right', marginTop: 5 }}>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={resetLoading}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#2563eb',
                    cursor: resetLoading ? 'not-allowed' : 'pointer',
                    fontSize: 12,
                    fontWeight: 500,
                    padding: 0,
                    textDecoration: 'none'
                  }}
                >
                  {resetLoading ? 'Sending...' : 'Forgot password?'}
                </button>
              </div>
            </div>

            {location.state?.deactivationNotice && !error && (
              <div style={{
                background: '#f0fdf4',
                border: '1.5px solid #86efac',
                color: '#166534',
                padding: '10px 14px',
                borderRadius: 10,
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
                  <div style={{ fontSize: 11.5, color: '#15803d', marginTop: 2 }}>
                    {location.state?.duration ? `Paused for: ${location.state.duration}. ` : ''}
                    Simply enter your email and password below to instantly reactivate and log back in.
                  </div>
                </div>
              </div>
            )}

            {error && <div ref={errorRef} className="alert error" style={{ fontSize: 12.5, padding: '8px 12px', borderRadius: 8 }}>{error}</div>}
            {resetSent && <div className="alert success" style={{ fontSize: 12.5, padding: '8px 12px', borderRadius: 8 }}>Password reset email sent! Check your inbox.</div>}

            <motion.button
              type="submit"
              disabled={loading}
              whileHover={!loading ? { scale: 1.015, boxShadow: '0 8px 26px rgba(200, 109, 31, 0.4)' } : {}}
              whileTap={!loading ? { scale: 0.98 } : {}}
              style={{
                width: '100%',
                padding: '11.5px 16px',
                borderRadius: 10,
                background: 'linear-gradient(135deg, #e28c38 0%, #c86d1f 100%)',
                color: '#ffffff',
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: '0.02em',
                border: 'none',
                cursor: loading ? 'not-allowed' : 'pointer',
                marginTop: 3,
                boxShadow: '0 6px 18px rgba(200, 109, 31, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.25)',
                position: 'relative',
                overflow: 'hidden',
                transition: 'all 0.3s ease'
              }}
            >
              <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {loading ? 'Signing in...' : 'Sign In'}
              </span>
            </motion.button>
          </form>

          {/* OR Divider */}
          <div style={{ display: 'flex', alignItems: 'center', margin: '15px 0 13px', gap: 10 }}>
            <div style={{ flex: 1, height: 1, backgroundColor: 'rgba(226, 232, 240, 0.9)' }} />
            <span style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 600, letterSpacing: '0.06em' }}>OR</span>
            <div style={{ flex: 1, height: 1, backgroundColor: 'rgba(226, 232, 240, 0.9)' }} />
          </div>

          {/* Google Sign In Section */}
          <div>
            <div style={{
              marginBottom: 10,
              textAlign: 'center',
              color: '#1d4ed8',
              fontSize: 12,
              lineHeight: 1.45,
              fontWeight: 500
            }}>
              If you use <b>Sign in with Google</b>,<br />
              you will be registered first (if new), then can use it to sign in.
            </div>

            <motion.button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              whileHover={!loading ? { scale: 1.01, backgroundColor: '#ffffff', borderColor: '#cbd5e1' } : {}}
              whileTap={!loading ? { scale: 0.985 } : {}}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 9,
                padding: '9.5px 14px',
                borderRadius: 10,
                border: '1px solid rgba(203, 213, 225, 0.85)',
                background: 'rgba(255, 255, 255, 0.85)',
                backdropFilter: 'blur(8px)',
                color: '#334155',
                fontSize: 13.5,
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
                transition: 'all 0.2s ease'
              }}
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

          {/* Registration Link */}
          <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12.5, color: '#64748b' }}>
            Don't have an account?{' '}
            <Link to="/register" style={{ color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}>
              Register
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
