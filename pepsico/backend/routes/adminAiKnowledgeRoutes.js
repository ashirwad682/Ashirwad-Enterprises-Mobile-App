import express from 'express'
import { aiKnowledgeService, KNOWLEDGE_CATEGORIES } from '../services/aiKnowledgeService.js'

const router = express.Router()

// ============================================================================
// GET /api/admin/ai-knowledge/categories
// ============================================================================
router.get('/categories', (req, res) => {
  try {
    const entries = aiKnowledgeService.getAllEntries()
    const counts = {}
    entries.forEach(e => {
      counts[e.category] = (counts[e.category] || 0) + 1
    })

    const result = KNOWLEDGE_CATEGORIES.map(c => ({
      ...c,
      count: counts[c.id] || 0
    }))

    res.json({ success: true, categories: result })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch categories' })
  }
})

// ============================================================================
// GET /api/admin/ai-knowledge/entries
// ============================================================================
router.get('/entries', (req, res) => {
  try {
    const { category, isPublished, search } = req.query
    const entries = aiKnowledgeService.getAllEntries({ category, isPublished, search })
    res.json({
      success: true,
      total: entries.length,
      publishedCount: entries.filter(e => e.isPublished).length,
      draftCount: entries.filter(e => !e.isPublished).length,
      entries
    })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to list entries' })
  }
})

// ============================================================================
// GET /api/admin/ai-knowledge/entries/:id
// ============================================================================
router.get('/entries/:id', (req, res) => {
  try {
    const entry = aiKnowledgeService.getEntryById(req.params.id)
    if (!entry) {
      return res.status(404).json({ success: false, error: 'Knowledge entry not found.' })
    }
    res.json({ success: true, entry })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to get entry' })
  }
})

// ============================================================================
// POST /api/admin/ai-knowledge/entries
// ============================================================================
router.post('/entries', (req, res) => {
  try {
    const { category, title, summary, content, isPublished, priority, source, tags } = req.body
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, error: 'Title is required for knowledge entry.' })
    }
    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, error: 'Content is required.' })
    }

    const created = aiKnowledgeService.createEntry({
      category: category || 'identity',
      title,
      summary,
      content,
      isPublished: isPublished !== undefined ? isPublished : true,
      priority: priority !== undefined ? Number(priority) : 50,
      source: source || 'Admin Manual Entry',
      tags: tags || []
    })

    res.status(201).json({ success: true, entry: created })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to create entry' })
  }
})

// ============================================================================
// PUT /api/admin/ai-knowledge/entries/:id
// ============================================================================
router.put('/entries/:id', (req, res) => {
  try {
    const updated = aiKnowledgeService.updateEntry(req.params.id, req.body)
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Knowledge entry not found.' })
    }
    res.json({ success: true, entry: updated })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to update entry' })
  }
})

// ============================================================================
// DELETE /api/admin/ai-knowledge/entries/:id
// ============================================================================
router.delete('/entries/:id', (req, res) => {
  try {
    const success = aiKnowledgeService.deleteEntry(req.params.id)
    if (!success) {
      return res.status(404).json({ success: false, error: 'Knowledge entry not found.' })
    }
    res.json({ success: true, message: 'Knowledge entry deleted successfully.' })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to delete entry' })
  }
})

// ============================================================================
// PATCH /api/admin/ai-knowledge/entries/:id/publish
// ============================================================================
router.patch('/entries/:id/publish', (req, res) => {
  try {
    const entry = aiKnowledgeService.togglePublish(req.params.id)
    if (!entry) {
      return res.status(404).json({ success: false, error: 'Knowledge entry not found.' })
    }
    res.json({
      success: true,
      isPublished: entry.isPublished,
      message: `Entry is now ${entry.isPublished ? 'published to public AI resources' : 'hidden from public AI resources'}.`,
      entry
    })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to toggle publication status' })
  }
})

// ============================================================================
// POST /api/admin/ai-knowledge/sync (Manual Trigger)
// ============================================================================
router.post('/sync', async (req, res) => {
  try {
    const host = req.get('host') || 'localhost:5000'
    const protocol = req.protocol || 'http'
    const baseUrl = `${protocol}://${host}`

    const result = await aiKnowledgeService.syncAll(baseUrl)
    res.json({
      success: true,
      message: 'AI Knowledge Hub and discovery resources synchronized successfully.',
      result
    })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Manual synchronization failed' })
  }
})

// ============================================================================
// GET /api/admin/ai-knowledge/sync-status
// ============================================================================
router.get('/sync-status', (req, res) => {
  try {
    const state = aiKnowledgeService.readSyncState()
    const entries = aiKnowledgeService.getAllEntries()
    const published = entries.filter(e => e.isPublished)

    res.json({
      success: true,
      syncState: {
        ...state,
        totalEntries: entries.length,
        publishedEntries: published.length,
        draftEntries: entries.length - published.length,
        mcpStatus: 'healthy',
        apiStatus: 'active'
      }
    })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to get sync status' })
  }
})

// ============================================================================
// GET /api/admin/ai-knowledge/preview/:file
// ============================================================================
router.get('/preview/:file', async (req, res) => {
  try {
    const { file } = req.params
    const host = req.get('host') || 'localhost:5000'
    const protocol = req.protocol || 'http'
    const baseUrl = `${protocol}://${host}`

    let content = ''
    let mimeType = 'text/plain'

    if (file === 'llms.txt') {
      content = await aiKnowledgeService.generateLlmsTxt(baseUrl)
      mimeType = 'text/plain'
    } else if (file === 'llms-full.txt') {
      content = await aiKnowledgeService.generateLlmsFullTxt(baseUrl)
      mimeType = 'text/plain'
    } else if (file === 'robots.txt') {
      content = aiKnowledgeService.generateRobotsTxt(baseUrl)
      mimeType = 'text/plain'
    } else if (file === 'sitemap.xml') {
      content = aiKnowledgeService.generateSitemapXml(baseUrl)
      mimeType = 'application/xml'
    } else {
      return res.status(400).json({ success: false, error: 'Invalid preview file requested.' })
    }

    res.json({
      success: true,
      file,
      mimeType,
      sizeBytes: Buffer.byteLength(content),
      content
    })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to generate preview' })
  }
})

export default router
