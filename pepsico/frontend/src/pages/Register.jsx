import React, { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { motion, AnimatePresence } from 'framer-motion'
import BrandVideoLogo from '../components/BrandVideoLogo'
import { termsTranslations } from '../lib/termsTranslations'
import { privacyTranslations } from '../lib/privacyTranslations'
import { useBranding } from '../context/BrandingContext'

const rawApiBase = import.meta.env.VITE_API_BASE || 'http://localhost:5001';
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
    if (type === 'terms') setHasReadTerms(true)
    if (type === 'privacy') setHasReadPrivacy(true)
    setActiveModal(null)
  }

  async function sendOTP(e) {
    e.preventDefault();
    setError(null);
    setShowPolicyReminder(false);

    // Validate that both policies have been opened and agreement is checked
    if (!hasReadTerms || !hasReadPrivacy) {
      setError('You must open and review both the Terms & Conditions and Privacy Policy before creating your account.');
      setShowPolicyReminder(true);
      return;
    }

    if (!agreedToTerms) {
      setError('Please check the agreement box to accept the Terms & Conditions and Privacy Policy.');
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
      <div style={{
        minHeight: '100vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px 36px',
        background: 'radial-gradient(ellipse at 50% 15%, #ffffff 0%, #fdfbf7 45%, #f6f0e4 100%)',
        position: 'relative',
        overflow: 'hidden',
        boxSizing: 'border-box'
      }}>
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
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          style={{ width: '100%', maxWidth: 440, position: 'relative', zIndex: 1 }}
        >
          <div style={{
            background: 'rgba(255, 255, 255, 0.84)',
            backdropFilter: 'blur(16px) saturate(180%)',
            WebkitBackdropFilter: 'blur(16px) saturate(180%)',
            borderRadius: 24,
            border: '1.5px solid rgba(220, 192, 140, 0.45)',
            boxShadow: '0 20px 48px rgba(160, 120, 50, 0.08), 0 4px 16px rgba(0, 0, 0, 0.03), inset 0 1px 1px rgba(255, 255, 255, 0.95)',
            padding: '32px 28px 26px',
            textAlign: 'center',
            boxSizing: 'border-box'
          }}>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 180, damping: 14, delay: 0.1 }}
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#fff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 32,
                boxShadow: '0 8px 24px rgba(16, 185, 129, 0.3)',
                marginBottom: 16
              }}
            >
              ✓
            </motion.div>

            <h2 style={{
              margin: '0 0 8px 0',
              color: '#0f172a',
              fontSize: 20,
              fontWeight: 800
            }}>
              Email Verified Successfully!
            </h2>
            <p style={{
              color: '#64748b',
              margin: '0 0 20px 0',
              fontSize: 13,
              lineHeight: 1.6
            }}>
              Your account has been created. Admin approval is required before commercial ordering is activated.
            </p>

            <div style={{
              background: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              padding: '12px 14px',
              borderRadius: 12,
              marginBottom: 16,
              textAlign: 'left'
            }}>
              <p style={{ margin: '0 0 4px 0', color: '#92400e', fontSize: 12.5, fontWeight: 700 }}>
                📋 Next Step Required
              </p>
              <p style={{ color: '#b45309', fontSize: 12, margin: 0, lineHeight: 1.5 }}>
                Admin will verify your account before you can place orders (usually 24-48 hours).
              </p>
            </div>

            <Link
              to="/login"
              style={{
                display: 'block',
                width: '100%',
                padding: '12px 16px',
                borderRadius: 10,
                background: 'linear-gradient(135deg, #e28c38 0%, #c86d1f 100%)',
                color: '#ffffff',
                fontSize: 14.5,
                fontWeight: 600,
                textDecoration: 'none',
                boxShadow: '0 6px 18px rgba(200, 109, 31, 0.28)',
                boxSizing: 'border-box',
                marginTop: 8
              }}
            >
              Proceed to Sign In &rarr;
            </Link>
          </div>
        </motion.div>
      </div>
    )
  }

  // OTP verification screen
  if (step === 'otp') {
    return (
      <div style={{
        minHeight: '100vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px 36px',
        background: 'radial-gradient(ellipse at 50% 15%, #ffffff 0%, #fdfbf7 45%, #f6f0e4 100%)',
        position: 'relative',
        overflow: 'hidden',
        boxSizing: 'border-box'
      }}>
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
          style={{ width: '100%', maxWidth: 420, position: 'relative', zIndex: 1 }}
        >
          <div style={{
            background: 'rgba(255, 255, 255, 0.82)',
            backdropFilter: 'blur(16px) saturate(180%)',
            WebkitBackdropFilter: 'blur(16px) saturate(180%)',
            borderRadius: 24,
            border: '1.5px solid rgba(220, 192, 140, 0.45)',
            boxShadow: '0 20px 48px rgba(160, 120, 50, 0.08), 0 4px 16px rgba(0, 0, 0, 0.03), inset 0 1px 1px rgba(255, 255, 255, 0.95)',
            padding: '28px 28px 24px',
            boxSizing: 'border-box'
          }}>
            <div style={{ textAlign: 'center', marginBottom: 20 }}>
              <div style={{ fontSize: 40, marginBottom: 8 }}>📬</div>
              <h2 style={{
                margin: '0 0 6px 0',
                color: '#0f172a',
                fontSize: 19,
                fontWeight: 800
              }}>
                Verify Your Email
              </h2>
              <p style={{
                color: '#64748b',
                margin: 0,
                fontSize: 12.5,
                lineHeight: 1.6
              }}>
                We've sent a 6-digit verification code to<br />
                <strong style={{ color: '#0f172a' }}>{email}</strong>
              </p>
            </div>

            <form onSubmit={verifyOTPAndComplete} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{
                  display: 'block',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#334155',
                  marginBottom: 6,
                  textAlign: 'center'
                }}>
                  Enter Verification Code
                </label>
                <input
                  type="text"
                  placeholder="••••••"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  maxLength="6"
                  autoFocus
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    fontSize: 26,
                    letterSpacing: '8px',
                    textAlign: 'center',
                    fontWeight: 700,
                    padding: '10px 12px',
                    border: '1px solid rgba(203, 213, 225, 0.85)',
                    borderRadius: 10,
                    backgroundColor: 'rgba(255, 255, 255, 0.85)',
                    color: '#0f172a',
                    outline: 'none',
                    transition: 'all 0.2s ease'
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = '#d97706';
                    e.target.style.backgroundColor = '#ffffff';
                    e.target.style.boxShadow = '0 0 0 3px rgba(217, 119, 6, 0.12)';
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = 'rgba(203, 213, 225, 0.85)';
                    e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.85)';
                    e.target.style.boxShadow = 'none';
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
                whileTap={{ scale: 0.985 }}
                style={{
                  width: '100%',
                  padding: '11px 16px',
                  borderRadius: 10,
                  background: otp.length !== 6 ? '#cbd5e1' : 'linear-gradient(135deg, #e28c38 0%, #c86d1f 100%)',
                  color: '#ffffff',
                  fontSize: 14,
                  fontWeight: 600,
                  border: 'none',
                  cursor: (loading || otp.length !== 6) ? 'not-allowed' : 'pointer',
                  boxShadow: otp.length !== 6 ? 'none' : '0 6px 18px rgba(200, 109, 31, 0.28)',
                  transition: 'all 0.2s ease'
                }}
              >
                {loading ? 'Verifying...' : 'Verify Code & Complete'}
              </motion.button>
            </form>

            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(226, 232, 240, 0.8)', textAlign: 'center' }}>
              <button
                type="button"
                onClick={resendOTP}
                disabled={resendCountdown > 0 || resendLoading}
                style={{
                  background: 'none',
                  border: 'none',
                  color: resendCountdown > 0 ? '#94a3b8' : '#2563eb',
                  cursor: resendCountdown > 0 ? 'not-allowed' : 'pointer',
                  fontSize: 12.5,
                  fontWeight: 600,
                  padding: 0
                }}
              >
                {resendLoading ? 'Sending...' : resendCountdown > 0 ? `Resend code in ${resendCountdown}s` : 'Resend Verification Code'}
              </button>
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => { setStep('form'); setOtp(''); setError(null); setResendCountdown(0); }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#64748b',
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
      </div>
    )
  }

  // Registration form screen
  return (
    <div style={{
      minHeight: '100vh',
      width: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px 16px 36px',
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
      <div style={{
        position: 'absolute',
        bottom: '10%',
        right: '25%',
        width: 320,
        height: 280,
        background: 'radial-gradient(circle, rgba(10, 29, 83, 0.04) 0%, transparent 70%)',
        borderRadius: '50%',
        filter: 'blur(40px)',
        pointerEvents: 'none',
        zIndex: 0
      }} />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        style={{ width: '100%', maxWidth: 420, position: 'relative', zIndex: 1 }}
      >
        <div style={{
          background: 'rgba(255, 255, 255, 0.82)',
          backdropFilter: 'blur(16px) saturate(180%)',
          WebkitBackdropFilter: 'blur(16px) saturate(180%)',
          borderRadius: 24,
          border: '1.5px solid rgba(220, 192, 140, 0.45)',
          boxShadow: '0 20px 48px rgba(160, 120, 50, 0.08), 0 4px 16px rgba(0, 0, 0, 0.03), inset 0 1px 1px rgba(255, 255, 255, 0.95)',
          padding: '28px 28px 24px',
          boxSizing: 'border-box'
        }}>
          {/* Header & Brand Logo */}
          <div style={{ textAlign: 'center', marginBottom: 20 }}>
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
              Create your account
            </p>
          </div>

          {/* Registration Rules & Verification Notice */}
          <div style={{
            background: 'rgba(245, 158, 11, 0.07)',
            border: '1px solid rgba(245, 158, 11, 0.28)',
            borderRadius: 12,
            padding: '12px 14px',
            marginBottom: 16,
            textAlign: 'left'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
              <span style={{ fontSize: 13 }}>📋</span>
              <span style={{ color: '#92400e', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Registration Guidelines & Rules
              </span>
            </div>
            <ul style={{
              margin: 0,
              paddingLeft: 18,
              color: '#b45309',
              fontSize: 11.5,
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
              <label style={{
                display: 'block',
                fontSize: 12.5,
                fontWeight: 600,
                color: '#334155',
                marginBottom: 5,
                letterSpacing: '0.01em'
              }}>
                Full Name / Business Owner
              </label>
              <input
                type="text"
                placeholder="Enter full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 13px',
                  border: '1px solid rgba(203, 213, 225, 0.8)',
                  borderRadius: 10,
                  fontSize: 13.5,
                  color: '#0f172a',
                  backgroundColor: 'rgba(255, 255, 255, 0.75)',
                  backdropFilter: 'blur(8px)',
                  outline: 'none',
                  transition: 'all 0.2s ease'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#d97706';
                  e.target.style.backgroundColor = '#ffffff';
                  e.target.style.boxShadow = '0 0 0 3px rgba(217, 119, 6, 0.12)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = 'rgba(203, 213, 225, 0.8)';
                  e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.75)';
                  e.target.style.boxShadow = 'none';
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
                Email Address
              </label>
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 13px',
                  border: '1px solid rgba(203, 213, 225, 0.8)',
                  borderRadius: 10,
                  fontSize: 13.5,
                  color: '#0f172a',
                  backgroundColor: 'rgba(255, 255, 255, 0.75)',
                  backdropFilter: 'blur(8px)',
                  outline: 'none',
                  transition: 'all 0.2s ease'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#d97706';
                  e.target.style.backgroundColor = '#ffffff';
                  e.target.style.boxShadow = '0 0 0 3px rgba(217, 119, 6, 0.12)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = 'rgba(203, 213, 225, 0.8)';
                  e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.75)';
                  e.target.style.boxShadow = 'none';
                }}
              />
              <span style={{ fontSize: 11, color: '#64748b', marginTop: 4, display: 'block' }}>
                ✓ OTP verification code will be dispatched from <strong>Ashirwad Enterprises</strong>
              </span>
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
              <input
                type="password"
                placeholder="Create a password (min. 6 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 13px',
                  border: '1px solid rgba(203, 213, 225, 0.8)',
                  borderRadius: 10,
                  fontSize: 13.5,
                  color: '#0f172a',
                  backgroundColor: 'rgba(255, 255, 255, 0.75)',
                  backdropFilter: 'blur(8px)',
                  outline: 'none',
                  transition: 'all 0.2s ease'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#d97706';
                  e.target.style.backgroundColor = '#ffffff';
                  e.target.style.boxShadow = '0 0 0 3px rgba(217, 119, 6, 0.12)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = 'rgba(203, 213, 225, 0.8)';
                  e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.75)';
                  e.target.style.boxShadow = 'none';
                }}
              />
              <span style={{ fontSize: 11, color: '#64748b', marginTop: 4, display: 'block' }}>
                🔒 Minimum 6 characters required for commercial account security
              </span>
            </div>

            {/* Mandatory Policy Verification & Agreement Card */}
            <div style={{
              marginTop: 14,
              padding: '12px 14px',
              borderRadius: 12,
              background: (hasReadTerms && hasReadPrivacy)
                ? 'rgba(240, 253, 244, 0.85)'
                : 'rgba(248, 250, 252, 0.85)',
              border: (hasReadTerms && hasReadPrivacy)
                ? '1.5px solid rgba(187, 247, 208, 0.95)'
                : '1.5px solid rgba(226, 232, 240, 0.95)',
              transition: 'all 0.3s ease'
            }}>
              <div style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: (hasReadTerms && hasReadPrivacy) ? '#166534' : '#475569',
                marginBottom: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <span>📋 Mandatory Compliance Review:</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: (hasReadTerms && hasReadPrivacy) ? '#16a34a' : '#ea580c' }}>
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
                    border: hasReadTerms ? '1px solid #86efac' : '1px solid #cbd5e1',
                    background: hasReadTerms ? '#ecfdf5' : '#ffffff',
                    color: hasReadTerms ? '#15803d' : '#2563eb',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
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
                    border: hasReadPrivacy ? '1px solid #86efac' : '1px solid #cbd5e1',
                    background: hasReadPrivacy ? '#ecfdf5' : '#ffffff',
                    color: hasReadPrivacy ? '#15803d' : '#2563eb',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  🔒 Privacy {hasReadPrivacy ? '✅' : '🔗'}
                </button>
              </div>

              {/* Checkbox Section */}
              <label style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                cursor: (hasReadTerms && hasReadPrivacy) ? 'pointer' : 'not-allowed',
                opacity: (hasReadTerms && hasReadPrivacy) ? 1 : 0.65,
                userSelect: 'none'
              }}>
                <input
                  type="checkbox"
                  checked={agreedToTerms}
                  disabled={!hasReadTerms || !hasReadPrivacy}
                  onChange={(e) => setAgreedToTerms(e.target.checked)}
                  style={{
                    marginTop: 2,
                    cursor: (hasReadTerms && hasReadPrivacy) ? 'pointer' : 'not-allowed',
                    accentColor: '#c86d1f',
                    width: 15,
                    height: 15
                  }}
                />
                <span style={{ fontSize: 11.5, color: '#334155', lineHeight: 1.45 }}>
                  I confirm that I have read, understood, and agree to the <strong>Terms & Conditions</strong> and <strong>Privacy Policy</strong>.
                </span>
              </label>

              {(!hasReadTerms || !hasReadPrivacy) && (
                <div style={{ fontSize: 10.5, color: '#b45309', marginTop: 6, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>ℹ️</span> Please open and review both links above to unlock the checkbox.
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
              disabled={loading || !agreedToTerms || !hasReadTerms || !hasReadPrivacy}
              whileTap={{ scale: (!loading && agreedToTerms && hasReadTerms && hasReadPrivacy) ? 0.985 : 1 }}
              style={{
                width: '100%',
                padding: '11px 16px',
                borderRadius: 10,
                background: (agreedToTerms && hasReadTerms && hasReadPrivacy)
                  ? 'linear-gradient(135deg, #e28c38 0%, #c86d1f 100%)'
                  : 'linear-gradient(135deg, #94a3b8 0%, #64748b 100%)',
                color: '#ffffff',
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: '0.02em',
                border: 'none',
                cursor: (loading || !agreedToTerms || !hasReadTerms || !hasReadPrivacy) ? 'not-allowed' : 'pointer',
                marginTop: 14,
                boxShadow: (agreedToTerms && hasReadTerms && hasReadPrivacy)
                  ? '0 6px 18px rgba(200, 109, 31, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.25)'
                  : 'none',
                opacity: (agreedToTerms && hasReadTerms && hasReadPrivacy) ? 1 : 0.8,
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                if (!loading && agreedToTerms && hasReadTerms && hasReadPrivacy) {
                  e.target.style.background = 'linear-gradient(135deg, #d37e2a 0%, #b85e13 100%)';
                }
              }}
              onMouseLeave={(e) => {
                if (!loading && agreedToTerms && hasReadTerms && hasReadPrivacy) {
                  e.target.style.background = 'linear-gradient(135deg, #e28c38 0%, #c86d1f 100%)';
                }
              }}
            >
              {loading ? 'Creating account...' : 'Create Account & Send Code'}
            </motion.button>
          </form>

          {/* Sign In Link */}
          <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12.5, color: '#64748b' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}>
              Sign in here
            </Link>
          </div>

          {/* Trust and Compliance Badges */}
          <div style={{
            marginTop: 18,
            padding: '10px 12px',
            background: 'rgba(240, 253, 244, 0.75)',
            border: '1px solid rgba(187, 247, 208, 0.9)',
            borderRadius: 10,
            fontSize: 11.5,
            color: '#166534',
            textAlign: 'center',
            fontWeight: 600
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
            onClose={() => setActiveModal(null)}
            onAccept={() => handleAcceptModal(activeModal)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function PolicyModal({ type, onClose, onAccept }) {
  const isTerms = type === 'terms'
  const [modalLang, setModalLang] = useState('en')
  const [modalSearch, setModalSearch] = useState('')

  const translations = isTerms ? termsTranslations : privacyTranslations
  const t = translations[modalLang] || translations['en']
  const fallback = translations['en']
  const sectionKeys = Object.keys(t.sections || fallback.sections)

  const filteredKeys = sectionKeys.filter(key => {
    if (!modalSearch.trim()) return true
    const sec = t.sections[key] || fallback.sections[key]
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

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(11, 21, 40, 0.72)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.94, opacity: 0, y: 20 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 820,
          width: '100%',
          maxHeight: '88vh',
          background: '#ffffff',
          borderRadius: 22,
          border: '1px solid rgba(220, 192, 140, 0.3)',
          boxShadow: '0 30px 80px -15px rgba(11, 21, 40, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        {/* Crisp Light Executive Corporate Header */}
        <div style={{
          padding: '20px 24px',
          background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
          color: '#0f172a',
          borderTop: '3.5px solid #d97706',
          borderBottom: '1px solid #e2e8f0',
          position: 'relative'
        }}>
          {/* Top Bar inside Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 10px',
              borderRadius: 999,
              background: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#b45309',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase'
            }}>
              {isTerms ? '📜 Official Commercial Operations Framework' : '🔒 Enterprise Data Protection & Security Framework'}
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select
                value={modalLang}
                onChange={(e) => setModalLang(e.target.value)}
                style={{
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 8,
                  color: '#334155',
                  padding: '5px 10px',
                  fontSize: 12,
                  fontWeight: 600,
                  outline: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
              >
                <option value="en">🇬🇧 English (EN)</option>
                <option value="hi">🇮🇳 हिंदी (Hindi)</option>
                <option value="bho">🇮🇳 भोजपुरी (Bhojpuri)</option>
                <option value="mai">🇮🇳 मैथिली (Maithili)</option>
                <option value="mag">🇮🇳 मगही (Magahi)</option>
              </select>

              <button
                type="button"
                onClick={onClose}
                style={{
                  background: '#f1f5f9',
                  border: '1px solid #e2e8f0',
                  borderRadius: '50%',
                  width: 30,
                  height: 30,
                  color: '#475569',
                  fontSize: 13,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.target.style.background = '#e2e8f0'
                  e.target.style.color = '#0f172a'
                }}
                onMouseLeave={(e) => {
                  e.target.style.background = '#f1f5f9'
                  e.target.style.color = '#475569'
                }}
              >
                ✕
              </button>
            </div>
          </div>

          <h2 style={{
            margin: '0 0 6px',
            fontSize: 22,
            fontWeight: 900,
            color: '#0f172a',
            letterSpacing: '-0.02em'
          }}>
            {t.heroTitle || (isTerms ? 'Terms & Conditions' : 'Privacy Policy')}
          </h2>

          <p style={{
            margin: '0 0 12px',
            fontSize: 13,
            color: '#475569',
            lineHeight: 1.5,
            fontWeight: 400
          }}>
            {t.heroSub}
          </p>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            fontSize: 11.5,
            color: '#64748b'
          }}>
            <span>{t.lastUpdated || 'Last Updated: August 20, 2026'}</span>
            <span>•</span>
            <span style={{ color: '#d97706', fontWeight: 600 }}>
              {isTerms ? `${authorizedTitle} Agreement` : 'DPDP Act & GST Compliant'}
            </span>
            <span>•</span>
            <span style={{ color: '#2563eb', fontWeight: 600 }}>Jurisdiction: Bihar, India</span>
          </div>
        </div>

        {/* Search Bar Sub-Header */}
        <div style={{
          padding: '10px 24px',
          background: '#f8fafc',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12
        }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <input
              type="text"
              placeholder={isTerms ? 'Search legal clauses, COD rules, slab pricing...' : 'Search privacy clauses, telemetry, OTP data...'}
              value={modalSearch}
              onChange={(e) => setModalSearch(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '7px 12px 7px 32px',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#0f172a',
                fontSize: 12,
                outline: 'none',
                boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)'
              }}
              onFocus={(e) => e.target.style.borderColor = '#d97706'}
              onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
            />
            <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 12, color: '#94a3b8' }}>
              🔍
            </span>
          </div>

          <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, flexShrink: 0 }}>
            {filteredKeys.length} Chapters
          </span>
        </div>

        {/* Modal Scrollable Body */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '22px 24px',
          fontSize: 13.5,
          color: '#334155',
          lineHeight: 1.7,
          background: '#f8fafc'
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {filteredKeys.map((key, i) => {
              const sec = t.sections[key] || fallback.sections[key]
              if (!sec) return null
              const chapterNum = String(i + 1).padStart(2, '0')

              return (
                <div
                  key={key}
                  style={{
                    padding: '20px 22px',
                    borderRadius: 14,
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
                  }}
                >
                  {/* Chapter Header */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                    <span style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
                      color: '#fde68a',
                      fontSize: 11,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'monospace'
                    }}>
                      {chapterNum}
                    </span>
                    <h3 style={{
                      fontSize: 15.5,
                      fontWeight: 800,
                      color: '#0f172a',
                      margin: 0,
                      letterSpacing: '-0.01em'
                    }}>
                      {sec.title.replace(/^\d+\.\s*/, '')}
                    </h3>
                  </div>

                  {/* Main Clause Text */}
                  <p style={{ margin: '0 0 10px', fontSize: 13, color: '#334155', lineHeight: 1.65, whiteSpace: 'pre-line' }}>
                    {sec.content}
                  </p>

                  {/* Red Callout Warning (e.g. COD Blacklist) */}
                  {sec.warning && (
                    <div style={{
                      margin: '12px 0',
                      padding: '12px 14px',
                      borderRadius: 10,
                      background: '#fef2f2',
                      border: '1.5px solid #fca5a5',
                      color: '#991b1b',
                      fontSize: 12,
                      fontWeight: 600,
                      lineHeight: 1.5
                    }}>
                      ⚠️ {sec.warning}
                    </div>
                  )}

                  {/* 4-Stage Pipeline Display if present */}
                  {sec.stages && (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                      gap: 8,
                      margin: '12px 0'
                    }}>
                      {sec.stages.map((stg, idx) => (
                        <div key={idx} style={{
                          padding: '10px 12px',
                          borderRadius: 8,
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          fontSize: 11.5
                        }}>
                          <div style={{ fontWeight: 800, color: '#0f172a', marginBottom: 2 }}>{stg.name}</div>
                          <div style={{ color: '#64748b', fontSize: 11 }}>{stg.desc}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Equation Block if present */}
                  {sec.equation && (
                    <div style={{
                      margin: '10px 0',
                      padding: '10px 14px',
                      borderRadius: 8,
                      background: '#0f172a',
                      color: '#86efac',
                      fontFamily: 'monospace',
                      fontSize: 12,
                      fontWeight: 700
                    }}>
                      {sec.equation}
                    </div>
                  )}

                  {/* Sub Clauses */}
                  {sec.sub1 && (
                    <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 8, background: '#f8fafc', borderLeft: '3px solid #d97706' }}>
                      <strong style={{ fontSize: 12.5, color: '#0f172a', display: 'block', marginBottom: 2 }}>{sec.sub1}</strong>
                      <span style={{ fontSize: 12, color: '#475569', lineHeight: 1.55 }}>{sec.text1}</span>
                    </div>
                  )}

                  {sec.sub2 && (
                    <div style={{ marginTop: 8, padding: '8px 12px', borderRadius: 8, background: '#f8fafc', borderLeft: '3px solid #d97706' }}>
                      <strong style={{ fontSize: 12.5, color: '#0f172a', display: 'block', marginBottom: 2 }}>{sec.sub2}</strong>
                      <span style={{ fontSize: 12, color: '#475569', lineHeight: 1.55 }}>{sec.text2}</span>
                    </div>
                  )}

                  {sec.sub3 && (
                    <div style={{ marginTop: 8, padding: '8px 12px', borderRadius: 8, background: '#f8fafc', borderLeft: '3px solid #d97706' }}>
                      <strong style={{ fontSize: 12.5, color: '#0f172a', display: 'block', marginBottom: 2 }}>{sec.sub3}</strong>
                      <span style={{ fontSize: 12, color: '#475569', lineHeight: 1.55 }}>{sec.text3}</span>
                    </div>
                  )}

                  {sec.points && (
                    <ul style={{ margin: '10px 0 0 16px', padding: 0, fontSize: 12, color: '#475569', lineHeight: 1.6 }}>
                      {sec.points.map((pt, idx) => (
                        <li key={idx} style={{ marginBottom: 4 }}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}

            {/* Review Acceptance Action at the VERY END of the last section */}
            <div style={{
              marginTop: 10,
              padding: '20px 24px',
              borderRadius: 14,
              background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
              border: '1.5px solid #fde68a',
              textAlign: 'center',
              boxShadow: '0 2px 10px rgba(0, 0, 0, 0.03)'
            }}>
              <div style={{
                fontSize: 13.5,
                fontWeight: 800,
                color: '#92400e',
                marginBottom: 6
              }}>
                🏁 End of {isTerms ? 'Terms & Conditions' : 'Privacy Policy'}
              </div>
              <p style={{
                fontSize: 12.5,
                color: '#b45309',
                maxWidth: 580,
                margin: '0 auto 16px',
                lineHeight: 1.55
              }}>
                By clicking the button below, you confirm that you have scrolled through all chapters, read, and understood this official {isTerms ? 'Commercial B2B Agreement' : 'Data Protection Policy'}.
              </p>

              <button
                type="button"
                onClick={onAccept}
                style={{
                  width: '100%',
                  maxWidth: 480,
                  padding: '12px 24px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #e28c38 0%, #c86d1f 100%)',
                  color: '#ffffff',
                  fontSize: 13.5,
                  fontWeight: 700,
                  letterSpacing: '0.02em',
                  cursor: 'pointer',
                  boxShadow: '0 4px 16px rgba(200, 109, 31, 0.3)',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.target.style.transform = 'translateY(-1.5px)'
                }}
                onMouseLeave={(e) => {
                  e.target.style.transform = 'translateY(0)'
                }}
              >
                ✅ I Have Read & Reviewed All Sections
              </button>
            </div>
          </div>
        </div>

        {/* Modal Bottom Bar */}
        <div style={{
          padding: '12px 24px',
          background: '#ffffff',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12
        }}>
          <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 500 }}>
            📜 Scroll to the bottom of the document to complete review
          </span>

          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '6px 14px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#475569',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Close
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
