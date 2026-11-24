import React, { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { API_BASE } from '../../api/client'

export default function AdminSupportTab() {
  const [tickets, setTickets] = useState([])
  const [selectedTicket, setSelectedTicket] = useState(null)
  const [managerQuery, setManagerQuery] = useState('')
  const [reassignManagerName, setReassignManagerName] = useState('')
  const [previewImage, setPreviewImage] = useState(null)
  const [internalNoteText, setInternalNoteText] = useState('')
  const [resolutionNoteText, setResolutionNoteText] = useState('')
  const [isUpdating, setIsUpdating] = useState(false)

  // Filters
  const [activeTabFilter, setActiveTabFilter] = useState('all') // 'all' | 'issues' | 'chat'
  const [statusFilter, setStatusFilter] = useState('All')
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')

  const [dbManagers, setDbManagers] = useState([])

  useEffect(() => {
    async function fetchManagers() {
      try {
        const { data, error } = await supabase
          .from('managers')
          .select('id, full_name, email')
        if (error) throw error
        if (data && data.length > 0) {
          setDbManagers(data.map(m => m.full_name))
        }
      } catch (err) {
        console.error('Error fetching database managers in AdminSupportTab:', err)
      }
    }
    fetchManagers()
  }, [])

  const AVAILABLE_MANAGERS = dbManagers.length > 0 ? dbManagers : ['Duty Manager Rajesh', 'Senior Manager Operations', 'Customer Support Desk']

  // Load tickets from BOTH Backend Database API and Local Storage
  const loadAllTickets = async () => {
    const list = []
    const seenIds = new Set()

    // 1. Fetch from Backend Database reported-issues endpoint
    try {
      const res = await fetch(`${API_BASE}/api/settings/reported-issues`)
      if (res.ok) {
        const data = await res.json()
        if (data.success && Array.isArray(data.issues)) {
          data.issues.forEach(issue => {
            const id = issue.ticket_id || issue.error_id || issue.id
            if (!seenIds.has(id)) {
              seenIds.add(id)
              list.push({
                id,
                ticketId: id,
                errorId: issue.error_id,
                isReportedIssue: true,
                subject: issue.issue_title || issue.issue_summary || 'Technical Issue',
                title: issue.issue_title || issue.issue_summary || 'Technical Issue',
                category: issue.category || 'Technical Issue',
                priority: issue.priority || 'Medium',
                status: issue.status || 'Open',
                customerName: issue.user_name || 'Valued User',
                userEmail: issue.user_email || '',
                userId: issue.user_id || '',
                description: issue.details || 'No description provided.',
                pageUrl: issue.current_page || issue.page_url || '/',
                pageName: issue.page_name || 'Current Page',
                section: issue.section || 'Full Page',
                browser: issue.browser || 'Unknown',
                operatingSystem: issue.operating_system || 'Unknown',
                deviceType: issue.device_type || 'Desktop',
                screenResolution: issue.screen_resolution || 'Unavailable',
                appVersion: issue.app_version || 'v2.8.4-production',
                screenshots: issue.screenshots || [],
                attachments: issue.attachments || [],
                internalNotes: issue.internal_notes || [],
                history: issue.history || [],
                assignedManagerName: issue.assigned_manager || '',
                createdAt: issue.created_at || new Date().toISOString()
              })
            }
          })
        }
      }
    } catch (err) {
      console.warn('Could not fetch backend reported issues:', err.message)
    }

    // 2. Fetch from Local Storage (Chat Assistance tickets)
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('ticket_')) {
        try {
          const val = localStorage.getItem(key)
          if (val) {
            const parsed = JSON.parse(val)
            const id = parsed.id || parsed.ticketId || key.replace('ticket_', '')
            if (!seenIds.has(id)) {
              seenIds.add(id)
              list.push({
                id,
                ticketId: id,
                isReportedIssue: Boolean(parsed.screenshots && parsed.screenshots.length > 0),
                subject: parsed.subject || parsed.title || 'Chat Support Ticket',
                title: parsed.subject || parsed.title || 'Chat Support Ticket',
                category: parsed.category || 'General Support',
                priority: parsed.priority || 'Medium',
                status: parsed.status || 'Open',
                customerName: parsed.customerName || parsed.userName || 'B2B Retailer',
                userEmail: parsed.userEmail || '',
                userId: parsed.userId || '',
                description: parsed.description || (parsed.messages && parsed.messages[0] ? parsed.messages[0].text : 'Chat consultation inquiry'),
                pageUrl: parsed.currentPage || parsed.pageUrl || '/support/chat',
                pageName: parsed.pageName || 'Live Chat Assistance',
                section: parsed.section || 'Support & Chat Widget',
                screenshots: parsed.screenshots || [],
                attachments: parsed.attachments || [],
                internalNotes: parsed.internalNotes || [],
                history: parsed.history || parsed.messages || [],
                assignedManagerName: parsed.assignedManagerName || '',
                createdAt: parsed.createdAt || parsed.timestamp || new Date().toISOString()
              })
            }
          }
        } catch (e) {
          console.error(e)
        }
      }
    }

    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    setTickets(list)

    if (selectedTicket) {
      const updated = list.find(t => t.id === selectedTicket.id)
      if (updated) setSelectedTicket(updated)
    }
  }

  useEffect(() => {
    loadAllTickets()
    const interval = setInterval(loadAllTickets, 5000)
    return () => clearInterval(interval)
  }, [selectedTicket?.id])

  // Handle Status Update (Syncs with backend PATCH and localStorage)
  const handleUpdateStatus = async (newStatus) => {
    if (!selectedTicket) return
    setIsUpdating(true)

    const updated = {
      ...selectedTicket,
      status: newStatus
    }

    // 1. Update backend if it's a reported issue
    try {
      await fetch(`${API_BASE}/api/settings/reported-issues/${selectedTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus,
          resolution_notes: resolutionNoteText
        })
      })
    } catch (_) {}

    // 2. Update localStorage ticket copy
    try {
      const systemMsg = {
        id: (selectedTicket.history || []).length + 1,
        type: 'system',
        text: `System: Ticket status set to ${newStatus} by Administrator.`,
        timestamp: new Date().toISOString()
      }
      updated.history = [...(selectedTicket.history || []), systemMsg]
      localStorage.setItem(`ticket_${selectedTicket.id}`, JSON.stringify(updated))
    } catch (_) {}

    setSelectedTicket(updated)
    loadAllTickets()
    setIsUpdating(false)
    triggerGlobalNotification(`Ticket ${selectedTicket.id} status changed to ${newStatus}`)
  }

  // Handle Manager Reassignment
  const handleReassign = async () => {
    if (!selectedTicket || !reassignManagerName) return
    setIsUpdating(true)

    const updated = {
      ...selectedTicket,
      assignedManagerName: reassignManagerName,
      status: 'Assigned',
      assignmentTime: new Date().toISOString()
    }

    // Backend PATCH
    try {
      await fetch(`${API_BASE}/api/settings/reported-issues/${selectedTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Assigned',
          assigned_manager: reassignManagerName
        })
      })
    } catch (_) {}

    // Local Storage
    try {
      const reassignMsg = {
        id: (selectedTicket.history || []).length + 1,
        type: 'system',
        text: `System: Support ticket reassigned to Manager ${reassignManagerName} by Administrator.`,
        timestamp: new Date().toISOString()
      }
      updated.history = [...(selectedTicket.history || []), reassignMsg]
      localStorage.setItem(`ticket_${selectedTicket.id}`, JSON.stringify(updated))
    } catch (_) {}

    setSelectedTicket(updated)
    loadAllTickets()
    setIsUpdating(false)
    triggerGlobalNotification(`Support ticket ${selectedTicket.id} reassigned to Manager ${reassignManagerName}`)
    alert(`Success: Reassigned ticket ${selectedTicket.id} to ${reassignManagerName}.`)
  }

  // Add Internal Staff Note
  const handleAddInternalNote = async () => {
    if (!selectedTicket || !internalNoteText.trim()) return
    setIsUpdating(true)

    const note = internalNoteText.trim()
    try {
      await fetch(`${API_BASE}/api/settings/reported-issues/${selectedTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          internal_note: note
        })
      })
    } catch (_) {}

    const updatedNotes = [...(selectedTicket.internalNotes || []), { text: note, timestamp: new Date().toISOString() }]
    const updated = { ...selectedTicket, internalNotes: updatedNotes }
    setSelectedTicket(updated)
    setInternalNoteText('')
    setIsUpdating(false)
    loadAllTickets()
  }

  const triggerGlobalNotification = (text) => {
    try {
      const notices = JSON.parse(localStorage.getItem('b2b_notifications') || '[]')
      notices.push({
        id: `notice-${Date.now()}`,
        text,
        timestamp: new Date().toISOString(),
        unread: true
      })
      localStorage.setItem('b2b_notifications', JSON.stringify(notices))
    } catch (_) {}
  }

  const handleDeleteTicket = async (ticketIdToDelete, e) => {
    if (e) e.stopPropagation()
    if (!window.confirm(`Permanently delete support ticket #${ticketIdToDelete}?`)) return

    try {
      await fetch(`${API_BASE}/api/settings/reported-issues/${ticketIdToDelete}`, {
        method: 'DELETE'
      })
    } catch (_) {}

    localStorage.removeItem(`ticket_${ticketIdToDelete}`)
    loadAllTickets()
    if (selectedTicket?.id === ticketIdToDelete) {
      setSelectedTicket(null)
    }
  }

  // Filter tickets
  const filteredTickets = tickets.filter(t => {
    if (activeTabFilter === 'issues' && !t.isReportedIssue) return false
    if (activeTabFilter === 'chat' && t.isReportedIssue) return false

    if (statusFilter !== 'All') {
      if (String(t.status).toLowerCase() !== statusFilter.toLowerCase()) return false
    }

    if (priorityFilter !== 'All') {
      if (String(t.priority).toLowerCase() !== priorityFilter.toLowerCase()) return false
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      const matchId = t.id && t.id.toLowerCase().includes(q)
      const matchSubject = t.subject && t.subject.toLowerCase().includes(q)
      const matchCustomer = t.customerName && t.customerName.toLowerCase().includes(q)
      const matchEmail = t.userEmail && t.userEmail.toLowerCase().includes(q)
      const matchPage = t.pageUrl && t.pageUrl.toLowerCase().includes(q)
      if (!matchId && !matchSubject && !matchCustomer && !matchEmail && !matchPage) return false
    }

    return true
  })

  // Stats
  const total = tickets.length
  const issuesWithScreenshots = tickets.filter(t => t.screenshots && t.screenshots.length > 0).length
  const openCount = tickets.filter(t => t.status === 'Open').length
  const assignedCount = tickets.filter(t => t.status === 'Assigned' || t.status === 'In Progress').length
  const closedCount = tickets.filter(t => t.status === 'Closed' || t.status === 'Resolved').length

  return (
    <div style={{ padding: '24px', background: '#f8fafc', minHeight: '80vh', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      
      {/* 1. Analytics & Counter Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 20 }}>
        <div style={{ background: '#fff', padding: '18px 20px', borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Total Support Cases</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>{total}</div>
          <div style={{ fontSize: 11, color: '#ea580c', fontWeight: 700, marginTop: 2 }}>📷 {issuesWithScreenshots} with Screenshots</div>
        </div>

        <div style={{ background: '#fff', padding: '18px 20px', borderRadius: 16, border: '1px solid #bbf7d0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: '#166534', textTransform: 'uppercase' }}>Open Tickets</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#16a34a', marginTop: 4 }}>{openCount}</div>
          <div style={{ fontSize: 11, color: '#15803d', fontWeight: 600, marginTop: 2 }}>Requires triage or reply</div>
        </div>

        <div style={{ background: '#fff', padding: '18px 20px', borderRadius: 16, border: '1px solid #bfdbfe', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: '#1e40af', textTransform: 'uppercase' }}>In Progress / Assigned</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#2563eb', marginTop: 4 }}>{assignedCount}</div>
          <div style={{ fontSize: 11, color: '#3b82f6', fontWeight: 600, marginTop: 2 }}>Manager handling</div>
        </div>

        <div style={{ background: '#fff', padding: '18px 20px', borderRadius: 16, border: '1px solid #fecaca', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: '#991b1b', textTransform: 'uppercase' }}>Resolved / Closed</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#dc2626', marginTop: 4 }}>{closedCount}</div>
          <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginTop: 2 }}>Completed cases</div>
        </div>
      </div>

      {/* 2. Filter & Search Control Strip */}
      <div style={{
        background: '#ffffff',
        padding: '16px 20px',
        borderRadius: 16,
        border: '1px solid #e2e8f0',
        marginBottom: 20,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12
      }}>
        {/* Tab Filter Pills */}
        <div style={{ display: 'flex', gap: 6 }}>
          {[
            { id: 'all', label: `All Cases (${total})` },
            { id: 'issues', label: `🚨 Reported Issues (${issuesWithScreenshots})` },
            { id: 'chat', label: `💬 Chat Consultations` }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTabFilter(tab.id)}
              style={{
                padding: '7px 14px',
                borderRadius: 8,
                border: activeTabFilter === tab.id ? '1.5px solid #ff671f' : '1px solid #e2e8f0',
                background: activeTabFilter === tab.id ? '#fff7ed' : '#ffffff',
                color: activeTabFilter === tab.id ? '#c2410c' : '#475569',
                fontSize: 12.5,
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search & Dropdowns */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="🔍 Search Ticket ID, title, user, or page..."
            style={{
              padding: '7px 12px',
              borderRadius: 8,
              border: '1.5px solid #cbd5e1',
              fontSize: 12.5,
              width: 240
            }}
          />

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            style={{
              padding: '7px 10px',
              borderRadius: 8,
              border: '1.5px solid #cbd5e1',
              fontSize: 12,
              fontWeight: 700,
              background: '#ffffff'
            }}
          >
            <option value="All">All Statuses</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Under Review">Under Review</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>

          <select
            value={priorityFilter}
            onChange={e => setPriorityFilter(e.target.value)}
            style={{
              padding: '7px 10px',
              borderRadius: 8,
              border: '1.5px solid #cbd5e1',
              fontSize: 12,
              fontWeight: 700,
              background: '#ffffff'
            }}
          >
            <option value="All">All Priorities</option>
            <option value="Critical">🔴 Critical</option>
            <option value="High">🟠 High</option>
            <option value="Medium">🟡 Medium</option>
            <option value="Low">🟢 Low</option>
          </select>

          <button
            onClick={loadAllTickets}
            style={{
              padding: '7px 12px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            🔄 Refresh
          </button>
        </div>
      </div>

      {/* 3. Main Split View: Ticket Table & Ticket Detail Pane */}
      <div style={{ display: 'grid', gridTemplateColumns: selectedTicket ? '1.1fr 0.9fr' : '1fr', gap: 20 }}>
        
        {/* Ticket List Table */}
        <div style={{ background: '#fff', borderRadius: 18, padding: '20px', border: '1px solid #e2e8f0', overflowX: 'auto', boxShadow: '0 2px 10px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
              Support Tickets &amp; Reported Issues ({filteredTickets.length})
            </h3>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12.5 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #f1f5f9', color: '#64748b', height: 38 }}>
                <th style={{ padding: '8px 10px' }}>Ticket ID</th>
                <th style={{ padding: '8px 10px' }}>Priority</th>
                <th style={{ padding: '8px 10px' }}>Subject &amp; Location</th>
                <th style={{ padding: '8px 10px' }}>Customer / Email</th>
                <th style={{ padding: '8px 10px' }}>Status</th>
                <th style={{ padding: '8px 10px', textAlign: 'center' }}>Snapshot</th>
                <th style={{ padding: '8px 10px', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredTickets.length > 0 ? (
                filteredTickets.map(tkt => {
                  const isSel = selectedTicket?.id === tkt.id
                  const hasSnap = tkt.screenshots && tkt.screenshots.length > 0
                  const priorityColor = tkt.priority === 'Critical' ? '#dc2626' : tkt.priority === 'High' ? '#ea580c' : tkt.priority === 'Medium' ? '#d97706' : '#16a34a'

                  return (
                    <tr
                      key={tkt.id}
                      onClick={() => {
                        setSelectedTicket(tkt)
                        setReassignManagerName(tkt.assignedManagerName || '')
                      }}
                      style={{ 
                        borderBottom: '1px solid #f1f5f9', 
                        height: 52, 
                        cursor: 'pointer',
                        background: isSel ? '#fff7ed' : 'transparent',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={e => { if (!isSel) e.currentTarget.style.background = '#f8fafc' }}
                      onMouseLeave={e => { if (!isSel) e.currentTarget.style.background = 'transparent' }}
                    >
                      <td style={{ padding: '8px 10px', fontWeight: 800, color: '#ea580c', fontFamily: 'monospace' }}>
                        {tkt.ticketId || tkt.id}
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <span style={{
                          fontSize: 10,
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: 4,
                          background: `${priorityColor}15`,
                          color: priorityColor,
                          border: `1px solid ${priorityColor}35`,
                          textTransform: 'uppercase'
                        }}>
                          {tkt.priority || 'Medium'}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', maxWidth: 220 }}>
                        <div style={{ fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {tkt.subject}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          📍 {tkt.pageName || tkt.pageUrl} • {tkt.section || 'Full Page'}
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px', maxWidth: 160 }}>
                        <div style={{ fontWeight: 700, color: '#334155', fontSize: 12 }}>{tkt.customerName}</div>
                        <div style={{ fontSize: 11, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tkt.userEmail || 'Guest'}</div>
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <span style={{ 
                          fontSize: 11, 
                          fontWeight: 800, 
                          padding: '3px 8px', 
                          borderRadius: 6,
                          background: tkt.status === 'Open' ? '#ecfdf5' : (tkt.status === 'Closed' || tkt.status === 'Resolved') ? '#f1f5f9' : '#eff6ff',
                          color: tkt.status === 'Open' ? '#059669' : (tkt.status === 'Closed' || tkt.status === 'Resolved') ? '#64748b' : '#2563eb',
                          border: `1px solid ${tkt.status === 'Open' ? '#a7f3d0' : '#e2e8f0'}`
                        }}>
                          {tkt.status}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        {hasSnap ? (
                          <span
                            onClick={(e) => {
                              e.stopPropagation()
                              const firstSnap = tkt.screenshots[0]
                              setPreviewImage(typeof firstSnap === 'string' ? firstSnap : firstSnap.url || firstSnap.dataUrl)
                            }}
                            title="View Attached Screenshot"
                            style={{
                              cursor: 'pointer',
                              background: '#fff7ed',
                              border: '1px solid #fed7aa',
                              color: '#ea580c',
                              padding: '2px 6px',
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 800
                            }}
                          >
                            📷 Snap
                          </span>
                        ) : (
                          <span style={{ color: '#cbd5e1', fontSize: 11 }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                        <button
                          onClick={(e) => handleDeleteTicket(tkt.id, e)}
                          title="Delete ticket"
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#94a3b8',
                            fontSize: 14,
                            cursor: 'pointer',
                            padding: '4px'
                          }}
                          onMouseEnter={e => e.currentTarget.style.color = '#ef4444'}
                          onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}
                        >
                          🗑️
                        </button>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>
                    No support tickets match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* 4. Detailed Ticket Inspection & Management Pane */}
        {selectedTicket && (
          <div style={{ background: '#fff', borderRadius: 18, padding: '22px', border: '1.5px solid #fed7aa', boxShadow: '0 4px 18px rgba(10,29,83,0.06)' }}>
            
            {/* Header with Quick Status Buttons */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div>
                <span style={{ fontSize: 12, fontWeight: 900, color: '#ea580c', fontFamily: 'monospace' }}>
                  {selectedTicket.ticketId || selectedTicket.id}
                </span>
                <h4 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
                  {selectedTicket.subject}
                </h4>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                {['Open', 'In Progress', 'Resolved', 'Closed'].map(st => (
                  <button
                    key={st}
                    onClick={() => handleUpdateStatus(st)}
                    disabled={isUpdating}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 6,
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                      border: selectedTicket.status === st ? '1.5px solid #ea580c' : '1px solid #cbd5e1',
                      background: selectedTicket.status === st ? '#fff7ed' : '#ffffff',
                      color: selectedTicket.status === st ? '#c2410c' : '#475569'
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Information Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12, marginBottom: 16 }}>
              <div style={{ background: '#f8fafc', padding: 10, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase' }}>Reporter</span>
                <p style={{ margin: '2px 0 0', fontWeight: 800, color: '#0f172a' }}>{selectedTicket.customerName}</p>
                <p style={{ margin: '1px 0 0', color: '#475569' }}>{selectedTicket.userEmail || 'No email provided'}</p>
              </div>

              <div style={{ background: '#f8fafc', padding: 10, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase' }}>Location &amp; Component</span>
                <p style={{ margin: '2px 0 0', fontWeight: 800, color: '#0f172a' }}>{selectedTicket.pageName}</p>
                <p style={{ margin: '1px 0 0', color: '#2563eb', fontFamily: 'monospace' }}>{selectedTicket.pageUrl}</p>
                <p style={{ margin: '1px 0 0', color: '#64748b' }}>Section: {selectedTicket.section}</p>
              </div>
            </div>

            {/* Description Box */}
            <div style={{ marginBottom: 16 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
                Steps to Reproduce / Description
              </span>
              <div style={{ background: '#f8fafc', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, lineHeight: 1.5, color: '#334155' }}>
                {selectedTicket.description}
              </div>
            </div>

            {/* System Diagnostics Box */}
            {selectedTicket.browser && (
              <div style={{ padding: '10px 12px', background: '#f1f5f9', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 11.5, color: '#475569', marginBottom: 16 }}>
                <div style={{ fontWeight: 800, color: '#334155', textTransform: 'uppercase', marginBottom: 4 }}>
                  💻 Client Telemetry
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                  <div><strong>Browser:</strong> {selectedTicket.browser}</div>
                  <div><strong>OS:</strong> {selectedTicket.operatingSystem}</div>
                  <div><strong>Device:</strong> {selectedTicket.deviceType || 'Desktop'}</div>
                  <div><strong>Resolution:</strong> {selectedTicket.screenResolution}</div>
                </div>
              </div>
            )}

            {/* Attached Screenshots Gallery with Full-Screen Preview */}
            {selectedTicket.screenshots && selectedTicket.screenshots.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#c2410c', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>
                  📷 Captured Screenshots ({selectedTicket.screenshots.length})
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {selectedTicket.screenshots.map((s, idx) => {
                    const imgSrc = typeof s === 'string' ? s : s.url || s.dataUrl
                    return (
                      <div
                        key={idx}
                        onClick={() => setPreviewImage(imgSrc)}
                        style={{
                          position: 'relative',
                          width: 120,
                          height: 80,
                          borderRadius: 8,
                          overflow: 'hidden',
                          border: '1.5px solid #cbd5e1',
                          cursor: 'zoom-in',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
                        }}
                      >
                        <img src={imgSrc} alt={`Screenshot ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'rgba(15,23,42,0.7)', color: '#fff', fontSize: 9, textAlign: 'center', padding: '2px 0', fontWeight: 700 }}>
                          🔍 Zoom Full
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Manager Assignment */}
            <div style={{ padding: '12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                Assign Support Manager
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <select
                  value={reassignManagerName}
                  onChange={e => setReassignManagerName(e.target.value)}
                  style={{ flex: 1, padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
                >
                  <option value="">-- Select Manager --</option>
                  {AVAILABLE_MANAGERS.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleReassign}
                  disabled={isUpdating || !reassignManagerName}
                  style={{
                    padding: '7px 14px',
                    borderRadius: 6,
                    background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                    color: '#ffffff',
                    border: 'none',
                    fontWeight: 800,
                    fontSize: 12,
                    cursor: 'pointer'
                  }}
                >
                  Assign
                </button>
              </div>
            </div>

            {/* Internal Staff Notes */}
            <div>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                Internal Staff Notes &amp; Audit Trail
              </label>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <input
                  type="text"
                  value={internalNoteText}
                  onChange={e => setInternalNoteText(e.target.value)}
                  placeholder="Add internal resolution note..."
                  style={{ flex: 1, padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
                  onKeyDown={e => { if (e.key === 'Enter') handleAddInternalNote() }}
                />
                <button
                  type="button"
                  onClick={handleAddInternalNote}
                  style={{ padding: '7px 12px', borderRadius: 6, background: '#ea580c', color: '#fff', border: 'none', fontWeight: 800, fontSize: 12, cursor: 'pointer' }}
                >
                  Add Note
                </button>
              </div>

              {selectedTicket.internalNotes && selectedTicket.internalNotes.length > 0 && (
                <div style={{ background: '#f8fafc', padding: 8, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 11, display: 'grid', gap: 4 }}>
                  {selectedTicket.internalNotes.map((note, idx) => (
                    <div key={idx} style={{ color: '#475569' }}>
                      • <strong>{note.text}</strong> <span style={{ color: '#94a3b8' }}>({new Date(note.timestamp).toLocaleTimeString()})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

      </div>

      {/* Full-Screen Screenshot Lightbox Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.92)',
            zIndex: 999999,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            cursor: 'zoom-out',
            padding: 24,
            backdropFilter: 'blur(8px)'
          }}
        >
          <img
            src={previewImage}
            alt="Full size screenshot"
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: '92vw',
              maxHeight: '82vh',
              objectFit: 'contain',
              borderRadius: 10,
              border: '2px solid rgba(255,255,255,0.3)',
              boxShadow: '0 25px 60px rgba(0,0,0,0.6)'
            }}
          />
          <div style={{ color: '#ffffff', marginTop: 14, fontSize: 13, fontWeight: 700, background: 'rgba(0,0,0,0.6)', padding: '6px 18px', borderRadius: 20 }}>
            Click anywhere outside to close preview
          </div>
        </div>
      )}

    </div>
  )
}
