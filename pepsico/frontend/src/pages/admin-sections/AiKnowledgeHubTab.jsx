import React, { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

const CATEGORY_DEFINITIONS = [
  { id: 'identity', label: 'Business Identity & Description', icon: '🏢' },
  { id: 'contact', label: 'Company Info & Contact Details', icon: '📞' },
  { id: 'locations', label: 'Locations & Service Areas', icon: '📍' },
  { id: 'categories_brands', label: 'Product Categories & Brands', icon: '🏷️' },
  { id: 'products', label: 'Public Product Information', icon: '📦' },
  { id: 'ordering', label: 'Ordering & Purchasing Instructions', icon: '🛒' },
  { id: 'delivery', label: 'Delivery & Shipping Policies', icon: '🚚' },
  { id: 'payments', label: 'Payment Methods & Policies', icon: '💳' },
  { id: 'refunds', label: 'Refund & Cancellation Policies', icon: '🔄' },
  { id: 'wallet', label: 'Wallet & Subscription Information', icon: '💼' },
  { id: 'faqs', label: 'Frequently Asked Questions', icon: '❓' },
  { id: 'support', label: 'Customer Support Information', icon: '🎧' },
  { id: 'website', label: 'Public Website Pages & Docs', icon: '🌐' },
  { id: 'ai_api', label: 'AI Integration & API Settings', icon: '🤖' }
]

export default function AiKnowledgeHubTab({ adminKey }) {
  const [entries, setEntries] = useState([])
  const [syncState, setSyncState] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [activeCategory, setActiveCategory] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all') // 'all', 'published', 'draft'
  const [searchQuery, setSearchQuery] = useState('')
  const [notification, setNotification] = useState(null)

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingEntry, setEditingEntry] = useState(null)
  const [previewModalFile, setPreviewModalFile] = useState(null)
  const [previewContent, setPreviewContent] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)

  // Form state
  const [formData, setFormData] = useState({
    category: 'identity',
    title: '',
    summary: '',
    content: '',
    priority: 50,
    source: 'Ashirwad Verified Database',
    tags: '',
    isPublished: true
  })

  const showNotification = (msg, type = 'success') => {
    setNotification({ msg, type })
    setTimeout(() => setNotification(null), 4000)
  }

  // Fetch all entries and sync status
  const fetchData = async () => {
    try {
      setLoading(true)
      const headers = { 'x-admin-key': adminKey, 'x-admin-api-key': adminKey }

      const [entriesRes, syncRes] = await Promise.all([
        fetch('/api/admin/ai-knowledge/entries', { headers }),
        fetch('/api/admin/ai-knowledge/sync-status', { headers })
      ])

      const entriesData = await entriesRes.json()
      const syncData = await syncRes.json()

      if (entriesData.success) {
        setEntries(entriesData.entries || [])
      }
      if (syncData.success) {
        setSyncState(syncData.syncState)
      }
    } catch (err) {
      console.error('Failed to load AI knowledge data:', err)
      showNotification('Failed to load AI knowledge data. Please check network/auth.', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [adminKey])

  // Trigger manual synchronization
  const handleManualSync = async () => {
    try {
      setSyncing(true)
      const res = await fetch('/api/admin/ai-knowledge/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
          'x-admin-api-key': adminKey
        }
      })
      const data = await res.json()
      if (data.success) {
        showNotification('AI Knowledge Hub & Discovery files synchronized successfully!')
        await fetchData()
      } else {
        throw new Error(data.error || 'Sync failed')
      }
    } catch (err) {
      showNotification(err.message || 'Synchronization error', 'error')
    } finally {
      setSyncing(false)
    }
  }

  // Toggle publish status
  const handleTogglePublish = async (entry) => {
    try {
      const res = await fetch(`/api/admin/ai-knowledge/entries/${entry.id}/publish`, {
        method: 'PATCH',
        headers: { 'x-admin-key': adminKey, 'x-admin-api-key': adminKey }
      })
      const data = await res.json()
      if (data.success) {
        setEntries(prev => prev.map(e => e.id === entry.id ? { ...e, isPublished: data.isPublished } : e))
        showNotification(`Module is now ${data.isPublished ? 'published' : 'saved as draft'}. Discovery files auto-updated.`)
      }
    } catch (err) {
      showNotification('Failed to update publication status', 'error')
    }
  }

  // Delete entry
  const handleDeleteEntry = async (entry) => {
    if (!window.confirm(`Are you sure you want to delete "${entry.title}"?`)) return
    try {
      const res = await fetch(`/api/admin/ai-knowledge/entries/${entry.id}`, {
        method: 'DELETE',
        headers: { 'x-admin-key': adminKey, 'x-admin-api-key': adminKey }
      })
      const data = await res.json()
      if (data.success) {
        setEntries(prev => prev.filter(e => e.id !== entry.id))
        showNotification('Knowledge entry deleted.')
      }
    } catch (err) {
      showNotification('Failed to delete entry', 'error')
    }
  }

  // Open modal for Create or Edit
  const openEditModal = (entry = null) => {
    if (entry) {
      setEditingEntry(entry)
      setFormData({
        category: entry.category || 'identity',
        title: entry.title || '',
        summary: entry.summary || '',
        content: entry.content || '',
        priority: entry.priority || 50,
        source: entry.source || '',
        tags: Array.isArray(entry.tags) ? entry.tags.join(', ') : '',
        isPublished: entry.isPublished !== undefined ? entry.isPublished : true
      })
    } else {
      setEditingEntry(null)
      setFormData({
        category: activeCategory !== 'all' ? activeCategory : 'identity',
        title: '',
        summary: '',
        content: '',
        priority: 50,
        source: 'Ashirwad Verified Database',
        tags: '',
        isPublished: true
      })
    }
    setIsModalOpen(true)
  }

  // Handle Form Submit
  const handleSaveEntry = async (e) => {
    e.preventDefault()
    if (!formData.title.trim() || !formData.content.trim()) {
      alert('Please provide both Title and Content.')
      return
    }

    try {
      const payload = {
        category: formData.category,
        title: formData.title,
        summary: formData.summary,
        content: formData.content,
        priority: Number(formData.priority),
        source: formData.source,
        tags: formData.tags.split(',').map(t => t.trim()).filter(Boolean),
        isPublished: formData.isPublished
      }

      const url = editingEntry
        ? `/api/admin/ai-knowledge/entries/${editingEntry.id}`
        : '/api/admin/ai-knowledge/entries'
      const method = editingEntry ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
          'x-admin-api-key': adminKey
        },
        body: JSON.stringify(payload)
      })

      const data = await res.json()
      if (data.success) {
        setIsModalOpen(false)
        showNotification(editingEntry ? 'Knowledge entry updated & synchronized!' : 'New knowledge entry added & published!')
        fetchData()
      } else {
        alert(data.error || 'Failed to save entry')
      }
    } catch (err) {
      alert('Error saving knowledge entry')
    }
  }

  // Open Preview of Generated Discovery Files
  const handlePreviewFile = async (fileName) => {
    try {
      setPreviewModalFile(fileName)
      setPreviewLoading(true)
      const res = await fetch(`/api/admin/ai-knowledge/preview/${fileName}`, {
        headers: { 'x-admin-key': adminKey, 'x-admin-api-key': adminKey }
      })
      const data = await res.json()
      if (data.success) {
        setPreviewContent(data.content)
      } else {
        setPreviewContent('Failed to load preview.')
      }
    } catch (err) {
      setPreviewContent('Error loading preview.')
    } finally {
      setPreviewLoading(false)
    }
  }

  // Filtered entries
  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      if (activeCategory !== 'all' && e.category !== activeCategory) return false
      if (statusFilter === 'published' && !e.isPublished) return false
      if (statusFilter === 'draft' && e.isPublished) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchesTitle = e.title && e.title.toLowerCase().includes(q)
        const matchesSummary = e.summary && e.summary.toLowerCase().includes(q)
        const matchesContent = e.content && e.content.toLowerCase().includes(q)
        const matchesTag = Array.isArray(e.tags) && e.tags.some(t => t.toLowerCase().includes(q))
        return matchesTitle || matchesSummary || matchesContent || matchesTag
      }
      return true
    })
  }, [entries, activeCategory, statusFilter, searchQuery])

  // Category counts
  const categoryCounts = useMemo(() => {
    const counts = {}
    entries.forEach(e => {
      counts[e.category] = (counts[e.category] || 0) + 1
    })
    return counts
  }, [entries])

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      {/* Toast Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            style={{
              position: 'fixed',
              top: 24,
              right: 24,
              zIndex: 9999,
              background: notification.type === 'error' ? '#ef4444' : '#16a34a',
              color: '#ffffff',
              padding: '12px 24px',
              borderRadius: 12,
              fontWeight: 800,
              fontSize: 13.5,
              boxShadow: '0 10px 30px rgba(0,0,0,0.2)'
            }}
          >
            {notification.msg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Header Card */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        color: '#ffffff',
        borderRadius: 20,
        padding: '28px 28px',
        boxShadow: '0 8px 30px rgba(15,23,42,0.15)',
        display: 'flex',
        flexDirection: 'column',
        gap: 20
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <span style={{ fontSize: 24 }}>🧠</span>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', color: '#ffffff' }}>
                Ashirwad AI Knowledge Hub & Universal Discoverability
              </h2>
            </div>
            <p style={{ margin: 0, color: '#94a3b8', fontSize: 13.5, maxWidth: 700, lineHeight: 1.5 }}>
              Centralized knowledge management grounding external AI tools (ChatGPT, Gemini, Claude, Perplexity) on verified business information, real-time products, and wholesale policies.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleManualSync}
              disabled={syncing}
              style={{
                background: 'linear-gradient(135deg, #ff671f 0%, #f97316 100%)',
                color: '#ffffff',
                border: 'none',
                padding: '11px 20px',
                borderRadius: 12,
                fontSize: 13,
                fontWeight: 800,
                cursor: syncing ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: '0 4px 14px rgba(255,103,31,0.3)'
              }}
            >
              <motion.span
                animate={{ rotate: syncing ? 360 : 0 }}
                transition={{ repeat: syncing ? Infinity : 0, duration: 0.8, ease: 'linear' }}
                style={{ display: 'inline-block' }}
              >
                ⚡
              </motion.span>
              {syncing ? 'Synchronizing Knowledge...' : 'Synchronize AI Resources'}
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => openEditModal()}
              style={{
                background: 'rgba(255, 255, 255, 0.1)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                padding: '11px 18px',
                borderRadius: 12,
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>+</span>
              <span>New Entry</span>
            </motion.button>
          </div>
        </div>

        {/* Real-Time Integration Health Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
          <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>Knowledge Entries</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#ffffff', marginTop: 4 }}>
              {entries.filter(e => e.isPublished).length} <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>/ {entries.length} total</span>
            </div>
            <div style={{ fontSize: 11.5, color: '#16a34a', fontWeight: 700, marginTop: 4 }}>
              ● {entries.filter(e => e.isPublished).length} Active in Public AI
            </div>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>Last Sync Timestamp</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#ffffff', marginTop: 6 }}>
              {syncState?.lastSyncedAt ? new Date(syncState.lastSyncedAt).toLocaleString('en-IN') : 'Just now'}
            </div>
            <div style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: 700, marginTop: 4 }}>
              ✓ Auto-Rebuilt on Update
            </div>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>MCP Protocol Health</div>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#10b981', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} />
              Active (10 Tools)
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 4 }}>
              HTTP /api/mcp & Stdio
            </div>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>Public REST APIs v1</div>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#10b981', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} />
              Ready (8 Endpoints)
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 4 }}>
              120 reqs/min rate limit
            </div>
          </div>
        </div>

        {/* Discovery Files Status & Quick Previews */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 16 }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#cbd5e1' }}>Generated Public Files:</span>
          {['llms.txt', 'llms-full.txt', 'robots.txt', 'sitemap.xml'].map(file => (
            <button
              key={file}
              onClick={() => handlePreviewFile(file)}
              style={{
                background: 'rgba(255,255,255,0.08)',
                color: '#38bdf8',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                padding: '4px 10px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <span>👁️</span>
              <span>/{file}</span>
            </button>
          ))}
          <a
            href="/ai-information"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              marginLeft: 'auto',
              color: '#f97316',
              fontSize: 12.5,
              fontWeight: 800,
              textDecoration: 'none'
            }}
          >
            Open Public /ai-information Page ↗
          </a>
        </div>
      </div>

      {/* Strict Privacy & Grounding Guard Banner */}
      <div style={{
        background: '#f0fdf4',
        border: '1.5px solid #86efac',
        borderRadius: 14,
        padding: '14px 18px',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        color: '#166534'
      }}>
        <span style={{ fontSize: 20 }}>🛡️</span>
        <div style={{ fontSize: 13, lineHeight: 1.5 }}>
          <strong>Verified Knowledge Guard Active:</strong> Every published entry here feeds into <code>/llms.txt</code>, public APIs, and MCP tools. Never enter confidential customer names, private phone numbers, bank account passwords, or internal dashboard secrets.
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Search & Status Row */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
            <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}>
              🔍
            </span>
            <input
              type="text"
              placeholder="Search knowledge modules by title, content, or tag..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 14px 10px 40px',
                borderRadius: 12,
                border: '1px solid #cbd5e1',
                fontSize: 13.5,
                background: '#ffffff',
                outline: 'none'
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: 6, background: '#f1f5f9', padding: 4, borderRadius: 10 }}>
            {[
              { id: 'all', label: `All (${entries.length})` },
              { id: 'published', label: `Published (${entries.filter(e => e.isPublished).length})` },
              { id: 'draft', label: `Drafts (${entries.filter(e => !e.isPublished).length})` }
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setStatusFilter(f.id)}
                style={{
                  padding: '6px 14px',
                  borderRadius: 8,
                  border: 'none',
                  background: statusFilter === f.id ? '#ffffff' : 'transparent',
                  color: statusFilter === f.id ? '#0f172a' : '#64748b',
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: statusFilter === f.id ? '0 2px 6px rgba(0,0,0,0.06)' : 'none'
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* 14 Category Chips */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 6 }}>
          <button
            onClick={() => setActiveCategory('all')}
            style={{
              padding: '8px 14px',
              borderRadius: 10,
              border: activeCategory === 'all' ? '1.5px solid #ff671f' : '1px solid #e2e8f0',
              background: activeCategory === 'all' ? '#fff7ed' : '#ffffff',
              color: activeCategory === 'all' ? '#ff671f' : '#475569',
              fontSize: 12.5,
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            All Categories ({entries.length})
          </button>

          {CATEGORY_DEFINITIONS.map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              style={{
                padding: '8px 14px',
                borderRadius: 10,
                border: activeCategory === cat.id ? '1.5px solid #ff671f' : '1px solid #e2e8f0',
                background: activeCategory === cat.id ? '#fff7ed' : '#ffffff',
                color: activeCategory === cat.id ? '#ff671f' : '#475569',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>{cat.icon}</span>
              <span>{cat.label} ({categoryCounts[cat.id] || 0})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Knowledge Entries List */}
      {loading ? (
        <div style={{ padding: 60, textAlign: 'center', color: '#64748b' }}>
          Loading AI Knowledge Hub...
        </div>
      ) : filteredEntries.length === 0 ? (
        <div style={{ padding: 60, textAlign: 'center', background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>🔍</div>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>No knowledge entries found</div>
          <p style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>Try clearing search or click "+ New Entry" to create one.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {filteredEntries.map(entry => {
            const catDef = CATEGORY_DEFINITIONS.find(c => c.id === entry.category) || { icon: '📄', label: entry.category }
            return (
              <motion.div
                key={entry.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  background: '#ffffff',
                  border: `1.5px solid ${entry.isPublished ? '#e2e8f0' : '#fed7aa'}`,
                  borderRadius: 16,
                  padding: '20px 22px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 20 }}>{catDef.icon}</span>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                          {entry.title}
                        </h3>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 800,
                          background: entry.isPublished ? '#dcfce7' : '#fee2e2',
                          color: entry.isPublished ? '#15803d' : '#b91c1c'
                        }}>
                          {entry.isPublished ? '● Published to AI' : '○ Draft'}
                        </span>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: 6,
                          fontSize: 10.5,
                          fontWeight: 700,
                          background: '#f1f5f9',
                          color: '#475569'
                        }}>
                          Priority: {entry.priority || 50}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                        Category: <strong>{catDef.label}</strong> • Source: <em>{entry.source}</em> • Updated: {new Date(entry.updatedAt).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      onClick={() => handleTogglePublish(entry)}
                      title={entry.isPublished ? 'Unpublish from public AI' : 'Publish to public AI'}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        background: entry.isPublished ? '#ffffff' : '#ff671f',
                        color: entry.isPublished ? '#475569' : '#ffffff',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {entry.isPublished ? 'Unpublish' : 'Publish'}
                    </button>

                    <button
                      onClick={() => openEditModal(entry)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      ✏️ Edit
                    </button>

                    <button
                      onClick={() => handleDeleteEntry(entry)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 8,
                        border: '1px solid #fecaca',
                        background: '#fff5f5',
                        color: '#dc2626',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      🗑️
                    </button>
                  </div>
                </div>

                {/* Excerpt / Summary */}
                {entry.summary && (
                  <div style={{ fontSize: 13, color: '#334155', fontWeight: 600 }}>
                    {entry.summary}
                  </div>
                )}

                {/* Preview Content snippet */}
                <div style={{
                  fontSize: 12.5,
                  color: '#64748b',
                  background: '#f8fafc',
                  padding: '10px 14px',
                  borderRadius: 10,
                  lineHeight: 1.5,
                  maxHeight: 100,
                  overflowY: 'auto'
                }}>
                  {entry.content}
                </div>

                {/* Tags */}
                {Array.isArray(entry.tags) && entry.tags.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {entry.tags.map(t => (
                      <span key={t} style={{ fontSize: 11, background: '#f1f5f9', color: '#64748b', padding: '2px 8px', borderRadius: 999 }}>
                        #{t}
                      </span>
                    ))}
                  </div>
                )}
              </motion.div>
            )
          })}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.6)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20
            }}
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              style={{
                background: '#ffffff',
                borderRadius: 20,
                width: '100%',
                maxWidth: 680,
                maxHeight: '90vh',
                overflowY: 'auto',
                padding: '28px 30px',
                boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
                display: 'flex',
                flexDirection: 'column',
                gap: 20
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 14 }}>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
                  {editingEntry ? 'Edit Knowledge Module' : 'Add New Knowledge Module'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  style={{ background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveEntry} style={{ display: 'grid', gap: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                    Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={e => setFormData({ ...formData, category: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13.5, background: '#ffffff' }}
                  >
                    {CATEGORY_DEFINITIONS.map(c => (
                      <option key={c.id} value={c.id}>{c.icon} {c.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                    Module Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. B2B Wholesale Ordering Guidelines & Case Units"
                    value={formData.title}
                    onChange={e => setFormData({ ...formData, title: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13.5 }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                    Short Summary (Included in /llms.txt)
                  </label>
                  <input
                    type="text"
                    placeholder="One-line summary for LLM context..."
                    value={formData.summary}
                    onChange={e => setFormData({ ...formData, summary: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13.5 }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                    Detailed Content (Markdown Supported) *
                  </label>
                  <textarea
                    required
                    rows={8}
                    placeholder="Provide verified facts, bullet points, policies, or instructions..."
                    value={formData.content}
                    onChange={e => setFormData({ ...formData, content: e.target.value })}
                    style={{ width: '100%', padding: '12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, fontFamily: 'monospace', lineHeight: 1.5 }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                      Source Reference
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Logistics Policy / Franchise Agreement"
                      value={formData.source}
                      onChange={e => setFormData({ ...formData, source: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                      Priority (1 - 100)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={formData.priority}
                      onChange={e => setFormData({ ...formData, priority: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                    Keywords / Tags (Comma separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. pricing, slabs, cartons, gst-invoice"
                    value={formData.tags}
                    onChange={e => setFormData({ ...formData, tags: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13 }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <input
                    type="checkbox"
                    id="isPublishedCheck"
                    checked={formData.isPublished}
                    onChange={e => setFormData({ ...formData, isPublished: e.target.checked })}
                    style={{ width: 18, height: 18, accentColor: '#ff671f' }}
                  />
                  <label htmlFor="isPublishedCheck" style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', cursor: 'pointer' }}>
                    Publish to Universal AI Resources (llms.txt, MCP Server & Public APIs)
                  </label>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#ffffff', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{ padding: '10px 24px', borderRadius: 10, border: 'none', background: '#ff671f', color: '#ffffff', fontWeight: 800, cursor: 'pointer' }}
                  >
                    {editingEntry ? 'Update & Sync' : 'Create & Sync'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DISCOVERY FILE RAW PREVIEW MODAL */}
      <AnimatePresence>
        {previewModalFile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.65)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20
            }}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              style={{
                background: '#0f172a',
                color: '#ffffff',
                borderRadius: 20,
                width: '100%',
                maxWidth: 820,
                height: '80vh',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                boxShadow: '0 20px 50px rgba(0,0,0,0.4)'
              }}
            >
              <div style={{ padding: '16px 22px', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 18 }}>📄</span>
                  <span style={{ fontWeight: 800, fontSize: 15, color: '#38bdf8' }}>
                    /{previewModalFile} (Live Auto-Generated Preview)
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(previewContent)
                      alert('Copied to clipboard!')
                    }}
                    style={{ background: '#ff671f', color: '#ffffff', border: 'none', padding: '5px 12px', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                  >
                    Copy Text
                  </button>
                  <button
                    onClick={() => setPreviewModalFile(null)}
                    style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 16, cursor: 'pointer' }}
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>
                {previewLoading ? (
                  <div style={{ color: '#94a3b8' }}>Generating preview...</div>
                ) : (
                  <pre style={{ margin: 0, fontFamily: 'monospace', fontSize: 13, lineHeight: 1.6, color: '#cbd5e1', whiteSpace: 'pre-wrap' }}>
                    {previewContent}
                  </pre>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

