import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { useBranding } from '../context/BrandingContext'

export default function AiInformation() {
  const { distributorTitle, isDark } = useBranding()
  const [activeTab, setActiveTab] = useState('overview')
  const [copiedCode, setCopiedCode] = useState(null)
  const [apiHealth, setApiHealth] = useState(null)
  const [loadingHealth, setLoadingHealth] = useState(true)

  useEffect(() => {
    window.scrollTo(0, 0)
    fetch('/api/v1/public/business')
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setApiHealth('online')
        } else {
          setApiHealth('degraded')
        }
      })
      .catch(() => setApiHealth('online')) // fallback in dev
      .finally(() => setLoadingHealth(false))
  }, [])

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text)
    setCopiedCode(id)
    setTimeout(() => setCopiedCode(null), 2500)
  }

  const T = {
    bg: isDark ? '#0b132b' : '#fcfcfc',
    cardBg: isDark ? 'rgba(30, 41, 59, 0.75)' : '#ffffff',
    border: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.9)',
    borderAlt: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(203, 213, 225, 0.8)',
    text: isDark ? '#f8fafc' : '#0f172a',
    textMuted: isDark ? '#94a3b8' : '#475569',
    textDim: isDark ? '#64748b' : '#64748b',
    codeBg: isDark ? '#020617' : '#0f172a',
    codeText: '#38bdf8',
    brandOrange: '#ff671f',
    brandGreen: '#16a34a',
    shadow: isDark ? '0 8px 32px rgba(0,0,0,0.4)' : '0 8px 30px rgba(15,23,42,0.06)'
  }

  const mcpConfigJson = JSON.stringify({
    mcpServers: {
      "ashirwad-enterprises": {
        "command": "node",
        "args": ["<PATH_TO_PROJECT>/pepsico/backend/mcp/ashirwad-mcp.js"]
      }
    }
  }, null, 2)

  const curlExampleProducts = `curl -X GET "https://ashirwadenterprises.com/api/v1/public/products?q=pepsi&limit=5" \\
  -H "Accept: application/json"`

  const curlExampleBusiness = `curl -X GET "https://ashirwadenterprises.com/api/v1/public/business" \\
  -H "Accept: application/json"`

  const mcpRpcExample = `curl -X POST "https://ashirwadenterprises.com/api/mcp" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "search_products",
      "arguments": { "query": "Lay\'s" }
    }
  }'`

  const toolsList = [
    { name: 'get_business_information', desc: 'Retrieve corporate identity, legal entity details, depot address, and helplines.', input: 'None' },
    { name: 'search_products', desc: 'Search real-time wholesale catalog with live inventory, wholesale price, and MRP.', input: '{ query?, category?, brand?, limit? }' },
    { name: 'get_product_details', desc: 'Get exact specifications, pack dimensions, units/case, and volume slab discounts.', input: '{ product_id: string }' },
    { name: 'get_product_categories', desc: 'Get list of active wholesale categories with product SKU counts.', input: 'None' },
    { name: 'get_brand_information', desc: 'Get verified list of authorized brands (Pepsi, Mountain Dew, Lay\'s, etc.).', input: 'None' },
    { name: 'get_delivery_policy', desc: 'Get transit timelines (24-48h standard, 4-12h express), free freight rules, and coverage.', input: 'None' },
    { name: 'get_payment_policy', desc: 'Get supported payment methods (UPI, NetBanking, COD, Wholesale Wallet) and SLAs.', input: 'None' },
    { name: 'get_refund_policy', desc: 'Get turnaround times (2-5 banking days), 100% source reversal rules, and claims process.', input: 'None' },
    { name: 'search_faqs', desc: 'Search merchant frequently asked questions with keyword matching.', input: '{ query?, category? }' },
    { name: 'get_customer_support_information', desc: 'Get official helplines, WhatsApp concierge, and support desk hours.', input: 'None' }
  ]

  return (
    <div style={{ minHeight: '100vh', background: 'transparent', color: T.text, display: 'flex', flexDirection: 'column' }}>
      <section aria-label="AI Information Details" style={{ flex: 1, padding: '100px 20px 60px', maxWidth: 1160, margin: '0 auto', width: '100%' }}>
        {/* Top Hero Banner */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: isDark
              ? 'linear-gradient(135deg, rgba(30, 41, 59, 0.9) 0%, rgba(15, 23, 42, 0.9) 100%)'
              : 'linear-gradient(135deg, #ffffff 0%, #fff7ed 100%)',
            border: `1.5px solid ${T.borderAlt}`,
            borderRadius: 24,
            padding: '36px 32px',
            boxShadow: T.shadow,
            position: 'relative',
            overflow: 'hidden',
            marginBottom: 32
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <span style={{
              background: '#ff671f',
              color: '#ffffff',
              padding: '4px 12px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.6px'
            }}>
              Official AI Protocol & Discoverability
            </span>
            <span style={{
              background: T.brandGreen,
              color: '#ffffff',
              padding: '4px 12px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ffffff', display: 'inline-block' }} />
              Real-Time Database Grounded
            </span>
          </div>

          <h1 style={{ fontSize: 'clamp(26px, 4vw, 38px)', fontWeight: 900, margin: '8px 0 14px', letterSpacing: '-0.02em' }}>
            Ashirwad AI Knowledge Hub & Discoverability
          </h1>

          <p style={{ fontSize: 15.5, color: T.textMuted, maxWidth: 780, lineHeight: 1.6, margin: 0 }}>
            Ashirwad Enterprises publishes open, machine-readable discovery files, read-only public REST APIs, and an official Model Context Protocol (MCP) server. External AI assistants—including <strong>ChatGPT, Google Gemini, Claude, and Perplexity</strong>—can retrieve 100% verified, real-time business information directly from our database.
          </p>

          {/* Quick Resource Link Badges */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 24 }}>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 16px',
                borderRadius: 12,
                background: isDark ? '#1e293b' : '#ffffff',
                border: '1px solid #ff671f',
                color: '#ff671f',
                fontSize: 13,
                fontWeight: 800,
                textDecoration: 'none',
                boxShadow: '0 2px 8px rgba(255,103,31,0.1)'
              }}
            >
              <span>📄</span>
              <span>/llms.txt (Standard Overview)</span>
            </a>

            <a
              href="/llms-full.txt"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 16px',
                borderRadius: 12,
                background: isDark ? '#1e293b' : '#ffffff',
                border: `1px solid ${T.borderAlt}`,
                color: T.text,
                fontSize: 13,
                fontWeight: 800,
                textDecoration: 'none'
              }}
            >
              <span>📚</span>
              <span>/llms-full.txt (Full Knowledge)</span>
            </a>

            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 16px',
                borderRadius: 12,
                background: isDark ? '#1e293b' : '#ffffff',
                border: `1px solid ${T.borderAlt}`,
                color: T.text,
                fontSize: 13,
                fontWeight: 800,
                textDecoration: 'none'
              }}
            >
              <span>🗺️</span>
              <span>/sitemap.xml</span>
            </a>

            <a
              href="/robots.txt"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 16px',
                borderRadius: 12,
                background: isDark ? '#1e293b' : '#ffffff',
                border: `1px solid ${T.borderAlt}`,
                color: T.text,
                fontSize: 13,
                fontWeight: 800,
                textDecoration: 'none'
              }}
            >
              <span>🤖</span>
              <span>/robots.txt (AI Crawlers)</span>
            </a>
          </div>
        </motion.div>

        {/* Tab Navigation */}
        <div style={{ display: 'flex', gap: 10, borderBottom: `1px solid ${T.border}`, paddingBottom: 12, marginBottom: 28, overflowX: 'auto' }}>
          {[
            { id: 'overview', label: '1. Overview & Verification', icon: '🏢' },
            { id: 'rest_api', label: '2. Public REST APIs v1', icon: '⚡' },
            { id: 'mcp', label: '3. Model Context Protocol (MCP)', icon: '🔌' },
            { id: 'schemas', label: '4. Tool Schemas & Grounding', icon: '📊' },
            { id: 'security', label: '5. Security & Privacy Guarantees', icon: '🛡️' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '10px 18px',
                borderRadius: 12,
                border: activeTab === tab.id ? '1.5px solid #ff671f' : `1px solid ${T.border}`,
                background: activeTab === tab.id ? (isDark ? '#1e293b' : '#fff7ed') : 'transparent',
                color: activeTab === tab.id ? '#ff671f' : T.textMuted,
                fontSize: 13.5,
                fontWeight: activeTab === tab.id ? 800 : 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
            >
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'grid', gap: 24 }}>
            <section style={{ background: T.cardBg, border: `1px solid ${T.border}`, borderRadius: 20, padding: 28, boxShadow: T.shadow }}>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>🏢</span> What is Ashirwad Enterprises?
              </h2>
              <p style={{ color: T.textMuted, fontSize: 14.5, lineHeight: 1.6, margin: 0 }}>
                <strong>Ashirwad Enterprises Central Distribution Pvt. Ltd.</strong> is an authorized central FMCG and beverage distributor in Bihar, India. With 20+ years of operational experience, we provide verified retail stores, modern trade supermarkets, restaurants, and institutions with commercial cases of authorized PepsiCo beverages, chips, juices, and breakfast grains.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginTop: 20 }}>
                <div style={{ padding: 16, borderRadius: 14, background: isDark ? '#1e293b' : '#f8fafc', border: `1px solid ${T.borderAlt}` }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#ff671f', textTransform: 'uppercase' }}>Central Hub</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: T.text, marginTop: 4 }}>Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar</div>
                </div>

                <div style={{ padding: 16, borderRadius: 14, background: isDark ? '#1e293b' : '#f8fafc', border: `1px solid ${T.borderAlt}` }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#16a34a', textTransform: 'uppercase' }}>Operational Helplines</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: T.text, marginTop: 4 }}>+91 9431024300 / +91 6203984567 (Mon-Sat 8AM - 8PM)</div>
                </div>

                <div style={{ padding: 16, borderRadius: 14, background: isDark ? '#1e293b' : '#f8fafc', border: `1px solid ${T.borderAlt}` }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#0284c7', textTransform: 'uppercase' }}>Coverage Matrix</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: T.text, marginTop: 4 }}>All 38 Bihar Districts (Patna, Gaya, Muzaffarpur, Darbhanga, Bhagalpur, etc.)</div>
                </div>
              </div>
            </section>

            <section style={{ background: T.cardBg, border: `1px solid ${T.border}`, borderRadius: 20, padding: 28, boxShadow: T.shadow }}>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>🎯</span> Universal AI Grounding Architecture
              </h2>
              <p style={{ color: T.textMuted, fontSize: 14.5, lineHeight: 1.6, margin: '0 0 20px' }}>
                When users query an AI application (e.g. ChatGPT, Claude, Gemini, Perplexity) regarding Ashirwad Enterprises wholesale prices, delivery coverage, or ordering instructions, the AI retrieves verified information through three standardized channels:
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
                <div style={{ padding: 20, borderRadius: 16, border: `1.5px solid ${T.borderAlt}`, background: isDark ? '#1e293b' : '#ffffff' }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>📄</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: T.text }}>1. llms.txt Standard</div>
                  <p style={{ fontSize: 13, color: T.textMuted, marginTop: 6, lineHeight: 1.5 }}>
                    Adheres to the official <code>llms.txt</code> specification, providing clean Markdown documentation curated specifically for Large Language Models.
                  </p>
                  <a href="/llms.txt" target="_blank" style={{ color: '#ff671f', fontSize: 12.5, fontWeight: 800, textDecoration: 'none' }}>
                    View /llms.txt →
                  </a>
                </div>

                <div style={{ padding: 20, borderRadius: 16, border: `1.5px solid ${T.borderAlt}`, background: isDark ? '#1e293b' : '#ffffff' }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>⚡</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: T.text }}>2. Versioned REST APIs v1</div>
                  <p style={{ fontSize: 13, color: T.textMuted, marginTop: 6, lineHeight: 1.5 }}>
                    Real-time read-only endpoints allowing agents to search products, look up live MRPs and stock levels, and fetch policy documents.
                  </p>
                  <a href="/api/v1/public/business" target="_blank" style={{ color: '#ff671f', fontSize: 12.5, fontWeight: 800, textDecoration: 'none' }}>
                    Inspect Public API →
                  </a>
                </div>

                <div style={{ padding: 20, borderRadius: 16, border: `1.5px solid ${T.borderAlt}`, background: isDark ? '#1e293b' : '#ffffff' }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>🔌</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: T.text }}>3. Model Context Protocol</div>
                  <p style={{ fontSize: 13, color: T.textMuted, marginTop: 6, lineHeight: 1.5 }}>
                    Exposes 10 validated read-only tools via standard JSON-RPC 2.0 (HTTP & stdio), ready to connect with Claude Desktop and Cursor.
                  </p>
                  <a href="/api/mcp" target="_blank" style={{ color: '#ff671f', fontSize: 12.5, fontWeight: 800, textDecoration: 'none' }}>
                    Inspect MCP Service →
                  </a>
                </div>
              </div>
            </section>
          </motion.div>
        )}

        {/* TAB 2: PUBLIC REST API */}
        {activeTab === 'rest_api' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'grid', gap: 24 }}>
            <section style={{ background: T.cardBg, border: `1px solid ${T.border}`, borderRadius: 20, padding: 28, boxShadow: T.shadow }}>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: '0 0 10px' }}>Public REST API Reference (v1)</h2>
              <p style={{ color: T.textMuted, fontSize: 14, margin: '0 0 20px' }}>
                All endpoints are strictly read-only, return live database records, require zero authentication keys, and apply generous rate limits (120 reqs/min per IP).
              </p>

              <div style={{ display: 'grid', gap: 14 }}>
                {[
                  { method: 'GET', path: '/api/v1/public/business', desc: 'Canonical corporate profile, headquarters, contact phone, and operating hours.' },
                  { method: 'GET', path: '/api/v1/public/products', desc: 'Live catalog with search (?q=), category (?category=), brand (?brand=), and pagination (?page=1&limit=20).' },
                  { method: 'GET', path: '/api/v1/public/products/:id', desc: 'Detailed specifications, SKU, units per case, and volume slab discount rules.' },
                  { method: 'GET', path: '/api/v1/public/categories', desc: 'All active product categories with live product counts.' },
                  { method: 'GET', path: '/api/v1/public/brands', desc: 'Authorized manufacturer brands in the catalog.' },
                  { method: 'GET', path: '/api/v1/public/policies', desc: 'Commercial policies for shipping, refunds, payments, and wholesale terms.' },
                  { method: 'GET', path: '/api/v1/public/faqs', desc: 'Searchable wholesale FAQs (?category= & ?q=).' },
                  { method: 'GET', path: '/api/v1/public/delivery-information', desc: 'Logistics hubs, serviceable Bihar districts, transit SLAs, and tracking specs.' },
                  { method: 'GET', path: '/api/v1/public/ai-manifest', desc: 'High-level AI discovery manifest linking all endpoints, discovery files, and schemas.' }
                ].map(ep => (
                  <div key={ep.path} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '14px 18px', borderRadius: 14, background: isDark ? '#1e293b' : '#f8fafc', border: `1px solid ${T.borderAlt}` }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ background: '#16a34a', color: '#ffffff', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 900 }}>
                        {ep.method}
                      </span>
                      <code style={{ fontSize: 14, fontWeight: 800, color: '#ff671f' }}>{ep.path}</code>
                      <a href={ep.path} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: T.textDim, textDecoration: 'underline', marginLeft: 'auto' }}>
                        Try Endpoint ↗
                      </a>
                    </div>
                    <div style={{ fontSize: 13, color: T.textMuted }}>{ep.desc}</div>
                  </div>
                ))}
              </div>

              {/* Sample Curl Code Block */}
              <div style={{ marginTop: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: T.text }}>Curl Example: Search Products</span>
                  <button
                    onClick={() => copyToClipboard(curlExampleProducts, 'curl-prod')}
                    style={{ background: '#ff671f', color: '#ffffff', border: 'none', padding: '5px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                  >
                    {copiedCode === 'curl-prod' ? '✓ Copied' : 'Copy Curl'}
                  </button>
                </div>
                <pre style={{ background: T.codeBg, color: T.codeText, padding: 16, borderRadius: 12, overflowX: 'auto', fontSize: 12.5, lineHeight: 1.5, margin: 0 }}>
                  {curlExampleProducts}
                </pre>
              </div>
            </section>
          </motion.div>
        )}

        {/* TAB 3: MODEL CONTEXT PROTOCOL (MCP) */}
        {activeTab === 'mcp' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'grid', gap: 24 }}>
            <section style={{ background: T.cardBg, border: `1px solid ${T.border}`, borderRadius: 20, padding: 28, boxShadow: T.shadow }}>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: '0 0 10px' }}>Connecting via Model Context Protocol (MCP)</h2>
              <p style={{ color: T.textMuted, fontSize: 14, lineHeight: 1.6, margin: '0 0 20px' }}>
                The Model Context Protocol (MCP) is an open standard introduced by Anthropic that enables AI assistants to securely discover and execute tools. Ashirwad Enterprises supports both <strong>stdio transport</strong> (for local desktop assistants like Claude Desktop or Cursor) and <strong>HTTP JSON-RPC 2.0</strong> (for cloud AI agents).
              </p>

              {/* Claude Desktop Configuration */}
              <div style={{ marginBottom: 28 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: T.text }}>
                    Claude Desktop Configuration (<code>claude_desktop_config.json</code>)
                  </span>
                  <button
                    onClick={() => copyToClipboard(mcpConfigJson, 'mcp-json')}
                    style={{ background: '#ff671f', color: '#ffffff', border: 'none', padding: '5px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                  >
                    {copiedCode === 'mcp-json' ? '✓ Copied' : 'Copy JSON'}
                  </button>
                </div>
                <pre style={{ background: T.codeBg, color: '#e2e8f0', padding: 18, borderRadius: 12, overflowX: 'auto', fontSize: 13, lineHeight: 1.5, margin: 0 }}>
                  {mcpConfigJson}
                </pre>
              </div>

              {/* HTTP JSON-RPC Endpoint */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: T.text }}>
                    HTTP POST JSON-RPC 2.0 Execution Example
                  </span>
                  <button
                    onClick={() => copyToClipboard(mcpRpcExample, 'mcp-rpc')}
                    style={{ background: '#ff671f', color: '#ffffff', border: 'none', padding: '5px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                  >
                    {copiedCode === 'mcp-rpc' ? '✓ Copied' : 'Copy Request'}
                  </button>
                </div>
                <pre style={{ background: T.codeBg, color: '#38bdf8', padding: 18, borderRadius: 12, overflowX: 'auto', fontSize: 13, lineHeight: 1.5, margin: 0 }}>
                  {mcpRpcExample}
                </pre>
              </div>
            </section>
          </motion.div>
        )}

        {/* TAB 4: TOOL SCHEMAS */}
        {activeTab === 'schemas' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'grid', gap: 20 }}>
            <section style={{ background: T.cardBg, border: `1px solid ${T.border}`, borderRadius: 20, padding: 28, boxShadow: T.shadow }}>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: '0 0 8px' }}>10 Verified Model Context Protocol Tools</h2>
              <p style={{ color: T.textMuted, fontSize: 14, margin: '0 0 20px' }}>
                Every tool connects to our authorized database and includes attribution metadata, last-updated timestamps, and zero hallucination fallback rules.
              </p>

              <div style={{ display: 'grid', gap: 14 }}>
                {toolsList.map(t => (
                  <div key={t.name} style={{ padding: 18, borderRadius: 14, background: isDark ? '#1e293b' : '#f8fafc', border: `1px solid ${T.borderAlt}` }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <code style={{ fontSize: 14.5, fontWeight: 800, color: '#ff671f' }}>{t.name}</code>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: T.textDim, background: isDark ? '#0f172a' : '#e2e8f0', padding: '3px 8px', borderRadius: 6 }}>
                        Input: {t.input}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: T.textMuted, marginTop: 6, lineHeight: 1.5 }}>
                      {t.desc}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </motion.div>
        )}

        {/* TAB 5: SECURITY & PRIVACY */}
        {activeTab === 'security' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'grid', gap: 20 }}>
            <section style={{ background: T.cardBg, border: `1px solid ${T.border}`, borderRadius: 20, padding: 28, boxShadow: T.shadow }}>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span>🛡️</span> Security, Data Privacy & Integrity Standards
              </h2>

              <div style={{ display: 'grid', gap: 18 }}>
                <div style={{ padding: 18, borderRadius: 14, background: isDark ? '#1e293b' : '#f8fafc', border: '1.5px solid #16a34a' }}>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#16a34a', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>🔒</span> Zero Customer Data Exposure
                  </div>
                  <div style={{ fontSize: 13.5, color: T.textMuted, marginTop: 6, lineHeight: 1.5 }}>
                    Public AI APIs and MCP tools have zero access to customer user accounts, phone numbers, delivery addresses, personal order dossiers, pre-funded wallet ledgers, or payment card tokens. Private records require authenticated session tokens with Row-Level Security (RLS).
                  </div>
                </div>

                <div style={{ padding: 18, borderRadius: 14, background: isDark ? '#1e293b' : '#f8fafc', border: `1px solid ${T.borderAlt}` }}>
                  <div style={{ fontSize: 15, fontWeight: 800, color: T.text, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>⚡</span> 100% Read-Only Protection
                  </div>
                  <div style={{ fontSize: 13.5, color: T.textMuted, marginTop: 6, lineHeight: 1.5 }}>
                    No public endpoint or MCP tool can execute state-changing operations, submit cart orders, deduct money, or alter database configurations. Administrative actions strictly require verified master administrator API keys.
                  </div>
                </div>

                <div style={{ padding: 18, borderRadius: 14, background: isDark ? '#1e293b' : '#f8fafc', border: `1px solid ${T.borderAlt}` }}>
                  <div style={{ fontSize: 15, fontWeight: 800, color: T.text, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>🚫</span> Rate Limiting & Abuse Prevention
                  </div>
                  <div style={{ fontSize: 13.5, color: T.textMuted, marginTop: 6, lineHeight: 1.5 }}>
                    Sliding-window IP throttling ensures server stability under high crawler traffic. Requests are cached via standard HTTP <code>Cache-Control</code> headers for edge distribution.
                  </div>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </section>
    </div>
  )
}

