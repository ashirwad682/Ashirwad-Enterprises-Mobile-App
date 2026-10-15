import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useMediaQuery } from '../../lib/useMediaQuery'

export default function ManagerSupportTab() {
  const managerName = localStorage.getItem('manager_name') || 'Duty Manager'
  const isMobile = useMediaQuery('(max-width: 768px)')
  const isTablet = useMediaQuery('(max-width: 1024px)')
  const [mobileView, setMobileView] = useState('list') // 'list' | 'chat'

  const [tickets, setTickets] = useState([])
  const [selectedTicket, setSelectedTicket] = useState(null)
  const [chatInput, setChatInput] = useState('')
  const [quickResponse, setQuickResponse] = useState('')
  const [previewImage, setPreviewImage] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [showCaseDetails, setShowCaseDetails] = useState(true)

  const messagesEndRef = useRef(null)
  const chatContainerRef = useRef(null)
  const lastTicketIdRef = useRef(null)
  const lastHistoryLengthRef = useRef(null)

  const PREDEFINED_RESPONSES = [
    { label: 'Escalate to Billing Team', val: 'I have verified your transaction reference and forwarded it to our billing desk for dynamic ledger adjustment.' },
    { label: 'Transit Schedule Dispatch', val: 'The logistics coordinator confirmed your shipment is in active route. Delivery is expected today.' },
    { label: 'Request Screen Capture', val: 'Could you please upload or share a clear screenshot of the error description you are seeing on your dashboard?' },
    { label: 'Account Activation Complete', val: 'We have manually verified your profile credentials. You should be able to log in and order now.' },
    { label: 'Order Cancellation Handled', val: 'Your order cancellation request has been reviewed. The amount has been credited to your B2B wallet.' }
  ]

  const loadManagerTickets = () => {
    const list = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('ticket_')) {
        try {
          const val = localStorage.getItem(key)
          if (val) {
            const parsed = JSON.parse(val)
            if (!parsed.assignedManagerName || parsed.assignedManagerName.toLowerCase() === managerName.toLowerCase() || parsed.assignedManagerName.toLowerCase() === 'manager' || true) {
              list.push(parsed)
            }
          }
        } catch (e) {
          console.error(e)
        }
      }
    }
    list.sort((a, b) => new Date(b.createdAt || b.assignmentTime || 0) - new Date(a.createdAt || a.assignmentTime || 0))
    setTickets(list)

    if (selectedTicket) {
      const updatedSelect = list.find(t => t.id === selectedTicket.id)
      if (updatedSelect) {
        setSelectedTicket(updatedSelect)
      }
    } else if (list.length > 0) {
      setSelectedTicket(list[0])
    }
  }

  useEffect(() => {
    loadManagerTickets()
    const interval = setInterval(loadManagerTickets, 2500)
    return () => clearInterval(interval)
  }, [selectedTicket?.id])

  useEffect(() => {
    const container = chatContainerRef.current
    if (!container || !selectedTicket) return

    const history = selectedTicket.history || []
    const isNewTicket = lastTicketIdRef.current !== selectedTicket.id
    const isNewMessage = lastHistoryLengthRef.current !== history.length

    lastTicketIdRef.current = selectedTicket.id
    lastHistoryLengthRef.current = history.length

    if (isNewTicket) {
      container.scrollTop = container.scrollHeight
      return
    }

    if (isNewMessage && history.length > 0) {
      const lastMsg = history[history.length - 1]
      const isMyMessage = lastMsg.type === 'agent'
      const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 200

      if (isMyMessage || isNearBottom) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      }
    }
  }, [selectedTicket?.history, selectedTicket?.id])

  const handleUpdateStatus = (newStatus) => {
    if (!selectedTicket) return
    if (selectedTicket.status === 'Closed') {
      alert('🔒 This ticket is already Closed. Status modifications are disabled to preserve case audit history.')
      return
    }
    const updated = {
      ...selectedTicket,
      status: newStatus,
      agentActive: newStatus !== 'Closed' && newStatus !== 'Resolved'
    }
    localStorage.setItem(`ticket_${selectedTicket.id}`, JSON.stringify(updated))

    const systemMsg = {
      id: (selectedTicket.history || []).length + 1,
      type: 'system',
      text: `System: Ticket status updated to ${newStatus} by Manager ${managerName}.`,
      timestamp: new Date().toISOString()
    }
    updated.history = [...(selectedTicket.history || []), systemMsg]
    localStorage.setItem(`ticket_${selectedTicket.id}`, JSON.stringify(updated))

    setSelectedTicket(updated)
    loadManagerTickets()
    triggerNotification(`Ticket ${selectedTicket.id} status is now ${newStatus}`)
  }

  const handleSendMessage = (e) => {
    e?.preventDefault?.()
    if (!selectedTicket) return
    if (selectedTicket.status === 'Closed') {
      alert('🔒 This ticket is Closed. You cannot send messages to a closed case.')
      return
    }
    const textToSend = (chatInput || quickResponse || '').trim()
    if (!textToSend) return

    const newMsg = {
      id: (selectedTicket.history || []).length + 1,
      type: 'agent',
      sender: managerName,
      role: 'Support Manager',
      text: textToSend,
      timestamp: new Date().toISOString()
    }

    const updated = {
      ...selectedTicket,
      history: [...(selectedTicket.history || []), newMsg]
    }

    localStorage.setItem(`ticket_${selectedTicket.id}`, JSON.stringify(updated))
    setSelectedTicket(updated)
    setChatInput('')
    setQuickResponse('')
    loadManagerTickets()
  }

  const triggerNotification = (text) => {
    const notices = JSON.parse(localStorage.getItem('b2b_notifications') || '[]')
    notices.push({
      id: `notice-${Date.now()}`,
      text,
      timestamp: new Date().toISOString(),
      unread: true
    })
    localStorage.setItem('b2b_notifications', JSON.stringify(notices))
  }

  // Extract all attachments from any format (Base64, URLs, imagePreviews, attachments array, message attachments)
  const getAllTicketAttachments = (ticket) => {
    if (!ticket) return []
    const list = []

    const addIfValid = (item) => {
      if (!item) return
      if (typeof item === 'string' && item.trim().length > 10) {
        if (!list.includes(item)) list.push(item)
      } else if (typeof item === 'object') {
        if (item.preview && typeof item.preview === 'string' && !list.includes(item.preview)) {
          list.push(item.preview)
        } else if (item.data && typeof item.data === 'string' && !list.includes(item.data)) {
          list.push(item.data)
        } else if (item.url && typeof item.url === 'string' && !list.includes(item.url)) {
          list.push(item.url)
        }
      }
    }

    // Check array fields on ticket
    const arrayFields = [ticket.imagePreviews, ticket.attachments, ticket.images, ticket.files]
    arrayFields.forEach(arr => {
      if (Array.isArray(arr)) {
        arr.forEach(addIfValid)
      }
    })

    // Check direct single fields on ticket
    addIfValid(ticket.image)
    addIfValid(ticket.attachment)
    addIfValid(ticket.previewImage)

    // Check history messages
    if (Array.isArray(ticket.history)) {
      ticket.history.forEach(m => {
        addIfValid(m.attachment)
        addIfValid(m.image)
        addIfValid(m.preview)
        if (Array.isArray(m.attachments)) {
          m.attachments.forEach(addIfValid)
        }
      })
    }

    return list
  }

  // Extract message-specific attachments
  const getMessageAttachments = (msg) => {
    if (!msg) return []
    const list = []
    const addIfValid = (item) => {
      if (!item) return
      if (typeof item === 'string' && item.trim().length > 10) {
        if (!list.includes(item)) list.push(item)
      } else if (typeof item === 'object') {
        if (item.preview && typeof item.preview === 'string' && !list.includes(item.preview)) {
          list.push(item.preview)
        } else if (item.data && typeof item.data === 'string' && !list.includes(item.data)) {
          list.push(item.data)
        } else if (item.url && typeof item.url === 'string' && !list.includes(item.url)) {
          list.push(item.url)
        }
      }
    }

    addIfValid(msg.attachment)
    addIfValid(msg.image)
    addIfValid(msg.preview)
    if (Array.isArray(msg.attachments)) {
      msg.attachments.forEach(addIfValid)
    }
    return list
  }

  // Filter tickets
  const filteredTickets = tickets.filter(t => {
    const matchesSearch = (t.id || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.subject || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.customerName || '').toLowerCase().includes(searchQuery.toLowerCase())

    if (!matchesSearch) return false
    if (statusFilter === 'All') return true
    if (statusFilter === 'Active') return t.status !== 'Closed' && t.status !== 'Resolved'
    if (statusFilter === 'Closed') return t.status === 'Closed' || t.status === 'Resolved'
    return t.status === statusFilter
  })

  // Sanitize customer names and detect premium membership
  const formatCustomerName = (rawName) => {
    if (!rawName) return { clean: 'B2B Retailer', isPremium: false }
    const isPremium = Boolean(rawName.endsWith(' [PREMIUM]') || rawName.includes(' [PREMIUM:') || rawName.toLowerCase().includes('premium'))
    const clean = rawName.replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim()
    return { clean: clean || 'B2B Retailer', isPremium }
  }

  // Format markdown-like text cleanly
  const renderMessageContent = (text) => {
    if (!text) return null
    const cleanedText = text.replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '')
    const lines = cleanedText.split('\n')
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {lines.map((line, lIdx) => {
          const trimmed = line.trim()
          if (!trimmed) return <div key={lIdx} style={{ height: 4 }} />

          if (trimmed.startsWith('### ')) {
            return (
              <div key={lIdx} style={{ fontWeight: 800, fontSize: 13, color: '#0f172a', margin: '4px 0 2px' }}>
                {trimmed.replace('### ', '')}
              </div>
            )
          }

          if (trimmed.startsWith('- ')) {
            const content = trimmed.replace('- ', '')
            return (
              <div key={lIdx} style={{ display: 'flex', gap: 6, alignItems: 'flex-start', fontSize: 12.5 }}>
                <span style={{ color: '#f0641c', fontWeight: 900 }}>•</span>
                <span>{renderFormattedInline(content)}</span>
              </div>
            )
          }

          return (
            <div key={lIdx} style={{ fontSize: 13, lineHeight: 1.5 }}>
              {renderFormattedInline(line)}
            </div>
          )
        })}
      </div>
    )
  }

  const renderFormattedInline = (str) => {
    const cleanedStr = str.replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '')
    const parts = cleanedStr.split(/(\*\*.*?\*\*)/g)
    return parts.map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={pIdx} style={{ color: 'inherit', fontWeight: 800 }}>{part.slice(2, -2)}</strong>
      }
      return part
    })
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'Closed':
        return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1', icon: '🔒' }
      case 'Resolved':
        return { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0', icon: '✓' }
      case 'In Progress':
        return { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe', icon: '⚙️' }
      case 'Waiting for Customer':
        return { bg: '#fffbeb', color: '#b45309', border: '#fde68a', icon: '⏳' }
      case 'Assigned':
        return { bg: '#faf5ff', color: '#7e22ce', border: '#e9d5ff', icon: '👤' }
      default:
        return { bg: '#f8fafc', color: '#64748b', border: '#e2e8f0', icon: '🏷️' }
    }
  }

  const isClosedTicket = selectedTicket?.status === 'Closed'
  const caseAttachments = selectedTicket ? getAllTicketAttachments(selectedTicket) : []

  return (
    <div style={{ padding: isMobile ? '12px 8px' : '20px', background: '#f8fafc', minHeight: '85vh', fontFamily: "'Inter', sans-serif" }}>
      {/* Mobile Mode Switcher Bar */}
      {isMobile && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 12, background: '#e2e8f0', padding: 4, borderRadius: 12 }}>
          <button
            onClick={() => setMobileView('list')}
            style={{
              flex: 1,
              padding: '8px 0',
              border: 0,
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              background: mobileView === 'list' ? '#fff' : 'transparent',
              color: mobileView === 'list' ? '#0f172a' : '#64748b',
              boxShadow: mobileView === 'list' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none'
            }}
          >
            📋 Queue ({filteredTickets.length})
          </button>
          <button
            onClick={() => setMobileView('chat')}
            disabled={!selectedTicket}
            style={{
              flex: 1,
              padding: '8px 0',
              border: 0,
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 800,
              cursor: selectedTicket ? 'pointer' : 'not-allowed',
              background: mobileView === 'chat' ? '#fff' : 'transparent',
              color: mobileView === 'chat' ? '#0f172a' : '#94a3b8',
              boxShadow: mobileView === 'chat' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none'
            }}
          >
            💬 {selectedTicket ? selectedTicket.id : 'Active Case'}
          </button>
        </div>
      )}

      {/* Main Grid: Sidebar + Chat Stream */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : (isTablet ? '290px 1fr' : '360px 1fr'), gap: isMobile ? 12 : 16 }}>
        
        {/* Left Sidebar: Ticket List */}
        {(!isMobile || mobileView === 'list') && (
          <div style={{ background: '#fff', borderRadius: 20, border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', height: isMobile ? 'calc(100vh - 170px)' : '74vh', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
            
            {/* Header & Filter Controls */}
            <div style={{ padding: '16px 18px 10px', borderBottom: '1px solid #f1f5f9' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 18 }}>📥</span>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 900, color: '#0f172a' }}>Support Queue</h3>
                </div>
                <span style={{ fontSize: 11, fontWeight: 800, background: '#f8fafc', border: '1px solid #e2e8f0', color: '#64748b', padding: '3px 8px', borderRadius: 20 }}>
                  {filteredTickets.length} cases
                </span>
              </div>

              {/* Search Input */}
              <div style={{ position: 'relative', marginBottom: 8 }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search ticket ID, customer..."
                  style={{
                    width: '100%',
                    padding: '8px 12px 8px 32px',
                    borderRadius: 10,
                    border: '1px solid #e2e8f0',
                    fontSize: 12,
                    outline: 'none',
                    background: '#f8fafc',
                    color: '#1e293b',
                    boxSizing: 'border-box'
                  }}
                />
                <span style={{ position: 'absolute', left: 10, top: 8, fontSize: 12, color: '#94a3b8' }}>🔍</span>
              </div>

              {/* Filter Tabs */}
              <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 3, borderRadius: 10 }}>
                {['All', 'Active', 'Closed'].map(tab => (
                  <button
                    key={tab}
                    onClick={() => setStatusFilter(tab)}
                    style={{
                      flex: 1,
                      padding: '5px 0',
                      border: 0,
                      borderRadius: 8,
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: 'pointer',
                      background: statusFilter === tab ? '#fff' : 'transparent',
                      color: statusFilter === tab ? '#0f172a' : '#64748b',
                      boxShadow: statusFilter === tab ? '0 1px 3px rgba(0,0,0,0.06)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {/* Ticket Scroll List */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filteredTickets.length > 0 ? (
                filteredTickets.map(tkt => {
                  const isSelected = selectedTicket?.id === tkt.id
                  const statusStyle = getStatusColor(tkt.status)
                  const isTktClosed = tkt.status === 'Closed'
                  const tktAttCount = getAllTicketAttachments(tkt).length

                  return (
                    <motion.div
                      key={tkt.id}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => {
                        setSelectedTicket(tkt)
                        if (isMobile) setMobileView('chat')
                      }}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 12,
                        border: isSelected ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                        background: isSelected ? '#eff6ff' : (isTktClosed ? '#fcfcfd' : '#fff'),
                        cursor: 'pointer',
                        position: 'relative',
                        boxShadow: isSelected ? '0 4px 12px rgba(59, 130, 246, 0.08)' : '0 1px 2px rgba(0,0,0,0.02)',
                        transition: 'border 0.15s, background 0.15s'
                      }}
                    >
                      {isSelected && (
                        <div style={{ position: 'absolute', left: 0, top: 10, bottom: 10, width: 4, background: '#3b82f6', borderRadius: '0 4px 4px 0' }} />
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 900, fontFamily: 'monospace', color: isSelected ? '#1d4ed8' : '#f0641c' }}>
                            {tkt.id}
                          </span>
                          {tktAttCount > 0 && (
                            <span style={{ fontSize: 9.5, background: '#fff7ed', border: '1px solid #ffedd5', color: '#c2410c', padding: '1px 4px', borderRadius: 4, fontWeight: 800 }}>
                              📸 {tktAttCount}
                            </span>
                          )}
                        </div>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          padding: '2px 6px',
                          borderRadius: 6,
                          background: statusStyle.bg,
                          color: statusStyle.color,
                          border: `1px solid ${statusStyle.border}`,
                          fontSize: 10,
                          fontWeight: 800
                        }}>
                          <span>{statusStyle.icon}</span>
                          {tkt.status}
                        </span>
                      </div>

                      <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a', marginBottom: 4, lineHeight: 1.3 }}>
                        {tkt.subject}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, color: '#64748b' }}>
                        {(() => {
                          const { clean, isPremium } = formatCustomerName(tkt.customerName)
                          return (
                            <span style={{ fontWeight: 600, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <span>👤</span> {clean}
                              {isPremium && (
                                <span style={{ background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', color: '#b45309', border: '1px solid #fde68a', padding: '1px 5px', borderRadius: 4, fontSize: 9, fontWeight: 900 }}>
                                  👑 Premium
                                </span>
                              )}
                            </span>
                          )
                        })()}
                        <span style={{
                          fontSize: 9.5,
                          fontWeight: 800,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: tkt.priority === 'Urgent' ? '#fee2e2' : '#f1f5f9',
                          color: tkt.priority === 'Urgent' ? '#b91c1c' : '#64748b'
                        }}>
                          {tkt.priority || 'Normal'}
                        </span>
                      </div>
                    </motion.div>
                  )
                })
              ) : (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: '#94a3b8' }}>
                  <span style={{ fontSize: 32, display: 'block', marginBottom: 8 }}>🔍</span>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>No matching tickets</div>
                  <div style={{ fontSize: 11, marginTop: 4 }}>Try changing your search term or filter status.</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Right Chat Panel & Case Workbench */}
        {(!isMobile || mobileView === 'chat') && (
          <div>
            {selectedTicket ? (
              <div style={{ background: '#fff', borderRadius: 20, border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', height: isMobile ? 'calc(100vh - 170px)' : '74vh', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
                
                {/* Top Header & Status Segment Controls */}
                <div style={{
                  padding: isMobile ? '10px 12px' : '14px 18px',
                  borderBottom: '1px solid #e2e8f0',
                  background: '#fafbfc',
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  justifyContent: 'space-between',
                  alignItems: isMobile ? 'stretch' : 'center',
                  gap: isMobile ? 8 : 10
                }}>
                  {/* Header Info Section */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      {isMobile && (
                        <button
                          onClick={() => setMobileView('list')}
                          style={{
                            padding: '5px 8px',
                            borderRadius: 8,
                            border: '1px solid #cbd5e1',
                            background: '#fff',
                            color: '#0f172a',
                            fontSize: 11.5,
                            fontWeight: 800,
                            cursor: 'pointer',
                            flexShrink: 0
                          }}
                        >
                          ← Queue
                        </button>
                      )}
                      <span style={{ fontSize: 12, fontWeight: 900, fontFamily: 'monospace', color: '#f0641c', background: '#fff7ed', padding: '1px 6px', borderRadius: 4, border: '1px solid #ffedd5', flexShrink: 0 }}>
                        {selectedTicket.id}
                      </span>
                      <h4 style={{ margin: 0, fontSize: isMobile ? 13 : 14.5, fontWeight: 900, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
                        {selectedTicket.subject}
                      </h4>
                    </div>

                    {/* On mobile, show status badge on the top right */}
                    {isMobile && (
                      <div>
                        {isClosedTicket ? (
                          <span style={{ fontSize: 10.5, background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', padding: '3px 7px', borderRadius: 6, fontWeight: 800, whiteSpace: 'nowrap' }}>
                            🔒 Closed
                          </span>
                        ) : (
                          <select
                            value={selectedTicket.status}
                            onChange={e => handleUpdateStatus(e.target.value)}
                            style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11, fontWeight: 800, background: '#fff', color: '#0f172a' }}
                          >
                            {['Assigned', 'In Progress', 'Waiting for Customer', 'Resolved', 'Closed'].map(s => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Customer Meta & Category */}
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11, color: '#64748b', flexWrap: 'wrap' }}>
                    {(() => {
                      const { clean, isPremium } = formatCustomerName(selectedTicket.customerName)
                      return (
                        <span style={{ fontWeight: 700, color: '#334155', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <span>👤</span> {clean}
                          {isPremium && (
                            <span style={{ background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', color: '#b45309', border: '1px solid #fde68a', padding: '1px 6px', borderRadius: 5, fontSize: 9.5, fontWeight: 900 }}>
                              👑 Premium
                            </span>
                          )}
                        </span>
                      )
                    })()}
                    <span>•</span>
                    <span style={{ color: '#f0641c', fontWeight: 600 }}>{selectedTicket.category || 'General Support'}</span>
                  </div>

                  {/* Desktop Status Segmented Controls */}
                  {!isMobile && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      {isClosedTicket ? (
                        <span style={{
                          fontSize: 11,
                          background: '#fef2f2',
                          color: '#991b1b',
                          border: '1px solid #fecaca',
                          padding: '5px 10px',
                          borderRadius: 8,
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}>
                          🔒 Case Closed (Locked)
                        </span>
                      ) : (
                        <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 3, borderRadius: 10 }}>
                          {['Assigned', 'In Progress', 'Waiting for Customer', 'Resolved', 'Closed'].map(status => {
                            const isCurrent = selectedTicket.status === status

                            return (
                              <button
                                key={status}
                                disabled={isClosedTicket}
                                onClick={() => handleUpdateStatus(status)}
                                title={`Set status to ${status}`}
                                style={{
                                  padding: '5px 9px',
                                  borderRadius: 7,
                                  border: 0,
                                  fontSize: 11,
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  background: isCurrent ? '#0f172a' : 'transparent',
                                  color: isCurrent ? '#fff' : '#475569',
                                  boxShadow: isCurrent ? '0 2px 6px rgba(15, 23, 42, 0.15)' : 'none',
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                {status}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Chat & Details Body */}
                <div ref={chatContainerRef} style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '12px 10px' : '18px 20px', background: '#fafbfc', display: 'flex', flexDirection: 'column', gap: 12 }}>
                
                {/* Collapsible Case Profile Card */}
                <div style={{
                  background: '#fff',
                  borderRadius: 14,
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  overflow: 'hidden'
                }}>
                  <div 
                    onClick={() => setShowCaseDetails(!showCaseDetails)}
                    style={{
                      padding: '10px 16px',
                      background: '#f8fafc',
                      borderBottom: showCaseDetails ? '1px solid #e2e8f0' : 'none',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 800, color: '#334155', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>📋</span> Case Details &amp; Customer Information
                      {caseAttachments.length > 0 && (
                        <span style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca', fontSize: 10, padding: '2px 6px', borderRadius: 10, fontWeight: 800 }}>
                          📸 {caseAttachments.length} Attachment{caseAttachments.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </span>
                    <span style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>
                      {showCaseDetails ? 'Collapse ▲' : 'Expand ▼'}
                    </span>
                  </div>

                  {showCaseDetails && (
                    <div style={{ padding: '14px 16px', display: 'grid', gap: 10, fontSize: 12.5 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                        <div>
                          <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Category</span>
                          <strong style={{ color: '#0f172a' }}>{selectedTicket.category || 'General Support'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Priority</span>
                          <strong style={{ color: selectedTicket.priority === 'Urgent' ? '#ef4444' : '#f59e0b' }}>
                            {selectedTicket.priority || 'Medium'}
                          </strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Customer Email</span>
                          <span style={{ fontWeight: 700, color: '#334155' }}>{selectedTicket.customerEmail || 'retailer@gmail.com'}</span>
                        </div>
                        <div>
                          <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Logged Timestamp</span>
                          <span style={{ fontWeight: 600, color: '#475569' }}>
                            {selectedTicket.assignmentTime ? new Date(selectedTicket.assignmentTime).toLocaleString('en-IN') : 'Just now'}
                          </span>
                        </div>
                      </div>

                      {selectedTicket.description && (
                        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
                          <span style={{ color: '#64748b', fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Issue Summary</span>
                          <div style={{ background: '#f8fafc', padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0', color: '#1e293b', lineHeight: 1.4 }}>
                            {selectedTicket.description}
                          </div>
                        </div>
                      )}

                      {/* Display Case Attached Screenshots (Supports All formats) */}
                      {caseAttachments.length > 0 && (
                        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 10, marginTop: 4 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                            <span style={{ color: '#0f172a', fontSize: 11.5, fontWeight: 900, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>📸</span> Case Attachments &amp; Screenshots ({caseAttachments.length})
                            </span>
                            <span style={{ fontSize: 11, color: '#64748b' }}>Click image to open full resolution preview</span>
                          </div>
                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            {caseAttachments.map((img, idx) => (
                              <motion.div
                                key={idx}
                                whileHover={{ scale: 1.04 }}
                                whileTap={{ scale: 0.98 }}
                                onClick={() => setPreviewImage(img)}
                                style={{
                                  position: 'relative',
                                  borderRadius: 10,
                                  border: '2px solid #cbd5e1',
                                  overflow: 'hidden',
                                  cursor: 'zoom-in',
                                  boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                                  background: '#0f172a'
                                }}
                              >
                                <img
                                  src={img}
                                  alt={`case-attachment-${idx}`}
                                  style={{ width: 110, height: 80, objectFit: 'cover', display: 'block' }}
                                />
                                <div style={{
                                  position: 'absolute',
                                  bottom: 0,
                                  left: 0,
                                  right: 0,
                                  background: 'rgba(15, 23, 42, 0.85)',
                                  color: '#fff',
                                  fontSize: 10,
                                  fontWeight: 800,
                                  textAlign: 'center',
                                  padding: '3px 0'
                                }}>
                                  🔍 View Full #{idx + 1}
                                </div>
                              </motion.div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Message Stream */}
                {(selectedTicket.history || []).map((msg, idx) => {
                  const isAgent = msg.type === 'agent'
                  const isBot = msg.type === 'bot'
                  const isSystem = msg.type === 'system'
                  const msgAttachments = getMessageAttachments(msg)

                  if (isSystem) {
                    return (
                      <div key={idx} style={{ textAlign: 'center', margin: '4px 0' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '4px 12px',
                          borderRadius: 20,
                          background: '#f1f5f9',
                          border: '1px solid #e2e8f0',
                          fontSize: 11,
                          fontWeight: 700,
                          color: '#64748b'
                        }}>
                          <span>ℹ️</span> {msg.text}
                        </span>
                      </div>
                    )
                  }

                  if (isBot) {
                    return (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'flex-start', margin: '4px 0' }}>
                        <div style={{
                          maxWidth: isMobile ? '92%' : '80%',
                          padding: isMobile ? '10px 12px' : '14px 18px',
                          borderRadius: '4px 18px 18px 18px',
                          background: '#f0fdf4',
                          color: '#1e293b',
                          border: '1px solid #bbf7d0',
                          boxShadow: '0 2px 8px rgba(34, 197, 94, 0.04)'
                        }}>
                          <div style={{ fontSize: 11, color: '#16a34a', fontWeight: 900, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                            <span>🤖</span> {msg.sender || 'AI Support Assistant'}
                          </div>
                          {renderMessageContent(msg.text)}

                          {/* Render Bot Message Attachments */}
                          {msgAttachments.length > 0 && (
                            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {msgAttachments.map((att, aIdx) => (
                                <div
                                  key={aIdx}
                                  onClick={() => setPreviewImage(att)}
                                  style={{
                                    position: 'relative',
                                    borderRadius: 10,
                                    overflow: 'hidden',
                                    border: '1px solid #bbf7d0',
                                    cursor: 'zoom-in',
                                    maxWidth: 320
                                  }}
                                >
                                  <img
                                    src={att}
                                    alt="Bot attachment"
                                    style={{ width: '100%', maxHeight: 220, objectFit: 'contain', display: 'block', background: '#fff' }}
                                  />
                                  <div style={{
                                    position: 'absolute',
                                    bottom: 0,
                                    left: 0,
                                    right: 0,
                                    padding: '4px 8px',
                                    background: 'rgba(0,0,0,0.65)',
                                    color: '#fff',
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center'
                                  }}>
                                    <span>📸 Attachment #{aIdx + 1}</span>
                                    <span>Click to Expand 🔍</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  }

                  if (isAgent) {
                    return (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'flex-start', margin: '4px 0' }}>
                        <div style={{
                          maxWidth: isMobile ? '92%' : '80%',
                          padding: isMobile ? '10px 12px' : '14px 18px',
                          borderRadius: '4px 18px 18px 18px',
                          background: '#fff',
                          color: '#1e293b',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
                        }}>
                          <div style={{ fontSize: 11, color: '#f0641c', fontWeight: 900, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                            <span>👨‍💼</span> {msg.sender || managerName} <span style={{ fontSize: 10, background: '#fff7ed', color: '#ea580c', border: '1px solid #fed7aa', padding: '1px 5px', borderRadius: 4 }}>Manager</span>
                          </div>
                          {renderMessageContent(msg.text)}

                          {/* Render Agent Message Attachments */}
                          {msgAttachments.length > 0 && (
                            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {msgAttachments.map((att, aIdx) => (
                                <div
                                  key={aIdx}
                                  onClick={() => setPreviewImage(att)}
                                  style={{
                                    position: 'relative',
                                    borderRadius: 10,
                                    overflow: 'hidden',
                                    border: '1px solid #cbd5e1',
                                    cursor: 'zoom-in',
                                    maxWidth: 320
                                  }}
                                >
                                  <img
                                    src={att}
                                    alt="Agent attachment"
                                    style={{ width: '100%', maxHeight: 220, objectFit: 'contain', display: 'block', background: '#f8fafc' }}
                                  />
                                  <div style={{
                                    position: 'absolute',
                                    bottom: 0,
                                    left: 0,
                                    right: 0,
                                    padding: '4px 8px',
                                    background: 'rgba(15, 23, 42, 0.8)',
                                    color: '#fff',
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center'
                                  }}>
                                    <span>📸 Attachment #{aIdx + 1}</span>
                                    <span style={{ background: 'rgba(255,255,255,0.25)', padding: '2px 6px', borderRadius: 4 }}>Click to Expand 🔍</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  }

                  // User message
                  return (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'flex-end', margin: '4px 0' }}>
                      <div style={{
                        maxWidth: isMobile ? '92%' : '80%',
                        padding: isMobile ? '10px 12px' : '14px 18px',
                        borderRadius: '18px 18px 4px 18px',
                        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
                        color: '#fff',
                        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)'
                      }}>
                        <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800, marginBottom: 6, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 5 }}>
                          {(() => {
                            const rawSender = msg.sender || selectedTicket.customerName || 'Customer'
                            const { clean, isPremium } = formatCustomerName(rawSender)
                            return (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <span>👤</span> {clean}
                                {isPremium && (
                                  <span style={{ background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', color: '#b45309', border: '1px solid #fde68a', padding: '1px 5px', borderRadius: 4, fontSize: 9, fontWeight: 900 }}>
                                    👑 Premium
                                  </span>
                                )}
                              </span>
                            )
                          })()}
                        </div>
                        {renderMessageContent(msg.text)}

                        {/* Render User Message Attachments */}
                        {msgAttachments.length > 0 && (
                          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {msgAttachments.map((att, aIdx) => (
                              <div
                                key={aIdx}
                                onClick={() => setPreviewImage(att)}
                                style={{
                                  position: 'relative',
                                  borderRadius: 10,
                                  overflow: 'hidden',
                                  border: '1px solid rgba(255,255,255,0.2)',
                                  cursor: 'zoom-in',
                                  maxWidth: 320
                                }}
                              >
                                <img
                                  src={att}
                                  alt="User attachment"
                                  style={{ width: '100%', maxHeight: 220, objectFit: 'contain', display: 'block', background: '#f8fafc' }}
                                />
                                <div style={{
                                  position: 'absolute',
                                  bottom: 0,
                                  left: 0,
                                  right: 0,
                                  padding: '4px 8px',
                                  background: 'rgba(15, 23, 42, 0.8)',
                                  color: '#fff',
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center'
                                }}>
                                  <span>📸 Attachment #{aIdx + 1}</span>
                                  <span style={{ background: 'rgba(255,255,255,0.25)', padding: '2px 6px', borderRadius: 4 }}>Click to Expand 🔍</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Bottom Action / Chat Input Area */}
              <div style={{ padding: isMobile ? '8px 10px' : '14px 20px', borderTop: '1px solid #e2e8f0', background: '#fff' }}>
                {isClosedTicket ? (
                  <div style={{
                    padding: isMobile ? '10px 12px' : '16px 20px',
                    background: '#fef2f2',
                    border: '1px solid #fee2e2',
                    borderRadius: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    color: '#991b1b'
                  }}>
                    <span style={{ fontSize: isMobile ? 18 : 20, flexShrink: 0 }}>🔒</span>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: isMobile ? 12 : 13 }}>Case Closed &amp; Archived</div>
                      <div style={{ fontSize: isMobile ? 10.5 : 11.5, color: '#b91c1c', marginTop: 2, lineHeight: 1.3 }}>
                        This ticket has been marked as Closed. Sending replies and modifying status are restricted.
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSendMessage} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {/* Quick Response Chips */}
                    <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                      <span style={{ fontSize: 11, color: '#64748b', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
                        ⚡ Quick:
                      </span>
                      {PREDEFINED_RESPONSES.map((res, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setChatInput(res.val)
                          }}
                          style={{
                            padding: '4px 10px',
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: 20,
                            fontSize: 11,
                            color: '#334155',
                            fontWeight: 600,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            transition: 'all 0.15s ease'
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.background = '#f0641c'
                            e.currentTarget.style.color = '#fff'
                            e.currentTarget.style.borderColor = '#f0641c'
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.background = '#f8fafc'
                            e.currentTarget.style.color = '#334155'
                            e.currentTarget.style.borderColor = '#e2e8f0'
                          }}
                        >
                          {res.label}
                        </button>
                      ))}
                    </div>

                    {/* Input Field + Submit */}
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <input
                        type="text"
                        value={chatInput}
                        onChange={e => setChatInput(e.target.value)}
                        placeholder="Type response to customer..."
                        style={{
                          flex: 1,
                          padding: '11px 16px',
                          borderRadius: 12,
                          border: '1px solid #cbd5e1',
                          fontSize: 13,
                          outline: 'none',
                          color: '#0f172a',
                          background: '#fff',
                          boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)'
                        }}
                      />
                      <motion.button
                        type="submit"
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        style={{
                          padding: '11px 24px',
                          borderRadius: 12,
                          background: 'linear-gradient(135deg, #f0641c 0%, #ea580c 100%)',
                          color: '#fff',
                          border: 'none',
                          fontWeight: 800,
                          fontSize: 13,
                          cursor: 'pointer',
                          boxShadow: '0 4px 12px rgba(240, 100, 28, 0.25)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                      >
                        <span>Send</span>
                        <span>➤</span>
                      </motion.button>
                    </div>
                  </form>
                )}
              </div>

            </div>
          ) : (
            <div style={{ background: '#fff', borderRadius: 20, border: '1px solid #e2e8f0', display: 'grid', placeItems: 'center', height: '74vh', color: '#94a3b8' }}>
              <div style={{ textAlign: 'center' }}>
                <span style={{ fontSize: 48, display: 'block', marginBottom: 12 }}>💬</span>
                <div style={{ fontWeight: 800, fontSize: 16, color: '#334155' }}>No Ticket Selected</div>
                <div style={{ fontSize: 13, marginTop: 4 }}>Select a case from the queue on the left to start inspecting messages.</div>
              </div>
            </div>
          )}
        </div>
      )}

      </div>

      {/* Enhanced Image Preview Lightbox Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.92)',
            zIndex: 99999,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            cursor: 'zoom-out',
            backdropFilter: 'blur(6px)',
            padding: 24
          }}
        >
          {/* Close button */}
          <button
            onClick={() => setPreviewImage(null)}
            style={{
              position: 'absolute',
              top: 24,
              right: 28,
              background: 'rgba(255,255,255,0.15)',
              border: '1px solid rgba(255,255,255,0.3)',
              color: '#fff',
              fontSize: 22,
              fontWeight: 'bold',
              cursor: 'pointer',
              width: 44,
              height: 44,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            ✕
          </button>

          <img
            src={previewImage}
            alt="Full size attachment"
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: '92vw',
              maxHeight: '82vh',
              objectFit: 'contain',
              borderRadius: 12,
              border: '2px solid rgba(255,255,255,0.2)',
              boxShadow: '0 25px 60px rgba(0,0,0,0.65)'
            }}
          />

          <div
            onClick={e => e.stopPropagation()}
            style={{
              display: 'flex',
              gap: 12,
              marginTop: 16,
              alignItems: 'center'
            }}
          >
            <div style={{ color: '#fff', fontSize: 13, fontWeight: 700, background: 'rgba(0,0,0,0.6)', padding: '6px 16px', borderRadius: 20 }}>
              📸 High-Resolution Screenshot / Invoice Preview
            </div>
            <a
              href={previewImage}
              download="ticket-attachment.png"
              target="_blank"
              rel="noreferrer"
              style={{
                color: '#fff',
                fontSize: 12,
                fontWeight: 800,
                background: '#f0641c',
                padding: '6px 16px',
                borderRadius: 20,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>Download Image</span> <span>⬇️</span>
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
