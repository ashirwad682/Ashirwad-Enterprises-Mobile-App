import React, { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { fetchAdminAutoRefunds, syncAdminAutoRefund, updateAdminAutoRefundStatus } from '../../api/client'
import Ashirwad3DLoader from '../../components/Ashirwad3DLoader'

export default function AutoRefundManagementTab({ adminKey }) {
  const [refunds, setRefunds] = useState([])
  const [stats, setStats] = useState({
    total_count: 0,
    total_amount: 0,
    initiated_count: 0,
    initiated_amount: 0,
    processed_count: 0,
    processed_amount: 0,
    failed_count: 0,
    failed_amount: 0
  })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'initiated' | 'processed' | 'failed'
  const [viewMode, setViewMode] = useState('table') // 'table' | 'grid'
  const [copiedKey, setCopiedKey] = useState(null)

  // Modals & Action States
  const [selectedRefund, setSelectedRefund] = useState(null)
  const [syncingId, setSyncingId] = useState(null)
  const [updatingId, setUpdatingId] = useState(null)
  const [manualStatusModal, setManualStatusModal] = useState(null)
  const [manualStatusChoice, setManualStatusChoice] = useState('processed')
  const [manualRemarks, setManualRemarks] = useState('')

  const loadData = async (isManual = false) => {
    if (isManual) setRefreshing(true)
    else setLoading(true)
    setError('')

    try {
      const data = await fetchAdminAutoRefunds(adminKey, { status: 'all' })
      setRefunds(data.refunds || [])
      if (data.stats) setStats(data.stats)
    } catch (err) {
      console.error('Failed to load auto-refunds:', err)
      setError(err?.message || 'Failed to load auto-refund records.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [adminKey])

  const handleCopy = (text, key) => {
    if (!text) return
    try {
      if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {})
      }
    } catch (_) {}
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  const handleSyncWithGateway = async (refund) => {
    if (!refund?.id) return
    setSyncingId(refund.id)
    setError('')
    setSuccessMsg('')

    try {
      const res = await syncAdminAutoRefund(adminKey, refund.id)
      setSuccessMsg(`Synced refund #${refund.case_reference_id} with Razorpay. Status: ${res.current_status?.toUpperCase()}`)
      await loadData(true)
    } catch (err) {
      console.error('Sync failed:', err)
      setError(`Gateway Sync Failed: ${err.message}`)
    } finally {
      setSyncingId(null)
      setTimeout(() => setSuccessMsg(''), 5000)
    }
  }

  const handleUpdateStatus = async () => {
    if (!manualStatusModal) return
    setUpdatingId(manualStatusModal.id)
    setError('')

    try {
      await updateAdminAutoRefundStatus(adminKey, manualStatusModal.id, manualStatusChoice, manualRemarks)
      setSuccessMsg(`Refund #${manualStatusModal.case_reference_id} marked as ${manualStatusChoice.toUpperCase()}`)
      setManualStatusModal(null)
      setManualRemarks('')
      await loadData(true)
    } catch (err) {
      console.error('Update status failed:', err)
      setError(`Failed to update status: ${err.message}`)
    } finally {
      setUpdatingId(null)
      setTimeout(() => setSuccessMsg(''), 5000)
    }
  }

  // Export CSV
  const handleExportCsv = () => {
    if (!filteredRefunds.length) return
    const headers = [
      'Case Reference ID',
      'Customer Name',
      'Customer Email',
      'Refund Amount (INR)',
      'Refund Status',
      'Razorpay Payment ID',
      'Razorpay Order ID',
      'Razorpay Refund ID',
      'Reason',
      'Created Date'
    ]
    const rows = filteredRefunds.map(r => [
      r.case_reference_id,
      `"${r.customer_name || ''}"`,
      `"${r.customer_email || ''}"`,
      r.amount || 0,
      r.refund_status || '',
      r.razorpay_payment_id || '',
      r.razorpay_order_id || '',
      r.razorpay_refund_id || '',
      `"${String(r.reason || '').replace(/"/g, '""')}"`,
      r.created_at || ''
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `auto_refunds_export_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Filtered Refunds
  const filteredRefunds = useMemo(() => {
    return refunds.filter(r => {
      // Status filter
      if (statusFilter !== 'all' && (r.refund_status || '').toLowerCase() !== statusFilter.toLowerCase()) {
        return false
      }

      // Search query filter (Case Ref, Customer Name, Email, Payment ID, Order ID, Refund ID)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const caseRef = String(r.case_reference_id || '').toLowerCase()
        const id = String(r.id || '').toLowerCase()
        const name = String(r.customer_name || '').toLowerCase()
        const email = String(r.customer_email || '').toLowerCase()
        const pId = String(r.razorpay_payment_id || '').toLowerCase()
        const oId = String(r.razorpay_order_id || '').toLowerCase()
        const rId = String(r.razorpay_refund_id || '').toLowerCase()
        const reason = String(r.reason || '').toLowerCase()

        const match =
          caseRef.includes(q) ||
          id.includes(q) ||
          name.includes(q) ||
          email.includes(q) ||
          pId.includes(q) ||
          oId.includes(q) ||
          rId.includes(q) ||
          reason.includes(q)

        if (!match) return false
      }

      return true
    })
  }, [refunds, statusFilter, searchQuery])

  // Helper date formatter
  const formatDate = (iso) => {
    if (!iso) return '—'
    try {
      const d = new Date(iso)
      return d.toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata'
      })
    } catch {
      return iso
    }
  }

  const formatCurrency = (amt) => {
    return '₹' + Number(amt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      
      {/* 1. Header Banner */}
      <div style={{
        background: '#fff',
        border: '1px solid #e2e8f0',
        borderRadius: 20,
        padding: '24px 28px',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.04)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 18
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 26 }}>⚡</span>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: '#0f172a' }}>
              Auto Refund Management
            </h2>
            <span style={{
              background: '#fef3c7',
              color: '#b45309',
              padding: '4px 10px',
              borderRadius: 8,
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: '0.04em'
            }}>
              GATEWAY ORDER SAFEGUARD
            </span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b' }}>
            Real-time tracking of auto-refunds triggered when Razorpay payments were captured but orders failed or stock was unavailable.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            style={{
              background: '#f1f5f9',
              border: '1px solid #cbd5e1',
              color: '#334155',
              padding: '10px 16px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              transition: 'all 0.2s ease'
            }}
          >
            <span style={{ display: 'inline-block', transform: refreshing ? 'rotate(360deg)' : 'none', transition: 'transform 0.5s linear' }}>
              🔄
            </span>
            {refreshing ? 'Refreshing…' : 'Refresh Dossiers'}
          </button>

          <button
            onClick={handleExportCsv}
            disabled={!filteredRefunds.length}
            style={{
              background: '#004b93',
              border: 'none',
              color: '#fff',
              padding: '10px 18px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: '0 4px 12px rgba(0, 75, 147, 0.2)'
            }}
          >
            📥 Export CSV
          </button>
        </div>
      </div>

      {/* 2. Messages */}
      {error && (
        <div style={{
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: 12,
          padding: '14px 18px',
          color: '#991b1b',
          fontSize: 13,
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 10
        }}>
          <span>⛔</span>
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div style={{
          background: '#ecfdf5',
          border: '1px solid #a7f3d0',
          borderRadius: 12,
          padding: '14px 18px',
          color: '#065f46',
          fontSize: 13,
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 10
        }}>
          <span>✅</span>
          <span>{successMsg}</span>
        </div>
      )}

      {/* 3. KPI Metrics Overview */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 16
      }}>
        {/* Total */}
        <div style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          padding: 20,
          boxShadow: '0 4px 14px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Auto-Refunds</span>
            <span style={{ fontSize: 18 }}>📊</span>
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#0f172a' }}>
            {stats.total_count}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#004b93', marginTop: 4 }}>
            {formatCurrency(stats.total_amount)}
          </div>
        </div>

        {/* Initiated */}
        <div style={{
          background: '#fff',
          border: '2px solid #fef3c7',
          borderRadius: 16,
          padding: 20,
          boxShadow: '0 4px 14px rgba(245, 158, 11, 0.08)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#b45309', textTransform: 'uppercase' }}>Initiated / In Progress</span>
            <span style={{
              background: '#fef3c7',
              color: '#b45309',
              padding: '2px 8px',
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 800
            }}>
              Active
            </span>
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#b45309' }}>
            {stats.initiated_count}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#d97706', marginTop: 4 }}>
            {formatCurrency(stats.initiated_amount)}
          </div>
        </div>

        {/* Processed */}
        <div style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          padding: 20,
          boxShadow: '0 4px 14px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>Processed & Settled</span>
            <span style={{
              background: '#dcfce7',
              color: '#166534',
              padding: '2px 8px',
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 800
            }}>
              Settled
            </span>
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#166534' }}>
            {stats.processed_count}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#15803d', marginTop: 4 }}>
            {formatCurrency(stats.processed_amount)}
          </div>
        </div>

        {/* Failed */}
        <div style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          padding: 20,
          boxShadow: '0 4px 14px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#991b1b', textTransform: 'uppercase' }}>Failed / Exception</span>
            <span style={{
              background: '#fee2e2',
              color: '#991b1b',
              padding: '2px 8px',
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 800
            }}>
              Needs Desk
            </span>
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#991b1b' }}>
            {stats.failed_count}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#dc2626', marginTop: 4 }}>
            {formatCurrency(stats.failed_amount)}
          </div>
        </div>
      </div>

      {/* 4. Search, Filter Pills & View Toggle */}
      <div style={{
        background: '#fff',
        border: '1px solid #e2e8f0',
        borderRadius: 16,
        padding: '16px 20px',
        boxShadow: '0 4px 16px rgba(0,0,0,0.03)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 14
      }}>
        {/* Search Input */}
        <div style={{ flex: 1, minWidth: 280, position: 'relative' }}>
          <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#94a3b8' }}>
            🔍
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by User, Case Ref (#EFAF3275), Payment ID (pay_...), or Refund ID..."
            style={{
              width: '100%',
              padding: '11px 14px 11px 38px',
              borderRadius: 10,
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              fontSize: 13,
              fontFamily: 'monospace',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Status Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: `All (${refunds.length})` },
            { id: 'initiated', label: `Initiated (${stats.initiated_count})` },
            { id: 'processed', label: `Processed (${stats.processed_count})` },
            { id: 'failed', label: `Failed (${stats.failed_count})` }
          ].map(tab => {
            const isActive = statusFilter === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                style={{
                  background: isActive ? '#004b93' : '#f1f5f9',
                  color: isActive ? '#fff' : '#475569',
                  border: 'none',
                  borderRadius: 20,
                  padding: '7px 14px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* View Toggle */}
        <div style={{ display: 'flex', background: '#f1f5f9', borderRadius: 8, padding: 2 }}>
          <button
            onClick={() => setViewMode('table')}
            style={{
              background: viewMode === 'table' ? '#fff' : 'transparent',
              color: viewMode === 'table' ? '#0f172a' : '#64748b',
              border: 'none',
              borderRadius: 6,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: viewMode === 'table' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            📋 Table
          </button>
          <button
            onClick={() => setViewMode('grid')}
            style={{
              background: viewMode === 'grid' ? '#fff' : 'transparent',
              color: viewMode === 'grid' ? '#0f172a' : '#64748b',
              border: 'none',
              borderRadius: 6,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: viewMode === 'grid' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            🗂️ Cards
          </button>
        </div>
      </div>

      {/* 5. Loading State */}
      {loading && (
        <div style={{ padding: '60px 0', textAlign: 'center' }}>
          <Ashirwad3DLoader message="Loading auto-refund registry…" minHeight="auto" />
        </div>
      )}

      {/* 6. Empty State */}
      {!loading && filteredRefunds.length === 0 && (
        <div style={{
          background: '#fff',
          border: '1px dashed #cbd5e1',
          borderRadius: 16,
          padding: '60px 24px',
          textAlign: 'center',
          color: '#64748b'
        }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>⚡</div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
            No Auto-Refunds Found
          </h3>
          <p style={{ margin: '8px 0 0', fontSize: 13 }}>
            {searchQuery
              ? `No records match query "${searchQuery}". Try relaxing your search terms.`
              : 'No gateway safeguard auto-refunds have been recorded under this filter.'}
          </p>
        </div>
      )}

      {/* 7. Data Views */}
      {!loading && filteredRefunds.length > 0 && viewMode === 'table' && (
        <div style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 4px 16px rgba(0,0,0,0.02)'
        }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '14px 18px', fontWeight: 800 }}>Case Ref</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800 }}>Customer / User</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800 }}>Refund Amount</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800 }}>Gateway IDs</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800 }}>Status</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800 }}>Initiated Date</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRefunds.map((refund, idx) => {
                  const status = (refund.refund_status || 'initiated').toLowerCase()
                  const isProc = status === 'processed'
                  const isFail = status === 'failed'

                  return (
                    <tr
                      key={refund.id || idx}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        transition: 'background 0.15s ease',
                        background: '#fff'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#f8fafc' }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = '#fff' }}
                    >
                      {/* Case Ref */}
                      <td style={{ padding: '14px 18px', verticalAlign: 'middle' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{
                            background: '#eff6ff',
                            color: '#1d4ed8',
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontSize: 12
                          }}>
                            #{refund.case_reference_id}
                          </span>
                          <button
                            onClick={() => handleCopy(refund.case_reference_id, `case_${refund.id}`)}
                            title="Copy Case Reference ID"
                            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11, color: '#94a3b8' }}
                          >
                            {copiedKey === `case_${refund.id}` ? '✓' : '📋'}
                          </button>
                        </div>
                      </td>

                      {/* Customer / User */}
                      <td style={{ padding: '14px 18px', verticalAlign: 'middle' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>
                          {refund.customer_name || 'Valued Distributor'}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          {refund.customer_email || '—'}
                        </div>
                      </td>

                      {/* Amount */}
                      <td style={{ padding: '14px 18px', verticalAlign: 'middle' }}>
                        <span style={{ fontWeight: 900, color: '#0f172a', fontSize: 14 }}>
                          {refund.amount_formatted || formatCurrency(refund.amount)}
                        </span>
                      </td>

                      {/* Gateway IDs */}
                      <td style={{ padding: '14px 18px', verticalAlign: 'middle' }}>
                        <div style={{ fontFamily: 'monospace', fontSize: 11, color: '#004b93', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span>pay:</span>
                          <strong>{refund.razorpay_payment_id || '—'}</strong>
                          <button
                            onClick={() => handleCopy(refund.razorpay_payment_id, `pay_${refund.id}`)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10, color: '#64748b', padding: 0 }}
                          >
                            {copiedKey === `pay_${refund.id}` ? '✓' : '📋'}
                          </button>
                        </div>
                        {refund.razorpay_refund_id && (
                          <div style={{ fontFamily: 'monospace', fontSize: 11, color: '#166534', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                            <span>rfnd:</span>
                            <span>{refund.razorpay_refund_id}</span>
                            <button
                              onClick={() => handleCopy(refund.razorpay_refund_id, `rfnd_${refund.id}`)}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10, color: '#64748b', padding: 0 }}
                            >
                              {copiedKey === `rfnd_${refund.id}` ? '✓' : '📋'}
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td style={{ padding: '14px 18px', verticalAlign: 'middle' }}>
                        <span style={{
                          display: 'inline-block',
                          background: isProc ? '#dcfce7' : isFail ? '#fee2e2' : '#fef3c7',
                          color: isProc ? '#15803d' : isFail ? '#b91c1c' : '#b45309',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontWeight: 800,
                          fontSize: 11,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em'
                        }}>
                          {refund.refund_status || 'INITIATED'}
                        </span>
                      </td>

                      {/* Date */}
                      <td style={{ padding: '14px 18px', verticalAlign: 'middle', color: '#64748b', fontSize: 12 }}>
                        {formatDate(refund.created_at)}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '14px 18px', verticalAlign: 'middle', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            onClick={() => setSelectedRefund(refund)}
                            title="Inspect Full Audit Dossier"
                            style={{
                              background: '#eff6ff',
                              border: '1px solid #bfdbfe',
                              color: '#1d4ed8',
                              padding: '6px 10px',
                              borderRadius: 6,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            🔍 Inspect
                          </button>

                          {refund.razorpay_refund_id && (
                            <button
                              onClick={() => handleSyncWithGateway(refund)}
                              disabled={syncingId === refund.id}
                              title="Sync Live Status from Razorpay Gateway"
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                color: '#334155',
                                padding: '6px 10px',
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              {syncingId === refund.id ? '⏳' : '🔄 Sync'}
                            </button>
                          )}

                          <button
                            onClick={() => {
                              setManualStatusModal(refund)
                              setManualStatusChoice(refund.refund_status === 'processed' ? 'initiated' : 'processed')
                            }}
                            title="Update Status"
                            style={{
                              background: '#f8fafc',
                              border: '1px solid #cbd5e1',
                              color: '#475569',
                              padding: '6px 10px',
                              borderRadius: 6,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            ✍️
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 8. Grid Cards View */}
      {!loading && filteredRefunds.length > 0 && viewMode === 'grid' && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
          gap: 18
        }}>
          {filteredRefunds.map((refund, idx) => {
            const status = (refund.refund_status || 'initiated').toLowerCase()
            const isProc = status === 'processed'
            const isFail = status === 'failed'

            return (
              <div
                key={refund.id || idx}
                style={{
                  background: '#fff',
                  border: isProc ? '1px solid #a7f3d0' : isFail ? '1px solid #fecaca' : '1px solid #fef3c7',
                  borderRadius: 16,
                  padding: 20,
                  boxShadow: '0 4px 14px rgba(0,0,0,0.03)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14
                }}
              >
                {/* Top Bar */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    fontFamily: 'monospace',
                    fontWeight: 800,
                    padding: '3px 8px',
                    borderRadius: 6,
                    fontSize: 12
                  }}>
                    #{refund.case_reference_id}
                  </span>
                  <span style={{
                    display: 'inline-block',
                    background: isProc ? '#dcfce7' : isFail ? '#fee2e2' : '#fef3c7',
                    color: isProc ? '#15803d' : isFail ? '#b91c1c' : '#b45309',
                    padding: '3px 9px',
                    borderRadius: 6,
                    fontWeight: 800,
                    fontSize: 11,
                    textTransform: 'uppercase'
                  }}>
                    {refund.refund_status || 'INITIATED'}
                  </span>
                </div>

                {/* Amount & Customer */}
                <div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#0f172a' }}>
                    {refund.amount_formatted || formatCurrency(refund.amount)}
                  </div>
                  <div style={{ fontWeight: 800, color: '#334155', fontSize: 13, marginTop: 4 }}>
                    {refund.customer_name || 'Valued Customer'}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {refund.customer_email || '—'}
                  </div>
                </div>

                {/* IDs */}
                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: 10,
                  fontSize: 11,
                  fontFamily: 'monospace',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4
                }}>
                  <div style={{ color: '#004b93' }}>
                    Payment ID: {refund.razorpay_payment_id || '—'}
                  </div>
                  <div style={{ color: '#166534' }}>
                    Refund ID: {refund.razorpay_refund_id || 'Pending'}
                  </div>
                </div>

                {/* Footer Buttons */}
                <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                  <button
                    onClick={() => setSelectedRefund(refund)}
                    style={{
                      flex: 1,
                      background: '#eff6ff',
                      color: '#1d4ed8',
                      border: '1px solid #bfdbfe',
                      padding: '8px 12px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    🔍 Inspect
                  </button>
                  <a
                    href={`/refund-status/${refund.case_reference_id || refund.razorpay_payment_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      background: '#f1f5f9',
                      color: '#334155',
                      border: '1px solid #cbd5e1',
                      padding: '8px 12px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 700,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center'
                    }}
                  >
                    🔗 Public Link
                  </a>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* 9. Inspect Dossier Modal */}
      <AnimatePresence>
        {selectedRefund && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              style={{
                background: '#fff',
                borderRadius: 20,
                maxWidth: 680,
                width: '100%',
                maxHeight: '90vh',
                overflowY: 'auto',
                padding: 28,
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                display: 'flex',
                flexDirection: 'column',
                gap: 20
              }}
            >
              {/* Modal Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 16 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 22 }}>⚡</span>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
                      Auto-Refund Dossier #{selectedRefund.case_reference_id}
                    </h3>
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748b' }}>
                    Created on {formatDate(selectedRefund.created_at)}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedRefund(null)}
                  style={{
                    background: '#f1f5f9',
                    border: 'none',
                    borderRadius: '50%',
                    width: 32,
                    height: 32,
                    fontSize: 16,
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: '#64748b'
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Exact Screenshot Highlight Card */}
              <div style={{
                background: '#fff',
                border: selectedRefund.refund_status === 'processed' ? '2px solid #10b981' : '2px solid #ef4444',
                borderRadius: 14,
                padding: 18
              }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#991b1b', marginBottom: 6 }}>
                  ⚠️ Order Creation Safeguard Active
                </div>
                <div style={{ fontSize: 13, color: '#7f1d1d', lineHeight: 1.5, marginBottom: 14 }}>
                  Reason: {selectedRefund.reason === 'SERVER_EXCEPTION_DURING_ORDER'
                    ? 'Insufficient stock available. No stock was deducted.'
                    : selectedRefund.reason}
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 10,
                  background: '#fafafa',
                  border: '1px solid #f3f4f6',
                  borderRadius: 10,
                  padding: 14,
                  fontSize: 12
                }}>
                  <div>
                    <span style={{ color: '#6b7280', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Paid & Refund Amount</span>
                    <span style={{ fontWeight: 900, color: '#0f172a', fontSize: 16 }}>{selectedRefund.amount_formatted || formatCurrency(selectedRefund.amount)}</span>
                  </div>
                  <div>
                    <span style={{ color: '#6b7280', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Razorpay Transaction ID</span>
                    <span style={{ fontWeight: 700, color: '#004b93', fontFamily: 'monospace' }}>{selectedRefund.razorpay_payment_id || '—'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#6b7280', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Razorpay Order ID</span>
                    <span style={{ fontWeight: 700, color: '#4b5563', fontFamily: 'monospace' }}>{selectedRefund.razorpay_order_id || '—'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#6b7280', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Refund ID</span>
                    <span style={{ fontWeight: 700, color: '#166534', fontFamily: 'monospace' }}>{selectedRefund.razorpay_refund_id || 'Pending Processing'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#6b7280', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Refund Status</span>
                    <span style={{ display: 'inline-block', background: selectedRefund.refund_status === 'processed' ? '#dcfce7' : '#fef3c7', color: selectedRefund.refund_status === 'processed' ? '#15803d' : '#b45309', padding: '2px 8px', borderRadius: 6, fontWeight: 800, fontSize: 11 }}>
                      {selectedRefund.refund_status?.toUpperCase() || 'INITIATED'}
                    </span>
                  </div>
                  <div>
                    <span style={{ color: '#6b7280', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Case Reference ID</span>
                    <span style={{ fontWeight: 800, color: '#4b5563', fontFamily: 'monospace' }}>{selectedRefund.case_reference_id}</span>
                  </div>
                </div>
              </div>

              {/* Technical / Failure Details */}
              {selectedRefund.failure_details && (
                <div>
                  <h4 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                    Failure Logs & Technical Details
                  </h4>
                  <pre style={{
                    background: '#0f172a',
                    color: '#f8fafc',
                    padding: 14,
                    borderRadius: 10,
                    fontSize: 11,
                    fontFamily: 'monospace',
                    overflowX: 'auto'
                  }}>
                    {JSON.stringify(selectedRefund.failure_details, null, 2)}
                  </pre>
                </div>
              )}

              {/* Modal Actions */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 14, borderTop: '1px solid #e2e8f0' }}>
                <a
                  href={`/refund-status/${selectedRefund.case_reference_id || selectedRefund.razorpay_payment_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    background: '#004b93',
                    color: '#fff',
                    padding: '10px 18px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 700,
                    textDecoration: 'none'
                  }}
                >
                  Open Full Customer Tracking Page ↗
                </a>

                <div style={{ display: 'flex', gap: 8 }}>
                  {selectedRefund.razorpay_refund_id && (
                    <button
                      onClick={() => handleSyncWithGateway(selectedRefund)}
                      disabled={syncingId === selectedRefund.id}
                      style={{
                        background: '#f1f5f9',
                        color: '#334155',
                        border: '1px solid #cbd5e1',
                        padding: '10px 16px',
                        borderRadius: 8,
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {syncingId === selectedRefund.id ? 'Syncing…' : '🔄 Sync Razorpay'}
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedRefund(null)}
                    style={{
                      background: '#fff',
                      border: '1px solid #cbd5e1',
                      color: '#475569',
                      padding: '10px 16px',
                      borderRadius: 8,
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 10. Manual Status Update Modal */}
      <AnimatePresence>
        {manualStatusModal && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              style={{
                background: '#fff',
                borderRadius: 20,
                maxWidth: 480,
                width: '100%',
                padding: 24,
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                display: 'flex',
                flexDirection: 'column',
                gap: 16
              }}
            >
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
                Update Refund Status (#{manualStatusModal.case_reference_id})
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
                Manually reconcile or record gateway settlement for this auto-refund.
              </p>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 6 }}>
                  Target Status
                </label>
                <select
                  value={manualStatusChoice}
                  onChange={(e) => setManualStatusChoice(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                    fontWeight: 700
                  }}
                >
                  <option value="processed">PROCESSED (Settled to Customer Bank)</option>
                  <option value="initiated">INITIATED (In Progress)</option>
                  <option value="failed">FAILED (Flag for Resolution Desk)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 6 }}>
                  Admin Remarks / Notes (Optional)
                </label>
                <textarea
                  value={manualRemarks}
                  onChange={(e) => setManualRemarks(e.target.value)}
                  placeholder="e.g. Bank statement verified, ARN reference logged..."
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button
                  onClick={() => setManualStatusModal(null)}
                  style={{
                    background: '#f1f5f9',
                    border: 'none',
                    color: '#475569',
                    padding: '10px 16px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateStatus}
                  disabled={updatingId === manualStatusModal.id}
                  style={{
                    background: '#004b93',
                    border: 'none',
                    color: '#fff',
                    padding: '10px 20px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {updatingId === manualStatusModal.id ? 'Updating…' : 'Save Status'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  )
}

