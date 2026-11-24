import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAdminAuth } from '../context/AdminAuthContext'
import { motion, AnimatePresence } from 'framer-motion'
import DynamicGlassBackground, { SplitDateTimeBar, BrandLogoBadge } from '../components/DynamicGlassBackground'

export default function AdminLogin() {
  const [step, setStep] = useState('credentials') // 'credentials' | '2fa'
  const [accessKey, setAccessKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState(null)
  const [successMsg, setSuccessMsg] = useState(null)

  // 2FA state
  const [tempToken, setTempToken] = useState('')
  const [maskedEmail, setMaskedEmail] = useState('ashirwadenterprisesbihar@gmail.com')
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [expiresIn, setExpiresIn] = useState(300)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [resendsRemaining, setResendsRemaining] = useState(3)
  const [attemptsRemaining, setAttemptsRemaining] = useState(5)

  const otpInputRefs = useRef([])
  const { isAuthenticated, initiateLogin, complete2FaLogin, resend2Fa } = useAdminAuth()
  const navigate = useNavigate()

  // If already authenticated with a valid 2FA token, direct to dashboard
  useEffect(() => {
    if (isAuthenticated) {
      navigate('/admin/dashboard', { replace: true })
    }
  }, [isAuthenticated, navigate])

  // Countdown timer for 2FA OTP expiration (5 mins)
  useEffect(() => {
    if (step !== '2fa' || expiresIn <= 0) return
    const timer = setInterval(() => {
      setExpiresIn(prev => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [step, expiresIn])

  // Cooldown timer for resend OTP (30s)
  useEffect(() => {
    if (step !== '2fa' || resendCooldown <= 0) return
    const cooldownTimer = setInterval(() => {
      setResendCooldown(prev => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(cooldownTimer)
  }, [step, resendCooldown])

  // Format seconds to MM:SS
  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60)
    const remainingSecs = secs % 60
    return `${mins}:${remainingSecs < 10 ? '0' : ''}${remainingSecs}`
  }

  // Focus first OTP input when entering 2FA step
  useEffect(() => {
    if (step === '2fa') {
      setTimeout(() => {
        if (otpInputRefs.current[0]) {
          otpInputRefs.current[0].focus()
        }
      }, 100)
    }
  }, [step])

  // Step 1: Submit Admin Access Key
  const handleKeySubmit = async (e) => {
    if (e) e.preventDefault()
    setError(null)
    setSuccessMsg(null)

    const key = accessKey.trim()
    if (!key) {
      setError('Please enter your administrative access key.')
      return
    }

    setLoading(true)
    try {
      const res = await initiateLogin(key)
      if (res.requires2FA || res.tempToken) {
        setTempToken(res.tempToken)
        setMaskedEmail(res.maskedEmail || res.email || 'ashirwadenterprisesbihar@gmail.com')
        setExpiresIn(res.expiresIn || 300)
        setResendCooldown(30)
        setAttemptsRemaining(5)
        setResendsRemaining(3)
        setOtpDigits(['', '', '', '', '', ''])
        setStep('2fa')
      } else if (res.token) {
        navigate('/admin/dashboard', { replace: true })
      }
    } catch (err) {
      setError(err.message || 'Invalid administrative access key.')
    } finally {
      setLoading(false)
    }
  }

  // Step 2: Submit 6-digit OTP verification
  const handleVerifyOtp = async (codeToVerify) => {
    const code = String(codeToVerify || otpDigits.join('')).trim()
    if (code.length !== 6) {
      setError('Please enter the full 6-digit verification code.')
      return
    }
    if (expiresIn <= 0) {
      setError('Verification code has expired. Please request a new code.')
      return
    }

    setError(null)
    setLoading(true)
    try {
      await complete2FaLogin(tempToken, code)
      setSuccessMsg('Two-Factor Authentication successful. Access granted.')
      setTimeout(() => {
        navigate('/admin/dashboard', { replace: true })
      }, 500)
    } catch (err) {
      setError(err.message || 'Invalid verification code.')
      if (err.attemptsRemaining !== undefined) {
        setAttemptsRemaining(err.attemptsRemaining)
      }
    } finally {
      setLoading(false)
    }
  }

  // Handle single digit input
  const handleDigitChange = (index, value) => {
    const clean = value.replace(/\D/g, '')
    const newDigits = [...otpDigits]

    if (clean.length > 1) {
      // User pasted multiple numbers
      const pasted = clean.slice(0, 6).split('')
      for (let i = 0; i < 6; i++) {
        newDigits[i] = pasted[i] || ''
      }
      setOtpDigits(newDigits)
      const targetFocus = Math.min(pasted.length, 5)
      otpInputRefs.current[targetFocus]?.focus()

      if (pasted.length === 6) {
        handleVerifyOtp(pasted.join(''))
      }
      return
    }

    newDigits[index] = clean
    setOtpDigits(newDigits)

    // Advance focus on input
    if (clean && index < 5) {
      otpInputRefs.current[index + 1]?.focus()
    }

    // Auto verify if last digit entered
    if (clean && index === 5) {
      const fullCode = newDigits.join('')
      if (fullCode.length === 6) {
        handleVerifyOtp(fullCode)
      }
    }
  }

  // Handle backspace / navigation
  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (!otpDigits[index] && index > 0) {
        otpInputRefs.current[index - 1]?.focus()
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus()
    }
  }

  // Handle paste on OTP container
  const handlePaste = (e) => {
    e.preventDefault()
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!text) return
    const newDigits = ['', '', '', '', '', '']
    text.split('').forEach((char, idx) => {
      newDigits[idx] = char
    })
    setOtpDigits(newDigits)
    if (text.length === 6) {
      handleVerifyOtp(text)
    } else {
      otpInputRefs.current[Math.min(text.length, 5)]?.focus()
    }
  }

  // Resend OTP code
  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resendsRemaining <= 0 || resending) return
    setError(null)
    setResending(true)
    try {
      const res = await resend2Fa(tempToken)
      setResendCooldown(30)
      setExpiresIn(res.expiresIn || 300)
      if (res.resendsRemaining !== undefined) {
        setResendsRemaining(res.resendsRemaining)
      } else {
        setResendsRemaining(prev => Math.max(0, prev - 1))
      }
      setOtpDigits(['', '', '', '', '', ''])
      setSuccessMsg('A new verification code has been dispatched to your email.')
      setTimeout(() => setSuccessMsg(null), 4000)
      otpInputRefs.current[0]?.focus()
    } catch (err) {
      setError(err.message || 'Failed to resend code.')
    } finally {
      setResending(false)
    }
  }

  // Back to access key step
  const handleBackToKey = () => {
    setStep('credentials')
    setError(null)
    setSuccessMsg(null)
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
              background: 'rgba(239, 68, 68, 0.18)',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              color: '#fca5a5',
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: 4
            }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ef4444' }} />
              <span>🛡️ Admin Management Gateway</span>
            </div>

            <p style={{
              color: 'rgba(255, 255, 255, 0.92)',
              margin: 0,
              fontSize: 13,
              fontWeight: 500
            }}>
              {step === 'credentials' ? 'Enter administrative access key to proceed' : 'Two-Factor Authentication (2FA)'}
            </p>
          </div>

          <AnimatePresence mode="wait">
            {step === 'credentials' ? (
              /* STEP 1: Admin Key Form */
              <motion.form
                key="step-credentials"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.25 }}
                onSubmit={handleKeySubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
              >
                <div>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showKey ? 'text' : 'password'}
                      className="glass-auth-input"
                      placeholder="Master Access Key"
                      value={accessKey}
                      onChange={(e) => setAccessKey(e.target.value)}
                      autoFocus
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
                    <button
                      type="button"
                      onClick={() => setShowKey(!showKey)}
                      aria-label={showKey ? 'Hide key' : 'Show key'}
                      style={{
                        position: 'absolute',
                        right: 12,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: '#ffffff',
                        opacity: 0.85,
                        fontSize: 16,
                        cursor: 'pointer',
                        padding: 4,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {showKey ? '👁️' : '🔒'}
                    </button>
                  </div>
                </div>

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

                {/* Primary Action Button */}
                <motion.button
                  whileTap={!loading ? { scale: 0.975 } : {}}
                  whileHover={!loading ? { scale: 1.025 } : {}}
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
                        <span>Authenticating...</span>
                      </>
                    ) : (
                      <>
                        <span>Continue to 2FA Verification</span>
                        <span style={{ fontSize: 16, display: 'inline-block' }}>➔</span>
                      </>
                    )}
                  </span>
                </motion.button>

                {/* 2FA Security Notice */}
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
                  lineHeight: 1.4
                }}>
                  <span style={{ fontSize: 14 }}>🛡️</span>
                  <span>Two-Factor Authentication (2FA) will be verified via your registered administrator email.</span>
                </div>

                <div style={{ textAlign: 'center', marginTop: 8 }}>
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
              </motion.form>
            ) : (
              /* STEP 2: 2FA OTP Verification Form */
              <motion.div
                key="step-2fa"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.25 }}
                style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
              >
                {/* 2FA Shield Badge */}
                <div style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.25)',
                  borderRadius: 16,
                  padding: '12px 14px',
                  textAlign: 'center'
                }}>
                  <p style={{
                    margin: '0 0 6px',
                    fontSize: 12.5,
                    color: 'rgba(255, 255, 255, 0.85)',
                    lineHeight: 1.4
                  }}>
                    Enter the 6-digit security code sent to:
                  </p>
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
                      color: expiresIn <= 60 ? '#fca5a5' : 'rgba(255, 255, 255, 0.85)'
                    }}>
                      ⏱️ {expiresIn > 0 ? `Expires in ${formatTime(expiresIn)}` : 'Expired'}
                    </span>
                  </div>

                  <div
                    onPaste={handlePaste}
                    style={{
                      display: 'flex',
                      gap: 8,
                      justifyContent: 'space-between'
                    }}
                  >
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => (otpInputRefs.current[idx] = el)}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(idx, e)}
                        disabled={loading}
                        style={{
                          width: '100%',
                          maxWidth: 50,
                          height: 52,
                          fontSize: 22,
                          fontWeight: 800,
                          textAlign: 'center',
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

                {/* Error Banner */}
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
                    <div style={{ flex: 1 }}>
                      <div>{error}</div>
                      {attemptsRemaining < 5 && attemptsRemaining > 0 && (
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#fca5a5', marginTop: 2 }}>
                          {attemptsRemaining} verification attempt{attemptsRemaining === 1 ? '' : 's'} remaining before lockout.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Success Banner */}
                {successMsg && (
                  <div style={{
                    fontSize: 12.5,
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'rgba(34, 197, 94, 0.25)',
                    border: '1px solid rgba(134, 239, 172, 0.4)',
                    color: '#dcfce7',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}>
                    <span>✓</span>
                    <span>{successMsg}</span>
                  </div>
                )}

                {/* Verify Button */}
                <motion.button
                  whileTap={!loading ? { scale: 0.975 } : {}}
                  whileHover={!loading ? { scale: 1.025 } : {}}
                  type="button"
                  onClick={() => handleVerifyOtp()}
                  disabled={loading || expiresIn <= 0 || otpDigits.join('').length !== 6}
                  className="brand-animated-btn"
                  style={{
                    width: '100%',
                    padding: '13px 18px',
                    borderRadius: 14,
                    fontSize: 16,
                    cursor: (loading || expiresIn <= 0 || otpDigits.join('').length !== 6) ? 'not-allowed' : 'pointer',
                    opacity: (expiresIn <= 0 || otpDigits.join('').length !== 6) ? 0.7 : 1,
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
                        <span>Verifying 2FA...</span>
                      </>
                    ) : (
                      <>
                        <span>Verify & Access Dashboard</span>
                        <span style={{ fontSize: 16, display: 'inline-block' }}>➔</span>
                      </>
                    )}
                  </span>
                </motion.button>

                {/* Resend & Cooldown controls */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: 4,
                  fontSize: 12.5
                }}>
                  <button
                    type="button"
                    onClick={handleBackToKey}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'rgba(255, 255, 255, 0.85)',
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    <span>←</span>
                    <span>Change Key</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0 || resendsRemaining <= 0 || resending}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: (resendCooldown > 0 || resendsRemaining <= 0) ? 'rgba(255, 255, 255, 0.45)' : '#93c5fd',
                      fontWeight: 700,
                      cursor: (resendCooldown > 0 || resendsRemaining <= 0) ? 'not-allowed' : 'pointer',
                      padding: 0
                    }}
                  >
                    {resending ? (
                      'Sending code...'
                    ) : resendCooldown > 0 ? (
                      `Resend code in ${resendCooldown}s`
                    ) : resendsRemaining <= 0 ? (
                      'Resend limit reached'
                    ) : (
                      `Resend Code (${resendsRemaining} left)`
                    )}
                  </button>
                </div>

                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  fontSize: 11.5,
                  color: 'rgba(255, 255, 255, 0.8)',
                  lineHeight: 1.4
                }}>
                  <span style={{ fontSize: 13 }}>🔒</span>
                  <span>Server-side cryptographic token issued upon successful verification.</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </DynamicGlassBackground>
  )
}
