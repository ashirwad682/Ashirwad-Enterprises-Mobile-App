import React, { useState, useEffect, useMemo, useContext, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AdminAuthContext } from '../../context/AdminAuthContext'

const API_BASE = import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

// Safe hook — returns { adminKey: null } when used outside AdminAuthProvider (e.g., ManagerDashboard)
function useSafeAdminAuth() {
  const ctx = useContext(AdminAuthContext)
  return ctx || { adminKey: null }
}

const fmt = (n) => {
  const val = parseFloat(n || 0);
  const formatted = Math.abs(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return val < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

// ─── Transaction Revenue Sub-tab ──────────────────────────────────────────────
function TransactionRevenueContent({ managerMode }) {
  const { adminKey } = useSafeAdminAuth()
  const managerToken = localStorage.getItem('manager_token')
  const apiHeaders = managerMode ? { 'x-manager-token': managerToken } : { 'x-admin-api-key': adminKey }
  const apiPrefix = managerMode ? '/api/manager' : '/api/admin'

  const [transactions, setTransactions] = useState([])
  const [summary, setSummary] = useState({
    totalCount: 0,
    totalAmount: 0,
    prepaidCount: 0,
    prepaidAmount: 0,
    codCount: 0,
    codAmount: 0,
    byStatus: {},
    totalCodCollection: 0,
    totalOnlinePayments: 0,
    totalWalletPayments: 0,
    totalRefunds: 0,
    totalCashback: 0,
    totalWalletCredits: 0,
    totalWalletDebits: 0,
    adminWalletBalance: 0,
    totalWalletTransactions: 0,
    totalRefundsWallet: 0
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const todayLocal = new Date().toLocaleDateString('en-CA')
  const [filters, setFilters] = useState({ startDate: todayLocal, endDate: todayLocal, mode: 'all', status: 'all' })
  const [password, setPassword] = useState('')
  const [managerPassword, setManagerPassword] = useState('')
  const [gateError, setGateError] = useState(null)
  const [customUnlocked, setCustomUnlocked] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortBy, setSortBy] = useState('date')
  const [sortDir, setSortDir] = useState('desc')
  const [page, setPage] = useState(1)
  const pageSize = 10

  // New filters state
  const [filterCustomer, setFilterCustomer] = useState('')
  const [filterOrderId, setFilterOrderId] = useState('')
  const [filterPaymentStatus, setFilterPaymentStatus] = useState('all')
  const [activeReportType, setActiveReportType] = useState('revenue')
  const [expandedRowId, setExpandedRowId] = useState(null)

  // Day Closing States
  const [showClosingModal, setShowClosingModal] = useState(false)
  const [closingDate, setClosingDate] = useState(todayLocal)
  const [denominations, setDenominations] = useState({
    500: '', 200: '', 100: '', 50: '', 20: '', 10: '', 5: '', 2: '', 1: ''
  })
  const [closingRemarks, setClosingRemarks] = useState('')
  const [closingPassword, setClosingPassword] = useState('')
  const [closingSubmitting, setClosingSubmitting] = useState(false)
  const [closingMetrics, setClosingMetrics] = useState({
    prepaid: 0, wallet: 0, expectedCod: 0, actualCod: 0, totalRevenue: 0
  })
  const [closingLoadingMetrics, setClosingLoadingMetrics] = useState(false)
  const [isDayAlreadyClosed, setIsDayAlreadyClosed] = useState(false)
  const [closingActiveTab, setClosingActiveTab] = useState('perform')
  const [closingHistory, setClosingHistory] = useState([])
  const [closingHistoryLoading, setClosingHistoryLoading] = useState(false)

  const filteredTransactions = useMemo(() => {
    const base = Array.isArray(transactions) ? transactions : []
    let filtered = base

    // 1. Customer filter
    if (filterCustomer.trim()) {
      const cTerm = filterCustomer.toLowerCase()
      filtered = filtered.filter(t => (t.users?.full_name || '').toLowerCase().includes(cTerm))
    }

    // 2. Order ID filter
    if (filterOrderId.trim()) {
      const oTerm = filterOrderId.toLowerCase()
      filtered = filtered.filter(t => (t.id || '').toLowerCase().includes(oTerm) || (t.order_id || '').toLowerCase().includes(oTerm))
    }

    // 3. Payment Status filter
    if (filterPaymentStatus !== 'all') {
      filtered = filtered.filter(t => {
        const walletUsed = Number(t.wallet_amount_used || 0)
        const remaining = Number(t.remaining_payable_amount || 0)
        const isPrepaid = String(t.payment_method || t.mode || '').toLowerCase() === 'prepaid'
        const codReceived = Number(t.cod_amount_received || 0)
        const status = isPrepaid ? 'paid' : (codReceived >= remaining ? 'collected' : 'pending')

        if (filterPaymentStatus === 'paid') return status === 'paid' || status === 'collected'
        if (filterPaymentStatus === 'pending') return status === 'pending'
        if (filterPaymentStatus === 'collected') return status === 'collected'
        if (filterPaymentStatus === 'cancelled') return String(t.status || '').toLowerCase() === 'cancelled'
        return true
      })
    }

    // 4. Search term (generic search input)
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase()
      filtered = filtered.filter(t =>
        [String(t.id || ''), String(t.order_id || ''), String(t.users?.full_name || ''), String(t.mode || ''), String(t.status || ''), String(t.amount || '')].join(' ').toLowerCase().includes(term)
      )
    }

    return [...filtered].sort((a, b) => {
      if (sortBy === 'amount') { const d = Number(a.amount || 0) - Number(b.amount || 0); return sortDir === 'asc' ? d : -d }
      const d = new Date(a.created_at) - new Date(b.created_at)
      return sortDir === 'asc' ? d : -d
    })
  }, [transactions, searchTerm, sortBy, sortDir, filterCustomer, filterOrderId, filterPaymentStatus])

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize))
  const currentPage = Math.min(page, totalPages)

  const paginatedTransactions = useMemo(() => filteredTransactions.slice((currentPage - 1) * pageSize, currentPage * pageSize), [filteredTransactions, currentPage])

  const { codDisplayAmount, prepaidDisplayAmount, walletDisplayAmount } = useMemo(() => {
    const rows = Array.isArray(transactions) ? transactions : []
    return rows.reduce((acc, tx) => {
      const walletUsed = Number(tx?.wallet_amount_used || 0)
      const remaining = Number(tx?.remaining_payable_amount || 0)
      const method = String(tx?.payment_method || tx?.mode || '').toLowerCase()

      acc.walletDisplayAmount += walletUsed
      if (method === 'cod' || method === 'cashondelivery') {
        acc.codDisplayAmount += remaining
      } else {
        acc.prepaidDisplayAmount += remaining
      }
      return acc
    }, { codDisplayAmount: 0, prepaidDisplayAmount: 0, walletDisplayAmount: 0 })
  }, [transactions])

  const paymentSplitTotal = codDisplayAmount + prepaidDisplayAmount + walletDisplayAmount
  const codPct = paymentSplitTotal > 0 ? ((codDisplayAmount / paymentSplitTotal) * 100).toFixed(1) : '0.0'
  const prepaidPct = paymentSplitTotal > 0 ? ((prepaidDisplayAmount / paymentSplitTotal) * 100).toFixed(1) : '0.0'
  const walletPct = paymentSplitTotal > 0 ? ((walletDisplayAmount / paymentSplitTotal) * 100).toFixed(1) : '0.0'

  const fetchClosingHistory = useCallback(async () => {
    setClosingHistoryLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/admin/transactions/day-closing/history`, {
        headers: { 'x-admin-api-key': adminKey }
      })
      if (res.ok) {
        const data = await res.json()
        setClosingHistory(data.history || [])
      }
    } catch (err) {
      console.error('Failed to load day closing history:', err)
    } finally {
      setClosingHistoryLoading(false)
    }
  }, [adminKey])

  useEffect(() => {
    if (showClosingModal) {
      fetchClosingHistory()
    }
  }, [showClosingModal, fetchClosingHistory])

  // Load closing metrics when date or modal visibility changes
  useEffect(() => {
    if (!showClosingModal || !closingDate) return
    async function fetchMetrics() {
      setClosingLoadingMetrics(true)
      try {
        const res = await fetch(`${API_BASE}/api/admin/transactions/summary?startDate=${closingDate}&endDate=${closingDate}`, {
          headers: { 'x-admin-api-key': adminKey }
        })
        if (res.ok) {
          const sum = await res.json()
          setClosingMetrics({
            prepaid: Math.round(sum.prepaidAmount || 0),
            wallet: Math.round(sum.totalWalletPayments || 0),
            expectedCod: Math.round(sum.codAmount || 0),
            actualCod: Math.round(sum.totalCodCollection || 0),
            totalRevenue: Math.round(sum.totalAmount || 0)
          })
          setIsDayAlreadyClosed(!!sum.dayClosed)
        }
      } catch (err) {
        console.error('Failed to load day closing metrics:', err)
      } finally {
        setClosingLoadingMetrics(false)
      }
    }
    fetchMetrics()
  }, [closingDate, showClosingModal, adminKey])

  const totalDenomCash = useMemo(() => {
    const denoms = [500, 200, 100, 50, 20, 10, 5, 2, 1]
    return denoms.reduce((sum, val) => {
      const qty = parseInt(denominations[val] || 0, 10) || 0
      return sum + (val * qty)
    }, 0)
  }, [denominations])

  async function handleSubmitClosing() {
    if (!closingPassword) {
      alert('Admin password is required to perform closing.');
      return;
    }
    setClosingSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/admin/transactions/day-closing`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-api-key': adminKey,
          'x-admin-report-password': closingPassword
        },
        body: JSON.stringify({
          date: closingDate,
          denominations,
          notes: closingRemarks
        })
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Failed to submit daily day closing');
      }

      alert('🎉 Daily Closing Settlement completed successfully and emailed to Admin!');
      setShowClosingModal(false);
      setDenominations({
        500: '', 200: '', 100: '', 50: '', 20: '', 10: '', 5: '', 2: '', 1: ''
      });
      setClosingRemarks('');
      setClosingPassword('');
    } catch (err) {
      alert(`⚠️ Closing Failed: ${err.message}`);
    } finally {
      setClosingSubmitting(false);
    }
  }

  async function handleDownloadClosingPdf(date) {
    const password = prompt('Enter Admin Password (ASHI2005):')
    if (!password) return
    try {
      const res = await fetch(`${API_BASE}/api/admin/transactions/day-closing/pdf?date=${date}`, {
        headers: {
          'x-admin-api-key': adminKey,
          'x-admin-report-password': password
        }
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to download PDF')
      }
      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `closing-settlement-${date}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
    } catch (err) {
      alert(err.message)
    }
  }

  function isHistoricalDateRange(startDate, endDate) {
    const effectiveStart = startDate || todayLocal
    const effectiveEnd = endDate || todayLocal
    return effectiveStart < todayLocal || effectiveEnd < todayLocal
  }

  const managerNeedsPastAccessPassword = managerMode && isHistoricalDateRange(filters.startDate, filters.endDate)

  useEffect(() => {
    if (managerMode && !managerToken) return
    if (!managerMode && !adminKey) return
    fetchData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey, managerToken, managerMode])

  useEffect(() => {
    if (!managerMode || managerNeedsPastAccessPassword) return
    setGateError(null)
    setManagerPassword('')
  }, [managerMode, managerNeedsPastAccessPassword])

  async function fetchData() {
    setLoading(true)
    setError(null)
    try {
      const effectiveStart = filters.startDate || todayLocal
      const effectiveEnd = filters.endDate || todayLocal
      const params = new URLSearchParams()
      params.append('startDate', effectiveStart)
      params.append('endDate', effectiveEnd)
      if (filters.mode && filters.mode !== 'all') params.append('mode', filters.mode)
      if (filters.status && filters.status !== 'all') params.append('status', filters.status)

      const [txRes, sumRes] = await Promise.all([
        fetch(`${API_BASE}${apiPrefix}/transactions?${params.toString()}`, { headers: apiHeaders }),
        fetch(`${API_BASE}${apiPrefix}/transactions/summary?${params.toString()}`, { headers: apiHeaders })
      ])
      if (!txRes.ok) { const b = await txRes.json().catch(() => ({})); throw new Error(b.error || 'Failed to fetch transactions') }
      if (!sumRes.ok) { const b = await sumRes.json().catch(() => ({})); throw new Error(b.error || 'Failed to fetch summary') }
      const [tx, sum] = await Promise.all([txRes.json(), sumRes.json()])
      setTransactions(Array.isArray(tx) ? tx : [])
      setSummary(sum || {})
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleFilterChange(field, value) { setFilters((f) => ({ ...f, [field]: value })) }

  async function verifyManagerPassword() {
    const enteredPassword = String(managerPassword ?? '')
    if (!enteredPassword) {
      throw new Error('Enter the manager password to view yesterday or older transactions.')
    }

    const res = await fetch(`${API_BASE}/api/manager/verify-password`, {
      method: 'POST',
      headers: { ...apiHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: enteredPassword })
    })

    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error || 'Invalid manager password')
    }
  }

  async function handleApplyFilters() {
    if (!filters.startDate || !filters.endDate) { setGateError('Select start and end date to view transactions.'); return }
    if (managerNeedsPastAccessPassword) {
      try {
        await verifyManagerPassword()
      } catch (err) {
        setGateError(err.message || 'Manager password verification failed.')
        return
      }
    }
    setGateError(null)
    setCustomUnlocked(true)
    setPage(1)
    fetchData()
  }

  async function handleDownloadPdf(reportType) {
    try {
      if (!filters.startDate || !filters.endDate) { alert('Select start and end date first.'); return }
      if (!managerMode) {
        if (!password || password.trim() !== 'ASHI2005') {
          alert('Authorization Required: Enter the correct Admin Password to download reports.')
          return
        }
      }
      const params = new URLSearchParams()
      if (filters.startDate) params.append('startDate', filters.startDate)
      if (filters.endDate) params.append('endDate', filters.endDate)
      if (filters.mode && filters.mode !== 'all') params.append('mode', filters.mode)
      if (filters.status && filters.status !== 'all') params.append('status', filters.status)
      if (reportType) params.append('reportType', reportType)

      if (!managerMode) {
        params.append('adminPassword', password.trim())
      }

      const headers = { ...apiHeaders }
      if (!managerMode) {
        headers['x-admin-report-password'] = password.trim()
      }

      const res = await fetch(`${API_BASE}/api/admin/transactions/report?${params.toString()}`, { headers })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to generate PDF')
      }
      const blob = await res.blob()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `${reportType || 'transactions'}-${(filters.startDate || new Date().toISOString().slice(0, 10))}.pdf`
      document.body.appendChild(link); link.click(); link.remove()
    } catch (err) { alert(err.message) }
  }

  async function handleEmailReport() {
    try {
      if (!managerMode && (!password || password.trim() !== 'ASHI2005')) {
        alert('Authorization Required: Enter the correct Admin Password to email reports.')
        return
      }
      const params = new URLSearchParams()
      if (filters.startDate) params.append('startDate', filters.startDate)
      if (filters.endDate) params.append('endDate', filters.endDate)
      if (filters.mode && filters.mode !== 'all') params.append('mode', filters.mode)
      if (filters.status && filters.status !== 'all') params.append('status', filters.status)
      params.append('reportType', activeReportType)
      if (!managerMode) {
        params.append('adminPassword', password.trim())
      }

      const headers = { ...apiHeaders, 'Content-Type': 'application/json' }
      if (!managerMode) {
        headers['x-admin-report-password'] = password.trim()
      }

      const res = await fetch(`${API_BASE}/api/admin/transactions/send-report-email?${params.toString()}`, {
        method: 'POST',
        headers
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.error || 'Failed to email report')
      }
      alert(body.message || 'Report successfully emailed to admin.')
    } catch (err) { alert(err.message) }
  }

  function getPaymentMethodClassification(row) {
    const walletUsed = Number(row.wallet_amount_used || 0)
    const remaining = Number(row.remaining_payable_amount || 0)
    const method = String(row.payment_method || '').toLowerCase()
    const total = Number(row.amount || 0)
    const codReceived = Number(row.cod_amount_received || 0)

    if (walletUsed > 0 && remaining === 0) {
      return {
        type: 'Full Wallet',
        label: 'Full Wallet',
        badgeColor: '#8b5cf6',
        badgeBg: '#f5f3ff',
        details: [
          { label: 'Payment Type', value: 'Full Wallet' },
          { label: 'Wallet Used', value: `₹${walletUsed}` },
          { label: 'COD Amount', value: '₹0' },
          { label: 'Prepaid Amount', value: '₹0' }
        ]
      }
    }

    if (method === 'cod') {
      if (walletUsed > 0) {
        return {
          type: 'COD + Wallet',
          label: 'COD + Wallet',
          badgeColor: '#f59e0b',
          badgeBg: '#fffbeb',
          details: [
            { label: 'Payment Type', value: 'COD + Wallet' },
            { label: 'Wallet Paid', value: `₹${walletUsed}` },
            { label: 'COD to Collect', value: `₹${remaining}` },
            { label: 'Remaining COD Status', value: row.status === 'Delivered' ? 'Collected' : 'Pending Collection' },
            { label: 'Amount Collected by Partner', value: `₹${codReceived}` }
          ]
        }
      } else {
        return {
          type: 'Full COD',
          label: 'Full COD',
          badgeColor: '#ea580c',
          badgeBg: '#fff7ed',
          details: [
            { label: 'Payment Type', value: 'Full COD' },
            { label: 'Wallet Used', value: '0' },
            { label: 'Prepaid Amount', value: '0' },
            { label: 'COD Amount', value: `₹${total}` }
          ]
        }
      }
    }

    // prepaid
    if (walletUsed > 0) {
      return {
        type: 'Prepaid + Wallet',
        label: 'Prepaid + Wallet',
        badgeColor: '#10b981',
        badgeBg: '#ecfdf5',
        details: [
          { label: 'Payment Type', value: 'Prepaid + Wallet' },
          { label: 'Wallet Paid', value: `₹${walletUsed}` },
          { label: 'Online Payment', value: `₹${remaining}` },
          { label: 'Total Paid', value: `₹${total}` }
        ]
      }
    } else {
      return {
        type: 'Full Prepaid',
        label: 'Full Prepaid',
        badgeColor: '#3b82f6',
        badgeBg: '#eff6ff',
        details: [
          { label: 'Payment Type', value: 'Full Prepaid' },
          { label: 'Wallet Used', value: '0' },
          { label: 'COD Amount', value: '0' },
          { label: 'Prepaid Amount', value: `₹${total}` }
        ]
      }
    }
  }

  function downloadCSV(csvString, filename) {
    const blob = new Blob(["\uFEFF" + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function handleExportData(format) {
    const reportType = activeReportType;
    if (!managerMode) {
      if (!password || password.trim() !== 'ASHI2005') {
        alert('Authorization Required: Enter the correct Admin Password to download reports.')
        return
      }
    }
    if (format === 'pdf') {
      handleDownloadPdf(reportType);
      return;
    }

    let headers = [];
    let rows = [];
    const label = reportType || 'transactions';
    const filename = `${label}-${filters.startDate || 'all'}.${format === 'csv' ? 'csv' : 'csv'}`;
    const activeList = filteredTransactions;

    if (reportType === 'wallet') {
      headers = ['Wallet Transaction ID', 'Customer Name', 'Email', 'Type', 'Tx Type', 'Amount', 'Closing Balance', 'Reason', 'Date & Time'];
      const flattened = [];
      activeList.forEach(item => {
        (item.wallet_transactions || []).forEach(wt => {
          flattened.push({
            id: wt.id,
            name: item.users?.full_name || 'Unknown',
            email: item.users?.email || '',
            type: wt.type.toUpperCase(),
            tx_type: wt.transaction_type,
            amount: wt.amount,
            balance: wt.closing_balance,
            reason: wt.reason,
            date: new Date(wt.created_at).toLocaleString('en-IN')
          });
        });
      });
      rows = flattened.map(f => [f.id, f.name, f.email, f.type, f.tx_type, f.amount, f.balance, f.reason, f.date]);
    } else if (reportType === 'refund') {
      headers = ['Refund ID', 'Order ID', 'Customer Name', 'Email', 'Refund Amount', 'Destination', 'Status', 'Date & Time'];
      const flattened = [];
      activeList.forEach(item => {
        (item.refunds || []).forEach(r => {
          flattened.push({
            id: r.id,
            order_id: r.order_id,
            name: item.users?.full_name || 'Unknown',
            email: item.users?.email || '',
            amount: r.amount,
            destination: r.destination,
            status: r.payment_status,
            date: new Date(r.created_at).toLocaleString('en-IN')
          });
        });
      });
      rows = flattened.map(f => [f.id, f.order_id, f.name, f.email, f.amount, f.destination, f.status, f.date]);
    } else if (reportType === 'cashback') {
      headers = ['Wallet Transaction ID', 'Order ID', 'Customer Name', 'Cashback Amount', 'Closing Balance', 'Status', 'Date & Time'];
      const flattened = [];
      activeList.forEach(item => {
        (item.wallet_transactions || []).filter(wt => wt.transaction_type === 'cashback').forEach(wt => {
          flattened.push({
            id: wt.id,
            order_id: wt.order_id,
            name: item.users?.full_name || 'Unknown',
            amount: wt.amount,
            balance: wt.closing_balance,
            status: wt.status,
            date: new Date(wt.created_at).toLocaleString('en-IN')
          });
        });
      });
      rows = flattened.map(f => [f.id, f.order_id, f.name, f.amount, f.balance, f.status, f.date]);
    } else if (reportType === 'breakdown') {
      headers = ['Order ID', 'Customer Name', 'Total Amount', 'Payment Method', 'Wallet Amount Used', 'COD Amount', 'Prepaid Amount', 'Final Amount Received', 'Payment Status', 'Date & Time'];
      rows = activeList.map(item => {
        const pm = getPaymentMethodClassification(item);
        const walletUsed = Number(item.wallet_amount_used || 0);
        const remaining = Number(item.remaining_payable_amount || 0);
        const isPrepaid = String(item.payment_method || '').toLowerCase() === 'prepaid';
        const codReceived = Number(item.cod_amount_received || 0);
        const finalReceived = (item.payment_method || '').toLowerCase() === 'cod' ? (walletUsed + codReceived) : Number(item.amount);
        const paymentStatus = isPrepaid ? 'Paid' : (codReceived >= remaining ? 'Collected' : 'Pending');
        return [
          item.id,
          item.users?.full_name || 'Unknown',
          item.amount,
          pm.type,
          walletUsed,
          isPrepaid ? 0 : remaining,
          isPrepaid ? remaining : 0,
          finalReceived,
          paymentStatus,
          new Date(item.created_at).toLocaleString('en-IN')
        ];
      });
    } else if (reportType === 'cod') {
      headers = ['Order ID', 'Customer Name', 'Order Total', 'Wallet Paid', 'COD Amount', 'COD Collected', 'Delivery Partner', 'Date & Time'];
      rows = activeList.filter(item => String(item.payment_method || '').toLowerCase() === 'cod').map(item => {
        const walletUsed = Number(item.wallet_amount_used || 0);
        const remaining = Number(item.remaining_payable_amount || 0);
        const codReceived = Number(item.cod_amount_received || 0);
        return [
          item.id,
          item.users?.full_name || 'Unknown',
          item.amount,
          walletUsed,
          remaining,
          codReceived,
          item.delivery_partner?.name || 'Not Assigned',
          new Date(item.created_at).toLocaleString('en-IN')
        ];
      });
    } else if (reportType === 'online') {
      headers = ['Order ID', 'Customer Name', 'Order Total', 'Wallet Paid', 'Online Paid', 'Status', 'Date & Time'];
      rows = activeList.filter(item => String(item.payment_method || '').toLowerCase() === 'prepaid').map(item => {
        const walletUsed = Number(item.wallet_amount_used || 0);
        const remaining = Number(item.remaining_payable_amount || 0);
        return [
          item.id,
          item.users?.full_name || 'Unknown',
          item.amount,
          walletUsed,
          remaining,
          item.status,
          new Date(item.created_at).toLocaleString('en-IN')
        ];
      });
    } else if (reportType === 'wallet_usage') {
      headers = ['Order ID', 'Customer Name', 'Order Total', 'Wallet Paid', 'Remaining Paid', 'Date & Time'];
      rows = activeList.filter(item => Number(item.wallet_amount_used || 0) > 0).map(item => {
        return [
          item.id,
          item.users?.full_name || 'Unknown',
          item.amount,
          item.wallet_amount_used,
          item.remaining_payable_amount,
          new Date(item.created_at).toLocaleString('en-IN')
        ];
      });
    } else {
      // Default / Revenue Summary
      headers = ['Transaction ID', 'Order ID', 'Customer Name', 'Payment Mode', 'Status', 'Delivery Partner', 'Amount', 'Date & Time'];
      rows = activeList.map(item => [
        item.id,
        item.order_id || item.id,
        item.users?.full_name || 'Unknown',
        item.mode,
        item.status,
        item.delivery_partner?.name || 'Not Assigned',
        item.amount,
        new Date(item.created_at).toLocaleString('en-IN')
      ]);
    }

    // Build CSV content
    const csvRows = [];
    csvRows.push(headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(','));
    rows.forEach(row => {
      csvRows.push(row.map(cell => `"${String(cell || '').replace(/"/g, '""')}"`).join(','));
    });

    const csvString = csvRows.join('\n');
    downloadCSV(csvString, filename);
  }

  if (loading) return <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b', fontSize: '14px' }}>Loading transactions…</div>
  if (error) return <div style={{ color: '#ef4444', background: '#fef2f2', border: '1px solid #fee2e2', padding: '16px', borderRadius: '12px', fontSize: '14px' }}>{error}</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Top Header Card */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.5px' }}>Transactions &amp; Revenue Ledger</h1>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700 }}>
              <span style={{ width: 6, height: 6, background: '#22c55e', borderRadius: '50%', display: 'inline-block', boxShadow: '0 0 6px #22c55e' }} />
              <span>Audited Database Sync</span>
            </div>
          </div>
          <p style={{ margin: '6px 0 0 0', fontSize: 14, color: '#64748b' }}>Distributor accounting dashboard, transaction logs, and daily day-closing audits.</p>
        </div>
        {!managerMode && (
          <div style={{ display: 'flex', gap: 8, background: '#f1f5f9', padding: 4, borderRadius: 8, border: '1px solid #e2e8f0' }}>
            <button style={{ padding: '6px 12px', background: '#fff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'default', display: 'flex', alignItems: 'center', gap: 6 }}>
              📊 Revenue
            </button>
            <button onClick={() => window.dispatchEvent(new CustomEvent('admin-change-tab', { detail: 'wallet-management' }))}
              style={{ padding: '6px 12px', background: 'transparent', color: '#475569', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 6 }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.color = '#0f172a' }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#475569' }}>
              👛 Wallet Mgmt
            </button>
            <button onClick={() => window.dispatchEvent(new CustomEvent('admin-change-tab', { detail: 'refund-management' }))}
              style={{ padding: '6px 12px', background: 'transparent', color: '#475569', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 6 }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.color = '#0f172a' }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#475569' }}>
              🔄 Refunds
            </button>
          </div>
        )}
      </motion.div>

      {/* Top Section: Admin Wallet Summary and Payment Split */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 350px), 1fr))', gap: 24 }}>
        {/* Admin Wallet Summary Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          style={{
            background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            color: '#fff',
            borderRadius: 16,
            padding: 24,
            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.15)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <div style={{ position: 'absolute', top: '-60px', right: '-60px', width: '180px', height: '180px', background: 'radial-gradient(circle, rgba(99, 102, 241, 0.15) 0%, transparent 70%)', pointerEvents: 'none' }} />
          <div>
            <div style={{ color: '#94a3b8', fontWeight: '700', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>🛡️</span> Admin Wallet Summary
            </div>
            <div style={{ fontSize: 32, fontWeight: 950, marginBottom: 16, display: 'flex', alignItems: 'baseline', gap: 6, letterSpacing: '-0.8px' }}>
              <span>{fmt(summary.totalWalletDebits - summary.totalWalletCredits)}</span>
              <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Balance</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px 10px', marginTop: 12 }}>
              {[
                { label: '📈 Total Credits', val: fmt(summary.totalWalletDebits) },
                { label: '📉 Total Debits', val: fmt(summary.totalWalletCredits) },
                { label: '🔄 Wallet Refunds', val: fmt(summary.totalRefundsWallet) },
                { label: '✨ Total Cashback', val: fmt(summary.totalCashback) },
                { label: '👛 Wallet Payments', val: fmt(summary.totalWalletPayments) },
                { label: '📝 Total Transactions', val: `${summary.totalWalletTransactions || 0} txns` }
              ].map(item => (
                <div key={item.label} style={{ background: 'rgba(255, 255, 255, 0.04)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 10, padding: '10px 14px' }}>
                  <div style={{ color: '#94a3b8', fontSize: 10, fontWeight: '600', marginBottom: 2 }}>{item.label}</div>
                  <div style={{ fontSize: 14, fontWeight: '800', color: '#fff' }}>{item.val}</div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Payment Split Card */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
          style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 24, boxShadow: '0 4px 12px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: '0 0 4px 0', fontSize: 16, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.3px' }}>📊 Payment Split Analysis</h3>
                <p style={{ margin: '0 0 16px 0', fontSize: 12, color: '#64748b' }}>COD vs Prepaid vs Wallet breakdown.</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10, color: '#64748b', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Dataset Revenue</div>
                <div style={{ fontSize: 20, fontWeight: '900', color: '#0f172a', marginTop: 2, letterSpacing: '-0.5px' }}>{fmt(paymentSplitTotal)}</div>
              </div>
            </div>
            <div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: '#eff6ff', color: '#2563eb', border: '1px solid #dbeafe' }}>{codPct}% COD</span>
                <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: '#f5f3ff', color: '#7c3aed', border: '1px solid #ede9fe' }}>{prepaidPct}% Prepaid</span>
                <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: '#fdf2f8', color: '#db2777', border: '1px solid #fce7f3' }}>{walletPct}% Wallet</span>
              </div>
              <div style={{ display: 'flex', height: 12, borderRadius: 999, overflow: 'hidden', background: '#f1f5f9', marginBottom: 20, border: '1px solid #e2e8f0', padding: '1px' }}>
                {Number(codPct) > 0 && <div style={{ width: `${codPct}%`, background: 'linear-gradient(90deg, #3b82f6, #1d4ed8)', borderRadius: 999 }} />}
                {Number(prepaidPct) > 0 && <div style={{ width: `${prepaidPct}%`, background: 'linear-gradient(90deg, #8b5cf6, #6d28d9)', borderRadius: 999 }} />}
                {Number(walletPct) > 0 && <div style={{ width: `${walletPct}%`, background: 'linear-gradient(90deg, #ec4899, #be185d)', borderRadius: 999 }} />}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 10, color: '#334155', fontWeight: '750', marginBottom: 4 }}>Cash on Delivery</div>
                  <div style={{ fontSize: 15, fontWeight: '800', color: '#1e293b' }}>{fmt(codDisplayAmount)}</div>
                </div>
                <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 10, color: '#334155', fontWeight: '750', marginBottom: 4 }}>Prepaid (Online)</div>
                  <div style={{ fontSize: 15, fontWeight: '800', color: '#1e293b' }}>{fmt(prepaidDisplayAmount)}</div>
                </div>
                <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 10, color: '#334155', fontWeight: '750', marginBottom: 4 }}>Wallet Paid</div>
                  <div style={{ fontSize: 15, fontWeight: '800', color: '#1e293b' }}>{fmt(walletDisplayAmount)}</div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Filters and Reports */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 24 }}>
        {/* Filters */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
          style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>🔍 Filter Audited Ledger</h3>
            <button onClick={() => { setFilters({ startDate: todayLocal, endDate: todayLocal, mode: 'all', status: 'all' }); setSearchTerm(''); setFilterCustomer(''); setFilterOrderId(''); setFilterPaymentStatus('all'); setGateError(null); }}
              style={{ padding: '6px 12px', fontSize: 12, fontWeight: '700', color: '#ff671f', background: 'transparent', border: 'none', cursor: 'pointer' }}>Reset All</button>
          </div>
          {gateError && <div style={{ padding: '12px 16px', background: '#fef3c7', border: '1px solid #fde68a', borderRadius: 8, marginBottom: 16, fontSize: 13, color: '#92400e', fontWeight: 600 }}>🔒 {gateError}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 12, marginBottom: 16 }}>
            <div><label style={{ display: 'block', marginBottom: 6, fontWeight: '700', color: '#475569', fontSize: 12 }}>Start Date</label><input type="date" value={filters.startDate} onChange={(e) => handleFilterChange('startDate', e.target.value)} style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', color: '#0f172a', fontWeight: '600' }} /></div>
            <div><label style={{ display: 'block', marginBottom: 6, fontWeight: '700', color: '#475569', fontSize: 12 }}>End Date</label><input type="date" value={filters.endDate} onChange={(e) => handleFilterChange('endDate', e.target.value)} style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', color: '#0f172a', fontWeight: '600' }} /></div>
            <div>
              <label style={{ display: 'block', marginBottom: 6, fontWeight: '700', color: '#475569', fontSize: 12 }}>Payment Method</label>
              <select value={filters.mode} onChange={(e) => handleFilterChange('mode', e.target.value)} style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, background: '#fff', boxSizing: 'border-box', color: '#0f172a', fontWeight: '600' }}>
                <option value="all">All Payment Methods</option>
                <option value="cod">Full Cash on Delivery</option>
                <option value="prepaid">Full Prepaid</option>
                <option value="wallet_only">Full Wallet</option>
                <option value="cod_wallet">COD + Wallet</option>
                <option value="prepaid_wallet">Prepaid + Wallet</option>
                <option value="wallet_transactions">Wallet Transactions</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 6, fontWeight: '700', color: '#475569', fontSize: 12 }}>Payment Status</label>
              <select value={filterPaymentStatus} onChange={(e) => setFilterPaymentStatus(e.target.value)} style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, background: '#fff', boxSizing: 'border-box', color: '#0f172a', fontWeight: '600' }}>
                <option value="all">All Payment Statuses</option>
                <option value="paid">Paid / Collected</option>
                <option value="pending">Pending</option>
                <option value="collected">Collected (COD)</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 6, fontWeight: '700', color: '#475569', fontSize: 12 }}>Customer</label>
              <input type="text" placeholder="Customer Name" value={filterCustomer} onChange={(e) => setFilterCustomer(e.target.value)} style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', color: '#0f172a', fontWeight: '600' }} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 6, fontWeight: '700', color: '#475569', fontSize: 12 }}>Order ID</label>
              <input type="text" placeholder="Order ID" value={filterOrderId} onChange={(e) => setFilterOrderId(e.target.value)} style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', color: '#0f172a', fontWeight: '600' }} />
            </div>
            {managerMode && managerNeedsPastAccessPassword && (
              <div><label style={{ display: 'block', marginBottom: 6, fontWeight: '700', color: '#475569', fontSize: 12 }}>Manager Password</label><input type="password" placeholder="Required for previous dates" value={managerPassword} onChange={(e) => setManagerPassword(e.target.value)} style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }} /></div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleApplyFilters} style={{ width: '100%', padding: '11px 20px', background: '#0f172a', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer', boxShadow: '0 4px 10px rgba(15,23,42,0.15)' }}>Apply Filters</button>
          </div>
        </motion.div>

        {/* Reports & Export */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
          style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.02)', display: 'flex', flexDirection: 'column', justifyBetween: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>📥 Reports &amp; Secure Export</h3>
              <span style={{ fontSize: 10, fontWeight: 800, background: '#e0e7ff', color: '#4338ca', padding: '2px 8px', borderRadius: 999 }}>AES-256</span>
            </div>
            <p style={{ margin: '0 0 16px 0', fontSize: 12, color: '#64748b' }}>Download billing audits, ledger tables and tax invoice sheets.</p>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', marginBottom: 6, fontWeight: '700', color: '#475569', fontSize: 12 }}>Select Report Type</label>
              <select value={activeReportType} onChange={(e) => setActiveReportType(e.target.value)} style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, background: '#fff', color: '#0f172a', fontWeight: '600' }}>
                <option value="revenue">Revenue Summary Report</option>
                <option value="wallet">Wallet Transactions Report</option>
                <option value="cod">COD Collections Report</option>
                <option value="online">Online Payments Report</option>
                <option value="refund">Refund Report</option>
                <option value="cashback">Cashback Report</option>
                <option value="wallet_usage">Wallet Usage Report</option>
                <option value="breakdown">Payment Breakdown Report</option>
              </select>
            </div>

            {!managerMode && (
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', marginBottom: 6, fontWeight: '700', color: '#475569', fontSize: 12 }}>🛡️ Admin Authorization Password</label>
                <input type="password" placeholder="Enter password (ASHI2005)" value={password} onChange={(e) => setPassword(e.target.value)} style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }} />
              </div>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => handleExportData('pdf')} style={{ flex: 1, padding: '10px 16px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 2px 6px rgba(239,68,68,0.15)' }}>
                📄 PDF
              </button>
              <button onClick={() => handleExportData('csv')} style={{ flex: 1, padding: '10px 16px', background: '#10b981', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 2px 6px rgba(16,185,129,0.15)' }}>
                📊 Excel (CSV)
              </button>
            </div>
            {!managerMode && (
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <button onClick={handleEmailReport} style={{ flex: 1, padding: '10px 16px', background: '#6366f1', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, transition: 'all 0.2s', boxShadow: '0 2px 6px rgba(99,102,241,0.15)' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#4f46e5'}
                  onMouseLeave={(e) => e.currentTarget.style.background = '#6366f1'}>
                  📧 Email Report
                </button>
                <button onClick={() => setShowClosingModal(true)} style={{ flex: 1, padding: '10px 16px', background: '#059669', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, transition: 'all 0.2s', boxShadow: '0 2px 6px rgba(5,150,105,0.15)' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#047857'}
                  onMouseLeave={(e) => e.currentTarget.style.background = '#059669'}>
                  🔒 Day Closing
                </button>
              </div>
            )}
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 12, textAlign: 'center', fontWeight: '500' }}>
              Exports respect the active Date Range &amp; filter segments.
            </div>
          </div>
        </motion.div>
      </div>

      {/* Local Search Input */}
      <div style={{ position: 'relative', width: '100%' }}>
        <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 15 }}>🔍</span>
        <input type="text" placeholder="Search by customer, order ID, payment status, delivery partner..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
          style={{ padding: '12px 14px 12px 38px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, width: '100%', boxSizing: 'border-box', boxShadow: '0 1px 3px rgba(0,0,0,0.02)', outline: 'none', transition: 'all 0.2s', background: '#fff', color: '#0f172a', fontWeight: '500' }} />
      </div>

      {/* Audited Transaction Table Ledger */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
        style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>Audited Revenue Ledger</h3>
          <span style={{ fontSize: 10, fontWeight: 800, background: '#f1f5f9', color: '#475569', padding: '4px 10px', borderRadius: 6, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            📋 Ledger System
          </span>
        </div>
        {paginatedTransactions.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0', fontSize: '13px' }}>📭 No transactions found for the selected period.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 1200 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  <th style={{ width: 30 }}></th>
                  {['ORDER ID', 'CUSTOMER', 'PAYMENT TYPE', 'ORDER TOTAL', 'WALLET AMOUNT', 'COD AMOUNT', 'ONLINE AMT', 'REFUNDED', 'CASHBACK', 'PAY STATUS', 'TX STATUS', 'DATE & TIME'].map(h => <th key={h} style={{ textAlign: ['ORDER TOTAL', 'WALLET AMOUNT', 'COD AMOUNT', 'ONLINE AMT', 'REFUNDED', 'CASHBACK'].includes(h) ? 'right' : 'left', padding: '12px 8px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.5px' }}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {paginatedTransactions.map((tx) => {
                  const isExpanded = expandedRowId === tx.id
                  const walletUsed = Number(tx.wallet_amount_used || 0)
                  const remaining = Number(tx.remaining_payable_amount || 0)
                  const isPrepaid = String(tx.payment_method || tx.mode || '').toLowerCase() === 'prepaid'
                  const codReceived = Number(tx.cod_amount_received || 0)
                  const total = Number(tx.amount || 0)
                  const pm = getPaymentMethodClassification(tx)

                  // Compute refund and cashback amounts
                  const refundAmt = (tx.refunds || []).filter(r => r.payment_status === 'completed').reduce((sum, r) => sum + Number(r.amount || 0), 0)
                  const cashbackAmt = (tx.wallet_transactions || []).filter(wt => wt.transaction_type === 'cashback').reduce((sum, wt) => sum + Number(wt.amount || 0), 0)

                  // Compute payment status label
                  const payStatus = isPrepaid ? 'Paid' : (codReceived >= remaining ? 'Collected' : 'Pending')

                  const statusColors = {
                    'Paid': { bg: '#ecfdf5', color: '#065f46', border: '#a7f3d0' },
                    'Collected': { bg: '#ecfdf5', color: '#065f46', border: '#a7f3d0' },
                    'Pending': { bg: '#fffbeb', color: '#b45309', border: '#fde68a' }
                  }
                  const payColor = statusColors[payStatus] || { bg: '#f1f5f9', color: '#475569', border: '#e2e8f0' }

                  return (
                    <React.Fragment key={tx.id}>
                      <tr
                        style={{ borderBottom: '1px solid #e2e8f0', transition: 'all 0.2s', cursor: 'pointer', background: isExpanded ? '#f8fafc' : 'transparent' }}
                        onClick={() => setExpandedRowId(isExpanded ? null : tx.id)}
                        onMouseEnter={(e) => { if (!isExpanded) e.currentTarget.style.background = '#f8fafc' }}
                        onMouseLeave={(e) => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}
                      >
                        <td style={{ padding: '12px 8px', textAlign: 'center', fontSize: 10, color: '#64748b' }}>
                          {isExpanded ? '▼' : '▶'}
                        </td>
                        <td style={{ padding: '12px 8px', fontWeight: '700', color: '#ff671f', fontFamily: 'monospace' }}>#{String(tx.id).slice(0, 8)}</td>
                        <td style={{ padding: '12px 8px', color: '#1e293b', fontWeight: '750' }}>{tx.users?.full_name || 'Unknown'}</td>
                        <td style={{ padding: '12px 8px' }}>
                          <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: pm.badgeBg, color: pm.badgeColor, border: '1px solid rgba(0,0,0,0.03)' }}>
                            {pm.label}
                          </span>
                        </td>
                        <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: '850', color: '#0f172a' }}>{fmt(total)}</td>
                        <td style={{ padding: '12px 8px', textAlign: 'right', color: walletUsed > 0 ? '#1e293b' : '#94a3b8', fontWeight: walletUsed > 0 ? '600' : '400' }}>{walletUsed > 0 ? fmt(walletUsed) : '—'}</td>
                        <td style={{ padding: '12px 8px', textAlign: 'right', color: (!isPrepaid && remaining > 0) ? '#1e293b' : '#94a3b8', fontWeight: (!isPrepaid && remaining > 0) ? '600' : '400' }}>{(!isPrepaid && remaining > 0) ? fmt(remaining) : '—'}</td>
                        <td style={{ padding: '12px 8px', textAlign: 'right', color: (isPrepaid && remaining > 0) ? '#1e293b' : '#94a3b8', fontWeight: (isPrepaid && remaining > 0) ? '600' : '400' }}>{(isPrepaid && remaining > 0) ? fmt(remaining) : '—'}</td>
                        <td style={{ padding: '12px 8px', textAlign: 'right', color: refundAmt > 0 ? '#ef4444' : '#94a3b8', fontWeight: refundAmt > 0 ? '700' : '400' }}>{refundAmt > 0 ? fmt(refundAmt) : '—'}</td>
                        <td style={{ padding: '12px 8px', textAlign: 'right', color: cashbackAmt > 0 ? '#10b981' : '#94a3b8', fontWeight: cashbackAmt > 0 ? '700' : '400' }}>{cashbackAmt > 0 ? fmt(cashbackAmt) : '—'}</td>
                        <td style={{ padding: '12px 8px' }}>
                          <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: payColor.bg, color: payColor.color, border: `1px solid ${payColor.border}` }}>
                            {payStatus}
                          </span>
                        </td>
                        <td style={{ padding: '12px 8px', color: '#475569', fontWeight: '600' }}>{tx.status}</td>
                        <td style={{ padding: '12px 8px', color: '#64748b', fontSize: 11, fontWeight: '500' }}>{new Date(tx.created_at).toLocaleDateString('en-IN')} {new Date(tx.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }).toLowerCase()}</td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={13} style={{ padding: 0, borderBottom: '1px solid #e2e8f0' }}>
                            <div style={{ background: '#f8fafc', padding: '20px 24px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>

                              {/* Column 1: Order Payment Breakdown */}
                              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                                <h4 style={{ margin: '0 0 12px 0', fontSize: 13, fontWeight: 800, color: '#0f172a', borderBottom: '1px solid #f1f5f9', paddingBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span>📦</span> Order Payment Breakdown
                                </h4>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}><span style={{ color: '#64748b' }}>Order ID:</span><span style={{ fontFamily: 'monospace', fontWeight: '700', color: '#ff671f' }}>#{tx.id}</span></div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}><span style={{ color: '#64748b' }}>Customer:</span><span style={{ fontWeight: '700', color: '#1e293b' }}>{tx.users?.full_name || 'Unknown'}</span></div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}><span style={{ color: '#64748b' }}>Order Total:</span><span style={{ fontWeight: '800' }}>{fmt(total)}</span></div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}><span style={{ color: '#64748b' }}>Payment Method:</span><span style={{ textTransform: 'uppercase', fontWeight: '700', color: '#475569' }}>{tx.payment_method || 'COD'}</span></div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}><span style={{ color: '#64748b' }}>Wallet Amount Used:</span><span>{fmt(walletUsed)}</span></div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}><span style={{ color: '#64748b' }}>COD Amount:</span><span>{fmt(isPrepaid ? 0 : remaining)}</span></div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}><span style={{ color: '#64748b' }}>Prepaid Amount:</span><span>{fmt(isPrepaid ? remaining : 0)}</span></div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #cbd5e1', paddingTop: 8 }}><span style={{ color: '#0f172a', fontWeight: '700' }}>Final Amount Received:</span><span style={{ color: '#10b981', fontWeight: '900' }}>{fmt(isPrepaid ? total : (walletUsed + codReceived))}</span></div>
                                </div>
                              </div>

                              {/* Column 2: Wallet Transaction Details */}
                              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                                <h4 style={{ margin: '0 0 12px 0', fontSize: 13, fontWeight: 800, color: '#0f172a', borderBottom: '1px solid #f1f5f9', paddingBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span>👛</span> Wallet Activity
                                </h4>
                                {(!tx.wallet_transactions || tx.wallet_transactions.length === 0) ? (
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 160, color: '#94a3b8' }}>
                                    <div style={{ fontSize: 28, marginBottom: 6 }}>👛</div>
                                    <div style={{ fontSize: 12, fontWeight: '600' }}>No wallet activity logged</div>
                                  </div>
                                ) : (
                                  <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, paddingRight: '2px' }}>
                                    {tx.wallet_transactions.map((wt, wIdx) => {
                                      const prevBal = wt.type === 'debit' ? Number(wt.closing_balance) + Number(wt.amount) : Number(wt.closing_balance) - Number(wt.amount);
                                      return (
                                        <div key={wt.id} style={{ borderBottom: wIdx < tx.wallet_transactions.length - 1 ? '1px dashed #cbd5e1' : 'none', paddingBottom: 10 }}>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Tx ID:</span><span style={{ fontFamily: 'monospace', fontWeight: '600' }}>#{wt.id.slice(0, 8)}</span></div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                              <span style={{ color: '#64748b' }}>Flow:</span>
                                              <span style={{ fontWeight: '700', color: wt.type === 'debit' ? '#10b981' : '#ef4444' }}>
                                                {wt.type === 'debit' ? 'CREDIT (Admin)' : 'DEBIT (Admin)'}
                                              </span>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Amount:</span><span style={{ fontWeight: '800' }}>{fmt(wt.amount)}</span></div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Prev Balance:</span><span>{fmt(prevBal)}</span></div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>New Balance:</span><span style={{ fontWeight: '700', color: '#1e293b' }}>{fmt(wt.closing_balance)}</span></div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Notes:</span><span style={{ color: '#334155', fontWeight: '500' }}>{wt.transaction_type} ({wt.status})</span></div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {/* Column 3: Payment Method Breakdown */}
                              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                                <h4 style={{ margin: '0 0 12px 0', fontSize: 13, fontWeight: 800, color: '#0f172a', borderBottom: '1px solid #f1f5f9', paddingBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span>💳</span> Payment Classification
                                </h4>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                  <div style={{ display: 'inline-flex', alignSelf: 'flex-start', padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 700, color: pm.badgeColor, background: pm.badgeBg, border: '1px solid rgba(0,0,0,0.03)' }}>
                                    Type: {pm.label}
                                  </div>

                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                                    {pm.details.map((det) => (
                                      <div key={det.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}>
                                        <span style={{ color: '#64748b', fontWeight: '500' }}>{det.label}</span>
                                        <span style={{ color: '#1e293b', fontWeight: '700' }}>{det.value}</span>
                                      </div>
                                    ))}
                                  </div>
                                  {tx.delivery_partner?.name && (
                                    <div style={{ marginTop: 8, padding: '10px 14px', background: '#eff6ff', borderRadius: 8, border: '1px solid #dbeafe' }}>
                                      <div style={{ fontSize: 10, color: '#1e40af', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: 2 }}>Assigned Partner</div>
                                      <div style={{ fontSize: 12, color: '#1e293b', fontWeight: '800' }}>{tx.delivery_partner.name}</div>
                                    </div>
                                  )}
                                </div>
                              </div>

                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 20, borderTop: '1px solid #e2e8f0', flexWrap: 'wrap', gap: 12 }}>
              <span style={{ fontSize: 13, color: '#64748b', fontWeight: '500' }}>Showing {Math.min(pageSize, paginatedTransactions.length)} of {filteredTransactions.length} records</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setPage(Math.max(1, currentPage - 1))} disabled={currentPage === 1} style={{ padding: '8px 16px', background: currentPage === 1 ? '#f1f5f9' : '#fff', border: '1px solid #cbd5e1', borderRadius: 8, color: currentPage === 1 ? '#94a3b8' : '#334155', fontSize: 13, fontWeight: '700', cursor: currentPage === 1 ? 'not-allowed' : 'pointer' }}>Previous</button>
                <button onClick={() => setPage(Math.min(totalPages, currentPage + 1))} disabled={currentPage === totalPages} style={{ padding: '8px 16px', background: currentPage === totalPages ? '#f1f5f9' : '#fff', border: '1px solid #cbd5e1', borderRadius: 8, color: currentPage === totalPages ? '#94a3b8' : '#334155', fontSize: 13, fontWeight: '700', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer' }}>Next</button>
              </div>
            </div>
          </div>
        )}
      </motion.div>

      {/* Daily Day Closing & Audit Modal */}
      {showClosingModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }}>
          <div style={{ background: '#ffffff', borderRadius: 16, width: '90%', maxWidth: 540, boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.15)', display: 'flex', flexDirection: 'column', maxHeight: '90vh', border: '1px solid #e2e8f0' }}>

            {/* Modal Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)', borderTopLeftRadius: 16, borderTopRightRadius: 16, color: '#fff' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>📅 Daily Day Closing &amp; Audit</h3>
                <p style={{ margin: '4px 0 0 0', fontSize: 11, color: '#94a3b8' }}>Audit cash collections, match COD, and file daily report.</p>
              </div>
              <button onClick={() => setShowClosingModal(false)} style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 20, cursor: 'pointer', fontWeight: 'bold' }}>&times;</button>
            </div>

            {/* Modal Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
              <button
                onClick={() => setClosingActiveTab('perform')}
                style={{ flex: 1, padding: '12px 16px', background: 'transparent', border: 'none', borderBottom: closingActiveTab === 'perform' ? '3px solid #ff671f' : 'none', color: closingActiveTab === 'perform' ? '#ff671f' : '#64748b', fontSize: 13, fontWeight: 700, cursor: 'pointer', outline: 'none' }}
              >
                🔒 Perform Closing
              </button>
              <button
                onClick={() => {
                  setClosingActiveTab('history');
                  fetchClosingHistory();
                }}
                style={{ flex: 1, padding: '12px 16px', background: 'transparent', border: 'none', borderBottom: closingActiveTab === 'history' ? '3px solid #ff671f' : 'none', color: closingActiveTab === 'history' ? '#ff671f' : '#64748b', fontSize: 13, fontWeight: 700, cursor: 'pointer', outline: 'none' }}
              >
                📋 Settlement History Logs
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>

              {closingActiveTab === 'history' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Day Settlement History (Last 15 Days)</h4>
                  {closingHistoryLoading ? (
                    <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b', fontSize: 13 }}>Loading history logs...</div>
                  ) : closingHistory.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px 0', color: '#94a3b8', fontSize: 13 }}>No settlement history records found.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
                      {closingHistory.map(row => {
                        const isClosed = row.status === 'closed'
                        return (
                          <div key={row.date} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                                {new Date(row.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                              </span>
                              {isClosed ? (
                                <span style={{ fontSize: 11, color: '#64748b' }}>
                                  Cash: {fmt(row.totalCash)} | Expected: {fmt(row.expectedCod)}
                                </span>
                              ) : (
                                <span style={{ fontSize: 11, color: '#94a3b8' }}>No collections audited yet</span>
                              )}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{
                                padding: '4px 8px',
                                borderRadius: 6,
                                fontSize: 10,
                                fontWeight: 800,
                                background: isClosed ? '#dcfce7' : '#fef3c7',
                                color: isClosed ? '#15803d' : '#d97706'
                              }}>
                                {isClosed ? 'CLOSED' : 'PENDING'}
                              </span>

                              {isClosed ? (
                                <button
                                  onClick={() => handleDownloadClosingPdf(row.date)}
                                  style={{ padding: '6px 10px', background: '#ff671f', color: '#fff', border: 'none', borderRadius: 6, fontSize: 11, fontWeight: 750, cursor: 'pointer' }}
                                >
                                  📄 PDF
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    setClosingDate(row.date);
                                    setClosingActiveTab('perform');
                                  }}
                                  style={{ padding: '6px 10px', background: '#0f172a', color: '#fff', border: 'none', borderRadius: 6, fontSize: 11, fontWeight: 750, cursor: 'pointer' }}
                                >
                                  🔒 Close Day
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {isDayAlreadyClosed && (
                    <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 8, padding: 12, display: 'flex', alignItems: 'center', gap: 10, color: '#991b1b', fontSize: 13, fontWeight: 600 }}>
                      <span style={{ fontSize: 16 }}>⚠️</span>
                      <span>Day closing has already been completed for this date. Duplicates are blocked.</span>
                    </div>
                  )}

                  {/* Date Selector & Metrics */}
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center', background: '#f8fafc', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b' }}>CLOSING DATE</span>
                      <input type="date" value={closingDate} onChange={(e) => setClosingDate(e.target.value)} style={{ padding: '6px 10px', borderRadius: 6, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none', color: '#0f172a', fontWeight: '600' }} />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, textAlign: 'right' }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b' }}>EXPECTED COD CASH</span>
                      {closingLoadingMetrics ? (
                        <span style={{ fontSize: 13, color: '#94a3b8' }}>Loading...</span>
                      ) : (
                        <span style={{ fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
                          {fmt(closingMetrics.expectedCod)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Cash Denominations Table */}
                  <div>
                    <h4 style={{ margin: '0 0 8px 0', fontSize: 13, fontWeight: 800, color: '#0f172a' }}>Denomination Note Calculator</h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8, maxHeight: 180, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8, padding: 8 }}>
                      {[500, 200, 100, 50, 20, 10, 5, 2, 1].map(val => (
                        <div key={val} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f8fafc', padding: '4px 8px', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                          <span style={{ fontSize: 12, fontWeight: 800, width: 42, color: '#475569' }}>₹{val}</span>
                          <input
                            type="number"
                            min="0"
                            placeholder="Qty"
                            value={denominations[val]}
                            disabled={isDayAlreadyClosed}
                            onChange={(e) => {
                              const qty = e.target.value;
                              setDenominations(prev => ({ ...prev, [val]: qty }));
                            }}
                            style={{ width: '100%', padding: '4px 6px', borderRadius: 4, border: '1px solid #cbd5e1', fontSize: 12, outline: 'none', fontWeight: '600', color: '#0f172a' }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Realtime Matching Status */}
                  <div style={{ background: totalDenomCash === closingMetrics.actualCod ? '#f0fdf4' : '#fff7ed', border: `1px solid ${totalDenomCash === closingMetrics.actualCod ? '#bbf7d0' : '#ffedd5'}`, padding: 12, borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: totalDenomCash === closingMetrics.actualCod ? '#15803d' : '#c2410c' }}>
                        AUDITED CASH TOTAL
                      </div>
                      <div style={{ fontSize: 20, fontWeight: 900, color: totalDenomCash === closingMetrics.actualCod ? '#166534' : '#9a3412' }}>
                        {fmt(totalDenomCash)}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 10, color: '#64748b', fontWeight: '600' }}>
                        Status
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: totalDenomCash === closingMetrics.actualCod ? '#16a34a' : '#d97706', display: 'flex', alignItems: 'center', gap: 4 }}>
                        {totalDenomCash === closingMetrics.actualCod ? (
                          <><span>✅</span> Matched</>
                        ) : (
                          <><span>⚠️</span> Diff: {fmt(totalDenomCash - closingMetrics.actualCod)}</>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Remarks */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ fontSize: 12, fontWeight: 800, color: '#334155' }}>Settlement Notes / Remarks</label>
                    <textarea
                      placeholder="Provide comments, note reasons for discrepancy if any..."
                      value={closingRemarks}
                      disabled={isDayAlreadyClosed}
                      onChange={(e) => setClosingRemarks(e.target.value)}
                      style={{ minHeight: 60, padding: 10, borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12, outline: 'none', resize: 'vertical', color: '#0f172a', fontWeight: '500' }}
                    />
                  </div>

                  {/* Password Prompt */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ fontSize: 12, fontWeight: 800, color: '#334155' }}>Admin Authorization Password</label>
                    <input
                      type="password"
                      placeholder="Enter password (ASHI2005) to authorize closing"
                      value={closingPassword}
                      disabled={isDayAlreadyClosed}
                      onChange={(e) => setClosingPassword(e.target.value)}
                      style={{ padding: '8px 12px', borderRadius: 6, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none' }}
                    />
                  </div>
                </>
              )}

            </div>

            {/* Modal Footer */}
            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: 12, background: '#f8fafc', borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }}>
              {closingActiveTab === 'history' ? (
                <button
                  onClick={() => setShowClosingModal(false)}
                  style={{ padding: '8px 20px', background: '#0f172a', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', color: '#fff', cursor: 'pointer' }}
                >
                  Close
                </button>
              ) : (
                <>
                  <button
                    onClick={() => setShowClosingModal(false)}
                    style={{ padding: '8px 16px', background: 'transparent', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, fontWeight: '700', color: '#475569', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSubmitClosing}
                    disabled={closingSubmitting || closingLoadingMetrics || !closingPassword || isDayAlreadyClosed}
                    style={{
                      padding: '8px 20px',
                      background: (closingSubmitting || closingLoadingMetrics || !closingPassword || isDayAlreadyClosed) ? '#94a3b8' : '#ff671f',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: 8,
                      fontSize: 13,
                      fontWeight: '700',
                      cursor: (closingSubmitting || closingLoadingMetrics || !closingPassword || isDayAlreadyClosed) ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      boxShadow: (closingSubmitting || closingLoadingMetrics || !closingPassword || isDayAlreadyClosed) ? 'none' : '0 4px 10px rgba(255, 103, 31, 0.2)'
                    }}
                  >
                    {closingSubmitting ? 'Processing Closing...' : 'Submit & Email Settlement'}
                  </button>
                </>
              )}
            </div>

          </div>
        </div>
      )}
    </div>
  )
}

// ─── Collection Settlement Sub-tab ────────────────────────────────────────────
function CollectionSettlementContent({ managerMode }) {
  const { adminKey } = useSafeAdminAuth()
  const managerToken = localStorage.getItem('manager_token')
  const apiHeaders = managerMode ? { 'x-manager-token': managerToken } : { 'x-admin-api-key': adminKey }
  const apiPrefix = managerMode ? '/api/manager' : '/api/admin'

  const [settlements, setSettlements] = useState([])
  const [settledOrders, setSettledOrders] = useState(() => { try { return JSON.parse(localStorage.getItem('settledOrders') || '[]') } catch (_) { return [] } })
  const [deliveryPartners, setDeliveryPartners] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedPartner, setSelectedPartner] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [cashReceived, setCashReceived] = useState('')
  const [settlementNote, setSettlementNote] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyItems, setHistoryItems] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState(null)
  const [viewSettledTab, setViewSettledTab] = useState(false)

  // Dashboard Blocking Management State
  const [blockingConfig, setBlockingConfig] = useState({ blockTime: '17:30', isEnabled: true })
  const [blockingLoading, setBlockingLoading] = useState(true)
  const [blockingError, setBlockingError] = useState(null)
  const [accessKeys, setAccessKeys] = useState([])
  const [selectedPartnerForKey, setSelectedPartnerForKey] = useState('')
  const [generatingKey, setGeneratingKey] = useState(false)
  const [generatedKeyDisplay, setGeneratedKeyDisplay] = useState(null)
  const [blockingTab, setBlockingTab] = useState('config') // 'config' or 'keys'
  const [blockingSuccess, setBlockingSuccess] = useState(null)
  const [currentTime, setCurrentTime] = useState(new Date())
  const [blockingUpdating, setBlockingUpdating] = useState(false)

  useEffect(() => { localStorage.setItem('settledOrders', JSON.stringify(settledOrders)) }, [settledOrders])

  useEffect(() => {
    if (managerMode && !managerToken) return
    if (!managerMode && !adminKey) return
    fetchDeliveryPartners()
    fetchSettlements(settledOrders)
    if (!managerMode) {
      fetchBlockingConfig()
      fetchAccessKeys()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey, managerToken, managerMode])

  useEffect(() => { setSelectedIds([]); setCashReceived('') }, [selectedPartner, startDate, endDate])

  useEffect(() => {
    const auth = managerMode ? managerToken : adminKey
    if (auth && settledOrders.length > 0) fetchSettlements(settledOrders)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settledOrders])

  // Helper functions for dashboard blocking
  const getTimeUntilBlock = () => {
    const [blockHours, blockMinutes] = blockingConfig.blockTime.split(':')
    const blockDate = new Date(currentTime)
    blockDate.setHours(parseInt(blockHours), parseInt(blockMinutes), 0)

    if (blockDate < currentTime) {
      blockDate.setDate(blockDate.getDate() + 1)
    }

    const diff = blockDate - currentTime
    const hours = Math.floor(diff / (1000 * 60 * 60))
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
    const seconds = Math.floor((diff % (1000 * 60)) / 1000)

    return { hours, minutes, seconds, totalMs: diff }
  }

  const isCurrentlyBlocked = () => {
    if (!blockingConfig.isEnabled) return false
    const [blockHours, blockMinutes] = blockingConfig.blockTime.split(':')
    const blockDate = new Date(currentTime)
    blockDate.setHours(parseInt(blockHours), parseInt(blockMinutes), 0)
    return currentTime >= blockDate
  }

  const countdownDisplay = getTimeUntilBlock()

  // Update current time every second for real-time display
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  async function fetchBlockingConfig() {
    try {
      setBlockingLoading(true)
      const res = await fetch(`${API_BASE}/api/dashboard-blocking/dashboard-blocking`)
      if (!res.ok) throw new Error('Failed to fetch blocking config')
      const data = await res.json()
      const [hours, minutes] = data.blockTime.split(':')
      setBlockingConfig({
        blockTime: `${hours}:${minutes}`,
        isEnabled: data.isEnabled
      })
    } catch (err) {
      console.error(err)
      setBlockingError(err.message)
    } finally {
      setBlockingLoading(false)
    }
  }

  async function fetchAccessKeys() {
    try {
      const res = await fetch(`${API_BASE}/api/dashboard-blocking/admin/access-keys`, { headers: apiHeaders })
      if (!res.ok) throw new Error('Failed to fetch access keys')
      const data = await res.json()
      setAccessKeys(data.keys || [])
    } catch (err) {
      console.error(err)
    }
  }

  async function handleUpdateBlockTime() {
    try {
      setBlockingUpdating(true)
      setBlockingSuccess(null)
      const [hours, minutes] = blockingConfig.blockTime.split(':')
      const res = await fetch(`${API_BASE}/api/dashboard-blocking/admin/dashboard-blocking`, {
        method: 'PATCH',
        headers: {
          ...apiHeaders,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          blockTime: `${hours}:${minutes}:00`,
          isEnabled: blockingConfig.isEnabled
        })
      })

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 503) {
          throw new Error('Database not initialized. Please run the dashboard blocking migration first. See DASHBOARD_BLOCKING_SETUP.md')
        }
        throw new Error(data.error || data.message || 'Failed to update block time')
      }

      setBlockingSuccess('✅ Configuration updated successfully! Changes will take effect immediately.')
      setTimeout(() => setBlockingSuccess(null), 4000)
      await fetchBlockingConfig()
    } catch (err) {
      setBlockingError('❌ ' + err.message)
      setTimeout(() => setBlockingError(null), 4000)
    } finally {
      setBlockingUpdating(false)
    }
  }

  async function handleGenerateAccessKey() {
    if (!selectedPartnerForKey) {
      alert('❌ Please select a delivery partner')
      return
    }
    try {
      setGeneratingKey(true)
      const res = await fetch(`${API_BASE}/api/dashboard-blocking/admin/generate-access-key`, {
        method: 'POST',
        headers: {
          ...apiHeaders,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          partnerId: selectedPartnerForKey,
          expiryHours: 24
        })
      })

      if (!res.ok) {
        const errorData = await res.json()
        if (res.status === 503) {
          const setupMsg = 'Database not initialized. Please run the setup.'
          alert('❌ ' + setupMsg)
          throw new Error(setupMsg)
        }
        throw new Error(errorData.error || 'Failed to generate access key')
      }

      const data = await res.json()
      setGeneratedKeyDisplay(data)

      try {
        await navigator.clipboard.writeText(data.accessKey)
      } catch (clipboardError) {
        console.error('Failed to copy to clipboard:', clipboardError)
      }

      setTimeout(() => {
        setGeneratedKeyDisplay(null)
        setSelectedPartnerForKey('')
        fetchAccessKeys()
      }, 5000)
    } catch (err) {
      alert('❌ ' + err.message)
    } finally {
      setGeneratingKey(false)
    }
  }

  async function handleRevokeAccessKey(keyId) {
    if (!confirm('Are you sure you want to revoke this access key?')) return
    try {
      const res = await fetch(`${API_BASE}/api/dashboard-blocking/admin/access-keys/${keyId}`, {
        method: 'DELETE',
        headers: apiHeaders
      })
      if (!res.ok) throw new Error('Failed to revoke access key')
      await fetchAccessKeys()
      alert('✅ Access key revoked')
    } catch (err) {
      alert('❌ ' + err.message)
    }
  }

  async function fetchDeliveryPartners() {
    try {
      const res = await fetch(`${API_BASE}${apiPrefix}/delivery-partners`, { headers: apiHeaders })
      if (!res.ok) return
      const data = await res.json()
      setDeliveryPartners(Array.isArray(data) ? data : [])
    } catch (_) {}
  }

  async function fetchSettlements(currentSettled = settledOrders) {
    setLoading(true); setError(null)
    try {
      const params = new URLSearchParams()
      if (startDate) params.append('startDate', startDate)
      if (endDate) params.append('endDate', endDate)
      if (selectedPartner !== 'all') params.append('partnerId', selectedPartner)
      const res = await fetch(`${API_BASE}${apiPrefix}/transactions/settlement?${params.toString()}`, { headers: apiHeaders })
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || 'Failed to fetch settlements') }
      const data = await res.json()
      const settledIds = currentSettled.map((s) => s.id)
      setSettlements(Array.isArray(data) ? data.filter((item) => !settledIds.includes(item.id)) : [])
    } catch (err) { setError(err.message) } finally { setLoading(false) }
  }

  async function fetchHistory() {
    setHistoryLoading(true); setHistoryError(null)
    try {
      const params = new URLSearchParams()
      if (selectedPartner !== 'all') params.append('partnerId', selectedPartner)
      params.append('limit', '20')
      const res = await fetch(`${API_BASE}${apiPrefix}/transactions/settlement/history?${params.toString()}`, { headers: apiHeaders })
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || 'Failed to fetch history') }
      const data = await res.json()
      setHistoryItems(Array.isArray(data) ? data : [])
    } catch (err) { setHistoryError(err.message) } finally { setHistoryLoading(false) }
  }

  const isVerified = managerMode ? true : adminPassword === 'ASHI2005'
  const visibleSettlements = selectedPartner === 'all' ? settlements : settlements.filter((s) => s.delivery_partner_id === selectedPartner)
  const visibleSettledOrders = selectedPartner === 'all' ? settledOrders : settledOrders.filter((s) => s.delivery_partner_id === selectedPartner)
  const totalAssigned = visibleSettlements.reduce((sum, s) => sum + Number(s.amount_assigned || 0), 0)
  const pendingRemittance = totalAssigned
  const totalSettledAmount = visibleSettledOrders.reduce((sum, s) => sum + Number(s.amount_assigned || 0), 0)
  const todayKey = new Date().toLocaleDateString('en-CA')
  const todaysCollections = visibleSettlements.filter((s) => new Date(s.collection_date || s.created_at).toLocaleDateString('en-CA') === todayKey).reduce((sum, s) => sum + Number(s.amount_collected || 0), 0)
  const progressPct = pendingRemittance > 0 ? Math.min(100, Math.round((todaysCollections / pendingRemittance) * 100)) : 0
  const remainingToCollect = Math.max(0, pendingRemittance - todaysCollections)

  const isAmountEqual = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) < 0.01
  const getOrderAmount = (order) => Number(order?.amount_assigned || order?.amount || 0)
  const getOrderCollectedAmount = (order) => Number(order?.amount_collected || 0)
  const getOrderTodaysCollection = (order) => {
    const orderDateKey = new Date(order?.collection_date || order?.created_at).toLocaleDateString('en-CA')
    return orderDateKey === todayKey ? getOrderCollectedAmount(order) : 0
  }

  // Settlement unlock is evaluated per-order (not against overall assigned totals).
  const isSettlementUnlockedForOrder = (order) => {
    const orderAmount = getOrderAmount(order)
    if (orderAmount <= 0) return false
    const collectedAmount = getOrderCollectedAmount(order)
    const todaysCollectionForOrder = getOrderTodaysCollection(order)
    return isAmountEqual(collectedAmount, orderAmount) || isAmountEqual(todaysCollectionForOrder, orderAmount)
  }

  const unlockableVisibleSettlements = visibleSettlements.filter((s) => isSettlementUnlockedForOrder(s))
  const selectedItems = visibleSettlements.filter((s) => selectedIds.includes(s.id) && isSettlementUnlockedForOrder(s))
  const selectedUnlockableIds = selectedItems.map((s) => s.id)
  const selectedTotal = selectedItems.reduce((sum, s) => sum + Number(s.amount_assigned || 0), 0)
  const cashReceivedValue = Number(cashReceived || 0)
  const difference = cashReceivedValue - selectedTotal

  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => {
        const order = visibleSettlements.find((s) => s.id === id)
        return order && isSettlementUnlockedForOrder(order)
      })
      if (next.length === prev.length && next.every((id, idx) => id === prev[idx])) return prev
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleSettlements, todayKey])

  async function handleCompleteSettlement() {
    if (!isVerified || selectedItems.length === 0 || selectedPartner === 'all') return
    try {
      const payload = {
        delivery_partner_id: selectedPartner,
        delivery_partner_name: deliveryPartners.find((dp) => dp.id === selectedPartner)?.name,
        items: selectedItems.map((s) => ({ order_id: s.order_id, user_name: s.user_name || null, amount_assigned: s.amount_assigned || 0, amount_collected: s.amount_collected || 0, collection_date: s.collection_date || s.created_at })),
        total_assigned: selectedTotal,
        total_collected: selectedItems.reduce((sum, s) => sum + Number(s.amount_collected || 0), 0),
        total_settled: selectedTotal, cash_received: cashReceivedValue, difference, note: settlementNote
      }
      const res = await fetch(`${API_BASE}${apiPrefix}/transactions/settlement/complete`, { method: 'POST', headers: { ...apiHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || 'Failed to complete settlement') }
      alert('✅ Settlement completed successfully!')
      const settled = selectedItems.map((s) => ({ ...s, settled_at: new Date().toISOString() }))
      setSettledOrders((prev) => [...prev, ...settled])
      setSettlements((prev) => prev.filter((s) => !selectedUnlockableIds.includes(s.id)))
      await fetchHistory()
      setSelectedIds([]); setCashReceived(''); setSettlementNote(''); setAdminPassword(''); setHistoryOpen(true)
    } catch (err) { alert(err.message) }
  }

  async function handleReportDiscrepancy() {
    if (!isVerified || selectedItems.length === 0 || selectedPartner === 'all' || difference === 0) return
    try {
      const payload = {
        delivery_partner_id: selectedPartner,
        delivery_partner_name: deliveryPartners.find((dp) => dp.id === selectedPartner)?.name,
        expected_amount: selectedTotal, received_amount: cashReceivedValue,
        discrepancy_amount: Math.abs(difference), discrepancy_type: difference > 0 ? 'overage' : 'shortage',
        description: settlementNote || `${difference > 0 ? 'overage' : 'shortage'} of ₹${Math.abs(difference).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
        items: selectedItems.map((s) => ({ order_id: s.order_id, user_name: s.user_name || null, amount_assigned: s.amount_assigned || 0, amount_collected: s.amount_collected || 0, collection_date: s.collection_date || s.created_at }))
      }
      const res = await fetch(`${API_BASE}${apiPrefix}/transactions/settlement/discrepancy`, { method: 'POST', headers: { ...apiHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || 'Failed to report discrepancy') }
      alert('✅ Discrepancy reported successfully!')
      await fetchHistory()
      setSelectedIds([]); setCashReceived(''); setSettlementNote(''); setAdminPassword(''); setHistoryOpen(true)
    } catch (err) { alert(err.message) }
  }

  if (loading) return <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b', fontSize: '14px' }}>Loading settlement data…</div>
  if (error) return <div style={{ color: '#ef4444', background: '#fef2f2', border: '1px solid #fee2e2', padding: '16px', borderRadius: '12px', fontSize: '14px' }}>{error}</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.5px' }}>Collection Settlement &amp; Reconciliation</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: 13, color: '#64748b' }}>Reconcile COD payments from delivery partners.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => { const next = !historyOpen; setHistoryOpen(next); if (next) fetchHistory() }}
            style={{ padding: '8px 14px', border: '1px solid #cbd5e1', background: '#fff', borderRadius: 8, fontSize: 12, fontWeight: '700', color: '#334155', cursor: 'pointer' }}>History Log</button>
          {settledOrders.length > 0 && <button
            onClick={() => { if (confirm('Clear all settled orders?')) { setSettledOrders([]); localStorage.removeItem('settledOrders'); fetchSettlements([]) } }}
            style={{ padding: '8px 14px', border: '1px solid #fecaca', background: '#fef2f2', borderRadius: 8, fontSize: 12, fontWeight: '700', color: '#b91c1c', cursor: 'pointer' }}>Reset Settled ({settledOrders.length})</button>}
        </div>
      </motion.div>

      {/* Dashboard Blocking Management Section */}
      {!managerMode && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: '#fff',
            borderRadius: '12px',
            padding: '24px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
            border: '1px solid #e2e8f0',
            marginBottom: '16px'
          }}
        >
          {/* Header */}
          <div style={{ marginBottom: '20px', paddingBottom: '16px', borderBottom: '2px solid #f3f4f6' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <div style={{
                width: '40px',
                height: '40px',
                background: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px'
              }}>
                🔐
              </div>
              <div>
                <h3 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: '800', color: '#0a1d53' }}>
                  Delivery Dashboard Access Control
                </h3>
                <p style={{ margin: '0', fontSize: '13px', color: '#64748b', fontWeight: '500' }}>
                  Manage daily blocking schedule and generate access keys for partners
                </p>
              </div>
            </div>
          </div>

          {/* Tab Navigation */}
          <div style={{
            display: 'flex',
            gap: '8px',
            marginBottom: '20px',
            borderBottom: '1px solid #e5e7eb',
            paddingBottom: '0'
          }}>
            <button
              onClick={() => setBlockingTab('config')}
              style={{
                padding: '10px 14px',
                background: blockingTab === 'config' ? 'linear-gradient(135deg, #3b82f6 0%, #1e40af 100%)' : 'transparent',
                border: 'none',
                borderRadius: '8px 8px 0 0',
                color: blockingTab === 'config' ? '#fff' : '#6b7280',
                fontWeight: blockingTab === 'config' ? '600' : '500',
                cursor: 'pointer',
                fontSize: '13px',
                transition: 'all 0.2s ease'
              }}
            >
              ⚙️ Block Configuration
            </button>
            <button
              onClick={() => setBlockingTab('keys')}
              style={{
                padding: '10px 14px',
                background: blockingTab === 'keys' ? 'linear-gradient(135deg, #3b82f6 0%, #1e40af 100%)' : 'transparent',
                border: 'none',
                borderRadius: '8px 8px 0 0',
                color: blockingTab === 'keys' ? '#fff' : '#6b7280',
                fontWeight: blockingTab === 'keys' ? '600' : '500',
                cursor: 'pointer',
                fontSize: '13px',
                transition: 'all 0.2s ease'
              }}
            >
              🔑 Access Keys <span style={{ fontWeight: '750', marginLeft: '4px' }}>({accessKeys.length})</span>
            </button>
          </div>

          {/* Block Configuration Tab */}
          {blockingTab === 'config' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {/* Status Bar */}
              <div style={{
                background: isCurrentlyBlocked()
                  ? 'linear-gradient(135deg, #fca5a5 0%, #f87171 100%)'
                  : 'linear-gradient(135deg, #a7f3d0 0%, #6ee7b7 100%)',
                padding: '14px 18px',
                borderRadius: '8px',
                marginBottom: '16px',
                color: isCurrentlyBlocked() ? '#7f1d1d' : '#046a38',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                border: isCurrentlyBlocked() ? '1px solid #fecaca' : '1px solid #bbf7d0'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '20px' }}>{isCurrentlyBlocked() ? '🔒' : '🔓'}</span>
                  <div>
                    <div style={{ fontSize: '12px', opacity: '0.9' }}>Current Status</div>
                    <div style={{ fontSize: '15px', fontWeight: '800' }}>
                      {isCurrentlyBlocked() ? '🔴 DASHBOARD LOCKED' : '🟢 DASHBOARD OPEN'}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '11px', opacity: 0.9 }}>Current Time</div>
                  <div style={{ fontSize: '16px', fontWeight: '750', fontFamily: 'monospace' }}>
                    {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </div>
                </div>
              </div>

              {/* Main Configuration Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                {/* Time Input Section */}
                <div style={{
                  background: '#f9fafb',
                  padding: '20px',
                  borderRadius: '12px',
                  border: '1.5px solid #cbd5e1',
                  transition: 'all 0.2s'
                }}>
                  <label style={{
                    display: 'block',
                    marginBottom: '4px',
                    fontSize: '12px',
                    fontWeight: '800',
                    color: '#0a1d53',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}>
                    ⏰ Daily Block Time
                  </label>
                  <p style={{
                    fontSize: '12px',
                    color: '#64748b',
                    marginBottom: '10px',
                    marginTop: 0
                  }}>
                    Set the time when delivery dashboard auto-locks
                  </p>
                  <input
                    type="time"
                    value={blockingConfig.blockTime}
                    onChange={(e) => setBlockingConfig({ ...blockingConfig, blockTime: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: '8px',
                      background: '#fff',
                      color: '#0a1d53',
                      fontSize: '15px',
                      fontWeight: '700',
                      boxSizing: 'border-box',
                      transition: 'all 0.2s ease',
                      cursor: 'pointer',
                      fontFamily: 'monospace',
                      outline: 'none'
                    }}
                  />

                  {/* Quick Preset Buttons */}
                  <div style={{ marginTop: '12px' }}>
                    <p style={{ fontSize: '11px', fontWeight: '750', color: '#64748b', marginBottom: '6px', marginTop: 0 }}>
                      Quick Presets:
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                      {['17:30', '18:00', '18:30', '19:00', '19:30', '20:00'].map((time) => (
                        <button
                          key={time}
                          type="button"
                          onClick={() => setBlockingConfig({ ...blockingConfig, blockTime: time })}
                          style={{
                            padding: '6px 8px',
                            background: blockingConfig.blockTime === time
                              ? 'linear-gradient(135deg, #3b82f6 0%, #1e40af 100%)'
                              : '#fff',
                            border: blockingConfig.blockTime === time
                              ? '1.5px solid #1e40af'
                              : '1px solid #d1d5db',
                            borderRadius: '6px',
                            color: blockingConfig.blockTime === time ? '#fff' : '#334155',
                            fontWeight: '700',
                            fontSize: '11px',
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                          }}
                        >
                          {time}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Countdown & Status Section */}
                <div style={{
                  background: blockingConfig.isEnabled ? '#f0fdf4' : '#fef2f2',
                  padding: '20px',
                  borderRadius: '12px',
                  border: blockingConfig.isEnabled ? '1.5px solid #bbf7d0' : '1.5px solid #fecaca',
                  transition: 'all 0.2s'
                }}>
                  <label style={{
                    display: 'block',
                    marginBottom: '4px',
                    fontSize: '12px',
                    fontWeight: '800',
                    color: '#0a1d53',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}>
                    {blockingConfig.isEnabled ? '🟢 Active Status' : '🔴 Inactive Status'}
                  </label>
                  <p style={{
                    fontSize: '12px',
                    color: '#64748b',
                    marginBottom: '12px',
                    marginTop: 0
                  }}>
                    {blockingConfig.isEnabled
                      ? 'Dashboard blocking is currently enabled'
                      : 'Dashboard blocking is currently disabled'
                    }
                  </p>

                  {/* Countdown Timer */}
                  {blockingConfig.isEnabled && (
                    <div style={{
                      background: '#fff',
                      padding: '12px',
                      borderRadius: '8px',
                      marginBottom: '12px',
                      border: '1px solid #cbd5e1'
                    }}>
                      <div style={{ fontSize: '11px', fontWeight: '750', color: '#64748b', marginBottom: '6px' }}>
                        Time Until Lock
                      </div>
                      <div style={{
                        fontSize: '22px',
                        fontWeight: '800',
                        fontFamily: 'monospace',
                        color: '#1d4ed8',
                        textAlign: 'center'
                      }}>
                        {String(countdownDisplay.hours).padStart(2, '0')}:{String(countdownDisplay.minutes).padStart(2, '0')}:{String(countdownDisplay.seconds).padStart(2, '0')}
                      </div>
                    </div>
                  )}

                  {/* Enable/Disable Toggle */}
                  <button
                    type="button"
                    onClick={() => setBlockingConfig({ ...blockingConfig, isEnabled: !blockingConfig.isEnabled })}
                    style={{
                      width: '100%',
                      padding: '11px 14px',
                      background: blockingConfig.isEnabled
                        ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                        : 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#fff',
                      fontWeight: '800',
                      cursor: 'pointer',
                      fontSize: '13px',
                      transition: 'all 0.2s ease',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px'
                    }}
                  >
                    {blockingConfig.isEnabled ? '✓ ENABLED' : '✕ DISABLED'}
                  </button>
                </div>
              </div>

              {/* Alerts */}
              {blockingSuccess && (
                <div style={{
                  background: '#f0fdf4',
                  color: '#046a38',
                  padding: '12px 14px',
                  borderRadius: '8px',
                  border: '1px solid #bbf7d0',
                  marginBottom: '12px',
                  fontWeight: '700',
                  fontSize: '13px'
                }}>
                  {blockingSuccess}
                </div>
              )}

              {blockingError && (
                <div style={{
                  background: '#fef2f2',
                  color: '#e31b23',
                  padding: '12px 14px',
                  borderRadius: '8px',
                  border: '1px solid #fecaca',
                  marginBottom: '12px',
                  fontWeight: '700',
                  fontSize: '13px'
                }}>
                  {blockingError}
                </div>
              )}

              {/* Save Configuration Button */}
              <button
                type="button"
                onClick={handleUpdateBlockTime}
                disabled={blockingUpdating}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  background: blockingUpdating
                    ? '#cbd5e1'
                    : 'linear-gradient(135deg, #0a1d53 0%, #1d4ed8 100%)',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#fff',
                  fontWeight: '800',
                  cursor: blockingUpdating ? 'not-allowed' : 'pointer',
                  fontSize: '13px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px'
                }}
              >
                {blockingUpdating ? '⏳ Saving...' : '💾 Save Configuration'}
              </button>
            </motion.div>
          )}

          {/* Access Keys Tab */}
          {blockingTab === 'keys' && (
            <div>
              {/* Blocking Status Alert */}
              {!isCurrentlyBlocked() && blockingConfig.isEnabled && (
                <div style={{
                  background: '#fffbeb',
                  border: '1.5px solid #fde68a',
                  borderRadius: 12,
                  padding: 14,
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12
                }}>
                  <div style={{ fontSize: 24 }}>⏳</div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 750, color: '#b45309', marginBottom: 2 }}>
                      Access Key Generation Locked
                    </div>
                    <div style={{ fontSize: 12, color: '#b45309', fontWeight: '500' }}>
                      Access keys can only be generated after blocking time ({blockingConfig.blockTime}). Current time: {currentTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <div style={{ fontSize: 11, color: '#d97706', marginTop: 4, fontWeight: 700 }}>
                      ⏱️ Time until unlock: {String(countdownDisplay.hours).padStart(2, '0')}:{String(countdownDisplay.minutes).padStart(2, '0')}:{String(countdownDisplay.seconds).padStart(2, '0')}
                    </div>
                  </div>
                </div>
              )}

              {!blockingConfig.isEnabled && (
                <div style={{
                  background: '#fef2f2',
                  border: '1.5px solid #fecaca',
                  borderRadius: 12,
                  padding: 14,
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12
                }}>
                  <div style={{ fontSize: 24 }}>🔓</div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 750, color: '#e31b23', marginBottom: 2 }}>
                      Dashboard Blocking Disabled
                    </div>
                    <div style={{ fontSize: 12, color: '#e31b23', fontWeight: '500' }}>
                      Access key generation is disabled because blocking is not enabled. Please enable blocking in the configuration tab first.
                    </div>
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginBottom: 16, alignItems: 'flex-end' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 700, color: '#0a1d53' }}>Select Delivery Partner</label>
                  <select
                    value={selectedPartnerForKey}
                    onChange={(e) => setSelectedPartnerForKey(e.target.value)}
                    disabled={!isCurrentlyBlocked() || !blockingConfig.isEnabled}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: 8,
                      background: (!isCurrentlyBlocked() || !blockingConfig.isEnabled) ? '#f1f5f9' : '#fff',
                      color: '#0a1d53',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: (!isCurrentlyBlocked() || !blockingConfig.isEnabled) ? 'not-allowed' : 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">-- Choose Partner --</option>
                    {deliveryPartners.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name || p.phone} ({p.phone})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateAccessKey}
                  disabled={!selectedPartnerForKey || generatingKey || !isCurrentlyBlocked() || !blockingConfig.isEnabled}
                  style={{
                    padding: '11px 16px',
                    background: selectedPartnerForKey && !generatingKey && isCurrentlyBlocked() && blockingConfig.isEnabled
                      ? 'linear-gradient(135deg, #0a1d53 0%, #1d4ed8 100%)'
                      : '#cbd5e1',
                    border: 'none',
                    borderRadius: 8,
                    color: '#fff',
                    fontWeight: '800',
                    cursor: selectedPartnerForKey && !generatingKey && isCurrentlyBlocked() && blockingConfig.isEnabled ? 'pointer' : 'not-allowed',
                    fontSize: 13,
                    transition: 'all 0.2s ease',
                    height: '42px',
                    boxSizing: 'border-box'
                  }}
                >
                  {generatingKey ? '⏳ Generating...' : (!isCurrentlyBlocked() || !blockingConfig.isEnabled) ? '🔒 Locked' : '🔑 Generate Key'}
                </button>
              </div>

              {generatedKeyDisplay && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  style={{
                    background: '#f0fdf4',
                    border: '2px solid #10b981',
                    borderRadius: 12,
                    padding: 16,
                    marginBottom: 16
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#046a38' }}>✅ Access Key Generated Successfully!</div>
                    <div style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#10b981',
                      background: '#fff',
                      padding: '4px 10px',
                      borderRadius: 999,
                      border: '1px solid #bbf7d0'
                    }}>
                      📋 Copied!
                    </div>
                  </div>
                  <div
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(generatedKeyDisplay.accessKey)
                        alert('✅ Access key copied to clipboard!')
                      } catch (err) {
                        alert('❌ Failed to copy')
                      }
                    }}
                    style={{
                      background: '#fff',
                      padding: '12px',
                      borderRadius: 8,
                      fontFamily: 'monospace',
                      fontSize: 18,
                      fontWeight: 750,
                      letterSpacing: '2px',
                      textAlign: 'center',
                      color: '#0a1d53',
                      border: '2px dashed #10b981',
                      marginBottom: 10,
                      cursor: 'pointer'
                    }}
                  >
                    {generatedKeyDisplay.accessKey}
                  </div>
                  <div style={{ fontSize: 11, color: '#046a38', fontWeight: 600 }}>
                    🕐 Expires in 24 hours • Partner: {generatedKeyDisplay.partnerName}
                  </div>
                </motion.div>
              )}

              {accessKeys.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '16px', color: '#64748b', fontSize: 12, fontWeight: '600' }}>
                  No active access keys. Generate one above.
                </div>
              ) : (
                <div style={{ background: '#f8fafc', borderRadius: 8, padding: 12, border: '1px solid #cbd5e1' }}>
                  <div style={{ fontSize: 12, fontWeight: '800', marginBottom: 10, color: '#0a1d53', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Active Access Keys</div>
                  {accessKeys.map(key => (
                    <div
                      key={key.id}
                      style={{
                        background: '#fff',
                        padding: '10px 12px',
                        borderRadius: 8,
                        marginBottom: 8,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 12,
                        border: '1px solid #cbd5e1'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 750, marginBottom: 4, color: '#0a1d53' }}>{key.partnerName}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          <span
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(key.accessKey)
                                alert('✅ Access key copied to clipboard!')
                              } catch (err) {
                                alert('❌ Failed to copy')
                              }
                            }}
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              color: '#1d4ed8',
                              background: '#eff6ff',
                              padding: '2px 6px',
                              borderRadius: 4,
                              cursor: 'pointer'
                            }}
                          >
                            {key.accessKey}
                          </span> • Expires: {new Date(key.expiresAt).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => handleRevokeAccessKey(key.id)}
                          style={{
                            padding: '6px 12px',
                            background: '#e31b23',
                            border: 'none',
                            borderRadius: 6,
                            color: '#fff',
                            fontSize: 11,
                            fontWeight: '700',
                            cursor: 'pointer',
                            boxShadow: '0 2px 6px rgba(227,27,35,0.15)'
                          }}
                        >
                          Revoke
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </motion.div>
      )}

      {/* History panel */}
      {historyOpen && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>Settlement Receipts History Log</div>
          {historyLoading && <div style={{ color: '#64748b', fontSize: 12 }}>Loading history…</div>}
          {historyError && <div style={{ color: '#ef4444', fontSize: 12 }}>{historyError}</div>}
          {!historyLoading && !historyError && historyItems.length === 0 && <div style={{ color: '#94a3b8', fontSize: 12 }}>No settlement receipts found.</div>}
          {!historyLoading && !historyError && historyItems.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead><tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', background: '#f8fafc' }}>
                  {['Receipt ID', 'Partner', 'Pending Remittance', 'Cash Received', 'Difference', 'Date'].map((h, i) => <th key={h} style={{ textAlign: i >= 2 && i <= 4 ? 'right' : 'left', padding: '8px' }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {historyItems.map((r) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 700, color: '#ff671f' }}>#{r.id.slice(0, 8)}</td>
                      <td style={{ padding: '10px 8px', fontWeight: '600', color: '#1e293b' }}>{r.delivery_partner_name || 'Unknown'}</td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700 }}>{fmt(r.total_assigned)}</td>
                      <td style={{ padding: '10px 8px', textAlign: 'right' }}>{fmt(r.cash_received)}</td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', color: Number(r.difference || 0) === 0 ? '#10b981' : '#f59e0b', fontWeight: '750' }}>{fmt(r.difference)}</td>
                      <td style={{ padding: '10px 8px', color: '#64748b' }}>{new Date(r.created_at).toLocaleDateString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      )}

      {/* Summary stats */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
        style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 16, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: 8, letterSpacing: '0.5px' }}>Delivery Partner Filter</div>
          <select value={selectedPartner} onChange={(e) => setSelectedPartner(e.target.value)}
            style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, background: '#fff', color: '#0f172a', fontWeight: '600' }}>
            <option value="all">All Partners</option>
            {deliveryPartners.map((dp) => <option key={dp.id} value={dp.id}>{dp.name}{dp.delivery_partner_id ? ` (ID: ${dp.delivery_partner_id})` : ''}</option>)}
          </select>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, color: '#10b981', fontSize: 12, fontWeight: '600' }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: '#10b981', display: 'inline-block' }} />
            Active Route Shift
          </div>
        </div>
        {[
          { label: 'Pending Remittance', val: fmt(pendingRemittance), note: 'Total collection due' },
          { label: 'Today\'s Collections', val: fmt(todaysCollections), tag: `${progressPct}% target`, note: 'Processed today' },
          { label: 'Remaining to Collect', val: fmt(remainingToCollect), tag: remainingToCollect === 0 ? '✓ Complete' : null, note: 'Remaining ledger' },
          { label: 'Settlement Status', val: totalSettledAmount > 0 ? '✓ Partially Settled' : 'Pending', note: visibleSettledOrders.length > 0 ? `${visibleSettledOrders.length} batches settled` : 'No batches' },
          { label: 'Total Settled Amount', val: fmt(totalSettledAmount), note: `${visibleSettledOrders.length} orders reconciled` }
        ].map((item, index) => (
          <div key={item.label} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>{item.label}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <span style={{ fontSize: 20, fontWeight: 850, color: '#0f172a', letterSpacing: '-0.3px' }}>{item.val}</span>
              {item.tag && <span style={{ fontSize: 10, fontWeight: 800, color: '#10b981', background: '#ecfdf5', padding: '2px 6px', borderRadius: 999 }}>{item.tag}</span>}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4, fontWeight: '500' }}>{item.note}</div>
          </div>
        ))}
      </motion.div>

      {/* Pending Collection Tasks */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
        style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <span style={{ fontSize: 20 }}>📋</span>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Pending Collection Tasks</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>Orders assigned for partner collection ({visibleSettlements.length} tasks)</div>
          </div>
        </div>
        {visibleSettlements.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: 12, background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 12 }}>No pending collection tasks.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  {['ORDER ID', 'RETAILER', 'ASSIGNMENT DATE', 'AMOUNT ASSIGNED', 'STATUS'].map((h, i) => (
                    <th key={h} style={{ textAlign: i === 3 ? 'right' : i === 4 ? 'center' : 'left', padding: '10px 8px', fontSize: 11, fontWeight: 700, color: '#64748b' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleSettlements.map((s, idx) => (
                  <tr key={s.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 8px', fontWeight: 700, color: '#ff671f', fontFamily: 'monospace' }}>#ORD-{String(s.order_id || '').slice(0, 8)}</td>
                    <td style={{ padding: '12px 8px' }}>
                      <div style={{ color: '#1e293b', fontWeight: 700 }}>{s.user_name || 'Unknown'}</div>
                      <div style={{ color: '#94a3b8', fontSize: 11 }}>Partner ID: {s.delivery_partner_id || 'Not Assigned'}</div>
                    </td>
                    <td style={{ padding: '12px 8px', color: '#64748b', fontWeight: '500' }}>{new Date(s.collection_date || s.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>{fmt(s.amount_assigned)}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}><span style={{ padding: '4px 10px', borderRadius: 6, fontSize: 10, fontWeight: 800, background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>⏳ Pending</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Settlement Workspace */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}
        style={{ display: 'grid', gridTemplateColumns: !viewSettledTab ? 'repeat(auto-fit, minmax(min(100%, 350px), 1fr))' : '1fr', gap: 24, alignItems: 'start' }}>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => setViewSettledTab(false)} style={{ padding: '6px 12px', background: !viewSettledTab ? '#0f172a' : 'transparent', color: !viewSettledTab ? '#fff' : '#64748b', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer' }}>Unsettled ({visibleSettlements.length})</button>
              <button onClick={() => setViewSettledTab(true)} style={{ padding: '6px 12px', background: viewSettledTab ? '#10b981' : 'transparent', color: viewSettledTab ? '#fff' : '#64748b', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer' }}>Settled ({visibleSettledOrders.length})</button>
            </div>
            <span style={{ fontSize: 11, color: '#64748b', padding: '4px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 999, fontWeight: '600' }}>{visibleSettlements.length} Assigned Orders</span>
          </div>

          {!viewSettledTab && visibleSettlements.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#10b981', marginBottom: 4 }}>✓ All Collections Reconciled</div>
              <div style={{ fontSize: 12 }}>No pending collection tasks remain.</div>
            </div>
          ) : viewSettledTab && visibleSettledOrders.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>No settled collections in logs.</div>
          ) : !viewSettledTab ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <th style={{ padding: '10px 6px', textAlign: 'left' }}>
                      <input
                        type="checkbox"
                        checked={unlockableVisibleSettlements.length > 0 && selectedItems.length === unlockableVisibleSettlements.length}
                        onChange={(e) => setSelectedIds(e.target.checked ? unlockableVisibleSettlements.map((s) => s.id) : [])}
                        style={{ cursor: 'pointer' }}
                      />
                    </th>
                    {['ORDER ID', 'RETAILER NAME', 'COLLECTION DATE', 'ORDER AMOUNT'].map((h, i) => <th key={h} style={{ textAlign: i === 3 ? 'right' : 'left', padding: '10px 6px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visibleSettlements.map((s, idx) => {
                    const orderAmount = getOrderAmount(s)
                    const collectedAmount = getOrderCollectedAmount(s)
                    const todaysCollectionForOrder = getOrderTodaysCollection(s)
                    const isUnlocked = isSettlementUnlockedForOrder(s)

                    return (
                      <tr key={s.id || idx} style={{ borderBottom: '1px solid #f1f5f9', background: isUnlocked ? '#ffffff' : '#fafafa' }}>
                        <td style={{ padding: '12px 6px' }}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            disabled={!isUnlocked}
                            onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id))}
                            style={{ cursor: isUnlocked ? 'pointer' : 'not-allowed', opacity: isUnlocked ? 1 : 0.45 }}
                          />
                        </td>
                        <td style={{ padding: '12px 6px', fontWeight: 700, color: '#ff671f', fontFamily: 'monospace' }}>#ORD-{String(s.order_id || '').slice(0, 8)}</td>
                        <td style={{ padding: '12px 6px' }}>
                          <div style={{ color: '#1e293b', fontWeight: 700 }}>{s.user_name || 'Unknown'}</div>
                          <div style={{ color: '#94a3b8', fontSize: 11 }}>Sector 14 Area</div>
                        </td>
                        <td style={{ padding: '12px 6px', color: '#64748b', fontWeight: '500' }}>{new Date(s.collection_date || s.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} {new Date(s.collection_date || s.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }).toLowerCase()}</td>
                        <td style={{ padding: '12px 6px', textAlign: 'right' }}>
                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{fmt(orderAmount)}</div>
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>Collected: {fmt(collectedAmount)}</div>
                          <div style={{ fontSize: 11, marginTop: 4, color: isUnlocked ? '#10b981' : '#d97706', fontWeight: '700' }}>
                            {isUnlocked ? '🔓 Unlock Ready' : `🔒 Locked (Today: ${fmt(todaysCollectionForOrder)})`}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead><tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', background: '#f8fafc' }}>
                  {['Order ID', 'Retailer', 'Settlement Date', 'Amount Settled', 'Status'].map((h, i) => <th key={h} style={{ textAlign: i === 3 ? 'right' : i === 4 ? 'center' : 'left', padding: '10px 8px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {visibleSettledOrders.map((s, idx) => (
                    <tr key={s.id || idx} style={{ borderBottom: '1px solid #f1f5f9', background: '#ffffff' }}>
                      <td style={{ padding: '12px 8px', fontWeight: 700, fontFamily: 'monospace' }}>#ORD-{String(s.order_id || '').slice(0, 8)}</td>
                      <td style={{ padding: '12px 8px', fontWeight: '600' }}>{s.user_name || 'Unknown'}</td>
                      <td style={{ padding: '12px 8px', color: '#64748b' }}>{new Date(s.settled_at || s.collection_date || new Date()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</td>
                      <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>{fmt(s.amount_assigned)}</td>
                      <td style={{ padding: '12px 8px', textAlign: 'center' }}><span style={{ fontSize: 10, fontWeight: 800, color: '#15803d', background: '#dcfce7', padding: '4px 10px', borderRadius: 6, border: '1px solid #bbf7d0' }}>✓ Settled</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {!viewSettledTab && (
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
            {selectedItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '30px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 32 }}>🔒</span>
                <h4 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#991b1b' }}>Settlement Locked</h4>
                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>Select at least one unlocked order checkbox from the list to populate details.</p>
                <div style={{ padding: '6px 12px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fee2e2', borderRadius: 8, fontSize: 11, fontWeight: '700', marginTop: 10 }}>
                  Ready to audit: {unlockableVisibleSettlements.length} order(s)
                </div>
              </div>
            ) : (
              <>
                <h4 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>Reconciliation Check</h4>
                <div style={{ fontSize: 12, color: '#10b981', marginBottom: 14, fontWeight: '700' }}>Reconciling {selectedItems.length} select order(s)</div>
                
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13, color: '#475569', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}><span style={{ fontWeight: '500' }}>Total Expected Cash</span><span style={{ fontWeight: 800, color: '#0f172a' }}>{fmt(selectedTotal)}</span></div>
                  <div style={{ fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 6 }}>Cash Remitted by Partner</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ padding: '8px 10px', border: '1.5px solid #cbd5e1', borderRadius: 8, background: '#fff', fontSize: 12, fontWeight: '700' }}>₹</div>
                    <input type="number" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} placeholder="Enter cash total" style={{ flex: 1, padding: '8px 10px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 12, fontWeight: '600', color: '#0f172a' }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: 13, borderTop: '1px dashed #cbd5e1', paddingTop: 8 }}><span style={{ color: '#475569', fontWeight: '500' }}>Audit Discrepancy Difference</span><span style={{ fontWeight: 800, color: difference === 0 ? '#10b981' : '#d97706' }}>{fmt(difference)}</span></div>
                </div>
                
                <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Settlement Note</div>
                <textarea value={settlementNote} onChange={(e) => setSettlementNote(e.target.value)} rows={2} placeholder="Note shift collections, physical cash state..."
                  style={{ width: '100%', padding: '8px 10px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 12, resize: 'vertical', marginBottom: 12, boxSizing: 'border-box', color: '#0f172a', fontWeight: '500' }} />

                {!managerMode && (
                  <>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Admin Key Authorization</div>
                    <input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="Enter password to authorize"
                      style={{ width: '100%', padding: '8px 10px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 12, marginBottom: 14, boxSizing: 'border-box' }} />
                  </>
                )}

                <button onClick={handleCompleteSettlement} disabled={!isVerified || selectedItems.length === 0 || selectedPartner === 'all'}
                  style={{ width: '100%', padding: '11px 14px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: (!isVerified || selectedItems.length === 0 || selectedPartner === 'all') ? 'not-allowed' : 'pointer', background: (!isVerified || selectedItems.length === 0 || selectedPartner === 'all') ? '#cbd5e1' : 'linear-gradient(135deg, #1e293b, #0f172a)', color: (!isVerified || selectedItems.length === 0 || selectedPartner === 'all') ? '#94a3b8' : '#fff', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}>
                  Complete Settlement &amp; Issue Receipt
                </button>
                <button onClick={handleReportDiscrepancy} disabled={!isVerified || selectedItems.length === 0 || selectedPartner === 'all' || difference === 0}
                  style={{ width: '100%', padding: '9px 12px', border: '1px solid', borderRadius: 8, fontSize: 12, fontWeight: '700', marginTop: 8, cursor: (!isVerified || difference === 0) ? 'not-allowed' : 'pointer', background: (!isVerified || difference === 0) ? '#f1f5f9' : '#fffbeb', borderColor: (!isVerified || difference === 0) ? '#cbd5e1' : '#fde68a', color: (!isVerified || difference === 0) ? '#94a3b8' : '#b45309' }}>
                  Report Collection Discrepancy
                </button>
              </>
            )}
          </div>
        )}
      </motion.div>
    </div>
  )
}

// ─── Warehouse Settlement Sub-tab ─────────────────────────────────────────────
function WarehouseSettlementContent({ managerMode }) {
  const { adminKey } = useSafeAdminAuth()
  const managerToken = localStorage.getItem('manager_token')
  const apiHeaders = managerMode ? { 'x-manager-token': managerToken } : { 'x-admin-api-key': adminKey }
  const apiPrefix = managerMode ? '/api/manager' : '/api/admin'

  const [settlements, setSettlements] = useState([])
  const [settledOrders, setSettledOrders] = useState(() => { try { return JSON.parse(localStorage.getItem('settledWarehouseOrders') || '[]') } catch (_) { return [] } })
  const [warehouses, setWarehouses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedWarehouse, setSelectedWarehouse] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [cashReceived, setCashReceived] = useState('')
  const [settlementNote, setSettlementNote] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyItems, setHistoryItems] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState(null)
  const [viewSettledTab, setViewSettledTab] = useState(false)

  useEffect(() => { localStorage.setItem('settledWarehouseOrders', JSON.stringify(settledOrders)) }, [settledOrders])

  useEffect(() => {
    if (managerMode && !managerToken) return
    if (!managerMode && !adminKey) return
    fetchWarehouses()
    fetchSettlements(settledOrders)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey, managerToken, managerMode])

  useEffect(() => { setSelectedIds([]); setCashReceived('') }, [selectedWarehouse, startDate, endDate])

  useEffect(() => {
    const auth = managerMode ? managerToken : adminKey
    if (auth && settledOrders.length > 0) fetchSettlements(settledOrders)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settledOrders])

  async function fetchWarehouses() {
    try {
      const res = await fetch(`${API_BASE}${apiPrefix}/warehouses`, { headers: apiHeaders })
      if (!res.ok) return
      const data = await res.json()
      setWarehouses(Array.isArray(data) ? data : [])
    } catch (_) {}
  }

  async function fetchSettlements(currentSettled = settledOrders) {
    setLoading(true); setError(null)
    try {
      const params = new URLSearchParams()
      if (startDate) params.append('startDate', startDate)
      if (endDate) params.append('endDate', endDate)
      if (selectedWarehouse !== 'all') params.append('warehouseId', selectedWarehouse)
      const res = await fetch(`${API_BASE}${apiPrefix}/transactions/warehouse-settlement?${params.toString()}`, { headers: apiHeaders })
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || 'Failed to fetch warehouse settlements') }
      const data = await res.json()
      const settledIds = currentSettled.map((s) => s.id)
      setSettlements(Array.isArray(data) ? data.filter((item) => !settledIds.includes(item.id)) : [])
    } catch (err) { setError(err.message) } finally { setLoading(false) }
  }

  async function fetchHistory() {
    setHistoryLoading(true); setHistoryError(null)
    try {
      const params = new URLSearchParams()
      if (selectedWarehouse !== 'all') params.append('warehouseId', selectedWarehouse)
      params.append('limit', '20')
      const res = await fetch(`${API_BASE}${apiPrefix}/transactions/warehouse-settlement/history?${params.toString()}`, { headers: apiHeaders })
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || 'Failed to fetch history') }
      const data = await res.json()
      setHistoryItems(Array.isArray(data) ? data : [])
    } catch (err) { setHistoryError(err.message) } finally { setHistoryLoading(false) }
  }

  const isVerified = managerMode ? true : adminPassword === 'ASHI2005'
  const visibleSettlements = selectedWarehouse === 'all' ? settlements : settlements.filter((s) => s.warehouse_id === selectedWarehouse)
  const visibleSettledOrders = selectedWarehouse === 'all' ? settledOrders : settledOrders.filter((s) => s.warehouse_id === selectedWarehouse)
  const totalAssigned = visibleSettlements.reduce((sum, s) => sum + Number(s.amount_assigned || 0), 0)
  const pendingRemittance = totalAssigned
  const totalSettledAmount = visibleSettledOrders.reduce((sum, s) => sum + Number(s.amount_assigned || 0), 0)
  const todayKey = new Date().toLocaleDateString('en-CA')
  const todaysCollections = visibleSettlements.filter((s) => new Date(s.collection_date || s.created_at).toLocaleDateString('en-CA') === todayKey).reduce((sum, s) => sum + Number(s.amount_collected || 0), 0)
  const progressPct = pendingRemittance > 0 ? Math.min(100, Math.round((todaysCollections / pendingRemittance) * 100)) : 0
  const remainingToCollect = Math.max(0, pendingRemittance - todaysCollections)

  const isAmountEqual = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) < 0.01
  const getOrderAmount = (order) => Number(order?.amount_assigned || order?.amount || 0)
  const getOrderCollectedAmount = (order) => Number(order?.amount_collected || 0)
  const getOrderTodaysCollection = (order) => {
    const orderDateKey = new Date(order?.collection_date || order?.created_at).toLocaleDateString('en-CA')
    return orderDateKey === todayKey ? getOrderCollectedAmount(order) : 0
  }

  const isSettlementUnlockedForOrder = (order) => {
    const orderAmount = getOrderAmount(order)
    if (orderAmount <= 0) return false
    const collectedAmount = getOrderCollectedAmount(order)
    const todaysCollectionForOrder = getOrderTodaysCollection(order)
    return isAmountEqual(collectedAmount, orderAmount) || isAmountEqual(todaysCollectionForOrder, orderAmount)
  }

  const unlockableVisibleSettlements = visibleSettlements.filter((s) => isSettlementUnlockedForOrder(s))
  const selectedItems = visibleSettlements.filter((s) => selectedIds.includes(s.id) && isSettlementUnlockedForOrder(s))
  const selectedUnlockableIds = selectedItems.map((s) => s.id)
  const selectedTotal = selectedItems.reduce((sum, s) => sum + Number(s.amount_assigned || 0), 0)
  const cashReceivedValue = Number(cashReceived || 0)
  const difference = cashReceivedValue - selectedTotal

  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => {
        const order = visibleSettlements.find((s) => s.id === id)
        return order && isSettlementUnlockedForOrder(order)
      })
      if (next.length === prev.length && next.every((id, idx) => id === prev[idx])) return prev
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleSettlements, todayKey])

  async function handleCompleteSettlement() {
    if (!isVerified || selectedItems.length === 0 || selectedWarehouse === 'all') return
    try {
      const payload = {
        warehouse_id: selectedWarehouse,
        warehouse_name: warehouses.find((w) => w.id === selectedWarehouse)?.name,
        items: selectedItems.map((s) => ({ order_id: s.order_id, user_name: s.user_name || null, amount_assigned: s.amount_assigned || 0, amount_collected: s.amount_collected || 0, collection_date: s.collection_date || s.created_at })),
        total_assigned: selectedTotal,
        total_collected: selectedItems.reduce((sum, s) => sum + Number(s.amount_collected || 0), 0),
        total_settled: selectedTotal, cash_received: cashReceivedValue, difference, note: settlementNote
      }
      const res = await fetch(`${API_BASE}${apiPrefix}/transactions/warehouse-settlement/complete`, { method: 'POST', headers: { ...apiHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || 'Failed to complete settlement') }
      alert('✅ Warehouse settlement completed successfully!')
      const settled = selectedItems.map((s) => ({ ...s, settled_at: new Date().toISOString() }))
      setSettledOrders((prev) => [...prev, ...settled])
      setSettlements((prev) => prev.filter((s) => !selectedUnlockableIds.includes(s.id)))
      await fetchHistory()
      setSelectedIds([]); setCashReceived(''); setSettlementNote(''); setAdminPassword(''); setHistoryOpen(true)
    } catch (err) { alert(err.message) }
  }

  async function handleReportDiscrepancy() {
    if (!isVerified || selectedItems.length === 0 || selectedWarehouse === 'all' || difference === 0) return
    try {
      const payload = {
        warehouse_id: selectedWarehouse,
        warehouse_name: warehouses.find((w) => w.id === selectedWarehouse)?.name,
        expected_amount: selectedTotal, received_amount: cashReceivedValue,
        discrepancy_amount: Math.abs(difference), discrepancy_type: difference > 0 ? 'overage' : 'shortage',
        description: settlementNote || `${difference > 0 ? 'overage' : 'shortage'} of ₹${Math.abs(difference).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
        items: selectedItems.map((s) => ({ order_id: s.order_id, user_name: s.user_name || null, amount_assigned: s.amount_assigned || 0, amount_collected: s.amount_collected || 0, collection_date: s.collection_date || s.created_at }))
      }
      const res = await fetch(`${API_BASE}${apiPrefix}/transactions/warehouse-settlement/discrepancy`, { method: 'POST', headers: { ...apiHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || 'Failed to report discrepancy') }
      alert('✅ Discrepancy reported successfully!')
      await fetchHistory()
      setSelectedIds([]); setCashReceived(''); setSettlementNote(''); setAdminPassword(''); setHistoryOpen(true)
    } catch (err) { alert(err.message) }
  }

  if (loading) return <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b', fontSize: '14px' }}>Loading warehouse settlement data…</div>
  if (error) return <div style={{ color: '#ef4444', background: '#fef2f2', border: '1px solid #fee2e2', padding: '16px', borderRadius: '12px', fontSize: '14px' }}>{error}</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.5px' }}>Collection Settlement from Warehouse</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: 13, color: '#64748b' }}>Reconcile COD payments collected by warehouse pickup orders.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => { const next = !historyOpen; setHistoryOpen(next); if (next) fetchHistory() }}
            style={{ padding: '8px 14px', border: '1px solid #cbd5e1', background: '#fff', borderRadius: 8, fontSize: 12, fontWeight: '700', color: '#334155', cursor: 'pointer' }}>History Log</button>
          {settledOrders.length > 0 && <button
            onClick={() => { if (confirm('Clear all settled warehouse orders?')) { setSettledOrders([]); localStorage.removeItem('settledWarehouseOrders'); fetchSettlements([]) } }}
            style={{ padding: '8px 14px', border: '1px solid #fecaca', background: '#fef2f2', borderRadius: 8, fontSize: 12, fontWeight: '700', color: '#b91c1c', cursor: 'pointer' }}>Reset Settled ({settledOrders.length})</button>}
        </div>
      </motion.div>

      {/* History panel */}
      {historyOpen && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>Warehouse Settlement Receipts History Log</div>
          {historyLoading && <div style={{ color: '#64748b', fontSize: 12 }}>Loading history…</div>}
          {historyError && <div style={{ color: '#ef4444', fontSize: 12 }}>{historyError}</div>}
          {!historyLoading && !historyError && historyItems.length === 0 && <div style={{ color: '#94a3b8', fontSize: 12 }}>No warehouse settlement receipts found.</div>}
          {!historyLoading && !historyError && historyItems.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead><tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', background: '#f8fafc' }}>
                  {['Receipt ID', 'Warehouse', 'Pending Remittance', 'Cash Received', 'Difference', 'Date'].map((h, i) => <th key={h} style={{ textAlign: i >= 2 && i <= 4 ? 'right' : 'left', padding: '8px' }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {historyItems.map((r) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 700, color: '#ff671f' }}>#{r.id.slice(0, 8)}</td>
                      <td style={{ padding: '10px 8px', fontWeight: '600', color: '#1e293b' }}>{r.warehouse_name || 'Unknown'}</td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700 }}>{fmt(r.total_assigned)}</td>
                      <td style={{ padding: '10px 8px', textAlign: 'right' }}>{fmt(r.cash_received)}</td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', color: Number(r.difference || 0) === 0 ? '#10b981' : '#f59e0b', fontWeight: '750' }}>{fmt(r.difference)}</td>
                      <td style={{ padding: '10px 8px', color: '#64748b' }}>{new Date(r.created_at).toLocaleDateString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      )}

      {/* Summary stats */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
        style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 16, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: 8, letterSpacing: '0.5px' }}>Warehouse Filter</div>
          <select value={selectedWarehouse} onChange={(e) => setSelectedWarehouse(e.target.value)}
            style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 13, background: '#fff', color: '#0f172a', fontWeight: '600' }}>
            <option value="all">All Warehouses</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, color: '#10b981', fontSize: 12, fontWeight: '600' }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: '#10b981', display: 'inline-block' }} />
            Active Depot Shift
          </div>
        </div>
        {[
          { label: 'Pending Remittance', val: fmt(pendingRemittance), note: 'Total collection due' },
          { label: 'Today\'s Collections', val: fmt(todaysCollections), tag: `${progressPct}% target`, note: 'Processed today' },
          { label: 'Remaining to Collect', val: fmt(remainingToCollect), tag: remainingToCollect === 0 ? '✓ Complete' : null, note: 'Remaining ledger' },
          { label: 'Settlement Status', val: totalSettledAmount > 0 ? '✓ Partially Settled' : 'Pending', note: visibleSettledOrders.length > 0 ? `${visibleSettledOrders.length} batches settled` : 'No batches' },
          { label: 'Total Settled Amount', val: fmt(totalSettledAmount), note: `${visibleSettledOrders.length} orders reconciled` }
        ].map((item, index) => (
          <div key={item.label} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>{item.label}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <span style={{ fontSize: 20, fontWeight: 850, color: '#0f172a', letterSpacing: '-0.3px' }}>{item.val}</span>
              {item.tag && <span style={{ fontSize: 10, fontWeight: 800, color: '#10b981', background: '#ecfdf5', padding: '2px 6px', borderRadius: 999 }}>{item.tag}</span>}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4, fontWeight: '500' }}>{item.note}</div>
          </div>
        ))}
      </motion.div>

      {/* Pending Collection Tasks */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
        style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <span style={{ fontSize: 20 }}>🏬</span>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Pending Depot Collection Tasks</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>Pickup orders pending COD collection ({visibleSettlements.length} tasks)</div>
          </div>
        </div>
        {visibleSettlements.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: 12, background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 12 }}>No pending warehouse collection tasks.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  {['ORDER ID', 'CUSTOMER', 'PICKUP DATE', 'AMOUNT ASSIGNED', 'STATUS'].map((h, i) => (
                    <th key={h} style={{ textAlign: i === 3 ? 'right' : i === 4 ? 'center' : 'left', padding: '10px 8px', fontSize: 11, fontWeight: 700, color: '#64748b' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleSettlements.map((s, idx) => (
                  <tr key={s.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 8px', fontWeight: 700, color: '#ff671f', fontFamily: 'monospace' }}>#ORD-{String(s.order_id || '').slice(0, 8)}</td>
                    <td style={{ padding: '12px 8px' }}>
                      <div style={{ color: '#1e293b', fontWeight: 700 }}>{s.user_name || 'Unknown'}</div>
                      <div style={{ color: '#94a3b8', fontSize: 11 }}>Depot: {s.warehouse_name || 'Not Assigned'}</div>
                    </td>
                    <td style={{ padding: '12px 8px', color: '#64748b', fontWeight: '500' }}>{new Date(s.collection_date || s.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>{fmt(s.amount_assigned)}</td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}><span style={{ padding: '4px 10px', borderRadius: 6, fontSize: 10, fontWeight: 800, background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>⏳ Pending</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Settlement Workspace */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}
        style={{ display: 'grid', gridTemplateColumns: !viewSettledTab ? 'repeat(auto-fit, minmax(min(100%, 350px), 1fr))' : '1fr', gap: 24, alignItems: 'start' }}>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => setViewSettledTab(false)} style={{ padding: '6px 12px', background: !viewSettledTab ? '#0f172a' : 'transparent', color: !viewSettledTab ? '#fff' : '#64748b', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer' }}>Unsettled ({visibleSettlements.length})</button>
              <button onClick={() => setViewSettledTab(true)} style={{ padding: '6px 12px', background: viewSettledTab ? '#10b981' : 'transparent', color: viewSettledTab ? '#fff' : '#64748b', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: 'pointer' }}>Settled ({visibleSettledOrders.length})</button>
            </div>
            <span style={{ fontSize: 11, color: '#64748b', padding: '4px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 999, fontWeight: '600' }}>{visibleSettlements.length} Assigned Orders</span>
          </div>

          {!viewSettledTab && visibleSettlements.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#10b981', marginBottom: 4 }}>✓ All Collections Reconciled</div>
              <div style={{ fontSize: 12 }}>No pending depot collection tasks remain.</div>
            </div>
          ) : viewSettledTab && visibleSettledOrders.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>No settled collections in logs.</div>
          ) : !viewSettledTab ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <th style={{ padding: '10px 6px', textAlign: 'left' }}>
                      <input
                        type="checkbox"
                        checked={unlockableVisibleSettlements.length > 0 && selectedItems.length === unlockableVisibleSettlements.length}
                        onChange={(e) => setSelectedIds(e.target.checked ? unlockableVisibleSettlements.map((s) => s.id) : [])}
                        style={{ cursor: 'pointer' }}
                      />
                    </th>
                    {['ORDER ID', 'CUSTOMER NAME', 'PICKUP DATE', 'ORDER AMOUNT'].map((h, i) => <th key={h} style={{ textAlign: i === 3 ? 'right' : 'left', padding: '10px 6px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visibleSettlements.map((s, idx) => {
                    const orderAmount = getOrderAmount(s)
                    const collectedAmount = getOrderCollectedAmount(s)
                    const todaysCollectionForOrder = getOrderTodaysCollection(s)
                    const isUnlocked = isSettlementUnlockedForOrder(s)

                    return (
                      <tr key={s.id || idx} style={{ borderBottom: '1px solid #f1f5f9', background: isUnlocked ? '#ffffff' : '#fafafa' }}>
                        <td style={{ padding: '12px 6px' }}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            disabled={!isUnlocked}
                            onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id))}
                            style={{ cursor: isUnlocked ? 'pointer' : 'not-allowed', opacity: isUnlocked ? 1 : 0.45 }}
                          />
                        </td>
                        <td style={{ padding: '12px 6px', fontWeight: 700, color: '#ff671f', fontFamily: 'monospace' }}>#ORD-{String(s.order_id || '').slice(0, 8)}</td>
                        <td style={{ padding: '12px 6px' }}>
                          <div style={{ color: '#1e293b', fontWeight: 700 }}>{s.user_name || 'Unknown'}</div>
                          <div style={{ color: '#94a3b8', fontSize: 11 }}>{s.warehouse_name || 'Depot Depot'}</div>
                        </td>
                        <td style={{ padding: '12px 6px', color: '#64748b', fontWeight: '500' }}>{new Date(s.collection_date || s.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} {new Date(s.collection_date || s.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }).toLowerCase()}</td>
                        <td style={{ padding: '12px 6px', textAlign: 'right' }}>
                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{fmt(orderAmount)}</div>
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>Collected: {fmt(collectedAmount)}</div>
                          <div style={{ fontSize: 11, marginTop: 4, color: isUnlocked ? '#10b981' : '#d97706', fontWeight: '700' }}>
                            {isUnlocked ? '🔓 Unlock Ready' : `🔒 Locked (Today: ${fmt(todaysCollectionForOrder)})`}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead><tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', background: '#f8fafc' }}>
                  {['Order ID', 'Customer', 'Settlement Date', 'Amount Settled', 'Status'].map((h, i) => <th key={h} style={{ textAlign: i === 3 ? 'right' : i === 4 ? 'center' : 'left', padding: '10px 8px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {visibleSettledOrders.map((s, idx) => (
                    <tr key={s.id || idx} style={{ borderBottom: '1px solid #f1f5f9', background: '#ffffff' }}>
                      <td style={{ padding: '12px 8px', fontWeight: 700, fontFamily: 'monospace' }}>#ORD-{String(s.order_id || '').slice(0, 8)}</td>
                      <td style={{ padding: '12px 8px', fontWeight: '600' }}>{s.user_name || 'Unknown'}</td>
                      <td style={{ padding: '12px 8px', color: '#64748b' }}>{new Date(s.settled_at || s.collection_date || new Date()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</td>
                      <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>{fmt(s.amount_assigned)}</td>
                      <td style={{ padding: '12px 8px', textAlign: 'center' }}><span style={{ fontSize: 10, fontWeight: 800, color: '#15803d', background: '#dcfce7', padding: '4px 10px', borderRadius: 6, border: '1px solid #bbf7d0' }}>✓ Settled</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {!viewSettledTab && (
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
            {selectedItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '30px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 32 }}>🔒</span>
                <h4 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#991b1b' }}>Settlement Locked</h4>
                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>Select at least one unlocked order checkbox from the list to populate details.</p>
                <div style={{ padding: '6px 12px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fee2e2', borderRadius: 8, fontSize: 11, fontWeight: '700', marginTop: 10 }}>
                  Ready to audit: {unlockableVisibleSettlements.length} order(s)
                </div>
              </div>
            ) : (
              <>
                <h4 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>Reconciliation Check</h4>
                <div style={{ fontSize: 12, color: '#10b981', marginBottom: 14, fontWeight: '700' }}>Reconciling {selectedItems.length} select order(s)</div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13, color: '#475569', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}><span style={{ fontWeight: '500' }}>Total Expected Cash</span><span style={{ fontWeight: 800, color: '#0f172a' }}>{fmt(selectedTotal)}</span></div>
                  <div style={{ fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 6 }}>Cash Remitted by Depot Manager</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ padding: '8px 10px', border: '1.5px solid #cbd5e1', borderRadius: 8, background: '#fff', fontSize: 12, fontWeight: '700' }}>₹</div>
                    <input type="number" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} placeholder="Enter cash total" style={{ flex: 1, padding: '8px 10px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 12, fontWeight: '600', color: '#0f172a' }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: 13, borderTop: '1px dashed #cbd5e1', paddingTop: 8 }}><span style={{ color: '#475569', fontWeight: '500' }}>Audit Discrepancy Difference</span><span style={{ fontWeight: 800, color: difference === 0 ? '#10b981' : '#d97706' }}>{fmt(difference)}</span></div>
                </div>

                <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Settlement Note</div>
                <textarea value={settlementNote} onChange={(e) => setSettlementNote(e.target.value)} rows={2} placeholder="Note shift collections, depot state..."
                  style={{ width: '100%', padding: '8px 10px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 12, resize: 'vertical', marginBottom: 12, boxSizing: 'border-box', color: '#0f172a', fontWeight: '500' }} />

                {!managerMode && (
                  <>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Admin Key Authorization</div>
                    <input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="Enter password to authorize"
                      style={{ width: '100%', padding: '8px 10px', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: 12, marginBottom: 14, boxSizing: 'border-box' }} />
                  </>
                )}

                <button onClick={handleCompleteSettlement} disabled={!isVerified || selectedItems.length === 0 || selectedWarehouse === 'all'}
                  style={{ width: '100%', padding: '11px 14px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: '700', cursor: (!isVerified || selectedItems.length === 0 || selectedWarehouse === 'all') ? 'not-allowed' : 'pointer', background: (!isVerified || selectedItems.length === 0 || selectedWarehouse === 'all') ? '#cbd5e1' : 'linear-gradient(135deg, #0284c7, #0369a1)', color: (!isVerified || selectedItems.length === 0 || selectedWarehouse === 'all') ? '#94a3b8' : '#fff', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}>
                  Complete Warehouse Settlement &amp; Issue Receipt
                </button>
                <button onClick={handleReportDiscrepancy} disabled={!isVerified || selectedItems.length === 0 || selectedWarehouse === 'all' || difference === 0}
                  style={{ width: '100%', padding: '9px 12px', border: '1px solid', borderRadius: 8, fontSize: 12, fontWeight: '700', marginTop: 8, cursor: (!isVerified || difference === 0) ? 'not-allowed' : 'pointer', background: (!isVerified || difference === 0) ? '#f1f5f9' : '#fffbeb', borderColor: (!isVerified || difference === 0) ? '#cbd5e1' : '#fde68a', color: (!isVerified || difference === 0) ? '#94a3b8' : '#b45309' }}>
                  Report Collection Discrepancy
                </button>
              </>
            )}
          </div>
        )}
      </motion.div>
    </div>
  )
}

// ─── Main exported wrapper ────────────────────────────────────────────────────
export default function TransactionsTab({ managerMode = false, initialSubTab = 'revenue', lockToInitialSubTab = false }) {
  const [activeSubTab, setActiveSubTab] = useState(initialSubTab)

  useEffect(() => { setActiveSubTab(initialSubTab) }, [initialSubTab])

  if (lockToInitialSubTab) {
    return (
      <div style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
        {initialSubTab === 'settlement' && <CollectionSettlementContent managerMode={managerMode} />}
        {initialSubTab === 'warehouse-settlement' && <WarehouseSettlementContent managerMode={managerMode} />}
        {initialSubTab !== 'settlement' && initialSubTab !== 'warehouse-settlement' && <TransactionRevenueContent managerMode={managerMode} />}
      </div>
    )
  }

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Modern Segmented Navigation Bar */}
      <div style={{
        display: 'inline-flex',
        gap: 6,
        padding: 6,
        background: '#f1f5f9',
        borderRadius: 12,
        border: '1px solid #e2e8f0',
        width: 'fit-content',
        alignSelf: 'flex-start',
        marginBottom: 8
      }}>
        <button
          onClick={() => setActiveSubTab('revenue')}
          style={{
            padding: '10px 20px',
            background: activeSubTab === 'revenue' ? '#fff' : 'transparent',
            border: 'none',
            borderRadius: 8,
            color: activeSubTab === 'revenue' ? '#0f172a' : '#64748b',
            fontWeight: activeSubTab === 'revenue' ? 800 : 600,
            fontSize: 13,
            cursor: 'pointer',
            transition: 'all 0.2s',
            boxShadow: activeSubTab === 'revenue' ? '0 1px 3px rgba(0,0,0,0.05)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <span>💰</span> Transaction &amp; Revenue
        </button>
        <button
          onClick={() => setActiveSubTab('settlement')}
          style={{
            padding: '10px 20px',
            background: activeSubTab === 'settlement' ? '#fff' : 'transparent',
            border: 'none',
            borderRadius: 8,
            color: activeSubTab === 'settlement' ? '#0f172a' : '#64748b',
            fontWeight: activeSubTab === 'settlement' ? 800 : 600,
            fontSize: 13,
            cursor: 'pointer',
            transition: 'all 0.2s',
            boxShadow: activeSubTab === 'settlement' ? '0 1px 3px rgba(0,0,0,0.05)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <span>🚚</span> Partner Settlement
        </button>
        <button
          onClick={() => setActiveSubTab('warehouse-settlement')}
          style={{
            padding: '10px 20px',
            background: activeSubTab === 'warehouse-settlement' ? '#fff' : 'transparent',
            border: 'none',
            borderRadius: 8,
            color: activeSubTab === 'warehouse-settlement' ? '#0f172a' : '#64748b',
            fontWeight: activeSubTab === 'warehouse-settlement' ? 800 : 600,
            fontSize: 13,
            cursor: 'pointer',
            transition: 'all 0.2s',
            boxShadow: activeSubTab === 'warehouse-settlement' ? '0 1px 3px rgba(0,0,0,0.05)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <span>depot</span> Warehouse Settlement
        </button>
      </div>

      {activeSubTab === 'revenue' && <TransactionRevenueContent managerMode={managerMode} />}
      {activeSubTab === 'settlement' && <CollectionSettlementContent managerMode={managerMode} />}
      {activeSubTab === 'warehouse-settlement' && <WarehouseSettlementContent managerMode={managerMode} />}
    </div>
  )
}
