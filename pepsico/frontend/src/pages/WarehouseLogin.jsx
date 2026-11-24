import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import DynamicGlassBackground, { SplitDateTimeBar, BrandLogoBadge } from '../components/DynamicGlassBackground'
import { useWarehouseAuth } from '../context/WarehouseAuthContext'

export default function WarehouseLogin() {
  const navigate = useNavigate()
  const { login, setupPassword } = useWarehouseAuth()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [setupWarehouse, setSetupWarehouse] = useState(null)
  const [setupPasswordValue, setSetupPasswordValue] = useState('')
  const [confirmPasswordValue, setConfirmPasswordValue] = useState('')

  const handleLogin = async (event) => {
    event.preventDefault()
    setLoading(true)
    setError(null)

    const result = await login(username.trim(), password.trim())
    if (result.success) {
      navigate('/warehouse-dashboard')
    } else if (result.requiresPasswordSetup) {
      setSetupWarehouse(result.warehouse)
      setSetupPasswordValue('')
      setConfirmPasswordValue('')
      setError(null)
    } else {
      setError(result.error || 'Warehouse login failed')
    }

    setLoading(false)
  }

  const handleSetupPassword = async (event) => {
    event.preventDefault()
    setError(null)

    if (!setupWarehouse?.id) {
      setError('Missing warehouse details. Return to the login form and try again.')
      return
    }

    if (setupPasswordValue.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }

    if (setupPasswordValue !== confirmPasswordValue) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    const result = await setupPassword(setupWarehouse.id, setupPasswordValue)
    if (result.success) {
      navigate('/warehouse-dashboard')
    } else {
      setError(result.error || 'Failed to set warehouse password')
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
              background: 'rgba(245, 158, 11, 0.18)',
              border: '1px solid rgba(252, 211, 77, 0.45)',
              color: '#fef3c7',
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: 4
            }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f59e0b' }} />
              <span>🏭 Warehouse Operations Portal</span>
            </div>

            <p style={{
              color: 'rgba(255, 255, 255, 0.92)',
              margin: 0,
              fontSize: 13,
              fontWeight: 500
            }}>
              {setupWarehouse ? 'Set your password to activate warehouse access' : 'Sign in with your warehouse name'}
            </p>
          </div>

          {!setupWarehouse ? (
            /* NORMAL SIGN IN FORM */
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    className="glass-auth-input"
                    placeholder="Warehouse Name"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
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
                    🏭
                  </span>
                </div>
              </div>

              <div>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="glass-auth-input"
                    placeholder="Password (blank if first login)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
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
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to Warehouse</span>
                      <span style={{ fontSize: 16, display: 'inline-block' }}>➔</span>
                    </>
                  )}
                </span>
              </motion.button>

              {/* First Login Guidance Box */}
              <div style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                color: 'rgba(255, 255, 255, 0.85)',
                fontSize: 12,
                lineHeight: 1.5,
                marginTop: 2
              }}>
                <strong style={{ color: '#fed7aa' }}>First login:</strong> enter only the warehouse name and click Sign In. If no password is set yet, you will be prompted to create one securely.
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
          ) : (
            /* PASSWORD SETUP FORM */
            <form onSubmit={handleSetupPassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{
                padding: '12px 14px',
                borderRadius: 14,
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.25)'
              }}>
                <div style={{ fontSize: 11, color: '#fde68a', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 800 }}>
                  Activating Warehouse Access
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#ffffff' }}>{setupWarehouse.name}</div>
                {setupWarehouse.address && (
                  <div style={{ fontSize: 12.5, color: 'rgba(255, 255, 255, 0.8)', marginTop: 4 }}>{setupWarehouse.address}</div>
                )}
              </div>

              <div>
                <input
                  type="password"
                  className="glass-auth-input"
                  placeholder="Create Password (min. 6 chars)"
                  value={setupPasswordValue}
                  onChange={(e) => setSetupPasswordValue(e.target.value)}
                  required
                  disabled={loading}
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

              <div>
                <input
                  type="password"
                  className="glass-auth-input"
                  placeholder="Confirm Password"
                  value={confirmPasswordValue}
                  onChange={(e) => setConfirmPasswordValue(e.target.value)}
                  required
                  disabled={loading}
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
                      <span>Activating...</span>
                    </>
                  ) : (
                    <>
                      <span>Set Password & Enter Portal</span>
                      <span style={{ fontSize: 16, display: 'inline-block' }}>➔</span>
                    </>
                  )}
                </span>
              </motion.button>

              <button
                type="button"
                onClick={() => {
                  setSetupWarehouse(null)
                  setPassword('')
                  setSetupPasswordValue('')
                  setConfirmPasswordValue('')
                  setError(null)
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#93c5fd',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 600,
                  textDecoration: 'underline',
                  textAlign: 'center',
                  marginTop: 6
                }}
              >
                Back to sign in
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </DynamicGlassBackground>
  )
}
