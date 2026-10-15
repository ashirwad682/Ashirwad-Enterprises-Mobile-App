import React, { useState, useEffect } from 'react'
import {
  adminInitiateRefund,
  fetchAdminRefundsHistory,
  adminUpdateRefundStatus
} from '../../api/client'
// Note: adminInitiateRefund now accepts { order_id, amount, remarks, destination }
import { motion, AnimatePresence } from 'framer-motion'

const API_BASE = import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

const parseUtcDate = (dateStr) => {
  if (!dateStr) return null
  if (dateStr instanceof Date) return dateStr
  const str = String(dateStr)
  if (str.includes('Z') || str.includes('z') || /[-+]\d{2}:?\d{2}$/.test(str)) {
    return new Date(str)
  }
  const formatted = str.replace(' ', 'T')
  return new Date(formatted + 'Z')
}

const getExpectedDeliveryText = (order) => {
  const isPickup = order.pickup_order === true || order.shipping_method === 'pickup_drive'
  const isExpress = order.shipping_method === 'express'
  const createdAt = order.created_at ? new Date(order.created_at) : new Date()

  if (isPickup) {
    if (order.pickup_available_from) {
      const fromDate = new Date(order.pickup_available_from)
      return `${fromDate.toLocaleDateString()} (Scheduled Pickup)`
    }
    const nextDay = new Date(createdAt)
    nextDay.setDate(nextDay.getDate() + 1)
    return `${nextDay.toLocaleDateString()} (Expected Pickup)`
  }

  if (isExpress) {
    const sameDay = createdAt.getHours() < 12
    const deliveryDate = new Date(createdAt)
    deliveryDate.setDate(deliveryDate.getDate() + (sameDay ? 0 : 1))
    return `${deliveryDate.toLocaleDateString()} (Expected Express)`
  }

  const deliveryDate = new Date(createdAt)
  deliveryDate.setDate(deliveryDate.getDate() + 5)
  return `${deliveryDate.toLocaleDateString()} (Expected Standard)`
}

export default function RefundManagementTab({ adminKey, managerMode = false }) {
  const [activeSubTab, setActiveSubTab] = useState('orders') // 'orders' | 'history'

  // Common UI states
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Orders State (for refund initiation selection)
  const [orders, setOrders] = useState([])
  const [loadingOrders, setLoadingOrders] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [expandedOrderId, setExpandedOrderId] = useState(null)

  // Refund Form State
  const [refundForm, setRefundForm] = useState({
    amount: '',
    remarks: '',
    destination: managerMode ? 'bank' : 'wallet'  // 'wallet' | 'bank'
  })
  const [initiating, setInitiating] = useState(false)
  const [summaryReviewed, setSummaryReviewed] = useState(false)

  // History State
  const [history, setHistory] = useState([])
  const [codRefundConfirmed, setCodRefundConfirmed] = useState(false)
  const [codAuthKey, setCodAuthKey] = useState('')
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [historyFilter, setHistoryFilter] = useState('all') // 'all' | 'pending' | 'processing' | 'completed' | 'failed'
  const [activeHistoryAction, setActiveHistoryAction] = useState(null) // { refund, action: 'complete' | 'fail' | 'processing' }
  const [actionForm, setActionForm] = useState({ transaction_id: '', remarks: '' })

  // Journey timeline states
  const [journeyOrder, setJourneyOrder] = useState(null)
  const [journeyLoading, setJourneyLoading] = useState(false)
  const [journeySearchId, setJourneySearchId] = useState('')
  const [showJourneyModal, setShowJourneyModal] = useState(false)

  const fetchOrderJourney = async (orderId) => {
    try {
      const cleanId = String(orderId || '').trim()
      if (!cleanId) return
      setJourneyLoading(true)
      setError('')
      
      const res = await fetch(`${API_BASE}/api/delivery/track/${cleanId}`)
      if (!res.ok) {
        throw new Error('Order not found or invalid Order ID format.')
      }
      const data = await res.json()
      if (data.success) {
        setJourneyOrder(data)
        setShowJourneyModal(true)
      } else {
        throw new Error('Failed to load tracking data')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setJourneyLoading(false)
    }
  }

  // Bank Accounts mapping
  const [bankAccounts, setBankAccounts] = useState([])

  useEffect(() => {
    loadBankAccounts()
    loadHistory()
    if (activeSubTab === 'orders') {
      loadOrders()
    } else if (activeSubTab === 'history') {
      loadHistory()
    }
  }, [activeSubTab])

  useEffect(() => {
    setCodRefundConfirmed(false)
    setCodAuthKey('')
  }, [selectedOrder])

  const loadBankAccounts = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/admin/bank-accounts`, {
        headers: { 'x-admin-api-key': adminKey }
      })
      if (res.ok) {
        const data = await res.json()
        setBankAccounts(data || [])
      }
    } catch (err) {
      console.error('Failed to load bank accounts', err)
    }
  }

  const loadOrders = async () => {
    try {
      setLoadingOrders(true)
      setError('')
      const res = await fetch(`${API_BASE}/api/admin/orders`, {
        headers: { 'x-admin-api-key': adminKey }
      })
      if (!res.ok) throw new Error('Failed to fetch orders list')
      const data = await res.json()
      setOrders(data || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingOrders(false)
    }
  }

  const loadHistory = async () => {
    try {
      setLoadingHistory(true)
      setError('')
      const data = await fetchAdminRefundsHistory(adminKey)
      setHistory(data || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingHistory(false)
    }
  }

  // Get Approved Bank for customer (user)
  const getUserApprovedBank = (userId) => {
    return bankAccounts.find(account => account.user_id === userId && account.approval_status === 'approved')
  }

  // Handle Initiate Refund
  const handleInitiateRefundSubmit = async (e) => {
    e.preventDefault()

    const activeRefund = history.find(r => r.order_id === selectedOrder.id && r.payment_status !== 'failed')
    if (activeRefund) {
      setError(`A refund is already active for this order (Status: ${activeRefund.payment_status}).`)
      return
    }

    try {
      setInitiating(true)
      setError('')
      setSuccess('')

      const { destination } = refundForm

      // Only require bank account for bank destination
      if (destination === 'bank') {
        const approvedBank = getUserApprovedBank(selectedOrder.user_id)
        if (!approvedBank) {
          throw new Error('This customer does not have an Admin-approved bank account. Choose Wallet as destination or approve a bank account first.')
        }
      }

      const refundAmount = parseFloat(refundForm.amount)
      if (isNaN(refundAmount) || refundAmount <= 0) {
        throw new Error('Please enter a valid positive refund amount.')
      }

      if (refundAmount > parseFloat(selectedOrder.total_amount)) {
        throw new Error(`Refund amount cannot exceed order total amount of ${formatCurrency(selectedOrder.total_amount)}.`)
      }

      const result = await adminInitiateRefund(adminKey, {
        order_id: selectedOrder.id,
        amount: refundAmount,
        remarks: refundForm.remarks,
        destination
      })

      const destLabel = destination === 'wallet' ? '✅ instantly credited to Wallet' : '⏳ queued for Bank Transfer'
      setSuccess(`Refund of ${formatCurrency(refundAmount)} ${destLabel}. Order: ${selectedOrder.id.slice(0, 8).toUpperCase()}`)
      setSelectedOrder(null)
      setRefundForm({ amount: '', remarks: '', destination: managerMode ? 'bank' : 'wallet' })
      setActiveSubTab('history')
    } catch (err) {
      setError(err.message)
    } finally {
      setInitiating(false)
    }
  }

  // Handle History Update
  const handleHistoryActionSubmit = async (e) => {
    e.preventDefault()
    try {
      setError('')
      setSuccess('')
      const { refund, action } = activeHistoryAction
      let status = 'pending'
      if (action === 'processing') status = 'processing'
      else if (action === 'complete') status = 'completed'
      else if (action === 'fail') status = 'failed'

      await adminUpdateRefundStatus(
        adminKey,
        refund.id,
        status,
        actionForm.transaction_id,
        actionForm.remarks
      )

      setSuccess(`Refund payout status updated successfully`)
      setActiveHistoryAction(null)
      setActionForm({ transaction_id: '', remarks: '' })
      loadHistory()
    } catch (err) {
      setError(err.message)
    }
  }

  // Filter orders by search query
  const filteredOrders = orders.filter(order => {
    if (!searchQuery) return true
    const query = searchQuery.toLowerCase().trim()
    return (
      String(order.id).toLowerCase().includes(query) ||
      String(order.email || order.user?.email || '').toLowerCase().includes(query) ||
      String(order.full_name || order.user?.full_name || '').toLowerCase().includes(query) ||
      String(order.transaction_id || '').toLowerCase().includes(query)
    )
  })

  const filteredHistory = history.filter(row => {
    if (historyFilter === 'all') return true
    return row.payment_status === historyFilter
  })

  // Format currency
  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(val || 0)
  }

  // Mask Account Number
  const maskAccountNumber = (accountNumber) => {
    if (!accountNumber) return 'N/A'
    const clean = String(accountNumber).trim()
    if (clean.length < 4) return clean
    return 'XXXX-XXXX-' + clean.slice(-4)
  }

  return (
    <div className="refund-container" style={{ fontFamily: 'Inter, system-ui, sans-serif', color: '#1f2937', padding: '24px', background: '#f9fafb', borderRadius: '16px', minHeight: '80vh' }}>
      <style>{`
        @media (max-width: 768px) {
          .refund-container {
            padding: 12px !important;
            border-radius: 8px !important;
          }
          .refund-header {
            flex-direction: column;
            align-items: stretch !important;
            gap: 12px !important;
          }
          .refund-header-tabs {
            width: 100%;
            justify-content: stretch;
          }
          .refund-header-tabs button {
            flex: 1;
            text-align: center;
            padding: 8px 8px !important;
            font-size: 13px !important;
          }
          .refund-ledger-header {
            flex-direction: column;
            align-items: stretch !important;
            gap: 12px !important;
          }
          .refund-ledger-filters {
            width: 100%;
            overflow-x: auto;
            white-space: nowrap;
            padding-bottom: 4px;
          }
          .refund-ledger-filters button {
            flex: 1;
            min-width: 70px;
          }
        }
      `}</style>

      {/* Header */}
      <div className="refund-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px', borderBottom: '1px solid #e5e7eb', paddingBottom: 16 }}>
        <div>
          <h2 style={{ fontSize: '28px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
            User Refund Management
          </h2>
          <p style={{ color: '#6b7280', fontSize: '14px', marginTop: '4px', margin: 0 }}>
            Initiate order refunds to verified user bank accounts and track settlement history.
          </p>
        </div>

        {/* Quick Nav + Tab Controls Stack */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
          {/* Quick Nav Bar */}
          {!managerMode && (
            <div style={{ display: 'flex', gap: 8, background: '#f1f5f9', padding: 4, borderRadius: 8, border: '1px solid #e2e8f0' }}>
              <button onClick={() => window.dispatchEvent(new CustomEvent('admin-change-tab', { detail: 'transactions-revenue' }))}
                style={{ padding: '6px 12px', background: 'transparent', color: '#475569', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 6 }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.color = '#0f172a' }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#475569' }}>
                📊 Revenue
              </button>
              <button onClick={() => window.dispatchEvent(new CustomEvent('admin-change-tab', { detail: 'wallet-management' }))}
                style={{ padding: '6px 12px', background: 'transparent', color: '#475569', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 6 }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.color = '#0f172a' }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#475569' }}>
                👛 Wallet Mgmt
              </button>
              <button style={{ padding: '6px 12px', background: '#fff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'default', display: 'flex', alignItems: 'center', gap: 6 }}>
                🔄 Refunds
              </button>
            </div>
          )}

          {/* Tab Controls */}
          <div className="refund-header-tabs" style={{ display: 'flex', background: '#f3f4f6', padding: '4px', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
          {[
            { id: 'orders', label: '🔍 Orders Lookup', icon: '🔍' },
            { id: 'history', label: '🔄 Refund Logs', icon: '🔄' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveSubTab(tab.id)
                setError('')
                setSuccess('')
                setSelectedOrder(null)
              }}
              style={{
                padding: '8px 16px',
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: '600',
                border: 'none',
                cursor: 'pointer',
                background: activeSubTab === tab.id ? '#ffffff' : 'transparent',
                color: activeSubTab === tab.id ? '#1e3a8a' : '#4b5563',
                boxShadow: activeSubTab === tab.id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.2s'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
    </div>

      {/* Messages */}
      {error && (
        <div style={{ padding: '12px 16px', background: '#fee2e2', color: '#b91c1c', borderRadius: '8px', marginBottom: '20px', fontSize: '14px', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '8px', border: '1px solid #fca5a5' }}>
          <span>⚠️</span> {error}
        </div>
      )}
      {success && (
        <div style={{ padding: '12px 16px', background: '#dcfce7', color: '#15803d', borderRadius: '8px', marginBottom: '20px', fontSize: '14px', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '8px', border: '1px solid #86efac' }}>
          <span>✅</span> {success}
        </div>
      )}

      {/* Tab Contents */}
      <AnimatePresence mode="wait">
        {activeSubTab === 'orders' && (
          <motion.div key="orders" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '24px' }}>
              
              {/* Search Bar */}
              <div style={{ background: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #f3f4f6', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <span style={{ fontSize: '18px' }}>🔍</span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by Order ID, Customer Name, Email, or Transaction ID..."
                    style={{ flex: 1, padding: '10px 14px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '14px', outline: 'none' }}
                  />
                </div>
              </div>

              {/* Order Grid */}
              <div style={{ background: '#ffffff', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)', border: '1px solid #f3f4f6', overflow: 'hidden' }}>
                <div style={{ padding: '20px', borderBottom: '1px solid #f3f4f6' }}>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#111827' }}>Select Order to Initiate Refund</h3>
                </div>

                {loadingOrders ? (
                  <div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>Loading orders...</div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', minWidth: '950px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                      <thead>
                        <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#374151' }}>
                          <th style={{ padding: '12px 20px', fontWeight: '600' }}>Order ID</th>
                          <th style={{ padding: '12px 20px', fontWeight: '600' }}>Customer</th>
                          <th style={{ padding: '12px 20px', fontWeight: '600' }}>Date</th>
                          <th style={{ padding: '12px 20px', fontWeight: '600' }}>Payment Mode</th>
                          <th style={{ padding: '12px 20px', fontWeight: '600' }}>Total Amount</th>
                          <th style={{ padding: '12px 20px', fontWeight: '600' }}>Status</th>
                          <th style={{ padding: '12px 20px', fontWeight: '600' }}>Approved Bank</th>
                          <th style={{ padding: '12px 20px', fontWeight: '600', textTransform: 'uppercase', fontSize: '11px', letterSpacing: '1px', textAlign: 'center' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredOrders.slice(0, 20).map(order => {
                          const approvedBank = getUserApprovedBank(order.user_id)
                          const isExpanded = expandedOrderId === order.id
                          return (
                            <React.Fragment key={order.id}>
                              <tr style={{ borderBottom: '1px solid #f3f4f6', background: isExpanded ? '#f8fafc' : 'transparent' }}>
                                <td style={{ padding: '16px 20px' }}>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      cursor: 'pointer',
                                      padding: 0,
                                      textAlign: 'left',
                                      color: '#0b5fff',
                                      textDecoration: 'underline',
                                      fontWeight: '700',
                                      fontFamily: 'monospace',
                                      fontSize: '13px'
                                    }}
                                    title="Click to view details"
                                  >
                                    #{order.id.slice(0, 8)}
                                  </button>
                                </td>
                                <td style={{ padding: '16px 20px' }}>
                                  <div style={{ fontWeight: '600' }}>{order.users?.full_name || order.full_name || 'N/A'}</div>
                                  <div style={{ fontSize: '11px', color: '#6b7280' }}>{order.users?.email || order.email || 'N/A'}</div>
                                </td>
                                <td style={{ padding: '16px 20px', whiteSpace: 'nowrap' }}>
                                  {order.created_at ? (() => {
                                    const d = parseUtcDate(order.created_at)
                                    return d ? d.toLocaleDateString() : 'N/A'
                                  })() : 'N/A'}
                                </td>
                                <td style={{ padding: '16px 20px', fontWeight: '600', color: '#4b5563' }}>
                                  {order.payment_method || 'COD'}
                                </td>
                                <td style={{ padding: '16px 20px', fontWeight: '700', color: '#1f2937' }}>
                                  {formatCurrency(order.total_amount)}
                                </td>
                                <td style={{ padding: '16px 20px' }}>
                                  <span style={{
                                    background: order.status === 'Delivered' ? '#dcfce7' : (order.status === 'Cancelled' ? '#fee2e2' : '#fef3c7'),
                                    color: order.status === 'Delivered' ? '#166534' : (order.status === 'Cancelled' ? '#991b1b' : '#92400e'),
                                    padding: '4px 8px',
                                    borderRadius: '999px',
                                    fontSize: '11px',
                                    fontWeight: '700'
                                  }}>
                                    {order.status}
                                  </span>
                                </td>
                                <td style={{ padding: '16px 20px' }}>
                                  {approvedBank ? (
                                    <div style={{ color: '#16a34a', fontSize: '12px' }}>
                                      ✓ {approvedBank.bank_name} ({maskAccountNumber(approvedBank.account_number)})
                                    </div>
                                  ) : (
                                    <span style={{ color: '#d97706', fontSize: '12px', fontWeight: '600' }}>
                                      ⚠️ No Approved Bank
                                    </span>
                                  )}
                                </td>
                                <td style={{ padding: '16px 20px', textAlign: 'center' }}>
                                  {(() => {
                                    const activeRefund = history.find(r => r.order_id === order.id && r.payment_status !== 'failed')
                                    if (activeRefund) {
                                      return (
                                        <span style={{
                                          background: '#e0f2fe',
                                          color: '#0369a1',
                                          padding: '6px 12px',
                                          borderRadius: '6px',
                                          fontSize: '11px',
                                          fontWeight: '700',
                                          border: '1px solid rgba(3, 105, 161, 0.15)',
                                          display: 'inline-block',
                                          whiteSpace: 'nowrap'
                                        }}>
                                          Active Refund ({activeRefund.payment_status})
                                        </span>
                                      )
                                    }
                                    const isAllowedStatus = ['delivered', 'cancelled'].includes(String(order.status || '').toLowerCase()) || ['delivered', 'cancelled'].includes(String(order.delivery_status || '').toLowerCase())
                                    const isPrepaid = String(order.payment_method || '').toLowerCase() === 'prepaid'
                                    const isRefundEnabled = isAllowedStatus && isPrepaid

                                    let buttonTitle = 'Initiate Refund'
                                    if (!isAllowedStatus) {
                                      buttonTitle = 'Refund is only available for Delivered or Cancelled orders'
                                    } else if (!isPrepaid) {
                                      buttonTitle = 'Refund is only available for Prepaid orders. COD orders cannot be refunded.'
                                    }

                                    return (
                                      <button
                                        disabled={!isRefundEnabled}
                                        onClick={() => {
                                          setSelectedOrder(order)
                                          setSummaryReviewed(false)
                                          setRefundForm({ amount: order.total_amount, remarks: '', destination: managerMode ? 'bank' : 'wallet' })
                                        }}
                                        style={{
                                          background: isRefundEnabled ? '#ef4444' : '#d1d5db',
                                          color: isRefundEnabled ? '#ffffff' : '#9ca3af',
                                          border: 'none',
                                          padding: '6px 12px',
                                          borderRadius: '6px',
                                          fontSize: '13px',
                                          cursor: isRefundEnabled ? 'pointer' : 'not-allowed',
                                          fontWeight: '600'
                                        }}
                                        title={buttonTitle}
                                      >
                                        🔄 Refund
                                      </button>
                                    )
                                  })()}
                                </td>
                              </tr>

                              {isExpanded && (
                                <tr style={{ background: '#f8fafc' }}>
                                  <td colSpan="8" style={{ padding: '20px 24px', borderBottom: '1px solid #e5e7eb' }}>
                                    <div style={{ display: 'grid', gap: 16, fontSize: '13px', color: '#374151', textAlign: 'left' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e5e7eb', paddingBottom: 8, flexWrap: 'wrap', gap: '8px' }}>
                                        <strong style={{ fontSize: '14px', color: '#111827' }}>📋 Order Detail Summary</strong>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                          <button
                                            type="button"
                                            onClick={() => fetchOrderJourney(order.id)}
                                            style={{
                                              background: '#3b82f6',
                                              color: '#ffffff',
                                              border: 'none',
                                              padding: '4px 8px',
                                              borderRadius: '4px',
                                              fontSize: '11px',
                                              cursor: 'pointer',
                                              fontWeight: '700',
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '4px'
                                            }}
                                          >
                                            🔍 Trace Journey
                                          </button>
                                          <span style={{ fontSize: '11px', background: '#e2e8f0', color: '#475569', padding: '2px 8px', borderRadius: 4, fontWeight: '700', fontFamily: 'monospace' }}>
                                            ID: {order.id}
                                          </span>
                                        </div>
                                      </div>

                                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
                                        <div>
                                          <div style={{ color: '#6b7280', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 }}>Delivery Type</div>
                                          <div style={{ fontWeight: '700', color: '#ff671f', fontSize: '13px' }}>
                                            {order.pickup_order === true || order.shipping_method === 'pickup_drive' ? (
                                              <span>🏪 Pickup & Drive</span>
                                            ) : order.shipping_method === 'express' ? (
                                              <span>⚡ Express Delivery</span>
                                            ) : (
                                              <span>📦 Standard Delivery</span>
                                            )}
                                          </div>
                                        </div>
                                        <div>
                                          <div style={{ color: '#6b7280', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 }}>Order Placed</div>
                                          <div style={{ fontWeight: '600' }}>
                                            {(() => {
                                              const d = parseUtcDate(order.created_at)
                                              return d ? d.toLocaleString() : 'N/A'
                                            })()}
                                          </div>
                                        </div>
                                        <div>
                                          <div style={{ color: '#6b7280', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 }}>Assign Date & Time</div>
                                          <div style={{ fontWeight: '600' }}>
                                            {order.assigned_at ? (
                                              (() => {
                                                const d = parseUtcDate(order.assigned_at)
                                                return d ? d.toLocaleString() : 'N/A'
                                              })()
                                            ) : order.delivery_partner_id ? (
                                              <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>Time not recorded</span>
                                            ) : (
                                              <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>Not assigned yet</span>
                                            )}
                                          </div>
                                        </div>
                                        <div>
                                          <div style={{ color: '#6b7280', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 }}>Delivered / Completed</div>
                                          <div style={{ fontWeight: '600' }}>
                                            {order.delivered_at ? (
                                              (() => {
                                                const d = parseUtcDate(order.delivered_at)
                                                return d ? d.toLocaleString() : 'N/A'
                                              })()
                                            ) : order.status === 'Delivered' || order.delivery_status === 'delivered' ? (
                                              (() => {
                                                const d = parseUtcDate(order.updated_at || order.created_at)
                                                return d ? d.toLocaleString() : 'N/A'
                                              })()
                                            ) : (
                                              <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>Not delivered yet</span>
                                            )}
                                          </div>
                                        </div>
                                        <div>
                                          <div style={{ color: '#6b7280', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 }}>Expected Date</div>
                                          <div style={{ fontWeight: '600', color: '#111827' }}>
                                            {getExpectedDeliveryText(order)}
                                          </div>
                                        </div>
                                      </div>

                                      <div>
                                        <div style={{ color: '#6b7280', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>Ordered Products ({Array.isArray(order.items) ? order.items.length : 0})</div>
                                        <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 8, overflowX: 'auto' }}>
                                          <table style={{ width: '100%', minWidth: '500px', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                                            <thead>
                                              <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                                                <th style={{ padding: '8px 12px', fontWeight: '600' }}>Product</th>
                                                <th style={{ padding: '8px 12px', fontWeight: '600', textAlign: 'center' }}>Quantity</th>
                                                <th style={{ padding: '8px 12px', fontWeight: '600', textAlign: 'right' }}>Price</th>
                                                <th style={{ padding: '8px 12px', fontWeight: '600', textAlign: 'right' }}>Subtotal</th>
                                              </tr>
                                            </thead>
                                            <tbody>
                                              {(Array.isArray(order.items) ? order.items : []).map((item, idx) => {
                                                const qty = item.quantity || 1
                                                const price = item.price || item.unit_price || 0
                                                return (
                                                  <tr key={idx} style={{ borderBottom: idx === (order.items.length - 1) ? 'none' : '1px solid #f3f4f6' }}>
                                                    <td style={{ padding: '8px 12px', fontWeight: '600', color: '#111827' }}>
                                                      {item.name || item.product_name || `Product ID ${item.product_id}`}
                                                    </td>
                                                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>{qty}</td>
                                                    <td style={{ padding: '8px 12px', textAlign: 'right' }}>{formatCurrency(price)}</td>
                                                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: '700' }}>{formatCurrency(qty * price)}</td>
                                                  </tr>
                                                )
                                              })}
                                              {(Array.isArray(order.items) ? order.items : []).length === 0 && (
                                                <tr>
                                                  <td colSpan="4" style={{ padding: '12px', textAlign: 'center', color: '#9ca3af' }}>No item details available.</td>
                                                </tr>
                                              )}
                                            </tbody>
                                          </table>
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          )
                        })}
                        {filteredOrders.length === 0 && (
                          <tr>
                            <td colSpan="8" style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>No matching orders found.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {activeSubTab === 'history' && (
          <motion.div key="history" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {/* Trace Order Journey Input Box */}
            <div style={{ background: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #f3f4f6', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)', marginBottom: '20px' }}>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '260px' }}>
                  <div style={{ fontSize: '12px', fontWeight: '750', color: '#4b5563', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>🔍 Trace Order History Journey</div>
                  <input
                    type="text"
                    value={journeySearchId}
                    onChange={(e) => setJourneySearchId(e.target.value)}
                    placeholder="Paste Full Order ID here to inspect milestones (e.g. 6f3e5285-c80b-453c-b3c6-6b25a8060d08)..."
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px', outline: 'none' }}
                  />
                </div>
                <button
                  onClick={() => fetchOrderJourney(journeySearchId)}
                  disabled={journeyLoading || !journeySearchId.trim()}
                  style={{
                    padding: '10px 20px',
                    background: journeySearchId.trim() ? '#1e3a8a' : '#d1d5db',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: journeySearchId.trim() ? 'pointer' : 'not-allowed',
                    height: '40px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: '130px'
                  }}
                >
                  {journeyLoading ? 'Tracing...' : '🚀 Trace Journey'}
                </button>
              </div>
            </div>

            <div style={{ background: '#ffffff', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)', border: '1px solid #f3f4f6', overflow: 'hidden' }}>
              <div className="refund-ledger-header" style={{ padding: '20px', borderBottom: '1px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#111827' }}>Refund Settlement Ledger</h3>
                
                {/* Filter */}
                <div className="refund-ledger-filters" style={{ display: 'flex', gap: '8px', background: '#f3f4f6', padding: '2px', borderRadius: '6px' }}>
                  {['all', 'pending', 'processing', 'completed', 'failed'].map(f => (
                    <button
                      key={f}
                      onClick={() => setHistoryFilter(f)}
                      style={{
                        padding: '6px 12px',
                        border: 'none',
                        borderRadius: '4px',
                        fontSize: '12px',
                        fontWeight: '600',
                        textTransform: 'capitalize',
                        cursor: 'pointer',
                        background: historyFilter === f ? '#ffffff' : 'transparent',
                        color: historyFilter === f ? '#1f2937' : '#4b5563',
                        boxShadow: historyFilter === f ? '0 1px 2px rgba(0,0,0,0.05)' : 'none'
                      }}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {loadingHistory ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>Loading refund logs...</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', minWidth: '1100px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#374151' }}>
                        <th style={{ padding: '12px 20px', fontWeight: '600' }}>Customer</th>
                        <th style={{ padding: '12px 20px', fontWeight: '600' }}>Order ID</th>
                        <th style={{ padding: '12px 20px', fontWeight: '600' }}>Refund Date</th>
                        <th style={{ padding: '12px 20px', fontWeight: '600' }}>Refunded Amount</th>
                        <th style={{ padding: '12px 20px', fontWeight: '600' }}>Destination</th>
                        <th style={{ padding: '12px 20px', fontWeight: '600' }}>Initiator</th>
                        <th style={{ padding: '12px 20px', fontWeight: '600' }}>Status</th>
                        <th style={{ padding: '12px 20px', fontWeight: '600' }}>Transaction Reference</th>
                        <th style={{ padding: '12px 20px', fontWeight: '600', textTransform: 'uppercase', fontSize: '11px', letterSpacing: '1px', textAlign: 'center' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHistory.map(row => {
                        const bank = row.bank_accounts
                        const statusColors = {
                          pending: { bg: '#fffbeb', text: '#d97706' },
                          processing: { bg: '#eff6ff', text: '#2563eb' },
                          completed: { bg: '#ecfdf5', text: '#059669' },
                          failed: { bg: '#fef2f2', text: '#dc2626' }
                        }
                        const colors = statusColors[row.payment_status] || { bg: '#f3f4f6', text: '#374151' }

                        return (
                          <tr key={row.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                            <td style={{ padding: '16px 20px', fontWeight: '600', color: '#111827' }}>
                              <div>{row.users?.full_name || 'N/A'}</div>
                              <div style={{ fontSize: '11px', color: '#6b7280', fontWeight: 'normal' }}>{row.users?.email || 'N/A'}</div>
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              {row.order_id ? (
                                <button
                                  type="button"
                                  onClick={() => fetchOrderJourney(row.order_id)}
                                  style={{
                                    background: 'transparent',
                                    border: 'none',
                                    cursor: 'pointer',
                                    padding: 0,
                                    textAlign: 'left',
                                    color: '#0b5fff',
                                    textDecoration: 'underline',
                                    fontWeight: '700',
                                    fontFamily: 'monospace',
                                    fontSize: '13px'
                                  }}
                                  title="Click to trace order journey"
                                >
                                  #{row.order_id.slice(0, 8)}...
                                </button>
                              ) : (
                                'N/A'
                              )}
                            </td>
                            <td style={{ padding: '16px 20px', whiteSpace: 'nowrap' }}>
                              {row.created_at ? (() => {
                                const d = parseUtcDate(row.created_at)
                                return d ? d.toLocaleDateString() : 'N/A'
                              })() : 'N/A'}
                            </td>
                            <td style={{ padding: '16px 20px', fontWeight: '700', color: '#b91c1c' }}>
                              {formatCurrency(row.amount)}
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              {row.destination === 'wallet' ? (
                                <div style={{ fontSize: '12px', fontWeight: '700', color: '#059669', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <span>💰 Wallet (Instant)</span>
                                </div>
                              ) : bank ? (
                                <div style={{ fontSize: '11px', color: '#4b5563' }}>
                                  <div><strong>{bank.bank_name}</strong></div>
                                  <div>Acc: {maskAccountNumber(bank.account_number)}</div>
                                  <div>IFSC: {bank.ifsc_code}</div>
                                </div>
                              ) : (
                                <span style={{ color: '#9ca3af' }}>Bank Transfer</span>
                              )}
                            </td>
                            <td style={{ padding: '16px 20px', fontWeight: '600', color: '#4b5563' }}>
                              {row.initiated_by || 'Admin'}
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <span style={{ display: 'inline-block', padding: '4px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', background: colors.bg, color: colors.text }}>
                                {row.payment_status}
                              </span>
                            </td>
                            <td style={{ padding: '16px 20px', maxWidth: '180px', wordBreak: 'break-all' }}>
                              {row.transaction_id ? (
                                <div style={{ fontSize: '11px' }}>
                                  <div><strong>Ref:</strong> {row.transaction_id}</div>
                                  <div style={{ color: '#9ca3af' }}>Date: {row.payment_date ? (() => {
                                    const d = parseUtcDate(row.payment_date)
                                    return d ? d.toLocaleDateString() : 'N/A'
                                  })() : 'N/A'}</div>
                                </div>
                              ) : (
                                <span style={{ color: '#9ca3af', fontSize: '11px' }}>No reference</span>
                              )}
                              {row.remarks && <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '4px', fontStyle: 'italic' }}>"{row.remarks}"</div>}
                            </td>
                            <td style={{ padding: '16px 20px', textAlign: 'center' }}>
                              {(() => {
                                const isRowCod = String(row.orders?.payment_method || '').toLowerCase() === 'cod'
                                if (isRowCod && managerMode) {
                                  if (row.payment_status === 'pending') {
                                    return (
                                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                                        <button
                                          onClick={() => {
                                            setActiveHistoryAction({ refund: row, action: 'processing' })
                                          }}
                                          style={{ background: '#3b82f6', color: '#ffffff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', fontWeight: '600' }}
                                        >
                                          ⏳ Process
                                        </button>
                                      </div>
                                    )
                                  } else if (row.payment_status === 'processing') {
                                    return (
                                      <span style={{
                                        background: '#fff7ed',
                                        color: '#ea580c',
                                        padding: '4px 8px',
                                        borderRadius: '6px',
                                        fontSize: '11px',
                                        fontWeight: '700',
                                        border: '1px solid rgba(234, 88, 12, 0.15)'
                                      }}>
                                        🔒 Admin Only (COD)
                                      </span>
                                    )
                                  }
                                }
                                if (row.payment_status === 'pending' || row.payment_status === 'processing') {
                                  return (
                                    <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                                      {row.payment_status === 'pending' && (
                                        <button
                                          onClick={() => {
                                            setActiveHistoryAction({ refund: row, action: 'processing' })
                                          }}
                                          style={{ background: '#3b82f6', color: '#ffffff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', fontWeight: '600' }}
                                        >
                                          ⏳ Process
                                        </button>
                                      )}
                                      <button
                                        onClick={() => {
                                          setActiveHistoryAction({ refund: row, action: 'complete' })
                                        }}
                                        style={{ background: '#10b981', color: '#ffffff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', fontWeight: '600' }}
                                      >
                                        ✓ Complete
                                      </button>
                                      <button
                                        onClick={() => {
                                          setActiveHistoryAction({ refund: row, action: 'fail' })
                                        }}
                                        style={{ background: '#ef4444', color: '#ffffff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', fontWeight: '600' }}
                                      >
                                        ✗ Fail
                                      </button>
                                    </div>
                                  )
                                }
                                return (
                                  <span style={{ color: '#9ca3af', fontSize: '11px' }}>Locked</span>
                                )
                              })()}
                            </td>
                          </tr>
                        )
                      })}
                      {filteredHistory.length === 0 && (
                        <tr>
                          <td colSpan="8" style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>No refunds in history matching selection.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {selectedOrder && (
        <div onClick={() => setSelectedOrder(null)} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#ffffff', padding: '24px', borderRadius: '12px', width: '90%', maxWidth: '650px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
            <h4 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: '700', color: '#111827' }}>
              Setup Order Refund
            </h4>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#6b7280' }}>
              Order ID: <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{selectedOrder.id}</span>
            </p>

            <form onSubmit={handleInitiateRefundSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              
              {/* Detailed Order Summary to Verify inside Modal */}
              <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '6px', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    📋 Order Summary to Verify
                  </span>
                  <button
                    type="button"
                    onClick={() => fetchOrderJourney(selectedOrder.id)}
                    style={{
                      background: '#3b82f6',
                      color: '#ffffff',
                      border: 'none',
                      padding: '4px 8px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      fontWeight: '700',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    🔍 Trace Journey
                  </button>
                </div>
                
                {/* Milestones grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', textAlign: 'left' }}>
                  <div>
                    <div style={{ color: '#6b7280', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 2 }}>Delivery Type</div>
                    <div style={{ fontWeight: '700', color: '#ff671f' }}>
                      {selectedOrder.pickup_order ? '🏪 Warehouse Pickup' : selectedOrder.shipping_method === 'express' ? '⚡ Express Delivery' : '📦 Standard Delivery'}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#6b7280', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 2 }}>Order Placed</div>
                    <div style={{ fontWeight: '600' }}>
                      {(() => {
                        const d = parseUtcDate(selectedOrder.created_at)
                        return d ? d.toLocaleString() : 'N/A'
                      })()}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#6b7280', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 2 }}>Assign Date & Time</div>
                    <div style={{ fontWeight: '600' }}>
                      {selectedOrder.assigned_at ? (
                        (() => {
                          const d = parseUtcDate(selectedOrder.assigned_at)
                          return d ? d.toLocaleString() : 'N/A'
                        })()
                      ) : selectedOrder.delivery_partner_id ? (
                        <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>Time not recorded</span>
                      ) : (
                        <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>Not assigned yet</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#6b7280', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 2 }}>Delivered / Completed</div>
                    <div style={{ fontWeight: '600' }}>
                      {selectedOrder.delivered_at ? (
                        (() => {
                          const d = parseUtcDate(selectedOrder.delivered_at)
                          return d ? d.toLocaleString() : 'N/A'
                        })()
                      ) : selectedOrder.status === 'Delivered' || selectedOrder.delivery_status === 'delivered' ? (
                        (() => {
                          const d = parseUtcDate(selectedOrder.updated_at || selectedOrder.created_at)
                          return d ? d.toLocaleString() : 'N/A'
                        })()
                      ) : (
                        <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>Not delivered yet</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#6b7280', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 2 }}>Expected Date</div>
                    <div style={{ fontWeight: '600', color: '#111827' }}>
                      {getExpectedDeliveryText(selectedOrder)}
                    </div>
                  </div>
                </div>

                {/* Products Table */}
                <div style={{ marginTop: '6px', borderTop: '1px solid #e2e8f0', paddingTop: '8px', textAlign: 'left' }}>
                  <div style={{ color: '#6b7280', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 }}>Ordered Products ({Array.isArray(selectedOrder.items) ? selectedOrder.items.length : 0})</div>
                  <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 8, overflowX: 'auto' }}>
                    <table style={{ width: '100%', minWidth: '400px', borderCollapse: 'collapse', fontSize: '11px', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                          <th style={{ padding: '6px 10px', fontWeight: '600' }}>Product</th>
                          <th style={{ padding: '6px 10px', fontWeight: '600', textAlign: 'center' }}>Quantity</th>
                          <th style={{ padding: '6px 10px', fontWeight: '600', textAlign: 'right' }}>Price</th>
                          <th style={{ padding: '6px 10px', fontWeight: '600', textAlign: 'right' }}>Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Array.isArray(selectedOrder.items) && selectedOrder.items.map((item, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f3f4f6' }}>
                            <td style={{ padding: '8px 10px', fontWeight: '600', color: '#111827' }}>{item.product_name || 'Product'}</td>
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>{item.quantity}</td>
                            <td style={{ padding: '8px 10px', textAlign: 'right' }}>{formatCurrency(item.price)}</td>
                            <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '700', color: '#111827' }}>{formatCurrency(item.price * item.quantity)}</td>
                          </tr>
                        ))}
                        {(!selectedOrder.items || selectedOrder.items.length === 0) && (
                          <tr>
                            <td colSpan="4" style={{ padding: '10px', textAlign: 'center', color: '#9ca3af' }}>No item details available.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#4b5563' }}>Refund Amount (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  max={selectedOrder.total_amount}
                  value={refundForm.amount}
                  onChange={(e) => setRefundForm(prev => ({ ...prev, amount: e.target.value }))}
                  required
                  placeholder={`Max amount ${formatCurrency(selectedOrder.total_amount)}`}
                  style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '14px' }}
                />
                <span style={{ fontSize: '11px', color: '#6b7280' }}>Order Total Value: {formatCurrency(selectedOrder.total_amount)}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#4b5563' }}>Remarks / Refund Reason</label>
                <input
                  type="text"
                  value={refundForm.remarks}
                  onChange={(e) => setRefundForm(prev => ({ ...prev, remarks: e.target.value }))}
                  required
                  placeholder="e.g. Double payment / Order cancelled by customer"
                  style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '14px' }}
                />
              </div>

              {/* Refund Destination Selector */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#4b5563' }}>Refund Destination</label>
                <div style={{ display: 'flex', gap: '10px' }}>
                  {[
                    !managerMode && { value: 'wallet', label: '💰 Wallet (Instant)', desc: 'Instantly credited to user wallet' },
                    { value: 'bank', label: '🏦 Bank Transfer', desc: 'Queued for bank payout' }
                  ].filter(Boolean).map(opt => (
                    <div
                      key={opt.value}
                      onClick={() => setRefundForm(prev => ({ ...prev, destination: opt.value }))}
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: `2px solid ${refundForm.destination === opt.value ? '#f0641c' : '#d1d5db'}`,
                        background: refundForm.destination === opt.value ? '#fff1dd' : '#f9fafb',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      <div style={{ fontSize: '13px', fontWeight: '700', color: refundForm.destination === opt.value ? '#f0641c' : '#374151' }}>{opt.label}</div>
                      <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '2px' }}>{opt.desc}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Show bank details / warning for bank destination */}
              {refundForm.destination === 'bank' && (() => {
                const bank = getUserApprovedBank(selectedOrder.user_id)
                return (
                  <div style={{ padding: '12px', background: bank ? '#f0fdf4' : '#fef2f2', borderRadius: '8px', border: `1px solid ${bank ? '#dcfce7' : '#fee2e2'}`, fontSize: '12px' }}>
                    <div style={{ fontWeight: 'bold', color: bank ? '#166534' : '#991b1b', marginBottom: '4px' }}>
                      {bank ? 'Destination Account (Approved Bank):' : '⚠️ No approved bank account found'}
                    </div>
                    {bank ? (
                      <div style={{ color: '#14532d' }}>
                        <div><strong>Holder:</strong> {bank.account_holder_name}</div>
                        <div><strong>Bank:</strong> {bank.bank_name}</div>
                        <div><strong>Account:</strong> {maskAccountNumber(bank.account_number)}</div>
                        <div><strong>IFSC:</strong> {bank.ifsc_code}</div>
                      </div>
                    ) : (
                      <div style={{ color: '#b91c1c' }}>
                        This customer has no verified/approved bank account. Please switch to Wallet destination or approve a bank account first.
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* Wallet info when wallet is selected */}
              {refundForm.destination === 'wallet' && (
                <div style={{ padding: '10px 12px', background: '#f0fdf4', borderRadius: '8px', border: '1px solid #bbf7d0', fontSize: '12px', color: '#166534' }}>
                  ✅ The refund will be <strong>instantly credited</strong> to this customer's Wallet Balance. No bank account required.
                </div>
              )}

              {/* COD Order Override Checkbox */}
              {selectedOrder.payment_method?.toUpperCase() === 'COD' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', background: '#fffbeb', borderRadius: '8px', border: '1px solid #fde68a' }}>
                  <div style={{ fontSize: '12px', color: '#b45309', fontWeight: '700' }}>
                    ⚠️ COD Refund Confirmation
                  </div>
                  <div style={{ fontSize: '11px', color: '#78350f', lineHeight: '1.4' }}>
                    Refunds are not standard for Cash on Delivery. To proceed, please confirm that you have verified this cash payment manually, enter the Admin Key, and check the confirmation box.
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                    <label style={{ fontSize: '11px', fontWeight: '700', color: '#78350f' }}>Admin Authorization Key</label>
                    <input
                      type="password"
                      placeholder="Enter Authorization Key"
                      value={codAuthKey}
                      onChange={(e) => setCodAuthKey(e.target.value)}
                      style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px' }}
                    />
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#78350f', cursor: codAuthKey === 'ASHI2005' ? 'pointer' : 'not-allowed', marginTop: '6px', fontWeight: '600', opacity: codAuthKey === 'ASHI2005' ? 1 : 0.6 }}>
                    <input 
                      type="checkbox" 
                      checked={codRefundConfirmed} 
                      onChange={(e) => setCodRefundConfirmed(e.target.checked)}
                      disabled={codAuthKey !== 'ASHI2005'}
                    />
                    I explicitly wish to initiate this COD refund.
                  </label>
                </div>
              )}

              {/* Review Confirmation Checkbox */}
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginTop: '6px' }}>
                <input
                  type="checkbox"
                  id="confirm-summary-review"
                  checked={summaryReviewed}
                  onChange={(e) => setSummaryReviewed(e.target.checked)}
                  style={{ marginTop: '3px', cursor: 'pointer' }}
                />
                <label htmlFor="confirm-summary-review" style={{ fontSize: '12px', color: '#374151', cursor: 'pointer', lineHeight: '1.4', fontWeight: '750' }}>
                  I have verified the order details summary and confirm that this refund request is correct.
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  style={{ background: '#f3f4f6', border: 'none', padding: '8px 16px', borderRadius: '6px', color: '#4b5563', cursor: 'pointer', fontWeight: '600' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={initiating || !summaryReviewed || (refundForm.destination === 'bank' && !getUserApprovedBank(selectedOrder.user_id)) || (selectedOrder.payment_method?.toUpperCase() === 'COD' && (!codRefundConfirmed || codAuthKey !== 'ASHI2005'))}
                  style={{
                    background: (initiating || !summaryReviewed || (refundForm.destination === 'bank' && !getUserApprovedBank(selectedOrder.user_id)) || (selectedOrder.payment_method?.toUpperCase() === 'COD' && (!codRefundConfirmed || codAuthKey !== 'ASHI2005'))) ? '#9ca3af' : '#1e3a8a',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    cursor: (initiating || !summaryReviewed || (refundForm.destination === 'bank' && !getUserApprovedBank(selectedOrder.user_id)) || (selectedOrder.payment_method?.toUpperCase() === 'COD' && (!codRefundConfirmed || codAuthKey !== 'ASHI2005'))) ? 'not-allowed' : 'pointer',
                    fontWeight: '600'
                  }}
                >
                  {initiating ? 'Initiating...' : '🚀 Initiate Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Complete Payout Status Form */}
      {activeHistoryAction && (
        <div onClick={() => setActiveHistoryAction(null)} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#ffffff', padding: '24px', borderRadius: '12px', width: '90%', maxWidth: '400px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
            <h4 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: '700', color: '#111827' }}>
              {activeHistoryAction.action === 'complete' && '💳 Record Refund Success'}
              {activeHistoryAction.action === 'processing' && '⏳ Mark Refund Processing'}
              {activeHistoryAction.action === 'fail' && '❌ Record Refund Failure'}
            </h4>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#6b7280' }}>
              Refund value: <strong>{formatCurrency(activeHistoryAction.refund.amount)}</strong>
            </p>

            <form onSubmit={handleHistoryActionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              
              {activeHistoryAction.action === 'complete' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', color: '#4b5563' }}>Bank Transaction ID / Ref</label>
                  <input
                    type="text"
                    value={actionForm.transaction_id}
                    onChange={(e) => setActionForm(prev => ({ ...prev, transaction_id: e.target.value }))}
                    required
                    placeholder="e.g. RFD9872938172"
                    style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '14px' }}
                  />
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#4b5563' }}>
                  {activeHistoryAction.action === 'complete' ? 'Remarks (Optional)' : 'Remarks / Reason'}
                </label>
                <input
                  type="text"
                  value={actionForm.remarks}
                  onChange={(e) => setActionForm(prev => ({ ...prev, remarks: e.target.value }))}
                  required={activeHistoryAction.action === 'fail'}
                  placeholder={activeHistoryAction.action === 'complete' ? 'Refund processed successfully' : 'Enter memo / explanation'}
                  style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '14px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setActiveHistoryAction(null)
                    setActionForm({ transaction_id: '', remarks: '' })
                  }}
                  style={{ background: '#f3f4f6', border: 'none', padding: '8px 16px', borderRadius: '6px', color: '#4b5563', cursor: 'pointer', fontWeight: '600' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    background: activeHistoryAction.action === 'complete' ? '#10b981' : activeHistoryAction.action === 'processing' ? '#3b82f6' : '#ef4444',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: '600'
                  }}
                >
                  Confirm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Journey Modal: Complete timeline from Placing to Delivery */}
      {showJourneyModal && journeyOrder && (
        <div onClick={() => setShowJourneyModal(false)} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1100 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#ffffff', padding: '24px', borderRadius: '16px', width: '90%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '18px', fontWeight: '850', color: '#1e3a8a' }}>Order Progress Journey</h4>
                <div style={{ fontSize: '11px', color: '#6b7280', fontFamily: 'monospace', marginTop: '4px' }}>ID: {journeyOrder.order.id}</div>
              </div>
              <button 
                onClick={() => setShowJourneyModal(false)}
                style={{ background: 'transparent', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#9ca3af' }}
              >
                ✕
              </button>
            </div>

            {/* Order Info Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', background: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}>
              <div>
                <div style={{ color: '#6b7280', fontWeight: '600' }}>Current Status</div>
                <div style={{ fontWeight: '850', color: '#1e40af', marginTop: '2px' }}>{journeyOrder.order.status}</div>
              </div>
              <div>
                <div style={{ color: '#6b7280', fontWeight: '600' }}>Total Amount</div>
                <div style={{ fontWeight: '850', color: '#0f172a', marginTop: '2px' }}>{formatCurrency(journeyOrder.order.total_amount)}</div>
              </div>
              <div style={{ marginTop: '8px' }}>
                <div style={{ color: '#6b7280', fontWeight: '600' }}>Payment Method</div>
                <div style={{ fontWeight: '850', color: '#475569', marginTop: '2px' }}>{journeyOrder.order.payment_method?.toUpperCase()}</div>
              </div>
              <div style={{ marginTop: '8px' }}>
                <div style={{ color: '#6b7280', fontWeight: '600' }}>Shipping Method</div>
                <div style={{ fontWeight: '850', color: '#ff671f', marginTop: '2px' }}>
                  {journeyOrder.order.pickup_order ? '🏪 Pickup' : journeyOrder.order.shipping_method === 'express' ? '⚡ Express' : '📦 Standard'}
                </div>
              </div>
            </div>

            {/* Vertical Journey Timeline */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', position: 'relative', paddingLeft: '24px', marginTop: '10px' }}>
              {/* Connecting Line */}
              <div style={{ position: 'absolute', left: '7px', top: '10px', bottom: '10px', width: '2px', background: '#e2e8f0', zIndex: 0 }} />

              {journeyOrder.timeline.map((step, idx) => (
                <div key={idx} style={{ display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 1 }}>
                  {/* Indicator Dot */}
                  <div style={{
                    position: 'absolute',
                    left: '-24px',
                    top: '2px',
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    background: step.completed ? '#10b981' : '#e2e8f0',
                    border: step.completed ? '3px solid #d1fae5' : '3px solid #f1f5f9',
                    boxShadow: step.completed ? '0 0 0 2px #10b98144' : 'none',
                    transition: 'all 0.3s'
                  }} />

                  {/* Step Info */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                      <span style={{ fontSize: '13px', fontWeight: '750', color: step.completed ? '#0f172a' : '#94a3b8' }}>
                        {step.icon || '📍'} {step.label}
                      </span>
                      {step.reached_at && (() => {
                        const dateObj = parseUtcDate(step.reached_at)
                        return (
                          <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '600' }}>
                            {dateObj && !isNaN(dateObj.getTime()) ? dateObj.toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A'}
                          </span>
                        )
                      })()}
                    </div>
                    {step.description && (
                      <div style={{ fontSize: '11px', color: step.completed ? '#475569' : '#cbd5e1', marginTop: '2px', lineHeight: '1.4' }}>
                        {step.description}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
              <button
                onClick={() => setShowJourneyModal(false)}
                style={{ background: '#f3f4f6', border: 'none', padding: '8px 16px', borderRadius: '6px', color: '#4b5563', cursor: 'pointer', fontWeight: '700', fontSize: '13px' }}
              >
                Close Journey
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
