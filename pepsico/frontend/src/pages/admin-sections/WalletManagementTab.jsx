import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  fetchAdminWallets,
  fetchAdminUserWalletHistory,
  adminCreditWallet,
  adminDebitWallet,
  fetchAdminTransactionsSummary
} from '../../api/client'

const fmt = (n) => {
  const val = parseFloat(n || 0);
  const formatted = Math.abs(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return val < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

const txTypeColor = {
  refund: '#046a38', // Brand Green
  cashback: '#046a38', // Brand Green
  reward: '#f9b23d', // Brand Amber
  manual_credit: '#f9b23d', // Brand Amber
  adjustment: '#64748b',
  promotional: '#ff671f', // Brand Saffron
  purchase: '#e31b23',
  manual_debit: '#e31b23',
  welcome_bonus: '#046a38'
}

const txIcon = {
  refund: '↩️',
  cashback: '💰',
  reward: '🎁',
  manual_credit: '➕',
  adjustment: '⚙️',
  promotional: '🎉',
  purchase: '🛒',
  manual_debit: '➖',
  welcome_bonus: '🎊'
}

const getAvatarColor = (name) => {
  if (!name) return 'linear-gradient(135deg, #0a1d53 0%, #1d4ed8 100%)'
  const char = name.replace(/\[.*?\]/g, '').trim().charAt(0).toUpperCase()
  const charCode = char.charCodeAt(0) || 0
  const colors = [
    'linear-gradient(135deg, #0a1d53 0%, #1d4ed8 100%)', // Brand Navy to Blue
    'linear-gradient(135deg, #ff671f 0%, #f9b23d 100%)', // Brand Saffron to Amber
    'linear-gradient(135deg, #046a38 0%, #22c55e 100%)', // Brand Green to Light Green
    'linear-gradient(135deg, #1e293b 0%, #475569 100%)', // Dark Slate
    'linear-gradient(135deg, #7c3aed 0%, #a78bfa 100%)', // Purple
    'linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)'  // Dark Navy to Blue
  ]
  return colors[charCode % colors.length]
}

const getInitials = (name) => {
  if (!name) return '?'
  const cleaned = name.replace(/\[.*?\]/g, '').trim()
  const parts = cleaned.split(' ')
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return cleaned.substring(0, 2).toUpperCase()
}

export default function WalletManagementTab({ adminKey }) {
  const [wallets, setWallets] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('all') // 'all', 'premium', 'high_balance', 'active'
  const [adminWalletBalance, setAdminWalletBalance] = useState(0)

  const [selectedWallet, setSelectedWallet] = useState(null)
  const [history, setHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historySearch, setHistorySearch] = useState('')

  const [actionType, setActionType] = useState(null)
  const [actionForm, setActionForm] = useState({ amount: '', reason: '', transaction_type: 'manual_credit' })
  const [submitting, setSubmitting] = useState(false)

  const [adminPoolAction, setAdminPoolAction] = useState(null)
  const [adminPoolForm, setAdminPoolForm] = useState({ amount: '', reason: '' })
  const [adminPoolSubmitting, setAdminPoolSubmitting] = useState(false)

  const openAdminPoolAction = (type) => {
    setAdminPoolAction(type)
    setAdminPoolForm({ amount: '', reason: '' })
    setError('')
    setSuccess('')
  }

  const handleAdminPoolSubmit = async (e) => {
    e.preventDefault()
    try {
      setAdminPoolSubmitting(true)
      setError('')
      setSuccess('')
      
      const amt = parseFloat(adminPoolForm.amount)
      if (isNaN(amt) || amt <= 0) throw new Error('Enter a valid positive amount')
      if (!adminPoolForm.reason.trim()) throw new Error('Please enter a reason/description')

      if (adminPoolAction === 'deposit') {
        const { adminDepositWallet } = await import('../../api/client')
        await adminDepositWallet(adminKey, { amount: amt, reason: adminPoolForm.reason })
        setSuccess(`✅ Successfully deposited ${fmt(amt)} into Admin Wallet Pool`)
      } else {
        if (adminWalletBalance <= 0) {
          throw new Error('Insufficient Admin Wallet Balance to withdraw.')
        }
        if (amt > adminWalletBalance) {
          throw new Error(`Insufficient Admin Wallet Balance. You can only withdraw up to ${fmt(adminWalletBalance)}.`)
        }
        const { adminWithdrawWallet } = await import('../../api/client')
        await adminWithdrawWallet(adminKey, { amount: amt, reason: adminPoolForm.reason })
        setSuccess(`✅ Successfully withdrew ${fmt(amt)} from Admin Wallet Pool`)
      }

      setAdminPoolAction(null)
      await loadWallets()
    } catch (err) {
      setError(err.message)
    } finally {
      setAdminPoolSubmitting(false)
    }
  }

  const loadWallets = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const data = await fetchAdminWallets(adminKey)
      setWallets(data || [])

      try {
        const summary = await fetchAdminTransactionsSummary(adminKey)
        const balanceVal = Number(summary.totalWalletDebits || 0) - Number(summary.totalWalletCredits || 0)
        setAdminWalletBalance(balanceVal)
      } catch (e) {
        console.warn('Failed to load admin transactions summary:', e)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [adminKey])

  useEffect(() => {
    loadWallets()
  }, [loadWallets])

  const openUserPanel = async (wallet) => {
    setSelectedWallet(wallet)
    setHistorySearch('')
    setHistoryLoading(true)
    try {
      const txns = await fetchAdminUserWalletHistory(adminKey, wallet.user_id)
      setHistory(txns || [])
    } catch {
      setHistory([])
    } finally {
      setHistoryLoading(false)
    }
  }

  const openAction = (type) => {
    setActionType(type)
    setActionForm({ amount: '', reason: '', transaction_type: type === 'credit' ? 'manual_credit' : 'manual_debit' })
    setError('')
    setSuccess('')
  }

  const handleActionSubmit = async (e) => {
    e.preventDefault()
    if (!selectedWallet) return
    try {
      setSubmitting(true)
      setError('')
      setSuccess('')
      const amt = parseFloat(actionForm.amount)
      if (isNaN(amt) || amt <= 0) throw new Error('Enter a valid positive amount')

      if (actionType === 'credit') {
        if (adminWalletBalance <= 0) {
          throw new Error('Insufficient Admin Wallet Balance. Current balance is ₹0.00 or negative.')
        }
        if (amt > adminWalletBalance) {
          throw new Error(`Insufficient Admin Wallet Balance. You can only credit up to ${fmt(adminWalletBalance)}.`)
        }

        await adminCreditWallet(adminKey, {
          user_id: selectedWallet.user_id,
          amount: amt,
          reason: actionForm.reason,
          transaction_type: actionForm.transaction_type
        })
        setSuccess(`✅ ${fmt(amt)} credited to wallet successfully`)
      } else {
        await adminDebitWallet(adminKey, {
          user_id: selectedWallet.user_id,
          amount: amt,
          reason: actionForm.reason
        })
        setSuccess(`✅ ${fmt(amt)} debited from wallet successfully`)
      }
      setActionType(null)
      await loadWallets()
      // Refresh current wallet info
      const updatedWallets = await fetchAdminWallets(adminKey)
      const freshWallet = (updatedWallets || []).find(w => w.user_id === selectedWallet.user_id)
      if (freshWallet) setSelectedWallet(freshWallet)
      const txns = await fetchAdminUserWalletHistory(adminKey, selectedWallet.user_id)
      setHistory(txns || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleExportUserHistory = () => {
    if (!selectedWallet || history.length === 0) return
    const headers = ['Transaction ID', 'Type', 'Transaction Type', 'Amount', 'Closing Balance', 'Reason', 'Date & Time']
    const rows = history.map(tx => [
      tx.id,
      tx.type.toUpperCase(),
      (tx.transaction_type || '').toUpperCase(),
      tx.amount,
      tx.closing_balance,
      tx.reason || '',
      new Date(tx.created_at).toLocaleString('en-IN')
    ])

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [
      headers.join(','),
      ...rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))
    ].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement("a")
    link.setAttribute("href", encodedUri)
    link.setAttribute("download", `wallet-history-${selectedWallet.users?.full_name || 'user'}-${selectedWallet.user_id.slice(0, 8)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const filteredWallets = useMemo(() => {
    return wallets.filter(w => {
      const q = search.toLowerCase()
      const name = (w.users?.full_name || '').toLowerCase()
      const email = (w.users?.email || '').toLowerCase()
      const phone = (w.users?.phone || '').toLowerCase()

      const matchesSearch = !q || name.includes(q) || email.includes(q) || phone.includes(q)
      if (!matchesSearch) return false

      if (filterType === 'premium') {
        return name.includes('premium')
      }
      if (filterType === 'high_balance') {
        return parseFloat(w.balance || 0) >= 5000
      }
      if (filterType === 'active') {
        if (!w.last_transaction_date) return false
        const lastTxDate = new Date(w.last_transaction_date)
        const thirtyDaysAgo = new Date()
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
        return lastTxDate >= thirtyDaysAgo
      }
      return true
    })
  }, [wallets, search, filterType])

  const filteredHistory = useMemo(() => {
    return history.filter(tx => {
      const q = historySearch.toLowerCase()
      const type = (tx.transaction_type || '').toLowerCase().replace(/_/g, ' ')
      const reason = (tx.reason || '').toLowerCase()
      const amount = String(tx.amount || '')
      return !q || type.includes(q) || reason.includes(q) || amount.includes(q)
    })
  }, [history, historySearch])

  const totalWalletsCount = wallets.length
  const totalWalletsBalance = wallets.reduce((s, w) => s + parseFloat(w.balance || 0), 0)
  const totalCashbackIssued = wallets.reduce((s, w) => s + parseFloat(w.total_cashback || 0), 0)
  const totalRefundsCredited = wallets.reduce((s, w) => s + parseFloat(w.total_refunds || 0), 0)

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', display: 'flex', flexDirection: 'column', gap: 24, paddingBottom: 40 }}>
      {/* Top Header Section */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 20, flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#0a1d53', letterSpacing: '-0.5px' }}>Wallet Management Suite</h1>
            <p style={{ margin: '6px 0 0 0', fontSize: 14, color: '#64748b' }}>Track and manage user balances, cashbacks, and deposits.</p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={() => openAdminPoolAction('deposit')}
              style={{ padding: '9px 16px', background: '#046a38', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer', boxShadow: '0 2px 8px rgba(4,106,56,0.18)', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              📥 Deposit Funds
            </button>
            <button
              onClick={() => openAdminPoolAction('withdraw')}
              style={{ padding: '9px 16px', background: '#e31b23', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer', boxShadow: '0 2px 8px rgba(227,27,35,0.18)', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              📤 Withdraw Funds
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, background: '#f1f5f9', padding: 4, borderRadius: 8, border: '1px solid #e2e8f0' }}>
          <button onClick={() => window.dispatchEvent(new CustomEvent('admin-change-tab', { detail: 'transactions-revenue' }))}
            style={{ padding: '6px 12px', background: 'transparent', color: '#475569', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 6 }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.color = '#0a1d53' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#475569' }}>
            📊 Revenue
          </button>
          <button style={{ padding: '6px 12px', background: '#fff', color: '#0a1d53', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'default', display: 'flex', alignItems: 'center', gap: 6 }}>
            👛 Wallet Mgmt
          </button>
          <button onClick={() => window.dispatchEvent(new CustomEvent('admin-change-tab', { detail: 'refund-management' }))}
            style={{ padding: '6px 12px', background: 'transparent', color: '#475569', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 6 }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.color = '#0a1d53' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#475569' }}>
            🔄 Refunds
          </button>
        </div>
      </div>

      {/* Overview Cards (Fintech Brand Theme) */}
      <div style={{
        background: 'linear-gradient(135deg, #0a1d53 0%, #1d4ed8 100%)',
        padding: '24px 28px',
        borderRadius: '16px',
        color: '#fff',
        boxShadow: '0 12px 30px rgba(10, 29, 83, 0.15)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Glow Overlay with Brand Colors */}
        <div style={{ position: 'absolute', top: '-50px', right: '-50px', width: '200px', height: '200px', background: 'radial-gradient(circle, rgba(255, 103, 31, 0.18) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: '-50px', left: '-50px', width: '200px', height: '200px', background: 'radial-gradient(circle, rgba(249, 178, 61, 0.15) 0%, transparent 70%)', pointerEvents: 'none' }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 20 }}>👛</span>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800', letterSpacing: '-0.3px', color: '#fff' }}>Distributor Wallet Audit</h2>
        </div>
        <p style={{ margin: '0 0 20px', fontSize: '13px', color: '#cbd5e1', fontWeight: '500' }}>Audited overview of virtual currency balances, cashbacks, and refund distributions.</p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '16px' }}>
          {[
            { label: 'Admin Wallet Balance', val: fmt(adminWalletBalance), icon: '🛡️' },
            { label: 'Total Wallets', val: totalWalletsCount, icon: '👥' },
            { label: 'Total Balance', val: fmt(totalWalletsBalance), icon: '💰' },
            { label: 'Total Cashback Issued', val: fmt(totalCashbackIssued), icon: '✨' },
            { label: 'Total Refunds Credited', val: fmt(totalRefundsCredited), icon: '🔄' }
          ].map(stat => (
            <motion.div
              key={stat.label}
              whileHover={{ y: -3, background: 'rgba(255, 255, 255, 0.08)', borderColor: 'rgba(255, 255, 255, 0.15)' }}
              style={{
                background: 'rgba(255, 255, 255, 0.04)',
                backdropFilter: 'blur(8px)',
                padding: '16px 20px',
                borderRadius: '12px',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                transition: 'all 0.2s',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '75px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '10px', color: '#cbd5e1', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{stat.label}</span>
                <span style={{ fontSize: '14px' }}>{stat.icon}</span>
              </div>
              <div style={{ fontSize: '22px', fontWeight: '900', marginTop: '8px', color: '#fff', letterSpacing: '-0.5px' }}>{stat.val}</div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Success/Error Alerts */}
      <AnimatePresence>
        {(error || success) && (
          <motion.div
            initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            style={{
              padding: '14px 18px',
              borderRadius: '10px',
              fontSize: '13px',
              fontWeight: '700',
              background: error ? '#fef2f2' : '#f0fdf4',
              color: error ? '#e31b23' : '#046a38',
              border: `1px solid ${error ? '#fecaca' : '#bbf7d0'}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)'
            }}
          >
            <span>{error || success}</span>
            <button onClick={() => { setError(''); setSuccess('') }} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px', color: 'inherit', fontWeight: '700', padding: 0 }}>×</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Workspace split */}
      <div style={{ display: 'flex', gap: '24px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {/* Left column: search, filters and list */}
        <div style={{ flex: 1, minWidth: '320px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Search bar */}
          <div style={{
            background: '#fff',
            borderRadius: '12px',
            padding: '14px 18px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
            border: '1px solid #cbd5e1',
            display: 'flex',
            gap: '12px',
            alignItems: 'center',
            flexWrap: 'wrap'
          }}>
            <div style={{ flex: 1, display: 'flex', gap: '10px', alignItems: 'center', minWidth: '200px' }}>
              <span style={{ color: '#64748b' }}>🔍</span>
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by user name, email, phone..."
                style={{ flex: 1, border: 'none', outline: 'none', fontSize: '14px', color: '#0a1d53', fontWeight: '600', background: 'transparent' }}
              />
              {search && (
                <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '18px', padding: 0 }}>×</button>
              )}
            </div>
            <button
              onClick={loadWallets}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                background: '#fff7ed',
                border: '1px solid rgba(255, 103, 31, 0.15)',
                color: '#ff671f',
                fontSize: '13px',
                fontWeight: '800',
                cursor: 'pointer',
                transition: 'all 0.2s',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#ffedd5' }}
              onMouseLeave={e => { e.currentTarget.style.background = '#fff7ed' }}
            >
              <span>↻</span> Sync Records
            </button>
          </div>

          {/* Pill Filters */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All Customer Accounts', count: wallets.length },
              { id: 'premium', label: '👑 Premium VIP', count: wallets.filter(w => (w.users?.full_name || '').toLowerCase().includes('premium')).length },
              { id: 'high_balance', label: '💰 Balance ≥ ₹5K', count: wallets.filter(w => parseFloat(w.balance || 0) >= 5000).length },
              { id: 'active', label: '⚡ Active (30 days)', count: wallets.filter(w => {
                if (!w.last_transaction_date) return false
                const lastTxDate = new Date(w.last_transaction_date)
                const thirtyDaysAgo = new Date()
                thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
                return lastTxDate >= thirtyDaysAgo
              }).length }
            ].map(opt => (
              <button
                key={opt.id}
                onClick={() => setFilterType(opt.id)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '999px',
                  border: filterType === opt.id ? '1.5px solid #ff671f' : '1px solid #cbd5e1',
                  background: filterType === opt.id ? '#ff671f' : '#fff',
                  color: filterType === opt.id ? '#fff' : '#475569',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: filterType === opt.id ? '0 4px 10px rgba(255, 103, 31, 0.15)' : 'none'
                }}
              >
                <span>{opt.label}</span>
                <span style={{
                  background: filterType === opt.id ? 'rgba(255,255,255,0.2)' : '#f1f5f9',
                  color: filterType === opt.id ? '#fff' : '#64748b',
                  padding: '2px 6px',
                  borderRadius: '999px',
                  fontSize: '10px',
                  fontWeight: '800'
                }}>{opt.count}</span>
              </button>
            ))}
          </div>

          {/* Cards List */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b', fontSize: '14px', background: '#fff', borderRadius: '12px', border: '1px solid #cbd5e1' }}>Loading wallet ledger data...</div>
          ) : filteredWallets.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8', fontSize: '14px', background: '#fff', borderRadius: '12px', border: '1px solid #cbd5e1', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '32px' }}>📂</span>
              <span>No user accounts found matching filters</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {filteredWallets.map(wallet => {
                const isSelected = selectedWallet?.user_id === wallet.user_id
                const name = wallet.users?.full_name || 'Unknown User'
                const isPremium = name.toLowerCase().includes('premium')
                const isActive = wallet.last_transaction_date && new Date(wallet.last_transaction_date) >= new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

                return (
                  <motion.div
                    key={wallet.user_id}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -2, boxShadow: isSelected ? '0 6px 16px rgba(255, 103, 31, 0.15)' : '0 6px 16px rgba(10,29,83,0.04)' }}
                    onClick={() => openUserPanel(wallet)}
                    style={{
                      background: '#fff',
                      borderRadius: '12px',
                      padding: '16px 20px',
                      cursor: 'pointer',
                      border: isSelected ? '2px solid #ff671f' : '1px solid #cbd5e1',
                      boxShadow: isSelected ? '0 4px 12px rgba(255, 103, 31, 0.1)' : '0 1px 3px rgba(0,0,0,0.02)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '14px',
                      transition: 'all 0.2s'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1, minWidth: '220px' }}>
                      {/* Brand Avatar circle */}
                      <div style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '50%',
                        background: wallet.users?.profile_photo_url ? 'transparent' : getAvatarColor(name),
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: '800',
                        fontSize: '14px',
                        flexShrink: 0,
                        boxShadow: '0 2px 6px rgba(10,29,83,0.1)',
                        overflow: 'hidden'
                      }}>
                        {wallet.users?.profile_photo_url ? (
                          <img src={wallet.users.profile_photo_url} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          getInitials(name)
                        )}
                      </div>
                      
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: '800', fontSize: '15px', color: '#0a1d53' }}>
                            {name.replace(/\[.*?\]/g, '').trim()}
                          </span>
                          {isPremium && (
                            <span style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', fontSize: '9px', fontWeight: '800', padding: '1px 6px', borderRadius: 999 }}>
                              👑 VIP Premium
                            </span>
                          )}
                          {isActive && (
                            <span style={{ background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', fontSize: '9px', fontWeight: '800', padding: '1px 6px', borderRadius: 999 }}>
                              Active
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', fontWeight: '500' }}>
                          {wallet.users?.email}{wallet.users?.phone ? ` • ${wallet.users.phone}` : ''}
                        </div>
                        <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px', fontWeight: '500' }}>
                          Last activity: {wallet.last_transaction_date ? new Date(wallet.last_transaction_date).toLocaleDateString('en-IN') : 'No history log'}
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right', minWidth: '100px' }}>
                      <div style={{ fontSize: '20px', fontWeight: '900', color: '#0a1d53', letterSpacing: '-0.3px' }}>{fmt(wallet.balance)}</div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '6px', fontWeight: '600' }}>
                        Spent: {fmt(wallet.total_spent)}
                      </div>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right column: Sticky Side-Drawer profile details */}
        <AnimatePresence>
          {selectedWallet && (
            <motion.div
              key="panel"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              style={{
                width: '380px',
                flexShrink: 0,
                background: '#fff',
                borderRadius: '16px',
                boxShadow: '0 10px 25px rgba(10,29,83,0.06)',
                border: '1px solid #cbd5e1',
                overflow: 'hidden',
                position: 'sticky',
                top: '20px'
              }}
            >
              {/* Profile Card Header with Saffron accent */}
              <div style={{
                background: selectedWallet.users?.full_name?.toLowerCase().includes('premium')
                  ? 'linear-gradient(135deg, #0a1d53 0%, #000000 100%)'
                  : 'linear-gradient(135deg, #0a1d53 0%, #1d4ed8 100%)',
                padding: '20px',
                color: '#fff',
                borderBottom: selectedWallet.users?.full_name?.toLowerCase().includes('premium') ? '3.5px solid #f9b23d' : '3.5px solid #ff671f'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      background: selectedWallet.users?.profile_photo_url ? 'transparent' : 'rgba(255,255,255,0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: '800',
                      fontSize: '13px',
                      flexShrink: 0,
                      overflow: 'hidden',
                      border: '1px solid rgba(255,255,255,0.2)'
                    }}>
                      {selectedWallet.users?.profile_photo_url ? (
                        <img src={selectedWallet.users.profile_photo_url} alt={selectedWallet.users?.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        getInitials(selectedWallet.users?.full_name || '')
                      )}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <h3 style={{ margin: 0, fontWeight: '900', fontSize: '16px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#fff', letterSpacing: '-0.3px' }}>
                          {selectedWallet.users?.full_name?.replace(/\[.*?\]/g, '').trim()}
                        </h3>
                        {selectedWallet.users?.full_name?.toLowerCase().includes('premium') && (
                          <span style={{ fontSize: '12px' }}>👑</span>
                        )}
                      </div>
                      <div style={{ fontSize: '11px', opacity: 0.8, marginTop: '2px', wordBreak: 'break-all', fontWeight: '500' }}>{selectedWallet.users?.email}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedWallet(null)}
                    style={{
                      background: 'rgba(255,255,255,0.15)',
                      border: 'none',
                      borderRadius: '50%',
                      width: '26px',
                      height: '26px',
                      cursor: 'pointer',
                      color: '#fff',
                      fontSize: '14px',
                      fontWeight: '700',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    &times;
                  </button>
                </div>
                
                <div style={{ fontSize: '32px', fontWeight: '950', marginTop: '16px', letterSpacing: '-1px' }}>
                  {fmt(selectedWallet.balance)}
                </div>
                <div style={{ fontSize: '10px', opacity: 0.9, marginTop: '2px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Current Outstanding Balance</div>
              </div>

              {/* Stats Breakdown grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1px', background: '#cbd5e1' }}>
                {[
                  { label: 'Total Cashback', val: fmt(selectedWallet.total_cashback) },
                  { label: 'Total Refunds', val: fmt(selectedWallet.total_refunds) },
                  { label: 'Total Spent', val: fmt(selectedWallet.total_spent) },
                  { label: 'Pending Credits', val: fmt(selectedWallet.pending_credits) }
                ].map(s => (
                  <div key={s.label} style={{ background: '#f8fafc', padding: '14px 10px', textAlign: 'center' }}>
                    <div style={{ fontSize: '10px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{s.label}</div>
                    <div style={{ fontSize: '14px', fontWeight: '850', color: '#0a1d53', marginTop: '4px' }}>{s.val}</div>
                  </div>
                ))}
              </div>

              {/* Adjust Quick Actions */}
              <div style={{ display: 'flex', gap: '10px', padding: '16px 20px', borderBottom: '1px solid #cbd5e1', background: '#fff' }}>
                <button
                  onClick={() => openAction('credit')}
                  style={{
                    flex: 1,
                    padding: '11px 0',
                    borderRadius: '8px',
                    background: '#046a38', // Brand Green
                    color: '#fff',
                    border: 'none',
                    fontWeight: '750',
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    boxShadow: '0 4px 10px rgba(4, 106, 56, 0.15)'
                  }}
                >
                  ➕ Credit Wallet
                </button>
                <button
                  onClick={() => openAction('debit')}
                  style={{
                    flex: 1,
                    padding: '11px 0',
                    borderRadius: '8px',
                    background: '#e31b23', // Brand Red
                    color: '#fff',
                    border: 'none',
                    fontWeight: '750',
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    boxShadow: '0 4px 10px rgba(227, 27, 35, 0.15)'
                  }}
                >
                  ➖ Debit Wallet
                </button>
              </div>

              {/* Audits History Logs */}
              <div style={{ padding: '16px 20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <span style={{ fontWeight: '800', fontSize: '13px', color: '#0a1d53', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Transaction History</span>
                  <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '800', background: '#f1f5f9', padding: '2px 8px', borderRadius: '999px' }}>{filteredHistory.length} txn(s)</span>
                </div>

                {/* Filter within panel */}
                <div style={{
                  marginBottom: '12px',
                  display: 'flex',
                  gap: '8px',
                  alignItems: 'center',
                  background: '#f8fafc',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  border: '1.5px solid #cbd5e1'
                }}>
                  <span style={{ color: '#64748b', fontSize: '12px' }}>🔍</span>
                  <input
                    value={historySearch}
                    onChange={e => setHistorySearch(e.target.value)}
                    placeholder="Search logs by notes or type..."
                    style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontSize: '12px', color: '#0a1d53', fontWeight: '600' }}
                  />
                  {historySearch && (
                    <button onClick={() => setHistorySearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '14px', color: '#94a3b8', padding: 0 }}>×</button>
                  )}
                </div>

                {/* Log list */}
                {historyLoading ? (
                  <div style={{ textAlign: 'center', padding: '24px', color: '#64748b', fontSize: '12px' }}>Loading transaction history...</div>
                ) : filteredHistory.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px 20px', color: '#94a3b8', fontSize: '12px', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>No transactions logged</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto', paddingRight: '2px' }}>
                    {filteredHistory.map(tx => (
                      <div key={tx.id} style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        fontSize: '12px'
                      }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span>{txIcon[tx.transaction_type] || '💳'}</span>
                            <span style={{ fontWeight: '800', color: txTypeColor[tx.transaction_type] || '#475569', textTransform: 'capitalize' }}>
                              {(tx.transaction_type || '').replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div style={{ color: '#475569', fontSize: '11px', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: '500' }}>
                            {tx.reason || 'No description note'}
                          </div>
                          <div style={{ color: '#94a3b8', fontSize: '10px', marginTop: '3px', fontWeight: '500' }}>
                            {tx.created_at ? new Date(tx.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).toLowerCase() : ''}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', marginLeft: '10px', flexShrink: 0 }}>
                          <span style={{
                            fontWeight: '900',
                            fontSize: '13px',
                            color: tx.type === 'credit' ? '#046a38' : '#e31b23'
                          }}>
                            {tx.type === 'credit' ? '+' : '-'}{fmt(tx.amount)}
                          </span>
                          <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '2px', fontWeight: '500' }}>
                            Bal: {fmt(tx.closing_balance)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Export logs button */}
                <div style={{ marginTop: '16px' }}>
                  <button
                    onClick={handleExportUserHistory}
                    disabled={history.length === 0}
                    style={{
                      width: '100%',
                      padding: '10px 0',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      background: '#fff',
                      color: '#0a1d53',
                      fontSize: '12px',
                      fontWeight: '800',
                      cursor: history.length === 0 ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      transition: 'all 0.2s',
                      opacity: history.length === 0 ? 0.6 : 1
                    }}
                    onMouseEnter={e => { if (history.length > 0) e.currentTarget.style.background = '#f8fafc' }}
                    onMouseLeave={e => { if (history.length > 0) e.currentTarget.style.background = '#fff' }}
                  >
                    📥 Export CSV Logs
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Adjust Amount Dialog Modal */}
      <AnimatePresence>
        {actionType && selectedWallet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(10, 29, 83, 0.4)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 2000
            }}
            onClick={e => { if (e.target === e.currentTarget) setActionType(null) }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              style={{
                background: '#fff',
                borderRadius: '16px',
                padding: '28px',
                width: '90%',
                maxWidth: '420px',
                boxShadow: '0 25px 50px -12px rgba(10,29,83,0.15)',
                border: '1.5px solid #cbd5e1'
              }}
            >
              <h3 style={{ margin: '0 0 6px', fontSize: '18px', fontWeight: '900', color: actionType === 'credit' ? '#046a38' : '#e31b23' }}>
                {actionType === 'credit' ? '➕ Credit User Account' : '➖ Debit User Account'}
              </h3>
              <p style={{ margin: '0 0 20px', fontSize: '13px', color: '#475569', fontWeight: '500' }}>
                {actionType === 'credit' ? 'Transfer virtual funds to' : 'Deduct virtual funds from'} <strong>{selectedWallet.users?.full_name?.replace(/\[.*?\]/g, '').trim()}</strong>'s wallet ledger.
                Current balance: <strong style={{ color: '#0a1d53' }}>{fmt(selectedWallet.balance)}</strong>
              </p>

              {error && (
                <div style={{ padding: '10px 14px', background: '#fef2f2', borderRadius: '8px', color: '#e31b23', fontSize: '13px', marginBottom: '14px', border: '1px solid #fecaca', fontWeight: '700' }}>
                  ⚠️ {error}
                </div>
              )}

              <form onSubmit={handleActionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#0a1d53', marginBottom: '6px' }}>Amount (INR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={actionForm.amount}
                    onChange={e => setActionForm(prev => ({ ...prev, amount: e.target.value }))}
                    required
                    placeholder="0.00"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', fontWeight: '700', color: '#0a1d53', outline: 'none' }}
                  />
                </div>

                {actionType === 'credit' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#0a1d53', marginBottom: '6px' }}>Transaction Classification *</label>
                    <select
                      value={actionForm.transaction_type}
                      onChange={e => setActionForm(prev => ({ ...prev, transaction_type: e.target.value }))}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', background: '#fff', fontWeight: '700', color: '#0a1d53', outline: 'none' }}
                    >
                      <option value="manual_credit">Manual Credit Adjust</option>
                      <option value="cashback">Cashback Reward</option>
                      <option value="reward">VIP Loyalty Bonus</option>
                      <option value="promotional">Promotional Gift</option>
                      <option value="adjustment">Settlement Adjustment</option>
                    </select>
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#0a1d53', marginBottom: '6px' }}>Authorization Note / Reason *</label>
                  <input
                    type="text"
                    value={actionForm.reason}
                    onChange={e => setActionForm(prev => ({ ...prev, reason: e.target.value }))}
                    required
                    placeholder="e.g. Navratri bonus, billing dispute, correction"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', color: '#0a1d53', fontWeight: '600', outline: 'none' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                  <button type="button" onClick={() => { setActionType(null); setError('') }} style={{ padding: '9px 18px', borderRadius: '8px', background: '#f1f5f9', border: 'none', color: '#475569', fontWeight: '700', cursor: 'pointer', fontSize: '13px' }}>Cancel</button>
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{
                      padding: '9px 20px',
                      borderRadius: '8px',
                      background: actionType === 'credit' ? '#046a38' : '#e31b23',
                      color: '#fff',
                      border: 'none',
                      fontWeight: '800',
                      cursor: submitting ? 'not-allowed' : 'pointer',
                      fontSize: '13px',
                      opacity: submitting ? 0.7 : 1,
                      boxShadow: actionType === 'credit' ? '0 4px 10px rgba(4, 106, 56, 0.2)' : '0 4px 10px rgba(227, 27, 35, 0.2)'
                    }}
                  >
                    {submitting ? 'Processing...' : actionType === 'credit' ? '✅ Confirm Credit' : '✅ Confirm Debit'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {adminPoolAction && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(10, 29, 83, 0.4)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
              padding: '20px'
            }}
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              style={{
                background: '#fff',
                borderRadius: '16px',
                padding: '24px 28px',
                width: '100%',
                maxWidth: '440px',
                boxShadow: '0 20px 50px rgba(10, 29, 83, 0.15)',
                border: '1px solid #cbd5e1'
              }}
            >
              <h3 style={{ margin: '0 0 6px', fontSize: '18px', fontWeight: '900', color: adminPoolAction === 'deposit' ? '#046a38' : '#e31b23' }}>
                {adminPoolAction === 'deposit' ? '📥 Deposit Admin Wallet Funds' : '📤 Withdraw Admin Wallet Funds'}
              </h3>
              <p style={{ margin: '0 0 20px', fontSize: '13px', color: '#475569', fontWeight: '500' }}>
                {adminPoolAction === 'deposit' ? 'Add virtual funds to' : 'Withdraw virtual funds from'} the distributor central wallet pool.
                Current balance: <strong style={{ color: '#0a1d53' }}>{fmt(adminWalletBalance)}</strong>
              </p>

              {error && (
                <div style={{ padding: '10px 14px', background: '#fef2f2', borderRadius: '8px', color: '#e31b23', fontSize: '13px', marginBottom: '14px', border: '1px solid #fecaca', fontWeight: '700' }}>
                  ⚠️ {error}
                </div>
              )}

              <form onSubmit={handleAdminPoolSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#0a1d53', marginBottom: '6px' }}>Amount (INR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={adminPoolForm.amount}
                    onChange={e => setAdminPoolForm(prev => ({ ...prev, amount: e.target.value }))}
                    required
                    placeholder="0.00"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', fontWeight: '700', color: '#0a1d53', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#0a1d53', marginBottom: '6px' }}>Authorization Note / Reason *</label>
                  <input
                    type="text"
                    value={adminPoolForm.reason}
                    onChange={e => setAdminPoolForm(prev => ({ ...prev, reason: e.target.value }))}
                    required
                    placeholder="e.g. Capital injection, bank settlement, audit correction"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box', color: '#0a1d53', fontWeight: '600', outline: 'none' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                  <button type="button" onClick={() => { setAdminPoolAction(null); setError('') }} style={{ padding: '9px 18px', borderRadius: '8px', background: '#f1f5f9', border: 'none', color: '#475569', fontWeight: '700', cursor: 'pointer', fontSize: '13px' }}>Cancel</button>
                  <button
                    type="submit"
                    disabled={adminPoolSubmitting}
                    style={{
                      padding: '9px 20px',
                      borderRadius: '8px',
                      background: adminPoolAction === 'deposit' ? '#046a38' : '#e31b23',
                      color: '#fff',
                      border: 'none',
                      fontWeight: '800',
                      cursor: adminPoolSubmitting ? 'not-allowed' : 'pointer',
                      fontSize: '13px',
                      opacity: adminPoolSubmitting ? 0.7 : 1,
                      boxShadow: adminPoolAction === 'deposit' ? '0 4px 10px rgba(4, 106, 56, 0.2)' : '0 4px 10px rgba(227, 27, 35, 0.2)'
                    }}
                  >
                    {adminPoolSubmitting ? 'Processing...' : adminPoolAction === 'deposit' ? '📥 Confirm Deposit' : '📤 Confirm Withdrawal'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
