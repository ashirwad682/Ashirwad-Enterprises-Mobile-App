import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import DynamicGlassBackground, { SplitDateTimeBar, GlassRememberMe, BrandLogoBadge } from '../components/DynamicGlassBackground'
import { useBranding } from '../context/BrandingContext'
import { 
  managerLoginInitiate, 
  managerRegisterPersonalEmail, 
  managerVerify2FaOtp, 
  managerResend2FaOtp 
} from '../api/client'

export default function ManagerLogin() {
  const { authorizedTitle } = useBranding()
  const navigate = useNavigate()
  const location = useLocation()

  // Authentication Flow State Machine: 'credentials' | 'register_email' | 'otp_verify'
  const [step, setStep] = useState('credentials')

  // Form Fields
  const [email, setEmail] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('remembered_manager_email') || ''
    }
    return ''
  })
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [personalEmail, setPersonalEmail] = useState('')
  const [rememberMe, setRememberMe] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('manager_remember_me_preference') !== 'false'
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
      localStorage.setItem('manager_remember_me_preference', checked ? 'true' : 'false')
      if (checked && email.trim()) {
        localStorage.setItem('remembered_manager_email', email.trim().toLowerCase())
      } else if (!checked) {
        localStorage.removeItem('remembered_manager_email')
      }
    } catch (_) {}
  }

  // 2FA Challenge State
  const [tempToken, setTempToken] = useState('')
  const [maskedEmail, setMaskedEmail] = useState('')
  const [expiresIn, setExpiresIn] = useState(300)
  const [attemptsRemaining, setAttemptsRemaining] = useState(5)
  const [resendCooldown, setResendCooldown] = useState(0)

  // 6-digit OTP Inputs
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const otpInputRefs = useRef([])

  // UI Messaging
  const [error, setError] = useState(null)
  const [successMessage, setSuccessMessage] = useState('')
  const [loading, setLoading] = useState(false)

  // Countdown timer for OTP expiration
  useEffect(() => {
    if (step !== 'otp_verify' || expiresIn <= 0) return
    const timer = setInterval(() => {
      setExpiresIn((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [step, expiresIn])

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  // Format seconds to mm:ss
  function formatSeconds(secs) {
    const mins = Math.floor(secs / 60)
    const rem = secs % 60
    return `${mins}:${rem < 10 ? '0' : ''}${rem}`
  }

  // 1. Submit Credentials (Initiate Login)
  async function handleLogin(e) {
    e.preventDefault()
    setError(null)
    setSuccessMessage('')
    setLoading(true)

    const trimmedEmail = email.trim().toLowerCase()
    const trimmedPassword = password.trim()

    if (!trimmedEmail || !trimmedPassword) {
      setError('Email and password are required')
      setLoading(false)
      return
    }

    try {
      const result = await managerLoginInitiate(trimmedEmail, trimmedPassword)
      setLoading(false)

      if (result.requires2FA) {
        setTempToken(result.tempToken || '')
        if (result.setupRequired) {
          // First-time manager: Must register personal email
          setStep('register_email')
          setSuccessMessage('Credentials verified. Please register your confidential personal email for 2FA security.')
        } else {
          // Returning manager: OTP already dispatched to registered personal email
          setMaskedEmail(result.maskedEmail || 'registered personal email')
          setExpiresIn(result.expiresIn || 300)
          setResendCooldown(30)
          setStep('otp_verify')
          setSuccessMessage(`A 6-digit security code has been sent to your verified email: ${result.maskedEmail}`)
        }
      } else if (result.token) {
        // Direct session fallback (if 2FA was already completed)
        completeLogin(result)
      }
    } catch (err) {
      console.error('[Manager Login Error]:', err)
      setError(err.message || 'Login failed. Please check your credentials.')
      setLoading(false)
    }
  }

  // 2. Register Personal Email (First-Time Flow)
  async function handleRegisterEmail(e) {
    e.preventDefault()
    setError(null)
    setSuccessMessage('')
    setLoading(true)

    const trimmed = personalEmail.trim().toLowerCase()
    if (!trimmed || !trimmed.includes('@') || !trimmed.includes('.')) {
      setError('Please provide a valid personal email address (e.g., yourname@gmail.com).')
      setLoading(false)
      return
    }

    try {
      const result = await managerRegisterPersonalEmail(tempToken, trimmed)
      setLoading(false)

      if (result.tempToken) setTempToken(result.tempToken)
      setMaskedEmail(result.maskedEmail || trimmed)
      setExpiresIn(result.expiresIn || 300)
      setResendCooldown(30)
      setStep('otp_verify')
      setSuccessMessage(`Verification code sent to ${result.maskedEmail || trimmed}. Verify to complete registration.`)
    } catch (err) {
      console.error('[Manager Register Email Error]:', err)
      setError(err.message || 'Failed to register personal email. Please try again.')
      setLoading(false)
    }
  }

  // 3. Handle OTP Digit Input & Navigation
  function handleOtpChange(index, val) {
    const cleanVal = val.replace(/[^0-9]/g, '')
    const updated = [...otpDigits]

    if (cleanVal.length > 1) {
      // Pasted full code
      const pastedChars = cleanVal.slice(0, 6).split('')
      for (let i = 0; i < 6; i++) {
        updated[i] = pastedChars[i] || ''
      }
      setOtpDigits(updated)
      const focusTarget = Math.min(pastedChars.length, 5)
      otpInputRefs.current[focusTarget]?.focus()
      return
    }

    updated[index] = cleanVal
    setOtpDigits(updated)

    if (cleanVal && index < 5) {
      otpInputRefs.current[index + 1]?.focus()
    }
  }

  function handleOtpKeyDown(index, e) {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus()
    }
  }

  // 4. Verify OTP Code
  async function handleVerifyOtp(e) {
    if (e) e.preventDefault()
    const fullOtp = otpDigits.join('')
    if (fullOtp.length !== 6) {
      setError('Please enter all 6 digits of the verification code.')
      return
    }

    setError(null)
    setSuccessMessage('')
    setLoading(true)

    try {
      const result = await managerVerify2FaOtp(tempToken, fullOtp)
      setLoading(false)
      completeLogin(result)
    } catch (err) {
      console.error('[Manager 2FA Verify Error]:', err)
      setError(err.message || 'Verification failed. Incorrect code.')
      if (err.attemptsRemaining !== undefined) {
        setAttemptsRemaining(err.attemptsRemaining)
      }
      setLoading(false)
    }
  }

  // 5. Resend OTP Code
  async function handleResendOtp() {
    if (resendCooldown > 0 || loading) return
    setError(null)
    setSuccessMessage('')
    setLoading(true)

    try {
      await managerResend2FaOtp(tempToken)
      setLoading(false)
      setResendCooldown(30)
      setExpiresIn(300)
      setOtpDigits(['', '', '', '', '', ''])
      setSuccessMessage('A fresh 6-digit code has been dispatched to your email.')
    } catch (err) {
      console.error('[Manager 2FA Resend Error]:', err)
      setError(err.message || 'Failed to resend code.')
      setLoading(false)
    }
  }

  // Finalize Login and Navigate to Dashboard
  function completeLogin(result) {
    localStorage.setItem('manager_token', result.token)
    localStorage.setItem('manager_permissions', JSON.stringify(result.manager?.permissions || []))
    localStorage.setItem('manager_is_active', String(Boolean(result.manager?.is_active)))
    localStorage.setItem('manager_name', result.manager?.full_name || '')
    localStorage.setItem('manager_email', result.manager?.email || '')
    localStorage.setItem('manager_personal_email', result.manager?.personal_email || '')
    localStorage.setItem('manager_profile_verification_status', result.manager?.profile_verification_status || 'Verified')

    try {
      if (rememberMe) {
        localStorage.setItem('remembered_manager_email', (result.manager?.email || email).trim().toLowerCase())
        localStorage.setItem('manager_remember_me_preference', 'true')
      } else {
        localStorage.removeItem('remembered_manager_email')
        localStorage.setItem('manager_remember_me_preference', 'false')
      }
    } catch (_) {}

    const destination = location.state?.from?.pathname || '/manager-dashboard'
    navigate(destination, { replace: true })
  }

  // Inline Password Reset
  async function handleForgotPasswordInline() {
    setError(null)
    setSuccessMessage('')
    const trimmedEmail = email.trim().toLowerCase()
    
    if (!trimmedEmail) {
      setError('Please enter your email address in the Email Address field first.')
      return
    }

    setLoading(true)
    try {
      const API_BASE = import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')
      const res = await fetch(`${API_BASE}/api/manager/password-reset/request-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail })
      })

      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to request password reset link')
      }

      setSuccessMessage(payload.message || 'Password reset link sent to your personal email.')
    } catch (err) {
      setError(err.message || 'Failed to request password reset link')
    } finally {
      setLoading(false)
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

            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 10px',
              borderRadius: 999,
              background: 'rgba(249, 115, 22, 0.18)',
              border: '1px solid rgba(253, 186, 116, 0.45)',
              color: '#ffedd5',
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: 4
            }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f97316' }} />
              <span>👔 Manager Operations Portal</span>
            </div>

            <p style={{
              color: 'rgba(255, 255, 255, 0.92)',
              margin: 0,
              fontSize: 13,
              fontWeight: 500
            }}>
              {step === 'credentials' && 'Sign in to your manager portal account'}
              {step === 'register_email' && 'Setup Confidential Personal Email (2FA)'}
              {step === 'otp_verify' && 'Two-Factor Authentication (2FA)'}
            </p>
          </div>

          {/* Global Alert Notices */}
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
              gap: 8,
              marginBottom: 12
            }}>
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div style={{
              fontSize: 12.5,
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(34, 197, 94, 0.25)',
              border: '1px solid rgba(134, 239, 172, 0.4)',
              color: '#dcfce7',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 12
            }}>
              <span>✓</span>
              <span>{successMessage}</span>
            </div>
          )}

          {/* STEP 1: CREDENTIALS */}
          {step === 'credentials' && (
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ position: 'relative' }}>
                  <input 
                    type="email" 
                    className="glass-auth-input"
                    value={email} 
                    onChange={(e) => {
                      const val = e.target.value
                      setEmail(val)
                      if (rememberMe && val.trim()) {
                        try {
                          localStorage.setItem('remembered_manager_email', val.trim().toLowerCase())
                        } catch (_) {}
                      }
                    }} 
                    required 
                    disabled={loading}
                    placeholder="Manager Email Address"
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
                    value={password} 
                    onChange={e => setPassword(e.target.value)} 
                    required 
                    disabled={loading}
                    placeholder="Enter password"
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
                    onClick={() => setShowPassword(!showPassword)}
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
                  id="manager-remember-me"
                />

                <button 
                  type="button"
                  onClick={handleForgotPasswordInline}
                  disabled={loading}
                  style={{ 
                    fontSize: 12, 
                    color: '#93c5fd', 
                    textDecoration: 'none', 
                    fontWeight: 600,
                    background: 'none',
                    border: 'none',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    padding: 0
                  }}
                >
                  Forgot password?
                </button>
              </div>

              {/* Animated Brand Action Button */}
              <motion.button 
                whileHover={!loading ? { scale: 1.025 } : {}}
                whileTap={!loading ? { scale: 0.975 } : {}}
                type="submit" 
                disabled={loading} 
                className="brand-animated-btn"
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
                      <span>Verifying Credentials...</span>
                    </>
                  ) : (
                    <>
                      <span>Continue to Verification</span>
                      <span style={{ fontSize: 16, display: 'inline-block' }}>➔</span>
                    </>
                  )}
                </span>
              </motion.button>

              <div style={{ textAlign: 'center', marginTop: 12 }}>
                <Link 
                  to="/login" 
                  style={{ 
                    fontSize: 13, 
                    color: '#ffffff', 
                    textDecoration: 'underline', 
                    fontWeight: 700
                  }}
                >
                  ← Return to Retailer Login
                </Link>
              </div>
            </form>
          )}

          {/* STEP 2A: FIRST-TIME PERSONAL EMAIL REGISTRATION */}
          {step === 'register_email' && (
            <form onSubmit={handleRegisterEmail} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                borderRadius: 12,
                padding: '12px 14px',
                fontSize: 12,
                color: 'rgba(255, 255, 255, 0.9)',
                lineHeight: 1.5
              }}>
                🔒 <strong style={{ color: '#fed7aa' }}>First-Time Manager Setup:</strong> Please link your personal email address. A one-time verification code will be sent to confirm ownership.
              </div>

              <div>
                <input 
                  type="email" 
                  className="glass-auth-input"
                  value={personalEmail} 
                  onChange={e => setPersonalEmail(e.target.value)} 
                  required 
                  disabled={loading}
                  placeholder="your.personal.email@gmail.com"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '12px 16px',
                    border: '1.2px solid rgba(255, 255, 255, 0.35)',
                    borderRadius: 14,
                    fontSize: 16,
                    color: '#ffffff',
                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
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
              </div>

              <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.75)', lineHeight: 1.4 }}>
                ⚠️ <strong>Permanence Policy:</strong> Once verified, your personal email is permanently locked to your account and cannot be self-edited. Any future update requires Admin authorization with audit logging.
              </div>

              <motion.button 
                whileHover={!loading ? { scale: 1.025 } : {}}
                whileTap={!loading ? { scale: 0.975 } : {}}
                type="submit" 
                disabled={loading} 
                className="brand-animated-btn"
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
                      <span>Sending Security Code...</span>
                    </>
                  ) : (
                    <>
                      <span>Send Verification OTP</span>
                      <span style={{ fontSize: 16, display: 'inline-block' }}>➔</span>
                    </>
                  )}
                </span>
              </motion.button>

              <button
                type="button"
                onClick={() => {
                  setStep('credentials')
                  setError(null)
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'rgba(255, 255, 255, 0.85)',
                  fontSize: 12.5,
                  cursor: 'pointer',
                  fontWeight: 600,
                  padding: '4px',
                  textAlign: 'center'
                }}
              >
                ← Back to credentials
              </button>
            </form>
          )}

          {/* STEP 2B: 6-DIGIT OTP VERIFICATION */}
          {step === 'otp_verify' && (
            <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                borderRadius: 16,
                padding: '12px 14px',
                textAlign: 'center'
              }}>
                <div style={{ fontSize: 12.5, color: 'rgba(255, 255, 255, 0.85)', marginBottom: 4 }}>
                  Enter the 6-digit verification code sent to:
                </div>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 12px',
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#ffffff'
                }}>
                  <span>✉️</span>
                  <span>{maskedEmail}</span>
                </div>
              </div>

              {/* 6 Digit Inputs */}
              <div>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 10,
                  fontSize: 12
                }}>
                  <span style={{ fontWeight: 700, color: '#ffffff' }}>Enter 6-Digit OTP</span>
                  <span style={{
                    fontWeight: 700,
                    color: expiresIn < 60 ? '#fca5a5' : 'rgba(255, 255, 255, 0.85)'
                  }}>
                    ⏱️ Expires in {formatSeconds(expiresIn)}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
                  {otpDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => (otpInputRefs.current[index] = el)}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(index, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      style={{
                        width: '100%',
                        maxWidth: 50,
                        height: 52,
                        textAlign: 'center',
                        fontSize: 22,
                        fontWeight: 800,
                        borderRadius: 12,
                        border: `1.5px solid ${
                          error ? 'rgba(248, 113, 113, 0.8)' : digit ? '#d49b38' : 'rgba(255, 255, 255, 0.35)'
                        }`,
                        background: digit ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.05)',
                        color: '#ffffff',
                        outline: 'none',
                        boxShadow: digit ? '0 0 0 2px rgba(212, 155, 56, 0.3)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Timer & Attempts Left */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'rgba(255, 255, 255, 0.85)' }}>
                <div>
                  Attempts left: <strong style={{ color: attemptsRemaining <= 2 ? '#fca5a5' : '#86efac' }}>{attemptsRemaining}</strong>
                </div>
              </div>

              <motion.button 
                whileHover={!loading ? { scale: 1.025 } : {}}
                whileTap={!loading ? { scale: 0.975 } : {}}
                type="submit" 
                disabled={loading || otpDigits.join('').length !== 6 || expiresIn <= 0} 
                className="brand-animated-btn"
                style={{ 
                  width: '100%',
                  padding: '13px 18px',
                  borderRadius: 14,
                  fontSize: 16,
                  cursor: (loading || otpDigits.join('').length !== 6 || expiresIn <= 0) ? 'not-allowed' : 'pointer',
                  opacity: (otpDigits.join('').length === 6 && expiresIn > 0) ? 1 : 0.6,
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
                      <span>Verifying Code...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify & Enter Dashboard</span>
                      <span style={{ fontSize: 16, display: 'inline-block' }}>➔</span>
                    </>
                  )}
                </span>
              </motion.button>

              {/* Resend Action */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
                <button
                  type="button"
                  onClick={() => {
                    setStep('credentials')
                    setOtpDigits(['', '', '', '', '', ''])
                    setError(null)
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'rgba(255, 255, 255, 0.85)',
                    fontSize: 12.5,
                    cursor: 'pointer',
                    fontWeight: 600,
                    padding: 0
                  }}
                >
                  ← Back to Login
                </button>

                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || loading}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: resendCooldown > 0 ? 'rgba(255, 255, 255, 0.45)' : '#93c5fd',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: resendCooldown > 0 ? 'not-allowed' : 'pointer',
                    padding: 0
                  }}
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                </button>
              </div>
            </form>
          )}

          <div style={{ marginTop: 18, textAlign: 'center', borderTop: '1px solid rgba(255, 255, 255, 0.15)', paddingTop: 14 }}>
            <Link 
              to="/" 
              style={{ 
                fontSize: 13, 
                color: '#ffffff', 
                textDecoration: 'underline', 
                fontWeight: 600
              }}
            >
              ← Back to main portal
            </Link>
          </div>
        </div>
      </motion.div>
    </DynamicGlassBackground>
  )
}
