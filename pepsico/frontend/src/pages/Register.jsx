import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { motion, AnimatePresence } from 'framer-motion'
import DynamicGlassBackground, { SplitDateTimeBar, BrandLogoBadge } from '../components/DynamicGlassBackground'
import { termsTranslations } from '../lib/termsTranslations'
import { privacyTranslations } from '../lib/privacyTranslations'
import { useBranding } from '../context/BrandingContext'

const rawApiBase = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5001');
const API_BASE = rawApiBase.replace(/\/$/, ''); // Remove trailing slash if present

export default function Register() {
  const { authorizedTitle, distributorTitle } = useBranding()
  const [step, setStep] = useState('form') // 'form', 'otp', 'success'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [otp, setOtp] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [resendCountdown, setResendCountdown] = useState(0)
  const [resendLoading, setResendLoading] = useState(false)
  
  // Mandatory Policy Review & In-Page Centered Modal States
  const [activeModal, setActiveModal] = useState(null) // 'terms' | 'privacy' | null
  const [hasReadTerms, setHasReadTerms] = useState(false)
  const [hasReadPrivacy, setHasReadPrivacy] = useState(false)
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const [showPolicyReminder, setShowPolicyReminder] = useState(false)
  
  const errorRef = useRef(null)

  // Auto-scroll to the error message whenever it appears
  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [error])

  // Countdown timer for resend OTP
  useEffect(() => {
    let interval
    if (resendCountdown > 0) {
      interval = setInterval(() => {
        setResendCountdown(prev => prev - 1)
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [resendCountdown])

  const handleOpenTerms = (e) => {
    e?.preventDefault?.()
    setActiveModal('terms')
    setShowPolicyReminder(false)
  }

  const handleOpenPrivacy = (e) => {
    e?.preventDefault?.()
    setActiveModal('privacy')
    setShowPolicyReminder(false)
  }

  const handleAcceptModal = (type) => {
    const nextTerms = type === 'terms' ? true : hasReadTerms
    const nextPrivacy = type === 'privacy' ? true : hasReadPrivacy
    if (type === 'terms') setHasReadTerms(true)
    if (type === 'privacy') setHasReadPrivacy(true)
    setActiveModal(null)

    // Auto-tick agreement when both policies are accepted
    if (nextTerms && nextPrivacy) {
      setAgreedToTerms(true)
      setShowPolicyReminder(false)
      setError(null)
    }
  }

  const handleCloseModal = () => {
    // Strictly close the modal WITHOUT marking as read
    // The policy is ONLY marked as read when the user explicitly clicks the "Accept" button!
    setActiveModal(null)
  }

  // Auto-sync agreement checkbox once both policies are accepted
  useEffect(() => {
    if (hasReadTerms && hasReadPrivacy) {
      setAgreedToTerms(true)
      setShowPolicyReminder(false)
    } else {
      setAgreedToTerms(false)
    }
  }, [hasReadTerms, hasReadPrivacy])

  async function sendOTP(e) {
    e.preventDefault();
    setError(null);
    setShowPolicyReminder(false);

    if (!hasReadTerms || !hasReadPrivacy) {
      setError('Please open and accept both the Terms & Conditions and Privacy Policy before creating your account.');
      setShowPolicyReminder(true);
      return;
    }

    if (!agreedToTerms) {
      setError('Please accept both policies to verify compliance.');
      return;
    }

    setLoading(true);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPassword = password.trim();
    const trimmedName = fullName.trim();

    // Basic validation
    if (!trimmedEmail || !trimmedPassword || !trimmedName) {
      setError('All fields are required');
      setLoading(false);
      return;
    }

    if (trimmedPassword.length < 6) {
      setError('Password must be at least 6 characters');
      setLoading(false);
      return;
    }

    try {
      // Only send OTP, do not create user yet
      const otpRes = await fetch(`${API_BASE}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail })
      });

      if (!otpRes.ok) {
        const errorBody = await otpRes.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorBody.error || 'Failed to send OTP');
      }

      setLoading(false);
      setResendCountdown(60);
      setStep('otp');
    } catch (err) {
      console.error('Registration error:', err);
      // Provide a friendly error for common backend connection failures
      if (err.message === 'Failed to fetch') {
        setError('Cannot connect to the server. Please check your internet connection or ensure the backend is running.');
      } else {
        setError(err.message);
      }
      setLoading(false);
    }
  }

  async function resendOTP() {
    if (resendCountdown > 0) return
    
    setResendLoading(true)
    setError(null)

    try {
      const otpRes = await fetch(`${API_BASE}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() })
      })

      if (!otpRes.ok) {
        const errorBody = await otpRes.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorBody.error || 'Failed to resend OTP')
      }

      setResendCountdown(60)
      setOtp('')
    } catch (err) {
      console.error('Resend OTP error:', err)
      if (err.message === 'Failed to fetch') {
        setError('Cannot connect to the server to resend OTP.');
      } else {
        setError(err.message);
      }
    } finally {
      setResendLoading(false)
    }
  }

  async function verifyOTPAndComplete(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (!otp || otp.length !== 6) {
      setError('OTP must be 6 digits');
      setLoading(false);
      return;
    }

    try {
      // Step 1: Verify OTP
      const otpRes = await fetch(`${API_BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp })
      });

      if (!otpRes.ok) {
        const errorBody = await otpRes.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorBody.error || 'Failed to verify OTP');
      }

      // Step 2: Create Supabase Auth user
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password: password.trim(),
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: undefined
        }
      });

      if (authError) {
        throw new Error(authError.message || 'Failed to create account');
      }

      // Check if user already exists (Supabase returns a user but with empty identities for security reasons)
      if (authData?.user?.identities && authData.user.identities.length === 0) {
        throw new Error('An account with this email already exists. Please log in instead.');
      }

      if (!authData?.user?.id) {
        throw new Error('No user ID returned from auth');
      }

      // Step 3: Create user profile
      const profileRes = await fetch(`${API_BASE}/api/auth/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: authData.user.id,
          email: email.trim().toLowerCase(),
          full_name: fullName.trim()
        })
      });

      if (!profileRes.ok) {
        const errorBody = await profileRes.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorBody.error || 'Failed to create profile');
      }

      // Step 4: Confirm email in auth
      const confirmBody = { userId: authData.user.id };
      const confirmRes = await fetch(`${API_BASE}/api/auth/confirm-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(confirmBody)
      });

      if (!confirmRes.ok) {
        const errorBody = await confirmRes.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorBody.error || 'Failed to confirm email');
      }

      setLoading(false);
      setStep('success');
    } catch (err) {
      console.error('OTP verification error:', err);
      if (err.message === 'Failed to fetch') {
        setError('Cannot connect to the server. Please ensure the backend is running.');
      } else {
        setError(err.message);
      }
      setLoading(false);
    }
  }

  // Success screen
  if (step === 'success') {
    return (
      <DynamicGlassBackground>
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          style={{ width: '100%', maxWidth: 440, position: 'relative', zIndex: 1 }}
        >
          <div style={{
            background: 'rgba(255, 255, 255, 0.14)',
            backdropFilter: 'blur(32px) saturate(190%)',
            WebkitBackdropFilter: 'blur(32px) saturate(190%)',
            borderRadius: 28,
            border: '1.5px solid rgba(255, 255, 255, 0.42)',
            boxShadow: '0 30px 80px rgba(0, 0, 0, 0.4), inset 0 1px 1.5px rgba(255, 255, 255, 0.7)',
            padding: '36px 30px 30px',
            textAlign: 'center',
            boxSizing: 'border-box'
          }}>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 180, damping: 14, delay: 0.1 }}
              style={{
                width: 68,
                height: 68,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#fff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 34,
                boxShadow: '0 8px 24px rgba(16, 185, 129, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.5)',
                marginBottom: 18
              }}
            >
              ✓
            </motion.div>

            <h2 style={{
              margin: '0 0 8px 0',
              color: '#ffffff',
              fontSize: 22,
              fontWeight: 800,
              textShadow: '0 2px 10px rgba(0, 0, 0, 0.35)'
            }}>
              Email Verified Successfully!
            </h2>
            <p style={{
              color: 'rgba(255, 255, 255, 0.85)',
              margin: '0 0 20px 0',
              fontSize: 13.5,
              lineHeight: 1.6
            }}>
              Your account has been created. Admin approval is required before commercial ordering is activated.
            </p>

            <div style={{
              background: 'rgba(245, 158, 11, 0.16)',
              border: '1.5px solid rgba(245, 158, 11, 0.45)',
              backdropFilter: 'blur(10px)',
              padding: '14px 16px',
              borderRadius: 16,
              marginBottom: 20,
              textAlign: 'left'
            }}>
              <p style={{ margin: '0 0 4px 0', color: '#fef3c7', fontSize: 13, fontWeight: 700 }}>
                📋 Next Step Required
              </p>
              <p style={{ color: '#fde68a', fontSize: 12, margin: 0, lineHeight: 1.5 }}>
                Admin will verify your account before you can place orders (usually 24-48 hours).
              </p>
            </div>

            <Link
              to="/login"
              style={{
                display: 'block',
                width: '100%',
                padding: '13px 18px',
                borderRadius: 14,
                background: 'linear-gradient(135deg, rgba(125, 185, 220, 0.92) 0%, rgba(45, 110, 160, 0.96) 100%)',
                color: '#ffffff',
                fontSize: 15,
                fontWeight: 700,
                textDecoration: 'none',
                border: '1px solid rgba(255, 255, 255, 0.45)',
                boxShadow: '0 10px 28px rgba(15, 60, 100, 0.38), inset 0 1px 1px rgba(255, 255, 255, 0.6)',
                boxSizing: 'border-box'
              }}
            >
              Proceed to Sign In &rarr;
            </Link>
          </div>
        </motion.div>
      </DynamicGlassBackground>
    )
  }

  // OTP verification screen
  if (step === 'otp') {
    return (
      <DynamicGlassBackground>
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          style={{ width: '100%', maxWidth: 430, position: 'relative', zIndex: 1 }}
        >
          <div style={{
            background: 'rgba(255, 255, 255, 0.04)',
            backdropFilter: 'blur(7px)',
            WebkitBackdropFilter: 'blur(7px)',
            borderRadius: 28,
            border: '1.5px solid rgba(255, 255, 255, 0.32)',
            boxShadow: '0 25px 60px rgba(0, 0, 0, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.5)',
            padding: '32px 28px 26px',
            boxSizing: 'border-box'
          }}>
            <div style={{ textAlign: 'center', marginBottom: 22 }}>
              <div style={{ fontSize: 44, marginBottom: 8, filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.3))' }}>📬</div>
              <h2 style={{
                margin: '0 0 6px 0',
                color: '#ffffff',
                fontSize: 22,
                fontWeight: 800,
                textShadow: '0 2px 10px rgba(0, 0, 0, 0.35)'
              }}>
                Verify Your Email
              </h2>
              <p style={{
                color: 'rgba(255, 255, 255, 0.85)',
                margin: 0,
                fontSize: 13,
                lineHeight: 1.6
              }}>
                We've sent a 6-digit verification code to<br />
                <strong style={{ color: '#ffffff' }}>{email}</strong>
              </p>
            </div>

            <form onSubmit={verifyOTPAndComplete} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{
                  display: 'block',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: 'rgba(255, 255, 255, 0.9)',
                  marginBottom: 8,
                  textAlign: 'center'
                }}>
                  Enter Verification Code
                </label>
                <input
                  type="text"
                  className="glass-auth-input"
                  placeholder="••••••"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  maxLength="6"
                  autoFocus
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    fontSize: 28,
                    letterSpacing: '10px',
                    textAlign: 'center',
                    fontWeight: 700,
                    padding: '12px 14px',
                    border: '1.2px solid rgba(255, 255, 255, 0.35)',
                    borderRadius: 14,
                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                    color: '#ffffff',
                    outline: 'none',
                    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.15)',
                    transition: 'all 0.2s ease'
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = 'rgba(255, 255, 255, 0.85)';
                    e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.25)';
                    e.target.style.boxShadow = '0 0 0 3px rgba(56, 189, 248, 0.25)';
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = 'rgba(255, 255, 255, 0.42)';
                    e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.15)';
                    e.target.style.boxShadow = '0 4px 14px rgba(0, 0, 0, 0.15)';
                  }}
                  required
                />
              </div>

              {error && (
                <div ref={errorRef} className="alert error" style={{ fontSize: 12.5, padding: '8px 12px', borderRadius: 8 }}>
                  {error}
                </div>
              )}

              <motion.button
                type="submit"
                disabled={loading || otp.length !== 6}
                className={otp.length === 6 ? 'brand-animated-btn' : ''}
                whileHover={(!loading && otp.length === 6) ? { scale: 1.025 } : {}}
                whileTap={(!loading && otp.length === 6) ? { scale: 0.975 } : {}}
                style={{
                  width: '100%',
                  padding: '13px 18px',
                  borderRadius: 14,
                  background: otp.length !== 6 ? 'rgba(255, 255, 255, 0.12)' : undefined,
                  color: '#ffffff',
                  fontSize: 15,
                  fontWeight: 700,
                  border: otp.length === 6 ? undefined : '1px solid rgba(255, 255, 255, 0.25)',
                  cursor: (loading || otp.length !== 6) ? 'not-allowed' : 'pointer',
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
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify Code & Complete</span>
                      <span style={{ fontSize: 15 }}>➔</span>
                    </>
                  )}
                </span>
              </motion.button>
            </form>

            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid rgba(255, 255, 255, 0.2)', textAlign: 'center' }}>
              <button
                type="button"
                onClick={resendOTP}
                disabled={resendCountdown > 0 || resendLoading}
                style={{
                  background: 'none',
                  border: 'none',
                  color: resendCountdown > 0 ? 'rgba(255, 255, 255, 0.55)' : '#ffffff',
                  cursor: resendCountdown > 0 ? 'not-allowed' : 'pointer',
                  fontSize: 13,
                  fontWeight: 600,
                  textDecoration: resendCountdown > 0 ? 'none' : 'underline',
                  padding: 0
                }}
              >
                {resendLoading ? 'Sending...' : resendCountdown > 0 ? `Resend code in ${resendCountdown}s` : 'Resend Verification Code'}
              </button>
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => { setStep('form'); setOtp(''); setError(null); setResendCountdown(0); }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'rgba(255, 255, 255, 0.8)',
                    cursor: 'pointer',
                    fontSize: 12,
                    textDecoration: 'underline',
                    padding: 0
                  }}
                >
                  Change email address
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </DynamicGlassBackground>
    )
  }

  // Registration form screen
  return (
    <DynamicGlassBackground>
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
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
          boxSizing: 'border-box'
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
              Create your account
            </p>
          </div>

          {/* Registration Rules & Verification Notice */}
          <div style={{
            background: 'rgba(245, 158, 11, 0.08)',
            border: '1px solid rgba(245, 158, 11, 0.25)',
            borderRadius: 14,
            padding: '10px 13px',
            marginBottom: 14,
            textAlign: 'left'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <span style={{ fontSize: 13 }}>📋</span>
              <span style={{ color: '#fef3c7', fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Registration Guidelines & Rules
              </span>
            </div>
            <ul style={{
              margin: 0,
              paddingLeft: 18,
              color: 'rgba(255, 255, 255, 0.88)',
              fontSize: 11,
              lineHeight: 1.5,
              fontWeight: 500
            }}>
              <li>Email verification with 6-digit OTP is mandatory.</li>
              <li>Official account review is completed within 24-48 hours.</li>
              <li>Wholesale dispatching requires verified retailer credentials.</li>
            </ul>
          </div>

          {/* Registration Form */}
          <form onSubmit={sendOTP} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <div>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  className="glass-auth-input"
                  placeholder="User Name / Full Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '12px 42px 12px 16px',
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
                <span style={{
                  position: 'absolute',
                  right: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'rgba(255, 255, 255, 0.8)',
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center'
                }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </span>
              </div>
            </div>

            <div>
              <div style={{ position: 'relative' }}>
                <input
                  type="email"
                  className="glass-auth-input"
                  placeholder="Email Address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '12px 42px 12px 16px',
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
                <span style={{
                  position: 'absolute',
                  right: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'rgba(255, 255, 255, 0.8)',
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center'
                }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                    <polyline points="22,6 12,13 2,6" />
                  </svg>
                </span>
              </div>
            </div>

            <div>
              <div style={{ position: 'relative' }}>
                <input
                  type="password"
                  className="glass-auth-input"
                  placeholder="Password (min. 6 characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '12px 42px 12px 16px',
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
                <span style={{
                  position: 'absolute',
                  right: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'rgba(255, 255, 255, 0.65)',
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center'
                }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </span>
              </div>
            </div>

            {/* Mandatory Policy Verification & Agreement Card */}
            <div style={{
              marginTop: 4,
              padding: '12px 14px',
              borderRadius: 14,
              background: (hasReadTerms && hasReadPrivacy)
                ? 'rgba(16, 185, 129, 0.12)'
                : 'rgba(255, 255, 255, 0.04)',
              border: (hasReadTerms && hasReadPrivacy)
                ? '1.2px solid rgba(52, 211, 153, 0.45)'
                : '1.2px solid rgba(255, 255, 255, 0.22)',
              transition: 'all 0.3s ease'
            }}>
              <div style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: (hasReadTerms && hasReadPrivacy) ? '#86efac' : 'rgba(255, 255, 255, 0.85)',
                marginBottom: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <span>📋 Mandatory Compliance Review:</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: (hasReadTerms && hasReadPrivacy) ? '#86efac' : '#fed7aa' }}>
                  {(hasReadTerms && hasReadPrivacy) ? '✅ Ready to Accept' : '⚠️ Step 1 of 2'}
                </span>
              </div>

              {/* Policy Buttons to Read */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                <button
                  type="button"
                  onClick={handleOpenTerms}
                  style={{
                    padding: '7px 8px',
                    borderRadius: 8,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                    border: hasReadTerms ? '1px solid rgba(52, 211, 153, 0.5)' : '1px solid rgba(255, 255, 255, 0.25)',
                    background: hasReadTerms ? 'rgba(16, 185, 129, 0.20)' : 'rgba(255, 255, 255, 0.06)',
                    color: '#ffffff',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  📜 Terms {hasReadTerms ? '✅' : '🔗'}
                </button>

                <button
                  type="button"
                  onClick={handleOpenPrivacy}
                  style={{
                    padding: '7px 8px',
                    borderRadius: 8,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                    border: hasReadPrivacy ? '1px solid rgba(52, 211, 153, 0.5)' : '1px solid rgba(255, 255, 255, 0.25)',
                    background: hasReadPrivacy ? 'rgba(16, 185, 129, 0.20)' : 'rgba(255, 255, 255, 0.06)',
                    color: '#ffffff',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  🔒 Privacy {hasReadPrivacy ? '✅' : '🔗'}
                </button>
              </div>

              {/* Checkbox Section (Auto-ticked upon reading & accepting both policies) */}
              <label
                onClick={(e) => {
                  if (!hasReadTerms || !hasReadPrivacy) {
                    e.preventDefault()
                    setShowPolicyReminder(true)
                    setError('Please open and accept both Terms & Conditions and Privacy Policy above. This box will auto-tick once both are accepted.')
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  cursor: (!hasReadTerms || !hasReadPrivacy) ? 'not-allowed' : 'default',
                  userSelect: 'none'
                }}
              >
                <input
                  type="checkbox"
                  checked={hasReadTerms && hasReadPrivacy}
                  disabled={!hasReadTerms || !hasReadPrivacy}
                  readOnly
                  style={{
                    marginTop: 2,
                    cursor: (!hasReadTerms || !hasReadPrivacy) ? 'not-allowed' : 'default',
                    accentColor: '#10b981',
                    width: 17,
                    height: 17,
                    opacity: (!hasReadTerms || !hasReadPrivacy) ? 0.45 : 1
                  }}
                />
                <span style={{
                  fontSize: 11.5,
                  color: (hasReadTerms && hasReadPrivacy) ? '#ffffff' : 'rgba(255, 255, 255, 0.75)',
                  lineHeight: 1.45,
                  fontWeight: 500
                }}>
                  I confirm that I have read, understood, and agree to the <strong>Terms & Conditions</strong> and <strong>Privacy Policy</strong>.
                </span>
              </label>

              {(!hasReadTerms || !hasReadPrivacy) ? (
                <div style={{ fontSize: 10.5, color: '#fef08a', marginTop: 6, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>🔒</span> Please open and accept both policies above to auto-tick this agreement box.
                </div>
              ) : (
                <div style={{ fontSize: 10.5, color: '#86efac', marginTop: 6, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>✅</span> Both policies accepted & verified. Ready to register!
                </div>
              )}
            </div>

            {error && (
              <div ref={errorRef} className="alert error" style={{ fontSize: 12.5, padding: '8px 12px', borderRadius: 8, marginTop: 10 }}>
                {error}
              </div>
            )}

            <motion.button
              type="submit"
              disabled={loading || !agreedToTerms}
              className={agreedToTerms ? 'brand-animated-btn' : ''}
              whileHover={(!loading && agreedToTerms) ? { scale: 1.025 } : {}}
              whileTap={(!loading && agreedToTerms) ? { scale: 0.975 } : {}}
              style={{
                width: '100%',
                padding: '13px 18px',
                borderRadius: 14,
                background: agreedToTerms
                  ? undefined
                  : 'rgba(255, 255, 255, 0.12)',
                color: '#ffffff',
                fontSize: 15,
                fontWeight: 700,
                letterSpacing: '0.02em',
                border: agreedToTerms ? undefined : '1px solid rgba(255, 255, 255, 0.25)',
                cursor: (loading || !agreedToTerms) ? 'not-allowed' : 'pointer',
                marginTop: 4,
                opacity: agreedToTerms ? 1 : 0.6,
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
                    <span>Creating account...</span>
                  </>
                ) : (
                  <>
                    <span>Create Account & Send Code</span>
                    <span style={{ fontSize: 15 }}>➔</span>
                  </>
                )}
              </span>
            </motion.button>
          </form>

          {/* Sign In Link */}
          <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13, color: 'rgba(255, 255, 255, 0.85)' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: '#ffffff', fontWeight: 700, textDecoration: 'underline' }}>
              Sign in here
            </Link>
          </div>

          {/* Trust and Compliance Badges */}
          <div style={{
            marginTop: 14,
            padding: '9px 12px',
            background: 'rgba(255, 255, 255, 0.10)',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            borderRadius: 12,
            fontSize: 11,
            color: 'rgba(255, 255, 255, 0.85)',
            textAlign: 'center',
            fontWeight: 600,
            backdropFilter: 'blur(8px)'
          }}>
            🔒 256-Bit SSL Secured | ✅ Official {distributorTitle} Channel | ⏱️ Instant OTP
          </div>
        </div>
      </motion.div>

      {/* In-Page Centered Policy Review Modal */}
      <AnimatePresence>
        {activeModal && (
          <PolicyModal
            type={activeModal}
            isAccepted={activeModal === 'terms' ? hasReadTerms : hasReadPrivacy}
            authorizedTitle={authorizedTitle}
            onClose={handleCloseModal}
            onAccept={() => handleAcceptModal(activeModal)}
          />
        )}
      </AnimatePresence>
    </DynamicGlassBackground>
  )
}

function PolicyModal({ type, isAccepted = false, onClose, onAccept, authorizedTitle: propAuthorizedTitle }) {
  const branding = useBranding?.() || {}
  const authorizedTitle = propAuthorizedTitle || branding.authorizedTitle || 'Authorized Distributor'
  const isTerms = type === 'terms'
  const [modalLang, setModalLang] = useState('en')
  const [modalSearch, setModalSearch] = useState('')

  // Scroll & Read-to-End Tracking (Preserved 100% logic)
  const bodyRef = useRef(null)
  const bottomSentinelRef = useRef(null)
  const [hasReachedBottom, setHasReachedBottom] = useState(isAccepted || false)
  const [scrollProgress, setScrollProgress] = useState(isAccepted ? 100 : 0)

  const translations = isTerms ? termsTranslations : privacyTranslations
  const t = translations?.[modalLang] || translations?.['en'] || {}
  const fallback = translations?.['en'] || {}
  const sectionKeys = Object.keys(t.sections || fallback.sections || {})

  const filteredKeys = sectionKeys.filter(key => {
    if (!modalSearch.trim()) return true
    const sec = t.sections?.[key] || fallback.sections?.[key]
    if (!sec) return false
    const q = modalSearch.toLowerCase()
    return (
      sec.title?.toLowerCase().includes(q) ||
      sec.content?.toLowerCase().includes(q) ||
      sec.text1?.toLowerCase().includes(q) ||
      sec.text2?.toLowerCase().includes(q) ||
      sec.text3?.toLowerCase().includes(q)
    )
  })

  // IntersectionObserver on bottom sentinel to unlock Accept button
  useEffect(() => {
    if (hasReachedBottom) return
    const el = bottomSentinelRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setHasReachedBottom(true)
          setScrollProgress(100)
        }
      },
      { root: bodyRef.current, threshold: 0.1 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [filteredKeys, hasReachedBottom])

  // Scroll handler on body container
  const handleBodyScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget
    if (scrollHeight <= clientHeight) {
      setHasReachedBottom(true)
      setScrollProgress(100)
      return
    }
    const currentProgress = Math.min(100, Math.max(0, Math.round((scrollTop / (scrollHeight - clientHeight)) * 100)))
    setScrollProgress(currentProgress)
    if (scrollTop + clientHeight >= scrollHeight - 35) {
      setHasReachedBottom(true)
    }
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        background: 'radial-gradient(ellipse at 50% 25%, rgba(255, 103, 31, 0.10) 0%, rgba(15, 23, 42, 0.45) 60%, rgba(8, 14, 26, 0.75) 100%)',
        backdropFilter: 'blur(26px) saturate(190%)',
        WebkitBackdropFilter: 'blur(26px) saturate(190%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'clamp(8px, 2.5vw, 24px)',
        boxSizing: 'border-box'
      }}
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.94, opacity: 0, y: 20 }}
        transition={{ type: 'spring', damping: 28, stiffness: 350 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 880,
          width: '100%',
          height: 'min(92vh, 880px)',
          maxHeight: '94dvh',
          background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.08) 50%, rgba(255, 255, 255, 0.16) 100%)',
          backdropFilter: 'blur(45px) saturate(220%)',
          WebkitBackdropFilter: 'blur(45px) saturate(220%)',
          borderRadius: 'clamp(20px, 3.5vw, 28px)',
          border: '1.5px solid rgba(255, 255, 255, 0.45)',
          boxShadow: '0 30px 80px rgba(0, 0, 0, 0.38), 0 0 40px rgba(255, 103, 31, 0.12), inset 0 2px 2px rgba(255, 255, 255, 0.85), inset 0 -2px 2px rgba(0, 0, 0, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#ffffff',
          position: 'relative',
          boxSizing: 'border-box'
        }}
      >
        {/* Simple & Clean Frosted Header */}
        <div style={{
          padding: 'clamp(14px, 2.5vw, 18px) clamp(16px, 3vw, 24px)',
          background: 'rgba(255, 255, 255, 0.12)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.25)',
          backdropFilter: 'blur(25px)',
          WebkitBackdropFilter: 'blur(25px)',
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 12
        }}>
          {/* Header Row 1: Icon + Title & Badges on Left | Language Selector & Close on Right */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: 'linear-gradient(135deg, rgba(255, 103, 31, 0.8) 0%, rgba(245, 158, 11, 0.8) 100%)',
                boxShadow: '0 4px 14px rgba(255, 103, 31, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.6)',
                border: '1px solid rgba(255, 255, 255, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
                flexShrink: 0
              }}>
                {isTerms ? '📜' : '🔒'}
              </div>
              <div>
                <h2 style={{
                  margin: 0,
                  fontSize: 'clamp(17px, 3.2vw, 21px)',
                  fontWeight: 800,
                  color: '#ffffff',
                  letterSpacing: '-0.01em',
                  textShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
                  lineHeight: 1.2
                }}>
                  {t.heroTitle || (isTerms ? 'Terms & Conditions' : 'Privacy & Data Protection')}
                </h2>
                <div style={{
                  fontSize: 'clamp(10.5px, 2vw, 11.5px)',
                  color: 'rgba(255, 255, 255, 0.85)',
                  fontWeight: 500,
                  marginTop: 2
                }}>
                  {isTerms ? `${authorizedTitle} Commercial Agreement` : 'DPDP Act & Statutory Protection'} • Bihar, India
                </div>
              </div>
            </div>

            {/* Language Selector & Close Icon */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <select
                value={modalLang}
                onChange={(e) => setModalLang(e.target.value)}
                aria-label="Select policy language"
                style={{
                  background: 'rgba(255, 255, 255, 0.16)',
                  border: '1px solid rgba(255, 255, 255, 0.40)',
                  borderRadius: 12,
                  color: '#ffffff',
                  padding: '7px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                  outline: 'none',
                  cursor: 'pointer',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)'
                }}
              >
                <option value="en" style={{ background: '#0f172a', color: '#ffffff' }}>🇬🇧 English</option>
                <option value="hi" style={{ background: '#0f172a', color: '#ffffff' }}>🇮🇳 हिंदी</option>
                <option value="bho" style={{ background: '#0f172a', color: '#ffffff' }}>🇮🇳 भोजपुरी</option>
                <option value="mai" style={{ background: '#0f172a', color: '#ffffff' }}>🇮🇳 मैथिली</option>
                <option value="mag" style={{ background: '#0f172a', color: '#ffffff' }}>🇮🇳 मगही</option>
              </select>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close policy"
                style={{
                  background: 'rgba(255, 255, 255, 0.16)',
                  border: '1px solid rgba(255, 255, 255, 0.40)',
                  borderRadius: '50%',
                  width: 34,
                  height: 34,
                  color: '#ffffff',
                  fontSize: 14,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s ease',
                  backdropFilter: 'blur(10px)',
                  WebkitBackdropFilter: 'blur(10px)',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.30)'
                  e.currentTarget.style.transform = 'scale(1.05)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.16)'
                  e.currentTarget.style.transform = 'scale(1)'
                }}
              >
                ✕
              </button>
            </div>
          </div>

          {/* Header Row 2: Search Input & Clean Progress Capsule */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10
          }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <input
                type="text"
                placeholder={isTerms ? 'Search clauses, COD, pricing...' : 'Search privacy, route telemetry, OTPs...'}
                value={modalSearch}
                onChange={(e) => setModalSearch(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '8px 12px 8px 34px',
                  borderRadius: 12,
                  border: '1px solid rgba(255, 255, 255, 0.35)',
                  background: 'rgba(255, 255, 255, 0.12)',
                  color: '#ffffff',
                  fontSize: 'clamp(12px, 2.2vw, 13px)',
                  outline: 'none',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  transition: 'all 0.2s ease'
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(255, 103, 31, 0.8)'
                  e.currentTarget.style.boxShadow = '0 0 0 3px rgba(255, 103, 31, 0.25)'
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.35)'
                  e.currentTarget.style.boxShadow = 'none'
                }}
              />
              <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: 'rgba(255, 255, 255, 0.7)' }}>
                🔍
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <span style={{
                fontSize: 'clamp(10.5px, 2vw, 11.5px)',
                color: '#ffffff',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 10,
                background: 'rgba(255, 255, 255, 0.14)',
                border: '1px solid rgba(255, 255, 255, 0.30)'
              }}>
                {filteredKeys.length} Chapters
              </span>

              <span style={{
                fontSize: 'clamp(10.5px, 2vw, 11.5px)',
                fontWeight: 700,
                color: hasReachedBottom ? '#86efac' : '#fed7aa',
                padding: '4px 10px',
                borderRadius: 10,
                background: hasReachedBottom ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255, 103, 31, 0.20)',
                border: hasReachedBottom ? '1px solid rgba(52, 211, 153, 0.50)' : '1px solid rgba(255, 103, 31, 0.40)'
              }}>
                {hasReachedBottom ? '✅ 100% Read' : `${scrollProgress}% Read`}
              </span>
            </div>
          </div>

          {/* Integrated Thin Liquid Progress Bar */}
          <div style={{
            height: 3,
            width: '100%',
            background: 'rgba(255, 255, 255, 0.14)',
            borderRadius: 99,
            overflow: 'hidden'
          }}>
            <div style={{
              height: '100%',
              width: `${scrollProgress}%`,
              background: 'linear-gradient(90deg, #ff671f 0%, #f59e0b 50%, #10b981 100%)',
              transition: 'width 0.15s ease',
              boxShadow: '0 0 10px rgba(245, 158, 11, 0.6)'
            }} />
          </div>
        </div>

        {/* Pure Liquid Glass Scrollable Content Body */}
        <div
          ref={bodyRef}
          onScroll={handleBodyScroll}
          className="pure-glass-policy-body"
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: 'clamp(14px, 2.5vw, 22px) clamp(16px, 3vw, 24px)',
            fontSize: 'clamp(12.5px, 2vw, 13.5px)',
            color: '#ffffff',
            lineHeight: 1.65,
            WebkitOverflowScrolling: 'touch'
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {filteredKeys.map((key, i) => {
              const sec = t.sections?.[key] || fallback.sections?.[key]
              if (!sec) return null
              const chapterNum = String(i + 1).padStart(2, '0')

              return (
                <div
                  key={key}
                  style={{
                    padding: 'clamp(14px, 2.5vw, 18px)',
                    borderRadius: 16,
                    background: 'rgba(255, 255, 255, 0.12)',
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                    border: '1px solid rgba(255, 255, 255, 0.32)',
                    boxShadow: '0 8px 28px rgba(0, 0, 0, 0.12), inset 0 1px 1.5px rgba(255, 255, 255, 0.55)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {/* Chapter Header */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <span style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                      color: '#ffffff',
                      fontSize: 11.5,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'monospace',
                      boxShadow: '0 2px 8px rgba(245, 158, 11, 0.35)',
                      flexShrink: 0
                    }}>
                      {chapterNum}
                    </span>
                    <h3 style={{
                      fontSize: 'clamp(14.5px, 2.6vw, 16px)',
                      fontWeight: 800,
                      color: '#ffffff',
                      margin: 0,
                      letterSpacing: '-0.01em',
                      wordBreak: 'break-word',
                      textShadow: '0 1px 4px rgba(0, 0, 0, 0.25)'
                    }}>
                      {sec.title?.replace(/^\d+\.\s*/, '')}
                    </h3>
                  </div>

                  {/* Main Clause Text */}
                  <p style={{
                    margin: '0 0 10px',
                    fontSize: 'clamp(12px, 2.1vw, 13px)',
                    color: 'rgba(255, 255, 255, 0.95)',
                    lineHeight: 1.65,
                    whiteSpace: 'pre-line',
                    wordBreak: 'break-word'
                  }}>
                    {sec.content}
                  </p>

                  {/* Callout Warning */}
                  {sec.warning && (
                    <div style={{
                      margin: '10px 0',
                      padding: '10px 14px',
                      borderRadius: 12,
                      background: 'rgba(239, 68, 68, 0.20)',
                      border: '1px solid rgba(248, 113, 113, 0.50)',
                      color: '#fee2e2',
                      fontSize: 12,
                      fontWeight: 600,
                      lineHeight: 1.5,
                      backdropFilter: 'blur(10px)',
                      WebkitBackdropFilter: 'blur(10px)',
                      wordBreak: 'break-word'
                    }}>
                      ⚠️ {sec.warning}
                    </div>
                  )}

                  {/* Stages */}
                  {sec.stages && (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                      gap: 8,
                      margin: '10px 0'
                    }}>
                      {sec.stages.map((stg, idx) => (
                        <div key={idx} style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          background: 'rgba(255, 255, 255, 0.10)',
                          border: '1px solid rgba(255, 255, 255, 0.25)',
                          fontSize: 11.5
                        }}>
                          <div style={{ fontWeight: 800, color: '#fef08a', marginBottom: 2 }}>{stg.name}</div>
                          <div style={{ color: 'rgba(255, 255, 255, 0.85)', fontSize: 11 }}>{stg.desc}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Equation Block */}
                  {sec.equation && (
                    <div style={{
                      margin: '10px 0',
                      padding: '10px 14px',
                      borderRadius: 10,
                      background: 'rgba(15, 23, 42, 0.60)',
                      border: '1px solid rgba(56, 189, 248, 0.45)',
                      color: '#86efac',
                      fontFamily: 'monospace',
                      fontSize: 'clamp(11px, 2.2vw, 12px)',
                      fontWeight: 700,
                      overflowX: 'auto'
                    }}>
                      {sec.equation}
                    </div>
                  )}

                  {/* Sub Clauses */}
                  {sec.sub1 && (
                    <div style={{ marginTop: 10, padding: '9px 13px', borderRadius: 10, background: 'rgba(255, 255, 255, 0.08)', borderLeft: '3px solid #f59e0b' }}>
                      <strong style={{ fontSize: 12.5, color: '#fef08a', display: 'block', marginBottom: 2 }}>{sec.sub1}</strong>
                      <span style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.90)', lineHeight: 1.55 }}>{sec.text1}</span>
                    </div>
                  )}

                  {sec.sub2 && (
                    <div style={{ marginTop: 8, padding: '9px 13px', borderRadius: 10, background: 'rgba(255, 255, 255, 0.08)', borderLeft: '3px solid #f59e0b' }}>
                      <strong style={{ fontSize: 12.5, color: '#fef08a', display: 'block', marginBottom: 2 }}>{sec.sub2}</strong>
                      <span style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.90)', lineHeight: 1.55 }}>{sec.text2}</span>
                    </div>
                  )}

                  {sec.sub3 && (
                    <div style={{ marginTop: 8, padding: '9px 13px', borderRadius: 10, background: 'rgba(255, 255, 255, 0.08)', borderLeft: '3px solid #f59e0b' }}>
                      <strong style={{ fontSize: 12.5, color: '#fef08a', display: 'block', marginBottom: 2 }}>{sec.sub3}</strong>
                      <span style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.90)', lineHeight: 1.55 }}>{sec.text3}</span>
                    </div>
                  )}

                  {sec.points && (
                    <ul style={{ margin: '10px 0 0 16px', padding: 0, fontSize: 12, color: 'rgba(255, 255, 255, 0.90)', lineHeight: 1.6 }}>
                      {sec.points.map((pt, idx) => (
                        <li key={idx} style={{ marginBottom: 4 }}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}

            {/* End of Document Radiant Liquid Glass Card */}
            <div
              ref={bottomSentinelRef}
              style={{
                marginTop: 14,
                padding: 'clamp(20px, 3.5vw, 26px)',
                borderRadius: 20,
                background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.25) 0%, rgba(16, 185, 129, 0.25) 100%)',
                border: '1.5px solid rgba(255, 255, 255, 0.55)',
                textAlign: 'center',
                boxShadow: '0 12px 36px rgba(0, 0, 0, 0.20), inset 0 1.5px 2px rgba(255, 255, 255, 0.70)',
                backdropFilter: 'blur(25px)',
                WebkitBackdropFilter: 'blur(25px)'
              }}
            >
              <div style={{
                fontSize: 'clamp(14px, 2.8vw, 16px)',
                fontWeight: 800,
                color: '#ffffff',
                marginBottom: 6,
                textShadow: '0 2px 6px rgba(0, 0, 0, 0.3)'
              }}>
                🏁 End of {isTerms ? 'Terms & Conditions' : 'Privacy & Data Protection'}
              </div>
              <p style={{
                fontSize: 'clamp(12px, 2.2vw, 13px)',
                color: 'rgba(255, 255, 255, 0.95)',
                maxWidth: 580,
                margin: '0 auto 16px',
                lineHeight: 1.55
              }}>
                You have reached the end of all official chapters. Click the button below to confirm that you have read, understood, and accept this {isTerms ? 'Commercial B2B Agreement' : 'Data Protection Policy'}.
              </p>

              <button
                type="button"
                onClick={onAccept}
                className="brand-animated-btn"
                style={{
                  width: '100%',
                  maxWidth: 460,
                  padding: '13px 24px',
                  borderRadius: 12,
                  fontSize: 'clamp(13px, 2.5vw, 14.5px)',
                  fontWeight: 800,
                  letterSpacing: '0.02em',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  minHeight: 46,
                  boxShadow: '0 6px 20px rgba(255, 103, 31, 0.45)',
                  border: '1px solid rgba(255, 255, 255, 0.50)',
                  transition: 'all 0.2s ease'
                }}
              >
                ✅ Accept & Mark as Read
              </button>
            </div>
          </div>
        </div>

        {/* Minimalist Liquid Frosted Footer (NO Jump to End button) */}
        <div style={{
          padding: 'clamp(10px, 2vw, 14px) clamp(16px, 3vw, 24px)',
          background: 'rgba(255, 255, 255, 0.15)',
          borderTop: '1px solid rgba(255, 255, 255, 0.35)',
          backdropFilter: 'blur(35px) saturate(210%)',
          WebkitBackdropFilter: 'blur(35px) saturate(210%)',
          boxShadow: '0 -8px 30px rgba(0, 0, 0, 0.12), inset 0 1px 1px rgba(255, 255, 255, 0.60)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          flexShrink: 0
        }}>
          {/* Left status */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {!hasReachedBottom ? (
              <span style={{ fontSize: 'clamp(11.5px, 2vw, 12.5px)', color: 'rgba(255, 255, 255, 0.95)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>📜</span> Scroll to bottom to unlock Accept ({scrollProgress}%)
              </span>
            ) : (
              <span style={{ fontSize: 'clamp(11.5px, 2.2vw, 12.5px)', color: '#86efac', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5 }}>
                <span>✅</span> Document Fully Reviewed & Ready to Accept
              </span>
            )}
          </div>

          {/* Right Action Buttons */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginLeft: 'auto' }}>
            <AnimatePresence>
              {hasReachedBottom ? (
                <motion.button
                  key="accept-btn"
                  initial={{ opacity: 0, scale: 0.90, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.90, y: 6 }}
                  transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                  type="button"
                  onClick={onAccept}
                  className="brand-animated-btn"
                  style={{
                    padding: '8px 20px',
                    borderRadius: 12,
                    fontSize: 'clamp(12px, 2.2vw, 13px)',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 4px 16px rgba(255, 103, 31, 0.40)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    minHeight: 38,
                    border: '1px solid rgba(255, 255, 255, 0.50)'
                  }}
                >
                  ✓ Accept & Mark as Read
                </motion.button>
              ) : (
                <button
                  type="button"
                  disabled
                  style={{
                    padding: '8px 16px',
                    borderRadius: 12,
                    border: '1px dashed rgba(255, 255, 255, 0.35)',
                    background: 'rgba(255, 255, 255, 0.08)',
                    color: 'rgba(255, 255, 255, 0.65)',
                    fontSize: 'clamp(11.5px, 2.1vw, 12px)',
                    fontWeight: 600,
                    cursor: 'not-allowed',
                    minHeight: 38
                  }}
                  title="Please scroll through all chapters to the end to accept"
                >
                  ⏳ Scroll to End to Accept
                </button>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 16px',
                borderRadius: 12,
                border: '1px solid rgba(255, 255, 255, 0.40)',
                background: 'rgba(255, 255, 255, 0.16)',
                color: '#ffffff',
                fontSize: 'clamp(12px, 2.2vw, 12.5px)',
                fontWeight: 600,
                cursor: 'pointer',
                backdropFilter: 'blur(10px)',
                WebkitBackdropFilter: 'blur(10px)',
                minHeight: 38,
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.26)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.16)'
              }}
            >
              Close
            </button>
          </div>
        </div>

        {/* Scoped Liquid Frosted Scrollbar Style */}
        <style>{`
          .pure-glass-policy-body::-webkit-scrollbar {
            width: 7px;
          }
          .pure-glass-policy-body::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
          }
          .pure-glass-policy-body::-webkit-scrollbar-thumb {
            background: rgba(255, 255, 255, 0.35);
            border-radius: 99px;
            backdrop-filter: blur(10px);
          }
          .pure-glass-policy-body::-webkit-scrollbar-thumb:hover {
            background: rgba(255, 103, 31, 0.65);
          }
        `}</style>
      </motion.div>
    </motion.div>,
    document.body
  )
}
