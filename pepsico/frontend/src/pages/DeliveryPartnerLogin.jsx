import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useDeliveryPartnerAuth } from '../context/DeliveryPartnerAuthContext'
import DynamicGlassBackground, { SplitDateTimeBar, GlassRememberMe, BrandLogoBadge } from '../components/DynamicGlassBackground'
import { useBranding } from '../context/BrandingContext'

export default function DeliveryPartnerLogin() {
  const { authorizedTitle } = useBranding()
  const [email, setEmail] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('remembered_delivery_email') || ''
    }
    return ''
  })
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [forgotStatus, setForgotStatus] = useState(null)
  const [forgotLoading, setForgotLoading] = useState(false)
  const [rememberMe, setRememberMe] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('delivery_remember_me_preference') !== 'false'
    }
    return true
  })
  const passwordInputRef = useRef(null)

  // Auto-focus password input if email was already remembered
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
      localStorage.setItem('delivery_remember_me_preference', checked ? 'true' : 'false')
      if (checked && email.trim()) {
        localStorage.setItem('remembered_delivery_email', email.trim().toLowerCase())
      } else if (!checked) {
        localStorage.removeItem('remembered_delivery_email')
      }
    } catch (_) {}
  }

  const navigate = useNavigate()
  const { login } = useDeliveryPartnerAuth()

  // Handler for forgot password
  const handleForgotPassword = async () => {
    setForgotStatus(null)
    if (!email) {
      setForgotStatus({ type: 'error', msg: 'Please enter your registered email address to receive a password reset link.' })
      return
    }
    setForgotLoading(true)
    try {
      const res = await fetch('/api/delivery/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() })
      })
      let data = {}
      try {
        data = await res.json()
      } catch {}
      if (res.ok) {
        setForgotStatus({ type: 'success', msg: data.message || 'If this email is registered, a password reset link has been sent. Please check your inbox.' })
      } else if (data && data.error) {
        if (data.error.toLowerCase().includes('not registered')) {
          setForgotStatus({ type: 'error', msg: 'This email is not registered as a Delivery Partner.' })
        } else {
          setForgotStatus({ type: 'error', msg: 'Sorry, we could not process your request at this time. Please try again later or contact support.' })
        }
      } else {
        setForgotStatus({ type: 'error', msg: 'Sorry, we could not process your request at this time. Please try again later or contact support.' })
      }
    } catch (err) {
      setForgotStatus({ type: 'error', msg: 'Unable to connect to the server. Please check your internet connection and try again.' })
    }
    setForgotLoading(false)
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const result = await login(email.trim().toLowerCase(), password.trim())
    
    if (result.success) {
      try {
        if (rememberMe) {
          localStorage.setItem('remembered_delivery_email', email.trim().toLowerCase())
          localStorage.setItem('delivery_remember_me_preference', 'true')
        } else {
          localStorage.removeItem('remembered_delivery_email')
          localStorage.setItem('delivery_remember_me_preference', 'false')
        }
      } catch (_) {}
      navigate('/delevery')
    } else {
      setError(result.error || 'Login failed. Please check your credentials.')
    }
    
    setLoading(false)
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

            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 10px',
              borderRadius: 999,
              background: 'rgba(16, 185, 129, 0.18)',
              border: '1px solid rgba(110, 231, 183, 0.45)',
              color: '#a7f3d0',
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: 4
            }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
              <span>🚚 Delivery Fleet Portal</span>
            </div>

            <p style={{
              color: 'rgba(255, 255, 255, 0.92)',
              margin: 0,
              fontSize: 13,
              fontWeight: 500
            }}>
              Sign in to manage assigned consignments and deliveries
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ position: 'relative' }}>
                <input 
                  type="email" 
                  className="glass-auth-input"
                  placeholder="partner@ashirwad.com" 
                  value={email} 
                  onChange={(e) => {
                    const val = e.target.value
                    setEmail(val)
                    if (rememberMe && val.trim()) {
                      try {
                        localStorage.setItem('remembered_delivery_email', val.trim().toLowerCase())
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
                  ✉️
                </span>
              </div>
            </div>

            <div>
              <div style={{ position: 'relative' }}>
                <input 
                  ref={passwordInputRef}
                  type={showPassword ? 'text' : 'password'} 
                  className="glass-auth-input"
                  placeholder="Enter partner password" 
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

            {/* Remember Me & Forgot Password Row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '2px 0 2px' }}>
              <GlassRememberMe
                checked={rememberMe}
                onChange={handleRememberMeChange}
                id="delivery-remember-me"
              />

              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={forgotLoading}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#93c5fd',
                  cursor: forgotLoading ? 'not-allowed' : 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  padding: 0,
                  textDecoration: 'none'
                }}
              >
                {forgotLoading ? 'Sending link...' : 'Forgot password?'}
              </button>
            </div>

            {/* Alerts */}
            {error && (
              <div style={{
                fontSize: 12.5,
                padding: '10px 14px',
                borderRadius: 12,
                background: 'rgba(239, 68, 68, 0.25)',
                border: '1px solid rgba(248, 113, 113, 0.4)',
                color: '#fee2e2',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                <span>⚠️</span>
                <span>{error}</span>
              </div>
            )}

            {forgotStatus && (
              <div style={{
                fontSize: 12.5,
                padding: '10px 14px',
                borderRadius: 12,
                background: forgotStatus.type === 'error' ? 'rgba(239, 68, 68, 0.25)' : 'rgba(34, 197, 94, 0.25)',
                border: forgotStatus.type === 'error' ? '1px solid rgba(248, 113, 113, 0.4)' : '1px solid rgba(134, 239, 172, 0.4)',
                color: forgotStatus.type === 'error' ? '#fee2e2' : '#dcfce7',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                <span>{forgotStatus.type === 'error' ? '⚠️' : '✓'}</span>
                <span>{forgotStatus.msg}</span>
              </div>
            )}

            {/* Animated Brand Action Button */}
            <motion.button 
              type="submit" 
              className="brand-animated-btn"
              disabled={loading}
              whileHover={!loading ? { scale: 1.025 } : {}}
              whileTap={!loading ? { scale: 0.975 } : {}}
              style={{
                width: '100%',
                padding: '13px 18px',
                borderRadius: 14,
                fontSize: 16,
                cursor: loading ? 'not-allowed' : 'pointer',
                marginTop: 4,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.25s ease'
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
                ) : (
                  <>
                    <span>Sign In to Delivery Fleet</span>
                    <span style={{ fontSize: 16, display: 'inline-block' }}>➔</span>
                  </>
                )}
              </span>
            </motion.button>

            {/* Onboarding Info */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              fontSize: 12,
              color: 'rgba(255, 255, 255, 0.85)',
              lineHeight: 1.4,
              marginTop: 4
            }}>
              <span style={{ fontSize: 14 }}>ℹ️</span>
              <span>Need partner onboarding? Contact fleet operations to register.</span>
            </div>

            {/* Return to Retailer Login */}
            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <Link
                to="/login"
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#ffffff',
                  textDecoration: 'underline'
                }}
              >
                ← Return to Retailer Login
              </Link>
            </div>
          </form>
        </div>
      </motion.div>
    </DynamicGlassBackground>
  )
}
