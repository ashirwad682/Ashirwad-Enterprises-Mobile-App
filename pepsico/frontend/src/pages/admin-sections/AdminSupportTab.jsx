import React, { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabaseClient'

export default function AdminSupportTab() {
  const [tickets, setTickets] = useState([])
  const [selectedTicket, setSelectedTicket] = useState(null)
  const [managerQuery, setManagerQuery] = useState('')
  const [reassignManagerName, setReassignManagerName] = useState('')
  const [previewImage, setPreviewImage] = useState(null)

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

  const AVAILABLE_MANAGERS = dbManagers.length > 0 ? dbManagers : ['Manager 1']

  const loadAllTickets = () => {
    const list = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('ticket_')) {
        try {
          const val = localStorage.getItem(key)
          if (val) {
            list.push(JSON.parse(val))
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
    const interval = setInterval(loadAllTickets, 4000)
    return () => clearInterval(interval)
  }, [selectedTicket?.id])

  const handleReassign = () => {
    if (!selectedTicket || !reassignManagerName) return
    const updated = {
      ...selectedTicket,
      assignedManagerName: reassignManagerName,
      status: 'Assigned',
      assignmentTime: new Date().toISOString()
    }
    
    // Add system notification message
    const reassignMsg = {
      id: (selectedTicket.history || []).length + 1,
      type: 'system',
      text: `System: Support ticket reassigned to Manager ${reassignManagerName} by Administrator.`,
      timestamp: new Date().toISOString()
    }
    updated.history = [...(selectedTicket.history || []), reassignMsg]

    localStorage.setItem(`ticket_${selectedTicket.id}`, JSON.stringify(updated))
    setSelectedTicket(updated)
    loadAllTickets()

    // Save global notification
    triggerGlobalNotification(`Support ticket ${selectedTicket.id} reassigned to Manager ${reassignManagerName}`)
    alert(`Success: Reassigned ticket ${selectedTicket.id} to ${reassignManagerName}.`)
  }

  const handleUpdateStatus = (newStatus) => {
    if (!selectedTicket) return
    const updated = {
      ...selectedTicket,
      status: newStatus
    }
    const systemMsg = {
      id: (selectedTicket.history || []).length + 1,
      type: 'system',
      text: `System: Ticket status set to ${newStatus} by Administrator.`,
      timestamp: new Date().toISOString()
    }
    updated.history = [...(selectedTicket.history || []), systemMsg]

    localStorage.setItem(`ticket_${selectedTicket.id}`, JSON.stringify(updated))
    setSelectedTicket(updated)
    loadAllTickets()
  }

  const triggerGlobalNotification = (text) => {
    const notices = JSON.parse(localStorage.getItem('b2b_notifications') || '[]')
    notices.push({
      id: `notice-${Date.now()}`,
      text,
      timestamp: new Date().toISOString(),
      unread: true
    })
    localStorage.setItem('b2b_notifications', JSON.stringify(notices))
  }

  const handleDeleteAllTickets = () => {
    if (!window.confirm('Are you sure you want to delete all raised support tickets from the Admin Portal?')) return
    const keysToRemove = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('ticket_')) {
        keysToRemove.push(key)
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k))
    setTickets([])
    setSelectedTicket(null)
  }

  const handleDeleteTicket = (ticketIdToDelete, e) => {
    if (e) e.stopPropagation()
    if (!window.confirm(`Delete support ticket #${ticketIdToDelete}?`)) return
    localStorage.removeItem(`ticket_${ticketIdToDelete}`)
    loadAllTickets()
    if (selectedTicket?.id === ticketIdToDelete) {
      setSelectedTicket(null)
    }
  }

  // Calculate stats
  const total = tickets.length
  const openCount = tickets.filter(t => t.status === 'Open').length
  const assignedCount = tickets.filter(t => t.status === 'Assigned' || t.status === 'In Progress').length
  const closedCount = tickets.filter(t => t.status === 'Closed' || t.status === 'Resolved').length

  return (
    <div style={{ padding: '24px', background: '#f8fafc', minHeight: '80vh' }}>
      
      {/* 1. Analytics Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20, marginBottom: 24 }}>
        <div style={{ background: '#fff', padding: '20px', borderRadius: 16, border: '1px solid #ebd2aa', boxShadow: '0 4px 12px rgba(0,0,0,0.01)' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Cases</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: '#0f172a', marginTop: 8 }}>{total}</div>
        </div>
        <div style={{ background: '#fff', padding: '20px', borderRadius: 16, border: '1px solid #ebd2aa', boxShadow: '0 4px 12px rgba(0,0,0,0.01)' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Open Tickets</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: '#10b981', marginTop: 8 }}>{openCount}</div>
        </div>
        <div style={{ background: '#fff', padding: '20px', borderRadius: 16, border: '1px solid #ebd2aa', boxShadow: '0 4px 12px rgba(0,0,0,0.01)' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Assigned / Active</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: '#6366f1', marginTop: 8 }}>{assignedCount}</div>
        </div>
        <div style={{ background: '#fff', padding: '20px', borderRadius: 16, border: '1px solid #ebd2aa', boxShadow: '0 4px 12px rgba(0,0,0,0.01)' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Closed / Resolved</div>
          <div style={{ fontSize: 32, fontWeight: 900, color: '#ef4444', marginTop: 8 }}>{closedCount}</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 24 }}>
        
        {/* Ticket List Table */}
        <div style={{ background: '#fff', borderRadius: 20, padding: 24, border: '1px solid #ebd2aa', overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>Global Support Desk</h3>
            {tickets.length > 0 && (
              <button
                onClick={handleDeleteAllTickets}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1.5px solid #fee2e2',
                  background: '#fef2f2',
                  color: '#dc2626',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                🗑️ Clear All Tickets
              </button>
            )}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #f1f5f9', color: '#64748b', height: 40 }}>
                <th>Ticket ID</th>
                <th>Subject</th>
                <th>Category</th>
                <th>Assigned Manager</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {tickets.length > 0 ? (
                tickets.map(tkt => (
                  <tr
                    key={tkt.id}
                    onClick={() => {
                      setSelectedTicket(tkt)
                      setReassignManagerName(tkt.assignedManagerName || '')
                    }}
                    style={{ 
                      borderBottom: '1px solid #f1f5f9', 
                      height: 50, 
                      cursor: 'pointer',
                      background: selectedTicket?.id === tkt.id ? 'rgba(99,102,241,0.03)' : 'transparent'
                    }}
                  >
                    <td style={{ fontWeight: 800, color: '#f0641c' }}>{tkt.id}</td>
                    <td style={{ fontWeight: 700 }}>{tkt.subject}</td>
                    <td>{tkt.category}</td>
                    <td style={{ color: tkt.assignedManagerName ? '#0f172a' : '#94a3b8', fontWeight: 600 }}>
                      {tkt.assignedManagerName || 'Unassigned'}
                    </td>
                    <td>
                      <span style={{ 
                        fontSize: 11, 
                        fontWeight: 800, 
                        padding: '4px 8px', 
                        borderRadius: 6,
                        background: tkt.status === 'Open' ? '#ecfdf5' : tkt.status === 'Closed' ? '#fef2f2' : '#eff6ff',
                        color: tkt.status === 'Open' ? '#059669' : tkt.status === 'Closed' ? '#ef4444' : '#2563eb'
                      }}>
                        {tkt.status}
                      </span>
                    </td>
                    <td>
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
                ))
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>No support cases raised.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Ticket Details Panel */}
        <div style={{ height: 'fit-content' }}>
          {selectedTicket ? (
            <div style={{ background: '#fff', borderRadius: 20, padding: 24, border: '1px solid #ebd2aa' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>Case Details</h4>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button 
                    onClick={() => handleUpdateStatus('Closed')}
                    style={{ padding: '6px 12px', borderRadius: 8, background: '#fef2f2', color: '#ef4444', border: '1px solid #fee2e2', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                  >
                    Force Close
                  </button>
                  <button 
                    onClick={() => handleUpdateStatus('Open')}
                    style={{ padding: '6px 12px', borderRadius: 8, background: '#ecfdf5', color: '#059669', border: '1px solid #d1fae5', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                  >
                    Reopen
                  </button>
                </div>
              </div>

              {/* Detail fields */}
              <div style={{ display: 'grid', gap: 16, fontSize: 13 }}>
                <div>
                  <span style={{ color: '#64748b', display: 'block', marginBottom: 4 }}>Subject</span>
                  <strong style={{ color: '#0f172a', fontSize: 15 }}>{selectedTicket.subject}</strong>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <span style={{ color: '#64748b', display: 'block', marginBottom: 4 }}>Customer</span>
                    {(() => {
                      const rawName = selectedTicket.customerName || 'B2B Retailer'
                      const isPrem = Boolean(rawName.endsWith(' [PREMIUM]') || rawName.includes(' [PREMIUM:') || rawName.toLowerCase().includes('premium'))
                      const clean = rawName.replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim()
                      return (
                        <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          {clean}
                          {isPrem && (
                            <span style={{ background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', color: '#b45309', border: '1px solid #fde68a', padding: '1px 6px', borderRadius: 5, fontSize: 10, fontWeight: 900 }}>
                              👑 Premium
                            </span>
                          )}
                        </span>
                      )
                    })()}
                  </div>
                  <div>
                    <span style={{ color: '#64748b', display: 'block', marginBottom: 4 }}>Priority</span>
                    <span style={{ fontWeight: 700, color: selectedTicket.priority === 'Urgent' ? '#ef4444' : '#f59e0b' }}>{selectedTicket.priority}</span>
                  </div>
                </div>

                <div>
                  <span style={{ color: '#64748b', display: 'block', marginBottom: 4 }}>Description</span>
                  <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0', lineHeight: 1.5 }}>
                    {selectedTicket.description}
                  </div>
                </div>

                {/* Attached Images Gallery in Admin Tab */}
                {(() => {
                  const list = [];
                  const addIfValid = (item) => {
                    if (!item) return;
                    if (typeof item === 'string' && item.trim().length > 10) {
                      if (!list.includes(item)) list.push(item);
                    } else if (typeof item === 'object') {
                      if (item.preview && !list.includes(item.preview)) list.push(item.preview);
                      else if (item.data && !list.includes(item.data)) list.push(item.data);
                      else if (item.url && !list.includes(item.url)) list.push(item.url);
                    }
                  };
                  [selectedTicket.imagePreviews, selectedTicket.attachments, selectedTicket.images, selectedTicket.files].forEach(arr => {
                    if (Array.isArray(arr)) arr.forEach(addIfValid);
                  });
                  addIfValid(selectedTicket.image);
                  addIfValid(selectedTicket.attachment);
                  if (Array.isArray(selectedTicket.history)) {
                    selectedTicket.history.forEach(m => {
                      addIfValid(m.attachment);
                      addIfValid(m.image);
                      if (Array.isArray(m.attachments)) m.attachments.forEach(addIfValid);
                    });
                  }

                  if (list.length === 0) return null;

                  return (
                    <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 14 }}>
                      <label style={{ display: 'block', fontWeight: 800, marginBottom: 8, color: '#334155' }}>
                        📸 Attached Screenshots &amp; Receipts ({list.length})
                      </label>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {list.map((img, idx) => (
                          <div
                            key={idx}
                            onClick={() => setPreviewImage(img)}
                            style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', border: '1px solid #cbd5e1', cursor: 'zoom-in' }}
                          >
                            <img src={img} alt="attachment" style={{ width: 90, height: 65, objectFit: 'cover', display: 'block' }} />
                            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 9, textAlign: 'center', padding: '2px 0' }}>
                              View Full
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Manager Reassignment Control */}
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 14 }}>
                  <label style={{ display: 'block', fontWeight: 800, marginBottom: 8, color: '#334155' }}>Reassign support manager</label>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <select
                      value={reassignManagerName}
                      onChange={e => setReassignManagerName(e.target.value)}
                      style={{ flex: 1, padding: '10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                    >
                      <option value="">-- Select Manager --</option>
                      {AVAILABLE_MANAGERS.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <button
                      onClick={handleReassign}
                      disabled={!reassignManagerName}
                      style={{ padding: '10px 16px', borderRadius: 8, background: '#6366f1', color: '#fff', border: 'none', fontWeight: 800, cursor: 'pointer' }}
                    >
                      Assign
                    </button>
                  </div>
                </div>

                {/* Chat Log History */}
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 14 }}>
                  <label style={{ display: 'block', fontWeight: 800, marginBottom: 8, color: '#334155' }}>Interaction Timeline</label>
                  <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, background: '#fafbfc', padding: 10, borderRadius: 10, border: '1px solid #ebd2aa' }}>
                    {(selectedTicket.history || []).map((msg, i) => (
                      <div key={i} style={{ fontSize: 11, lineHeight: 1.4, borderBottom: '1px solid #f1f5f9', paddingBottom: 4 }}>
                        <span style={{ fontWeight: 800, color: msg.type === 'agent' ? '#6366f1' : msg.type === 'user' ? '#f0641c' : '#94a3b8' }}>
                          {msg.type === 'agent' ? `${msg.sender} (Manager)` : msg.type === 'user' ? 'Customer' : 'System'}:
                        </span>{' '}
                        <span>{msg.text}</span>
                        {msg.attachment && (
                          <div style={{ marginTop: 4 }}>
                            <img
                              src={msg.attachment}
                              alt="Attachment"
                              onClick={() => setPreviewImage(msg.attachment)}
                              style={{ width: 60, height: 45, objectFit: 'cover', borderRadius: 4, border: '1px solid #cbd5e1', cursor: 'zoom-in', display: 'block' }}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>
          ) : (
            <div style={{ background: '#fff', borderRadius: 20, padding: 24, border: '1px solid #ebd2aa', display: 'grid', placeItems: 'center', height: '300px', color: '#94a3b8' }}>
              <span>Click a ticket row in the table to view details.</span>
            </div>
          )}
        </div>

      </div>

      {/* Image Preview Lightbox Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.9)',
            zIndex: 99999,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            cursor: 'zoom-out',
            padding: 24
          }}
        >
          <img
            src={previewImage}
            alt="Full size preview"
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: '90vw',
              maxHeight: '80vh',
              objectFit: 'contain',
              borderRadius: 12,
              border: '2px solid rgba(255,255,255,0.2)',
              boxShadow: '0 20px 50px rgba(0,0,0,0.5)'
            }}
          />
          <div style={{ color: '#fff', marginTop: 14, fontSize: 13, fontWeight: 700, background: 'rgba(0,0,0,0.6)', padding: '6px 16px', borderRadius: 20 }}>
            Click anywhere outside to close preview
          </div>
        </div>
      )}
    </div>
  )
}
