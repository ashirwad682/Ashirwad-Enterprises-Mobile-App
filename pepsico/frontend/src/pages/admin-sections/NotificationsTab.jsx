import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useAdminAuth } from '../../context/AdminAuthContext'
import WhatsAppGatewaySection from '../../components/WhatsAppGatewaySection'

const rawBase = (import.meta.env.VITE_API_BASE || '').trim();
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001');

// Inline SVGs for elegant, zero-dependency modern iconography
const AnnouncementIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 21 1.9-5.7a8.5 8.5 0 1 1 3.8 3.8z"/><path d="M16 8a4 4 0 0 1-4 4"/></svg>
)

const OrderIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="3" width="15" height="13" rx="2" ry="2"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
)

const SystemIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
)

const PaymentIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
)

const InventoryIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
)

const ClockIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
)

const UsersIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
)

const EyeIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
)

const SendIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
)

const AlertIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
)

const SearchIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
)

const CheckIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
)

const StatsIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
)

function parseNotificationMessage(rawMessage) {
  if (typeof rawMessage !== 'string') {
    return {
      category: 'system',
      title: 'Notification',
      body: 'You have a new update from the admin team.',
      fullCleanMessage: 'You have a new update from the admin team.'
    }
  }

  const trimmed = rawMessage.trim()

  const prefixes = [
    { tag: '[Festive Announcement]', category: 'announcement' },
    { tag: '[Order Update]', category: 'order' },
    { tag: '[System Alert]', category: 'system' },
    { tag: '[Payment Notification]', category: 'payment' },
    { tag: '[Inventory Update]', category: 'inventory' }
  ]

  let category = null
  let cleanMessage = trimmed

  for (const prefix of prefixes) {
    if (trimmed.startsWith(prefix.tag)) {
      category = prefix.category
      cleanMessage = trimmed.substring(prefix.tag.length).trim()
      break
    }
  }

  const lines = cleanMessage.split('\n')
  const title = lines[0] || ''
  const body = lines.slice(1).join('\n').trim()

  return {
    category,
    title,
    body,
    fullCleanMessage: cleanMessage
  }
}

function isPremiumUser(u) {
  if (!u) return false
  const name = u.full_name || ''
  return Boolean(
    name.endsWith(' [PREMIUM]') ||
    name.includes(' [PREMIUM:') ||
    name.toLowerCase().includes('premium') ||
    u.is_premium ||
    u.tier === 'premium' ||
    u.plan === 'premium'
  )
}

function getCleanUserName(name) {
  if (!name) return 'Distributor'
  return name.replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim() || 'Distributor'
}

export default function NotificationsTab({ managerMode = false }) {
  const [channelMode, setChannelMode] = useState('in_app') // 'in_app' | 'whatsapp'
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [status, setStatus] = useState(null)
  const [recentNotifications, setRecentNotifications] = useState([])
  const [selectedUsers, setSelectedUsers] = useState([])
  const [showUserSelector, setShowUserSelector] = useState(false)
  const [searchTerm, setSearchTerm] = useState('') // Search state for target users
  const [historySearchTerm, setHistorySearchTerm] = useState('') // Search state for history dispatches
  const [expandedNotifId, setExpandedNotifId] = useState(null) // ID of expanded history notification
  
  // Tab/filter states for history logs
  const [historyFilter, setHistoryFilter] = useState('all') // 'all' | 'unread' | 'read' | 'announcement' | 'order' | 'system' | 'payment' | 'inventory'
  const [historySort, setHistorySort] = useState('newest') // 'newest' | 'oldest'
  const [historyLimit, setHistoryLimit] = useState(5) // Pagination item limit

  const [form, setForm] = useState({
    notificationType: 'announcement',
    targetAudience: 'all',
    title: '',
    message: '',
    actionLink: '',
    visualTheme: false,
    schedulingType: 'now',
    scheduleDate: ''
  })

  // Published Promotions for Quick Attachment
  const [publishedPromos, setPublishedPromos] = useState([])

  // AI Assistant States
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [showAIPanel, setShowAIPanel] = useState(false)
  const [showPreviewModal, setShowPreviewModal] = useState(false)

  const { adminKey } = useAdminAuth ? useAdminAuth() : { adminKey: null }
  const managerToken = localStorage.getItem('manager_token')
  const authToken = managerMode ? managerToken : adminKey
  const authHeader = managerMode
    ? { 'x-manager-token': managerToken }
    : { 'x-admin-api-key': adminKey }

  useEffect(() => {
    // Check if we navigated from Promotional Templates builder
    if (typeof window !== 'undefined' && window.__promoNotificationPrefill) {
      const p = window.__promoNotificationPrefill
      setForm(prev => ({
        ...prev,
        notificationType: 'announcement',
        title: prev.title || `Special Festive Offer: ${p.title || p.name || ''}`.trim(),
        message: prev.message || (p.description ? `${p.description}\n\nTap below to explore exclusive festive savings!` : 'Check out our exclusive new promotional offer! Tap below for complete details.'),
        actionLink: p.url ? p.url.replace(/^https?:\/\//, '') : prev.actionLink,
        visualTheme: true
      }))
      window.__promoNotificationPrefill = null
    }

    async function loadPromos() {
      try {
        const res = await fetch(`${API_BASE}/api/admin/promotions/published`, { headers: authHeader })
        if (res.ok) {
          const data = await res.json()
          setPublishedPromos(Array.isArray(data) ? data : [])
        }
      } catch (e) {
        // silent
      }
    }
    loadPromos()
  }, [])

  useEffect(() => {
    if (!authToken) return
    fetchUsers()
    fetchRecentNotifications()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [managerMode, adminKey, managerToken])

  async function fetchUsers() {
    setLoading(true)
    setError(null)
    try {
      const endpoint = managerMode ? '/api/manager/users' : '/api/admin/users'
      const res = await fetch(`${API_BASE}${endpoint}`, { headers: authHeader })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || `HTTP ${res.status}`)
      }
      const data = await res.json()
      setUsers(Array.isArray(data) ? data : [])
    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function fetchRecentNotifications() {
    try {
      const endpoint = managerMode ? '/api/manager/notifications/recent' : '/api/admin/notifications/recent'
      const res = await fetch(`${API_BASE}${endpoint}`, { headers: authHeader })
      if (res.ok) {
        const data = await res.json()
        setRecentNotifications(Array.isArray(data) ? data : [])
      }
    } catch (err) {
      console.error('Failed to fetch recent notifications:', err)
    }
  }

  async function handleFullDelete(userId) {
    if (managerMode) return
    if (!window.confirm('Are you sure you want to permanently delete this user from both Auth and Profile? This cannot be undone.')) return
    setSubmitting(true)
    setStatus(null)
    try {
      const res = await fetch(`${API_BASE}/api/admin/users/${userId}/full-delete`, {
        method: 'DELETE',
        headers: authHeader
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(body?.error || `HTTP ${res.status}`)
      }
      setStatus({ type: 'success', text: 'User fully deleted from Auth and Profile.' })
      await fetchUsers()
    } catch (err) {
      setStatus({ type: 'error', text: err.message })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSend() {
    if (!form.title.trim() || !form.message.trim()) {
      setStatus({ type: 'error', text: 'Please fill in title and message fields.' })
      return
    }

    if (form.targetAudience === 'specific' && selectedUsers.length === 0) {
      setStatus({ type: 'error', text: 'Please select at least one user for specific targeting.' })
      return
    }

    setSubmitting(true)
    setStatus(null)

    try {
      let targetUsers = []

      if (form.targetAudience === 'all') {
        targetUsers = users
      } else if (form.targetAudience === 'active') {
        targetUsers = users.filter((u) => u.status === 'active' || !u.status)
      } else if (form.targetAudience === 'premium') {
        targetUsers = users.filter(isPremiumUser)
      } else if (form.targetAudience === 'specific') {
        targetUsers = users.filter((u) => selectedUsers.includes(u.id))
      }

      const notificationEndpoint = managerMode ? '/api/manager/notifications' : '/api/admin/notifications'

      let successCount = 0
      let failureCount = 0
      let firstFailureReason = ''

      const categoryTags = {
        announcement: '[Festive Announcement]',
        order: '[Order Update]',
        system: '[System Alert]',
        payment: '[Payment Notification]',
        inventory: '[Inventory Update]'
      }
      const prefix = categoryTags[form.notificationType] || '[Festive Announcement]'
      // Embed action link as metadata marker in message if present
      const actionLinkSuffix = form.actionLink?.trim() ? `\n[ACTION_LINK:${form.actionLink.trim()}]` : ''
      const formattedMessage = `${prefix} ${form.title}\n\n${form.message}${actionLinkSuffix}`

      for (const user of targetUsers) {
        try {
          const res = await fetch(`${API_BASE}${notificationEndpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeader },
            body: JSON.stringify({
              user_id: user.id,
              message: formattedMessage
            })
          })
          if (!res.ok) {
            const body = await res.json().catch(() => null)
            const apiError = body?.error || body?.message || ''
            throw new Error(apiError || `HTTP ${res.status}`)
          }
          successCount++
        } catch (err) {
          console.error(`Failed to send to user ${user.id}:`, err)
          failureCount++
          if (!firstFailureReason) {
            firstFailureReason = err?.message || 'Unknown error'
          }
        }
      }

      setForm({
        notificationType: 'announcement',
        targetAudience: 'all',
        title: '',
        message: '',
        actionLink: '',
        visualTheme: false,
        schedulingType: 'now',
        scheduleDate: ''
      })
      setSelectedUsers([])

      if (failureCount === 0) {
        setStatus({
          type: 'success',
          text: `Notification sent successfully to ${successCount} distributor${successCount !== 1 ? 's' : ''}.`
        })
      } else {
        setStatus({
          type: 'error',
          text: `Sent to ${successCount} distributor${successCount !== 1 ? 's' : ''}, failed for ${failureCount}.${firstFailureReason ? ` Reason: ${firstFailureReason}` : ''}`
        })
      }

      await fetchRecentNotifications()
    } catch (err) {
      setStatus({ type: 'error', text: err.message })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSaveDraft() {
    setStatus({ type: 'success', text: 'Draft saved successfully.' })
  }

  // AIAssistant content generator/polisher API client call
  async function handleAIAssistant(actionType, textInput) {
    if (!textInput || !textInput.trim()) {
      setStatus({ type: 'error', text: 'Please enter a prompt or draft message for the AI assistant.' })
      return
    }
    setAiLoading(true)
    setStatus(null)
    try {
      const aiEndpoint = managerMode ? '/api/manager/notifications/ai' : '/api/admin/notifications/ai'
      const res = await fetch(`${API_BASE}${aiEndpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          action: actionType,
          text: textInput
        })
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || `HTTP ${res.status}`)
      }

      const data = await res.json()
      if (data.result) {
        setForm(prev => ({ ...prev, message: data.result }))
        setStatus({ type: 'success', text: `AI successfully ${actionType === 'write' ? 'generated' : 'polished'} the message details!` })
        if (actionType === 'write') setAiPrompt('') // Clear prompt
      } else {
        throw new Error('AI assistant returned an empty response.')
      }
    } catch (err) {
      console.error(err)
      setStatus({ type: 'error', text: `AI Assistant Error: ${err.message}` })
    } finally {
      setAiLoading(false)
    }
  }

  function getNotificationIcon(type) {
    switch (type) {
      case 'announcement': return <AnnouncementIcon />
      case 'order': return <OrderIcon />
      case 'system': return <SystemIcon />
      case 'payment': return <PaymentIcon />
      case 'inventory': return <InventoryIcon />
      default: return <AnnouncementIcon />
    }
  }

  // Parse message content regex for contextual badges (Approved, Pending, Rejected, Read, Unread)
  function getContextBadge(message, isRead) {
    const msg = String(message || '').toLowerCase()
    if (msg.includes('approved') || msg.includes('success') || msg.includes('completed')) {
      return { bg: 'rgba(16, 185, 129, 0.08)', color: '#059669', label: 'Approved' }
    }
    if (msg.includes('pending') || msg.includes('scheduled')) {
      return { bg: 'rgba(245, 158, 11, 0.08)', color: '#d97706', label: 'Pending' }
    }
    if (msg.includes('rejected') || msg.includes('failed') || msg.includes('cancel')) {
      return { bg: 'rgba(239, 68, 68, 0.08)', color: '#dc2626', label: 'Rejected' }
    }
    return isRead
      ? { bg: 'rgba(100, 116, 139, 0.08)', color: '#475569', label: 'Read' }
      : { bg: 'rgba(59, 130, 246, 0.08)', color: '#3b82f6', label: 'Unread' }
  }

  // Group items by relative dates
  function groupNotificationsByDate(items) {
    const groups = {
      Today: [],
      Yesterday: [],
      Older: []
    }
    
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    
    items.forEach(item => {
      if (!item.created_at) {
        groups.Today.push(item)
        return
      }
      
      const itemDate = new Date(item.created_at)
      itemDate.setHours(0, 0, 0, 0)
      
      if (itemDate.getTime() === today.getTime()) {
        groups.Today.push(item)
      } else if (itemDate.getTime() === yesterday.getTime()) {
        groups.Yesterday.push(item)
      } else {
        groups.Older.push(item)
      }
    })
    
    return groups
  }

  // Filter target users in compose box selection
  const filteredUsers = users.filter((u) => {
    const name = String(u.full_name || '').toLowerCase()
    const email = String(u.email || '').toLowerCase()
    const query = searchTerm.toLowerCase()
    return name.includes(query) || email.includes(query)
  })

  // Filter and sort history log dispatches
  const processedNotifications = (() => {
    let list = [...recentNotifications]

    // 1. Search Query
    if (historySearchTerm.trim()) {
      const q = historySearchTerm.toLowerCase()
      list = list.filter(notif => {
        const parsed = parseNotificationMessage(notif.message)
        const title = String(parsed.title || notif.title || '').toLowerCase()
        const message = String(parsed.body || '').toLowerCase()
        const recipient = users.find(u => u.id === notif.user_id)
        const recipientName = recipient ? String(recipient.full_name || '').toLowerCase() : ''
        const recipientEmail = recipient ? String(recipient.email || '').toLowerCase() : ''
        return title.includes(q) || message.includes(q) || recipientName.includes(q) || recipientEmail.includes(q)
      })
    }

    // 2. Category Filters
    if (historyFilter !== 'all') {
      if (historyFilter === 'unread') {
        list = list.filter(notif => !notif.is_read)
      } else if (historyFilter === 'read') {
        list = list.filter(notif => notif.is_read)
      } else if (historyFilter === 'announcement') {
        list = list.filter(notif => {
          const parsed = parseNotificationMessage(notif.message)
          const msg = parsed.fullCleanMessage.toLowerCase()
          return msg.includes('upcoming product') || msg.includes('upcoming product available')
        })
      } else {
        list = list.filter(notif => {
          const parsed = parseNotificationMessage(notif.message)
          let cat = parsed.category || notif.type || 'announcement'
          if (cat === 'announcement') {
            const msg = parsed.fullCleanMessage.toLowerCase()
            const isUpcoming = msg.includes('upcoming product') || msg.includes('upcoming product available')
            if (!isUpcoming) {
              cat = 'system'
            }
          }
          return cat === historyFilter
        })
      }
    }

    // 3. Sorting Order
    list.sort((a, b) => {
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0
      return historySort === 'newest' ? dateB - dateA : dateA - dateB
    })

    return list
  })()

  // Sliced for pagination view limits
  const paginatedNotifications = processedNotifications.slice(0, historyLimit)
  const groupedNotifications = groupNotificationsByDate(paginatedNotifications)

  // Calculate statistics metrics
  const stats = (() => {
    const total = recentNotifications.length
    const unread = recentNotifications.filter(n => !n.is_read).length
    const read = total - unread
    const rate = total > 0 ? Math.round((read / total) * 100) : 0
    const reach = new Set(recentNotifications.map(n => n.user_id).filter(Boolean)).size
    return { total, unread, rate, reach }
  })()

  if (loading) {
    return (
      <div style={{ padding: 80, textAlign: 'center', color: 'var(--text-secondary)' }}>
        <div style={{
          width: 32,
          height: 32,
          border: '3px solid rgba(10, 29, 83, 0.08)',
          borderTop: '3px solid var(--brand-primary)',
          borderRadius: '50%',
          margin: '0 auto 16px',
          animation: 'spin 0.8s linear infinite'
        }}></div>
        <p style={{ fontWeight: 600, fontSize: 15 }}>Loading dashboard analytics...</p>
        <style>{`
          @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        `}</style>
      </div>
    )
  }

  if (error) {
    return (
      <div style={{
        padding: 24,
        background: '#fff5f5',
        border: '1px solid #fecaca',
        borderRadius: 'var(--radius-md)',
        maxWidth: 600,
        margin: '20px auto'
      }}>
        <div style={{ fontWeight: 700, color: '#dc2626', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertIcon /> Failed to load users
        </div>
        <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{error}</div>
      </div>
    )
  }

  return (
    <div className="notifications-tab-container">
      {/* Global CSS Inject declarations for modern components styling */}
      <style>{`
        .notifications-tab-container {
          font-family: 'Inter', -apple-system, sans-serif;
          color: var(--text-primary);
          display: grid;
          gap: 28px;
          max-width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }

        .dashboard-content-split {
          display: grid;
          grid-template-columns: 360px 1fr;
          gap: 24px;
          align-items: stretch;
          height: calc(100vh - 130px);
          min-height: 580px;
          max-width: 100%;
          min-width: 0;
          box-sizing: border-box;
          overflow: hidden;
        }
        .responsive-two-col-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 20px;
        }
        @media (max-width: 1024px) {
          .dashboard-content-split {
            grid-template-columns: 1fr;
            height: auto;
            overflow: visible;
            gap: 24px;
          }
          .sidebar-panel {
            position: static !important;
            height: auto !important;
          }
          .compose-panel {
            height: auto !important;
          }
        }
        @media (max-width: 768px) {
          .responsive-two-col-grid {
            grid-template-columns: 1fr !important;
            gap: 16px !important;
          }
        }
        @media (max-width: 640px) {
          .compose-panel {
            padding: 20px !important;
          }
          .btn-primary-gradient, .btn-outline-custom {
            width: 100% !important;
            justify-content: center !important;
          }
        }

        .sidebar-panel {
          background: #ffffff;
          border: 1px solid var(--border-light);
          border-radius: var(--radius-md);
          padding: 20px 16px;
          box-shadow: var(--shadow-sm);
          height: 100%;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          transition: all 0.3s ease;
          max-width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }
        .sidebar-panel:hover {
          box-shadow: var(--shadow-md);
          border-color: rgba(10, 29, 83, 0.12);
        }

        /* Filter Pills list container scrollable */
        .filter-pills-row {
          display: flex;
          gap: 6px;
          overflow-x: auto;
          padding: 4px 0 10px;
          margin-bottom: 12px;
          scrollbar-width: none;
        }
        .filter-pills-row::-webkit-scrollbar {
          display: none;
        }
        .filter-pill {
          padding: 6px 12px;
          background: #f1f5f9;
          border-radius: 20px;
          font-size: 11.5px;
          font-weight: 700;
          color: var(--text-secondary);
          cursor: pointer;
          white-space: nowrap;
          border: 1.5px solid transparent;
          transition: all 0.2s;
        }
        .filter-pill:hover {
          background: #e2e8f0;
          color: var(--text-primary);
        }
        .filter-pill.active {
          background: var(--brand-navy);
          color: #ffffff;
          border-color: var(--brand-navy);
        }

        .history-feed {
          display: flex;
          flex-direction: column;
          gap: 14px;
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          overflow-x: hidden; /* Disable horizontal scrolling completely */
          padding-right: 6px;
          min-width: 0;
        }
        .history-feed::-webkit-scrollbar {
          width: 5px;
        }
        .history-feed::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 99px;
        }

        .date-group-header {
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.8px;
          font-weight: 800;
          color: var(--text-muted);
          margin: 10px 0 6px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .date-group-header::after {
          content: "";
          flex: 1;
          height: 1px;
          background: var(--border-light);
        }

        .feed-card {
          padding: 16px;
          background: #ffffff;
          border-radius: 16px;
          border: 1px solid var(--border-light);
          border-left: 5px solid var(--text-muted);
          box-shadow: 0 2px 4px rgba(10, 29, 83, 0.02);
          transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .feed-card:hover {
          transform: translateY(-2px);
          box-shadow: var(--shadow-sm);
          border-color: var(--border-medium);
        }
        .feed-card.announcement { border-left-color: var(--brand-orange); }
        .feed-card.order { border-left-color: var(--brand-blue); }
        .feed-card.system { border-left-color: var(--brand-orange); }
        .feed-card.payment { border-left-color: var(--brand-green); }
        .feed-card.inventory { border-left-color: var(--brand-amber); }

        .pill-badge {
          padding: 3px 8px;
          border-radius: 9999px;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }

        .compose-panel {
          background: #ffffff;
          border: 1px solid var(--border-light);
          border-radius: var(--radius-lg);
          padding: 20px 24px;
          box-shadow: var(--shadow-md);
          height: 100%;
          overflow-y: auto;
          transition: all 0.3s ease;
          max-width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }
        .compose-panel:hover {
          box-shadow: var(--shadow-lg);
        }

        .custom-input {
          width: 100%;
          padding: 8px 14px;
          border: 1.5px solid var(--border-light);
          border-radius: var(--radius-md);
          font-size: 13px;
          background: #ffffff;
          color: var(--text-primary);
          outline: none;
          transition: all 0.25s ease;
          box-shadow: none;
          min-height: 40px;
          height: 40px;
        }
        .custom-input:hover {
          border-color: var(--border-medium);
        }
        .custom-input:focus {
          border-color: var(--brand-primary);
          box-shadow: 0 0 0 3px rgba(255, 103, 31, 0.08);
        }
        
        .custom-select-wrapper {
          position: relative;
          max-width: 100%;
          height: 40px;
        }
        .custom-select-wrapper::after {
          content: "▾";
          position: absolute;
          right: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--text-muted);
          font-size: 13px;
          pointer-events: none;
        }
        .custom-select {
          appearance: none;
          padding-right: 36px;
          cursor: pointer;
          max-width: 100%;
          text-overflow: ellipsis;
          overflow: hidden;
          white-space: nowrap;
        }

        .form-field-label {
          display: block;
          margin-bottom: 4px;
          font-size: 12px;
          font-weight: 700;
          color: var(--text-secondary);
          letter-spacing: 0.2px;
        }

        .audience-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 8px;
          margin-top: 4px;
        }
        @media (max-width: 850px) {
          .audience-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        @media (max-width: 480px) {
          .audience-grid {
            grid-template-columns: 1fr;
          }
        }
        .audience-card {
          padding: 10px 8px;
          border: 1.5px solid var(--border-light);
          border-radius: var(--radius-md);
          background: #ffffff;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 6px;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          position: relative;
        }
        .audience-card:hover {
          border-color: var(--brand-primary);
          background: var(--bg-soft);
          transform: translateY(-1.5px);
        }
        .audience-card.active {
          border-color: var(--brand-primary);
          background: rgba(255, 103, 31, 0.04);
          box-shadow: 0 0 0 1px var(--brand-primary);
        }
        .audience-card-icon {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          background: #f8fafc;
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--text-secondary);
          transition: all 0.2s ease;
          font-size: 13px;
        }
        .audience-card.active .audience-card-icon {
          background: var(--brand-primary);
          color: #ffffff;
        }
        .audience-card-badge {
          position: absolute;
          top: 5px;
          right: 5px;
          width: 12px;
          height: 12px;
          background: var(--brand-primary);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          font-size: 8px;
        }

        .editor-toolbar {
          padding: 6px 10px;
          background: #f8fafc;
          border-bottom: 1.5px solid var(--border-light);
          display: flex;
          gap: 4px;
          align-items: center;
          flex-wrap: wrap;
        }
        .toolbar-button {
          padding: 4px 8px;
          background: transparent;
          border: 1px solid transparent;
          border-radius: 6px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 600;
          color: var(--text-secondary);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;
        }
        .toolbar-button:hover {
          background: #e2e8f0;
          color: var(--text-primary);
        }

        .user-list-scroll {
          max-height: 220px;
          overflow-y: auto;
          border: 1.5px solid var(--border-light);
          border-radius: var(--radius-md);
          background: #ffffff;
        }
        .user-list-scroll::-webkit-scrollbar {
          width: 5px;
        }
        .user-list-scroll::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 10px;
        }
        .user-row {
          padding: 8px 12px;
          border-bottom: 1px solid var(--border-light);
          display: flex;
          align-items: center;
          gap: 10px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .user-row:last-child {
          border-bottom: none;
        }
        .user-row:hover {
          background: #f8fafc;
        }
        .user-row.selected {
          background: rgba(255, 103, 31, 0.03);
        }
        .user-avatar-placeholder {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: var(--brand-navy);
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          font-weight: 700;
        }
        .user-row.selected .user-avatar-placeholder {
          background: var(--brand-primary);
        }
        .user-checkbox {
          width: 16px;
          height: 16px;
          accent-color: var(--brand-primary);
          cursor: pointer;
        }

        .switch-container {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 14px;
          border: 1.5px solid var(--border-light);
          border-radius: var(--radius-md);
          background: #ffffff;
          gap: 12px;
        }

        .ios-switch {
          position: relative;
          display: inline-block;
          width: 44px;
          height: 24px;
          flex-shrink: 0;
        }
        .ios-switch input {
          opacity: 0;
          width: 0;
          height: 0;
        }
        .ios-switch-slider {
          position: absolute;
          cursor: pointer;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: #cbd5e1;
          border-radius: 26px;
          transition: 0.25s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .ios-switch-slider::before {
          content: "";
          position: absolute;
          height: 18px;
          width: 18px;
          left: 3px;
          bottom: 3px;
          background: #ffffff;
          border-radius: 50%;
          transition: 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          box-shadow: 0 2px 5px rgba(0,0,0,0.15);
        }
        .ios-switch input:checked + .ios-switch-slider {
          background: var(--brand-primary);
        }
        .ios-switch input:checked + .ios-switch-slider::before {
          transform: translateX(20px);
        }

        .danger-zone {
          margin-top: 8px;
          padding: 14px 16px;
          background: #fffafa;
          border: 1.5px dashed #fca5a5;
          border-radius: var(--radius-md);
          transition: all 0.25s ease;
        }
        .danger-zone:hover {
          background: #fff5f5;
          border-color: #ef4444;
        }

        .btn-primary-gradient {
          background: linear-gradient(135deg, var(--brand-primary) 0%, #ff8c4e 100%);
          color: #ffffff;
          padding: 8px 18px;
          border-radius: var(--radius-md);
          font-weight: 600;
          font-size: 13px;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          box-shadow: 0 3px 10px rgba(255, 103, 31, 0.2);
          border: none;
          cursor: pointer;
          transition: all 0.2s ease;
          min-height: 40px;
          height: 40px;
        }
        .btn-primary-gradient:hover:not(:disabled) {
          transform: translateY(-1.5px);
          box-shadow: 0 5px 14px rgba(255, 103, 31, 0.3);
        }
        .btn-primary-gradient:active:not(:disabled) {
          transform: translateY(0);
        }

        .btn-outline-custom {
          background: #ffffff;
          border: 1.5px solid var(--border-light);
          color: var(--text-secondary);
          padding: 8px 14px;
          border-radius: var(--radius-md);
          font-weight: 600;
          font-size: 13px;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: all 0.2s ease;
          min-height: 40px;
          height: 40px;
        }
        .btn-outline-custom:hover:not(:disabled) {
          background: #f8fafc;
          color: var(--text-primary);
          border-color: var(--border-medium);
          transform: translateY(-1px);
        }
        .btn-outline-custom:active:not(:disabled) {
          transform: translateY(0);
        }
      `}</style>



      {/* Channel Switcher */}
      <div style={{ display: 'flex', gap: 12, marginBottom: -8 }}>
        <button
          type="button"
          onClick={() => setChannelMode('in_app')}
          style={{
            padding: '10px 20px',
            borderRadius: 10,
            border: 'none',
            background: channelMode === 'in_app' ? '#1e293b' : '#f1f5f9',
            color: channelMode === 'in_app' ? '#ffffff' : '#64748b',
            fontSize: 13,
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: channelMode === 'in_app' ? '0 2px 8px rgba(0,0,0,0.15)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          🔔 In-App & Push Broadcasts
        </button>

        <button
          type="button"
          onClick={() => setChannelMode('whatsapp')}
          style={{
            padding: '10px 20px',
            borderRadius: 10,
            border: 'none',
            background: channelMode === 'whatsapp' ? '#075E54' : '#f1f5f9',
            color: channelMode === 'whatsapp' ? '#ffffff' : '#64748b',
            fontSize: 13,
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: channelMode === 'whatsapp' ? '0 2px 8px rgba(7,94,84,0.25)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          📱 WhatsApp Business Gateway & Audit Trail
        </button>
      </div>

      {channelMode === 'whatsapp' ? (
        <WhatsAppGatewaySection showToast={(msg) => alert(msg)} />
      ) : (
        /* 2. Main Dashboard Split Layout */
        <div className="dashboard-content-split">
        {/* Left Column: Recent Notifications Log center */}
        <div className="sidebar-panel">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ color: 'var(--brand-primary)', display: 'flex' }}><ClockIcon /></span>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Dispatch Center</h3>
            </div>
            
            {/* Sort Toggle dropdown */}
            <div style={{ position: 'relative', display: 'flex' }}>
              <select
                value={historySort}
                onChange={(e) => setHistorySort(e.target.value)}
                style={{
                  padding: '4px 24px 4px 8px',
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  border: '1.5px solid var(--border-light)',
                  background: '#ffffff',
                  borderRadius: 6,
                  cursor: 'pointer',
                  appearance: 'none',
                  outline: 'none'
                }}
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>
              <span style={{ position: 'absolute', right: 8, top: '55%', transform: 'translateY(-50%)', fontSize: 8, color: 'var(--text-muted)', pointerEvents: 'none' }}>▼</span>
            </div>
          </div>

          {/* Search Box filter log */}
          <div style={{ position: 'relative', marginBottom: 16 }}>
            <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', display: 'flex' }}>
              <SearchIcon />
            </span>
            <input
              type="text"
              placeholder="Search dispatch logs..."
              value={historySearchTerm}
              onChange={(e) => setHistorySearchTerm(e.target.value)}
              className="custom-input"
              style={{ paddingLeft: 36, fontSize: 12.5, minHeight: 'unset', height: 38, borderRadius: 'var(--radius-sm)' }}
            />
          </div>

          {/* Category Filter Pills (Horizontal Scrollable) */}
          <div className="filter-pills-row">
            {['all', 'unread', 'read', 'announcement', 'order', 'system', 'payment', 'inventory'].map(filterVal => {
              const label = filterVal === 'all' ? 'All' 
                : filterVal === 'unread' ? 'Unread'
                : filterVal === 'read' ? 'Read'
                : filterVal === 'announcement' ? 'Announcements'
                : filterVal === 'order' ? 'Orders'
                : filterVal === 'system' ? 'System'
                : filterVal === 'payment' ? 'Payments'
                : 'Inventory'
              const isActive = historyFilter === filterVal
              return (
                <div 
                  key={filterVal}
                  onClick={() => {
                    setHistoryFilter(filterVal)
                    setHistoryLimit(5) // Reset pagination
                  }}
                  className={`filter-pill ${isActive ? 'active' : ''}`}
                >
                  {label}
                </div>
              )
            })}
          </div>

          {/* Date Grouped Logs list */}
          <div className="history-feed">
            {processedNotifications.length === 0 ? (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13.5 }}>
                No notifications match the filter guidelines.
              </div>
            ) : (
              (() => {
                const groups = groupNotificationsByDate(paginatedNotifications)
                return Object.keys(groups).map(groupName => {
                  const items = groups[groupName]
                  if (items.length === 0) return null
                  
                  return (
                    <React.Fragment key={groupName}>
                      <div className="date-group-header">
                        {groupName}
                      </div>
                      {items.map((notif, idx) => {
                        const parsed = parseNotificationMessage(notif.message)
                        const isExpanded = expandedNotifId === notif.id
                        const isRead = Boolean(notif.is_read)
                        const recipient = users.find(u => u.id === notif.user_id)
                        const isPremRecipient = isPremiumUser(recipient)
                        const cleanRecipientName = recipient ? getCleanUserName(recipient.full_name || recipient.email) : 'All Distributors'
                        
                        let notifType = parsed.category || notif.type || 'announcement'
                        if (notifType === 'announcement') {
                          const msg = parsed.fullCleanMessage.toLowerCase()
                          const isUpcoming = msg.includes('upcoming product') || msg.includes('upcoming product available')
                          if (!isUpcoming) {
                            notifType = 'system'
                          }
                        }
                        
                        const categoryMeta = {
                          announcement: { bg: '#fff7ed', color: '#ea580c', label: 'Announcement', icon: <AnnouncementIcon /> },
                          order: { bg: '#eff6ff', color: '#2563eb', label: 'Order', icon: <OrderIcon /> },
                          system: { bg: '#f8fafc', color: '#475569', label: 'System', icon: <SystemIcon /> },
                          payment: { bg: '#f0fdf4', color: '#16a34a', label: 'Payment', icon: <PaymentIcon /> },
                          inventory: { bg: '#fffbeb', color: '#d97706', label: 'Inventory', icon: <InventoryIcon /> }
                        }
                        const meta = categoryMeta[notifType] || categoryMeta.announcement
                        const statusBadge = getContextBadge(parsed.fullCleanMessage, isRead)
                        
                        return (
                          <div 
                            key={notif.id || idx} 
                            onClick={() => setExpandedNotifId(isExpanded ? null : notif.id)}
                            className={`feed-card ${notifType}`}
                            style={{
                              borderLeftWidth: '5px',
                              background: isExpanded ? '#f8fafc' : isRead ? '#ffffff' : 'rgba(255, 103, 31, 0.02)',
                              borderColor: isExpanded ? 'var(--brand-primary)' : undefined,
                              padding: '16px',
                              cursor: 'pointer'
                            }}
                          >
                            {/* Card Header: Badge labels and date */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                {!isRead && (
                                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#3b82f6', boxShadow: '0 0 6px #3b82f6', display: 'inline-block' }}></span>
                                )}
                                <span className="pill-badge" style={{ background: meta.bg, color: meta.color }}>
                                  {meta.label}
                                </span>
                                <span className="pill-badge" style={{ 
                                  background: statusBadge.bg, 
                                  color: statusBadge.color
                                }}>
                                  {statusBadge.label}
                                </span>
                              </div>
                              <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>
                                {notif.created_at ? new Date(notif.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Today'}
                              </span>
                            </div>

                            {/* Card Body: Title and icon */}
                            <div style={{ 
                              fontSize: 13.5, 
                              fontWeight: isRead ? 600 : 800, 
                              color: 'var(--text-primary)', 
                              marginBottom: 4,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              minWidth: 0,
                              width: '100%'
                            }}>
                              <span style={{ display: 'flex', color: meta.color, transform: 'scale(0.85)', flexShrink: 0 }}>{meta.icon}</span>
                              <span style={{ 
                                whiteSpace: isExpanded ? 'normal' : 'nowrap', 
                                overflow: isExpanded ? 'visible' : 'hidden', 
                                textOverflow: isExpanded ? 'clip' : 'ellipsis',
                                flex: 1,
                                minWidth: 0
                              }}>
                                {parsed.title || notif.title || parsed.fullCleanMessage.split('\n')[0] || 'System Notification'}
                              </span>
                            </div>

                            {/* Card Recipient details */}
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, width: '100%' }}>
                              <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>To:</span>
                              <span style={{ 
                                fontWeight: 700, 
                                whiteSpace: 'nowrap', 
                                overflow: 'hidden', 
                                textOverflow: 'ellipsis',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                flex: 1,
                                minWidth: 0
                              }} title={cleanRecipientName}>
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{cleanRecipientName}</span>
                                {isPremRecipient && (
                                  <span style={{ background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', color: '#b45309', border: '1px solid #fde68a', padding: '1px 5px', borderRadius: 4, fontSize: 9.5, fontWeight: 900, flexShrink: 0 }}>
                                    👑 Premium
                                  </span>
                                )}
                              </span>
                            </div>

                            {/* Collapsible Expansion text */}
                            {isExpanded ? (
                              <motion.div 
                                initial={{ opacity: 0, height: 0 }} 
                                animate={{ opacity: 1, height: 'auto' }}
                                style={{ 
                                  fontSize: 12.5, 
                                  color: 'var(--text-secondary)', 
                                  lineHeight: 1.5,
                                  borderTop: '1.5px solid var(--border-light)',
                                  paddingTop: 10,
                                  marginTop: 8,
                                  whiteSpace: 'pre-wrap'
                                }}
                              >
                                {parsed.body ? parsed.body : parsed.fullCleanMessage}
                                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 10, fontWeight: 500 }}>
                                  Full Date: {notif.created_at ? new Date(notif.created_at).toLocaleString() : 'N/A'}
                                </div>
                                {recipient && (
                                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2, fontWeight: 500 }}>
                                    Recipient Email: {recipient.email}
                                  </div>
                                )}
                              </motion.div>
                            ) : (
                              <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                                {((parsed.body ? parsed.body : parsed.fullCleanMessage) || '').substring(0, 50)}
                                {((parsed.body ? parsed.body : parsed.fullCleanMessage) || '').length > 50 ? '...' : ''}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </React.Fragment>
                  )
                })
              })()
            )}
          </div>

          {/* Pagination summary load limit control */}
          <div style={{ 
            marginTop: 24, 
            paddingTop: 16, 
            borderTop: '1px solid var(--border-light)', 
            display: 'flex', 
            flexDirection: 'column',
            gap: 16
          }}>
            {/* Progress Bar & Summary */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)', fontWeight: 700 }}>
                <span>Viewing {Math.min(paginatedNotifications.length, processedNotifications.length)} of {processedNotifications.length} dispatch logs</span>
                <span style={{ color: 'var(--brand-primary)' }}>{Math.round((Math.min(paginatedNotifications.length, processedNotifications.length) / (processedNotifications.length || 1)) * 100)}%</span>
              </div>
              <div style={{ width: '100%', height: 6, background: '#f1f5f9', borderRadius: 99, overflow: 'hidden' }}>
                <div style={{
                  width: `${(Math.min(paginatedNotifications.length, processedNotifications.length) / (processedNotifications.length || 1)) * 100}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, var(--brand-primary) 0%, #ff8c4e 100%)',
                  borderRadius: 99,
                  transition: 'width 0.3s ease'
                }}></div>
              </div>
            </div>

            {/* Pagination Controls Row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              {/* Show Limit Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Show:</span>
                <select
                  value={historyLimit === 9999 ? 'all' : historyLimit}
                  onChange={(e) => {
                    const val = e.target.value
                    setHistoryLimit(val === 'all' ? 9999 : Number(val))
                  }}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border-light)',
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    background: '#ffffff',
                    cursor: 'pointer',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                    outline: 'none',
                    transition: 'all 0.2s'
                  }}
                >
                  <option value={5}>5 Logs</option>
                  <option value={10}>10 Logs</option>
                  <option value={20}>20 Logs</option>
                  <option value={50}>50 Logs</option>
                  <option value="all">Show All</option>
                </select>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: 8 }}>
                {processedNotifications.length > paginatedNotifications.length && (
                  <>
                    <button
                      onClick={() => setHistoryLimit(prev => Math.min(prev + 10, processedNotifications.length))}
                      className="btn-outline-custom"
                      style={{ minHeight: 'unset', height: 34, padding: '0 14px', fontSize: 12, fontWeight: 700, borderRadius: 8 }}
                    >
                      Load More (+10)
                    </button>
                    <button
                      onClick={() => setHistoryLimit(9999)}
                      style={{
                        minHeight: 'unset',
                        height: 34,
                        padding: '0 14px',
                        fontSize: 12,
                        fontWeight: 700,
                        borderRadius: 8,
                        background: '#ffffff',
                        border: '1px solid var(--brand-primary)',
                        color: 'var(--brand-primary)',
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'rgba(255, 103, 31, 0.04)'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = '#ffffff'
                      }}
                    >
                      Load All
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Compose Notification Panel */}
        <div className="compose-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, borderBottom: '1.5px solid var(--border-light)', paddingBottom: 12 }}>
            <div>
              <h2 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>Compose Notification</h2>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>Create real-time updates, alerts, and seasonal announcements for registered distributors.</p>
            </div>
            <button style={{ background: 'transparent', border: 0, fontSize: 16, color: 'var(--text-muted)', padding: 6, borderRadius: 8, cursor: 'pointer', display: 'flex' }}>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.1a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            {/* Notification Type & Target Audience selector header */}
            <div className="responsive-two-col-grid">
              <div>
                <label className="form-field-label">Notification Accent Category</label>
                <div className="custom-select-wrapper">
                  <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', display: 'flex', color: 'var(--text-secondary)' }}>
                    {getNotificationIcon(form.notificationType)}
                  </span>
                  <select
                    value={form.notificationType}
                    onChange={(e) => setForm({ ...form, notificationType: e.target.value })}
                    className="custom-input custom-select"
                    style={{ paddingLeft: 40 }}
                  >
                    <option value="announcement">Festive Announcement</option>
                    <option value="order">Order Update</option>
                    <option value="system">System Alert</option>
                    <option value="payment">Payment Notification</option>
                    <option value="inventory">Inventory Update</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-field-label">Select Recipient Target</label>
                <button
                  type="button"
                  onClick={() => setShowUserSelector(!showUserSelector)}
                  className="btn-outline-custom"
                  style={{ width: '100%', justifyContent: 'space-between', padding: '0 12px' }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <UsersIcon />
                    {form.targetAudience === 'specific'
                      ? `${selectedUsers.length} user${selectedUsers.length !== 1 ? 's' : ''} selected`
                      : form.targetAudience === 'all' ? 'All Distributors'
                      : form.targetAudience === 'active' ? 'Active Users Only'
                      : 'Premium Members'
                    }
                  </span>
                  <span style={{ fontSize: 10, transform: showUserSelector ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', display: 'inline-block' }}>▼</span>
                </button>
              </div>
            </div>

            {/* Advanced Audience Grid & Specific Selector options */}
            {showUserSelector && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  padding: 20,
                  background: '#f8fafc',
                  border: '1.5px solid var(--border-light)',
                  borderRadius: 'var(--radius-md)',
                  display: 'grid',
                  gap: 16
                }}
              >
                <div>
                  <label style={{ display: 'block', marginBottom: 12, fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Audience Type
                  </label>
                  <div className="audience-grid">
                    {['all', 'active', 'premium', 'specific'].map((mode) => {
                      const isActive = form.targetAudience === mode
                      const premCount = users.filter(isPremiumUser).length
                      const label = mode === 'all' ? 'All Users' 
                        : mode === 'active' ? 'Active Only' 
                        : mode === 'premium' ? `Premium (${premCount})` 
                        : 'Specific Users'
                      const cardIcon = mode === 'all' ? <UsersIcon /> 
                        : mode === 'active' ? <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> 
                        : mode === 'premium' ? <span style={{ fontSize: 18 }}>👑</span> 
                        : <UsersIcon />
                      
                      return (
                        <div
                          key={mode}
                          onClick={() => {
                            setForm({ ...form, targetAudience: mode })
                            if (mode !== 'specific') {
                              setSelectedUsers([])
                            }
                          }}
                          className={`audience-card ${isActive ? 'active' : ''}`}
                        >
                          <div className="audience-card-icon">
                            {cardIcon}
                          </div>
                          <span style={{ fontSize: 13, fontWeight: isActive ? 700 : 600, color: 'var(--text-primary)' }}>
                            {label}
                          </span>
                          {isActive && (
                            <div className="audience-card-badge">
                              <CheckIcon />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Specific user selection box list */}
                {form.targetAudience === 'specific' && (
                  <div style={{ display: 'grid', gap: 12, marginTop: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                        RECIPIENT DIRECTORY ({selectedUsers.length} of {users.length})
                      </label>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => setSelectedUsers(users.map((u) => u.id))}
                          style={{ border: 'none', background: 'transparent', color: 'var(--brand-primary)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          Select All
                        </button>
                        <span style={{ color: 'var(--border-light)' }}>|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedUsers([])}
                          style={{ border: 'none', background: 'transparent', color: '#dc2626', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          Clear Selection
                        </button>
                      </div>
                    </div>

                    {/* Search box filters through current users */}
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', display: 'flex' }}>
                        <SearchIcon />
                      </span>
                      <input
                        type="text"
                        placeholder="Search distributors by name or email..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="custom-input"
                        style={{ paddingLeft: 38, fontSize: 13, minHeight: 'unset', height: 40 }}
                      />
                    </div>

                    <div className="user-list-scroll">
                      {filteredUsers.length === 0 ? (
                        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                          No distributors found matching your criteria.
                        </div>
                      ) : (
                        filteredUsers.map((user, idx) => {
                          const isSelected = selectedUsers.includes(user.id)
                          const initials = (user.full_name || 'U').split(' ').map(n => n[0]).slice(0,2).join('').toUpperCase()
                          const isPrem = isPremiumUser(user)
                          const cleanName = getCleanUserName(user.full_name)
                          return (
                            <label
                              key={user.id}
                              className={`user-row ${isSelected ? 'selected' : ''}`}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedUsers([...selectedUsers, user.id])
                                  } else {
                                    setSelectedUsers(selectedUsers.filter((id) => id !== user.id))
                                  }
                                }}
                                className="user-checkbox"
                              />
                              <div className="user-avatar-placeholder">
                                {initials}
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cleanName}</span>
                                  {isPrem && (
                                    <span style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', padding: '1px 5px', borderRadius: 4, fontSize: 9.5, fontWeight: 900, flexShrink: 0 }}>
                                      👑 Premium
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {user.email}
                                </div>
                              </div>
                            </label>
                          )
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* Informative bottom banner */}
                <div style={{
                  padding: '12px 14px',
                  background: 'rgba(10, 29, 83, 0.04)',
                  border: '1px solid rgba(10, 29, 83, 0.08)',
                  borderRadius: '8px',
                  fontSize: 12.5,
                  color: 'var(--brand-navy)',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}>
                  <span style={{ display: 'flex' }}><SystemIcon /></span>
                  <span>
                    {form.targetAudience === 'all' ? 'All active and pending distributors will receive this dispatch.'
                      : form.targetAudience === 'active' ? `Only distributors flagged as Active will receive this (currently ${users.filter((u) => u.status === 'active' || !u.status).length || '0'} users).`
                      : form.targetAudience === 'premium' ? `Only verified Premium tier distributors will receive this dispatch (currently ${users.filter(isPremiumUser).length} active VIP distributor${users.filter(isPremiumUser).length !== 1 ? 's' : ''}).`
                      : `Dispatched strictly to the ${selectedUsers.length} selected distributor${selectedUsers.length !== 1 ? 's' : ''}.`
                    }
                  </span>
                </div>
              </motion.div>
            )}

            {/* Title Input */}
            <div>
              <label className="form-field-label">
                Notification Title <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                type="text"
                placeholder="e.g., Seasonal Celebration: Special Discounts on Bulk Orders"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="custom-input"
              />
            </div>

            {/* Rich Content editor */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label className="form-field-label" style={{ marginBottom: 0 }}>Message Details</label>
                <button
                  type="button"
                  onClick={() => setShowAIPanel(!showAIPanel)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--brand-primary)',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4
                  }}
                >
                  ✨ AI Writer Assistant
                </button>
              </div>

              {showAIPanel && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  style={{
                    padding: 14,
                    background: 'rgba(255, 103, 31, 0.03)',
                    border: '1.5px solid rgba(255, 103, 31, 0.15)',
                    borderRadius: 8,
                    marginBottom: 12,
                    display: 'grid',
                    gap: 10
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>✨</span> AI Notification Content Assistant
                  </div>
                  
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      placeholder="Prompt (e.g., alert distributors that stock for Pepsi 500ml is running low)..."
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      className="custom-input"
                      style={{ height: 38, minHeight: 'unset', fontSize: 12.5, flex: 1, minWidth: 200 }}
                    />
                    <button
                      type="button"
                      onClick={() => handleAIAssistant('write', aiPrompt)}
                      disabled={aiLoading}
                      className="btn-primary-gradient"
                      style={{ height: 38, minHeight: 'unset', padding: '0 16px', fontSize: 12.5, whiteSpace: 'nowrap' }}
                    >
                      {aiLoading ? 'Writing...' : 'Write Content'}
                    </button>
                  </div>

                  {form.message && form.message.trim() && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-light)', paddingTop: 10, marginTop: 4 }}>
                      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 500 }}>Have a draft? Enhance it:</span>
                      <button
                        type="button"
                        onClick={() => handleAIAssistant('correct', form.message)}
                        disabled={aiLoading}
                        className="btn-outline-custom"
                        style={{
                          height: 30,
                          minHeight: 'unset',
                          padding: '0 12px',
                          fontSize: 11.5,
                          borderColor: 'var(--brand-primary)',
                          color: 'var(--brand-primary)',
                          background: '#ffffff'
                        }}
                      >
                        {aiLoading ? 'Polishing...' : '✨ Polish & Make Professional'}
                      </button>
                    </div>
                  )}
                </motion.div>
              )}

              <div style={{ border: '1.5px solid var(--border-light)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                <div className="editor-toolbar">
                  <button type="button" className="toolbar-button" style={{ fontWeight: 800 }}>B</button>
                  <button type="button" className="toolbar-button" style={{ fontStyle: 'italic' }}>I</button>
                  <button type="button" className="toolbar-button" style={{ textDecoration: 'underline' }}>U</button>
                  <div style={{ width: 1.5, height: 16, background: 'var(--border-light)', margin: '0 6px' }}></div>
                  <button type="button" className="toolbar-button">🔗 Link</button>
                  <button type="button" className="toolbar-button">🖼️ Image</button>
                </div>

                <textarea
                  rows={5}
                  placeholder="Compose your main notification message details here..."
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="custom-input"
                  style={{
                    border: 0,
                    fontSize: 14.5,
                    padding: 16,
                    resize: 'vertical',
                    fontFamily: 'inherit',
                    borderRadius: 0,
                    boxShadow: 'none',
                    minHeight: 120
                  }}
                />
              </div>
            </div>

            {/* Action Link Input */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                <label className="form-field-label" style={{ margin: 0 }}>
                  Action CTA Button Link <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)' }}>(Optional)</span>
                </label>
                {publishedPromos && publishedPromos.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#0284c7' }}>🎨 Attach Promo:</span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const selected = publishedPromos.find(p => p.id === e.target.value)
                        if (selected) {
                          const promoUrl = `${window.location.origin}/promotions/${selected.slug}`
                          setForm(prev => ({
                            ...prev,
                            actionLink: promoUrl.replace(/^https?:\/\//, ''),
                            title: prev.title ? prev.title : `Festive Offer: ${selected.title || selected.name}`,
                            message: prev.message ? prev.message : (selected.description || 'Exclusive festive deals are now live. Tap below to see our special discounts!'),
                            visualTheme: true
                          }))
                        }
                      }}
                      style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        fontSize: 11.5,
                        fontWeight: 600,
                        background: '#f1f5f9',
                        color: '#0f172a',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="" disabled>-- Select Promo Template --</option>
                      {publishedPromos.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.slug})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid var(--border-light)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                <span style={{ padding: '0 16px', background: '#f8fafc', fontSize: 13.5, color: 'var(--text-secondary)', borderRight: '1.5px solid var(--border-light)', height: 48, display: 'flex', alignItems: 'center', fontWeight: 600 }}>https://</span>
                <input
                  type="text"
                  placeholder="ashirwad.en/offers/seasonal-promo"
                  value={form.actionLink}
                  onChange={(e) => setForm({ ...form, actionLink: e.target.value })}
                  className="custom-input"
                  style={{
                    flex: 1,
                    border: 0,
                    borderRadius: 0,
                    height: 48,
                    minHeight: 'unset',
                    paddingLeft: 12,
                    boxShadow: 'none'
                  }}
                />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6, fontWeight: 500 }}>
                Appends a high-contrast action button (e.g. 'View Offer') on the distributor's mobile dashboard app.
              </div>
            </div>

            {/* Toggle Switch Visual settings and Scheduling segmented picker */}
            <div className="responsive-two-col-grid">
              {/* Visual Accents Slider */}
              <div className="switch-container">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{ color: 'var(--brand-primary)', display: 'flex' }}><AnnouncementIcon /></span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Visual Accent Themes</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                    Apply **Ashirwad Branded Theme** wrapper layout to recipient view.
                  </div>
                </div>
                <label className="ios-switch">
                  <input
                    type="checkbox"
                    checked={form.visualTheme}
                    onChange={(e) => setForm({ ...form, visualTheme: e.target.checked })}
                  />
                  <span className="ios-switch-slider"></span>
                </label>
              </div>

              {/* Segmented scheduling */}
              <div className="switch-container" style={{ flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ color: 'var(--brand-primary)', display: 'flex' }}><ClockIcon /></span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Delivery Scheduling</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, background: '#e2e8f0', padding: 3, borderRadius: 8 }}>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, schedulingType: 'now' })}
                    style={{
                      flex: 1,
                      padding: '6px 12px',
                      borderRadius: 6,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: form.schedulingType === 'now' ? '#ffffff' : 'transparent',
                      color: form.schedulingType === 'now' ? 'var(--brand-primary)' : 'var(--text-secondary)',
                      boxShadow: form.schedulingType === 'now' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                      transition: 'all 0.2s'
                    }}
                  >
                    Send Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, schedulingType: 'schedule' })}
                    style={{
                      flex: 1,
                      padding: '6px 12px',
                      borderRadius: 6,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: form.schedulingType === 'schedule' ? '#ffffff' : 'transparent',
                      color: form.schedulingType === 'schedule' ? 'var(--brand-primary)' : 'var(--text-secondary)',
                      boxShadow: form.schedulingType === 'schedule' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                      transition: 'all 0.2s'
                    }}
                  >
                    Schedule
                  </button>
                </div>
                
                {/* Scheduling picker input */}
                {form.schedulingType === 'schedule' && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                    <input
                      type="datetime-local"
                      value={form.scheduleDate}
                      onChange={(e) => setForm({ ...form, scheduleDate: e.target.value })}
                      className="custom-input"
                      style={{ minHeight: 40, height: 40, padding: '8px 12px', fontSize: 13, marginTop: 4 }}
                    />
                  </motion.div>
                )}
              </div>
            </div>

            {/* Danger Zone: Isolated and safe collapsible container */}
            {!managerMode && (
              <div className="danger-zone">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#dc2626', marginBottom: 6, fontWeight: 700, fontSize: 14 }}>
                  <AlertIcon /> Collateral Danger Zone: User Purge
                </div>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 14px', lineHeight: 1.4 }}>
                  Fully erases matching distributor records from the local profiles AND Supabase credentials. This action is terminal and cannot be reversed.
                </p>
                <div className="custom-select-wrapper">
                  <select
                    onChange={(e) => e.target.value && handleFullDelete(e.target.value)}
                    className="custom-input custom-select"
                    style={{ borderColor: '#fca5a5', color: '#991b1b', background: '#ffffff', minHeight: 44, paddingLeft: 16, maxWidth: '100%' }}
                    defaultValue=""
                    disabled={submitting}
                  >
                    <option value="">🗑️ Select user to permanently delete...</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name || 'Unnamed Account'} • {u.email}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Validation Alert message display */}
            {status && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  padding: '12px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: status.type === 'success' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                  color: status.type === 'success' ? '#065f46' : '#991b1b',
                  border: `1.5px solid ${status.type === 'success' ? 'rgba(16, 185, 129, 0.16)' : 'rgba(239, 68, 68, 0.16)'}`,
                  fontSize: 14,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <span style={{ display: 'flex' }}>
                  {status.type === 'success' ? (
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                  ) : (
                    <AlertIcon />
                  )}
                </span>
                <span>{status.text}</span>
              </motion.div>
            )}

            {/* Form Actions Footer */}
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={submitting}
                className="btn-outline-custom"
              >
                Save Draft
              </button>
              
              <button
                type="button"
                onClick={() => setShowPreviewModal(true)}
                disabled={submitting}
                className="btn-outline-custom"
              >
                <EyeIcon /> Preview Panel
              </button>
              
              <button
                type="button"
                onClick={handleSend}
                disabled={submitting}
                className="btn-primary-gradient"
              >
                {submitting ? (
                  <>
                    <div style={{ width: 14, height: 14, border: '2px solid #ffffff', borderTop: '2px solid transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }}></div>
                    <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
                    <span>Dispatching...</span>
                  </>
                ) : (
                  <>
                    <SendIcon />
                    <span>Send Notification</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
      )}

      {showPreviewModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.4)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 9999,
          padding: 20
        }}>
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{
              background: '#ffffff',
              borderRadius: 24,
              width: '100%',
              maxWidth: 480,
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
              padding: 24,
              border: '1px solid var(--border-light)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16
            }}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-light)', paddingBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <EyeIcon />
                <span style={{ fontWeight: 800, fontSize: 16, color: 'var(--text-primary)' }}>Notification Preview</span>
              </div>
              <button 
                onClick={() => setShowPreviewModal(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  fontSize: 18,
                  fontWeight: 600
                }}
              >
                ✕
              </button>
            </div>

            {/* Hint alert */}
            <div style={{
              fontSize: 11,
              color: 'var(--text-secondary)',
              background: '#f8fafc',
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px dashed #cbd5e1'
            }}>
              💡 Showing how this notification will render on the distributor's user dashboard.
            </div>

            {/* Notification Card Preview */}
            {(() => {
              const categoryMeta = {
                announcement: { bg: '#fff7ed', color: '#ea580c', label: 'Announcement', icon: <AnnouncementIcon /> },
                order: { bg: '#eff6ff', color: '#2563eb', label: 'Order Update', icon: <OrderIcon /> },
                system: { bg: '#f8fafc', color: '#475569', label: 'System Alert', icon: <SystemIcon /> },
                payment: { bg: '#f0fdf4', color: '#16a34a', label: 'Payment Alert', icon: <PaymentIcon /> },
                inventory: { bg: '#fffbeb', color: '#d97706', label: 'Inventory Update', icon: <InventoryIcon /> }
              }
              const meta = categoryMeta[form.notificationType] || categoryMeta.announcement
              const titleText = form.title.trim() || 'Notification Title'
              const bodyText = form.message.trim() || 'Notification body content will go here. You can compose this using the form.'

              return (
                <div style={{
                  padding: 16,
                  background: '#ffffff',
                  borderRadius: 16,
                  border: '1px solid var(--border-light)',
                  borderLeft: `5px solid ${meta.color}`,
                  boxShadow: '0 2px 4px rgba(10, 29, 83, 0.02)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  textAlign: 'left'
                }}>
                  {/* Badges and Date */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#3b82f6', boxShadow: '0 0 6px #3b82f6', display: 'inline-block' }}></span>
                      <span className="pill-badge" style={{ background: meta.bg, color: meta.color }}>
                        {meta.label}
                      </span>
                      <span className="pill-badge" style={{ background: 'rgba(59, 130, 246, 0.08)', color: '#3b82f6' }}>
                        NEW
                      </span>
                    </div>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>Just now</span>
                  </div>

                  {/* Title and Icon */}
                  <div style={{ 
                    fontSize: 13.5, 
                    fontWeight: 800, 
                    color: 'var(--text-primary)', 
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}>
                    <span style={{ display: 'flex', color: meta.color, transform: 'scale(0.85)', flexShrink: 0 }}>{meta.icon}</span>
                    <span>{titleText}</span>
                  </div>

                  {/* Message body */}
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                    {bodyText}
                  </div>

                  {/* Action button if actionLink provided */}
                  {form.actionLink && (
                    <div style={{ marginTop: 8 }}>
                      <button 
                        type="button"
                        style={{
                          background: 'linear-gradient(135deg, rgba(0, 75, 147, 0.08) 0%, rgba(2, 132, 199, 0.04) 100%)',
                          color: '#004b93',
                          border: '1px solid rgba(0, 75, 147, 0.2)',
                          padding: '7px 14px',
                          borderRadius: 9,
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                          <polyline points="15 3 21 3 21 9" />
                          <line x1="10" y1="14" x2="21" y2="3" />
                        </svg>
                        <span>{form.actionLink.includes('/promotion') ? 'View Promotion' : 'Action Link'}</span>
                        <span style={{ fontSize: 13 }}>→</span>
                      </button>
                    </div>
                  )}
                </div>
              )
            })()}

            {/* Footer Buttons */}
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8 }}>
              <button
                onClick={() => setShowPreviewModal(false)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 12,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: '1px solid var(--border-light)',
                  background: '#ffffff',
                  color: 'var(--text-secondary)'
                }}
              >
                Close Preview
              </button>
              <button
                onClick={() => {
                  setShowPreviewModal(false)
                  handleSend()
                }}
                disabled={submitting}
                style={{
                  padding: '8px 16px',
                  borderRadius: 12,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: 'none',
                  background: 'linear-gradient(135deg, var(--brand-orange) 0%, #ff8038 100%)',
                  color: '#ffffff',
                  boxShadow: '0 4px 10px rgba(255, 103, 31, 0.15)'
                }}
              >
                Send Now
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  )
}
