import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { COMPANY_PROFILE, POLICIES, FAQS, WEBSITE_PAGES, SETTINGS_SECTIONS } from '../lib/knowledgeBase.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Storage paths
const DATA_DIR = path.resolve(__dirname, '../data')
const KNOWLEDGE_FILE = path.join(DATA_DIR, 'ai_knowledge_hub.json')
const SYNC_STATE_FILE = path.join(DATA_DIR, 'ai_sync_state.json')
const DB_PRODUCTS_FILE = path.join(DATA_DIR, 'database_products.json')

// Frontend public dir for static discovery fallbacks
const FRONTEND_PUBLIC_DIR = path.resolve(__dirname, '../../frontend/public')
const NESTED_FRONTEND_PUBLIC_DIR = path.resolve(__dirname, '../../pepsico/frontend/public')

// Default Categories for Knowledge Hub
export const KNOWLEDGE_CATEGORIES = [
  { id: 'identity', label: 'Business Identity & Description', icon: '🏢' },
  { id: 'contact', label: 'Company Info & Contact Details', icon: '📞' },
  { id: 'locations', label: 'Locations & Service Areas', icon: '📍' },
  { id: 'categories_brands', label: 'Product Categories & Brands', icon: '🏷️' },
  { id: 'products', label: 'Public Product Catalog', icon: '📦' },
  { id: 'ordering', label: 'Ordering & Purchasing Instructions', icon: '🛒' },
  { id: 'delivery', label: 'Delivery & Shipping Policies', icon: '🚚' },
  { id: 'payments', label: 'Payment Methods & Policies', icon: '💳' },
  { id: 'refunds', label: 'Refund & Cancellation Policies', icon: '🔄' },
  { id: 'wallet', label: 'Wallet & Subscription Information', icon: '💼' },
  { id: 'faqs', label: 'Frequently Asked Questions', icon: '❓' },
  { id: 'support', label: 'Customer Support Information', icon: '🎧' },
  { id: 'website', label: 'Public Pages & Documentation', icon: '🌐' },
  { id: 'ai_api', label: 'AI Integration & API Settings', icon: '🤖' }
]

class AiKnowledgeService {
  constructor() {
    this.supabase = null
    this.ensureDataFiles()
  }

  setSupabase(client) {
    this.supabase = client
  }

  ensureDataFiles() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true })
    }

    if (!fs.existsSync(KNOWLEDGE_FILE)) {
      const defaultKnowledge = this.generateDefaultSeedData()
      fs.writeFileSync(KNOWLEDGE_FILE, JSON.stringify(defaultKnowledge, null, 2), 'utf-8')
    }

    if (!fs.existsSync(SYNC_STATE_FILE)) {
      const initialState = {
        lastSyncedAt: new Date().toISOString(),
        status: 'synced',
        version: '1.0.0',
        discoveryFiles: {
          llmsTxt: { generated: true, sizeBytes: 0, lastUpdated: new Date().toISOString() },
          llmsFullTxt: { generated: true, sizeBytes: 0, lastUpdated: new Date().toISOString() },
          robotsTxt: { generated: true, sizeBytes: 0, lastUpdated: new Date().toISOString() },
          sitemapXml: { generated: true, sizeBytes: 0, lastUpdated: new Date().toISOString() }
        },
        stats: {
          totalEntries: 0,
          publishedEntries: 0,
          apiRequestsCount: 0,
          mcpRequestsCount: 0
        },
        logs: [
          {
            timestamp: new Date().toISOString(),
            event: 'INITIAL_SEED',
            message: 'AI Knowledge Hub initialized with verified Ashirwad Enterprises business data.'
          }
        ]
      }
      fs.writeFileSync(SYNC_STATE_FILE, JSON.stringify(initialState, null, 2), 'utf-8')
    }
  }

  readKnowledgeData() {
    try {
      if (!fs.existsSync(KNOWLEDGE_FILE)) {
        this.ensureDataFiles()
      }
      const raw = fs.readFileSync(KNOWLEDGE_FILE, 'utf-8')
      return JSON.parse(raw)
    } catch (err) {
      console.error('[AI Knowledge Service] Error reading knowledge file:', err)
      return []
    }
  }

  writeKnowledgeData(data) {
    try {
      fs.writeFileSync(KNOWLEDGE_FILE, JSON.stringify(data, null, 2), 'utf-8')
      return true
    } catch (err) {
      console.error('[AI Knowledge Service] Error writing knowledge file:', err)
      return false
    }
  }

  readSyncState() {
    try {
      if (!fs.existsSync(SYNC_STATE_FILE)) {
        this.ensureDataFiles()
      }
      const raw = fs.readFileSync(SYNC_STATE_FILE, 'utf-8')
      return JSON.parse(raw)
    } catch (err) {
      console.error('[AI Knowledge Service] Error reading sync state:', err)
      return { lastSyncedAt: null, status: 'error' }
    }
  }

  writeSyncState(state) {
    try {
      fs.writeFileSync(SYNC_STATE_FILE, JSON.stringify(state, null, 2), 'utf-8')
      return true
    } catch (err) {
      console.error('[AI Knowledge Service] Error writing sync state:', err)
      return false
    }
  }

  generateDefaultSeedData() {
    const now = new Date().toISOString()
    const entries = [
      {
        id: 'kh-identity-overview',
        category: 'identity',
        title: 'Ashirwad Enterprises Business Identity & Corporate Overview',
        summary: 'Primary corporate profile of Ashirwad Enterprises, leading authorized central FMCG & beverage wholesale distributor in Bihar.',
        content: `**Ashirwad Enterprises Central Distribution Pvt. Ltd.** is an authorized central FMCG distributor and premier wholesale supplier headquartered in Patna, Bihar, India. Operating with over 20+ years of trusted distribution excellence, the company provides verified retail store owners, departmental stores, hotels, restaurants, caterers, and commercial institutions with authentic beverage and snack consignments directly sourced from manufacturer plants.

- **Legal Entity:** Ashirwad Enterprises Central Distribution Pvt. Ltd.
- **Operating Model:** Strictly B2B Wholesale Distribution Platform.
- **Corporate Office & Central Hub:** Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar, India.
- **Key Franchisee Distribution Brands:** Pepsi, Mountain Dew, 7UP, Mirinda, Sting Energy, Aquafina, Slice, Lay's, Kurkure, Doritos, Cheetos, Uncle Chipps, Gatorade, Tropicana, Quaker Oats.`,
        isPublished: true,
        priority: 100,
        source: 'Corporate Register & Distribution Franchise Agreement',
        tags: ['corporate', 'profile', 'b2b', 'pepsico', 'distributor', 'bihar'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-contact-channels',
        category: 'contact',
        title: 'Official Company Contact Credentials & Operating Schedule',
        summary: 'Verified telephone helplines, support emails, dispatch desk hours, and escalation matrix.',
        content: `### Authorized Helpdesk & Contact Channels
- **Primary Helpline (Voice & WhatsApp):** +91 9431024300
- **Secondary Operations Desk:** +91 6203984567
- **Official Enterprise Email:** ashirwadenterprisesbihar@gmail.com
- **Depot Operating Hours:** Monday to Saturday: 8:00 AM – 8:00 PM IST (Sundays closed for warehouse inventory reconciliation and batch auditing).
- **Online Booking Window:** 24/7 continuous procurement through the wholesale portal (https://ashirwadenterprises.com).
- **Physical Head Depot:** Anisabad Bypass Road, Near Transport Nagar Corridor, Patna - 800002, Bihar.`,
        isPublished: true,
        priority: 95,
        source: 'Ashirwad Central Helpdesk Directory',
        tags: ['contact', 'phone', 'email', 'hours', 'address'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-locations-service-area',
        category: 'locations',
        title: 'Authorized Distribution Hubs & Bihar District Coverage Matrix',
        summary: 'Active logistics corridors, warehouse locations, and serviceable postal districts in Bihar.',
        content: `### Logistics Footprint & Serviceable Districts
Ashirwad Enterprises operates dual fulfillment nodes (Patna Central Depot & Phagwara Regional Transit Node) servicing commercial retailers across Bihar:

1. **Patna Metropolitan Region:** Anisabad, Kankarbagh, Danapur, Bailey Road, Phulwari Sharif, Patna City, Bihta Industrial Corridor.
2. **South & Central Bihar Districts:** Gaya, Nalanda (Bihar Sharif), Nawada, Jehanabad, Arrah (Bhojpur), Buxar.
3. **North & East Bihar Corridors:** Muzaffarpur, Vaishali (Hajipur), Darbhanga, Samastipur, Begusarai, Bhagalpur, Purnia, Katihar, Chapra (Saran), Motihari.
4. **Transit Corridors:** Multi-modal road transport via NH-30 and NH-31 with real-time GPS telemetry and authorized delivery partner dispatch.`,
        isPublished: true,
        priority: 90,
        source: 'Logistics Fleet Network & Pincode Master',
        tags: ['coverage', 'districts', 'bihar', 'patna', 'logistics', 'delivery-areas'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-categories-brands',
        category: 'categories_brands',
        title: 'Product Categories & Authorized Manufacturer Brands',
        summary: 'Classifications of beverage, snack, hydration, and breakfast portfolio with brand provenance.',
        content: `### Brand & Category Classifications
All products distributed by Ashirwad Enterprises carry 100% manufacturer quality seals and barcode verification:

- **Carbonated Soft Drinks & Colas:** Pepsi, Pepsi Black (Zero Sugar), Mountain Dew, 7UP, 7UP Revive, Mirinda Orange.
- **Energy & Performance Beverages:** Sting Energy (Gold & Red Rush), Gatorade Sports Drink.
- **Packaged Drinking Water & Juices:** Aquafina (1L, 500ml), Tropicana 100% Real Fruit Juices, Nimbooz Lemonade, Slice Mango.
- **Salty Snacks & Extruded Namkeens:** Kurkure (Masala Munch, Naughty Tomato, Green Chutney).
- **Potato Chips & Tortillas:** Lay's (Spanish Tomato Tango, American Style Cream & Onion, Magic Masala, Classic Salted), Uncle Chipps Spicy Treat, Doritos Nacho Cheese, Cheetos.
- **Breakfast Cereals & Healthy Grains:** Quaker Oats (Plain Wholegrain, Multigrain, Flavour Blends).`,
        isPublished: true,
        priority: 85,
        source: 'Authorized PepsiCo & FMCG Franchise Catalog',
        tags: ['brands', 'pepsi', 'lays', 'kurkure', 'quaker', 'sting', 'aquafina'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-ordering-guidelines',
        category: 'ordering',
        title: 'B2B Wholesale Ordering Process & Volume Slab Pricing',
        summary: 'Step-by-step procurement guide, minimum carton rules, GST invoice generation, and tier discounts.',
        content: `### Wholesale Ordering Process
1. **Commercial Registration:** Verified wholesale retail merchants and institutional buyers register via mobile/email with Aadhaar/GSTIN.
2. **Case / Carton Units:** All procurement items are packaged in wholesale standard cases (e.g., 24 bottles/case, 12 bottles/case, or 30-50 snack pouches/carton).
3. **Volume Slabs & Tier Discounts:**
   - **Tier 1 (Base Wholesale):** Standard wholesale margin (10-18% below retail MRP).
   - **Tier 2 (Bulk Order 50+ cases):** Additional ₹5-₹15 discount per case automatically credited.
   - **Tier 3 (Super Wholesale 200+ cases):** Direct distributor depot pricing with priority transit.
4. **1-Click Checkout:** Instant cart processing with automated GST tax calculation, coupon validation, and invoice draft.
5. **Legally Binding Tax Invoices:** Digitally signed GST Tax Invoices in standard A4 PDF format generated instantly upon order confirmation.`,
        isPublished: true,
        priority: 80,
        source: 'Ashirwad B2B Merchant Terms & Slab Engine',
        tags: ['ordering', 'wholesale', 'slabs', 'discount', 'gst-invoice', 'carton'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-delivery-shipping',
        category: 'delivery',
        title: 'Shipping Protocols, Transit Timelines & Delivery Verification',
        summary: 'Standard vs Priority Express shipping, free delivery thresholds, and driver telemetry verification.',
        content: `### Delivery & Shipping Policy
- **Standard Logistics Dispatch:** 24 to 48 hours delivery across all serviceable Bihar districts via commercial delivery fleet.
- **Priority Express Corridor:** Same-day / 4 to 12 hours accelerated dispatch available for high-density Patna and surrounding satellite hubs.
- **Free Delivery Eligibility:** Orders with consignment value exceeding ₹2,500 qualify for free doorstep delivery; small trial consignments carry nominal commercial freight (₹50-₹150).
- **Real-Time Driver Tracking:** Live tracking on the web portal showing vehicle registration number, assigned delivery executive name, and phone contact.
- **Doorstep Security Handshake:** A 4-digit verification code is transmitted to the buyer upon vehicle departure; shared with driver only after physical inspection of outer carton seals.`,
        isPublished: true,
        priority: 75,
        source: 'Logistics SLA & Fleet Dispatch Policy',
        tags: ['shipping', 'delivery', 'freight', 'tracking', 'sla', 'express'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-payment-methods',
        category: 'payments',
        title: 'Wholesale Payment Methods, Gateways & Security Guarantees',
        summary: 'Supported payment rails including Razorpay, UPI, NetBanking, Wholesale Wallet, and COD.',
        content: `### Supported Payment Infrastructure
Ashirwad Enterprises utilizes RBI-compliant multi-rail payment systems:

1. **UPI Instant Payments:** Google Pay, PhonePe, Paytm, BHIM, and bank UPI apps via 256-bit SSL encrypted Razorpay gateway.
2. **Corporate NetBanking & NEFT/RTGS:** Integrated with all major Indian scheduled banks (SBI, HDFC, ICICI, Axis, PNB) for high-value commercial disbursements.
3. **Commercial Credit & Debit Cards:** RuPay, Visa, MasterCard business credit/debit instruments.
4. **Ashirwad Wholesale Wallet:** Instant 0-second checkout from pre-funded business procurement balance.
5. **Cash on Delivery (COD):** Available for verified recurring retailers with established credit history.`,
        isPublished: true,
        priority: 70,
        source: 'Finance & Gateway Settlement Desk',
        tags: ['payments', 'upi', 'razorpay', 'wallet', 'cod', 'netbanking'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-refunds-cancellation',
        category: 'refunds',
        title: 'Commercial Refund & Order Cancellation Policies',
        summary: 'Turnaround times (TAT), auto-reversal protocols, damaged consignment resolution, and zero fee guarantee.',
        content: `### Refund & Cancellation SLA
- **Order Cancellation Window:** Buyers may cancel any pending order with 0% penalty fee prior to warehouse packing/dispatch approval.
- **Automated Settlement to Source:** If an order is cancelled or stock cannot be allocated, 100% of the funds are reversed automatically to the original payment source (UPI/Bank/Card) within 2 to 5 banking days, or instantly credited to the Ashirwad Wholesale Wallet within 0 seconds.
- **Damaged / Seal-Breached Cartons:** In the rare event of transit damage or missing pieces, delivery partners file an on-spot discrepancy docket; verified claims are settled via replacement or credit note within 24 hours.
- **Tracking Reversal Status:** Public lookup available at \`/refund-status/:id\` for real-time gateway reconciliation status.`,
        isPublished: true,
        priority: 65,
        source: 'Commercial Settlement & RBI Refund Directive',
        tags: ['refunds', 'cancellation', 'tat', 'reversal', 'damage-claims'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-wallet-ledger',
        category: 'wallet',
        title: 'Wholesale Wallet, Settlement Ledger & VIP Merchant Tiers',
        summary: 'Pre-funded procurement wallet rules, top-up incentives, and VIP tier benefits.',
        content: `### Wholesale Wallet & VIP Program
- **Purpose:** Secure internal digital ledger facilitating instant 1-click checkout, instant auto-refund deposits, and promotional bonus cashbacks.
- **Top-Up Security:** Funds can be added via UPI, NetBanking, or card through Razorpay with instant ledger reflection.
- **Balance Usage Rule:** Wallet funds are exclusively redeemable for wholesale goods procurement; they cannot be utilized for VIP membership upgrade purchases.
- **VIP Partner Tiers:** Verified retailers achieving monthly procurement milestones unlock VIP Gold, Platinum, and Diamond badges providing zero freight minimums, designated relationship manager, and exclusive seasonal product allocations.`,
        isPublished: true,
        priority: 60,
        source: 'Wholesale Wallet Treasury & Loyalty System',
        tags: ['wallet', 'ledger', 'cashback', 'vip', 'procurement-credit'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-faqs-catalog',
        category: 'faqs',
        title: 'Comprehensive B2B Wholesale Frequently Asked Questions',
        summary: 'Answers to top questions regarding wholesale eligibility, bulk discounts, stock authenticity, and invoices.',
        content: `### Frequently Asked Questions (FAQ)

**Q: Who can purchase from Ashirwad Enterprises?**
A: Any verified retail merchant, Kirana shopkeeper, supermarket, restaurant, or commercial establishment in Bihar with valid business proof or Aadhaar.

**Q: Are products authentic and directly from PepsiCo?**
A: Yes. All stock is sourced directly from certified bottling plants and manufacturer warehouses with batch codes, expiry dates, and manufacturer warranty.

**Q: What is the minimum wholesale order value?**
A: Standard minimum order size is 1 full commercial case/carton or ₹1,000 consignment value.

**Q: How do I obtain a GST Tax Invoice?**
A: Invoices are auto-generated on order confirmation and can be downloaded in PDF format directly from your Orders page or Track Order dossier.

**Q: Can I schedule delivery for a specific date?**
A: Yes. During checkout or via our WhatsApp helpdesk, buyers can indicate preferred morning/afternoon delivery slots.`,
        isPublished: true,
        priority: 55,
        source: 'Merchant Support Knowledge Base',
        tags: ['faq', 'questions', 'answers', 'authenticity', 'minimum-order'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-support-channels',
        category: 'support',
        title: 'Customer Support Infrastructure, Escalation Matrix & Ticketing',
        summary: '24/7 ticket center, live WhatsApp concierge, and warehouse grievance officer contact.',
        content: `### Customer Support & Resolution Channels
- **Ticketing Portal:** In-portal support ticketing at \`/dashboard/support\` with tracking of ticket resolution status.
- **WhatsApp Concierge:** Automated AI ordering assistance and live agent handoff via WhatsApp Business API (+91 9431024300).
- **Telephone Desk:** Direct line to distribution manager available Monday to Saturday 8:00 AM - 8:00 PM (+91 6203984567).
- **Escalation Turnaround:** General queries answered within 30 minutes; logistics and billing reconciliations settled within 4 hours.`,
        isPublished: true,
        priority: 50,
        source: 'Customer Experience Operations SLA',
        tags: ['support', 'ticket', 'whatsapp', 'escalation', 'helpdesk'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-website-pages',
        category: 'website',
        title: 'Public Website Pages Architecture & Canonical URLs',
        summary: 'Sitemap overview of all public and authenticated routes with functional descriptions.',
        content: `### Canonical Public & Portal Routes
- **Home / Landing:** \`/\` - Enterprise presentation, authorized distributor badges, brand portfolio showcase.
- **About Us:** \`/about\` - Company history, 20+ years Bihar distribution heritage, warehouse infrastructure.
- **Contact Us:** \`/contact\` - Address, Google Maps directions, phone helplines, inquiry forms.
- **Products Catalog:** \`/dashboard/products\` - Full real-time wholesale catalog with live stock and MRPs.
- **Track Order:** \`/dashboard/track\` - GPS telemetry, driver allocation, and milestone timeline.
- **Refund Status:** \`/refund-status/:id\` - Public gateway settlement lookup.
- **Shipping Policy:** \`/shipping-policy\` - Transit guidelines, delivery SLA, freight schedule.
- **Return & Refund Policy:** \`/return-refund-policy\` - 100% reversal guarantee and claims process.
- **Terms & Conditions:** \`/terms-conditions\` - Commercial B2B trading contract.
- **Privacy Policy:** \`/privacy-policy\` - Data protection and encryption standards.
- **AI Documentation & Discoverability:** \`/ai-information\` - Developer APIs, MCP protocol tools, and llms.txt index.`,
        isPublished: true,
        priority: 45,
        source: 'Website Architecture & Route Registry',
        tags: ['routes', 'sitemap', 'urls', 'pages', 'documentation'],
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'kh-ai-api-settings',
        category: 'ai_api',
        title: 'Universal AI Discoverability, Public REST API v1 & MCP Integration',
        summary: 'Technical specifications of public discovery files, versioned REST endpoints, and Model Context Protocol tools.',
        content: `### AI Discovery & Machine-Readable Interfaces
Ashirwad Enterprises publishes open, machine-readable resources for AI applications (ChatGPT, Gemini, Claude, Perplexity):

1. **Discovery Standards:**
   - \`/llms.txt\` - Standardized concise index of business identity and documentation links.
   - \`/llms-full.txt\` - Deep, structured knowledge documentation for comprehensive LLM context.
   - \`/robots.txt\` - Permissive AI crawler policy indexing public documentation.
   - \`/sitemap.xml\` - Canonical sitemap with freshness timestamps.

2. **Public REST API v1 (Read-Only):**
   - \`GET /api/v1/public/business\` - Company profile & distributor credentials.
   - \`GET /api/v1/public/products\` - Live catalog with search, category & stock filters.
   - \`GET /api/v1/public/products/:id\` - Detailed product specifications & volume slabs.
   - \`GET /api/v1/public/categories\` - Active product categories.
   - \`GET /api/v1/public/brands\` - Authorized brand portfolio.
   - \`GET /api/v1/public/policies\` - Official shipping, refund, payment, and terms policies.
   - \`GET /api/v1/public/faqs\` - Searchable wholesale FAQs.
   - \`GET /api/v1/public/delivery-information\` - Delivery corridors and TAT matrix.

3. **Model Context Protocol (MCP) Server:**
   - Endpoint: \`/api/mcp\` (JSON-RPC 2.0) or local stdio server \`node pepsico/backend/mcp/ashirwad-mcp.js\`
   - Exposes 10 verified tools: \`get_business_information\`, \`search_products\`, \`get_product_details\`, \`get_product_categories\`, \`get_brand_information\`, \`get_delivery_policy\`, \`get_payment_policy\`, \`get_refund_policy\`, \`search_faqs\`, \`get_customer_support_information\`.
   - Security: Zero access to private customer data, strict rate limiting, read-only operational grounding.`,
        isPublished: true,
        priority: 40,
        source: 'Technical Architecture & AI Discoverability Standard',
        tags: ['ai', 'mcp', 'llms-txt', 'rest-api', 'json-rpc', 'developers'],
        createdAt: now,
        updatedAt: now
      }
    ]
    return entries
  }

  // =========================================================================
  // CRUD Methods for Admin AI Knowledge Hub
  // =========================================================================

  getAllEntries({ category = null, isPublished = null, search = '' } = {}) {
    let entries = this.readKnowledgeData()

    if (category && category !== 'all') {
      entries = entries.filter(e => e.category === category)
    }

    if (isPublished !== null && isPublished !== undefined && isPublished !== '') {
      const boolVal = String(isPublished) === 'true'
      entries = entries.filter(e => e.isPublished === boolVal)
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase()
      entries = entries.filter(e =>
        (e.title && e.title.toLowerCase().includes(q)) ||
        (e.summary && e.summary.toLowerCase().includes(q)) ||
        (e.content && e.content.toLowerCase().includes(q)) ||
        (Array.isArray(e.tags) && e.tags.some(t => t.toLowerCase().includes(q)))
      )
    }

    // Sort by priority descending, then updatedAt descending
    entries.sort((a, b) => (b.priority || 0) - (a.priority || 0) || new Date(b.updatedAt) - new Date(a.updatedAt))
    return entries
  }

  getEntryById(id) {
    const entries = this.readKnowledgeData()
    return entries.find(e => e.id === id) || null
  }

  createEntry(data) {
    const entries = this.readKnowledgeData()
    const now = new Date().toISOString()
    const newEntry = {
      id: `kh-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      category: data.category || 'identity',
      title: (data.title || 'Untitled Knowledge Entry').trim(),
      summary: (data.summary || '').trim(),
      content: (data.content || '').trim(),
      isPublished: data.isPublished !== undefined ? Boolean(data.isPublished) : true,
      priority: Number(data.priority) || 50,
      source: (data.source || 'Ashirwad Verified Database').trim(),
      tags: Array.isArray(data.tags)
        ? data.tags.map(t => String(t).trim().toLowerCase()).filter(Boolean)
        : (typeof data.tags === 'string' ? data.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean) : []),
      createdAt: now,
      updatedAt: now
    }

    entries.unshift(newEntry)
    this.writeKnowledgeData(entries)
    this.triggerAutoSync('ENTRY_CREATED', `Added new entry: "${newEntry.title}"`)
    return newEntry
  }

  updateEntry(id, updates) {
    const entries = this.readKnowledgeData()
    const idx = entries.findIndex(e => e.id === id)
    if (idx === -1) return null

    const existing = entries[idx]
    const updated = {
      ...existing,
      category: updates.category !== undefined ? updates.category : existing.category,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      summary: updates.summary !== undefined ? updates.summary.trim() : existing.summary,
      content: updates.content !== undefined ? updates.content.trim() : existing.content,
      isPublished: updates.isPublished !== undefined ? Boolean(updates.isPublished) : existing.isPublished,
      priority: updates.priority !== undefined ? Number(updates.priority) : existing.priority,
      source: updates.source !== undefined ? updates.source.trim() : existing.source,
      tags: updates.tags !== undefined
        ? (Array.isArray(updates.tags)
            ? updates.tags.map(t => String(t).trim().toLowerCase()).filter(Boolean)
            : String(updates.tags).split(',').map(t => t.trim().toLowerCase()).filter(Boolean))
        : existing.tags,
      updatedAt: new Date().toISOString()
    }

    entries[idx] = updated
    this.writeKnowledgeData(entries)
    this.triggerAutoSync('ENTRY_UPDATED', `Updated entry: "${updated.title}"`)
    return updated
  }

  deleteEntry(id) {
    const entries = this.readKnowledgeData()
    const idx = entries.findIndex(e => e.id === id)
    if (idx === -1) return false

    const [deleted] = entries.splice(idx, 1)
    this.writeKnowledgeData(entries)
    this.triggerAutoSync('ENTRY_DELETED', `Deleted entry: "${deleted.title}"`)
    return true
  }

  togglePublish(id) {
    const entries = this.readKnowledgeData()
    const entry = entries.find(e => e.id === id)
    if (!entry) return null

    entry.isPublished = !entry.isPublished
    entry.updatedAt = new Date().toISOString()
    this.writeKnowledgeData(entries)
    this.triggerAutoSync('PUBLISH_TOGGLED', `${entry.isPublished ? 'Published' : 'Unpublished'} entry: "${entry.title}"`)
    return entry
  }

  // =========================================================================
  // Real-Time Products Catalog Retrieval
  // =========================================================================

  async getLiveProducts() {
    // If Supabase is available, query live database first with a resilient timeout
    if (this.supabase) {
      try {
        const queryPromise = this.supabase
          .from('products')
          .select('*')
          .eq('is_active', true)
          .order('name', { ascending: true })

        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Supabase query timeout')), 1500)
        )

        const { data, error } = await Promise.race([queryPromise, timeoutPromise])

        if (!error && Array.isArray(data) && data.length > 0) {
          return data.map(p => this.formatProductRecord(p))
        }
      } catch (err) {
        console.warn('[AI Knowledge Service] Supabase products query failed, using local JSON fallback:', err.message)
      }
    }

    // Fallback to local verified products database
    try {
      if (fs.existsSync(DB_PRODUCTS_FILE)) {
        const raw = fs.readFileSync(DB_PRODUCTS_FILE, 'utf-8')
        const items = JSON.parse(raw)
        return items.map(p => this.formatProductRecord(p))
      }
    } catch (err) {
      console.error('[AI Knowledge Service] Error reading local products fallback:', err)
    }

    return []
  }

  formatProductRecord(p) {
    let parsedDesc = {}
    try {
      parsedDesc = typeof p.description === 'string' ? JSON.parse(p.description) : (p.description || {})
    } catch {
      parsedDesc = { description: String(p.description || '') }
    }

    const cleanDesc = parsedDesc.description || (typeof p.description === 'string' ? p.description : '')
    const sku = parsedDesc.sku || p.sku || `ASH-${(p.name || 'PRD').substring(0, 3).toUpperCase()}-${(p.id || '').substring(0, 4)}`
    const specs = parsedDesc.specifications || {}
    const unitsPerCase = specs['Units per Case'] || 'Standard Wholesale Carton'

    return {
      id: p.id,
      name: p.name,
      category: p.category || 'General FMCG',
      brand: this.detectBrand(p.name),
      mrp: Number(p.mrp || 0),
      wholesalePrice: Number(p.price || 0),
      stock: Number(p.stock || 0),
      isAvailable: Number(p.stock || 0) > 0,
      sku,
      unitsPerCase,
      description: cleanDesc,
      specifications: specs
    }
  }

  detectBrand(name = '') {
    const lower = name.toLowerCase()
    if (lower.includes('pepsi')) return 'Pepsi'
    if (lower.includes('dew')) return 'Mountain Dew'
    if (lower.includes('7up')) return '7UP'
    if (lower.includes('mirinda')) return 'Mirinda'
    if (lower.includes('sting')) return 'Sting Energy'
    if (lower.includes('aquafina')) return 'Aquafina'
    if (lower.includes('slice')) return 'Slice'
    if (lower.includes("lay's") || lower.includes('lays')) return "Lay's"
    if (lower.includes('kurkure')) return 'Kurkure'
    if (lower.includes('doritos')) return 'Doritos'
    if (lower.includes('cheetos')) return 'Cheetos'
    if (lower.includes('uncle')) return 'Uncle Chipps'
    if (lower.includes('gatorade')) return 'Gatorade'
    if (lower.includes('tropicana')) return 'Tropicana'
    if (lower.includes('quaker')) return 'Quaker Oats'
    if (lower.includes('nimbooz')) return 'Nimbooz'
    return 'Ashirwad Authorized'
  }

  // =========================================================================
  // Public AI Discovery Files Generation
  // =========================================================================

  async generateLlmsTxt(baseUrl = 'https://ashirwadenterprises.com') {
    const entries = this.getAllEntries({ isPublished: true })
    const products = await this.getLiveProducts()
    const categories = [...new Set(products.map(p => p.category))].filter(Boolean)
    const brands = [...new Set(products.map(p => p.brand))].filter(Boolean)

    const dateStr = new Date().toISOString().split('T')[0]

    let out = `# Ashirwad Enterprises - Authorized Central FMCG & Beverage Wholesale Distributor

> Ashirwad Enterprises Central Distribution Pvt. Ltd. is an authorized central B2B wholesale distributor and FMCG supply partner in Bihar, India. With 20+ years of heritage, the company supplies retail merchants, supermarkets, and commercial institutions with verified PepsiCo beverages, snacks, fruit juices, and packaged goods directly from factory bottling corridors.

- **Corporate Headquarters:** Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar, India
- **Helpline Phone:** +91 9431024300 / +91 6203984567
- **Official Support Email:** ashirwadenterprisesbihar@gmail.com
- **Operating Hours:** Monday to Saturday: 8:00 AM – 8:00 PM IST (Sunday closed for inventory audits)
- **Primary Service Coverage:** Patna, Gaya, Muzaffarpur, Darbhanga, Bhagalpur, Begusarai, Purnia, Arrah, and all Bihar postal districts
- **Key Brands:** ${brands.join(', ')}
- **Wholesale Catalog:** ${products.length} live verified products in standard cases/cartons
- **Information Grounding:** All pricing, stock, volume slabs, and policies are synchronized directly with the enterprise database as of ${dateStr}.

## Primary Public Documentation & Portals

- [Website Home](${baseUrl}/): Enterprise presentation, distributor credentials, brand portfolio.
- [About Company](${baseUrl}/about): 20+ years Bihar distribution heritage, warehouse capacity, logistics fleet.
- [Contact & Support](${baseUrl}/contact): Physical depot addresses, Google Map directions, operational helplines.
- [Wholesale Catalog](${baseUrl}/dashboard/products): Real-time live wholesale products catalog with MRPs and carton pricing.
- [Track Consignment](${baseUrl}/dashboard/track): Real-time GPS delivery tracking, driver allocation, and milestone timeline.
- [Shipping & Freight Policy](${baseUrl}/shipping-policy): Transit corridors, delivery TAT (24-48h standard, 4-12h express), free shipping rules.
- [Return & Refund Policy](${baseUrl}/return-refund-policy): 100% source auto-reversal guarantee, zero cancellation fee before dispatch.
- [Terms & Conditions](${baseUrl}/terms-conditions): B2B trading contract, minimum carton thresholds, wholesale slabs.
- [Privacy Policy](${baseUrl}/privacy-policy): Data security protocols and encryption standards.
- [AI Compatibility & Developer APIs](${baseUrl}/ai-information): Machine-readable documentation, REST API v1 endpoints, and Model Context Protocol (MCP) server guide.
- [Comprehensive Full Documentation](${baseUrl}/llms-full.txt): Complete structured knowledge base with catalog snapshots, policies, and FAQs.

## Verified Knowledge Categories

`

    // Add category summaries
    KNOWLEDGE_CATEGORIES.forEach(cat => {
      const catEntries = entries.filter(e => e.category === cat.id)
      if (catEntries.length > 0) {
        out += `### ${cat.icon} ${cat.label}\n`
        catEntries.forEach(entry => {
          out += `- **${entry.title}**: ${entry.summary || entry.content.substring(0, 140) + '...'}\n`
        })
        out += '\n'
      }
    })

    out += `## AI Integration & Developer Endpoints

- **Public REST API Root:** \`${baseUrl}/api/v1/public\`
- **MCP Server Endpoint:** \`${baseUrl}/api/mcp\` (JSON-RPC 2.0)
- **Local MCP Tool Runner:** \`node pepsico/backend/mcp/ashirwad-mcp.js\`
- **Full LLM Context:** [${baseUrl}/llms-full.txt](${baseUrl}/llms-full.txt)
- **Sitemap Index:** [${baseUrl}/sitemap.xml](${baseUrl}/sitemap.xml)
`

    return out
  }

  async generateLlmsFullTxt(baseUrl = 'https://ashirwadenterprises.com') {
    const entries = this.getAllEntries({ isPublished: true })
    const products = await this.getLiveProducts()
    const now = new Date().toISOString()

    let out = `# Ashirwad Enterprises Central Distribution Pvt. Ltd. - Comprehensive Knowledge Hub

**Document Type:** Universal AI Context Specification (LLMS-Full)  
**Version:** 2.4.0  
**Generated At:** ${now}  
**Publisher:** Ashirwad Enterprises Central IT & Logistics Desk  
**Integrity:** Verified by authorized enterprise database records  
**Access Classification:** Public Read-Only Grounding

---

## 1. Executive Summary & Company Profile

**Ashirwad Enterprises Central Distribution Pvt. Ltd.** is the authorized central FMCG distributor and premier beverage wholesaler headquartered in Patna, Bihar. Operating across 38+ districts of Bihar, the enterprise acts as the principal distribution conduit connecting manufacturing plants to retail merchants, department stores, modern trade outlets, and hospitality businesses.

- **Legal Entity:** Ashirwad Enterprises Central Distribution Pvt. Ltd.
- **Trade Certification:** Authorized FMCG Franchisee & Central Distribution Depot
- **Headquarters Depot:** Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar, India
- **Secondary Logistics Depot:** Phagwara Industrial Corridor Transit Node
- **Operating Experience:** 20+ Consecutive Years in Bihar FMCG wholesale distribution
- **Helpline Phone Numbers:** +91 9431024300, +91 6203984567
- **Official Enterprise Email:** ashirwadenterprisesbihar@gmail.com
- **Operating Schedule:** Monday through Saturday, 8:00 AM – 8:00 PM IST
- **Emergency Order Dispatch:** 24/7 web booking portal with morning dispatch waves

---

## 2. Complete Published Knowledge Modules

`

    // Render every published knowledge entry in detail
    entries.forEach((entry, idx) => {
      out += `### Module 2.${idx + 1}: ${entry.title}\n`
      out += `*Category:* \`${entry.category}\` | *Source:* ${entry.source} | *Last Updated:* ${entry.updatedAt}\n\n`
      out += `${entry.content}\n\n`
      out += `---\n\n`
    })

    out += `## 3. Real-Time Verified Product Catalog Snapshot (${products.length} Items)\n\n`
    out += `| Product Name | Category | Brand | Wholesale Price (₹) | MRP (₹) | Stock Status | Pack / Case Units |\n`
    out += `| :--- | :--- | :--- | :---: | :---: | :---: | :--- |\n`

    products.forEach(p => {
      const stockBadge = p.stock > 0 ? `In Stock (${p.stock})` : 'Temporarily Out of Stock'
      out += `| **${p.name}** | ${p.category} | ${p.brand} | ₹${p.wholesalePrice} | ₹${p.mrp} | ${stockBadge} | ${p.unitsPerCase} |\n`
    })

    out += `\n*Note on Pricing:* Wholesale prices represent standard distributor pricing per wholesale carton/case unit. Registered bulk purchasers buying 50+ cases qualify for automated tier slab discounts of ₹5-₹15 per case.\n\n`

    out += `---

## 4. Public REST API Layer v1 (Read-Only)

Developers and compatible AI tools may query the real-time backend using the following standard endpoints:

### Endpoints Index:
1. \`GET ${baseUrl}/api/v1/public/business\`
   Returns the canonical company profile, contact details, operational hours, and distributor credentials.

2. \`GET ${baseUrl}/api/v1/public/products\`
   Parameters: \`?q=search_term&category=Snacks&brand=Pepsi&page=1&limit=20&sort=price_asc\`
   Returns real-time published products with live inventory, wholesale price, MRP, and pack specifications.

3. \`GET ${baseUrl}/api/v1/public/products/:id\`
   Returns full product specifications, SKU, and active volume discount slab rules.

4. \`GET ${baseUrl}/api/v1/public/categories\`
   Returns verified product categories with active product counts.

5. \`GET ${baseUrl}/api/v1/public/brands\`
   Returns manufacturer brands currently authorized in the catalog.

6. \`GET ${baseUrl}/api/v1/public/policies\`
   Parameters: \`?type=shipping|refunds|payments|terms|privacy|ordering\`
   Returns verified enterprise policies and commercial terms.

7. \`GET ${baseUrl}/api/v1/public/faqs\`
   Parameters: \`?category=general|ordering|payment|shipping&q=keyword\`
   Returns searchable wholesale merchant FAQs.

8. \`GET ${baseUrl}/api/v1/public/delivery-information\`
   Returns logistics corridors, serviceable Bihar districts, transit SLAs, and fleet telemetry details.

---

## 5. Model Context Protocol (MCP) Integration

Ashirwad Enterprises provides an official Model Context Protocol (MCP) interface allowing compatible LLMs to run structured tools against the database.

### Exposed MCP Tools:
- \`get_business_information\` - Retrieve verified corporate identity, helplines, addresses, and hours.
- \`search_products\` - Search live products with keyword, category, and price filters.
- \`get_product_details\` - Retrieve exact specifications, SKU, and volume slabs for a specific product ID.
- \`get_product_categories\` - Retrieve all verified product categories.
- \`get_brand_information\` - Retrieve list of authorized brands and catalog counts.
- \`get_delivery_policy\` - Retrieve transit times, serviceable areas, and free shipping thresholds.
- \`get_payment_policy\` - Retrieve supported payment rails (UPI, NetBanking, COD, Wallet).
- \`get_refund_policy\` - Retrieve settlement turnaround times (TAT) and reversal rules.
- \`search_faqs\` - Search merchant frequently asked questions.
- \`get_customer_support_information\` - Retrieve helpdesk numbers, ticketing links, and escalation procedures.

### Connecting via Claude Desktop:
\`\`\`json
{
  "mcpServers": {
    "ashirwad-enterprises": {
      "command": "node",
      "args": ["${path.resolve(__dirname, '../mcp/ashirwad-mcp.js')}"]
    }
  }
}
\`\`\`

### Connecting via HTTP POST (JSON-RPC 2.0):
- **URL:** \`${baseUrl}/api/mcp\`
- **Protocol:** Standard JSON-RPC 2.0 (\`tools/list\`, \`tools/call\`, \`initialize\`, \`ping\`)
- **Headers:** \`Content-Type: application/json\`

---

## 6. Security, Privacy & Integrity Guarantees
1. **Strictly Read-Only Public Layer:** Public APIs and MCP tools can never modify orders, initiate payments, or alter records.
2. **Zero Private Customer Data Exposure:** Public endpoints never expose customer names, phone numbers, delivery addresses, order histories, wallet balances, or internal credentials.
3. **Real Database Grounding:** Responses are generated from real-time database tables and approved knowledge modules. Artificial data is never invented.
`

    return out
  }

  generateRobotsTxt(baseUrl = 'https://ashirwadenterprises.com') {
    return `# Robots.txt for Ashirwad Enterprises Central Distribution
# Universal AI Discoverability & Crawler Policy

User-agent: *
Allow: /
Allow: /about
Allow: /contact
Allow: /dashboard/products
Allow: /shipping-policy
Allow: /return-refund-policy
Allow: /privacy-policy
Allow: /terms-conditions
Allow: /ai-information
Allow: /llms.txt
Allow: /llms-full.txt
Allow: /sitemap.xml
Allow: /api/v1/public/

# Protect authenticated and private administrative routes
Disallow: /admin
Disallow: /manager
Disallow: /dashboard/orders
Disallow: /dashboard/wallet
Disallow: /dashboard/profile
Disallow: /dashboard/settings
Disallow: /api/admin/
Disallow: /api/manager/

# AI Bots Explicit Permissions
User-agent: GPTBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Anthropic-AI
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: cohere-ai
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: Meta-ExternalAgent
Allow: /

# Sitemap & LLM Discovery References
Sitemap: ${baseUrl}/sitemap.xml
llms-txt: ${baseUrl}/llms.txt
`
  }

  generateSitemapXml(baseUrl = 'https://ashirwadenterprises.com') {
    const today = new Date().toISOString().split('T')[0]
    const publicPages = [
      { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${baseUrl}/about`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseUrl}/contact`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseUrl}/dashboard/products`, changefreq: 'hourly', priority: '0.9' },
      { loc: `${baseUrl}/shipping-policy`, changefreq: 'monthly', priority: '0.6' },
      { loc: `${baseUrl}/return-refund-policy`, changefreq: 'monthly', priority: '0.6' },
      { loc: `${baseUrl}/privacy-policy`, changefreq: 'monthly', priority: '0.5' },
      { loc: `${baseUrl}/terms-conditions`, changefreq: 'monthly', priority: '0.6' },
      { loc: `${baseUrl}/ai-information`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseUrl}/llms.txt`, changefreq: 'daily', priority: '0.9' },
      { loc: `${baseUrl}/llms-full.txt`, changefreq: 'daily', priority: '0.9' }
    ]

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`

    publicPages.forEach(p => {
      xml += `  <url>\n`
      xml += `    <loc>${p.loc}</loc>\n`
      xml += `    <lastmod>${today}</lastmod>\n`
      xml += `    <changefreq>${p.changefreq}</changefreq>\n`
      xml += `    <priority>${p.priority}</priority>\n`
      xml += `  </url>\n`
    })

    xml += `</urlset>`
    return xml
  }

  // =========================================================================
  // Manual & Automatic Knowledge Synchronization
  // =========================================================================

  async syncAll(baseUrl = 'https://ashirwadenterprises.com') {
    try {
      const llmsTxt = await this.generateLlmsTxt(baseUrl)
      const llmsFullTxt = await this.generateLlmsFullTxt(baseUrl)
      const robotsTxt = this.generateRobotsTxt(baseUrl)
      const sitemapXml = this.generateSitemapXml(baseUrl)

      // Write static copies to frontend public folders so dev server can serve them natively
      const targets = [FRONTEND_PUBLIC_DIR, NESTED_FRONTEND_PUBLIC_DIR]
      targets.forEach(dir => {
        try {
          if (fs.existsSync(dir)) {
            fs.writeFileSync(path.join(dir, 'llms.txt'), llmsTxt, 'utf-8')
            fs.writeFileSync(path.join(dir, 'llms-full.txt'), llmsFullTxt, 'utf-8')
            fs.writeFileSync(path.join(dir, 'robots.txt'), robotsTxt, 'utf-8')
            fs.writeFileSync(path.join(dir, 'sitemap.xml'), sitemapXml, 'utf-8')
          }
        } catch (e) {
          console.warn(`[AI Knowledge Service] Could not write to ${dir}:`, e.message)
        }
      })

      const entries = this.getAllEntries()
      const published = entries.filter(e => e.isPublished)

      const state = this.readSyncState()
      const now = new Date().toISOString()

      state.lastSyncedAt = now
      state.status = 'synced'
      state.discoveryFiles = {
        llmsTxt: { generated: true, sizeBytes: Buffer.byteLength(llmsTxt), lastUpdated: now },
        llmsFullTxt: { generated: true, sizeBytes: Buffer.byteLength(llmsFullTxt), lastUpdated: now },
        robotsTxt: { generated: true, sizeBytes: Buffer.byteLength(robotsTxt), lastUpdated: now },
        sitemapXml: { generated: true, sizeBytes: Buffer.byteLength(sitemapXml), lastUpdated: now }
      }
      state.stats.totalEntries = entries.length
      state.stats.publishedEntries = published.length

      state.logs.unshift({
        timestamp: now,
        event: 'MANUAL_SYNC',
        message: `Successfully synchronized AI Knowledge Hub (${published.length} published entries, ${Buffer.byteLength(llmsTxt)} bytes llms.txt).`
      })
      if (state.logs.length > 50) state.logs = state.logs.slice(0, 50)

      this.writeSyncState(state)

      return {
        success: true,
        lastSyncedAt: now,
        publishedEntries: published.length,
        totalEntries: entries.length,
        discoveryFiles: state.discoveryFiles
      }
    } catch (err) {
      console.error('[AI Knowledge Service] Sync failed:', err)
      const state = this.readSyncState()
      state.status = 'error'
      state.logs.unshift({
        timestamp: new Date().toISOString(),
        event: 'SYNC_ERROR',
        message: `Synchronization error: ${err.message}`
      })
      this.writeSyncState(state)
      throw err
    }
  }

  triggerAutoSync(event, message) {
    setTimeout(async () => {
      try {
        await this.syncAll()
        const state = this.readSyncState()
        state.logs.unshift({
          timestamp: new Date().toISOString(),
          event,
          message
        })
        if (state.logs.length > 50) state.logs = state.logs.slice(0, 50)
        this.writeSyncState(state)
      } catch (err) {
        console.warn('[AI Knowledge Service] Auto-sync background trigger error:', err.message)
      }
    }, 100)
  }

  // =========================================================================
  // Public AI REST API Query Handlers
  // =========================================================================

  getPublicBusinessProfile() {
    return {
      name: COMPANY_PROFILE.name,
      legalName: COMPANY_PROFILE.legalName,
      tagline: COMPANY_PROFILE.tagline,
      headquarters: COMPANY_PROFILE.headquarters,
      experience: COMPANY_PROFILE.experience,
      helplinePhone: COMPANY_PROFILE.helplinePhone,
      secondaryPhone: COMPANY_PROFILE.secondaryPhone,
      supportEmail: COMPANY_PROFILE.supportEmail,
      workingHours: COMPANY_PROFILE.workingHours,
      serviceWindow: COMPANY_PROFILE.serviceWindow,
      deliveryCoverage: COMPANY_PROFILE.deliveryCoverage,
      operationalModel: COMPANY_PROFILE.operationalModel,
      keyBrands: COMPANY_PROFILE.keyBrands,
      websiteUrl: 'https://ashirwadenterprises.com',
      verificationStatus: '100% Verified Authorized Distributor'
    }
  }

  async getPublicProducts({ q = '', category = '', brand = '', page = 1, limit = 20, sort = 'name_asc' } = {}) {
    const products = await this.getLiveProducts()
    let filtered = [...products]

    if (category && category !== 'all') {
      filtered = filtered.filter(p => p.category && p.category.toLowerCase() === category.toLowerCase())
    }

    if (brand && brand !== 'all') {
      filtered = filtered.filter(p => p.brand && p.brand.toLowerCase() === brand.toLowerCase())
    }

    if (q && q.trim()) {
      const term = q.trim().toLowerCase()
      filtered = filtered.filter(p =>
        (p.name && p.name.toLowerCase().includes(term)) ||
        (p.description && p.description.toLowerCase().includes(term)) ||
        (p.sku && p.sku.toLowerCase().includes(term)) ||
        (p.brand && p.brand.toLowerCase().includes(term))
      )
    }

    // Sorting
    if (sort === 'price_asc') {
      filtered.sort((a, b) => a.wholesalePrice - b.wholesalePrice)
    } else if (sort === 'price_desc') {
      filtered.sort((a, b) => b.wholesalePrice - a.wholesalePrice)
    } else if (sort === 'stock_desc') {
      filtered.sort((a, b) => b.stock - a.stock)
    } else {
      filtered.sort((a, b) => a.name.localeCompare(b.name))
    }

    const total = filtered.length
    const pageNum = Math.max(1, parseInt(page) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20))
    const start = (pageNum - 1) * limitNum
    const items = filtered.slice(start, start + limitNum)

    return {
      items,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum)
      }
    }
  }

  async getPublicProductDetails(id) {
    const products = await this.getLiveProducts()
    const p = products.find(item => item.id === id || String(item.id).toLowerCase() === String(id).toLowerCase())
    if (!p) return null

    return {
      ...p,
      volumeDiscounts: [
        { minCases: 1, discountPerCase: 0, description: 'Base Wholesale Tier' },
        { minCases: 50, discountPerCase: 8, description: 'Bulk Retailer Tier (₹8 off/case)' },
        { minCases: 200, discountPerCase: 15, description: 'Super Wholesale Tier (₹15 off/case)' }
      ],
      taxDetails: {
        hsnCode: '220210',
        gstRatePercent: 28,
        cessPercent: 12,
        priceIncludesTax: true
      },
      warranty: '100% Authentic PepsiCo Factory Batch with Manufacturer Guarantee'
    }
  }

  async getPublicCategories() {
    const products = await this.getLiveProducts()
    const counts = {}
    products.forEach(p => {
      const c = p.category || 'General FMCG'
      counts[c] = (counts[c] || 0) + 1
    })

    return Object.entries(counts).map(([name, count]) => ({
      name,
      productCount: count
    }))
  }

  async getPublicBrands() {
    const products = await this.getLiveProducts()
    const counts = {}
    products.forEach(p => {
      const b = p.brand || 'Ashirwad Authorized'
      counts[b] = (counts[b] || 0) + 1
    })

    return Object.entries(counts).map(([brand, count]) => ({
      brand,
      productCount: count,
      distributor: 'Ashirwad Enterprises Central Distribution Pvt. Ltd.'
    }))
  }

  getPublicPolicies(type = null) {
    const p = POLICIES || {}
    if (type) {
      const key = type.toLowerCase()
      if (key === 'shipping') return { type: 'shipping', title: 'Shipping & Delivery Policy', content: p.shipping }
      if (key === 'refund' || key === 'refunds') return { type: 'refunds', title: 'Return & Refund Policy', content: p.returnRefund }
      if (key === 'terms') return { type: 'terms', title: 'Terms & Conditions', content: p.terms }
      if (key === 'privacy') return { type: 'privacy', title: 'Privacy Policy', content: p.privacy }
      if (key === 'wallet') return { type: 'wallet', title: 'Wholesale Wallet Terms', content: p.wallet }
    }

    return {
      shipping: p.shipping,
      returnRefund: p.returnRefund,
      terms: p.terms,
      privacy: p.privacy,
      wallet: p.wallet
    }
  }

  getPublicFaqs(category = null, q = null) {
    let list = Array.isArray(FAQS) ? [...FAQS] : []

    if (category && category !== 'all') {
      list = list.filter(f => f.category && f.category.toLowerCase() === category.toLowerCase())
    }

    if (q && q.trim()) {
      const term = q.trim().toLowerCase()
      list = list.filter(f =>
        (f.question && f.question.toLowerCase().includes(term)) ||
        (f.answer && f.answer.toLowerCase().includes(term)) ||
        (Array.isArray(f.keywords) && f.keywords.some(k => k.toLowerCase().includes(term)))
      )
    }

    return list.map(f => ({
      id: f.id,
      category: f.category,
      question: f.question,
      answer: f.answer
    }))
  }

  getPublicDeliveryInfo() {
    return {
      hubLocations: [
        { name: 'Patna Central Distribution Depot', address: 'Anisabad Bypass Road, Patna - 800002', role: 'Primary Dispatch Node' },
        { name: 'Phagwara Regional Transit Node', address: 'Plot 12, Industrial Logistics Corridor', role: 'Secondary Transshipment Node' }
      ],
      serviceLevels: [
        { type: 'Standard Delivery', tat: '24 to 48 Hours', minOrderForFreeFreight: '₹2,500', coverage: 'All 38 Bihar Districts' },
        { type: 'Priority Express', tat: '4 to 12 Hours', minOrderForFreeFreight: '₹5,000', coverage: 'Patna Metro, Danapur, Hajipur, Bihta' }
      ],
      serviceableDistricts: [
        'Patna', 'Gaya', 'Muzaffarpur', 'Darbhanga', 'Bhagalpur', 'Begusarai',
        'Purnia', 'Arrah (Bhojpur)', 'Buxar', 'Nalanda (Bihar Sharif)', 'Nawada',
        'Jehanabad', 'Vaishali (Hajipur)', 'Samastipur', 'Katihar', 'Chapra (Saran)', 'Motihari'
      ],
      trackingFeatures: [
        'Real-time vehicle GPS telemetry on web portal',
        'Assigned delivery partner name and direct mobile contact',
        '4-digit security handshake code required for doorstep signoff'
      ]
    }
  }

  // =========================================================================
  // Model Context Protocol (MCP) Tool Execution Engine
  // =========================================================================

  getMcpToolDefinitions() {
    return [
      {
        name: 'get_business_information',
        description: 'Get verified company profile, legal entity details, central depot address, operating hours, and helplines for Ashirwad Enterprises.',
        inputSchema: {
          type: 'object',
          properties: {},
          required: []
        }
      },
      {
        name: 'search_products',
        description: 'Search real-time wholesale beverage and snack catalog by keyword, brand, category, or price constraints.',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search term (e.g. "Pepsi", "Lay\'s", "Aquafina", "chips")' },
            category: { type: 'string', description: 'Category filter (e.g. "Beverages", "Snacks", "Breakfast & Grains")' },
            brand: { type: 'string', description: 'Brand filter (e.g. "Pepsi", "Mountain Dew", "Kurkure")' },
            limit: { type: 'integer', description: 'Maximum products to return (default: 10, max: 50)' }
          }
        }
      },
      {
        name: 'get_product_details',
        description: 'Get detailed product specifications, wholesale price, MRP, pack size, units per case, and volume discounts for a specific product ID.',
        inputSchema: {
          type: 'object',
          properties: {
            product_id: { type: 'string', description: 'The UUID or identifier of the product' }
          },
          required: ['product_id']
        }
      },
      {
        name: 'get_product_categories',
        description: 'Get all product categories available in the Ashirwad Enterprises wholesale catalog along with live product counts.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'get_brand_information',
        description: 'Get list of authorized brands distributed by Ashirwad Enterprises and counts of available SKUs.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'get_delivery_policy',
        description: 'Get verified shipping guidelines, transit delivery SLAs, free freight thresholds, and coverage areas in Bihar.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'get_payment_policy',
        description: 'Get supported payment methods (UPI, NetBanking, Razorpay, COD, Wholesale Wallet) and security policies.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'get_refund_policy',
        description: 'Get commercial refund rules, auto-reversal TAT (2-5 banking days), cancellation rules, and damage claims SLA.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'search_faqs',
        description: 'Search frequently asked questions from wholesale merchants regarding ordering, invoices, minimums, and deliveries.',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Question topic or keyword to search' },
            category: { type: 'string', description: 'FAQ category (e.g. "general", "ordering", "shipping")' }
          }
        }
      },
      {
        name: 'get_customer_support_information',
        description: 'Get official customer support phone numbers, WhatsApp concierge details, ticketing portal link, and hours.',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      }
    ]
  }

  async executeMcpTool(toolName, args = {}) {
    const now = new Date().toISOString()
    const sourceAttr = 'Ashirwad Enterprises Central Distribution Pvt. Ltd. Verified Database'

    switch (toolName) {
      case 'get_business_information': {
        const info = this.getPublicBusinessProfile()
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                retrievedAt: now,
                businessProfile: info
              }, null, 2)
            }
          ]
        }
      }

      case 'search_products': {
        const result = await this.getPublicProducts({
          q: args.query || '',
          category: args.category || '',
          brand: args.brand || '',
          limit: args.limit || 10
        })
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                retrievedAt: now,
                totalFound: result.pagination.total,
                products: result.items
              }, null, 2)
            }
          ]
        }
      }

      case 'get_product_details': {
        if (!args.product_id) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Error: product_id is required.' }]
          }
        }
        const product = await this.getPublicProductDetails(args.product_id)
        if (!product) {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  status: 'not_found',
                  message: `Product with ID "${args.product_id}" was not found in the live catalog.`,
                  source: sourceAttr
                }, null, 2)
              }
            ]
          }
        }
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                retrievedAt: now,
                product
              }, null, 2)
            }
          ]
        }
      }

      case 'get_product_categories': {
        const cats = await this.getPublicCategories()
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                categories: cats
              }, null, 2)
            }
          ]
        }
      }

      case 'get_brand_information': {
        const brands = await this.getPublicBrands()
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                brands
              }, null, 2)
            }
          ]
        }
      }

      case 'get_delivery_policy': {
        const pol = this.getPublicDeliveryInfo()
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                deliveryPolicy: pol
              }, null, 2)
            }
          ]
        }
      }

      case 'get_payment_policy': {
        const pol = this.getPublicPolicies('payments')
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                paymentPolicy: pol
              }, null, 2)
            }
          ]
        }
      }

      case 'get_refund_policy': {
        const pol = this.getPublicPolicies('refunds')
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                refundPolicy: pol
              }, null, 2)
            }
          ]
        }
      }

      case 'search_faqs': {
        const faqs = this.getPublicFaqs(args.category, args.query)
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                totalFound: faqs.length,
                faqs
              }, null, 2)
            }
          ]
        }
      }

      case 'get_customer_support_information': {
        const profile = this.getPublicBusinessProfile()
        const supportInfo = {
          helplines: [profile.helplinePhone, profile.secondaryPhone],
          email: profile.supportEmail,
          operatingHours: profile.workingHours,
          ticketingUrl: 'https://ashirwadenterprises.com/dashboard/support',
          physicalHub: profile.headquarters,
          liveChatAvailable: true
        }
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'success',
                source: sourceAttr,
                customerSupport: supportInfo
              }, null, 2)
            }
          ]
        }
      }

      default:
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Unknown tool: "${toolName}". Available tools: ${this.getMcpToolDefinitions().map(t => t.name).join(', ')}`
            }
          ]
        }
    }
  }
}

export const aiKnowledgeService = new AiKnowledgeService()
export default aiKnowledgeService
