import React, { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { apiUrl } from '../../api/client'

const API_BASE = import.meta.env.VITE_API_BASE 
  ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') 
  : (import.meta.env.PROD ? '' : 'http://localhost:5001')

export default function ChatbotQueriesTab({ adminKey }) {
  const [queries, setQueries] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [selectedTimeRange, setSelectedTimeRange] = useState('all')
  const [expandedId, setExpandedId] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Fetch logged queries from backend
  const fetchQueries = async (showLoading = true) => {
    if (showLoading) setLoading(true)
    setIsRefreshing(true)
    try {
      const res = await fetch(apiUrl('/api/chatbot/admin/queries'), {
        headers: {
          'x-admin-key': adminKey || '',
          'Content-Type': 'application/json'
        }
      })
      if (res.ok) {
        const data = await res.json()
        setQueries(Array.isArray(data.queries) ? data.queries : [])
      } else {
        console.error('Failed to fetch chatbot queries:', res.status)
      }
    } catch (err) {
      console.error('Error fetching chatbot queries:', err)
    } finally {
      setLoading(false)
      setIsRefreshing(false)
    }
  }

  // Delete an individual inquiry record
  const handleDeleteQuery = async (id, e) => {
    if (e) e.stopPropagation()
    if (!window.confirm('Are you sure you want to delete this inquiry record?')) return
    try {
      const res = await fetch(apiUrl(`/api/chatbot/admin/queries/${id}`), {
        method: 'DELETE',
        headers: {
          'x-admin-key': adminKey || '',
          'Content-Type': 'application/json'
        }
      })
      if (res.ok) {
        setQueries(prev => prev.filter(q => q.id !== id))
      }
    } catch (err) {
      console.error('Error deleting query:', err)
    }
  }

  // Clear all inquiries
  const handleClearAllQueries = async () => {
    if (!window.confirm('Are you sure you want to clear ALL logged inquiries? This will purge historical records.')) return
    try {
      const res = await fetch(apiUrl('/api/chatbot/admin/queries/clear'), {
        method: 'POST',
        headers: {
          'x-admin-key': adminKey || '',
          'Content-Type': 'application/json'
        }
      })
      if (res.ok) {
        setQueries([])
      }
    } catch (err) {
      console.error('Error clearing queries:', err)
    }
  }

  useEffect(() => {
    fetchQueries(true)
    // Auto-refresh interval every 4 seconds to capture live customer queries
    const intervalId = setInterval(() => {
      fetchQueries(false)
    }, 4000)
    return () => clearInterval(intervalId)
  }, [adminKey])

  // Category tags definitions
  const categoryFilters = [
    { key: 'all', label: 'All Inquiries', icon: '🌐' },
    { key: 'order_tracking', label: 'Order Tracking', icon: '🚚' },
    { key: 'invoice', label: 'Invoices & Billing', icon: '📄' },
    { key: 'pricing_slabs', label: 'Pricing & Slabs', icon: '💰' },
    { key: 'vip_membership', label: 'VIP Membership', icon: '👑' },
    { key: 'cancellation', label: 'Cancellations', icon: '🎫' },
    { key: 'support', label: 'Support & Helpdesk', icon: '🤝' },
    { key: 'catalog', label: 'Product Catalog', icon: '📦' },
    { key: 'general', label: 'General / Greetings', icon: '💬' }
  ]

  // Filtered queries computation
  const filteredQueries = useMemo(() => {
    return queries.filter(q => {
      const qText = String(q.query || '').toLowerCase()
      const rText = String(q.reply || '').toLowerCase()
      const uName = String(q.user_name || '').toLowerCase()
      const uEmail = String(q.user_email || '').toLowerCase()
      const searchMatch = !searchQuery || qText.includes(searchQuery.toLowerCase()) || rText.includes(searchQuery.toLowerCase()) || uName.includes(searchQuery.toLowerCase()) || uEmail.includes(searchQuery.toLowerCase())

      const categoryMatch = selectedCategory === 'all' || q.intent === selectedCategory

      let timeMatch = true
      if (selectedTimeRange === 'today') {
        const qDate = new Date(q.created_at || Date.now()).toDateString()
        timeMatch = qDate === new Date().toDateString()
      } else if (selectedTimeRange === '7d') {
        const diffDays = (Date.now() - new Date(q.created_at || Date.now()).getTime()) / (1000 * 3600 * 24)
        timeMatch = diffDays <= 7
      } else if (selectedTimeRange === '30d') {
        const diffDays = (Date.now() - new Date(q.created_at || Date.now()).getTime()) / (1000 * 3600 * 24)
        timeMatch = diffDays <= 30
      }

      return searchMatch && categoryMatch && timeMatch
    })
  }, [queries, searchQuery, selectedCategory, selectedTimeRange])

  // Aggregate Metrics
  const stats = useMemo(() => {
    const total = queries.length
    const today = queries.filter(q => new Date(q.created_at || Date.now()).toDateString() === new Date().toDateString()).length
    const uniqueUsers = new Set(queries.map(q => q.user_email || q.user_id || 'anonymous')).size
    
    // Top category
    const catCounts = {}
    queries.forEach(q => {
      const cat = q.intent || 'general'
      catCounts[cat] = (catCounts[cat] || 0) + 1
    })
    let topCat = 'None'
    let maxCount = 0
    Object.entries(catCounts).forEach(([cat, count]) => {
      if (count > maxCount) {
        maxCount = count
        topCat = cat.replace(/_/g, ' ').toUpperCase()
      }
    })

    return { total, today, uniqueUsers, topCat }
  }, [queries])

  // CSV Export handler
  const handleExportCSV = () => {
    if (queries.length === 0) return
    const headers = ['Query ID', 'Timestamp', 'User Name', 'User Email', 'Category/Intent', 'Question Asked', 'AI Assistant Response']
    const rows = filteredQueries.map(q => [
      q.id || '',
      new Date(q.created_at || Date.now()).toLocaleString('en-IN'),
      `"${(q.user_name || 'Valued Retailer').replace(/"/g, '""')}"`,
      `"${(q.user_email || 'N/A').replace(/"/g, '""')}"`,
      q.intent || 'general',
      `"${(q.query || '').replace(/"/g, '""').replace(/\n/g, ' ')}"`,
      `"${(q.reply || '').replace(/"/g, '""').replace(/\n/g, ' ')}"`
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `ashirwad_chatbot_queries_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const getIntentBadgeStyle = (intent) => {
    switch (intent) {
      case 'order_tracking':
        return { bg: '#e0f2fe', color: '#0369a1', border: '#bae6fd', label: '🚚 Order Tracking' }
      case 'invoice':
        return { bg: '#fef3c7', color: '#92400e', border: '#fde68a', label: '📄 Invoice' }
      case 'pricing_slabs':
        return { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0', label: '💰 Pricing & Slabs' }
      case 'vip_membership':
        return { bg: '#faf5ff', color: '#7e22ce', border: '#e9d5ff', label: '👑 VIP Program' }
      case 'cancellation':
        return { bg: '#fee2e2', color: '#b91c1c', border: '#fecaca', label: '🎫 Cancellation' }
      case 'support':
        return { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe', label: '🤝 Support' }
      case 'catalog':
        return { bg: '#fff7ed', color: '#c2410c', border: '#fed7aa', label: '📦 Catalog' }
      default:
        return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1', label: '💬 General Query' }
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%' }}>
      {/* Header Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          borderRadius: 16,
          padding: '24px 28px',
          color: '#ffffff',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 24 }}>🤖</span>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 850, letterSpacing: '-0.02em', color: '#f8fafc' }}>
              AI Chatbot Intelligence & User Inquiries
            </h2>
            <span
              style={{
                background: 'rgba(34, 197, 94, 0.2)',
                color: '#4ade80',
                border: '1px solid #22c55e',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 800,
                padding: '2px 10px'
              }}
            >
              LIVE REPOSITORY
            </span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: '#94a3b8', maxWidth: 650, lineHeight: 1.45 }}>
            Central repository capturing every question asked by wholesale customers. Continuously analyzed to enhance response accuracy, ground truth alignment, and conversational relevance.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => fetchQueries(false)}
            disabled={isRefreshing}
            style={{
              background: '#334155',
              color: '#f8fafc',
              border: '1px solid #475569',
              borderRadius: 10,
              padding: '9px 15px',
              fontSize: 12,
              fontWeight: 750,
              cursor: isRefreshing ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ transform: isRefreshing ? 'rotate(180deg)' : 'none', transition: 'transform 0.3s' }}>🔄</span>
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh Feed'}</span>
          </button>

          <button
            type="button"
            onClick={handleClearAllQueries}
            disabled={queries.length === 0}
            style={{
              background: '#dc2626',
              color: '#ffffff',
              border: 'none',
              borderRadius: 10,
              padding: '9px 14px',
              fontSize: 12,
              fontWeight: 750,
              cursor: queries.length === 0 ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              opacity: queries.length === 0 ? 0.5 : 1
            }}
          >
            <span>🗑️</span>
            <span>Clear Feed</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={queries.length === 0}
            style={{
              background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
              color: '#ffffff',
              border: 'none',
              borderRadius: 10,
              padding: '9px 16px',
              fontSize: 12,
              fontWeight: 800,
              cursor: queries.length === 0 ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 4px 12px rgba(234, 88, 12, 0.3)'
            }}
          >
            <span>📥</span>
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Intelligence KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total Inquiries Logged</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>{stats.total.toLocaleString('en-IN')}</div>
          <div style={{ fontSize: 11, color: '#10b981', marginTop: 3 }}>Recorded across all portal sessions</div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Today's Questions</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#ea580c', marginTop: 4 }}>{stats.today.toLocaleString('en-IN')}</div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>Real-time 24h customer interactions</div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Active Inquiring Partners</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#0284c7', marginTop: 4 }}>{stats.uniqueUsers}</div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>Unique wholesale business accounts</div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Top Inquired Domain</div>
          <div style={{ fontSize: 18, fontWeight: 900, color: '#7c3aed', marginTop: 8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{stats.topCat}</div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>Highest volume query intent</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Search Input */}
          <div style={{ flex: '1 1 300px', position: 'relative' }}>
            <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}>🔍</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by customer name, email, keyword (e.g. invoice, lays, refund, driver)..."
              style={{
                width: '100%',
                padding: '9px 12px 9px 36px',
                border: '1px solid #cbd5e1',
                borderRadius: 10,
                fontSize: 12.5,
                color: '#0f172a',
                outline: 'none',
                background: '#f8fafc'
              }}
            />
          </div>

          {/* Time Range Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>Time:</span>
            {['all', 'today', '7d', '30d'].map(tr => (
              <button
                key={tr}
                type="button"
                onClick={() => setSelectedTimeRange(tr)}
                style={{
                  background: selectedTimeRange === tr ? '#0f172a' : '#f1f5f9',
                  color: selectedTimeRange === tr ? '#ffffff' : '#475569',
                  border: 'none',
                  borderRadius: 8,
                  padding: '6px 12px',
                  fontSize: 11.5,
                  fontWeight: 750,
                  cursor: 'pointer'
                }}
              >
                {tr === 'all' ? 'All Time' : (tr === 'today' ? 'Today' : (tr === '7d' ? 'Last 7 Days' : 'Last 30 Days'))}
              </button>
            ))}
          </div>
        </div>

        {/* Category Pills */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderTop: '1px solid #f1f5f9', paddingTop: 10 }}>
          {categoryFilters.map(cat => {
            const isSelected = selectedCategory === cat.key
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                style={{
                  background: isSelected ? '#ffedd5' : '#f8fafc',
                  color: isSelected ? '#c2410c' : '#475569',
                  border: isSelected ? '1px solid #ea580c' : '1px solid #e2e8f0',
                  borderRadius: 999,
                  padding: '5px 12px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Query List / Table */}
      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fafbfc' }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
            Logged Inquiries Feed ({filteredQueries.length} of {queries.length})
          </div>
          <div style={{ fontSize: 11, color: '#64748b' }}>
            Click any row to view full customer question & AI response
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#64748b' }}>
            <div style={{ fontSize: 28, animation: 'spin 1s linear infinite', display: 'inline-block' }}>⏳</div>
            <div style={{ marginTop: 10, fontSize: 13, fontWeight: 600 }}>Loading logged chatbot inquiries...</div>
          </div>
        ) : filteredQueries.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
            <div style={{ fontSize: 32 }}>💬</div>
            <div style={{ marginTop: 10, fontSize: 14, fontWeight: 800, color: '#1e293b' }}>No Inquiries Match Filter</div>
            <p style={{ fontSize: 12, color: '#64748b', margin: '4px 0 0' }}>All customer questions will automatically be logged here in real-time.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {filteredQueries.map((item, idx) => {
              const isExpanded = expandedId === (item.id || idx)
              const badge = getIntentBadgeStyle(item.intent)
              const timeStr = new Date(item.created_at || Date.now()).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

              return (
                <div
                  key={item.id || idx}
                  style={{
                    borderBottom: idx === filteredQueries.length - 1 ? 'none' : '1px solid #f1f5f9',
                    background: isExpanded ? '#fffaf5' : (idx % 2 === 0 ? '#ffffff' : '#fcfdfd'),
                    transition: 'background 0.15s ease'
                  }}
                >
                  <div
                    onClick={() => setExpandedId(isExpanded ? null : (item.id || idx))}
                    style={{
                      padding: '12px 18px',
                      display: 'grid',
                      gridTemplateColumns: 'minmax(140px, 1.2fr) minmax(220px, 2.5fr) minmax(130px, 1fr) minmax(130px, 0.9fr) 36px 28px',
                      alignItems: 'center',
                      gap: 12,
                      cursor: 'pointer',
                      fontSize: 12
                    }}
                  >
                    {/* User Info */}
                    <div>
                      <div style={{ fontWeight: 800, color: '#0f172a' }}>{item.user_name || 'Valued Retailer'}</div>
                      <div style={{ fontSize: 10.5, color: '#64748b', fontFamily: 'monospace' }}>{item.user_email || 'ashirwad1@gmail.com'}</div>
                    </div>

                    {/* Question Snippet */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ color: '#ea580c', fontWeight: 800 }}>❓</span>
                      <span style={{ fontWeight: 700, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.query || 'Inquiry'}
                      </span>
                    </div>

                    {/* Category Badge */}
                    <div>
                      <span
                        style={{
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`,
                          borderRadius: 6,
                          fontSize: 10.5,
                          fontWeight: 800,
                          padding: '3px 8px',
                          display: 'inline-block'
                        }}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {/* Timestamp */}
                    <div style={{ fontSize: 11, color: '#64748b' }}>
                      {timeStr}
                    </div>

                    {/* Delete Icon */}
                    <div style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteQuery(item.id, e)}
                        title="Delete inquiry record"
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: 14,
                          padding: '4px',
                          opacity: 0.6,
                          transition: 'opacity 0.15s'
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.6'; }}
                      >
                        🗑️
                      </button>
                    </div>

                    {/* Toggle Arrow */}
                    <div style={{ color: '#94a3b8', fontSize: 12, textAlign: 'center' }}>
                      {isExpanded ? '▲' : '▼'}
                    </div>
                  </div>

                  {/* Expanded Detail Panel */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        style={{
                          padding: '0 18px 16px 18px',
                          borderTop: '1px dashed #fed7aa',
                          background: '#fffaf5'
                        }}
                      >
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 12 }}>
                          {/* Left: Asked Question */}
                          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 14 }}>
                            <div style={{ fontSize: 11, fontWeight: 800, color: '#ea580c', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                              Customer's Asked Question
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', lineHeight: 1.5, background: '#fff7ed', padding: '10px 12px', borderRadius: 8, border: '1px solid #fed7aa' }}>
                              "{item.query}"
                            </div>
                            <div style={{ display: 'flex', gap: 12, marginTop: 10, fontSize: 11, color: '#64748b' }}>
                              <span>👤 <strong>Account:</strong> {item.user_name || 'Valued Retailer'}</span>
                              <span>📞 <strong>Mobile:</strong> {item.user_phone || '+91 6203984567'}</span>
                              <span>🆔 <strong>UID:</strong> {item.user_id ? String(item.user_id).slice(0, 8).toUpperCase() : 'USR-PATNA'}</span>
                            </div>
                          </div>

                          {/* Right: AI Response Provided */}
                          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 14 }}>
                            <div style={{ fontSize: 11, fontWeight: 800, color: '#0284c7', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                              AI Assistant Generated Response
                            </div>
                            <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.5, maxHeight: 180, overflowY: 'auto', background: '#f8fafc', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>
                              {item.reply}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
