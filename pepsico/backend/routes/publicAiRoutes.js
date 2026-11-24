import express from 'express'
import { aiKnowledgeService } from '../services/aiKnowledgeService.js'

const router = express.Router()

// ============================================================================
// Built-In In-Memory Rate Limiter (No external dependency needed)
// 120 requests per minute per IP address
// ============================================================================
const rateLimitMap = new Map()
const RATE_LIMIT_WINDOW_MS = 60 * 1000 // 1 minute
const MAX_REQUESTS_PER_WINDOW = 120

function publicRateLimiter(req, res, next) {
  const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown-client'
  const now = Date.now()

  let record = rateLimitMap.get(ip)
  if (!record || (now - record.startTime) > RATE_LIMIT_WINDOW_MS) {
    record = { startTime: now, count: 1 }
    rateLimitMap.set(ip, record)
  } else {
    record.count++
  }

  // Periodic cleanup of stale IPs
  if (rateLimitMap.size > 2000) {
    for (const [k, v] of rateLimitMap.entries()) {
      if ((now - v.startTime) > RATE_LIMIT_WINDOW_MS) {
        rateLimitMap.delete(k)
      }
    }
  }

  const remaining = Math.max(0, MAX_REQUESTS_PER_WINDOW - record.count)
  res.setHeader('X-RateLimit-Limit', MAX_REQUESTS_PER_WINDOW)
  res.setHeader('X-RateLimit-Remaining', remaining)
  res.setHeader('X-RateLimit-Reset', Math.ceil((record.startTime + RATE_LIMIT_WINDOW_MS) / 1000))

  if (record.count > MAX_REQUESTS_PER_WINDOW) {
    return res.status(429).json({
      success: false,
      error: 'Rate limit exceeded. Maximum 120 requests per minute per client.',
      retryAfterSeconds: Math.ceil(((record.startTime + RATE_LIMIT_WINDOW_MS) - now) / 1000)
    })
  }

  next()
}

// Apply rate limiter to all public AI endpoints
router.use(publicRateLimiter)

// Common response formatter
function formatResponse(data, extra = {}) {
  return {
    success: true,
    source: 'Ashirwad Enterprises Central Distribution Pvt. Ltd. Verified Database',
    timestamp: new Date().toISOString(),
    ...extra,
    data
  }
}

// ============================================================================
// 1. GET /api/v1/public/business
// ============================================================================
router.get('/business', (req, res) => {
  try {
    const profile = aiKnowledgeService.getPublicBusinessProfile()
    res.setHeader('Cache-Control', 'public, max-age=300') // 5 min cache
    res.json(formatResponse(profile))
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch business profile' })
  }
})

// ============================================================================
// 2. GET /api/v1/public/products
// ============================================================================
router.get('/products', async (req, res) => {
  try {
    const { q, category, brand, page, limit, sort } = req.query
    const result = await aiKnowledgeService.getPublicProducts({ q, category, brand, page, limit, sort })
    res.setHeader('Cache-Control', 'public, max-age=60') // 1 min cache
    res.json(formatResponse(result.items, {
      pagination: result.pagination,
      filtersApplied: { q: q || null, category: category || null, brand: brand || null, sort: sort || null }
    }))
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch products' })
  }
})

// ============================================================================
// 3. GET /api/v1/public/products/:id
// ============================================================================
router.get('/products/:id', async (req, res) => {
  try {
    const product = await aiKnowledgeService.getPublicProductDetails(req.params.id)
    if (!product) {
      return res.status(404).json({
        success: false,
        error: `Product with ID '${req.params.id}' was not found in the verified catalog.`
      })
    }
    res.setHeader('Cache-Control', 'public, max-age=120')
    res.json(formatResponse(product))
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch product details' })
  }
})

// ============================================================================
// 4. GET /api/v1/public/categories
// ============================================================================
router.get('/categories', async (req, res) => {
  try {
    const categories = await aiKnowledgeService.getPublicCategories()
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.json(formatResponse(categories))
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch categories' })
  }
})

// ============================================================================
// 5. GET /api/v1/public/brands
// ============================================================================
router.get('/brands', async (req, res) => {
  try {
    const brands = await aiKnowledgeService.getPublicBrands()
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.json(formatResponse(brands))
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch brands' })
  }
})

// ============================================================================
// 6. GET /api/v1/public/policies
// ============================================================================
router.get('/policies', (req, res) => {
  try {
    const { type } = req.query
    const policies = aiKnowledgeService.getPublicPolicies(type)
    res.setHeader('Cache-Control', 'public, max-age=600')
    res.json(formatResponse(policies))
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch policies' })
  }
})

// ============================================================================
// 7. GET /api/v1/public/faqs
// ============================================================================
router.get('/faqs', (req, res) => {
  try {
    const { category, q } = req.query
    const faqs = aiKnowledgeService.getPublicFaqs(category, q)
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.json(formatResponse(faqs, { count: faqs.length }))
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch FAQs' })
  }
})

// ============================================================================
// 8. GET /api/v1/public/delivery-information
// ============================================================================
router.get('/delivery-information', (req, res) => {
  try {
    const delivery = aiKnowledgeService.getPublicDeliveryInfo()
    res.setHeader('Cache-Control', 'public, max-age=600')
    res.json(formatResponse(delivery))
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch delivery information' })
  }
})

// ============================================================================
// 9. GET /api/v1/public/ai-manifest
// ============================================================================
router.get('/ai-manifest', (req, res) => {
  try {
    const host = req.get('host') || 'localhost:5000'
    const protocol = req.protocol || 'http'
    const baseUrl = `${protocol}://${host}`

    const manifest = {
      name: 'Ashirwad Enterprises Universal AI Discovery Manifest',
      description: 'Official verified public endpoints and Model Context Protocol tools for AI applications (ChatGPT, Gemini, Claude, Perplexity).',
      version: '1.0.0',
      rootUrl: baseUrl,
      discoveryResources: {
        llmsTxt: `${baseUrl}/llms.txt`,
        llmsFullTxt: `${baseUrl}/llms-full.txt`,
        robotsTxt: `${baseUrl}/robots.txt`,
        sitemapXml: `${baseUrl}/sitemap.xml`,
        aiDocumentation: `${baseUrl}/ai-information`
      },
      restApiEndpoints: {
        businessProfile: `${baseUrl}/api/v1/public/business`,
        productsCatalog: `${baseUrl}/api/v1/public/products`,
        categoriesList: `${baseUrl}/api/v1/public/categories`,
        brandsList: `${baseUrl}/api/v1/public/brands`,
        commercialPolicies: `${baseUrl}/api/v1/public/policies`,
        frequentlyAskedQuestions: `${baseUrl}/api/v1/public/faqs`,
        deliveryCorridors: `${baseUrl}/api/v1/public/delivery-information`
      },
      mcpServer: {
        endpoint: `${baseUrl}/api/mcp`,
        protocol: 'JSON-RPC 2.0',
        availableTools: aiKnowledgeService.getMcpToolDefinitions().map(t => ({
          name: t.name,
          description: t.description
        }))
      },
      securityGuarantees: {
        readOnly: true,
        zeroPrivateCustomerData: true,
        rateLimited: true,
        rateLimitPolicy: '120 requests per minute per IP'
      }
    }

    res.setHeader('Cache-Control', 'public, max-age=600')
    res.json(formatResponse(manifest))
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to fetch AI manifest' })
  }
})

export default router
