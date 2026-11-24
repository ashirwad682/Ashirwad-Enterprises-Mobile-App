import React, { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAdminAuth } from '../../context/AdminAuthContext'
import { supabase } from '../../lib/supabaseClient'

const rawBase = (import.meta.env.VITE_API_BASE || '').trim()
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')
const LOCAL_API_BASE = 'http://localhost:5001'

function buildAdminApiUrl(baseUrl, path) {
  const cleanBase = String(baseUrl || '').replace(/\/$/, '')
  const cleanPath = String(path || '').startsWith('/') ? String(path || '') : `/${String(path || '')}`
  return `${cleanBase}${cleanPath}`
}

function getAdminApiBaseCandidates() {
  const isLocalBrowser = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
  if (isLocalBrowser) {
    return [...new Set([LOCAL_API_BASE, API_BASE])]
  }
  return [API_BASE]
}

async function fetchAdminApi(path, options = {}) {
  const candidates = getAdminApiBaseCandidates()
  let lastError = null

  for (const baseUrl of candidates) {
    try {
      return await fetch(buildAdminApiUrl(baseUrl, path), options)
    } catch (err) {
      lastError = err
    }
  }

  throw (lastError || new Error('Unable to connect to server.'))
}

const brand = {
  orange:    '#ff671f',
  orangeDark:'#d9480f',
  amber:     '#f9b23d',
  navy:      '#0a1d53',
  navyMid:   '#162a63',
  blue:      '#2563eb',
  blueLight: '#eff6ff',
  green:     '#16a34a',
  greenLight:'#dcfce7',
  red:       '#dc2626',
  redLight:  '#fef2f2',
  grayBg:    '#f8fafc',
  border:    '#e2e8f0'
}

const STYLES = `
  @keyframes shimmer {
    0%   { background-position: -400px 0; }
    100% { background-position:  400px 0; }
  }
  @keyframes pulse-dot {
    0%, 100% { opacity: 1; transform: scale(1); }
    50%       { opacity: 0.4; transform: scale(0.85); }
  }
  .users-card { 
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .users-card:hover { 
    box-shadow: 0 20px 45px rgba(10,29,83,0.1) !important; 
    transform: translateY(-6px) !important;
    border-color: #ff671f !important;
  }
  .filter-btn { 
    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .filter-btn:hover:not(.active) { 
    background: #e2e8f0 !important;
    color: #0f172a !important;
  }
  .search-input:focus { 
    outline: none; 
    border-color: #ff671f !important; 
    box-shadow: 0 0 0 4px rgba(255,103,31,0.12) !important; 
    background: #fff !important;
  }
  .action-btn-hover {
    transition: all 0.2s ease;
  }
  .action-btn-hover:hover:not(:disabled) {
    filter: brightness(0.95);
    transform: translateY(-1px);
  }
  .action-btn-hover:active:not(:disabled) {
    transform: translateY(0);
  }
  /* Custom scrollbar for premium panels */
  .custom-scrollbar::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  .custom-scrollbar::-webkit-scrollbar-track {
    background: #f1f5f9;
    border-radius: 4px;
  }
  .custom-scrollbar::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 4px;
  }
  .custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background: #94a3b8;
  }
  
  /* Table View responsiveness */
  .table-item-row {
    transition: all 0.2s ease;
  }
  .table-item-row:hover {
    border-color: #ff671f !important;
    background: #fafafa !important;
    box-shadow: 0 6px 18px rgba(10,29,83,0.03) !important;
  }
  @media (max-width: 900px) {
    .table-header-row {
      display: none !important;
    }
    .table-item-row {
      grid-template-columns: 1fr !important;
      gap: 12px !important;
      padding: 16px !important;
      border-radius: 20px !important;
    }
    .table-item-row > div:nth-child(4) {
      justify-content: flex-start !important;
      margin-top: 4px;
    }
  }
`

export default function UsersTab({ managerMode }) {
  const [users, setUsers]               = useState([])
  const [loading, setLoading]           = useState(true)
  const [error, setError]               = useState(null)
  const [searchTerm, setSearchTerm]     = useState('')
  const [filterStatus, setFilterStatus] = useState('All')
  const [currentPage, setCurrentPage]   = useState(1)
  const itemsPerPage = 6

  // Verification & Document Review State
  const [selectedUser, setSelectedUser] = useState(null)
  const [profileModalOpen, setProfileModalOpen] = useState(false)
  const [requiredDocuments, setRequiredDocuments] = useState([
    { document_type: 'aadhaar', document_name: 'Aadhaar Card' },
    { document_type: 'pan', document_name: 'PAN Card' },
    { document_type: 'gst_certificate', document_name: 'GST Certificate' }
  ])
  const [userDocuments, setUserDocuments] = useState([])
  const [documentsLoading, setDocumentsLoading] = useState(false)
  const [documentsError, setDocumentsError] = useState('')
  const [rejectionReasons, setRejectionReasons] = useState({})
  const [reviewSubmittingKey, setReviewSubmittingKey] = useState('')
  const [userActionInFlight, setUserActionInFlight] = useState({})
  
  // Block Control State
  const [blockControlsInFlight, setBlockControlsInFlight] = useState({})
  const [blockControlsError, setBlockControlsError] = useState('')

  // Advanced Live Document Preview canvas state
  const [activePreviewDoc, setActivePreviewDoc] = useState(null)

  // Custom UI Redesign States
  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'list'
  const [canvasZoom, setCanvasZoom] = useState(1)
  const [canvasRotation, setCanvasRotation] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const { adminKey } = useAdminAuth ? useAdminAuth() : { adminKey: null }
  const managerToken = localStorage.getItem('manager_token')

  useEffect(() => {
    if (managerMode && !managerToken) return
    if (!managerMode && !adminKey) return
    fetchUsers()
  }, [adminKey, managerToken, managerMode])

  async function fetchUsers() {
    setLoading(true); setError(null)
    try {
      let path, headers
      if (managerMode) {
        path = '/api/manager/users'
        headers = { 'x-manager-token': managerToken }
      } else {
        path = '/api/admin/users'
        headers = { 'x-admin-key': adminKey, 'x-admin-api-key': adminKey }
      }
      const res = await fetchAdminApi(path, { headers })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.error || errJson.message || `Failed to fetch users (HTTP ${res.status})`)
      }
      const data = await res.json()
      const list = Array.isArray(data) ? data : []
      setUsers(list)
      
      // If modal is open, sync active user's documents too
      if (selectedUser?.id) {
        const activeInList = list.find(u => u.id === selectedUser.id)
        if (activeInList) {
          setSelectedUser(activeInList)
        }
        fetchUserDocuments(selectedUser.id).catch(() => {})
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleVerificationAction(user, shouldVerify) {
    const userId = String(user?.id || '').trim()
    if (!userId) return

    const action = shouldVerify ? 'verify' : 'revoke'
    const userLabel = user?.full_name || user?.email || 'this user'
    const confirmationMessage = shouldVerify
      ? `Verify ${userLabel} and grant ordering access?`
      : `Revoke ordering access for ${userLabel}?`

    if (!window.confirm(confirmationMessage)) return

    setUserActionInFlight((prev) => ({ ...prev, [userId]: action }))
    try {
      let url, headers
      if (managerMode) {
        url = `${API_BASE}/api/manager/users/${userId}/verify`
        headers = { 'x-manager-token': managerToken, 'Content-Type': 'application/json' }
      } else {
        url = `${API_BASE}/api/admin/users/${userId}/verify`
        headers = { 'x-admin-key': adminKey, 'x-admin-api-key': adminKey, 'Content-Type': 'application/json' }
      }

      const res = await fetch(url, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ is_verified: Boolean(shouldVerify) })
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.error || `Failed to ${action} user`)
      }

      const updatedUser = Array.isArray(body) ? body[0] : body
      const resolvedIsVerified = typeof updatedUser?.is_verified === 'boolean'
        ? updatedUser.is_verified
        : Boolean(shouldVerify)

      setUsers((prev) => prev.map((item) => (
        item.id === userId
          ? {
            ...item,
            ...(updatedUser && typeof updatedUser === 'object' ? updatedUser : {}),
            is_verified: resolvedIsVerified
          }
          : item
      )))

      setSelectedUser((prev) => (
        prev && prev.id === userId
          ? {
            ...prev,
            ...(updatedUser && typeof updatedUser === 'object' ? updatedUser : {}),
            is_verified: resolvedIsVerified
          }
          : prev
      ))
    } catch (err) {
      alert(err.message || `Unable to ${action} user`)
    } finally {
      setUserActionInFlight((prev) => {
        const next = { ...prev }
        delete next[userId]
        return next
      })
    }
  }

  async function handleBlockControls(userId, flags) {
    // flags: { is_blocked?, offers_blocked?, documents_not_submitted? }
    setBlockControlsInFlight(prev => ({ ...prev, [userId]: true }))
    setBlockControlsError('')
    try {
      const headers = { 'x-admin-key': adminKey, 'Content-Type': 'application/json' }
      const res = await fetchAdminApi(`/api/admin/users/${userId}/block-controls`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(flags)
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Failed to update block controls')

      const updatedUser = body.user || {}
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, ...updatedUser } : u))
      setSelectedUser(prev => prev && prev.id === userId ? { ...prev, ...updatedUser } : prev)
    } catch (err) {
      setBlockControlsError(err.message || 'Unable to update block controls')
    } finally {
      setBlockControlsInFlight(prev => { const n = { ...prev }; delete n[userId]; return n })
    }
  }

  async function handleFullDelete(user) {
    const userId = String(user?.id || '').trim()
    if (!userId) return

    const userLabel = user?.full_name || user?.email || 'this user'

    if (!window.confirm(`Are you sure you want to permanently delete ${userLabel}? This cannot be undone.`)) return

    setUserActionInFlight((prev) => ({ ...prev, [userId]: 'delete' }))
    try {
      let url, headers
      if (managerMode) {
        url = `${API_BASE}/api/manager/users/${userId}`
        headers = { 'x-manager-token': managerToken }
      } else {
        url = `${API_BASE}/api/admin/users/${userId}/full-delete`
        headers = { 'x-admin-key': adminKey, 'x-admin-api-key': adminKey }
      }

      const res = await fetch(url, { method: 'DELETE', headers })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.error || 'Failed to delete user')
      }

      setUsers((prev) => prev.filter((item) => item.id !== userId))
      if (selectedUser?.id === userId) {
        setProfileModalOpen(false)
        setSelectedUser(null)
      }
    } catch (err) {
      alert(err.message || 'Unable to delete user')
    } finally {
      setUserActionInFlight((prev) => {
        const next = { ...prev }
        delete next[userId]
        return next
      })
    }
  }

  async function openUserProfile(user) {
    setSelectedUser(user)
    setProfileModalOpen(true)
    setDocumentsError('')
    setRejectionReasons({})
    setActivePreviewDoc(null)
    setCanvasZoom(1)
    setCanvasRotation(0)
    setIsFullscreen(false)
    await fetchUserDocuments(user.id)
  }

  function closeProfileModal() {
    setProfileModalOpen(false)
    setSelectedUser(null)
    setUserDocuments([])
    setActivePreviewDoc(null)
    setCanvasZoom(1)
    setCanvasRotation(0)
    setIsFullscreen(false)
  }

  async function fetchUserDocuments(userId) {
    setDocumentsLoading(true)
    setDocumentsError('')
    try {
      const headers = managerMode
        ? { 'x-manager-token': managerToken }
        : { 'x-admin-key': adminKey }

      const res = await fetchAdminApi(`/api/admin/users/${userId}/verification-documents`, { headers })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.error || 'Failed to load user documents')
      }

      setRequiredDocuments(Array.isArray(body.required_documents) && body.required_documents.length > 0
        ? body.required_documents
        : [
          { document_type: 'aadhaar', document_name: 'Aadhaar Card' },
          { document_type: 'pan', document_name: 'PAN Card' },
          { document_type: 'gst_certificate', document_name: 'GST Certificate' }
        ])
      
      const documentsList = Array.isArray(body.documents) ? body.documents : []
      setUserDocuments(documentsList)

      // Set first uploaded document as the active preview by default
      if (documentsList.length > 0) {
        setActivePreviewDoc(documentsList[0])
        setCanvasZoom(1)
        setCanvasRotation(0)
      }

      if (body.user) {
        setSelectedUser(body.user)
      }
    } catch (err) {
      setDocumentsError(err.message || 'Failed to load user documents')
      setUserDocuments([])
    } finally {
      setDocumentsLoading(false)
    }
  }

  async function handleDocumentReview(documentType, status) {
    if (!selectedUser) return

    let rejectionReason = String(rejectionReasons[documentType] || '').trim()
    if (status === 'Rejected' && !rejectionReason) {
      const promptReason = window.prompt('Please enter a rejection reason (mandatory):')
      if (promptReason === null) return // cancelled
      if (!promptReason.trim()) {
        setDocumentsError('Rejection reason is required.')
        return
      }
      rejectionReason = promptReason.trim()
      setRejectionReasons((prev) => ({ ...prev, [documentType]: rejectionReason }))
    }

    const key = `${documentType}:${status}`
    setReviewSubmittingKey(key)
    setDocumentsError('')

    try {
      const headers = managerMode
        ? { 'x-manager-token': managerToken, 'Content-Type': 'application/json' }
        : { 'x-admin-key': adminKey, 'Content-Type': 'application/json' }

      const res = await fetchAdminApi(`/api/admin/users/${selectedUser.id}/verification-documents/${documentType}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          status,
          rejection_reason: rejectionReason
        })
      })

      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.error || `Failed to ${status.toLowerCase()} document`)
      }

      // Update local state documents status
      setUserDocuments((prev) => prev.map((doc) => (
        doc.document_type === documentType
          ? { ...doc, status, rejection_reason: status === 'Rejected' ? rejectionReason : null }
          : doc
      )))

      // If document status is changed, update active preview document too
      setActivePreviewDoc(prev => prev && prev.document_type === documentType 
        ? { ...prev, status, rejection_reason: status === 'Rejected' ? rejectionReason : null } 
        : prev
      )

      // Refresh users list to reflect verified status instantly
      await fetchUsers().catch(() => {})
      await fetchUserDocuments(selectedUser.id).catch(() => {})
    } catch (err) {
      setDocumentsError(err.message || `Unable to ${status.toLowerCase()} document.`)
    } finally {
      setReviewSubmittingKey('')
    }
  }

  // Document mapped helper
  const documentMap = useMemo(() => {
    const map = new Map()
    userDocuments.forEach(doc => {
      map.set(doc.document_type, doc)
    })
    return map
  }, [userDocuments])

  // Stats
  const totalUsers          = users.length
  const isPremUser          = u => Boolean((u.full_name && (u.full_name.endsWith(' [PREMIUM]') || u.full_name.includes(' [PREMIUM:'))) || u.is_premium)
  const premiumUsersCount   = users.filter(isPremUser).length
  const pendingVerification = users.filter(u => !u.is_verified).length
  const verifiedUsers       = users.filter(u => u.is_verified).length
  const blockedUsers        = users.filter(u => u.is_blocked).length
  const offersBlockedUsers  = users.filter(u => u.offers_blocked).length
  const docsBlockedUsers    = users.filter(u => u.documents_not_submitted).length

  // Filter & Sort (Premium Accounts are ALWAYS displayed FIRST)
  const filteredUsers = users.filter(user => {
    const q = searchTerm.toLowerCase()
    const matchesSearch =
      (user.full_name || '').toLowerCase().includes(q) ||
      (user.email || '').toLowerCase().includes(q) ||
      (user.id && user.id.toLowerCase().includes(q))
    const isPrem = isPremUser(user)
    const matchesFilter =
      filterStatus === 'All' ||
      (filterStatus === 'Premium'         && isPrem) ||
      (filterStatus === 'Verified'        && user.is_verified) ||
      (filterStatus === 'Pending'         && !user.is_verified) ||
      (filterStatus === 'Blocked'         && user.is_blocked) ||
      (filterStatus === 'Offers Blocked'  && user.offers_blocked) ||
      (filterStatus === 'Docs Missing'    && user.documents_not_submitted)
    return matchesSearch && matchesFilter
  }).sort((a, b) => {
    const aIsPrem = isPremUser(a)
    const bIsPrem = isPremUser(b)
    if (aIsPrem && !bIsPrem) return -1
    if (!aIsPrem && bIsPrem) return 1
    return 0
  })

  // Pagination
  const totalPages     = Math.ceil(filteredUsers.length / itemsPerPage)
  const startIdx       = (currentPage - 1) * itemsPerPage
  const endIdx         = startIdx + itemsPerPage
  const paginatedUsers = filteredUsers.slice(startIdx, endIdx)

  const getInitials = name =>
    (name || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)

  const avatarPalette = [
    `linear-gradient(135deg, ${brand.orange}, ${brand.amber})`,
    `linear-gradient(135deg, ${brand.navy}, ${brand.blue})`,
    `linear-gradient(135deg, ${brand.green}, #16a34a)`,
    `linear-gradient(135deg, #7c3aed, #a855f7)`,
    `linear-gradient(135deg, ${brand.blue}, ${brand.navy})`,
    `linear-gradient(135deg, #0891b2, #06b6d4)`,
  ]

  const getAvatarGradient = name => {
    let sum = 0
    const str = name || ''
    for (let i = 0; i < str.length; i++) sum += str.charCodeAt(i)
    return avatarPalette[sum % avatarPalette.length]
  }

  const formatDate = ds => {
    if (!ds) return '—'
    try { return new Date(ds).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) }
    catch { return '—' }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: "'Inter', system-ui, sans-serif" }}>
      <style>{STYLES}</style>

      {/* Compact Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: 10, paddingBottom: 10,
          borderBottom: `1.5px solid rgba(255,103,31,0.12)`,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 34, height: 34, borderRadius: 10,
              background: `linear-gradient(135deg, ${brand.orange}, ${brand.amber})`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', boxShadow: `0 4px 12px rgba(255,103,31,0.25)`
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: brand.navy, letterSpacing: '-0.3px' }}>
              KYC & Users Control
            </h1>
            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500, marginLeft: 8 }}>
              Oversee corporate B2B distributor registrations, view signed verification dossiers and grant access.
            </span>
          </div>
        </div>
        <motion.button
          whileHover={{ scale: 1.02, y: -1 }}
          whileTap={{ scale: 0.98 }}
          onClick={fetchUsers}
          style={{
            padding: '7px 16px', borderRadius: 10, border: 'none',
            background: `linear-gradient(135deg, ${brand.orange}, ${brand.amber})`,
            color: '#fff', fontWeight: 700, fontSize: 12,
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
            boxShadow: `0 4px 12px rgba(255,103,31,0.2)`
          }}
        >
          ↻ Refresh Dossiers
        </motion.button>
      </motion.div>

      {/* Compact Search and Tab Filters */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
        style={{
          padding: '12px 14px', background: '#fff',
          border: `1.5px solid ${brand.border}`,
          borderRadius: 16, boxShadow: '0 4px 16px rgba(10,29,83,0.02)',
          display: 'flex', flexDirection: 'column', gap: 10,
        }}
      >
        {/* Search input */}
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 15, color: '#94a3b8', pointerEvents: 'none' }}>🔍</span>
          <input
            className="search-input"
            type="text"
            placeholder="Search by enterprise name, representative email or unique database ID…"
            value={searchTerm}
            onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1) }}
            style={{
              width: '100%', boxSizing: 'border-box',
              padding: '8px 12px 8px 40px',
              border: '1.5px solid #cbd5e1', borderRadius: 10,
              fontSize: 13, fontFamily: 'inherit', color: '#0f172a',
              transition: 'all 0.2s ease', background: '#f8fafc',
            }}
          />
        </div>

        {/* Filter Pills + View Switcher Row */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {[
              { label: 'All',           filterKey: 'All',           count: users.length },
              { label: 'Premium 👑',     filterKey: 'Premium',       count: premiumUsersCount },
              { label: 'Verified',      filterKey: 'Verified',      count: verifiedUsers },
              { label: 'Pending',       filterKey: 'Pending',       count: pendingVerification },
              { label: 'Blocked',       filterKey: 'Blocked',       count: blockedUsers },
              { label: 'Offers Blocked',filterKey: 'Offers Blocked',count: offersBlockedUsers },
              { label: 'Docs Missing',  filterKey: 'Docs Missing',  count: docsBlockedUsers },
            ].map(({ label, filterKey, count }) => {
              const active = filterStatus === filterKey
              const isPremTab = filterKey === 'Premium'
              const dangerTab = ['Blocked', 'Offers Blocked', 'Docs Missing'].includes(filterKey)
              return (
                <button
                  key={label}
                  className={`filter-btn ${active ? 'active' : ''}`}
                  onClick={() => { setFilterStatus(filterKey); setCurrentPage(1) }}
                  style={{
                    padding: '6px 14px', borderRadius: 999,
                    border: active ? 'none' : `1.5px solid ${isPremTab ? '#fef3c7' : '#e2e8f0'}`,
                    background: active
                      ? (dangerTab ? 'linear-gradient(135deg, #dc2626, #ef4444)' : isPremTab ? 'linear-gradient(135deg, #f59e0b, #d97706)' : `linear-gradient(135deg, ${brand.orange}, ${brand.amber})`)
                      : (isPremTab ? '#fffbe6' : '#f1f5f9'),
                    color: active ? '#fff' : (dangerTab ? '#dc2626' : isPremTab ? '#b45309' : '#475569'),
                    fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    boxShadow: active ? (dangerTab ? '0 4px 12px rgba(220,38,38,0.2)' : isPremTab ? '0 4px 12px rgba(245,158,11,0.3)' : `0 4px 12px rgba(255,103,31,0.2)`) : 'none',
                    display: 'flex', alignItems: 'center', gap: 6,
                  }}
                >
                  {label}
                  <span style={{
                    background: active ? 'rgba(255,255,255,0.25)' : (dangerTab && count > 0 ? '#fee2e2' : isPremTab ? '#fef3c7' : '#cbd5e1'),
                    color: active ? '#fff' : (dangerTab && count > 0 ? '#dc2626' : isPremTab ? '#b45309' : '#475569'),
                    borderRadius: 999, padding: '1px 7px', fontSize: 10.5, fontWeight: 800
                  }}>{count}</span>
                </button>
              )
            })}
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600 }}>
              {filteredUsers.length} profile{filteredUsers.length !== 1 ? 's' : ''} found
            </span>

            {/* Compact View Mode Switcher */}
            <div style={{
              display: 'flex',
              background: '#f1f5f9',
              padding: 3,
              borderRadius: 10,
              border: '1px solid #cbd5e1',
              gap: 3
            }}>
              <button
                onClick={() => setViewMode('grid')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 7,
                  border: 'none',
                  background: viewMode === 'grid' ? '#fff' : 'transparent',
                  color: viewMode === 'grid' ? brand.navy : '#64748b',
                  fontWeight: 700,
                  fontSize: 11.5,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  boxShadow: viewMode === 'grid' ? '0 2px 5px rgba(0,0,0,0.05)' : 'none',
                  transition: 'all 0.2s ease'
                }}
              >
                🎚️ Grid
              </button>
              <button
                onClick={() => setViewMode('list')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 7,
                  border: 'none',
                  background: viewMode === 'list' ? '#fff' : 'transparent',
                  color: viewMode === 'list' ? brand.navy : '#64748b',
                  fontWeight: 700,
                  fontSize: 11.5,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  boxShadow: viewMode === 'list' ? '0 2px 5px rgba(0,0,0,0.05)' : 'none',
                  transition: 'all 0.2s ease'
                }}
              >
                📋 Table/List
              </button>
            </div>
          </div>
        </div>
      </motion.div>

      {/* User Cards Grid */}
      <AnimatePresence mode="wait">
        {filteredUsers.length === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            style={{
              textAlign: 'center', padding: '72px 24px',
              background: '#f8fafc', borderRadius: 24,
              border: '2px dashed #cbd5e1'
            }}
          >
            <div style={{ fontSize: 56, marginBottom: 18 }}>📂</div>
            <h3 style={{ margin: '0 0 8px 0', fontSize: 19, fontWeight: 800, color: brand.navy }}>No distributor profiles match</h3>
            <p style={{ color: '#64748b', margin: 0, fontSize: 14 }}>Try relaxing your search query or choosing another status tab above.</p>
          </motion.div>
        ) : viewMode === 'grid' ? (
          <motion.div
            key="grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}
          >
            {paginatedUsers.map((user, idx) => (
              <UserCard
                key={user.id}
                user={user}
                idx={idx}
                getInitials={getInitials}
                getAvatarGradient={getAvatarGradient}
                formatDate={formatDate}
                brand={brand}
                onViewProfile={() => openUserProfile(user)}
                onVerify={() => handleVerificationAction(user, true)}
                onRevoke={() => handleVerificationAction(user, false)}
                onDelete={() => handleFullDelete(user)}
                userActionInFlight={userActionInFlight}
                handleBlockControls={handleBlockControls}
                blockControlsInFlight={blockControlsInFlight}
                managerMode={managerMode}
              />
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="list"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            {/* Desktop/Tablet Header Row */}
            <div className="table-header-row" style={{
              display: 'grid',
              gridTemplateColumns: '1.2fr 1fr 1fr 1fr',
              padding: '14px 20px',
              background: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              borderRadius: 14,
              fontSize: 12,
              fontWeight: 800,
              color: '#475569',
              textTransform: 'uppercase',
              letterSpacing: '0.5px'
            }}>
              <div>Distributor Partner</div>
              <div>KYC & Documents Status</div>
              <div>Restrictions / Block Status</div>
              <div style={{ textAlign: 'right' }}>Actions</div>
            </div>

            {/* List Items */}
            {paginatedUsers.map((user, idx) => {
              const verified = user.is_verified
              const isPremium = Boolean(user.is_premium || (user.full_name && (user.full_name.endsWith(' [PREMIUM]') || user.full_name.includes(' [PREMIUM:'))))
              const cleanName = user.full_name ? user.full_name.replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim() : (user.email || 'User')
              const docs = user.verification_docs || []
              const getDocStatus = (type) => {
                const d = docs.find(item => item.document_type === type)
                return d ? d.status : 'Missing'
              }
              
              const isBlocked = Boolean(user.is_blocked)
              const isOffersBlocked = Boolean(user.offers_blocked)
              const isDocsBlocked = Boolean(user.documents_not_submitted)
              const actionInFlight = userActionInFlight[user.id] || ''
              const anyActionRunning = Boolean(actionInFlight)

              return (
                <motion.div
                  key={user.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1.2fr 1fr 1fr 1fr',
                    alignItems: 'center',
                    padding: '16px 20px',
                    background: '#fff',
                    border: `1.5px solid ${isBlocked ? 'rgba(220,38,38,0.2)' : '#e2e8f0'}`,
                    borderRadius: 16,
                    boxShadow: '0 4px 12px rgba(10,29,83,0.01)',
                    transition: 'all 0.2s ease',
                    gap: 16
                  }}
                  className="table-item-row"
                >
                  {/* Col 1: Profile */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: 10, flexShrink: 0,
                      background: user.profile_photo_url ? 'transparent' : getAvatarGradient(user.full_name),
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: '#fff', fontWeight: 800, fontSize: 14,
                      boxShadow: '0 4px 10px rgba(0,0,0,0.05)',
                      overflow: 'hidden'
                    }}>
                      {user.profile_photo_url ? (
                        <img src={user.profile_photo_url} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : getInitials(user.full_name)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: brand.navy, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {cleanName} {isPremium && '👑'}
                      </h4>
                      <span style={{ fontSize: 11, color: '#64748b', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {user.email}
                      </span>
                    </div>
                  </div>

                  {/* Col 2: KYC & Docs */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {['aadhaar', 'pan', 'gst_certificate'].map(type => {
                        const status = getDocStatus(type)
                        const label = type === 'aadhaar' ? 'AAD' : type === 'pan' ? 'PAN' : 'GST'
                        const isApproved = status === 'Approved'
                        const isRejected = status === 'Rejected'
                        const isPending = status === 'Pending' || status === 'Under Review'

                        return (
                          <span
                            key={type}
                            style={{
                              fontSize: 9.5,
                              fontWeight: 800,
                              padding: '2px 6px',
                              borderRadius: 5,
                              background: isApproved ? brand.greenLight : isRejected ? brand.redLight : isPending ? '#fef3c7' : '#f1f5f9',
                              color: isApproved ? brand.green : isRejected ? brand.red : isPending ? '#d97706' : '#64748b',
                              border: '1px solid currentColor',
                              opacity: 0.85
                            }}
                          >
                            {label}
                          </span>
                        )
                      })}
                    </div>
                    <span style={{
                      fontSize: 11, fontWeight: 700,
                      color: verified ? brand.green : brand.orange
                    }}>
                      ● {verified ? 'Verified Partner' : 'Pending Verification'}
                    </span>
                  </div>

                  {/* Col 3: Restrictions */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {!managerMode ? (
                      <>
                        {/* Toggle Account Block */}
                        <button
                          onClick={() => handleBlockControls(user.id, { is_blocked: !isBlocked })}
                          disabled={blockControlsInFlight[user.id]}
                          style={{
                            cursor: 'pointer', fontSize: 14, padding: '4px 8px', borderRadius: 8,
                            background: isBlocked ? brand.redLight : '#f1f5f9',
                            border: `1.5px solid ${isBlocked ? 'rgba(220,38,38,0.2)' : 'transparent'}`,
                            display: 'flex', alignItems: 'center', gap: 4, transition: 'all 0.2s ease'
                          }}
                          title="Toggle Account Block"
                        >
                          <span>🚫</span>
                          <span style={{ fontSize: 10, fontWeight: 800, color: isBlocked ? brand.red : '#64748b' }}>
                            {isBlocked ? 'BLOCKED' : 'ACTIVE'}
                          </span>
                        </button>

                        {/* Toggle Offers Block */}
                        <button
                          onClick={() => handleBlockControls(user.id, { offers_blocked: !isOffersBlocked })}
                          disabled={blockControlsInFlight[user.id]}
                          style={{
                            cursor: 'pointer', fontSize: 14, padding: '4px 8px', borderRadius: 8,
                            background: isOffersBlocked ? '#f3e8ff' : '#f1f5f9',
                            border: `1.5px solid ${isOffersBlocked ? 'rgba(124,58,237,0.2)' : 'transparent'}`,
                            display: 'flex', alignItems: 'center', gap: 4, transition: 'all 0.2s ease'
                          }}
                          title="Toggle Offers Block"
                        >
                          <span>🔒</span>
                          <span style={{ fontSize: 10, fontWeight: 800, color: isOffersBlocked ? '#7c3aed' : '#64748b' }}>
                            {isOffersBlocked ? 'OFFERS OFF' : 'OFFERS ON'}
                          </span>
                        </button>
                      </>
                    ) : (
                      // Manager view mode status display
                      <>
                        {isBlocked && <span style={{ fontSize: 10, fontWeight: 800, color: brand.red, padding: '4px 8px', borderRadius: 6, background: brand.redLight }}>🚫 BLOCKED</span>}
                        {isOffersBlocked && <span style={{ fontSize: 10, fontWeight: 800, color: '#7c3aed', padding: '4px 8px', borderRadius: 6, background: '#f3e8ff' }}>🔒 OFFERS OFF</span>}
                        {!isBlocked && !isOffersBlocked && <span style={{ fontSize: 10, fontWeight: 800, color: brand.green, padding: '4px 8px', borderRadius: 6, background: brand.greenLight }}>✓ FULL ACCESS</span>}
                      </>
                    )}
                  </div>

                  {/* Col 4: Actions */}
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center' }}>
                    <button
                      onClick={() => openUserProfile(user)}
                      disabled={anyActionRunning}
                      style={{
                        padding: '6px 12px', borderRadius: 8, border: 'none',
                        background: brand.blueLight, color: brand.blue,
                        fontWeight: 700, fontSize: 12, cursor: 'pointer'
                      }}
                    >
                      Dossier
                    </button>
                    
                    {verified ? (
                      <button
                        onClick={() => handleVerificationAction(user, false)}
                        disabled={anyActionRunning}
                        style={{
                          padding: '6px 12px', borderRadius: 8, border: 'none',
                          background: '#fff7ed', color: brand.orange,
                          fontWeight: 700, fontSize: 12, cursor: 'pointer'
                        }}
                      >
                        {actionInFlight === 'revoke' ? '...' : 'Revoke'}
                      </button>
                    ) : (
                      <button
                        onClick={() => handleVerificationAction(user, true)}
                        disabled={anyActionRunning}
                        style={{
                          padding: '6px 12px', borderRadius: 8, border: 'none',
                          background: '#f0fdf4', color: brand.green,
                          fontWeight: 700, fontSize: 12, cursor: 'pointer'
                        }}
                      >
                        {actionInFlight === 'verify' ? '...' : 'Verify'}
                      </button>
                    )}

                    <button
                      onClick={() => handleFullDelete(user)}
                      disabled={anyActionRunning}
                      style={{
                        padding: '6px 10px', borderRadius: 8, border: 'none',
                        background: brand.redLight, color: brand.red,
                        fontWeight: 700, fontSize: 12, cursor: 'pointer'
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </motion.div>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pagination */}
      {filteredUsers.length > itemsPerPage && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            paddingTop: 24, borderTop: `1.5px solid ${brand.border}`,
            fontSize: 13.5, color: '#64748b', flexWrap: 'wrap', gap: 12
          }}
        >
          <span>
            Showing <strong style={{ color: brand.navy }}>{startIdx + 1}–{Math.min(endIdx, filteredUsers.length)}</strong> of <strong style={{ color: brand.navy }}>{filteredUsers.length}</strong> partners
          </span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <PageBtn label="←" disabled={currentPage === 1} onClick={() => setCurrentPage(p => Math.max(1, p - 1))} brand={brand} />
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
              <PageBtn key={page} label={page} active={currentPage === page} onClick={() => setCurrentPage(page)} brand={brand} />
            ))}
            <PageBtn label="→" disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} brand={brand} />
          </div>
        </motion.div>
      )}

      {/* Advanced Double-Pane KYC Document Verification Modal */}
      <AnimatePresence>
        {profileModalOpen && selectedUser && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.45)',
              display: 'grid',
              placeItems: 'center',
              zIndex: 1000,
              padding: '16px',
              backdropFilter: 'blur(8px)'
            }}
            onClick={closeProfileModal}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 16 }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              style={{
                width: 'min(1240px, 96vw)',
                height: '86vh',
                background: '#fff',
                borderRadius: 24,
                boxShadow: '0 30px 70px rgba(10,29,83,0.25)',
                border: `1.5px solid ${brand.border}`,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}
              onClick={(event) => event.stopPropagation()}
            >
              {/* Modal Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '24px 28px', borderBottom: `1.5px solid ${brand.border}`, background: '#fafbfc' }}>
                <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                  <div
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 14,
                      background: selectedUser.profile_photo_url ? 'transparent' : getAvatarGradient(selectedUser.full_name),
                      display: 'grid',
                      placeItems: 'center',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: 20,
                      boxShadow: '0 4px 12px rgba(10,29,83,0.1)',
                      overflow: 'hidden',
                      position: 'relative'
                    }}
                  >
                    {selectedUser.profile_photo_url ? (
                      <img 
                        src={selectedUser.profile_photo_url} 
                        alt="Profile" 
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : getInitials(selectedUser.full_name)}
                  </div>
                  <div style={{ display: 'grid', gap: 3 }}>
                    <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: brand.navy }}>Distributor Dossier: {selectedUser.full_name || 'B2B Partner'}</h3>
                    <div style={{ fontSize: 13, color: '#64748b', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{selectedUser.email || '—'}</span>
                      <span style={{ color: '#cbd5e1' }}>|</span>
                      <span style={{ fontFamily: 'monospace', fontSize: 11 }}>ID: {selectedUser.id}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => fetchUserDocuments(selectedUser.id)}
                    disabled={documentsLoading}
                    style={{
                      padding: '8px 18px',
                      borderRadius: 10,
                      border: `1.5px solid ${brand.orange}`,
                      background: '#fff',
                      color: brand.orange,
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: documentsLoading ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s ease',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
                    }}
                  >
                    {documentsLoading ? 'Refreshing...' : '↻ Refresh Files'}
                  </button>

                  <button
                    type="button"
                    onClick={closeProfileModal}
                    style={{
                      padding: '8px 18px',
                      borderRadius: 10,
                      border: '1.5px solid #cbd5e1',
                      background: '#fff',
                      color: '#475569',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
                    }}
                  >
                    ✕ Close Dossier
                  </button>
                </div>
              </div>

              {/* Split Body Layout */}
              <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
                
                {/* Left Pane (Review & Verification) - 55% */}
                <div className="custom-scrollbar" style={{ width: '55%', overflowY: 'auto', padding: '24px 28px', borderRight: `1.5px solid ${brand.border}`, display: 'flex', flexDirection: 'column', gap: 20 }}>
                  
                  <div style={{ background: '#f8fafc', padding: '16px 20px', borderRadius: 14, border: '1px solid #e2e8f0' }}>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: 14, fontWeight: 800, color: brand.navy }}>Verification Guidelines</h4>
                    <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
                      Carefully review Aadhar, PAN, and GST certificates. Validate all values (names, identification codes) before approval. If rejecting, provide a clear reason to notify the client for correction.
                    </p>
                  </div>

                  {/* ── Block Controls Panel ── */}
                  <div style={{ background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 16, overflow: 'hidden' }}>
                    {/* Panel Header */}
                    <div style={{ padding: '14px 20px', background: 'linear-gradient(90deg, #0a1d53 0%, #162a63 100%)', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 16 }}>🛡️</span>
                      <span style={{ color: '#fff', fontWeight: 800, fontSize: 14, letterSpacing: '0.2px' }}>Account Block Controls</span>
                      <span style={{ marginLeft: 'auto', fontSize: 11, color: 'rgba(255,255,255,0.6)', fontWeight: 600 }}>Notifications sent automatically</span>
                    </div>

                    <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {blockControlsError && (
                        <div style={{ padding: '10px 14px', borderRadius: 10, background: '#fef2f2', border: '1px solid #fee2e2', color: '#dc2626', fontSize: 12.5, fontWeight: 700 }}>
                          ⚠️ {blockControlsError}
                        </div>
                      )}

                      {[
                        {
                          key: 'is_blocked',
                          label: 'Account Blocked',
                          description: 'Prevents order placement entirely',
                          activeColor: brand.red,
                          activeBg: '#fef2f2',
                          activeBorder: '#fee2e2',
                          activeLabel: 'BLOCKED',
                          inactiveLabel: 'ACTIVE',
                        },
                        {
                          key: 'offers_blocked',
                          label: 'Offers Blocked',
                          description: 'Hides offers & disables auto-apply',
                          activeColor: '#7c3aed',
                          activeBg: '#f5f3ff',
                          activeBorder: '#e9d5ff',
                          activeLabel: 'OFFERS OFF',
                          inactiveLabel: 'OFFERS ON',
                        },
                        {
                          key: 'documents_not_submitted',
                          label: 'Docs Not Submitted',
                          description: 'Blocks ordering due to missing KYC',
                          activeColor: '#b45309',
                          activeBg: '#fef3c7',
                          activeBorder: '#fde68a',
                          activeLabel: 'FLAGGED',
                          inactiveLabel: 'CLEAR',
                        },
                      ].map(({ key, label, description, activeColor, activeBg, activeBorder, activeLabel, inactiveLabel }) => {
                        const isActive = Boolean(selectedUser?.[key])
                        const inFlight = Boolean(blockControlsInFlight[selectedUser?.id])
                        return (
                          <div
                            key={key}
                            style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                              padding: '12px 16px', borderRadius: 12,
                              background: isActive ? activeBg : '#f8fafc',
                              border: `1.5px solid ${isActive ? activeBorder : '#e2e8f0'}`,
                              transition: 'all 0.25s ease',
                              gap: 12
                            }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span style={{ fontSize: 13, fontWeight: 800, color: isActive ? activeColor : brand.navy }}>{label}</span>
                                <span style={{
                                  fontSize: 9.5, fontWeight: 900, letterSpacing: '0.5px',
                                  padding: '2px 7px', borderRadius: 6,
                                  background: isActive ? activeColor : '#e2e8f0',
                                  color: isActive ? '#fff' : '#64748b',
                                  textTransform: 'uppercase'
                                }}>{isActive ? activeLabel : inactiveLabel}</span>
                              </div>
                              <span style={{ fontSize: 11.5, color: '#64748b' }}>{description}</span>
                            </div>
                            <button
                              disabled={inFlight}
                              onClick={() => handleBlockControls(selectedUser.id, { [key]: !isActive })}
                              style={{
                                padding: '8px 20px', borderRadius: 8, border: 'none', flexShrink: 0,
                                background: isActive ? activeColor : '#16a34a',
                                color: '#fff', fontWeight: 700, fontSize: 13,
                                cursor: inFlight ? 'not-allowed' : 'pointer',
                                opacity: inFlight ? 0.7 : 1,
                                transition: 'all 0.2s ease',
                                boxShadow: inFlight ? 'none' : '0 3px 10px rgba(0,0,0,0.18)'
                              }}
                            >
                              {inFlight ? '...' : (isActive ? 'Unblock' : 'Block')}
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {documentsLoading ? (
                    <div style={{ padding: '60px 0', textAlign: 'center', color: '#64748b' }}>
                      <div style={{ display: 'inline-block', width: 32, height: 32, borderRadius: '50%', border: '3px solid #e2e8f0', borderTopColor: '#ff671f', animation: 'pulse-dot 1.2s infinite' }} />
                      <div style={{ marginTop: 12, fontSize: 13, fontWeight: 600 }}>Loading dossier documents...</div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                      {requiredDocuments.map((requiredDoc) => {
                        const record = documentMap.get(requiredDoc.document_type)
                        const status = record?.status || 'Pending'
                        const docType = requiredDoc.document_type
                        const reasonValue = rejectionReasons[docType] || ''
                        const isApproving = reviewSubmittingKey === `${docType}:Approved`
                        const isRejecting = reviewSubmittingKey === `${docType}:Rejected`
                        const canReview = Boolean(record)
                        const isActivePreview = activePreviewDoc?.document_type === docType

                        const statusStyle = status === 'Approved'
                          ? { bg: brand.greenLight, color: '#15803d', label: '✓ Approved' }
                          : status === 'Rejected'
                            ? { bg: brand.redLight, color: brand.red, label: '⚠ Rejected' }
                            : { bg: '#fef3c7', color: '#b45309', label: '⏳ Awaiting Review' }

                        return (
                          <div 
                            key={docType}
                            onClick={() => record && setActivePreviewDoc(record)}
                            style={{ 
                              padding: '20px', 
                              borderRadius: 16, 
                              border: `1.5px solid ${isActivePreview ? brand.orange : brand.border}`, 
                              background: isActivePreview ? '#fffdfb' : '#fff',
                              boxShadow: isActivePreview ? '0 4px 20px rgba(255,103,31,0.06)' : 'none',
                              cursor: record ? 'pointer' : 'default',
                              transition: 'all 0.2s ease',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 12
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                              <div>
                                <h5 style={{ margin: '0 0 2px 0', fontSize: 15, fontWeight: 800, color: brand.navy }}>{requiredDoc.document_name}</h5>
                                <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#94a3b8', letterSpacing: '0.4px' }}>Dossier Code: {docType}</span>
                              </div>
                              <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800, background: statusStyle.bg, color: statusStyle.color }}>
                                {statusStyle.label}
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                              <span style={{ color: '#64748b' }}>
                                {record?.file_name ? (
                                  <span style={{ fontWeight: 600, color: '#334155' }}>📄 {record.file_name}</span>
                                ) : '— No file uploaded'}
                              </span>
                              {record?.uploaded_at && (
                                <span style={{ color: '#94a3b8' }}>Uploaded: {formatDate(record.uploaded_at)}</span>
                              )}
                            </div>

                            {record?.rejection_reason && (
                              <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', padding: '10px 12px', borderRadius: 10, color: '#b91c1c', fontSize: 12, fontWeight: 600 }}>
                                Rejection Note: {record.rejection_reason}
                              </div>
                            )}

                            {/* Verification Inline Actions */}
                            {canReview && (
                              <div 
                                onClick={(e) => e.stopPropagation()} // Prevent card selection click trigger
                                style={{ display: 'grid', gap: 10, borderTop: '1px solid #f1f5f9', paddingTop: 14 }}
                              >
                                <div style={{ display: 'flex', gap: 8 }}>
                                  <button
                                    type="button"
                                    onClick={() => handleDocumentReview(docType, 'Approved')}
                                    disabled={status === 'Approved' || isApproving || isRejecting}
                                    style={{
                                      flex: 1,
                                      padding: '8px 12px',
                                      borderRadius: 10,
                                      border: 'none',
                                      background: status === 'Approved' ? '#f1f5f9' : brand.green,
                                      color: status === 'Approved' ? '#94a3b8' : '#fff',
                                      fontSize: 12.5,
                                      fontWeight: 700,
                                      cursor: status === 'Approved' || isApproving || isRejecting ? 'not-allowed' : 'pointer',
                                      transition: 'all 0.2s ease',
                                    }}
                                  >
                                    {isApproving ? 'Approving...' : '✓ Approve Document'}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleDocumentReview(docType, 'Rejected')}
                                    disabled={isApproving || isRejecting}
                                    style={{
                                      flex: 1,
                                      padding: '8px 12px',
                                      borderRadius: 10,
                                      border: 'none',
                                      background: brand.red,
                                      color: '#fff',
                                      fontSize: 12.5,
                                      fontWeight: 700,
                                      cursor: isApproving || isRejecting ? 'not-allowed' : 'pointer',
                                      transition: 'all 0.2s ease',
                                    }}
                                  >
                                    {isRejecting ? 'Rejecting...' : 'Reject Document'}
                                  </button>
                                </div>

                                {status !== 'Rejected' && (
                                  <input
                                    type="text"
                                    value={reasonValue}
                                    onChange={(event) => {
                                      const value = event.target.value
                                      setRejectionReasons((prev) => ({ ...prev, [docType]: value }))
                                    }}
                                    placeholder="Provide rejection reason (Mandatory if Reject clicked)"
                                    style={{
                                      width: '100%',
                                      padding: '9px 12px',
                                      borderRadius: 10,
                                      border: '1.5px solid #cbd5e1',
                                      fontSize: 12.5,
                                      boxSizing: 'border-box'
                                    }}
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {documentsError && (
                    <div style={{ padding: '12px 16px', borderRadius: 12, background: brand.redLight, border: `1.5px solid #fee2e2`, color: brand.red, fontSize: 13, fontWeight: 700 }}>
                      ⚠️ {documentsError}
                    </div>
                  )}
                </div>

                {/* Right Pane (Live Document Viewport Canvas) - 45% */}
                <div style={{ width: '45%', background: '#f8fafc', display: 'flex', flexDirection: 'column', height: '100%' }}>
                  <div style={{ padding: '16px 20px', borderBottom: `1.5px solid ${brand.border}`, background: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: brand.navy, textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: 6 }}>
                      🔎 Live Verification Canvas
                    </span>
                    
                    {/* Control Panel (Zoom / Rotation) */}
                    {activePreviewDoc && activePreviewDoc.download_url && !/\.(pdf)/i.test(activePreviewDoc.download_url) && !activePreviewDoc.file_name?.toLowerCase().endsWith('.pdf') && (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', background: '#f1f5f9', padding: '4px 8px', borderRadius: 10, border: '1px solid #cbd5e1' }}>
                        <button
                          onClick={() => setCanvasZoom(z => Math.min(3, z + 0.25))}
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 13, fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24 }}
                          title="Zoom In"
                        >➕</button>
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#475569', minWidth: 32, textAlign: 'center' }}>
                          {Math.round(canvasZoom * 100)}%
                        </span>
                        <button
                          onClick={() => setCanvasZoom(z => Math.max(0.5, z - 0.25))}
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 13, fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24 }}
                          title="Zoom Out"
                        >➖</button>
                        <div style={{ width: 1, height: 16, background: '#cbd5e1', margin: '0 4px' }} />
                        <button
                          onClick={() => setCanvasRotation(r => (r + 90) % 360)}
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24 }}
                          title="Rotate Clockwise"
                        >↻</button>
                        <button
                          onClick={() => { setCanvasZoom(1); setCanvasRotation(0); }}
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24 }}
                          title="Reset"
                        >🔄</button>
                        <button
                          onClick={() => setIsFullscreen(!isFullscreen)}
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24 }}
                          title="Fullscreen Toggle"
                        >📺</button>
                      </div>
                    )}

                    {activePreviewDoc?.download_url && (
                      <a 
                        href={activePreviewDoc.download_url} 
                        target="_blank" 
                        rel="noreferrer" 
                        style={{ fontSize: 12, fontWeight: 800, color: brand.blue, textDecoration: 'none', background: brand.blueLight, padding: '4px 10px', borderRadius: 8 }}
                      >
                        New Tab ↗
                      </a>
                    )}
                  </div>

                  <div style={{ flex: 1, padding: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}>
                    {activePreviewDoc ? (
                      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', gap: 12, justifyContent: 'center', alignItems: 'center' }}>
                        
                        {/* File view container */}
                        <div style={{ 
                          width: '100%', 
                          flex: 1, 
                          border: '1.5px solid #e2e8f0', 
                          borderRadius: 20, 
                          background: '#fff', 
                          boxShadow: '0 6px 20px rgba(10,29,83,0.03)',
                          overflow: isFullscreen ? 'visible' : 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          position: 'relative',
                          padding: activePreviewDoc.download_url ? 0 : '32px',
                          boxSizing: 'border-box'
                        }}>
                          {activePreviewDoc.download_url ? (
                            // Render image or pdf
                            /\.(pdf)/i.test(activePreviewDoc.download_url) || activePreviewDoc.file_name?.toLowerCase().endsWith('.pdf') ? (
                              <iframe 
                                src={activePreviewDoc.download_url} 
                                title="Document Preview"
                                style={{ width: '100%', height: '100%', border: 'none' }}
                              />
                            ) : (
                              <div style={{
                                width: '100%',
                                height: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                overflow: 'hidden',
                                position: 'relative'
                              }}>
                                <img 
                                  src={activePreviewDoc.download_url} 
                                  alt="Dossier Document File"
                                  style={{
                                    maxWidth: '100%',
                                    maxHeight: '100%',
                                    objectFit: 'contain',
                                    transform: `scale(${canvasZoom}) rotate(${canvasRotation}deg)`,
                                    transformOrigin: 'center',
                                    transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                                  }}
                                  onError={(e) => {
                                    e.target.style.display = 'none'
                                    const parent = e.target.parentElement
                                    const fallback = document.createElement('div')
                                    fallback.innerHTML = '<span style="font-size: 48px;">⚠️</span><div style="font-size:13px; font-weight:700; color:#dc2626; margin-top:10px;">Unable to load document preview.</div>'
                                    fallback.style.textAlign = 'center'
                                    fallback.style.padding = '20px'
                                    parent.appendChild(fallback)
                                  }}
                                />
                              </div>
                            )
                          ) : (
                            // Premium fallback: File Metadata Inspector
                            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, maxWidth: 360 }}>
                              <div style={{
                                width: 80, height: 80, borderRadius: 20,
                                background: 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)',
                                display: 'grid', placeItems: 'center', fontSize: 36,
                                boxShadow: '0 8px 16px rgba(220,38,38,0.1)'
                              }}>
                                ⚠️
                              </div>
                              <div>
                                <h4 style={{ margin: '0 0 6px 0', fontSize: 16, fontWeight: 800, color: brand.navy }}>Document Link Unavailable</h4>
                                <p style={{ margin: 0, fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>
                                  The uploaded binary file could not be signed or was removed from storage.
                                </p>
                              </div>
                              
                              <div style={{
                                width: '100%', background: '#f8fafc', borderRadius: 14,
                                padding: '14px 16px', border: '1px solid #e2e8f0',
                                display: 'grid', gap: 10, fontSize: 12.5, textAlign: 'left',
                                boxSizing: 'border-box'
                              }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                  <span style={{ color: '#64748b' }}>Filename:</span>
                                  <span style={{ fontWeight: 700, color: '#334155', wordBreak: 'break-all' }}>{activePreviewDoc.file_name}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                  <span style={{ color: '#64748b' }}>File size:</span>
                                  <span style={{ fontWeight: 700, color: '#334155' }}>
                                    {activePreviewDoc.file_size ? `${(activePreviewDoc.file_size / 1024).toFixed(1)} KB` : '—'}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                  <span style={{ color: '#64748b' }}>MIME type:</span>
                                  <span style={{ fontWeight: 700, color: '#334155' }}>{activePreviewDoc.mime_type || 'application/pdf'}</span>
                                </div>
                              </div>

                              <button
                                onClick={() => handleDocumentReview(activePreviewDoc.document_type, 'Rejected')}
                                style={{
                                  padding: '12px 18px', borderRadius: 10, border: 'none',
                                  background: brand.red, color: '#fff',
                                  fontSize: 13, fontWeight: 700, cursor: 'pointer',
                                  boxShadow: '0 4px 12px rgba(220,38,38,0.2)',
                                  width: '100%'
                                }}
                              >
                                Reject File & Request Re-upload
                              </button>
                            </div>
                          )}
                        </div>
                        
                        <div style={{ fontSize: 12, color: '#64748b', textAlign: 'center', width: '90%' }}>
                          Dossier file: <strong>{activePreviewDoc.file_name || 'No Name'}</strong> | Type: {activePreviewDoc.document_type?.toUpperCase()}
                        </div>
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', display: 'grid', gap: 12, color: '#94a3b8' }}>
                        <span style={{ fontSize: 48 }}>📂</span>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>Select a document on the left to preview it here</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Fullscreen Overlay Canvas Mode */}
                {isFullscreen && activePreviewDoc && (
                  <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(15, 23, 42, 0.85)',
                    backdropFilter: 'blur(8px)',
                    zIndex: 9999,
                    display: 'flex',
                    flexDirection: 'column',
                    padding: 24,
                    boxSizing: 'border-box'
                  }}>
                    {/* Fullscreen Header Controls */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                      <div style={{ color: '#fff' }}>
                        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{activePreviewDoc.file_name || 'Verification Document'}</h3>
                        <span style={{ fontSize: 12, opacity: 0.8 }}>Type: {activePreviewDoc.document_type?.toUpperCase()}</span>
                      </div>

                      {/* Toolbars in Fullscreen */}
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', background: '#fff', padding: '6px 12px', borderRadius: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                          <button
                            onClick={() => setCanvasZoom(z => Math.min(4, z + 0.25))}
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: 700 }}
                          >➕</button>
                          <span style={{ fontSize: 12, fontWeight: 800, color: '#334155', minWidth: 36, textAlign: 'center' }}>
                            {Math.round(canvasZoom * 100)}%
                          </span>
                          <button
                            onClick={() => setCanvasZoom(z => Math.max(0.5, z - 0.25))}
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: 700 }}
                          >➖</button>
                          <div style={{ width: 1, height: 16, background: '#cbd5e1', margin: '0 4px' }} />
                          <button
                            onClick={() => setCanvasRotation(r => (r + 90) % 360)}
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 13 }}
                          >↻</button>
                          <button
                            onClick={() => { setCanvasZoom(1); setCanvasRotation(0); }}
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 13 }}
                          >🔄</button>
                        </div>

                        <button
                          onClick={() => setIsFullscreen(false)}
                          style={{
                            padding: '8px 16px',
                            borderRadius: 10,
                            border: 'none',
                            background: brand.red,
                            color: '#fff',
                            fontWeight: 700,
                            fontSize: 13,
                            cursor: 'pointer'
                          }}
                        >
                          ✕ Exit Fullscreen
                        </button>
                      </div>
                    </div>

                    {/* Viewport for image in Fullscreen */}
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: '#1e293b', borderRadius: 20, padding: 24 }}>
                      <img
                        src={activePreviewDoc.download_url}
                        alt="Dossier Document File Fullscreen"
                        style={{
                          maxWidth: '90%',
                          maxHeight: '90%',
                          objectFit: 'contain',
                          transform: `scale(${canvasZoom}) rotate(${canvasRotation}deg)`,
                          transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                        }}
                      />
                    </div>
                  </div>
                )}

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            padding: '14px 18px', borderRadius: 12,
            background: brand.redLight, border: `1.5px solid rgba(220,38,38,0.2)`,
            color: brand.red, fontSize: 13, fontWeight: 600,
            display: 'flex', gap: 10, alignItems: 'center'
          }}
        >⚠️ {error}</motion.div>
      )}
    </div>
  )
}

// ─── UserCard Component ──────────────────────────────────────────────────────────
function UserCard({ user, idx, getInitials, getAvatarGradient, formatDate, brand, onViewProfile, onVerify, onRevoke, onDelete, userActionInFlight, handleBlockControls, blockControlsInFlight, managerMode }) {
  const verified = user.is_verified
  
  // Document checklist status helper
  const docs = user.verification_docs || []
  const getDocStatus = (type) => {
    const d = docs.find(item => item.document_type === type)
    return d ? d.status : 'Missing'
  }

  const isPremium = Boolean(user.is_premium || (user.full_name && (user.full_name.endsWith(' [PREMIUM]') || user.full_name.includes(' [PREMIUM:'))))
  const cleanName = user.full_name ? user.full_name.replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim() : (user.email || 'User')
  const isBlocked = Boolean(user.is_blocked)
  const isOffersBlocked = Boolean(user.offers_blocked)
  const isDocsBlocked = Boolean(user.documents_not_submitted)
  const actionInFlight = (userActionInFlight && userActionInFlight[user.id]) || ''

  return (
    <motion.div
      className="users-card"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.05 * idx }}
      style={{
        background: '#fff', borderRadius: 20, overflow: 'hidden',
        border: `1.5px solid ${isBlocked ? 'rgba(220,38,38,0.35)' : isPremium ? '#fbbf24' : (verified ? '#e2e8f0' : 'rgba(255,103,31,0.25)')}`,
        boxShadow: isBlocked ? '0 4px 20px rgba(220,38,38,0.07)' : isPremium ? '0 6px 24px rgba(251,191,36,0.08)' : '0 4px 20px rgba(10,29,83,0.02)', position: 'relative',
      }}
    >
      {/* Top accent bar */}
      <div style={{ height: 5, background: isBlocked ? 'linear-gradient(90deg, #dc2626, #ef4444)' : isPremium ? 'linear-gradient(90deg, #f59e0b, #fbbf24)' : (verified ? `linear-gradient(90deg, ${brand.green}, #22c55e)` : `linear-gradient(90deg, ${brand.orange}, ${brand.amber})`) }} />

      <div style={{ padding: '16px 16px 14px' }}>
        {/* Avatar + Name */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 12, flexShrink: 0,
            background: user.profile_photo_url ? 'transparent' : getAvatarGradient(user.full_name),
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontWeight: 800, fontSize: 15,
            boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
            overflow: 'hidden',
            position: 'relative'
          }}>
            {user.profile_photo_url ? (
              <img 
                src={user.profile_photo_url} 
                alt="Profile" 
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : getInitials(cleanName)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 2 }}>
              <h4 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: brand.navy, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: 4 }}>
                {cleanName}
                {isPremium && (
                  <span 
                    title="B2B Premium Member: Minimized cancellation priority" 
                    style={{ fontSize: 12, cursor: 'help' }}
                  >
                    👑
                  </span>
                )}
              </h4>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '2px 8px', borderRadius: 999, fontSize: 10, fontWeight: 800,
                background: verified ? brand.greenLight : 'rgba(249,178,61,0.12)',
                color: verified ? brand.green : '#92400e',
                border: `1px solid ${verified ? 'rgba(22,163,74,0.2)' : 'rgba(249,178,61,0.25)'}`,
              }}>
                <span style={{
                  width: 5, height: 5, borderRadius: '50%',
                  background: verified ? brand.green : brand.orange,
                  display: 'inline-block',
                  animation: !verified ? 'pulse-dot 1.5s ease-in-out infinite' : 'none',
                }} />
                {verified ? 'Verified' : 'Pending KYC'}
              </span>
            </div>
            {/* Block flag badges */}
            {(isBlocked || isOffersBlocked || isDocsBlocked) && (
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 2 }}>
                {isBlocked && (
                  <span style={{ fontSize: 9, fontWeight: 900, padding: '2px 6px', borderRadius: 5, background: '#dc2626', color: '#fff', letterSpacing: '0.3px', textTransform: 'uppercase' }}>🚫 Blocked</span>
                )}
                {isOffersBlocked && (
                  <span style={{ fontSize: 9, fontWeight: 900, padding: '2px 6px', borderRadius: 5, background: '#7c3aed', color: '#fff', letterSpacing: '0.3px', textTransform: 'uppercase' }}>🔒 No Offers</span>
                )}
                {isDocsBlocked && (
                  <span style={{ fontSize: 9, fontWeight: 900, padding: '2px 6px', borderRadius: 5, background: '#b45309', color: '#fff', letterSpacing: '0.3px', textTransform: 'uppercase' }}>📄 KYC Req</span>
                )}
              </div>
            )}
            <p style={{ margin: 0, fontSize: 11, color: '#94a3b8', fontWeight: 600, letterSpacing: '0.3px' }}>
              ID: {user.id?.slice(0, 8).toUpperCase()}…
            </p>
          </div>
        </div>

        {/* KYC Document Checklist Tracker - Compact 3-Column Grid */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, 
          background: '#f8fafc', padding: '6px 8px', 
          borderRadius: 10, border: '1px solid #e2e8f0', 
          marginBottom: 10
        }}>
          {[
            { key: 'aadhaar', label: 'Aadhaar' },
            { key: 'pan', label: 'PAN' },
            { key: 'gst_certificate', label: 'GST' }
          ].map(d => {
            const status = getDocStatus(d.key)
            const isApproved = status === 'Approved'
            const isRejected = status === 'Rejected'
            const isPending = status === 'Pending' || status === 'Under Review'

            let badgeColor = '#64748b' // missing
            let badgeBg = '#ffffff'
            let statusText = 'Missing'

            if (isApproved) {
              badgeColor = brand.green
              badgeBg = brand.greenLight
              statusText = 'Verified'
            } else if (isRejected) {
              badgeColor = brand.red
              badgeBg = brand.redLight
              statusText = 'Rejected'
            } else if (isPending) {
              badgeColor = '#b45309'
              badgeBg = '#fef3c7'
              statusText = 'Pending'
            }

            return (
              <div 
                key={d.key} 
                style={{ 
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, 
                  fontSize: 10, fontWeight: 700, padding: '4px 2px', 
                  borderRadius: 6, color: badgeColor, background: badgeBg,
                  border: `1px solid ${isApproved ? 'rgba(22,163,74,0.2)' : isRejected ? 'rgba(220,38,38,0.2)' : isPending ? 'rgba(180,83,9,0.2)' : '#e2e8f0'}`,
                  textAlign: 'center', whiteSpace: 'nowrap'
                }}
              >
                <span>{d.label}:</span>
                <span style={{ fontSize: 9, opacity: 0.9, fontWeight: 700 }}>
                  {statusText}
                </span>
              </div>
            )
          })}
        </div>

        {/* Compact Info rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: '#64748b', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
              <polyline points="22,6 12,13 2,6" />
            </svg>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#475569', fontWeight: 500 }}>
              {user.email}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
              <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
              <line x1="12" y1="22.08" x2="12" y2="12" />
            </svg>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#475569', fontWeight: 500 }}>
              {user.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : 'Distributor'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#475569', fontWeight: 500 }}>
              Registered {formatDate(user.created_at)}
            </span>
          </div>
        </div>

        {/* Compact Unified 6-Button Controls & Management Suite */}
        <div style={{
          background: '#f8fafc',
          border: '1.5px solid #e2e8f0',
          borderRadius: 12,
          padding: '10px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8
        }}>
          {/* Suite Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={brand.navy} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <span style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: brand.navy }}>
                Controls & Actions
              </span>
            </div>
            {blockControlsInFlight[user.id] && (
              <span style={{ fontSize: 9, fontWeight: 700, color: brand.orange, animation: 'pulse-dot 1.2s infinite' }}>
                Saving…
              </span>
            )}
          </div>

          {/* Compact 6-Button 3x2 Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {/* 3 Restriction Toggles */}
            {[
              {
                key: 'is_blocked',
                label: 'Block Access',
                activeLabel: 'Blocked',
                svgIcon: (c) => (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                  </svg>
                ),
                activeBg: '#fee2e2',
                activeColor: '#dc2626',
                activeBorder: 'rgba(220, 38, 38, 0.3)',
                inactiveBg: '#ffffff',
                inactiveColor: '#475569',
                inactiveBorder: '#cbd5e1'
              },
              {
                key: 'offers_blocked',
                label: 'Block Offers',
                activeLabel: 'No Offers',
                svgIcon: (c) => (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                ),
                activeBg: '#f3e8ff',
                activeColor: '#7c3aed',
                activeBorder: 'rgba(124, 58, 237, 0.3)',
                inactiveBg: '#ffffff',
                inactiveColor: '#475569',
                inactiveBorder: '#cbd5e1'
              },
              {
                key: 'documents_not_submitted',
                label: 'Require KYC',
                activeLabel: 'KYC Req',
                svgIcon: (c) => (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                ),
                activeBg: '#fef3c7',
                activeColor: '#d97706',
                activeBorder: 'rgba(217, 119, 6, 0.3)',
                inactiveBg: '#ffffff',
                inactiveColor: '#475569',
                inactiveBorder: '#cbd5e1'
              }
            ].map(ctrl => {
              const isActive = Boolean(user[ctrl.key])
              const inFlight = Boolean(blockControlsInFlight[user.id])
              const btnColor = isActive ? ctrl.activeColor : ctrl.inactiveColor
              const btnBg = isActive ? ctrl.activeBg : ctrl.inactiveBg
              const btnBorder = isActive ? ctrl.activeBorder : ctrl.inactiveBorder

              return (
                <motion.button
                  key={ctrl.key}
                  whileHover={{ scale: inFlight || managerMode ? 1 : 1.02, y: inFlight || managerMode ? 0 : -1 }}
                  whileTap={{ scale: inFlight || managerMode ? 1 : 0.98 }}
                  disabled={inFlight || managerMode}
                  onClick={() => handleBlockControls(user.id, { [ctrl.key]: !isActive })}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    height: 32,
                    borderRadius: 8,
                    border: `1.5px solid ${btnBorder}`,
                    background: btnBg,
                    color: btnColor,
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: inFlight || managerMode ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s ease',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                  }}
                  title={`Click to toggle ${ctrl.label}`}
                >
                  {ctrl.svgIcon(btnColor)}
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {isActive ? ctrl.activeLabel : ctrl.label}
                  </span>
                </motion.button>
              )
            })}

            {/* Button 4: View Details */}
            <motion.button
              whileHover={{ scale: actionInFlight ? 1 : 1.02, y: actionInFlight ? 0 : -1 }}
              whileTap={{ scale: actionInFlight ? 1 : 0.98 }}
              disabled={Boolean(actionInFlight)}
              onClick={onViewProfile}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                height: 32,
                borderRadius: 8,
                border: '1.5px solid rgba(29,78,216,0.25)',
                background: brand.blueLight,
                color: brand.blue,
                fontSize: 10,
                fontWeight: 700,
                cursor: actionInFlight ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
              }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={brand.blue} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              <span style={{ whiteSpace: 'nowrap' }}>Details</span>
            </motion.button>

            {/* Button 5: Suspend Access or Approve User */}
            {verified ? (
              <motion.button
                whileHover={{ scale: actionInFlight ? 1 : 1.02, y: actionInFlight ? 0 : -1 }}
                whileTap={{ scale: actionInFlight ? 1 : 0.98 }}
                disabled={Boolean(actionInFlight)}
                onClick={onRevoke}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  height: 32,
                  borderRadius: 8,
                  border: '1.5px solid rgba(255,103,31,0.25)',
                  background: '#fff7ed',
                  color: brand.orange,
                  fontSize: 10,
                  fontWeight: 700,
                  cursor: actionInFlight ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={brand.orange} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <span style={{ whiteSpace: 'nowrap' }}>{actionInFlight === 'revoke' ? 'Suspending...' : 'Suspend'}</span>
              </motion.button>
            ) : (
              <motion.button
                whileHover={{ scale: actionInFlight ? 1 : 1.02, y: actionInFlight ? 0 : -1 }}
                whileTap={{ scale: actionInFlight ? 1 : 0.98 }}
                disabled={Boolean(actionInFlight)}
                onClick={onVerify}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  height: 32,
                  borderRadius: 8,
                  border: '1.5px solid rgba(22,163,74,0.25)',
                  background: '#f0fdf4',
                  color: brand.green,
                  fontSize: 10,
                  fontWeight: 700,
                  cursor: actionInFlight ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={brand.green} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
                <span style={{ whiteSpace: 'nowrap' }}>{actionInFlight === 'verify' ? 'Approving...' : 'Approve'}</span>
              </motion.button>
            )}

            {/* Button 6: Delete Account */}
            <motion.button
              whileHover={{ scale: actionInFlight ? 1 : 1.02, y: actionInFlight ? 0 : -1 }}
              whileTap={{ scale: actionInFlight ? 1 : 0.98 }}
              disabled={Boolean(actionInFlight)}
              onClick={onDelete}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                height: 32,
                borderRadius: 8,
                border: '1.5px solid rgba(220,38,38,0.25)',
                background: brand.redLight,
                color: brand.red,
                fontSize: 10,
                fontWeight: 700,
                cursor: actionInFlight ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
              }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={brand.red} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
              <span style={{ whiteSpace: 'nowrap' }}>{actionInFlight === 'delete' ? 'Deleting...' : 'Delete'}</span>
            </motion.button>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

function PageBtn({ label, active, disabled, onClick, brand }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        minWidth: 36, height: 36, padding: '0 10px', borderRadius: 10,
        border: active ? 'none' : '1.5px solid #cbd5e1',
        background: active ? `linear-gradient(135deg, ${brand.orange}, ${brand.amber})` : disabled ? '#f8fafc' : '#fff',
        color: active ? '#fff' : disabled ? '#cbd5e1' : '#475569',
        fontSize: 13, fontWeight: 700,
        cursor: disabled ? 'not-allowed' : 'pointer',
        boxShadow: active ? `0 4px 12px rgba(255,103,31,0.25)` : 'none',
        transition: 'all 0.2s ease',
      }}
    >{label}</button>
  )
}
