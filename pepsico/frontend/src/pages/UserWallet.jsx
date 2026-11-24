import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { fetchUserWallet, fetchUserWalletHistory } from '../api/client'
import { useMediaQuery } from '../lib/useMediaQuery'
import Ashirwad3DLoader from '../components/Ashirwad3DLoader'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5001'

const fmt = (n) =>
  `₹${parseFloat(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const txTypeLabel = {
  refund: 'Refund',
  cashback: 'Cashback',
  reward: 'Reward',
  manual_credit: 'Store Credit',
  adjustment: 'Adjustment',
  promotional: 'Promotional',
  purchase: 'Order Payment',
  manual_debit: 'Deducted',
  welcome_bonus: 'Welcome Bonus',
  topup: 'Wallet Top-Up'
}

const txTypeColor = {
  refund: '#059669',
  cashback: '#059669',
  reward: '#ea580c',
  manual_credit: '#ea580c',
  adjustment: '#d97706',
  promotional: '#db2777',
  purchase: '#dc2626',
  manual_debit: '#dc2626',
  welcome_bonus: '#059669',
  topup: '#4f46e5'
}

const txTypeIcon = {
  refund: '↩️',
  cashback: '💰',
  reward: '🎁',
  manual_credit: '🏪',
  adjustment: '⚙️',
  promotional: '🎉',
  purchase: '🛒',
  manual_debit: '➖',
  welcome_bonus: '🎊',
  topup: '➕'
}

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000, 5000]

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (document.getElementById('razorpay-script')) return resolve(true)
    const script = document.createElement('script')
    script.id = 'razorpay-script'
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

function getTxTypeDetails(tx) {
  const isTopup = tx.transaction_type === 'topup' || 
    (tx.reason && (tx.reason.toLowerCase().includes('top-up') || tx.reason.toLowerCase().includes('topup') || tx.reason.toLowerCase().includes('razorpay')))
  if (isTopup) {
    return { label: 'Wallet Top-Up', icon: '➕', color: '#4f46e5' }
  }
  return {
    label: txTypeLabel[tx.transaction_type] || (tx.transaction_type || '').replace(/_/g, ' '),
    icon: txTypeIcon[tx.transaction_type] || '💳',
    color: txTypeColor[tx.transaction_type] || '#64748b'
  }
}

export default function UserWallet({ userId }) {
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 900px)')

  // Read instant cached wallet if available (stale-while-revalidate pattern)
  const [wallet, setWallet] = useState(() => {
    try {
      const stored = sessionStorage.getItem(`ashirwad_wallet_${userId || 'current'}`)
      return stored ? JSON.parse(stored) : null
    } catch (_) {
      return null
    }
  })
  const [transactions, setTransactions] = useState(() => {
    try {
      const stored = sessionStorage.getItem(`ashirwad_wallet_tx_${userId || 'current'}`)
      return stored ? JSON.parse(stored) : []
    } catch (_) {
      return []
    }
  })
  const [loading, setLoading] = useState(() => {
    try {
      const stored = sessionStorage.getItem(`ashirwad_wallet_${userId || 'current'}`)
      return !stored
    } catch (_) {
      return true
    }
  })
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')

  // Add Money Modal state
  const [showTopup, setShowTopup] = useState(false)
  const [topupAmount, setTopupAmount] = useState('')
  const [topupLoading, setTopupLoading] = useState(false)
  const [topupError, setTopupError] = useState('')
  const [topupSuccess, setTopupSuccess] = useState('')

  const loadWallet = useCallback(async () => {
    try {
      if (!wallet) setLoading(true)
      setError('')
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Not authenticated')
      const effectiveUid = userId || session.user?.id
      const [w, txns] = await Promise.all([
        fetchUserWallet(session.access_token, effectiveUid),
        fetchUserWalletHistory(session.access_token, effectiveUid)
      ])
      if (w) {
        setWallet(w)
        try {
          sessionStorage.setItem(`ashirwad_wallet_${userId || 'current'}`, JSON.stringify(w))
        } catch (_) {}
      }
      if (Array.isArray(txns)) {
        setTransactions(txns)
        try {
          sessionStorage.setItem(`ashirwad_wallet_tx_${userId || 'current'}`, JSON.stringify(txns))
        } catch (_) {}
      }
    } catch (err) {
      if (!wallet) setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [userId, wallet])

  useEffect(() => { loadWallet() }, [loadWallet])

  const filteredTxns = transactions.filter(tx => {
    if (filter === 'credit') return tx.type === 'credit'
    if (filter === 'debit') return tx.type === 'debit'
    return true
  })

  const handleTopup = async () => {
    const amt = parseFloat(topupAmount)
    if (!amt || amt < 1) return setTopupError('Enter a valid amount (minimum ₹1)')
    if (amt > 100000) return setTopupError('Maximum top-up is ₹1,00,000 per transaction')

    setTopupLoading(true)
    setTopupError('')
    setTopupSuccess('')

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Please login again')

      // Load Razorpay SDK
      const loaded = await loadRazorpayScript()
      if (!loaded) throw new Error('Failed to load payment gateway. Please check your internet connection.')

      // Create Razorpay order on backend
      const res = await fetch(`${API_BASE}/api/wallet/topup/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ amount: amt }) // send in rupees; backend converts to paise
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create payment order')

      // Get user info for prefill
      const { data: { user } } = await supabase.auth.getUser()
      const { data: profile } = await supabase.from('users').select('name, phone').eq('id', user.id).single()

      // Open Razorpay checkout
      const rzp = new window.Razorpay({
        key: data.key_id,
        amount: data.amount,
        currency: data.currency,
        name: 'Ashirwad Enterprises',
        description: `Wallet Top-Up — ₹${amt.toFixed(2)}`,
        order_id: data.order_id,
        prefill: {
          name: profile?.name || user.email,
          email: user.email,
          contact: profile?.phone || ''
        },
        theme: { color: '#004b93' },
        config: {
          display: {
            hide: [
              { method: 'wallet' },
              { method: 'emi' },
              { method: 'paylater' }
            ],
            preferences: { show_default_blocks: true }
          }
        },
        modal: {
          backdropclose: true,
          escape: true,
          ondismiss: () => {
            // User cancelled / closed the Razorpay modal
            setShowTopup(false)
            setTopupLoading(false)
            setTopupAmount('')
            setTopupError('Payment was cancelled. Your wallet was not charged.')
          }
        },
        handler: async (response) => {
          // Payment successful — verify and credit wallet
          try {
            const verifyRes = await fetch(`${API_BASE}/api/wallet/topup/verify`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
              body: JSON.stringify({
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
                amount: data.amount // paise
              })
            })
            const verifyData = await verifyRes.json()
            if (!verifyRes.ok) throw new Error(verifyData.error || 'Payment verification failed')

            setTopupSuccess(`✅ ₹${verifyData.credited.toFixed(2)} successfully added to your wallet! New balance: ${fmt(verifyData.new_balance)}`)
            setTopupAmount('')
            setShowTopup(false)
            loadWallet() // Refresh wallet data
          } catch (verifyErr) {
            setTopupError(`Payment completed but verification failed: ${verifyErr.message}. Contact support with Payment ID: ${response.razorpay_payment_id}`)
          } finally {
            setTopupLoading(false)
          }
        }
      })

      rzp.on('payment.failed', (response) => {
        // Close the topup modal immediately and show error on wallet page
        setShowTopup(false)
        setTopupLoading(false)
        setTopupAmount('')
        setTopupError(`Payment failed: ${response.error?.description || 'Unknown error'}. No amount was charged.`)
      })

      rzp.open()
    } catch (err) {
      setTopupError(err.message)
      setTopupLoading(false)
    }
  }

  if (loading && !wallet) {
    return (
      <div style={{ padding: '60px 16px', minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
        <Ashirwad3DLoader
          message="Loading your wallet & balance…"
          subMessage="SYNCHRONIZING ENTERPRISE CREDITS & LEDGER"
          minHeight="420px"
          delayMs={0}
        />
      </div>
    )
  }

  if (error) {
    return (
      <div style={{ padding: '24px', background: '#fef2f2', borderRadius: '12px', color: '#dc2626', fontFamily: 'Inter, system-ui, sans-serif' }}>
        <strong>⚠️ Error:</strong> {error}
        <br />
        <button onClick={loadWallet} style={{ marginTop: '12px', padding: '8px 16px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '600' }}>Retry</button>
      </div>
    )
  }

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', maxWidth: '820px', width: '100%', margin: '0 auto', padding: isMobile ? '8px 0 24px' : '16px 0 40px', boxSizing: 'border-box', minWidth: 0 }}>
      <style>{`
        @keyframes pepsiFlow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes successPulse {
          0% { box-shadow: 0 0 0 0 rgba(5,150,105,0.4); }
          70% { box-shadow: 0 0 0 12px rgba(5,150,105,0); }
          100% { box-shadow: 0 0 0 0 rgba(5,150,105,0); }
        }
      `}</style>

      {/* Success Banner */}
      {topupSuccess && (
        <div style={{
          background: 'linear-gradient(135deg, #ecfdf5, #d1fae5)',
          border: '1px solid #6ee7b7',
          borderRadius: '16px',
          padding: '14px 18px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          animation: 'slideUp 0.3s ease, successPulse 1s ease 0.3s',
          boxShadow: '0 4px 20px rgba(5,150,105,0.15)',
          width: '100%',
          boxSizing: 'border-box'
        }}>
          <span style={{ fontSize: '13.5px', fontWeight: '700', color: '#065f46' }}>{topupSuccess}</span>
          <button onClick={() => setTopupSuccess('')} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#059669', fontSize: '18px', fontWeight: '700' }}>×</button>
        </div>
      )}

      {/* Wallet Top Header Bar */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        marginBottom: '20px',
        width: '100%',
        boxSizing: 'border-box'
      }}>
        <button
          onClick={() => navigate('/dashboard/home')}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '8px',
            background: '#ffffff', border: '1px solid #e2e8f0', padding: '9px 16px',
            borderRadius: '12px', fontSize: '13px', fontWeight: '700', color: '#1e293b',
            cursor: 'pointer', boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
            transition: 'all 0.2s ease', outline: 'none', flexShrink: 0
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.transform = 'translateX(-2px)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.transform = 'none'; }}
        >
          <span>←</span> Dashboard
        </button>

        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: '6px',
          background: '#eff6ff', border: '1px solid #dbeafe',
          padding: '6px 12px', borderRadius: '20px',
          fontSize: '12px', fontWeight: '800', color: '#1d4ed8'
        }}>
          <span style={{ fontSize: '13px' }}>💳</span>
          <span>Commercial Wallet</span>
        </div>
      </div>

      {/* Executive Metal Balance Card */}
      <div style={{
        background: 'linear-gradient(135deg, #021a38 0%, #003366 45%, #004b93 85%, #005bb5 100%)',
        borderRadius: isMobile ? '20px' : '24px',
        padding: isMobile ? '20px 18px' : '28px 30px',
        color: '#fff',
        marginBottom: '22px',
        boxShadow: '0 16px 36px rgba(0, 43, 102, 0.25), 0 4px 12px rgba(0, 75, 147, 0.15)',
        position: 'relative',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.14)',
        width: '100%',
        boxSizing: 'border-box'
      }}>
        {/* Ambient glow spheres */}
        <div style={{ position: 'absolute', top: '-60px', right: '-40px', width: '220px', height: '220px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,140,207,0.3) 0%, rgba(0,75,147,0) 70%)', filter: 'blur(25px)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: '-50px', left: '10%', width: '180px', height: '180px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(200,16,46,0.2) 0%, rgba(200,16,46,0) 70%)', filter: 'blur(20px)', pointerEvents: 'none' }} />

        {/* Card Header: Realistic EMV Chip & Brand Badge */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', position: 'relative', zIndex: 1 }}>
          {/* Gold EMV Chip */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <svg width="42" height="32" viewBox="0 0 42 32" fill="none" style={{ borderRadius: 6, flexShrink: 0, boxShadow: '0 2px 6px rgba(0,0,0,0.3)' }}>
              <rect width="42" height="32" rx="5" fill="url(#chipGrad)" />
              <path d="M0 11H13V21H0M29 11H42V21H29M13 16H29M21 0V11M21 21V32" stroke="#78350f" strokeWidth="0.75" opacity="0.6" />
              <defs>
                <linearGradient id="chipGrad" x1="0" y1="0" x2="42" y2="32" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#fef08a" />
                  <stop offset="0.5" stopColor="#f59e0b" />
                  <stop offset="1" stopColor="#b45309" />
                </linearGradient>
              </defs>
            </svg>
            <span style={{ fontSize: '18px', opacity: 0.8 }} title="Contactless NFC Enabled">📡</span>
          </div>

          <div style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            background: 'rgba(255,255,255,0.14)',
            border: '1px solid rgba(255,255,255,0.25)',
            padding: '5px 14px', borderRadius: '30px',
            fontSize: '11px', fontWeight: '800', letterSpacing: '0.05em',
            color: '#ffffff', textTransform: 'uppercase', backdropFilter: 'blur(8px)'
          }}>
            <span style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', background: 'linear-gradient(to bottom, #004b93 50%, #c8102e 50%)', border: '1px solid #ffffff' }} />
            Ashirwad Commercial Pay
          </div>
        </div>

        {/* Balance Section */}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ fontSize: '11px', fontWeight: '700', color: 'rgba(255,255,255,0.7)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '4px' }}>
            Available Wallet Balance
          </div>
          <div style={{
            fontSize: isMobile ? '32px' : '44px',
            fontWeight: '900',
            letterSpacing: '-1.2px',
            color: '#ffffff',
            textShadow: '0 2px 12px rgba(0,0,0,0.3)',
            lineHeight: 1.1
          }}>
            {fmt(wallet?.balance)}
          </div>

          {/* Add Money Button */}
          <button
            onClick={() => { setShowTopup(true); setTopupError(''); setTopupSuccess(''); }}
            style={{
              marginTop: '18px',
              display: 'inline-flex', alignItems: 'center', gap: '8px',
              background: 'rgba(255,255,255,0.2)',
              backdropFilter: 'blur(10px)',
              border: '1px solid rgba(255,255,255,0.35)',
              color: '#ffffff',
              padding: '10px 22px',
              borderRadius: '50px',
              fontWeight: '800',
              fontSize: '13px',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: '0 4px 14px rgba(0,0,0,0.15)'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.3)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.2)'; e.currentTarget.style.transform = 'none'; }}
          >
            <span style={{ fontSize: '16px', fontWeight: '900' }}>+</span>
            Add Money to Wallet
          </button>

          {/* Card Footer Details */}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            marginTop: '22px', paddingTop: '16px',
            borderTop: '1px solid rgba(255,255,255,0.12)',
            flexWrap: 'wrap', gap: '10px'
          }}>
            <div>
              <div style={{ fontSize: '9px', color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>CARDHOLDER ACCOUNT</div>
              <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#f8fafc', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
                Verified Commercial Partner
              </div>
            </div>
            <div style={{ textAlign: isMobile ? 'left' : 'right' }}>
              <div style={{ fontSize: '9px', color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>CHECKOUT STATUS</div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: '#6ee7b7', marginTop: '2px' }}>
                ⚡ Instant 1-Click Auto-Deduct
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Add Money Modal ── */}
      {showTopup && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)',
          zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '16px', backdropFilter: 'blur(6px)', boxSizing: 'border-box'
        }}>
          <div style={{
            background: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '420px',
            padding: isMobile ? '24px 20px' : '30px 28px',
            boxShadow: '0 24px 60px rgba(0,0,0,0.25)',
            animation: 'slideUp 0.3s ease',
            border: '1px solid #e2e8f0',
            boxSizing: 'border-box'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'linear-gradient(135deg, #004b93, #002b66)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', color: '#fff' }}>
                  💳
                </div>
                <div>
                  <div style={{ fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>Top Up Wallet</div>
                  <div style={{ fontSize: '11.5px', color: '#64748b' }}>Instant credit via Razorpay</div>
                </div>
              </div>
              <button
                onClick={() => { setShowTopup(false); setTopupError(''); setTopupAmount(''); }}
                style={{ width: '32px', height: '32px', borderRadius: '50%', border: '1px solid #e2e8f0', background: '#f8fafc', cursor: 'pointer', fontSize: '16px', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >×</button>
            </div>

            {/* Current Balance */}
            <div style={{ background: '#f8fafc', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '12px 16px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b' }}>Current Balance</span>
              <span style={{ fontSize: '16px', fontWeight: '900', color: '#004b93' }}>{fmt(wallet?.balance)}</span>
            </div>

            {/* Quick Amount Buttons */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Quick Select Amount</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                {QUICK_AMOUNTS.map(a => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => { setTopupAmount(String(a)); setTopupError(''); }}
                    style={{
                      padding: '8px', borderRadius: '10px',
                      border: topupAmount === String(a) ? '2px solid #004b93' : '1px solid #e2e8f0',
                      background: topupAmount === String(a) ? '#eff6ff' : '#ffffff',
                      color: topupAmount === String(a) ? '#004b93' : '#1e293b',
                      fontWeight: '700', fontSize: '12.5px', cursor: 'pointer', transition: 'all 0.15s ease'
                    }}
                  >
                    ₹{a.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Amount Input */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Or Enter Custom Amount (₹)
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', fontSize: '16px', fontWeight: '800', color: '#94a3b8' }}>₹</span>
                <input
                  type="number"
                  placeholder="Min ₹100, Max ₹50,000"
                  min="100"
                  max="50000"
                  value={topupAmount}
                  onChange={(e) => { setTopupAmount(e.target.value); setTopupError(''); }}
                  style={{
                    width: '100%', padding: '12px 14px 12px 32px',
                    borderRadius: '12px', border: '1.5px solid #e2e8f0',
                    fontSize: '15px', fontWeight: '700', color: '#0f172a',
                    outline: 'none', boxSizing: 'border-box'
                  }}
                  onFocus={(e) => e.target.style.borderColor = '#004b93'}
                  onBlur={(e) => e.target.style.borderColor = '#e2e8f0'}
                />
              </div>
              {topupError && (
                <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '6px', fontWeight: '600' }}>
                  ⚠️ {topupError}
                </div>
              )}
            </div>

            {/* Pay Button */}
            <button
              onClick={handleTopup}
              disabled={topupLoading || !topupAmount}
              style={{
                width: '100%', padding: '14px',
                borderRadius: '14px', border: 'none',
                background: topupLoading || !topupAmount ? '#94a3b8' : 'linear-gradient(135deg, #004b93 0%, #002b66 100%)',
                color: '#ffffff', fontSize: '14px', fontWeight: '800',
                cursor: topupLoading || !topupAmount ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: topupLoading || !topupAmount ? 'none' : '0 6px 18px rgba(0,75,147,0.3)'
              }}
            >
              {topupLoading ? 'Processing Payment…' : `🔒 Pay ${topupAmount ? fmt(parseFloat(topupAmount) || 0) : '₹0.00'} Securely`}
            </button>

            {/* Security note */}
            <div style={{ textAlign: 'center', marginTop: '12px', fontSize: '11px', color: '#94a3b8' }}>
              🔒 Secured by Razorpay · 256-bit Commercial Encryption
            </div>
          </div>
        </div>
      )}

      {/* Info Tip Banner */}
      <div style={{
        background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '14px',
        padding: isMobile ? '12px 14px' : '14px 18px',
        marginBottom: '22px', fontSize: '12.5px', color: '#92400e',
        display: 'flex', alignItems: 'flex-start', gap: '10px',
        boxShadow: '0 2px 8px rgba(245,158,11,0.06)',
        width: '100%', boxSizing: 'border-box'
      }}>
        <span style={{ fontSize: '16px', flexShrink: 0, marginTop: '1px' }}>💡</span>
        <span style={{ wordBreak: 'break-word', lineHeight: 1.45 }}>
          <strong>Your wallet balance</strong> is automatically applied at checkout. You can also receive instant refund credits for cancellations directly to this account.
        </span>
      </div>

      {/* Grid of Key Stats */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
        gap: isMobile ? '10px' : '14px',
        marginBottom: '22px',
        width: '100%',
        boxSizing: 'border-box'
      }}>
        {[
          { label: 'Total Refunds', val: fmt(wallet?.total_refunds), icon: '↩️', color: '#059669', bg: '#ecfdf5' },
          { label: 'Total Cashback', val: fmt(wallet?.total_cashback), icon: '💸', color: '#d97706', bg: '#fffbeb' },
          { label: 'Total Spent', val: fmt(wallet?.total_spent), icon: '🛒', color: '#004b93', bg: '#eff6ff' },
          { label: 'Pending Credits', val: fmt(wallet?.pending_credits), icon: '⏳', color: '#7c3aed', bg: '#faf5ff' }
        ].map(s => (
          <div
            key={s.label}
            style={{
              background: '#ffffff', border: '1px solid #e2e8f0', padding: isMobile ? '12px 14px' : '16px',
              borderRadius: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
              display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
              minHeight: '88px', minWidth: 0, boxSizing: 'border-box'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{s.label}</span>
              <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', flexShrink: 0 }}>{s.icon}</div>
            </div>
            <div style={{ fontSize: isMobile ? '15px' : '18px', fontWeight: '900', color: '#0f172a', marginTop: '8px', letterSpacing: '-0.3px', lineHeight: 1.1 }}>
              {s.val}
            </div>
          </div>
        ))}
      </div>

      {/* Transaction Ledger Card */}
      <div style={{
        background: '#ffffff', borderRadius: '20px', border: '1px solid #e2e8f0',
        boxShadow: '0 4px 20px rgba(0,0,0,0.03)', overflow: 'hidden',
        width: '100%', boxSizing: 'border-box'
      }}>
        {/* Ledger Header */}
        <div style={{
          padding: isMobile ? '14px 16px' : '18px 22px',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: '10px', width: '100%', boxSizing: 'border-box'
        }}>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.2px' }}>
            Transaction History
          </h3>
          <div style={{ display: 'flex', gap: '4px', background: '#f1f5f9', padding: '3px', borderRadius: '20px' }}>
            {[['all', 'All'], ['credit', 'Credits'], ['debit', 'Debits']].map(([val, label]) => (
              <button
                key={val}
                onClick={() => setFilter(val)}
                style={{
                  padding: '5px 12px', borderRadius: '16px', border: 'none',
                  background: filter === val ? '#004b93' : 'transparent',
                  color: filter === val ? '#ffffff' : '#64748b',
                  fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', transition: 'all 0.15s ease', outline: 'none'
                }}
              >{label}</button>
            ))}
          </div>
        </div>

        {filteredTxns.length === 0 ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', color: '#94a3b8' }}>
            <div style={{ fontSize: '38px', marginBottom: '12px' }}>🪙</div>
            <div style={{ fontSize: '14px', fontWeight: '700', color: '#1e293b' }}>No transaction history found</div>
            <div style={{ fontSize: '12px', marginTop: '4px', color: '#94a3b8' }}>Deposits, refunds, and order deductions will appear here.</div>
          </div>
        ) : (
          <div>
            {filteredTxns.map((tx, idx) => (
              <div
                key={tx.id}
                style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: isMobile ? '12px 14px' : '16px 22px',
                  borderBottom: idx < filteredTxns.length - 1 ? '1px solid #f8fafc' : 'none',
                  gap: '12px', width: '100%', boxSizing: 'border-box', minWidth: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', minWidth: 0, flex: 1 }}>
                  <div style={{
                    width: isMobile ? '36px' : '42px', height: isMobile ? '36px' : '42px',
                    borderRadius: '10px', flexShrink: 0,
                    background: tx.type === 'credit' ? '#ecfdf5' : '#fef2f2',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: isMobile ? '16px' : '18px',
                    border: tx.type === 'credit' ? '1px solid #d1fae5' : '1px solid #fee2e2'
                  }}>
                    {getTxTypeDetails(tx).icon}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: '700', fontSize: isMobile ? '13px' : '14px', color: '#0f172a' }}>
                        {getTxTypeDetails(tx).label}
                      </span>
                      <span style={{
                        fontSize: '9px', fontWeight: '800', padding: '2px 6px', borderRadius: '4px', textTransform: 'uppercase',
                        background: tx.type === 'credit' ? '#d1fae5' : '#fee2e2',
                        color: tx.type === 'credit' ? '#065f46' : '#991b1b'
                      }}>{tx.type}</span>
                    </div>
                    {tx.reason ? (
                      <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '3px', wordBreak: 'break-word', lineHeight: 1.35 }}>
                        {tx.reason}
                        {tx.order_id && (
                          <span style={{ marginLeft: '6px', padding: '1px 5px', background: '#f1f5f9', color: '#0f172a', borderRadius: '4px', fontSize: '10px', fontWeight: '600', fontFamily: 'monospace' }}>
                            Order: {tx.order_id.slice(0, 8).toUpperCase()}
                          </span>
                        )}
                      </div>
                    ) : null}
                    <div style={{ fontSize: '10.5px', color: '#94a3b8', marginTop: '3px' }}>
                      {tx.created_at ? new Date(tx.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontWeight: '800', fontSize: isMobile ? '14px' : '16px', color: tx.type === 'credit' ? '#059669' : '#dc2626' }}>
                    {tx.type === 'credit' ? '+' : '-'}{fmt(tx.amount)}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '3px' }}>
                    Bal: <span style={{ fontWeight: '700' }}>{fmt(tx.closing_balance)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '11.5px', color: '#94a3b8' }}>
        Official Commercial Wallet Account · Ashirwad Enterprises Distribution Network
      </div>
    </div>
  )
}
