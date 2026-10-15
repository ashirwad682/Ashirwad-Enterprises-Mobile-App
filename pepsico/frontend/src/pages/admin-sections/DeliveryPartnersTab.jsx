import React, { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAdminAuth } from '../../context/AdminAuthContext'

const rawBase = (import.meta.env.VITE_API_BASE || '').trim()
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

const BIHAR_ROUTE_AREAS = {
  Araria: ['Forbesganj', 'Jokihat', 'Raniganj', 'Narpatganj', 'Palasi'],
  Arwal: ['Arwal', 'Karpi', 'Kaler', 'Kurtha'],
  Aurangabad: ['Daudnagar', 'Rafiganj', 'Madanpur', 'Nabinagar', 'Kutumba'],
  Banka: ['Banka', 'Amarpur', 'Katoria', 'Barahat', 'Belhar'],
  Begusarai: ['Begusarai', 'Bakhri', 'Balia', 'Cheria Bariarpur', 'Teghra'],
  Bhagalpur: ['Nathnagar', 'Kahalgaon', 'Sultanganj', 'Naugachhia', 'Sabour'],
  Bhojpur: ['Ara', 'Jagdishpur', 'Koilwar', 'Sahar', 'Piro'],
  Buxar: ['Buxar', 'Dumraon', 'Itarhi', 'Chakki', 'Chausa'],
  Darbhanga: ['Laheriasarai', 'Benipur', 'Biraul', 'Jale', 'Singhwara'],
  'East Champaran': ['Motihari', 'Raxaul', 'Mehsi', 'Chakia', 'Pakri Dayal'],
  Gaya: ['Bodh Gaya', 'Tekari', 'Sherghati', 'Imamganj', 'Belaganj'],
  Gopalganj: ['Gopalganj', 'Hathua', 'Barauli', 'Kuchaikote', 'Manjha'],
  Jamui: ['Jamui', 'Jhajha', 'Chakai', 'Sonohara', 'Gidhaur'],
  Jehanabad: ['Jehanabad', 'Makhdumpur', 'Kako', 'Ratni Faridpur'],
  Kaimur: ['Bhabua', 'Mohania', 'Adhaura', 'Durgawati', 'Ramgarh'],
  Katihar: ['Katihar', 'Barari', 'Manihari', 'Dandkhora', 'Balrampur'],
  Khagaria: ['Khagaria', 'Mansi', 'Alouli', 'Gogri', 'Parbatta'],
  Kishanganj: ['Kishanganj', 'Bahadurganj', 'Thakurganj', 'Pothia', 'Teragachh'],
  Lakhisarai: ['Lakhisarai', 'Surajgarha', 'Chanan', 'Piparia'],
  Madhepura: ['Madhepura', 'Murliganj', 'Udakishunganj', 'Bihariganj', 'Kumarkhand'],
  Madhubani: ['Madhubani', 'Jhanjharpur', 'Benipatti', 'Saharsa', 'Phulparas'],
  Munger: ['Munger', 'Jamalpur', 'Haveli Kharagpur', 'Asarganj', 'Tarapur'],
  Muzaffarpur: ['Bochahan', 'Kanti', 'Motipur', 'Sakra', 'Mushahari', 'Minapur', 'Kurhani'],
  Nalanda: ['Bihar Sharif', 'Rajgir', 'Hilsa', 'Islampur', 'Biharsharif Sadar'],
  Nawada: ['Nawada', 'Rajauli', 'Pakribarawan', 'Narhat', 'Warisaliganj'],
  Patna: ['Danapur', 'Phulwari Sharif', 'Bakhtiyarpur', 'Barh', 'Masaurhi', 'Paliganj', 'Digha', 'Patna City', 'Bihta', 'Maner'],
  Purnia: ['Purnia', 'Banmankhi', 'Dhamdaha', 'Kasba', 'Jalalgarh'],
  Rohtas: ['Sasaram', 'Dehri', 'Nokha', 'Kargahar', 'Chenari'],
  Saharsa: ['Saharsa', 'Simri Bakhtiarpur', 'Mahishi', 'Sonbarsa', 'Kahra'],
  Samastipur: ['Samastipur', 'Rosera', 'Dalsinghsarai', 'Patori', 'Sarairanjan'],
  Saran: ['Chhapra', 'Marhaura', 'Ekma', 'Baniapur', 'Garkha'],
  Sheikhpura: ['Sheikhpura', 'Barbigha', 'Chewara', 'Ghat Kusumbha'],
  Sheohar: ['Sheohar', 'Piprahi', 'Dumri Katsari', 'Purnahiya'],
  Sitamarhi: ['Sitamarhi', 'Belsand', 'Pupri', 'Riga', 'Parihar'],
  Siwan: ['Siwan', 'Mairwa', 'Ziradei', 'Barharia', 'Andar'],
  Supaul: ['Supaul', 'Nirmali', 'Triveniganj', 'Pipra', 'Basantpur'],
  Vaishali: ['Hajipur', 'Mahua', 'Lalganj', 'Patepur', 'Raja Pakar'],
  'West Champaran': ['Bettiah', 'Bagaha', 'Narkatiaganj', 'Lauriya', 'Chanpatia']
}

const BIHAR_ROUTE_OPTIONS = Object.keys(BIHAR_ROUTE_AREAS)

function splitBiharRouteArea(value) {
  const raw = String(value || '').trim()
  if (!raw) return { route: '', area: '' }

  for (const route of BIHAR_ROUTE_OPTIONS) {
    if (raw === route) return { route, area: '' }

    const prefixes = [`${route} - `, `${route} / `, `${route}: `, `${route} — `]
    for (const prefix of prefixes) {
      if (raw.startsWith(prefix)) {
        return { route, area: raw.slice(prefix.length).trim() }
      }
    }
  }

  const dashIndex = raw.indexOf(' - ')
  if (dashIndex > 0) {
    return {
      route: raw.slice(0, dashIndex).trim(),
      area: raw.slice(dashIndex + 3).trim()
    }
  }

  return { route: '', area: raw }
}

function buildBiharAssignedArea(route, area) {
  const cleanedRoute = String(route || '').trim()
  const cleanedArea = String(area || '').trim()
  if (!cleanedRoute) return cleanedArea
  if (!cleanedArea) return cleanedRoute
  return `${cleanedRoute} - ${cleanedArea}`
}

function statusBadgeStyle(status) {
  const normalized = String(status || '').toLowerCase()
  if (normalized === 'approved' || normalized === 'verified' || normalized === 'active') {
    return { bg: '#e6f4ea', color: '#137333', border: '#ceead6' }
  }
  if (normalized === 'pending' || normalized === 'under_review') {
    return { bg: '#fef7e0', color: '#b06000', border: '#feebc8' }
  }
  if (normalized === 'rejected' || normalized === 'inactive') {
    return { bg: '#fce8e6', color: '#c5221f', border: '#fad2cf' }
  }
  return { bg: '#f1f3f4', color: '#3c4043', border: '#e8eaed' }
}

export default function DeliveryPartnersTab() {
  const { adminKey } = useAdminAuth ? useAdminAuth() : { adminKey: null }
  const headers = useMemo(() => ({
    'x-admin-key': adminKey,
    'x-admin-api-key': adminKey
  }), [adminKey])

  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 640 : false)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleResize = () => setIsMobile(window.innerWidth < 640)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const [partners, setPartners] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)

  // Filtering and search state
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  // Detailed selected partner view
  const [selectedPartnerId, setSelectedPartnerId] = useState(null)
  const [detailPartner, setDetailPartner] = useState(null)
  const [detailDocs, setDetailDocs] = useState([])
  const [detailAudit, setDetailAudit] = useState([])
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [loadingAudit, setLoadingAudit] = useState(false)

  // Document action state (rejection)
  const [rejectingDocId, setRejectingDocId] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [submittingReject, setSubmittingReject] = useState(false)

  // Overall profile rejection state
  const [rejectingProfile, setRejectingProfile] = useState(false)
  const [profileRejectionReason, setProfileRejectionReason] = useState('')

  // Create Partner Modal State
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createFormData, setCreateFormData] = useState({ name: '', email: '', mobileNumber: '', route: '', area: '' })
  const [creating, setCreating] = useState(false)
  const [tempCredentials, setTempCredentials] = useState(null)
  const [copiedCredentials, setCopiedCredentials] = useState(false)

  // Edit Partner Modal State
  const [showEditModal, setShowEditModal] = useState(false)
  const [editFormData, setEditFormData] = useState({ id: '', name: '', email: '', mobileNumber: '', route: '', area: '', status: 'active', password: '' })
  const [updating, setUpdating] = useState(false)

  // Preview Image Modal
  const [previewImageUrl, setPreviewImageUrl] = useState(null)

  const sanitizePhoneInput = (value) => String(value || '').replace(/\D/g, '').slice(0, 10)

  const handleCopyCredentials = () => {
    if (!tempCredentials) return
    const text = `Email: ${tempCredentials.email}\nTemporary Password: ${tempCredentials.password}`
    navigator.clipboard.writeText(text)
    setCopiedCredentials(true)
    setTimeout(() => setCopiedCredentials(false), 2000)
  }

  useEffect(() => {
    if (adminKey) {
      fetchPartners()
    }
  }, [adminKey])

  async function fetchPartners() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/delivery/admin/delivery-partners`, { headers })
      if (!res.ok) throw new Error('Failed to fetch delivery partners summary')
      const data = await res.json()
      setPartners(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Load detailed partner information when selected
  useEffect(() => {
    if (selectedPartnerId) {
      fetchPartnerDetails(selectedPartnerId)
      fetchPartnerAuditLogs(selectedPartnerId)
    } else {
      setDetailPartner(null)
      setDetailDocs([])
      setDetailAudit([])
    }
  }, [selectedPartnerId])

  async function fetchPartnerDetails(id) {
    setLoadingDetail(true)
    try {
      const res = await fetch(`${API_BASE}/api/delivery/admin/delivery-partners/${id}`, { headers })
      if (!res.ok) throw new Error('Failed to load partner details')
      const data = await res.json()
      if (data.success) {
        setDetailPartner(data.partner)
        setDetailDocs(data.documents || [])
      }
    } catch (err) {
      setError(`Detail view error: ${err.message}`)
    } finally {
      setLoadingDetail(false)
    }
  }

  async function fetchPartnerAuditLogs(id) {
    setLoadingAudit(true)
    try {
      const res = await fetch(`${API_BASE}/api/delivery/admin/delivery-partners/${id}/audit`, { headers })
      if (!res.ok) throw new Error('Failed to load verification logs')
      const data = await res.json()
      if (data.success) {
        setDetailAudit(data.auditLogs || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingAudit(false)
    }
  }

  // Individual Document Actions
  async function handleApproveDocument(docId) {
    if (!detailPartner) return
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/delivery/admin/delivery-partners/${detailPartner.id}/documents/${docId}/approve`, {
        method: 'POST',
        headers
      })
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}))
        throw new Error(payload.error || 'Failed to approve document')
      }
      setSuccessMessage('Document approved successfully.')
      setTimeout(() => setSuccessMessage(null), 3000)
      
      // Refresh details
      fetchPartnerDetails(detailPartner.id)
      fetchPartnerAuditLogs(detailPartner.id)
      fetchPartners() // Refresh summary counts in main grid
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleRejectDocument(e) {
    e.preventDefault()
    if (!detailPartner || !rejectingDocId) return
    if (!rejectionReason.trim()) {
      setError('Please provide a reason for document rejection.')
      return
    }

    setSubmittingReject(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/delivery/admin/delivery-partners/${detailPartner.id}/documents/${rejectingDocId}/reject`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ reason: rejectionReason.trim() })
      })

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}))
        throw new Error(payload.error || 'Failed to reject document')
      }

      setSuccessMessage('Document marked as rejected.')
      setTimeout(() => setSuccessMessage(null), 3000)
      setRejectingDocId(null)
      setRejectionReason('')
      
      // Refresh details
      fetchPartnerDetails(detailPartner.id)
      fetchPartnerAuditLogs(detailPartner.id)
      fetchPartners()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmittingReject(false)
    }
  }

  // Overall Profile Actions
  async function handleApproveProfile() {
    if (!detailPartner) return
    if (!window.confirm('Are you sure you want to approve this delivery partner profile overall? This will mark them as verified.')) return

    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/delivery/admin/delivery-partners/${detailPartner.id}/approve`, {
        method: 'POST',
        headers
      })
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}))
        throw new Error(payload.error || 'Failed to approve profile')
      }

      setSuccessMessage('Overall profile verification approved successfully.')
      setTimeout(() => setSuccessMessage(null), 3000)

      fetchPartnerDetails(detailPartner.id)
      fetchPartnerAuditLogs(detailPartner.id)
      fetchPartners()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleRejectProfile(e) {
    e.preventDefault()
    if (!detailPartner) return
    if (!profileRejectionReason.trim()) {
      setError('Please provide a rejection reason.')
      return
    }

    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/delivery/admin/delivery-partners/${detailPartner.id}/reject`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ reason: profileRejectionReason.trim() })
      })

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}))
        throw new Error(payload.error || 'Failed to reject profile')
      }

      setSuccessMessage('Overall profile marked as rejected.')
      setTimeout(() => setSuccessMessage(null), 3000)
      setRejectingProfile(false)
      setProfileRejectionReason('')

      fetchPartnerDetails(detailPartner.id)
      fetchPartnerAuditLogs(detailPartner.id)
      fetchPartners()
    } catch (err) {
      setError(err.message)
    }
  }

  // Create Partner Form Handler
  async function handleCreatePartnerSubmit(e) {
    e.preventDefault()
    setError(null)
    setTempCredentials(null)

    const normalizedMobileNumber = sanitizePhoneInput(createFormData.mobileNumber)
    const assignedArea = buildBiharAssignedArea(createFormData.route, createFormData.area)

    if (!createFormData.name.trim() || !createFormData.email.trim() || !normalizedMobileNumber || !createFormData.route || !createFormData.area) {
      setError('All fields are required')
      return
    }

    if (!/^\d{10}$/.test(normalizedMobileNumber)) {
      setError('Mobile number must be exactly 10 digits')
      return
    }

    if (!BIHAR_ROUTE_OPTIONS.includes(createFormData.route)) {
      setError('Please select a valid Bihar district')
      return
    }

    if (!BIHAR_ROUTE_AREAS[createFormData.route]?.includes(createFormData.area)) {
      setError('Please select a valid area')
      return
    }

    setCreating(true)
    try {
      const res = await fetch(`${API_BASE}/api/delivery/admin/create`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: createFormData.name.trim(),
          email: createFormData.email.trim(),
          mobileNumber: normalizedMobileNumber,
          assignedArea
        })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create partner')

      setTempCredentials({
        id: data.deliveryPartner.delivery_partner_id,
        email: data.deliveryPartner.email,
        password: data.tempPassword
      })

      setCreateFormData({ name: '', email: '', mobileNumber: '', route: '', area: '' })
      fetchPartners()
    } catch (err) {
      setError(err.message)
    } finally {
      setCreating(false)
    }
  }

  // Start Edit Partner Form
  function handleOpenEditModal(partner) {
    setError(null)
    const { route, area } = splitBiharRouteArea(partner.assigned_area || '')
    setEditFormData({
      id: partner.id,
      name: partner.name || '',
      email: partner.email || '',
      mobileNumber: String(partner.mobile_number || '').replace(/\D/g, '').slice(0, 10),
      route,
      area,
      status: partner.status || 'active',
      password: ''
    })
    setShowEditModal(true)
  }

  // Edit Partner Form Handler
  async function handleEditPartnerSubmit(e) {
    e.preventDefault()
    setError(null)
    setUpdating(true)

    const normalizedMobileNumber = sanitizePhoneInput(editFormData.mobileNumber)
    const assignedArea = buildBiharAssignedArea(editFormData.route, editFormData.area)

    if (!editFormData.name.trim() || !editFormData.email.trim() || !normalizedMobileNumber || !editFormData.route || !editFormData.area) {
      setError('All fields are required')
      setUpdating(false)
      return
    }

    const payload = {
      name: editFormData.name.trim(),
      email: editFormData.email.trim().toLowerCase(),
      mobile_number: normalizedMobileNumber,
      assigned_area: assignedArea,
      status: editFormData.status
    }

    if (editFormData.password.trim()) {
      payload.password = editFormData.password.trim()
    }

    try {
      const res = await fetch(`${API_BASE}/api/admin/delivery-partners/${editFormData.id}`, {
        method: 'PUT',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update partner')

      setSuccessMessage('Delivery partner profile details updated successfully.')
      setTimeout(() => setSuccessMessage(null), 3000)
      setShowEditModal(false)
      
      if (selectedPartnerId === editFormData.id) {
        fetchPartnerDetails(editFormData.id)
      }
      fetchPartners()
    } catch (err) {
      setError(err.message)
    } finally {
      setUpdating(false)
    }
  }

  // Deactivate Partner Toggle (Drawer shortcut)
  async function handleToggleStatus(partner) {
    const newStatus = partner.status === 'active' ? 'inactive' : 'active'
    if (!window.confirm(`Are you sure you want to make this partner account ${newStatus.toUpperCase()}?`)) return

    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/delivery/admin/delivery-partners/${partner.id}`, {
        method: 'PATCH',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: newStatus })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update partner status')

      setSuccessMessage(`Partner marked as ${newStatus}.`)
      setTimeout(() => setSuccessMessage(null), 3000)

      fetchPartnerDetails(partner.id)
      fetchPartners()
    } catch (err) {
      setError(err.message)
    }
  }

  // Permanently delete partner and ALL associated data
  async function handleDeletePartner(partner) {
    if (!window.confirm(
      `⚠️ PERMANENT DELETE\n\nThis will permanently delete "${partner.name}" and all their data including:\n• Login credentials\n• Verification documents\n• Audit logs\n• Attendance records\n\nThis action CANNOT be undone. Type DELETE to confirm.`
    )) return

    const confirmText = window.prompt('Type DELETE to permanently delete this account:')
    if (confirmText !== 'DELETE') {
      setError('Deletion cancelled — confirmation text did not match.')
      return
    }

    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/admin/delivery-partners/${partner.id}`, {
        method: 'DELETE',
        headers
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to delete partner')

      setSuccessMessage(`Partner "${partner.name}" and all associated data has been permanently deleted.`)
      setTimeout(() => setSuccessMessage(null), 4000)
      setSelectedPartnerId(null)
      fetchPartners()
    } catch (err) {
      setError(err.message)
    }
  }

  // Filter and search computation
  const filteredPartners = useMemo(() => {
    return partners.filter(p => {
      // Search matches
      const query = searchQuery.trim().toLowerCase()
      const matchesSearch = !query || 
        String(p.name || '').toLowerCase().includes(query) ||
        String(p.email || '').toLowerCase().includes(query) ||
        String(p.delivery_partner_id || '').toLowerCase().includes(query) ||
        String(p.mobile_number || '').toLowerCase().includes(query)

      // Status matches
      const matchesStatus = statusFilter === 'all' || 
        (statusFilter === 'pending' && (p.verification_status === 'pending' || p.overall_approval_status === 'pending')) ||
        (statusFilter === 'under_review' && p.verification_status === 'under_review') ||
        (statusFilter === 'approved' && p.verification_status === 'approved') ||
        (statusFilter === 'rejected' && p.verification_status === 'rejected')

      return matchesSearch && matchesStatus
    })
  }, [partners, searchQuery, statusFilter])

  // Count helper functions
  const counts = useMemo(() => {
    return {
      all: partners.length,
      pending: partners.filter(p => p.verification_status === 'pending' || p.overall_approval_status === 'pending').length,
      under_review: partners.filter(p => p.verification_status === 'under_review').length,
      approved: partners.filter(p => p.verification_status === 'approved').length,
      rejected: partners.filter(p => p.verification_status === 'rejected').length
    }
  }, [partners])

  return (
    <div style={{ position: 'relative', display: 'grid', gap: 24 }}>

      {/* ── Hero Header ───────────────────────────────── */}
      <div style={{
        background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4338ca 100%)',
        borderRadius: 24,
        padding: isMobile ? '24px 20px' : '32px 36px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Decorative blobs */}
        <div style={{ position: 'absolute', top: -60, right: -60, width: 220, height: 220, borderRadius: '50%', background: 'rgba(255,255,255,0.04)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: -40, left: 80, width: 140, height: 140, borderRadius: '50%', background: 'rgba(255,255,255,0.03)', pointerEvents: 'none' }} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, position: 'relative', zIndex: 1 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.15)', display: 'grid', placeItems: 'center', fontSize: 18, border: '1px solid rgba(255,255,255,0.2)', backdropFilter: 'blur(10px)' }}>
                🛵
              </div>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'rgba(255,255,255,0.55)', textTransform: 'uppercase', letterSpacing: '1.2px' }}>
                Verification Center
              </span>
            </div>
            <h2 style={{ margin: 0, fontSize: isMobile ? 20 : 26, fontWeight: 900, color: '#ffffff', lineHeight: 1.2, letterSpacing: '-0.3px' }}>
              Delivery Partner Fleet
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: 'rgba(255,255,255,0.6)', fontWeight: 500, lineHeight: 1.5 }}>
              Manage identity verification, live photos, and partner profiles.
            </p>
          </div>

          <button
            onClick={() => { setError(null); setTempCredentials(null); setShowCreateModal(true) }}
            style={{
              padding: '12px 20px',
              background: 'rgba(255,255,255,0.15)',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.25)',
              borderRadius: 14,
              fontWeight: 800,
              cursor: 'pointer',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              backdropFilter: 'blur(10px)',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.22)'}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'}
          >
            ＋ Register New Partner
          </button>
        </div>

        {/* Stats Row */}
        <div style={{ display: 'flex', gap: 12, marginTop: 24, flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
          {[
            { label: 'Total', value: counts.all, color: '#a5b4fc' },
            { label: 'Pending', value: counts.pending, color: '#fcd34d' },
            { label: 'Reviewing', value: counts.under_review, color: '#7dd3fc' },
            { label: 'Verified', value: counts.approved, color: '#6ee7b7' },
            { label: 'Rejected', value: counts.rejected, color: '#fca5a5' },
          ].map(stat => (
            <div key={stat.label} style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: 12,
              padding: '10px 16px',
              backdropFilter: 'blur(10px)',
              display: 'flex',
              alignItems: 'center',
              gap: 10
            }}>
              <span style={{ fontSize: 18, fontWeight: 900, color: stat.color, lineHeight: 1 }}>{stat.value}</span>
              <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.55)', fontWeight: 600 }}>{stat.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Alerts ───────────────────────────────────── */}
      {error && (
        <div style={{ background: '#fef2f2', color: '#b91c1c', padding: '12px 18px', borderRadius: 14, fontSize: 13.5, border: '1.5px solid #fecaca', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
          ⚠️ {error}
        </div>
      )}
      {successMessage && (
        <div style={{ background: '#ecfdf5', color: '#047857', padding: '12px 18px', borderRadius: 14, fontSize: 13.5, border: '1.5px solid #a7f3d0', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
          ✓ {successMessage}
        </div>
      )}

      {/* ── Search Bar ───────────────────────────────── */}
      <div style={{ position: 'relative', maxWidth: 440 }}>
        <input
          type="text"
          placeholder="Search partners by name, ID, email, phone…"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          style={{
            width: '100%',
            padding: '12px 16px 12px 44px',
            borderRadius: 14,
            border: '1.5px solid #e2e8f0',
            fontSize: 13.5,
            color: '#1e293b',
            background: '#ffffff',
            outline: 'none',
            transition: 'all 0.2s',
            boxSizing: 'border-box',
            boxShadow: '0 2px 8px rgba(15,23,42,0.04)',
            fontWeight: 500
          }}
          onFocus={e => { e.target.style.borderColor = '#4f46e5'; e.target.style.boxShadow = '0 0 0 3px rgba(79,70,229,0.12)' }}
          onBlur={e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = '0 2px 8px rgba(15,23,42,0.04)' }}
        />
        <span style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 15, pointerEvents: 'none' }}>🔍</span>
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: '#f1f5f9', border: 'none', borderRadius: '50%', width: 22, height: 22, cursor: 'pointer', color: '#64748b', fontSize: 12, display: 'grid', placeItems: 'center' }}
          >×</button>
        )}
      </div>

      {/* ── Grid ─────────────────────────────────────── */}
      {loading ? (
        <div style={{ display: 'grid', placeItems: 'center', height: 240 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 36, height: 36, border: '3px solid #e2e8f0', borderTopColor: '#4f46e5', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
            <div style={{ color: '#64748b', fontSize: 13, fontWeight: 500 }}>Loading partner directory…</div>
          </div>
        </div>
      ) : filteredPartners.length === 0 ? (
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 20, padding: '60px 24px', textAlign: 'center', color: '#94a3b8', boxShadow: '0 2px 12px rgba(15,23,42,0.04)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>📭</div>
          <div style={{ fontSize: 17, fontWeight: 900, color: '#334155', marginBottom: 6 }}>No Partners Found</div>
          <div style={{ fontSize: 13, fontWeight: 500 }}>Try a different search term or clear the filter.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: 18 }}>
          {filteredPartners.map(partner => {
            const vBadge = statusBadgeStyle(partner.verification_status)
            const sBadge = statusBadgeStyle(partner.status)
            const docSummary = partner.document_summary || { total: 0, pending: 0, approved: 0, rejected: 0 }

            // Generate initials
            const names = String(partner.name || '').trim().split(/\s+/)
            const initials = names.length > 1
              ? `${names[0][0]}${names[names.length - 1][0]}`.toUpperCase()
              : names[0] ? names[0].slice(0, 2).toUpperCase() : 'DP'

            // Doc progress values
            const docApproved = docSummary.approved || 0
            const docPending = docSummary.pending || 0
            const docRejected = docSummary.rejected || 0
            const docsTotal = 3

            // Top stripe color
            const stripeColor = partner.verification_status === 'approved'
              ? 'linear-gradient(90deg, #10b981, #34d399)'
              : partner.verification_status === 'rejected'
                ? 'linear-gradient(90deg, #ef4444, #f87171)'
                : partner.verification_status === 'under_review'
                  ? 'linear-gradient(90deg, #3b82f6, #60a5fa)'
                  : 'linear-gradient(90deg, #f59e0b, #fbbf24)'

            // Avatar gradient
            const avatarStyle = partner.verification_status === 'approved'
              ? { bg: 'linear-gradient(135deg, #059669, #10b981)', color: '#ffffff' }
              : partner.verification_status === 'rejected'
                ? { bg: 'linear-gradient(135deg, #dc2626, #ef4444)', color: '#ffffff' }
                : partner.verification_status === 'under_review'
                  ? { bg: 'linear-gradient(135deg, #1d4ed8, #3b82f6)', color: '#ffffff' }
                  : { bg: 'linear-gradient(135deg, #d97706, #f59e0b)', color: '#ffffff' }

            return (
              <motion.div
                key={partner.id}
                whileHover={{ y: -6, boxShadow: '0 20px 40px rgba(79, 70, 229, 0.12)' }}
                transition={{ type: 'spring', stiffness: 300, damping: 22 }}
                style={{
                  background: '#ffffff',
                  border: '1px solid #e8edf5',
                  borderRadius: 22,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  boxShadow: '0 2px 12px rgba(15, 23, 42, 0.06)',
                  opacity: partner.status === 'inactive' ? 0.82 : 1,
                  transition: 'all 0.2s ease',
                  position: 'relative',
                  overflow: 'hidden'
                }}
                onClick={() => setSelectedPartnerId(partner.id)}
              >
                {/* Top color stripe */}
                <div style={{ height: 5, background: stripeColor, flexShrink: 0 }} />

                {/* Card Body */}
                <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>

                  {/* Header row */}
                  <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                    {/* Avatar */}
                    <div style={{
                      width: 50,
                      height: 50,
                      borderRadius: 14,
                      background: avatarStyle.bg,
                      color: avatarStyle.color,
                      display: 'grid',
                      placeItems: 'center',
                      fontWeight: 900,
                      fontSize: 16,
                      flexShrink: 0,
                      boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                      letterSpacing: '0.5px'
                    }}>
                      {initials}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4 style={{ margin: 0, fontSize: 15.5, fontWeight: 900, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1.25 }}>
                        {partner.name}
                      </h4>
                      <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600, marginTop: 3, display: 'block', fontFamily: 'monospace' }}>
                        {partner.delivery_partner_id}
                      </span>
                      {/* Status pills */}
                      <div style={{ display: 'flex', gap: 5, marginTop: 7, flexWrap: 'wrap' }}>
                        <span style={{
                          padding: '3px 9px',
                          borderRadius: 20,
                          fontSize: 10,
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          letterSpacing: '0.4px',
                          background: sBadge.bg,
                          color: sBadge.color,
                          border: `1px solid ${sBadge.border}`
                        }}>
                          {String(partner.status || 'active')}
                        </span>
                        <span style={{
                          padding: '3px 9px',
                          borderRadius: 20,
                          fontSize: 10,
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          letterSpacing: '0.4px',
                          background: vBadge.bg,
                          color: vBadge.color,
                          border: `1px solid ${vBadge.border}`
                        }}>
                          {String(partner.verification_status || 'pending').replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Info rows */}
                  <div style={{ background: '#f8fafc', borderRadius: 12, overflow: 'hidden', border: '1px solid #f1f5f9' }}>
                    {[
                      { icon: '✉', value: partner.email, mono: true },
                      { icon: '📞', value: partner.mobile_number || 'No phone' },
                      { icon: '📍', value: partner.assigned_area || 'Not assigned', bold: true },
                    ].map((row, i, arr) => (
                      <div key={i} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '9px 14px',
                        borderBottom: i < arr.length - 1 ? '1px solid #f1f5f9' : 'none',
                        fontSize: 12.5,
                        color: row.bold ? '#1e293b' : '#475569',
                        fontWeight: row.bold ? 700 : 500,
                        fontFamily: row.mono ? 'monospace' : 'inherit'
                      }}>
                        <span style={{ fontSize: 13, flexShrink: 0, width: 16, textAlign: 'center' }}>{row.icon}</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.value}</span>
                      </div>
                    ))}
                  </div>

                  {/* Doc progress bar + Review link */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 2 }}>
                    <div style={{ flex: 1, marginRight: 16 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Documents</span>
                        <span style={{ fontSize: 11, fontWeight: 800, color: docApproved === docsTotal ? '#059669' : '#64748b' }}>
                          {docApproved}/{docsTotal}
                        </span>
                      </div>
                      {/* Segmented progress bar */}
                      <div style={{ display: 'flex', gap: 3, height: 5, borderRadius: 4, overflow: 'hidden' }}>
                        {[0, 1, 2].map(i => {
                          let bg = '#e2e8f0'
                          if (i < docApproved) bg = '#10b981'
                          else if (i < docApproved + docPending) bg = '#f59e0b'
                          else if (i < docApproved + docPending + docRejected) bg = '#ef4444'
                          return <div key={i} style={{ flex: 1, background: bg, borderRadius: 3, transition: 'background 0.3s' }} />
                        })}
                      </div>
                    </div>

                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 12.5,
                      fontWeight: 800,
                      color: '#4f46e5',
                      padding: '6px 12px',
                      background: 'rgba(79,70,229,0.06)',
                      borderRadius: 10,
                      border: '1px solid rgba(79,70,229,0.12)',
                      flexShrink: 0,
                      transition: 'all 0.15s'
                    }}>
                      Review →
                    </div>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}



      {/* Slide-over Detail Drawer */}
      <AnimatePresence>
        {selectedPartnerId && (
          <>
            {/* Dark Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!rejectingDocId && !rejectingProfile) {
                  setSelectedPartnerId(null)
                }
              }}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(15, 23, 42, 0.4)',
                backdropFilter: 'blur(8px)',
                zIndex: 1000
              }}
            />

            {/* Slide-in Panel */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              style={{
                position: 'fixed',
                top: 0,
                right: 0,
                bottom: 0,
                width: 'min(100vw, 560px)',
                background: '#f8fafc',
                boxShadow: '-20px 0 60px rgba(15, 23, 42, 0.18)',
                zIndex: 1001,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}
            >
              {/* ── Premium Header ───────────────────────── */}
              <div style={{
                background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4f46e5 100%)',
                padding: isMobile ? '20px 20px 24px' : '28px 32px 32px',
                position: 'relative',
                overflow: 'hidden'
              }}>
                {/* Decorative circles */}
                <div style={{ position: 'absolute', top: -40, right: -40, width: 140, height: 140, borderRadius: '50%', background: 'rgba(255,255,255,0.04)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', bottom: -20, left: 60, width: 80, height: 80, borderRadius: '50%', background: 'rgba(255,255,255,0.03)', pointerEvents: 'none' }} />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', zIndex: 1 }}>
                  <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                    {/* Avatar */}
                    <div style={{
                      width: 58,
                      height: 58,
                      borderRadius: 16,
                      background: 'linear-gradient(135deg, rgba(255,255,255,0.2), rgba(255,255,255,0.08))',
                      border: '2px solid rgba(255,255,255,0.2)',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 20,
                      fontWeight: 900,
                      color: '#ffffff',
                      flexShrink: 0,
                      backdropFilter: 'blur(10px)'
                    }}>
                      {detailPartner
                        ? String(detailPartner.name || 'DP').trim().split(/\s+/).map(w => w[0]).slice(0,2).join('').toUpperCase()
                        : '…'}
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: isMobile ? 17 : 20, fontWeight: 900, color: '#ffffff', lineHeight: 1.2 }}>
                        {loadingDetail ? 'Loading…' : (detailPartner?.name || '—')}
                      </h3>
                      <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 5, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ background: 'rgba(255,255,255,0.12)', padding: '2px 10px', borderRadius: 20, fontWeight: 700, fontSize: 11 }}>
                          {detailPartner?.delivery_partner_id || '—'}
                        </span>
                        {detailPartner && (
                          <span>Joined {new Date(detailPartner.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {detailPartner && (
                      <button
                        onClick={() => handleOpenEditModal(detailPartner)}
                        style={{
                          padding: '8px 16px',
                          background: 'rgba(255,255,255,0.15)',
                          color: '#ffffff',
                          border: '1px solid rgba(255,255,255,0.25)',
                          borderRadius: 10,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          backdropFilter: 'blur(10px)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          transition: 'all 0.15s'
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.22)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'}
                      >
                        ✏ Edit
                      </button>
                    )}
                    <button
                      onClick={() => setSelectedPartnerId(null)}
                      style={{
                        border: '1px solid rgba(255,255,255,0.2)',
                        background: 'rgba(255,255,255,0.1)',
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        fontSize: 16,
                        fontWeight: 700,
                        cursor: 'pointer',
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        transition: 'all 0.15s'
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.2)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                    >
                      ×
                    </button>
                  </div>
                </div>

                {/* Status Pills Row */}
                {detailPartner && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 20, flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
                    {[
                      { label: 'Verification', value: detailPartner.verification_status || 'pending' },
                      { label: 'Account', value: detailPartner.status || 'active' }
                    ].map(pill => {
                      const isGood = ['approved', 'active', 'verified'].includes(String(pill.value).toLowerCase())
                      const isBad = ['rejected', 'inactive'].includes(String(pill.value).toLowerCase())
                      const pillColor = isGood ? '#10b981' : isBad ? '#ef4444' : '#f59e0b'
                      return (
                        <div key={pill.label} style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          background: 'rgba(255,255,255,0.1)',
                          border: '1px solid rgba(255,255,255,0.15)',
                          borderRadius: 20,
                          padding: '6px 14px',
                          backdropFilter: 'blur(10px)'
                        }}>
                          <div style={{ width: 7, height: 7, borderRadius: '50%', background: pillColor, boxShadow: `0 0 6px ${pillColor}` }} />
                          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', fontWeight: 600 }}>{pill.label}:</span>
                          <span style={{ fontSize: 11, color: '#ffffff', fontWeight: 800, textTransform: 'uppercase' }}>{pill.value}</span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* ── Scrollable Body ──────────────────────── */}
              <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '20px 16px' : '28px 32px', display: 'flex', flexDirection: 'column', gap: 24 }}>
                {loadingDetail ? (
                  <div style={{ display: 'grid', placeItems: 'center', height: '100%', flexDirection: 'column', gap: 12 }}>
                    <div style={{ width: 36, height: 36, border: '3px solid #e2e8f0', borderTopColor: '#4f46e5', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                    <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 10, fontWeight: 500 }}>Loading partner details…</div>
                  </div>
                ) : detailPartner ? (
                  <>
                    {/* Profile Details Card */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                        <div style={{ width: 3, height: 16, background: 'linear-gradient(180deg, #4f46e5, #818cf8)', borderRadius: 4 }} />
                        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.7px' }}>Profile Details</span>
                      </div>
                      <div style={{
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 18,
                        overflow: 'hidden',
                        boxShadow: '0 2px 12px rgba(15,23,42,0.04)'
                      }}>
                        {[
                          { label: 'Mobile', value: detailPartner.mobile_number, icon: '📱' },
                          { label: 'Assigned Area', value: detailPartner.assigned_area, icon: '📍' },
                          { label: 'Vehicle Type', value: detailPartner.vehicle_type?.replace('_', ' '), icon: '🚗' },
                          { label: 'Vehicle Number', value: detailPartner.vehicle_number, icon: '🔢' },
                          { label: 'Address', value: detailPartner.address_line, icon: '🏠', span: true },
                        ].filter(f => f.value).map((field, i, arr) => (
                          <div key={field.label} style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 14,
                            padding: '14px 20px',
                            borderBottom: i < arr.length - 1 ? '1px solid #f1f5f9' : 'none',
                            background: i % 2 === 0 ? '#ffffff' : '#fafbfc'
                          }}>
                            <span style={{ fontSize: 15, flexShrink: 0, marginTop: 1 }}>{field.icon}</span>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 3 }}>{field.label}</div>
                              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', textTransform: field.label === 'Vehicle Type' ? 'capitalize' : 'none' }}>
                                {field.value || 'Not Provided'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Live Photo */}
                    {(detailPartner.profile_photo_url || true) && (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                          <div style={{ width: 3, height: 16, background: 'linear-gradient(180deg, #0ea5e9, #38bdf8)', borderRadius: 4 }} />
                          <span style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.7px' }}>Live-Capture Photo</span>
                        </div>
                        <div style={{
                          background: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: 18,
                          padding: 20,
                          display: 'flex',
                          gap: 18,
                          alignItems: 'center',
                          boxShadow: '0 2px 12px rgba(15,23,42,0.04)'
                        }}>
                          <div style={{
                            width: 80,
                            height: 80,
                            borderRadius: 16,
                            border: detailPartner.profile_photo_url ? '2px solid #4f46e5' : '2px dashed #cbd5e1',
                            overflow: 'hidden',
                            background: '#f8fafc',
                            cursor: detailPartner.profile_photo_url ? 'zoom-in' : 'default',
                            flexShrink: 0,
                            boxShadow: detailPartner.profile_photo_url ? '0 4px 12px rgba(79,70,229,0.15)' : 'none'
                          }}
                            onClick={() => detailPartner.profile_photo_url && setPreviewImageUrl(detailPartner.profile_photo_url)}
                          >
                            {detailPartner.profile_photo_url ? (
                              <img src={detailPartner.profile_photo_url} alt="Live Photo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', fontSize: 28, color: '#cbd5e1' }}>👤</div>
                            )}
                          </div>
                          <div style={{ flex: 1 }}>
                            {detailPartner.profile_photo_url ? (
                              <>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} />
                                  <span style={{ fontSize: 13, fontWeight: 700, color: '#047857' }}>Live capture confirmed</span>
                                </div>
                                <button
                                  onClick={() => setPreviewImageUrl(detailPartner.profile_photo_url)}
                                  style={{ padding: '7px 14px', background: '#eff6ff', color: '#1d4ed8', border: 'none', borderRadius: 9, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                                >
                                  🔍 View Fullscreen
                                </button>
                              </>
                            ) : (
                              <>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} />
                                  <span style={{ fontSize: 13, fontWeight: 700, color: '#92400e' }}>Not captured yet</span>
                                </div>
                                <div style={{ fontSize: 12, color: '#94a3b8' }}>Partner hasn't completed live photo verification.</div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Documents Section */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                        <div style={{ width: 3, height: 16, background: 'linear-gradient(180deg, #f59e0b, #fbbf24)', borderRadius: 4 }} />
                        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.7px' }}>ID & Registration Documents</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {['aadhaar', 'driving_license', 'vehicle_rc'].map(docType => {
                          const doc = detailDocs.find(d => d.document_type === docType)
                          const label = { aadhaar: 'Aadhaar Card', driving_license: 'Driving License', vehicle_rc: 'Vehicle RC' }[docType]
                          const icon = { aadhaar: '🪪', driving_license: '🚗', vehicle_rc: '📋' }[docType]
                          const statusInfo = {
                            approved: { dot: '#10b981', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0', label: 'APPROVED' },
                            pending: { dot: '#f59e0b', bg: '#fffbeb', color: '#92400e', border: '#fde68a', label: 'PENDING' },
                            rejected: { dot: '#ef4444', bg: '#fef2f2', color: '#b91c1c', border: '#fecaca', label: 'REJECTED' },
                            missing: { dot: '#94a3b8', bg: '#f8fafc', color: '#475569', border: '#e2e8f0', label: 'MISSING' }
                          }[doc ? doc.status : 'missing']

                          return (
                            <div key={docType} style={{
                              background: '#ffffff',
                              border: `1px solid ${statusInfo.border}`,
                              borderLeft: `4px solid ${statusInfo.dot}`,
                              borderRadius: 16,
                              padding: '16px 20px',
                              boxShadow: '0 2px 8px rgba(15,23,42,0.03)'
                            }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: doc ? 10 : 8 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                  <span style={{ fontSize: 18 }}>{icon}</span>
                                  <span style={{ fontSize: 13.5, fontWeight: 800, color: '#1e293b' }}>{label}</span>
                                </div>
                                <div style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  background: statusInfo.bg,
                                  border: `1px solid ${statusInfo.border}`,
                                  borderRadius: 20,
                                  padding: '3px 10px'
                                }}>
                                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: statusInfo.dot }} />
                                  <span style={{ fontSize: 10, fontWeight: 800, color: statusInfo.color }}>{statusInfo.label}</span>
                                </div>
                              </div>

                              {doc ? (
                                <>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#64748b' }}>
                                    <span>Uploaded: {new Date(doc.uploaded_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                                    <a href={doc.file_url} target="_blank" rel="noreferrer"
                                      style={{ color: '#4f46e5', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                                      📄 Open File ↗
                                    </a>
                                  </div>

                                  {doc.status === 'rejected' && doc.rejection_reason && (
                                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: 10, padding: '10px 14px', fontSize: 12.5, marginTop: 10 }}>
                                      <strong>Rejection Reason:</strong> {doc.rejection_reason}
                                    </div>
                                  )}

                                  {doc.status === 'pending' && (
                                    <div style={{ display: 'flex', gap: 10, borderTop: '1px solid #f1f5f9', paddingTop: 14, marginTop: 12 }}>
                                      <button
                                        onClick={() => handleApproveDocument(doc.id)}
                                        style={{ flex: 1, padding: '9px 14px', background: 'linear-gradient(135deg, #10b981, #059669)', color: '#fff', border: 'none', borderRadius: 10, fontSize: 12.5, fontWeight: 800, cursor: 'pointer', boxShadow: '0 2px 8px rgba(16,185,129,0.25)' }}
                                      >
                                        ✓ Approve
                                      </button>
                                      <button
                                        onClick={() => setRejectingDocId(doc.id)}
                                        style={{ flex: 1, padding: '9px 14px', background: '#fff', color: '#ef4444', border: '1.5px solid #fca5a5', borderRadius: 10, fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}
                                      >
                                        ✕ Reject
                                      </button>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div style={{ fontSize: 12.5, color: '#94a3b8', fontStyle: 'italic' }}>
                                  Document not yet uploaded by the delivery partner.
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Audit Trail */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                        <div style={{ width: 3, height: 16, background: 'linear-gradient(180deg, #8b5cf6, #a78bfa)', borderRadius: 4 }} />
                        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.7px' }}>Verification Audit Trail</span>
                      </div>
                      {loadingAudit ? (
                        <div style={{ fontSize: 12.5, color: '#64748b', padding: '16px 0' }}>Loading trail…</div>
                      ) : detailAudit.length === 0 ? (
                        <div style={{
                          background: '#fff',
                          border: '1px solid #e2e8f0',
                          borderRadius: 14,
                          padding: '20px',
                          textAlign: 'center',
                          boxShadow: '0 2px 8px rgba(15,23,42,0.03)'
                        }}>
                          <div style={{ fontSize: 22, marginBottom: 6 }}>📋</div>
                          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>No verification events recorded yet</div>
                        </div>
                      ) : (
                        <div style={{ position: 'relative', paddingLeft: 20 }}>
                          <div style={{ position: 'absolute', left: 6, top: 6, bottom: 6, width: 2, background: 'linear-gradient(180deg, #8b5cf6, #e2e8f0)', borderRadius: 2 }} />
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 200, overflowY: 'auto', paddingRight: 4 }}>
                            {detailAudit.map((log, i) => (
                              <div key={log.id} style={{ position: 'relative' }}>
                                <div style={{ position: 'absolute', left: -22, top: 12, width: 10, height: 10, borderRadius: '50%', background: '#8b5cf6', border: '2px solid #fff', boxShadow: '0 0 0 2px #8b5cf6' }} />
                                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 14px', boxShadow: '0 1px 4px rgba(15,23,42,0.04)' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontSize: 12, fontWeight: 800, color: '#334155' }}>
                                      {log.action.replace(/_/g, ' ').toUpperCase()}
                                    </span>
                                    <span style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 600 }}>
                                      {new Date(log.performed_at).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })}
                                    </span>
                                  </div>
                                  {log.notes && <div style={{ marginTop: 4, fontSize: 12, color: '#475569' }}>{log.notes}</div>}
                                  {log.rejection_reason && (
                                    <div style={{ marginTop: 4, fontSize: 12, color: '#b91c1c', fontWeight: 600 }}>Reason: {log.rejection_reason}</div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : null}
              </div>

              {/* ── Footer Actions ───────────────────────── */}
              {detailPartner && (
                <div style={{
                  borderTop: '1px solid #e2e8f0',
                  background: '#ffffff',
                  padding: isMobile ? '16px 16px' : '20px 32px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}>
                  {/* Toggle Status */}
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      onClick={() => handleToggleStatus(detailPartner)}
                      style={{
                        flex: 1,
                        padding: '11px 16px',
                        background: detailPartner.status === 'active' ? '#fff7ed' : '#ecfdf5',
                        color: detailPartner.status === 'active' ? '#c2410c' : '#047857',
                        border: `1.5px solid ${detailPartner.status === 'active' ? '#fed7aa' : '#a7f3d0'}`,
                        borderRadius: 12,
                        fontWeight: 800,
                        fontSize: 13,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        transition: 'all 0.15s'
                      }}
                    >
                      {detailPartner.status === 'active' ? '⏸ Deactivate' : '▶ Activate'}
                    </button>

                    {detailPartner.verification_status !== 'approved' && (
                      <button
                        onClick={handleApproveProfile}
                        style={{
                          flex: 2,
                          padding: '11px 16px',
                          background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 12,
                          fontWeight: 800,
                          fontSize: 13,
                          cursor: 'pointer',
                          boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6
                        }}
                      >
                        ✓ Approve Profile
                      </button>
                    )}
                    {detailPartner.verification_status !== 'rejected' && (
                      <button
                        onClick={() => setRejectingProfile(true)}
                        style={{
                          flex: 1,
                          padding: '11px 16px',
                          background: '#fff',
                          color: '#ef4444',
                          border: '1.5px solid #fca5a5',
                          borderRadius: 12,
                          fontWeight: 800,
                          fontSize: 13,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6
                        }}
                      >
                        ✕ Reject
                      </button>
                    )}
                  </div>

                  {/* Danger Zone */}
                  <div style={{
                    borderTop: '1px solid #fee2e2',
                    paddingTop: 10,
                    marginTop: 2
                  }}>
                    <button
                      onClick={() => handleDeletePartner(detailPartner)}
                      style={{
                        width: '100%',
                        padding: '10px 16px',
                        background: '#fff',
                        color: '#b91c1c',
                        border: '1.5px solid #fca5a5',
                        borderRadius: 12,
                        fontWeight: 800,
                        fontSize: 12.5,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 7,
                        transition: 'all 0.15s'
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = '#fef2f2'; e.currentTarget.style.borderColor = '#ef4444' }}
                      onMouseLeave={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = '#fca5a5' }}
                    >
                      🗑 Delete Account Permanently
                    </button>
                    <p style={{ margin: '6px 0 0', fontSize: 10.5, color: '#cbd5e1', textAlign: 'center' }}>
                      Removes all credentials, documents, audit logs &amp; attendance records permanently.
                    </p>
                  </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Edit Info Modal */}
      <AnimatePresence>
        {showEditModal && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(8px)',
            zIndex: 1500,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
            padding: '80px 16px 40px',
            overflowY: 'auto'
          }}>
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              style={{
                background: '#ffffff',
                borderRadius: 24,
                padding: 32,
                maxWidth: 480,
                width: '100%',
                boxShadow: '0 25px 60px rgba(0, 0, 0, 0.15)',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: 20
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
                  Edit Partner Information
                </h4>
                <button
                  onClick={() => setShowEditModal(false)}
                  style={{
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    fontSize: 16,
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: '#64748b',
                    display: 'grid',
                    placeItems: 'center',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
                  }}
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleEditPartnerSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>Full Name</label>
                  <input
                    type="text"
                    required
                    value={editFormData.name}
                    onChange={e => setEditFormData({ ...editFormData, name: e.target.value })}
                    style={{ 
                      width: '100%', 
                      padding: '12px 14px', 
                      border: '1.5px solid #cbd5e1', 
                      borderRadius: 12, 
                      fontSize: 13,
                      color: '#1e293b',
                      background: '#fafbfc',
                      outline: 'none',
                      transition: 'all 0.2s'
                    }}
                    onFocus={e => e.target.style.borderColor = '#4f46e5'}
                    onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>Email Address</label>
                  <input
                    type="email"
                    required
                    value={editFormData.email}
                    onChange={e => setEditFormData({ ...editFormData, email: e.target.value })}
                    style={{ 
                      width: '100%', 
                      padding: '12px 14px', 
                      border: '1.5px solid #cbd5e1', 
                      borderRadius: 12, 
                      fontSize: 13,
                      color: '#1e293b',
                      background: '#fafbfc',
                      outline: 'none',
                      transition: 'all 0.2s'
                    }}
                    onFocus={e => e.target.style.borderColor = '#4f46e5'}
                    onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>Mobile Number</label>
                  <input
                    type="text"
                    required
                    value={editFormData.mobileNumber}
                    onChange={e => setEditFormData({ ...editFormData, mobileNumber: sanitizePhoneInput(e.target.value) })}
                    style={{ 
                      width: '100%', 
                      padding: '12px 14px', 
                      border: '1.5px solid #cbd5e1', 
                      borderRadius: 12, 
                      fontSize: 13,
                      color: '#1e293b',
                      background: '#fafbfc',
                      outline: 'none',
                      transition: 'all 0.2s'
                    }}
                    onFocus={e => e.target.style.borderColor = '#4f46e5'}
                    onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>Assigned District</label>
                    <select
                      required
                      value={editFormData.route}
                      onChange={e => setEditFormData({ ...editFormData, route: e.target.value, area: '' })}
                      style={{ 
                        width: '100%', 
                        padding: '12px 14px', 
                        border: '1.5px solid #cbd5e1', 
                        borderRadius: 12, 
                        fontSize: 13,
                        color: '#1e293b',
                        background: '#ffffff',
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="">Select District</option>
                      {BIHAR_ROUTE_OPTIONS.map(district => (
                        <option key={district} value={district}>{district}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>Assigned Area</label>
                    <select
                      required
                      disabled={!editFormData.route}
                      value={editFormData.area}
                      onChange={e => setEditFormData({ ...editFormData, area: e.target.value })}
                      style={{ 
                        width: '100%', 
                        padding: '12px 14px', 
                        border: '1.5px solid #cbd5e1', 
                        borderRadius: 12, 
                        fontSize: 13,
                        color: '#1e293b',
                        background: '#ffffff',
                        outline: 'none',
                        cursor: editFormData.route ? 'pointer' : 'not-allowed'
                      }}
                    >
                      <option value="">Select Area</option>
                      {(BIHAR_ROUTE_AREAS[editFormData.route] || []).map(area => (
                        <option key={area} value={area}>{area}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>Account Status</label>
                  <select
                    value={editFormData.status}
                    onChange={e => setEditFormData({ ...editFormData, status: e.target.value })}
                    style={{ 
                      width: '100%', 
                      padding: '12px 14px', 
                      border: '1.5px solid #cbd5e1', 
                      borderRadius: 12, 
                      fontSize: 13,
                      color: '#1e293b',
                      background: '#ffffff',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>Reset Password (Optional)</label>
                  <input
                    type="password"
                    placeholder="Enter new password to reset"
                    value={editFormData.password}
                    onChange={e => setEditFormData({ ...editFormData, password: e.target.value })}
                    style={{ 
                      width: '100%', 
                      padding: '12px 14px', 
                      border: '1.5px solid #cbd5e1', 
                      borderRadius: 12, 
                      fontSize: 13,
                      color: '#1e293b',
                      background: '#fafbfc',
                      outline: 'none',
                      transition: 'all 0.2s'
                    }}
                    onFocus={e => e.target.style.borderColor = '#4f46e5'}
                    onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                  />
                </div>

                <div style={{ display: 'flex', gap: 12, marginTop: 14 }}>
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    style={{
                      flex: 1,
                      padding: '12px 16px',
                      background: '#ffffff',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: 14,
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: 'pointer',
                      color: '#475569'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updating}
                    style={{
                      flex: 1,
                      padding: '12px 16px',
                      background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
                      border: 'none',
                      borderRadius: 14,
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: 'pointer',
                      color: '#fff',
                      boxShadow: '0 4px 12px rgba(79, 70, 229, 0.2)'
                    }}
                  >
                    {updating ? 'Updating...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Creation Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(8px)',
            zIndex: 1500,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
            padding: '80px 16px 40px',
            overflowY: 'auto'
          }}>
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              style={{
                background: '#ffffff',
                borderRadius: 24,
                padding: 32,
                maxWidth: 480,
                width: '100%',
                boxShadow: '0 25px 60px rgba(0, 0, 0, 0.15)',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: 20
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(79, 70, 229, 0.08)', color: '#4f46e5', display: 'grid', placeItems: 'center', fontSize: 20 }}>
                    🚚
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
                      Register Delivery Partner
                    </h4>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b', fontWeight: 500 }}>Create secure distributor partner access</p>
                  </div>
                </div>
                <button
                  onClick={() => { if (!creating) { setShowCreateModal(false); setTempCredentials(null); } }}
                  style={{
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    fontSize: 16,
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: '#64748b',
                    display: 'grid',
                    placeItems: 'center',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
                  }}
                >
                  ✕
                </button>
              </div>

              {tempCredentials ? (
                <div style={{
                  background: '#f0f9ff',
                  border: '1.5px solid #bae6fd',
                  borderRadius: 16,
                  padding: 20,
                  fontSize: 13,
                  display: 'grid',
                  gap: 12
                }}>
                  <div style={{ fontWeight: 900, color: '#0369a1', fontSize: 14.5, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>✨</span> Account Created Successfully!
                  </div>
                  <div style={{ color: '#0369a1', fontWeight: 600 }}>
                    Please share these temporary credentials with the partner to log in:
                  </div>
                  <div style={{ 
                    background: '#fff', 
                    border: '1px solid #e2e8f0', 
                    borderRadius: 12, 
                    padding: 14, 
                    fontFamily: '"JetBrains Mono", Fira Code, monospace', 
                    fontSize: 12.5,
                    display: 'grid', 
                    gap: 6,
                    boxShadow: '0 4px 12px rgba(3,105,161,0.02)'
                  }}>
                    <div><strong style={{ color: '#64748b' }}>ID:</strong> <span style={{ color: '#0f172a', fontWeight: 700 }}>{tempCredentials.id}</span></div>
                    <div><strong style={{ color: '#64748b' }}>Email:</strong> <span style={{ color: '#0f172a', fontWeight: 700 }}>{tempCredentials.email}</span></div>
                    <div><strong style={{ color: '#64748b' }}>Temporary Password:</strong> <span style={{ color: '#0369a1', fontWeight: 900 }}>{tempCredentials.password}</span></div>
                  </div>
                  
                  <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                    <button
                      onClick={handleCopyCredentials}
                      style={{
                        flex: 1,
                        padding: '10px 14px',
                        background: '#ffffff',
                        border: '1.5px solid #0284c7',
                        borderRadius: 12,
                        fontWeight: 800,
                        fontSize: 13,
                        color: '#0284c7',
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                    >
                      {copiedCredentials ? '✓ Credentials Copied!' : '📋 Copy Credentials'}
                    </button>
                    <button
                      onClick={() => { setTempCredentials(null); setShowCreateModal(false) }}
                      style={{
                        flex: 1,
                        padding: '10px 14px',
                        background: '#0284c7',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 12,
                        fontWeight: 800,
                        fontSize: 13,
                        cursor: 'pointer'
                      }}
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCreatePartnerSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>
                      Partner Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ramesh Kumar"
                      value={createFormData.name}
                      onChange={e => setCreateFormData({ ...createFormData, name: e.target.value })}
                      style={{ 
                        width: '100%', 
                        padding: '12px 14px', 
                        border: '1.5px solid #cbd5e1', 
                        borderRadius: 12, 
                        fontSize: 13,
                        color: '#1e293b',
                        background: '#fafbfc',
                        outline: 'none',
                        transition: 'all 0.2s'
                      }}
                      onFocus={e => e.target.style.borderColor = '#4f46e5'}
                      onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. ramesh@gmail.com"
                      value={createFormData.email}
                      onChange={e => setCreateFormData({ ...createFormData, email: e.target.value })}
                      style={{ 
                        width: '100%', 
                        padding: '12px 14px', 
                        border: '1.5px solid #cbd5e1', 
                        borderRadius: 12, 
                        fontSize: 13,
                        color: '#1e293b',
                        background: '#fafbfc',
                        outline: 'none',
                        transition: 'all 0.2s'
                      }}
                      onFocus={e => e.target.style.borderColor = '#4f46e5'}
                      onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>
                      Mobile Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 9876543210"
                      value={createFormData.mobileNumber}
                      onChange={e => setCreateFormData({ ...createFormData, mobileNumber: sanitizePhoneInput(e.target.value) })}
                      style={{ 
                        width: '100%', 
                        padding: '12px 14px', 
                        border: '1.5px solid #cbd5e1', 
                        borderRadius: 12, 
                        fontSize: 13,
                        color: '#1e293b',
                        background: '#fafbfc',
                        outline: 'none',
                        transition: 'all 0.2s'
                      }}
                      onFocus={e => e.target.style.borderColor = '#4f46e5'}
                      onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>
                        Assigned District *
                      </label>
                      <select
                        required
                        value={createFormData.route}
                        onChange={e => setCreateFormData({ ...createFormData, route: e.target.value, area: '' })}
                        style={{ 
                          width: '100%', 
                          padding: '12px 14px', 
                          border: '1.5px solid #cbd5e1', 
                          borderRadius: 12, 
                          fontSize: 13,
                          color: '#1e293b',
                          background: '#ffffff',
                          outline: 'none',
                          cursor: 'pointer'
                        }}
                      >
                        <option value="">Select District</option>
                        {BIHAR_ROUTE_OPTIONS.map(district => (
                          <option key={district} value={district}>{district}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#64748b', letterSpacing: '0.5px', textTransform: 'uppercase', marginBottom: 6 }}>
                        Assigned Area *
                      </label>
                      <select
                        required
                        disabled={!createFormData.route}
                        value={createFormData.area}
                        onChange={e => setCreateFormData({ ...createFormData, area: e.target.value })}
                        style={{ 
                          width: '100%', 
                          padding: '12px 14px', 
                          border: '1.5px solid #cbd5e1', 
                          borderRadius: 12, 
                          fontSize: 13,
                          color: '#1e293b',
                          background: '#ffffff',
                          outline: 'none',
                          cursor: createFormData.route ? 'pointer' : 'not-allowed'
                        }}
                      >
                        <option value="">Select Area</option>
                        {(BIHAR_ROUTE_AREAS[createFormData.route] || []).map(area => (
                          <option key={area} value={area}>{area}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 12, marginTop: 14 }}>
                    <button
                      type="button"
                      disabled={creating}
                      onClick={() => setShowCreateModal(false)}
                      style={{
                        flex: 1,
                        padding: '12px 16px',
                        background: '#ffffff',
                        border: '1.5px solid #cbd5e1',
                        borderRadius: 14,
                        fontWeight: 800,
                        fontSize: 13,
                        cursor: creating ? 'not-allowed' : 'pointer',
                        color: '#475569'
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creating}
                      style={{
                        flex: 1,
                        padding: '12px 16px',
                        background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
                        border: 'none',
                        borderRadius: 14,
                        fontWeight: 800,
                        fontSize: 13,
                        cursor: creating ? 'not-allowed' : 'pointer',
                        color: '#fff',
                        boxShadow: '0 4px 12px rgba(79, 70, 229, 0.2)'
                      }}
                    >
                      {creating ? 'Registering...' : 'Register Partner'}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Inline Modal for Document Rejection Reason */}
      <AnimatePresence>
        {rejectingDocId && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(8px)',
            zIndex: 2000,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
            padding: '80px 16px 40px',
            overflowY: 'auto'
          }}>
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              style={{
                background: '#ffffff',
                borderRadius: 24,
                padding: 32,
                maxWidth: 420,
                width: '100%',
                boxShadow: '0 25px 60px rgba(0, 0, 0, 0.15)',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: 16
              }}
            >
              <h4 style={{ margin: 0, fontSize: 16.5, fontWeight: 900, color: '#0f172a' }}>
                Document Rejection Reason
              </h4>
              <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', fontWeight: 500, lineHeight: 1.4 }}>
                Please specify the exact reason for rejecting this document. This will be shown to the delivery partner so they can upload a correct document.
              </p>

              <form onSubmit={handleRejectDocument} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <textarea
                  rows={4}
                  required
                  placeholder="e.g. Aadhaar image is blurry, name mismatch, or expired license"
                  value={rejectionReason}
                  onChange={e => setRejectionReason(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1.5px solid #cbd5e1',
                    fontSize: 13,
                    color: '#1e293b',
                    background: '#fafbfc',
                    outline: 'none',
                    resize: 'none',
                    transition: 'all 0.2s'
                  }}
                  onFocus={e => e.target.style.borderColor = '#ef4444'}
                  onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                />
                <div style={{ display: 'flex', gap: 12 }}>
                  <button
                    type="button"
                    onClick={() => { setRejectingDocId(null); setRejectionReason('') }}
                    style={{
                      flex: 1,
                      padding: '12px 16px',
                      background: '#ffffff',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: 14,
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: 'pointer',
                      color: '#475569'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReject}
                    style={{
                      flex: 1,
                      padding: '12px 16px',
                      background: '#ef4444',
                      border: 'none',
                      borderRadius: 14,
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: 'pointer',
                      color: '#fff',
                      boxShadow: '0 4px 12px rgba(239, 68, 68, 0.2)'
                    }}
                  >
                    {submittingReject ? 'Rejecting...' : 'Confirm Rejection'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Inline Modal for Overall Profile Rejection Reason */}
      <AnimatePresence>
        {rejectingProfile && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(8px)',
            zIndex: 2000,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
            padding: '80px 16px 40px',
            overflowY: 'auto'
          }}>
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              style={{
                background: '#ffffff',
                borderRadius: 24,
                padding: 32,
                maxWidth: 420,
                width: '100%',
                boxShadow: '0 25px 60px rgba(0, 0, 0, 0.15)',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: 16
              }}
            >
              <h4 style={{ margin: 0, fontSize: 16.5, fontWeight: 900, color: '#0f172a' }}>
                Profile Rejection Reason
              </h4>
              <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', fontWeight: 500, lineHeight: 1.4 }}>
                Specify why this delivery partner profile is rejected overall. The partner will see this reason in their dashboard.
              </p>

              <form onSubmit={handleRejectProfile} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <textarea
                  rows={4}
                  required
                  placeholder="e.g. Mismatched vehicle number, failed verification audit, fake identification documents"
                  value={profileRejectionReason}
                  onChange={e => setProfileRejectionReason(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1.5px solid #cbd5e1',
                    fontSize: 13,
                    color: '#1e293b',
                    background: '#fafbfc',
                    outline: 'none',
                    resize: 'none',
                    transition: 'all 0.2s'
                  }}
                  onFocus={e => e.target.style.borderColor = '#ef4444'}
                  onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                />
                <div style={{ display: 'flex', gap: 12 }}>
                  <button
                    type="button"
                    onClick={() => { setRejectingProfile(false); setProfileRejectionReason('') }}
                    style={{
                      flex: 1,
                      padding: '12px 16px',
                      background: '#ffffff',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: 14,
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: 'pointer',
                      color: '#475569'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{
                      flex: 1,
                      padding: '12px 16px',
                      background: '#ef4444',
                      border: 'none',
                      borderRadius: 14,
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: 'pointer',
                      color: '#fff',
                      boxShadow: '0 4px 12px rgba(239, 68, 68, 0.2)'
                    }}
                  >
                    Reject Profile
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Image Preview Modal */}
      <AnimatePresence>
        {previewImageUrl && (
          <div
            onClick={() => setPreviewImageUrl(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.8)',
              backdropFilter: 'blur(8px)',
              zIndex: 2500,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              padding: 24,
              cursor: 'zoom-out'
            }}
          >
            <motion.img
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              src={previewImageUrl}
              alt="Verification File Preview"
              style={{
                maxWidth: '90vw',
                maxHeight: '90vh',
                borderRadius: 16,
                boxShadow: '0 25px 60px rgba(0,0,0,0.3)',
                border: '4px solid #ffffff'
              }}
              onClick={e => e.stopPropagation()}
            />
          </div>
        )}
      </AnimatePresence>

    </div>
  )
}
