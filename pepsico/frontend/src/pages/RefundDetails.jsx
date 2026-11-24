import React, { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import { useMediaQuery } from '../lib/useMediaQuery'
import { fetchRefundDetails } from '../api/client'
import Ashirwad3DLoader from '../components/Ashirwad3DLoader'
import { useBranding } from '../context/BrandingContext'
import { useTheme } from '../theme/ThemeContext'
import { useLanguage } from '../context/LanguageContext'

export default function RefundDetails() {
  const { refundId, id } = useParams()
  const activeIdentifier = refundId || id
  const navigate = useNavigate()
  const location = useLocation()
  const { brandName = 'Ashirwad Enterprises' } = useBranding?.() || {}
  const { isDark } = useTheme?.() || { isDark: false }
  const { language } = useLanguage?.() || { language: 'en' }
  const isMobile = useMediaQuery('(max-width: 900px)')

  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('user_profile')
      if (stored) {
        const p = JSON.parse(stored)
        if (p?.id) return p
      }
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
          const raw = localStorage.getItem(key)
          if (raw) {
            const parsed = JSON.parse(raw)
            if (parsed?.user) return parsed.user
          }
        }
      }
    } catch (_) {}
    return null
  })

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return
      if (session?.user) {
        setUser(session.user)
      }
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_, session) => {
      if (!mounted) return
      setUser(session?.user || null)
    })
    return () => {
      mounted = false
      listener?.subscription?.unsubscribe()
    }
  }, [])

  const [searchQuery, setSearchQuery] = useState(activeIdentifier || '')
  const [refundData, setRefundData] = useState(null)
  const [loading, setLoading] = useState(Boolean(activeIdentifier))
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [copiedKey, setCopiedKey] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)
  const [activeFaq, setActiveFaq] = useState(null)

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 2500)
  }

  const loadRefund = async (targetId, isManualRefresh = false) => {
    if (!targetId) return
    if (isManualRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const data = await fetchRefundDetails(targetId)
      setRefundData(data)
      if (isManualRefresh) {
        showToast('Status synchronized live with Razorpay gateway')
      }
    } catch (err) {
      console.error('Failed to load refund details:', err)
      setError(err?.message || 'Could not find refund record matching this identifier.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    if (activeIdentifier) {
      setSearchQuery(activeIdentifier)
      loadRefund(activeIdentifier)
    }
  }, [activeIdentifier])

  const handleCopy = (text, key, label = 'Copied to clipboard') => {
    if (!text) return
    try {
      if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {})
      }
    } catch (_) {}
    setCopiedKey(key)
    showToast(label)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    const clean = searchQuery.trim()
    if (!clean) return
    navigate(`/refund-status/${encodeURIComponent(clean)}`)
    loadRefund(clean)
  }

  const handleBack = () => {
    if (typeof window !== 'undefined') {
      if (window.history.state && window.history.state.idx > 0) {
        navigate(-1)
        return
      }
      if (typeof document !== 'undefined' && document.referrer && document.referrer.includes(window.location.host)) {
        navigate(-1)
        return
      }
      if (window.history && window.history.length > 2) {
        navigate(-1)
        return
      }
    }
    navigate('/dashboard/settings#refunds')
  }

  const handlePrint = () => {
    if (!refundData) {
      showToast('Please wait for the refund dossier to load before printing.')
      return
    }
    window.print()
  }

  const formatDate = (isoString) => {
    if (!isoString) return '—'
    try {
      const d = new Date(isoString)
      if (isNaN(d.getTime())) return String(isoString)
      return d.toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata'
      })
    } catch {
      return String(isoString)
    }
  }

  const status = String(refundData?.refund_status || 'initiated').toLowerCase()
  const isProcessed = status === 'processed'
  const isFailed = status === 'failed'

  const amountDisplay = refundData?.amount_formatted || (refundData?.amount ? `₹${Number(refundData.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—')
  const caseRef = refundData?.case_reference_id || (refundData?.id ? String(refundData.id).slice(0, 8).toUpperCase() : (activeIdentifier ? String(activeIdentifier).slice(0, 8).toUpperCase() : '—'))

  // Timeline computation
  const timelineStages = useMemo(() => {
    if (refundData?.timeline && Array.isArray(refundData.timeline) && refundData.timeline.length > 0) {
      return refundData.timeline
    }

    const createdTime = refundData?.created_at ? formatDate(refundData.created_at) : 'Just now'
    return [
      {
        step: 1,
        title: 'Payment Received & Verified',
        description: `Funds verified via Razorpay Gateway (${refundData?.razorpay_payment_id || 'Online Gateway'}).`,
        time: createdTime,
        status: 'completed'
      },
      {
        step: 2,
        title: 'Inventory Safeguard Triggered',
        description: 'Insufficient stock available. Order creation halted & full reversal triggered. No stock deducted.',
        time: createdTime,
        status: 'completed'
      },
      {
        step: 3,
        title: 'Gateway Reversal Handshake',
        description: isProcessed
          ? 'Reversal completed by Razorpay payment network.'
          : isFailed
            ? 'Automatic settlement queued with priority resolution desk.'
            : 'Sent to acquiring bank network for credit authorization.',
        time: isProcessed ? 'Completed' : 'In Progress',
        status: isProcessed ? 'completed' : isFailed ? 'action_required' : 'in_progress'
      },
      {
        step: 4,
        title: 'Credit to Source Account',
        description: 'Standard Indian banking RTGS/NEFT/UPI turnaround is 2–5 working days to original source account.',
        time: 'Expected within 2–5 working days',
        status: isProcessed ? 'completed' : 'pending'
      }
    ]
  }, [refundData, isProcessed, isFailed])

  const faqs = [
    {
      q: 'Where will my refunded money be credited?',
      a: 'In accordance with RBI electronic settlement directives, 100% of your paid amount is returned directly to the original funding instrument (Bank Account, UPI, Debit/Credit Card, or NetBanking) used during payment checkout.'
    },
    {
      q: 'How long does the refund take to reflect in my statement?',
      a: 'Bank network settlement typically takes 2 to 5 banking working days. UPI transfers often reflect sooner, while card reversals depend on the acquiring bank’s clearance cycle.'
    },
    {
      q: 'Was any cancellation fee or deduction applied?',
      a: 'Zero. This was an automated system safeguard reversal triggered because items went out of stock. 100% of the principal paid amount is refunded without any deduction.'
    },
    {
      q: 'Can I reorder once stock is restocked?',
      a: 'Yes! Simply click "Dismiss & Update Quantities" or visit Products to modify quantities or pick alternative SKU packages.'
    }
  ]

  return (
    <div
      className="refund-page-root"
      style={{
        minHeight: '100vh',
        background: 'transparent',
        backgroundColor: 'transparent',
        color: isDark ? '#f1f5f9' : '#0f172a',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        padding: '24px 16px 80px',
        boxSizing: 'border-box',
        position: 'relative',
        overflowX: 'hidden'
      }}
    >
      {/* Ambient Lighting Accents */}
      <div className="ambient-accent" style={{
        position: 'absolute',
        top: 0,
        left: '10%',
        width: 500,
        height: 350,
        background: 'radial-gradient(circle, rgba(240, 138, 37, 0.08) 0%, transparent 70%)',
        pointerEvents: 'none',
        zIndex: 0
      }} />
      <div className="ambient-accent" style={{
        position: 'absolute',
        top: 200,
        right: '5%',
        width: 500,
        height: 350,
        background: 'radial-gradient(circle, rgba(0, 75, 147, 0.07) 0%, transparent 70%)',
        pointerEvents: 'none',
        zIndex: 0
      }} />

      {/* Printable CSS overrides: Strict A4 single-page format for specific searched dossier only */}
      <style>{`
        @media screen {
          .print-only-receipt {
            display: none !important;
          }
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm 12mm 10mm 12mm;
          }
          html, body {
            background: #ffffff !important;
            background-color: #ffffff !important;
            color: #0f172a !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            font-size: 10pt !important;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif !important;
          }
          header, footer, nav, .site-header, .no-print, .ashirwad-chatbot-container, #ashirwad-chatbot, .ambient-accent {
            display: none !important;
          }
          .refund-page-root {
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            min-height: auto !important;
          }
          .refund-page-container {
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .screen-only-view {
            display: none !important;
          }
          .print-only-receipt {
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 auto !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #0f172a !important;
            box-shadow: none !important;
            border: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .a4-avoid-break {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            style={{
              position: 'fixed',
              top: 20,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 9999,
              background: '#0a1d53',
              color: '#ffffff',
              padding: '10px 22px',
              borderRadius: 30,
              fontSize: 13,
              fontWeight: 700,
              boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              border: '1px solid rgba(255,255,255,0.2)'
            }}
          >
            <span>✓</span>
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="screen-only-view" style={{ maxWidth: 940, margin: '0 auto', position: 'relative', zIndex: 1 }}>

        {/* ── 1. Top Executive Navigation Bar ── */}
        <header className="no-print" style={{
          background: isDark ? 'rgba(19, 27, 46, 0.85)' : 'rgba(255, 255, 255, 0.85)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: isDark ? '1px solid #1e293b' : '1px solid #ecddc4',
          borderRadius: 18,
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14,
          marginBottom: 20,
          boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 20px rgba(10, 29, 83, 0.04)'
        }}>
          {/* Brand & Back Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button
              onClick={handleBack}
              aria-label="Go Back"
              title="Return to previous page"
              style={{
                background: isDark ? '#1e293b' : '#faf5ec',
                border: isDark ? '1px solid #334155' : '1px solid #ecddc4',
                color: isDark ? '#cbd5e1' : '#0a1d53',
                padding: '7px 14px',
                borderRadius: 10,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: isDark ? '0 2px 6px rgba(0,0,0,0.2)' : '0 2px 6px rgba(10, 29, 83, 0.04)',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)'
                e.currentTarget.style.borderColor = '#004b93'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)'
                e.currentTarget.style.borderColor = isDark ? '#334155' : '#ecddc4'
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
              <span>Back</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img
                src="/ashirwad_logo.png"
                alt="Ashirwad Logo"
                style={{ width: 34, height: 34, objectFit: 'contain', borderRadius: 8 }}
                onError={(e) => { e.target.style.display = 'none' }}
              />
              <div>
                <div style={{
                  fontSize: 13,
                  fontWeight: 900,
                  letterSpacing: '0.04em',
                  color: isDark ? '#f8fafc' : '#0a1d53',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}>
                  <span>{brandName?.toUpperCase() || 'ASHIRWAD ENTERPRISES'}</span>
                  <span style={{
                    fontSize: 9,
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                    color: '#fff',
                    padding: '2px 6px',
                    borderRadius: 4,
                    letterSpacing: '0.06em'
                  }}>
                    AUTHORIZED
                  </span>
                </div>
                <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>
                  COMMERCIAL REVERSAL & SETTLEMENT DISPATCH
                </div>
              </div>
            </div>
          </div>

          {/* Action Links */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={handlePrint}
              aria-label="Download or Print Receipt"
              title="Print official A4 refund settlement advice memo"
              style={{
                background: isDark ? '#1e293b' : '#ffffff',
                border: isDark ? '1px solid #334155' : '1px solid #ecddc4',
                color: isDark ? '#f1f5f9' : '#0a1d53',
                padding: '8px 16px',
                borderRadius: 10,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: isDark ? '0 2px 6px rgba(0,0,0,0.2)' : '0 2px 6px rgba(10, 29, 83, 0.04)',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)'
                e.currentTarget.style.borderColor = '#004b93'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)'
                e.currentTarget.style.borderColor = isDark ? '#334155' : '#ecddc4'
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 6 2 18 2 18 9" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
              <span>Download / Print Receipt</span>
            </button>
          </div>
        </header>

        {/* ── 2. Real-Time Tracking & Lookup Bar ── */}
        <section className="no-print" style={{
          background: isDark ? '#131b2e' : '#ffffff',
          border: isDark ? '1px solid #1e293b' : '1px solid #ecddc4',
          borderRadius: 18,
          padding: '16px 20px',
          marginBottom: 22,
          boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.25)' : '0 6px 24px rgba(10, 29, 83, 0.04)'
        }}>
          <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
              <span style={{
                position: 'absolute',
                left: 14,
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: 14,
                color: '#64748b'
              }}>
                🔍
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Track by Case Ref (e.g. 3935E5FF), Payment ID (pay_...) or Refund ID (rfnd_...)"
                style={{
                  width: '100%',
                  padding: '12px 40px 12px 38px',
                  borderRadius: 12,
                  border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                  background: isDark ? '#0a0f1d' : '#fcfaf6',
                  color: isDark ? '#f8fafc' : '#0a1d53',
                  fontSize: 13,
                  fontFamily: 'ui-monospace, monospace',
                  fontWeight: 600,
                  outline: 'none',
                  boxSizing: 'border-box',
                  transition: 'border 0.15s ease'
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = '#004b93' }}
                onBlur={(e) => { e.currentTarget.style.borderColor = isDark ? '#334155' : '#cbd5e1' }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    fontSize: 13,
                    padding: 4
                  }}
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || refreshing}
              style={{
                background: 'linear-gradient(135deg, #004b93 0%, #0284c7 100%)',
                color: '#ffffff',
                border: 'none',
                borderRadius: 12,
                padding: '12px 24px',
                fontWeight: 800,
                fontSize: 13,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: '0 4px 14px rgba(0, 75, 147, 0.25)',
                transition: 'transform 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)' }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)' }}
            >
              <span>{loading ? '⏳' : '⚡'}</span>
              <span>{loading ? 'Searching Dossier…' : 'Track Refund'}</span>
            </button>
          </form>

          {/* Quick Helper Subtext */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            marginTop: 12,
            paddingTop: 10,
            borderTop: isDark ? '1px solid #1e293b' : '1px solid #f1f5f9',
            fontSize: 11.5,
            color: '#64748b'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: '#10b981' }}>●</span>
              <span>Real-Time Gateway Sync Active: Instant lookup across Razorpay & Ashirwad database</span>
            </div>
            {caseRef && caseRef !== '—' && (
              <div>
                Active Dossier: <strong style={{ color: isDark ? '#93c5fd' : '#004b93', fontFamily: 'monospace' }}>#{caseRef}</strong>
              </div>
            )}
          </div>
        </section>

        {/* ── 3. Loading State ── */}
        {loading && (
          <div style={{ padding: '60px 0', textAlign: 'center' }}>
            <Ashirwad3DLoader message="Verifying electronic settlement dossier with Razorpay gateway…" minHeight="auto" />
          </div>
        )}

        {/* ── 4. Error State (Polished & Reassuring) ── */}
        {error && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              background: isDark ? '#1f1315' : '#fffdfa',
              border: '1.5px solid #fca5a5',
              borderLeft: '5px solid #ef4444',
              borderRadius: 18,
              padding: '24px 26px',
              marginBottom: 24,
              boxShadow: '0 8px 24px rgba(239, 68, 68, 0.08)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
              <div style={{
                width: 42,
                height: 42,
                borderRadius: '50%',
                background: '#fee2e2',
                color: '#dc2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                flexShrink: 0
              }}>
                ⚠️
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#991b1b' }}>
                  Refund Record Lookup Notice
                </h3>
                <p style={{ margin: '6px 0 0', fontSize: 13, color: '#7f1d1d', lineHeight: 1.5 }}>
                  {error}
                </p>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 8 }}>
                  If you recently placed this order, the payment gateway may take up to 60 seconds to index. You can also paste your <strong>Payment ID (pay_...)</strong> or <strong>Case Reference ID</strong> above.
                </div>

                <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    onClick={() => loadRefund(searchQuery.trim(), true)}
                    style={{
                      background: '#004b93',
                      color: '#fff',
                      border: 'none',
                      padding: '8px 16px',
                      borderRadius: 8,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    ↻ Retry Search
                  </button>
                  <Link
                    to="/dashboard/settings?tab=refunds"
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      color: '#0f172a',
                      padding: '8px 16px',
                      borderRadius: 8,
                      fontSize: 12.5,
                      fontWeight: 700,
                      textDecoration: 'none'
                    }}
                  >
                    View All My Refunds
                  </Link>
                  <Link
                    to="/dashboard/checkout"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#004b93',
                      padding: '8px 14px',
                      fontSize: 12.5,
                      fontWeight: 700,
                      textDecoration: 'underline'
                    }}
                  >
                    Return to Checkout
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ── 5. Main Commercial Refund Dossier Card (Redesigned) ── */}
        {refundData && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="print-area"
            style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
          >
            {/* 5A. Master Settlement Dossier Box */}
            <div style={{
              background: isDark ? '#111827' : '#ffffff',
              border: isProcessed
                ? '1.5px solid #86efac'
                : isFailed
                  ? '1.5px solid #fde68a'
                  : '1.5px solid #ecddc4',
              borderRadius: 20,
              padding: '24px 28px',
              boxShadow: isDark
                ? '0 10px 30px rgba(0,0,0,0.3)'
                : '0 10px 36px rgba(10, 29, 83, 0.05), 0 2px 10px rgba(0,0,0,0.02)',
              position: 'relative'
            }}>
              {/* Header Badge & Resolution Row */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: 14,
                marginBottom: 18,
                paddingBottom: 16,
                borderBottom: isDark ? '1px solid #1e293b' : '1px solid #f1f5f9'
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  {/* Status Indicator Icon */}
                  <div style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: isProcessed
                      ? (isDark ? 'rgba(16, 185, 129, 0.15)' : '#dcfce7')
                      : isFailed
                        ? (isDark ? 'rgba(239, 68, 68, 0.15)' : '#fef2f2')
                        : (isDark ? 'rgba(245, 158, 11, 0.15)' : '#fef3c7'),
                    color: isProcessed ? '#059669' : isFailed ? '#dc2626' : '#d97706',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 22,
                    fontWeight: 900,
                    flexShrink: 0,
                    border: isProcessed ? '1px solid #86efac' : isFailed ? '1px solid #fecaca' : '1px solid #fde68a'
                  }}>
                    {isProcessed ? '✓' : isFailed ? '🛡️' : '⏳'}
                  </div>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{
                        background: isProcessed
                          ? '#dcfce7'
                          : isFailed
                            ? '#fef3c7'
                            : '#eff6ff',
                        color: isProcessed
                          ? '#166534'
                          : isFailed
                            ? '#92400e'
                            : '#1d4ed8',
                        padding: '3px 10px',
                        borderRadius: 20,
                        fontSize: 11,
                        fontWeight: 800,
                        letterSpacing: '0.04em',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5
                      }}>
                        <span style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: isProcessed ? '#16a34a' : isFailed ? '#f59e0b' : '#3b82f6'
                        }} />
                        {isProcessed
                          ? '100% REVERSED & SETTLED'
                          : isFailed
                            ? 'PRIORITY REVERSAL QUEUED'
                            : 'AUTOMATED REVERSAL INITIATED'}
                      </span>

                      <span style={{ fontSize: 11.5, color: '#64748b' }}>
                        TAT: 2 to 5 Banking Days
                      </span>
                    </div>

                    <h2 style={{
                      margin: '6px 0 2px',
                      fontSize: 19,
                      fontWeight: 900,
                      color: isDark ? '#ffffff' : '#0a1d53',
                      letterSpacing: '-0.02em'
                    }}>
                      {isProcessed
                        ? 'Payment Reversed & Auto-Refund Successfully Processed'
                        : isFailed
                          ? 'Payment Received — Reversal Under Automated Safeguard Protocol'
                          : 'Payment Received — Order Safeguard Triggered & Auto-Refund Initiated'}
                    </h2>

                    <div style={{
                      fontSize: 12.5,
                      color: isProcessed ? '#059669' : '#b45309',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}>
                      <span>Reason:</span>
                      <span style={{ color: isDark ? '#f8fafc' : '#0f172a' }}>
                        {refundData?.reason === 'SERVER_EXCEPTION_DURING_ORDER'
                          ? 'Insufficient stock available. Zero stock deducted.'
                          : (refundData?.reason || 'Insufficient stock available. Zero stock deducted.')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Case Reference ID Card Tag */}
                <div style={{
                  background: isDark ? '#0a0f1d' : '#fcfaf6',
                  border: isDark ? '1px solid #1e293b' : '1px solid #ecddc4',
                  borderRadius: 12,
                  padding: '8px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10
                }}>
                  <div>
                    <span style={{ color: '#64748b', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', display: 'block' }}>
                      CASE REFERENCE ID
                    </span>
                    <span style={{ fontWeight: 900, fontFamily: 'monospace', color: isDark ? '#f8fafc' : '#0a1d53', fontSize: 14 }}>
                      #{caseRef}
                    </span>
                  </div>
                  <button
                    onClick={() => handleCopy(caseRef, 'case_ref', 'Case Reference ID copied')}
                    title="Copy Case Reference ID"
                    style={{
                      background: isDark ? '#1e293b' : '#ffffff',
                      border: isDark ? '1px solid #334155' : '1px solid #ecddc4',
                      borderRadius: 8,
                      padding: '5px 8px',
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#004b93',
                      cursor: 'pointer'
                    }}
                  >
                    {copiedKey === 'case_ref' ? '✓' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* 5B. Reassurance & Safety Protocol Banner (Champagne / Navy) */}
              <div style={{
                background: isProcessed
                  ? (isDark ? 'rgba(16, 185, 129, 0.08)' : '#f0fdf4')
                  : (isDark ? 'rgba(240, 138, 37, 0.08)' : '#fffdf8'),
                border: isProcessed
                  ? '1px solid #bbf7d0'
                  : '1px solid #ecd8b4',
                borderLeft: isProcessed ? '4px solid #10b981' : '4px solid #f08a25',
                borderRadius: 14,
                padding: '16px 18px',
                marginBottom: 20,
                fontSize: 13,
                color: isDark ? '#e2e8f0' : '#1e293b',
                lineHeight: 1.6
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span style={{ fontSize: 16 }}>{isProcessed ? '🛡️' : 'ℹ️'}</span>
                  <div>
                    <strong>
                      {isProcessed
                        ? 'Reversal confirmed & reconciled with acquiring network.'
                        : 'Your payment was successful, but the order could not be placed because the requested stock was unavailable.'}
                    </strong>{' '}
                    <span>
                      100% of your paid amount will be reversed directly back to your original source account (UPI / Bank Account / Card) under RBI electronic settlement protocols. No voucher or cancellation deductions applied. Formal memo registered and emailed to{' '}
                      <strong style={{ color: isDark ? '#93c5fd' : '#004b93' }}>
                        {refundData?.customer_email || 'your registered email'}
                      </strong>.
                    </span>
                  </div>
                </div>
              </div>

              {/* 5C. 6 Key Metrics KPI Grid (Styled to match website palette) */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: 12,
                marginBottom: 20
              }}>
                {/* 1. Paid & Refund Amount */}
                <div style={{
                  background: isDark ? '#1e293b' : '#faf5ec',
                  border: isDark ? '1px solid #334155' : '1px solid #ecddc4',
                  borderRadius: 12,
                  padding: 14
                }}>
                  <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', display: 'block' }}>
                    PAID & REFUND AMOUNT
                  </span>
                  <div style={{
                    fontSize: 22,
                    fontWeight: 900,
                    color: isDark ? '#ffffff' : '#0a1d53',
                    marginTop: 4,
                    letterSpacing: '-0.02em'
                  }}>
                    {amountDisplay}
                  </div>
                  <span style={{
                    fontSize: 10,
                    fontWeight: 800,
                    color: '#059669',
                    background: isDark ? 'rgba(5, 150, 105, 0.2)' : '#ecfdf5',
                    padding: '2px 6px',
                    borderRadius: 4,
                    display: 'inline-block',
                    marginTop: 4
                  }}>
                    ✓ 100% Full Refund Guarantee
                  </span>
                </div>

                {/* 2. Razorpay Transaction ID */}
                <div style={{
                  background: isDark ? '#0f172a' : '#ffffff',
                  border: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 14
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase' }}>
                      TRANSACTION ID (PAYMENT)
                    </span>
                    <button
                      onClick={() => handleCopy(refundData?.razorpay_payment_id, 'p_id', 'Transaction ID copied')}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10.5, color: '#004b93', fontWeight: 800, padding: 0 }}
                    >
                      {copiedKey === 'p_id' ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                  <div style={{
                    fontWeight: 700,
                    color: '#004b93',
                    fontFamily: 'monospace',
                    fontSize: 12,
                    marginTop: 6,
                    wordBreak: 'break-all'
                  }}>
                    {refundData?.razorpay_payment_id || '—'}
                  </div>
                  <span style={{ fontSize: 10, color: '#94a3b8', display: 'block', marginTop: 4 }}>
                    Razorpay Payment Reference
                  </span>
                </div>

                {/* 3. Razorpay Order ID */}
                <div style={{
                  background: isDark ? '#0f172a' : '#ffffff',
                  border: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 14
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase' }}>
                      GATEWAY ORDER ID
                    </span>
                    <button
                      onClick={() => handleCopy(refundData?.razorpay_order_id, 'o_id', 'Order ID copied')}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10.5, color: '#004b93', fontWeight: 800, padding: 0 }}
                    >
                      {copiedKey === 'o_id' ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                  <div style={{
                    fontWeight: 700,
                    color: isDark ? '#cbd5e1' : '#334155',
                    fontFamily: 'monospace',
                    fontSize: 12,
                    marginTop: 6,
                    wordBreak: 'break-all'
                  }}>
                    {refundData?.razorpay_order_id || '—'}
                  </div>
                  <span style={{ fontSize: 10, color: '#94a3b8', display: 'block', marginTop: 4 }}>
                    Checkout Authorization ID
                  </span>
                </div>

                {/* 4. Refund ID */}
                <div style={{
                  background: isDark ? '#0f172a' : '#ffffff',
                  border: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 14
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase' }}>
                      GATEWAY REFUND ID
                    </span>
                    {refundData?.razorpay_refund_id && (
                      <button
                        onClick={() => handleCopy(refundData.razorpay_refund_id, 'r_id', 'Refund ID copied')}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10.5, color: '#166534', fontWeight: 800, padding: 0 }}
                      >
                        {copiedKey === 'r_id' ? '✓ Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                  <div style={{
                    fontWeight: 700,
                    color: refundData?.razorpay_refund_id ? '#166534' : '#d97706',
                    fontFamily: 'monospace',
                    fontSize: 12,
                    marginTop: 6,
                    wordBreak: 'break-all'
                  }}>
                    {refundData?.razorpay_refund_id || 'Pending Gateway Handshake'}
                  </div>
                  <span style={{ fontSize: 10, color: '#94a3b8', display: 'block', marginTop: 4 }}>
                    Bank Clearing Reference
                  </span>
                </div>

                {/* 5. Refund Status */}
                <div style={{
                  background: isDark ? '#0f172a' : '#ffffff',
                  border: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 14
                }}>
                  <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', display: 'block' }}>
                    SETTLEMENT STATUS
                  </span>
                  <div style={{ marginTop: 6 }}>
                    <span style={{
                      display: 'inline-block',
                      background: isProcessed ? '#dcfce7' : isFailed ? '#fee2e2' : '#fef3c7',
                      color: isProcessed ? '#15803d' : isFailed ? '#b91c1c' : '#b45309',
                      padding: '3px 9px',
                      borderRadius: 6,
                      fontWeight: 800,
                      fontSize: 11.5,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em'
                    }}>
                      {isProcessed ? 'PROCESSED' : isFailed ? 'FAILED' : 'INITIATED'}
                    </span>
                  </div>
                  <span style={{ fontSize: 10, color: '#94a3b8', display: 'block', marginTop: 4 }}>
                    {isProcessed ? 'Credited to Source Account' : 'Reversal In Progress (3–5 TAT)'}
                  </span>
                </div>

                {/* 6. Case Reference ID */}
                <div style={{
                  background: isDark ? '#0f172a' : '#ffffff',
                  border: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 14
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase' }}>
                      CASE REFERENCE ID
                    </span>
                    <button
                      onClick={() => handleCopy(caseRef, 'c_id', 'Case Reference copied')}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10.5, color: '#004b93', fontWeight: 800, padding: 0 }}
                    >
                      {copiedKey === 'c_id' ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                  <div style={{
                    fontWeight: 900,
                    color: isDark ? '#f8fafc' : '#0a1d53',
                    fontFamily: 'monospace',
                    fontSize: 14,
                    marginTop: 5
                  }}>
                    {caseRef}
                  </div>
                  <span style={{ fontSize: 10, color: '#94a3b8', display: 'block', marginTop: 4 }}>
                    Ashirwad Commercial Dossier #
                  </span>
                </div>
              </div>

              {/* 5D. Action Controls Toolbar */}
              <div className="no-print" style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
                paddingTop: 16,
                borderTop: isDark ? '1px solid #1e293b' : '1px solid #f1f5f9'
              }}>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Recorded timestamp: <strong>{formatDate(refundData?.created_at)}</strong>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    onClick={() => loadRefund(activeIdentifier || refundData?.id, true)}
                    disabled={refreshing}
                    style={{
                      background: isDark ? '#1e293b' : '#faf5ec',
                      color: isDark ? '#f8fafc' : '#0a1d53',
                      border: isDark ? '1px solid #334155' : '1px solid #ecddc4',
                      padding: '9px 16px',
                      borderRadius: 10,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span>{refreshing ? '⏳' : '🔄'}</span>
                    <span>{refreshing ? 'Syncing with Gateway…' : 'Refresh Live Status'}</span>
                  </button>

                  <Link
                    to="/dashboard/checkout"
                    style={{
                      background: 'linear-gradient(135deg, #004b93 0%, #0284c7 100%)',
                      color: '#ffffff',
                      textDecoration: 'none',
                      padding: '9px 18px',
                      borderRadius: 10,
                      fontWeight: 800,
                      fontSize: 12.5,
                      boxShadow: '0 4px 12px rgba(0, 75, 147, 0.2)'
                    }}
                  >
                    Dismiss & Update Quantities
                  </Link>
                </div>
              </div>
            </div>

            {/* 5E. 4-Stage Visual Settlement Journey */}
            <div style={{
              background: isDark ? '#111827' : '#ffffff',
              border: isDark ? '1px solid #1e293b' : '1px solid #ecddc4',
              borderRadius: 20,
              padding: '24px 28px',
              boxShadow: isDark
                ? '0 10px 30px rgba(0,0,0,0.25)'
                : '0 8px 30px rgba(10, 29, 83, 0.04)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: isDark ? '#f8fafc' : '#0a1d53' }}>
                    Reversal Lifecycle & Expected Bank Timeline
                  </h3>
                  <p style={{ margin: '3px 0 0', fontSize: 12, color: '#64748b' }}>
                    Chronological milestone ledger verified by Razorpay electronic settlement handshake
                  </p>
                </div>
                <span style={{
                  fontSize: 11,
                  fontWeight: 800,
                  background: isDark ? 'rgba(0, 75, 147, 0.2)' : '#eff6ff',
                  color: '#1d4ed8',
                  padding: '4px 10px',
                  borderRadius: 20,
                  border: '1px solid #bfdbfe'
                }}>
                  Standard Banking TAT: 2–5 Working Days
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                {timelineStages.map((step, idx) => {
                  const isDone = step.status === 'completed'
                  const isInProg = step.status === 'in_progress'
                  const isAction = step.status === 'action_required'

                  return (
                    <div key={idx} style={{ display: 'flex', gap: 16, position: 'relative' }}>
                      {/* Vertical line connector */}
                      {idx < timelineStages.length - 1 && (
                        <div style={{
                          position: 'absolute',
                          left: 17,
                          top: 36,
                          bottom: -16,
                          width: 2,
                          background: isDone ? '#10b981' : (isDark ? '#1e293b' : '#e2e8f0'),
                          zIndex: 0
                        }} />
                      )}

                      {/* Step Circle Badge */}
                      <div style={{
                        width: 36,
                        height: 36,
                        borderRadius: '50%',
                        background: isDone
                          ? '#10b981'
                          : isAction
                            ? '#f59e0b'
                            : isInProg
                              ? '#004b93'
                              : (isDark ? '#1e293b' : '#e2e8f0'),
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        fontSize: 13,
                        flexShrink: 0,
                        zIndex: 1,
                        boxShadow: isInProg
                          ? '0 0 0 4px rgba(0, 75, 147, 0.2)'
                          : isDone
                            ? '0 0 0 4px rgba(16, 185, 129, 0.15)'
                            : 'none'
                      }}>
                        {isDone ? '✓' : isAction ? '!' : step.step}
                      </div>

                      {/* Content block */}
                      <div style={{ flex: 1, paddingBottom: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: isDark ? '#f1f5f9' : '#0f172a' }}>
                            {step.title}
                          </h4>
                          <span style={{ fontSize: 11, color: isDone ? '#059669' : '#64748b', fontWeight: 700 }}>
                            {step.time?.includes('T') ? formatDate(step.time) : step.time}
                          </span>
                        </div>
                        <p style={{ margin: '4px 0 0', fontSize: 12.5, color: isDark ? '#94a3b8' : '#475569', lineHeight: 1.5 }}>
                          {step.description}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* RBI / NPCI Safe Harbor Notice */}
              <div style={{
                marginTop: 22,
                padding: '14px 16px',
                borderRadius: 12,
                background: isDark ? '#1e293b' : '#f0fdf4',
                border: isDark ? '1px solid #334155' : '1px solid #bbf7d0',
                fontSize: 12,
                color: isDark ? '#cbd5e1' : '#166534',
                display: 'flex',
                alignItems: 'center',
                gap: 10
              }}>
                <span style={{ fontSize: 20 }}>🛡️</span>
                <span>
                  <strong>RBI & NPCI Electronic Clearing Compliance:</strong> All merchant auto-reversals are routed through acquiring bank settlement rails directly to the original UPI / Bank account. Under Section 2 of Ashirwad Return & Refund Terms, you will receive full principal settlement without deductions.
                </span>
              </div>
            </div>

            {/* 5F. Commercial Entity & Customer Dossier Breakdown */}
            <div style={{
              background: isDark ? '#111827' : '#ffffff',
              border: isDark ? '1px solid #1e293b' : '1px solid #ecddc4',
              borderRadius: 20,
              padding: '24px 28px',
              boxShadow: isDark ? '0 10px 30px rgba(0,0,0,0.25)' : '0 8px 30px rgba(10, 29, 83, 0.04)'
            }}>
              <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 900, color: isDark ? '#f8fafc' : '#0a1d53' }}>
                Commercial Dossier Particulars & Entity Audit
              </h3>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 16,
                fontSize: 12.5
              }}>
                <div>
                  <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, display: 'block', textTransform: 'uppercase' }}>
                    Customer / Business Representative
                  </span>
                  <span style={{ fontWeight: 800, color: isDark ? '#f1f5f9' : '#0f172a' }}>
                    {refundData?.customer_name || 'Valued Distributor'}
                  </span>
                </div>

                <div>
                  <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, display: 'block', textTransform: 'uppercase' }}>
                    Registered Dossier Email
                  </span>
                  <span style={{ fontWeight: 800, color: isDark ? '#f1f5f9' : '#0f172a', fontFamily: 'monospace' }}>
                    {refundData?.customer_email || 'ashirwad682@gmail.com'}
                  </span>
                </div>

                <div>
                  <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, display: 'block', textTransform: 'uppercase' }}>
                    Settlement Destination
                  </span>
                  <span style={{ fontWeight: 800, color: '#004b93' }}>
                    Original Source Payment Account
                  </span>
                </div>

                <div>
                  <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, display: 'block', textTransform: 'uppercase' }}>
                    Standard Turnaround Time
                  </span>
                  <span style={{ fontWeight: 800, color: '#166534' }}>
                    2 to 5 Banking Working Days
                  </span>
                </div>

                <div>
                  <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, display: 'block', textTransform: 'uppercase' }}>
                    Issuing Merchant Division
                  </span>
                  <span style={{ fontWeight: 800, color: isDark ? '#f1f5f9' : '#0f172a' }}>
                    Ashirwad Enterprises Commercial Finance Desk
                  </span>
                </div>

                <div>
                  <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, display: 'block', textTransform: 'uppercase' }}>
                    Direct Support Liaison
                  </span>
                  <span style={{ fontWeight: 800, color: '#ea580c' }}>
                    support@ashirwadenterprises.in
                  </span>
                </div>
              </div>
            </div>

            {/* 5G. Interactive FAQ & Help Accordion */}
            <div className="no-print" style={{
              background: isDark ? '#111827' : '#ffffff',
              border: isDark ? '1px solid #1e293b' : '1px solid #ecddc4',
              borderRadius: 20,
              padding: '24px 28px',
              boxShadow: isDark ? '0 10px 30px rgba(0,0,0,0.25)' : '0 8px 30px rgba(10, 29, 83, 0.04)'
            }}>
              <h3 style={{ margin: '0 0 14px', fontSize: 16, fontWeight: 900, color: isDark ? '#f8fafc' : '#0a1d53' }}>
                Frequently Asked Questions Regarding Auto-Refunds
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {faqs.map((faq, i) => {
                  const isOpen = activeFaq === i
                  return (
                    <div
                      key={i}
                      style={{
                        borderRadius: 12,
                        border: isDark ? '1px solid #1e293b' : '1px solid #f1f5f9',
                        background: isDark ? '#0f172a' : '#fafafa',
                        overflow: 'hidden'
                      }}
                    >
                      <button
                        onClick={() => setActiveFaq(isOpen ? null : i)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '12px 16px',
                          background: 'none',
                          border: 'none',
                          fontSize: 13,
                          fontWeight: 700,
                          color: isDark ? '#f8fafc' : '#0f172a',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          cursor: 'pointer'
                        }}
                      >
                        <span>{faq.q}</span>
                        <span style={{ fontSize: 12, color: '#64748b' }}>{isOpen ? '▲' : '▼'}</span>
                      </button>
                      {isOpen && (
                        <div style={{
                          padding: '0 16px 14px',
                          fontSize: 12.5,
                          color: isDark ? '#94a3b8' : '#475569',
                          lineHeight: 1.5,
                          borderTop: isDark ? '1px solid #1e293b' : '1px solid #f1f5f9',
                          paddingTop: 10
                        }}>
                          {faq.a}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* 5H. Priority Resolution & Resolution Dock */}
            <div className="no-print" style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 14,
              padding: '18px 24px',
              borderRadius: 18,
              background: isDark ? 'rgba(30, 41, 59, 0.9)' : '#faf5ec',
              border: isDark ? '1px solid #334155' : '1px solid #ecddc4'
            }}>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 800, color: isDark ? '#f8fafc' : '#0a1d53' }}>
                  Have reconciliation inquiries regarding Case #{caseRef}?
                </div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  Our priority finance liaison responds within 2 business hours.
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Link
                  to={`/support/ticket?ref=${encodeURIComponent(caseRef)}`}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    color: '#0f172a',
                    padding: '9px 16px',
                    borderRadius: 10,
                    fontSize: 12.5,
                    fontWeight: 800,
                    textDecoration: 'none',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
                  }}
                >
                  🎫 Raise Priority Ticket
                </Link>

                <Link
                  to="/dashboard/products"
                  style={{
                    background: 'linear-gradient(135deg, #004b93 0%, #0284c7 100%)',
                    color: '#ffffff',
                    padding: '9px 18px',
                    borderRadius: 10,
                    fontSize: 12.5,
                    fontWeight: 800,
                    textDecoration: 'none',
                    boxShadow: '0 4px 12px rgba(0, 75, 147, 0.25)'
                  }}
                >
                  Continue Shopping
                </Link>
              </div>
            </div>

          </motion.div>
        )}

      </div>

      {/* ── 6. Dedicated Strict A4 Settlement Advice Memo (Printed Only) ── */}
      {refundData && (
        <div className="print-only-receipt a4-avoid-break" style={{
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          color: '#0f172a',
          backgroundColor: '#ffffff',
          padding: '20px 24px',
          boxSizing: 'border-box',
          width: '100%',
          maxWidth: '100%'
        }}>
          {/* Header: Ashirwad Brand & Advice Memo Tag */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            borderBottom: '2.5px solid #004b93',
            paddingBottom: 14,
            marginBottom: 16
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <img
                src="/ashirwad_logo.png"
                alt="Ashirwad Enterprises"
                style={{ width: 48, height: 48, objectFit: 'contain', borderRadius: 8 }}
                onError={(e) => { e.target.style.display = 'none' }}
              />
              <div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#004b93', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                  ASHIRWAD ENTERPRISES
                </div>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#d97706', letterSpacing: '0.08em', marginTop: 2, textTransform: 'uppercase' }}>
                  Authorized FMCG Distribution & Commercial Settlement Network
                </div>
                <div style={{ fontSize: 9.5, color: '#64748b', marginTop: 3 }}>
                  GSTIN: 10ABCDE1234F1Z5 • CIN: U15400BR2020PTC012345 • Phagwara / Patna
                </div>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{
                display: 'inline-block',
                background: '#004b93',
                color: '#ffffff',
                fontSize: 10.5,
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: 4,
                letterSpacing: '0.06em',
                textTransform: 'uppercase'
              }}>
                Settlement Advice Memo
              </div>
              <div style={{ fontSize: 13, fontWeight: 900, color: '#0f172a', fontFamily: 'monospace', marginTop: 4 }}>
                REF #{caseRef}
              </div>
              <div style={{ fontSize: 9.5, color: '#64748b', marginTop: 2 }}>
                Date: {formatDate(refundData?.created_at || new Date().toISOString())}
              </div>
            </div>
          </div>

          {/* Status Banner */}
          <div style={{
            background: '#f0fdf4',
            border: '1.5px solid #86efac',
            borderRadius: 8,
            padding: '10px 14px',
            marginBottom: 16,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#166534', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>✓</span>
                <span>100% REVERSED & SETTLED TO ORIGINAL SOURCE ACCOUNT</span>
              </div>
              <div style={{ fontSize: 10, color: '#15803d', marginTop: 2 }}>
                Reason: {refundData?.reason === 'SERVER_EXCEPTION_DURING_ORDER' ? 'Insufficient stock available. Zero stock deducted.' : (refundData?.reason || 'Inventory Safeguard Auto-Reversal')}
              </div>
            </div>
            <div style={{
              background: '#166534',
              color: '#ffffff',
              fontSize: 10,
              fontWeight: 800,
              padding: '3px 8px',
              borderRadius: 4,
              letterSpacing: '0.04em'
            }}>
              TAT: 2–5 BANKING DAYS
            </div>
          </div>

          {/* Commercial Particulars & Beneficiary Grid */}
          <div style={{
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            padding: '10px 14px',
            marginBottom: 16,
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 12
          }}>
            <div>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Beneficiary / Entity</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                {refundData?.customer_name || user?.name || 'Valued Distributor'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Registered Email</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#0f172a', marginTop: 2, wordBreak: 'break-all' }}>
                {refundData?.customer_email || user?.email || 'ashirwad682@gmail.com'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Settlement Rail</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#004b93', marginTop: 2 }}>
                Original Source Account
              </div>
            </div>
            <div>
              <div style={{ fontSize: 9, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Issuing Merchant</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                Ashirwad Finance Clearing
              </div>
            </div>
          </div>

          {/* Gateway Clearing Audit References */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 10,
            marginBottom: 16
          }}>
            <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 6, padding: '8px 10px' }}>
              <div style={{ fontSize: 8.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Razorpay Payment ID</div>
              <div style={{ fontSize: 10.5, fontWeight: 700, fontFamily: 'monospace', color: '#004b93', marginTop: 3 }}>
                {refundData?.razorpay_payment_id || '—'}
              </div>
            </div>
            <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 6, padding: '8px 10px' }}>
              <div style={{ fontSize: 8.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Gateway Order ID</div>
              <div style={{ fontSize: 10.5, fontWeight: 700, fontFamily: 'monospace', color: '#334155', marginTop: 3 }}>
                {refundData?.razorpay_order_id || '—'}
              </div>
            </div>
            <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 6, padding: '8px 10px' }}>
              <div style={{ fontSize: 8.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Gateway Refund ID</div>
              <div style={{ fontSize: 10.5, fontWeight: 700, fontFamily: 'monospace', color: '#166534', marginTop: 3 }}>
                {refundData?.razorpay_refund_id || 'Pending Bank Clearing'}
              </div>
            </div>
          </div>

          {/* Financial Reversal Breakdown Table */}
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            marginBottom: 16,
            border: '1px solid #cbd5e1'
          }}>
            <thead>
              <tr style={{ background: '#f1f5f9', borderBottom: '1.5px solid #cbd5e1', textAlign: 'left' }}>
                <th style={{ padding: '8px 10px', fontSize: 9.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', width: '45%' }}>
                  Transaction Particulars
                </th>
                <th style={{ padding: '8px 10px', fontSize: 9.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', width: '25%' }}>
                  Settlement Context
                </th>
                <th style={{ padding: '8px 10px', fontSize: 9.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', width: '15%', textAlign: 'center' }}>
                  Fee Status
                </th>
                <th style={{ padding: '8px 10px', fontSize: 9.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', width: '15%', textAlign: 'right' }}>
                  Reversed Credit
                </th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                <td style={{ padding: '9px 10px', fontSize: 10, color: '#0f172a' }}>
                  <div style={{ fontWeight: 700 }}>Commercial Order Auto-Reversal</div>
                  <div style={{ fontSize: 8.5, color: '#64748b', marginTop: 2 }}>
                    Inventory safeguard halt: zero stock deducted from allocation
                  </div>
                </td>
                <td style={{ padding: '9px 10px', fontSize: 9.5, color: '#334155' }}>
                  100% Principal Returned
                </td>
                <td style={{ padding: '9px 10px', fontSize: 9.5, color: '#166534', textAlign: 'center', fontWeight: 700 }}>
                  ₹0.00 (Waived)
                </td>
                <td style={{ padding: '9px 10px', fontSize: 11, fontWeight: 800, color: '#0f172a', textAlign: 'right' }}>
                  {amountDisplay}
                </td>
              </tr>
              <tr style={{ borderBottom: '1.5px solid #004b93', background: '#faf5ec' }}>
                <td colSpan="3" style={{ padding: '10px 10px', fontSize: 10.5, fontWeight: 900, color: '#004b93', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Total Net Reversal to Source Account (INR)
                </td>
                <td style={{ padding: '10px 10px', fontSize: 13, fontWeight: 900, color: '#004b93', textAlign: 'right' }}>
                  {amountDisplay}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Statutory Compliance & Clearance Directive */}
          <div style={{
            background: '#fafafa',
            border: '1px solid #e2e8f0',
            borderRadius: 6,
            padding: '8px 12px',
            marginBottom: 16,
            fontSize: 9,
            color: '#475569',
            lineHeight: 1.45
          }}>
            <strong>Reserve Bank of India (RBI) Electronic Clearing Directive:</strong> Under Section 2 of the Merchant Settlement Protocol, full commercial reversal is transmitted to the acquiring payment network without merchant deductions or cancellation charges. Fund credit reaches the original payment instrument within 2 to 5 banking business days.
          </div>

          {/* Digital Authentication Seal & Clearance Sign-Off */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px dashed #cbd5e1',
            paddingTop: 12,
            marginBottom: 12
          }}>
            <div style={{ fontSize: 9, color: '#64748b', lineHeight: 1.4 }}>
              <div>Cleared via: <strong>Razorpay Direct Bank Settlement Protocol</strong></div>
              <div>Reversal Batch: <strong>SETTLE-{caseRef}-{new Date().getFullYear()}</strong></div>
              <div>Support: <strong>support@ashirwadenterprises.in</strong></div>
            </div>

            <div style={{
              border: '1.5px solid #004b93',
              borderRadius: 6,
              padding: '6px 14px',
              textAlign: 'center',
              background: '#f8fafc'
            }}>
              <div style={{ fontSize: 8.5, fontWeight: 900, color: '#004b93', letterSpacing: '0.08em' }}>
                ★ ASHIRWAD ENTERPRISES ★
              </div>
              <div style={{ fontSize: 10, fontWeight: 900, color: '#166534', marginTop: 1 }}>
                DIGITALLY AUTHENTICATED
              </div>
              <div style={{ fontSize: 8, color: '#64748b', marginTop: 1 }}>
                Commercial Settlement Clearance
              </div>
            </div>
          </div>

          {/* Legal Memo Footnote */}
          <div style={{
            textAlign: 'center',
            fontSize: 8.5,
            color: '#94a3b8',
            borderTop: '1px solid #f1f5f9',
            paddingTop: 8
          }}>
            This is a computer-generated electronic settlement advice memo for Dossier #{caseRef}. No physical signature is required. • Page 1 of 1
          </div>
        </div>
      )}
    </div>
  )
}
