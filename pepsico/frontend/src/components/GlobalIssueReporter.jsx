import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import html2canvas from 'html2canvas'
import { API_BASE } from '../api/client'

// Detect Client OS
function detectOS() {
  if (typeof window === 'undefined') return 'Unknown'
  const ua = window.navigator.userAgent || ''
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macOS'
  if (/Windows/i.test(ua)) return 'Windows'
  if (/Android/i.test(ua)) return 'Android'
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS'
  if (/Linux/i.test(ua)) return 'Linux'
  return 'Unknown'
}

// Detect Client Browser
function detectBrowser() {
  if (typeof window === 'undefined') return 'Unknown'
  const ua = window.navigator.userAgent || ''
  if (/Edg\//i.test(ua)) return 'Microsoft Edge'
  if (/Chrome\//i.test(ua)) return 'Google Chrome'
  if (/Firefox\//i.test(ua)) return 'Mozilla Firefox'
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Apple Safari'
  if (/Opera|OPR\//i.test(ua)) return 'Opera'
  return 'Unknown'
}

// Detect Device Type
function detectDeviceType() {
  if (typeof window === 'undefined') return 'Desktop'
  const w = window.innerWidth
  if (w <= 640) return 'Mobile'
  if (w <= 1024) return 'Tablet'
  return 'Desktop'
}

// Map route path to human-readable page name
function getPageNameFromPath(pathname) {
  if (!pathname || pathname === '/') return 'Home / Wholesale Portal'
  if (pathname.startsWith('/products')) return 'Wholesale Products Catalog'
  if (pathname.startsWith('/cart')) return 'B2B Shopping Cart'
  if (pathname.startsWith('/checkout')) return 'Wholesale Order Checkout'
  if (pathname.startsWith('/dashboard/track') || pathname.startsWith('/track')) return 'Live Order Tracking'
  if (pathname.startsWith('/orders')) return 'Distributor Order History'
  if (pathname.startsWith('/profile')) return 'Distributor Profile & VIP Tier'
  if (pathname.startsWith('/settings')) return 'Account Settings & Security'
  if (pathname.startsWith('/support/ticket')) return 'Support Ticket Desk'
  if (pathname.startsWith('/support/chat')) return 'Live Chat Assistance'
  if (pathname.startsWith('/delivery')) return 'Delivery Partner Hub'
  if (pathname.startsWith('/warehouse')) return 'Warehouse Distribution Hub'
  if (pathname.startsWith('/manager')) return 'Manager Operations Portal'
  if (pathname.startsWith('/admin')) return 'Admin Command Center'
  if (pathname.startsWith('/about')) return 'About Ashirwad Enterprises'
  if (pathname.startsWith('/contact')) return 'Contact & Distribution Office'
  if (pathname.startsWith('/terms')) return 'Terms & Conditions'
  if (pathname.startsWith('/privacy')) return 'Privacy Policy'
  if (pathname.startsWith('/shipping')) return 'Shipping & Logistics Policy'
  if (pathname.startsWith('/return')) return 'Return & Refund Policy'
  return pathname.replace(/^\//, '').replace(/-/g, ' ').toUpperCase()
}

const AVAILABLE_PAGES = [
  { value: 'current', label: '📌 Current Active Page (Auto-Detected)' },
  { value: '/', label: '🏠 Home / Wholesale Portal' },
  { value: '/products', label: '📦 Products Catalog & Inventory' },
  { value: '/cart', label: '🛒 Shopping Cart' },
  { value: '/checkout', label: '💳 Checkout & Payment Gateway' },
  { value: '/orders', label: '📋 Order History' },
  { value: '/dashboard/track', label: '🚚 Live Order Tracking' },
  { value: '/profile', label: '👤 Distributor Profile & Pass' },
  { value: '/settings', label: '⚙️ Account Settings' },
  { value: '/support/ticket', label: '🎫 Support Ticket Desk' },
  { value: '/support/chat', label: '💬 AI & Manager Chat Assistance' }
]

const SECTIONS = [
  { value: 'Full Page', label: '🖥️ Entire Screen / Full Page' },
  { value: 'Header & Navigation Bar', label: '🧭 Header & Navigation Bar' },
  { value: 'Product Catalog / Grid', label: '📦 Product Catalog & Pricing' },
  { value: 'Cart & Order Summary', label: '🛒 Cart & Order Summary' },
  { value: 'Checkout & Payment Form', label: '💳 Checkout & Payment Form' },
  { value: 'Order Status & Tracking Map', label: '🚚 Order Tracking & Timeline' },
  { value: 'Profile & VIP Pass', label: '⭐ Profile & Business Details' },
  { value: 'Support & Chat Widget', label: '💬 Support & Chat Assistant' },
  { value: 'Footer & Policies', label: '📄 Footer & Legal Information' },
  { value: 'Other Component', label: '🔧 Other UI Component / Pop-up' }
]

const CATEGORIES = [
  'UI/UX & Visual Layout',
  'Navigation & Broken Links',
  'Login & Authentication',
  'Payment & Razorpay Gateway',
  'Order Placement & Slabs',
  'Performance & Slow Loading',
  'Technical Error / Crash',
  'Other Inquiry'
]

const PRIORITIES = [
  { id: 'Low', label: 'Low', color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0', desc: 'Minor styling or visual bug' },
  { id: 'Medium', label: 'Medium', color: '#d97706', bg: '#fffbeb', border: '#fde68a', desc: 'Standard issue, workaround exists' },
  { id: 'High', label: 'High', color: '#ea580c', bg: '#fff7ed', border: '#fed7aa', desc: 'Major issue, blocks an action' },
  { id: 'Critical', label: 'Critical', color: '#dc2626', bg: '#fef2f2', border: '#fecaca', desc: 'Blocker, payment or page crash' }
]

// Helper to locate target DOM element for a selected section / component
function findTargetElement(section) {
  if (typeof document === 'undefined') return null

  switch (section) {
    case 'Header & Navigation Bar':
      return (
        document.getElementById('site-header') ||
        document.querySelector('header.site-header') ||
        document.querySelector('header') ||
        document.querySelector('[data-section="header"]') ||
        document.querySelector('nav.site-nav') ||
        document.querySelector('nav')
      )

    case 'Footer & Policies':
    case 'Footer & Legal Information':
      return (
        document.getElementById('site-footer') ||
        document.querySelector('footer.site-footer') ||
        document.querySelector('footer') ||
        document.querySelector('[data-section="footer"]')
      )

    case 'Product Catalog / Grid':
      return (
        document.querySelector('[data-section="products"]') ||
        document.querySelector('.products-content') ||
        document.querySelector('.products-grid') ||
        document.querySelector('#products-section') ||
        document.querySelector('.catalog-grid') ||
        document.querySelector('.wholesale-grid') ||
        document.querySelector('.user-dashboard-content-area section') ||
        document.getElementById('main-content')
      )

    case 'Cart & Order Summary':
      return (
        document.querySelector('[data-section="cart"]') ||
        document.querySelector('.cart-container') ||
        document.querySelector('.cart-table') ||
        document.querySelector('.order-summary') ||
        document.querySelector('.cart-wrapper') ||
        document.querySelector('.user-dashboard-content-area') ||
        document.getElementById('main-content')
      )

    case 'Checkout & Payment Form':
      return (
        document.querySelector('[data-section="checkout"]') ||
        document.querySelector('.checkout-container') ||
        document.querySelector('form.checkout-form') ||
        document.querySelector('form') ||
        document.querySelector('.checkout-wrapper') ||
        document.querySelector('.user-dashboard-content-area') ||
        document.getElementById('main-content')
      )

    case 'Order Status & Tracking Map':
      return (
        document.querySelector('[data-section="track"]') ||
        document.querySelector('.tracking-container') ||
        document.querySelector('.order-track-card') ||
        document.querySelector('.track-timeline') ||
        document.querySelector('.orders-table') ||
        document.querySelector('.user-dashboard-content-area') ||
        document.getElementById('main-content')
      )

    case 'Profile & VIP Pass':
      return (
        document.querySelector('[data-section="profile"]') ||
        document.querySelector('.home-overview-container') ||
        document.querySelector('.home-overview') ||
        document.querySelector('.vip-pass-card') ||
        document.querySelector('.profile-container') ||
        document.querySelector('.profile-card') ||
        document.querySelector('.user-dashboard-content-area') ||
        document.getElementById('main-content')
      )

    case 'Support & Chat Widget':
      return (
        document.querySelector('[data-section="support"]') ||
        document.querySelector('.chat-assistance-container') ||
        document.querySelector('.support-container') ||
        document.querySelector('.chat-box') ||
        document.getElementById('main-content')
      )

    case 'Other Component':
      return (
        document.querySelector('[data-section="dashboard-content"]') ||
        document.querySelector('.user-dashboard-content-area') ||
        document.querySelector('.modal:not(#ashirwad-issue-modal-frame)') ||
        document.querySelector('.popup') ||
        document.getElementById('main-content')
      )

    case 'Full Page':
    default:
      return document.getElementById('main-content') || document.getElementById('root') || document.body
  }
}

// Fallback Tier 3: Lightweight SVG foreignObject rasterization
async function captureViaSvg(element) {
  try {
    if (typeof window === 'undefined' || !element) return null
    const rect = element.getBoundingClientRect()
    const width = Math.max(Math.round(rect.width || window.innerWidth), 320)
    const height = Math.max(Math.round(rect.height || window.innerHeight), 200)

    const clone = element.cloneNode(true)
    const m = clone.querySelector('#ashirwad-issue-modal-frame')
    if (m) m.remove()
    const f = clone.querySelector('#ashirwad-global-support-fab')
    if (f) f.remove()
    clone.querySelectorAll('video, audio, iframe, embed, object').forEach(x => x.remove())

    const wrapper = document.createElement('div')
    wrapper.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
    wrapper.style.width = width + 'px'
    wrapper.style.height = height + 'px'
    wrapper.style.overflow = 'hidden'
    wrapper.style.background = '#ffffff'
    wrapper.style.fontFamily = 'system-ui, sans-serif'
    wrapper.appendChild(clone)

    const serialized = new XMLSerializer().serializeToString(wrapper)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <foreignObject width="100%" height="100%">
        ${serialized}
      </foreignObject>
    </svg>`

    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const img = new Image()

    return new Promise((resolve) => {
      img.onload = () => {
        try {
          const c = document.createElement('canvas')
          c.width = width
          c.height = height
          const ctx = c.getContext('2d')
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, width, height)
          ctx.drawImage(img, 0, 0)
          URL.revokeObjectURL(url)
          resolve(c.toDataURL('image/jpeg', 0.85))
        } catch (_) {
          URL.revokeObjectURL(url)
          resolve(null)
        }
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        resolve(null)
      }
      img.src = url
    })
  } catch (_) {
    return null
  }
}

// Precision screenshot capture using html2canvas with privacy masking
// Generate synthetic diagnostic snapshot as an infallible fallback
function generateTelemetrySnapshot({ ticketId, errorId, pageName, pathname, section, telemetry }) {
  if (typeof document === 'undefined') return ''
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 520
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  // White base with warm subtle cream gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 900, 520)
  bgGrad.addColorStop(0, '#ffffff')
  bgGrad.addColorStop(1, '#fffaf5')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, 900, 520)

  // Saffron border
  ctx.strokeStyle = '#fed7aa'
  ctx.lineWidth = 4
  ctx.strokeRect(12, 12, 876, 496)

  // Signature Orange Header banner
  const headGrad = ctx.createLinearGradient(12, 12, 888, 76)
  headGrad.addColorStop(0, '#ff671f')
  headGrad.addColorStop(1, '#ea580c')
  ctx.fillStyle = headGrad
  ctx.fillRect(12, 12, 876, 68)

  // Header Title
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 20px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText('ASHIRWAD ENTERPRISES — AUTOMATIC TELEMETRY SNAPSHOT', 32, 54)

  // Safe Badge
  ctx.fillStyle = '#dcfce7'
  ctx.beginPath()
  if (ctx.roundRect) {
    ctx.roundRect(720, 32, 150, 28, 6)
  } else {
    ctx.rect(720, 32, 150, 28)
  }
  ctx.fill()
  ctx.fillStyle = '#16a34a'
  ctx.font = 'bold 11px system-ui, sans-serif'
  ctx.fillText('SAFE • NO SECRETS', 732, 51)

  // Card Content
  ctx.fillStyle = '#0f172a'
  ctx.font = 'bold 17px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(`Ticket Reference: ${ticketId || 'ASHR-TKT-Auto'}`, 36, 122)

  ctx.fillStyle = '#dc2626'
  ctx.font = 'bold 14px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(`Diagnostic Code: ${errorId || 'ERR-TELEMETRY'}`, 36, 150)

  // Details box
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(36, 172, 828, 230)
  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 1.5
  ctx.strokeRect(36, 172, 828, 230)

  ctx.fillStyle = '#334155'
  ctx.font = 'bold 13px system-ui, sans-serif'
  ctx.fillText('Target Page:', 56, 206)
  ctx.fillStyle = '#0f172a'
  ctx.font = '13px monospace'
  ctx.fillText(`${pageName || 'Current Page'} (${pathname || '/'})`, 160, 206)

  ctx.fillStyle = '#334155'
  ctx.font = 'bold 13px system-ui, sans-serif'
  ctx.fillText('Reported Section:', 56, 238)
  ctx.fillStyle = '#ea580c'
  ctx.font = 'bold 13px system-ui, sans-serif'
  ctx.fillText(`${section || 'Full Page'}`, 190, 238)

  ctx.fillStyle = '#334155'
  ctx.font = 'bold 13px system-ui, sans-serif'
  ctx.fillText('Client Platform:', 56, 270)
  ctx.fillStyle = '#0f172a'
  ctx.font = '13px system-ui, sans-serif'
  ctx.fillText(`${telemetry?.browser || 'Browser'} on ${telemetry?.os || 'OS'} (${telemetry?.deviceType || 'Device'})`, 175, 270)

  ctx.fillStyle = '#334155'
  ctx.font = 'bold 13px system-ui, sans-serif'
  ctx.fillText('Screen Viewport:', 56, 302)
  ctx.fillStyle = '#0f172a'
  ctx.font = '13px system-ui, sans-serif'
  ctx.fillText(`${telemetry?.screenResolution || 'Auto'}`, 180, 302)

  ctx.fillStyle = '#334155'
  ctx.font = 'bold 13px system-ui, sans-serif'
  ctx.fillText('App Version:', 56, 334)
  ctx.fillStyle = '#0f172a'
  ctx.font = '13px system-ui, sans-serif'
  ctx.fillText(`${telemetry?.appVersion || 'v2.8.4-production'}`, 160, 334)

  ctx.fillStyle = '#334155'
  ctx.font = 'bold 13px system-ui, sans-serif'
  ctx.fillText('Capture Timestamp:', 56, 366)
  ctx.fillStyle = '#0f172a'
  ctx.font = '13px system-ui, sans-serif'
  ctx.fillText(`${new Date().toLocaleString('en-IN')}`, 200, 366)

  // Verification footer badge
  ctx.fillStyle = '#16a34a'
  ctx.font = 'bold 13px system-ui, sans-serif'
  ctx.fillText('✓ Verified Client-Side Diagnostic Capture for Engineering & Support Dispatch', 36, 442)

  ctx.fillStyle = '#64748b'
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('Ashirwad Enterprises B2B Wholesale Portal • Support Escalation Telemetry', 36, 472)

  return canvas.toDataURL('image/jpeg', 0.85)
}

export default function GlobalIssueReporter() {
  const location = useLocation()
  const navigate = useNavigate()

  const [isOpen, setIsOpen] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)
  const [captureError, setCaptureError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitSuccess, setSubmitSuccess] = useState(null)
  const [copiedId, setCopiedId] = useState(false)

  // Form Fields
  const [ticketId, setTicketId] = useState('')
  const [errorId, setErrorId] = useState('')
  const [issueTitle, setIssueTitle] = useState('')
  const [category, setCategory] = useState('UI/UX & Visual Layout')
  const [priority, setPriority] = useState('Medium')
  const [details, setDetails] = useState('')
  const [selectedPage, setSelectedPage] = useState('current')
  const [selectedSection, setSelectedSection] = useState('Full Page')

  // User details
  const [userName, setUserName] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [userId, setUserId] = useState('')

  // Screenshots: array of { id, dataUrl, filename, timestamp }
  const [screenshots, setScreenshots] = useState([])
  const [activeLightboxImage, setActiveLightboxImage] = useState(null)

  // Telemetry
  const [telemetry, setTelemetry] = useState({
    browser: '',
    os: '',
    deviceType: '',
    screenResolution: '',
    appVersion: 'v2.8.4-production',
    currentUrl: '',
    pageName: ''
  })

  // Detect user profile from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('user_profile')
      if (stored) {
        const u = JSON.parse(stored)
        setUserName(u.name || u.full_name || u.business_name || '')
        setUserEmail(u.email || '')
        setUserId(u.id || '')
      }
    } catch (_) {}
  }, [])

  // Listen for global custom events to open reporter
  useEffect(() => {
    const handleOpen = (e) => {
      const detail = e?.detail || {}
      if (detail.category) setCategory(detail.category)
      if (detail.issueTitle) setIssueTitle(detail.issueTitle)
      if (detail.section) setSelectedSection(detail.section)
      openReporter()
    }
    window.addEventListener('open-report-issue', handleOpen)
    window.__openReportIssue = (detail = {}) => {
      if (detail.category) setCategory(detail.category)
      if (detail.issueTitle) setIssueTitle(detail.issueTitle)
      if (detail.section) setSelectedSection(detail.section)
      openReporter()
    }

    return () => {
      window.removeEventListener('open-report-issue', handleOpen)
      delete window.__openReportIssue
    }
  }, [location.pathname])

  // Update telemetry on location changes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const w = window.innerWidth
      const h = window.innerHeight
      setTelemetry({
        browser: detectBrowser(),
        os: detectOS(),
        deviceType: detectDeviceType(),
        screenResolution: `${w} × ${h} (${window.devicePixelRatio || 1}x DPR)`,
        appVersion: 'v2.8.4-production',
        currentUrl: window.location.href,
        pathname: location.pathname,
        pageName: getPageNameFromPath(location.pathname)
      })
    }
  }, [location.pathname, location.search])

  // Open modal and automatically trigger initial screenshot
  const openReporter = () => {
    // Check if there is an in-progress draft (e.g. from page navigation)
    let restoredDraft = null
    try {
      const saved = sessionStorage.getItem('ashirwad_ticket_draft')
      if (saved) {
        restoredDraft = JSON.parse(saved)
        sessionStorage.removeItem('ashirwad_ticket_draft')
      }
    } catch (_) {}

    const newTkt = restoredDraft?.ticketId || `ASHR-TKT-${Math.floor(1000 + Math.random() * 9000)}`
    const newErr = restoredDraft?.errorId || 'ERR-' + Math.random().toString(16).substring(2, 8).toUpperCase()
    setTicketId(newTkt)
    setErrorId(newErr)

    if (restoredDraft) {
      if (restoredDraft.issueTitle) setIssueTitle(restoredDraft.issueTitle)
      if (restoredDraft.category) setCategory(restoredDraft.category)
      if (restoredDraft.priority) setPriority(restoredDraft.priority)
      if (restoredDraft.details) setDetails(restoredDraft.details)
      if (restoredDraft.selectedSection) setSelectedSection(restoredDraft.selectedSection)
      if (restoredDraft.userName) setUserName(restoredDraft.userName)
      if (restoredDraft.userEmail) setUserEmail(restoredDraft.userEmail)
    }

    setSubmitSuccess(null)
    setCaptureError('')
    setIsOpen(true)

    // Capture screenshot automatically after modal mounts
    const sectionToCapture = restoredDraft?.selectedSection || selectedSection
    setTimeout(() => {
      captureCurrentView(sectionToCapture)
    }, 280)
  }

  // Precision screenshot capture using html2canvas with privacy masking & multi-tier fallback
  const captureCurrentView = async (sectionOverride) => {
    if (typeof window === 'undefined') return
    setIsCapturing(true)
    setCaptureError('')

    // 1. Temporarily mask sensitive inputs across DOM
    const sensitiveInputs = document.querySelectorAll(
      'input[type="password"], input[name*="pass" i], input[name*="otp" i], input[name*="cvv" i], input[name*="card" i], input[name*="pin" i], input[name*="secret" i], input[name*="token" i], [data-sensitive="true"]'
    )
    const originalMasks = []
    sensitiveInputs.forEach((el) => {
      originalMasks.push({ el, val: el.value })
      el.value = '••••••••'
    })

    // 2. Hide modal overlay so it doesn't screenshot itself
    const modalRoot = document.getElementById('ashirwad-issue-modal-frame')
    const fabButton = document.getElementById('ashirwad-global-support-fab')
    const prevModalDisplay = modalRoot ? modalRoot.style.display : ''
    const prevFabDisplay = fabButton ? fabButton.style.display : ''
    if (modalRoot) {
      modalRoot.style.visibility = 'hidden'
      modalRoot.style.display = 'none'
    }
    if (fabButton) {
      fabButton.style.visibility = 'hidden'
      fabButton.style.display = 'none'
    }

    const section = sectionOverride || selectedSection

    try {
      // Small pause for DOM repainting
      await new Promise(r => setTimeout(r, 70))

      // Locate specific target element based on user selection
      let targetEl = findTargetElement(section)
      if (!targetEl || targetEl.offsetWidth === 0 || targetEl.offsetHeight === 0) {
        targetEl = document.getElementById('main-content') || document.getElementById('root') || document.body
      }

      const isFullPage = (
        section === 'Full Page' ||
        section === 'Entire Screen / Full Page' ||
        targetEl === document.body ||
        targetEl === document.documentElement ||
        targetEl.id === 'root' ||
        targetEl.id === 'main-content'
      )

      // Safe capture options with bulletproof sanitization
      const canvasOpts = {
        useCORS: true,
        allowTaint: false,
        scale: Math.min(window.devicePixelRatio || 1, 1.5),
        logging: false,
        backgroundColor: '#ffffff',
        imageTimeout: 6000,
        removeContainer: true,
        ...(isFullPage ? {
          windowWidth: document.documentElement.clientWidth,
          windowHeight: document.documentElement.clientHeight,
          scrollX: window.scrollX || 0,
          scrollY: window.scrollY || 0,
          x: window.scrollX || 0,
          y: window.scrollY || 0,
          width: window.innerWidth,
          height: window.innerHeight
        } : {
          scrollX: 0,
          scrollY: 0
        }),
        ignoreElements: (el) => {
          if (!el) return false
          if (el.id === 'ashirwad-issue-modal-frame') return true
          if (el.id === 'ashirwad-global-support-fab') return true
          if (el.hasAttribute && el.hasAttribute('data-no-screenshot')) return true
          const tag = (el.tagName || '').toUpperCase()
          // Video, iframe, audio tags cause taint or clone errors in html2canvas
          if (tag === 'VIDEO' || tag === 'IFRAME' || tag === 'AUDIO' || tag === 'OBJECT' || tag === 'EMBED') return true
          return false
        },
        onclone: (clonedDoc) => {
          // Remove modal & FAB from clone
          const cm = clonedDoc.getElementById('ashirwad-issue-modal-frame')
          if (cm) cm.remove()
          const cf = clonedDoc.getElementById('ashirwad-global-support-fab')
          if (cf) cf.remove()

          // Replace videos, audios, and iframes with lightweight neutral boxes
          clonedDoc.querySelectorAll('video, audio, iframe, embed, object').forEach(el => {
            const ph = clonedDoc.createElement('div')
            ph.style.width = (el.offsetWidth || 48) + 'px'
            ph.style.height = (el.offsetHeight || 36) + 'px'
            ph.style.background = '#f8fafc'
            ph.style.border = '1px solid #e2e8f0'
            ph.style.borderRadius = '8px'
            ph.style.display = 'inline-block'
            if (el.parentNode) el.parentNode.replaceChild(ph, el)
            else el.remove()
          })

          // Strip external cross-origin stylesheets to prevent cssRules DOMException
          clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
            try {
              const href = link.href || ''
              if (href.startsWith('http') && !href.startsWith(window.location.origin)) {
                link.remove()
              }
            } catch (_) {}
          })

          // Convert already loaded images to clean local Data URLs to prevent CORS re-fetches
          const origImgs = document.querySelectorAll('img')
          const clonedImgs = clonedDoc.querySelectorAll('img')
          clonedImgs.forEach((clonedImg, idx) => {
            try {
              const orig = origImgs[idx]
              if (orig && orig.complete && orig.naturalWidth > 0) {
                const tc = document.createElement('canvas')
                tc.width = orig.naturalWidth
                tc.height = orig.naturalHeight
                const tctx = tc.getContext('2d')
                tctx.drawImage(orig, 0, 0)
                clonedImg.src = tc.toDataURL('image/png')
              }
            } catch (e) {
              // If an image taints the canvas, hide it in the clone so the whole screenshot succeeds
              clonedImg.setAttribute('data-html2canvas-ignore', 'true')
              clonedImg.style.visibility = 'hidden'
            }
          })
        }
      }

      let canvas = null
      try {
        canvas = await html2canvas(targetEl, canvasOpts)
      } catch (innerErr) {
        console.warn('Direct target element capture failed, retrying with main content:', innerErr)
        try {
          const fallbackTarget = document.getElementById('main-content') || document.body
          canvas = await html2canvas(fallbackTarget, canvasOpts)
        } catch (tier2Err) {
          console.warn('html2canvas main content failed, trying SVG rasterization:', tier2Err)
          const svgDataUrl = await captureViaSvg(targetEl || document.body)
          if (svgDataUrl) {
            const newShot = {
              id: `shot-${Date.now()}`,
              dataUrl: svgDataUrl,
              section: section,
              page: location.pathname,
              timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            }
            setScreenshots([newShot])
            setCaptureError('')
            return
          }
          throw tier2Err
        }
      }

      if (!canvas) {
        throw new Error('Canvas rendering produced null')
      }

      // Downscale if overly wide to keep file lightweight (<350KB) while razor-sharp
      let outputCanvas = canvas
      const maxW = 1200
      if (canvas.width > maxW) {
        const scale = maxW / canvas.width
        const scaled = document.createElement('canvas')
        scaled.width = maxW
        scaled.height = Math.max(1, Math.round(canvas.height * scale))
        const ctx = scaled.getContext('2d')
        ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height)
        outputCanvas = scaled
      }

      let dataUrl = ''
      try {
        dataUrl = outputCanvas.toDataURL('image/jpeg', 0.85)
      } catch (toDataErr) {
        console.warn('Canvas export failed, trying SVG fallback:', toDataErr)
        const svgDataUrl = await captureViaSvg(targetEl || document.body)
        if (svgDataUrl) {
          dataUrl = svgDataUrl
        } else {
          throw toDataErr
        }
      }

      const newShot = {
        id: `shot-${Date.now()}`,
        dataUrl,
        section: section,
        page: location.pathname,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      }

      setScreenshots([newShot])
      setCaptureError('')
    } catch (err) {
      console.warn('All DOM screenshot tiers failed, generating clean telemetry snapshot:', err)
      try {
        const syntheticDataUrl = generateTelemetrySnapshot({
          ticketId: ticketId || `ASHR-TKT-${Math.floor(1000 + Math.random() * 9000)}`,
          errorId: errorId || 'ERR-TELEMETRY',
          pageName: getPageNameFromPath(location.pathname),
          pathname: location.pathname,
          section,
          telemetry: {
            browser: detectBrowser(),
            os: detectOS(),
            deviceType: detectDeviceType(),
            screenResolution: `${window.innerWidth} × ${window.innerHeight}`,
            appVersion: 'v2.8.4-production'
          }
        })
        setScreenshots([{
          id: `shot-${Date.now()}`,
          dataUrl: syntheticDataUrl,
          section: section,
          page: location.pathname,
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        }])
        setCaptureError('')
      } catch (synthErr) {
        setCaptureError('Automatic screenshot unavailable on this browser. You can still submit or attach a file.')
      }
    } finally {
      // Restore sensitive values and modal visibility
      originalMasks.forEach(({ el, val }) => {
        el.value = val
      })
      if (modalRoot) {
        modalRoot.style.visibility = ''
        modalRoot.style.display = prevModalDisplay
      }
      if (fabButton) {
        fabButton.style.visibility = ''
        fabButton.style.display = prevFabDisplay
      }
      setIsCapturing(false)
    }
  }

  // Handle manual additional file attachment
  const handleFileUpload = (e) => {
    const file = e.target.files && e.target.files[0]
    if (!file) return

    if (file.size > 5 * 1024 * 1024) {
      alert('File size exceeds 5MB limit. Please attach a smaller image or document.')
      return
    }

    const reader = new FileReader()
    reader.onload = (uploadEvt) => {
      const dataUrl = uploadEvt.target.result
      setScreenshots(prev => [
        ...prev,
        {
          id: `shot-${Date.now()}`,
          dataUrl,
          filename: file.name,
          section: 'Manual File Attachment',
          page: location.pathname,
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        }
      ])
    }
    reader.readAsDataURL(file)
  }

  // Handle Safe Page Navigation Workflow
  const handleNavigateToPage = (path) => {
    if (!path || path === 'current' || path === location.pathname) return
    // Save draft in sessionStorage
    try {
      sessionStorage.setItem('ashirwad_ticket_draft', JSON.stringify({
        ticketId,
        errorId,
        issueTitle,
        category,
        priority,
        details,
        selectedSection,
        userName,
        userEmail
      }))
    } catch (_) {}

    setIsOpen(false)
    navigate(path)
    setTimeout(() => {
      // Re-open on new page
      openReporter()
    }, 450)
  }

  // Submit Issue Report to Backend & Emailer
  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!issueTitle.trim()) {
      alert('Please provide an issue title or summary')
      return
    }

    if (!userEmail.trim() || !userEmail.includes('@')) {
      alert('Please enter a valid email address so we can send your ticket confirmation.')
      return
    }

    setIsSubmitting(true)
    setCaptureError('')

    const payload = {
      ticketId,
      errorId,
      userId: userId || 'anonymous_user',
      userName: userName.trim() || userEmail.split('@')[0],
      userEmail: userEmail.trim(),
      issueTitle: issueTitle.trim(),
      issueSummary: issueTitle.trim(),
      category,
      priority,
      details: details.trim(),
      pageUrl: telemetry.currentUrl || window.location.href,
      currentPage: location.pathname,
      pageName: telemetry.pageName || getPageNameFromPath(location.pathname),
      section: selectedSection,
      browser: telemetry.browser,
      os: telemetry.os,
      deviceType: telemetry.deviceType,
      screenResolution: telemetry.screenResolution,
      appVersion: telemetry.appVersion,
      screenshots: screenshots.map(s => s.dataUrl)
    }

    try {
      const res = await fetch(`${API_BASE}/api/settings/report-issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Server error while submitting issue')
      }

      // Do NOT save as ticket_* in localStorage!
      // Technical issue reports are sent directly to admin email and stored in database, not in Chat Assistance.
      try {
        const myIssues = JSON.parse(localStorage.getItem('my_reported_issues') || '[]')
        myIssues.unshift({
          ticketId: data.ticketId || ticketId,
          errorId: data.errorId || errorId,
          title: issueTitle.trim(),
          category,
          priority,
          status: 'Open',
          createdAt: new Date().toISOString()
        })
        localStorage.setItem('my_reported_issues', JSON.stringify(myIssues.slice(0, 30)))
      } catch (_) {}

      setSubmitSuccess({
        ticketId: data.ticketId || ticketId,
        errorId: data.errorId || errorId,
        message: data.message || 'Issue report and screenshot submitted successfully.'
      })
    } catch (err) {
      console.error('Issue submission error:', err)
      setCaptureError(err.message || 'Failed to submit report. Please check connection.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const copyTicketId = () => {
    if (!submitSuccess?.ticketId) return
    navigator.clipboard?.writeText(submitSuccess.ticketId)
    setCopiedId(true)
    setTimeout(() => setCopiedId(false), 2000)
  }

  const isMobile = telemetry.deviceType === 'Mobile'

  return (
    <>
      {/* MODAL LIGHTBOX OVERLAY FOR FULL SCREENSHOT INSPECTION */}
      {activeLightboxImage && (
        <div
          data-no-screenshot="true"
          onClick={() => setActiveLightboxImage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.88)',
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            backdropFilter: 'blur(8px)',
            cursor: 'zoom-out'
          }}
        >
          <div style={{ position: 'relative', maxWidth: '95vw', maxHeight: '90vh' }}>
            <img
              src={activeLightboxImage}
              alt="Full Resolution Screenshot"
              style={{
                maxWidth: '100%',
                maxHeight: '90vh',
                borderRadius: 8,
                boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
                border: '2px solid rgba(255,255,255,0.2)'
              }}
            />
            <button
              onClick={() => setActiveLightboxImage(null)}
              style={{
                position: 'absolute',
                top: -14,
                right: -14,
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: '#ff671f',
                color: '#fff',
                border: 'none',
                fontWeight: 900,
                fontSize: 16,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
              }}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ADVANCED ISSUE REPORTING MODAL */}
      {isOpen && (
        <div
          id="ashirwad-issue-modal-frame"
          data-no-screenshot="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.38)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            zIndex: 99998,
            display: 'flex',
            alignItems: isMobile ? 'flex-end' : 'center',
            justifyContent: 'center',
            padding: isMobile ? 0 : 20,
            fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
          }}
          onClick={(e) => {
            if (e.target.id === 'ashirwad-issue-modal-frame') setIsOpen(false)
          }}
        >
          <div
            style={{
              background: '#ffffff',
              width: '100%',
              maxWidth: 620,
              borderRadius: isMobile ? '24px 24px 0 0' : 20,
              boxShadow: '0 20px 50px -10px rgba(0, 0, 0, 0.16), 0 0 0 1px rgba(0, 0, 0, 0.05)',
              border: '1.5px solid #fed7aa',
              maxHeight: isMobile ? '88vh' : '90vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              animation: 'modalSlideUp 0.28s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                background: 'linear-gradient(180deg, #ffffff 0%, #fffaf5 100%)',
                padding: '16px 22px',
                borderBottom: '1.5px solid #fed7aa',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  background: '#ffffff',
                  border: '1.5px solid #fed7aa',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 3px 8px rgba(234, 88, 12, 0.12)',
                  flexShrink: 0
                }}>
                  <img
                    src="/image.webp"
                    alt="Ashirwad Enterprises"
                    width="32"
                    height="32"
                    onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }}
                    style={{ width: '86%', height: '86%', objectFit: 'contain', borderRadius: '50%' }}
                  />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 900, color: '#0f172a', letterSpacing: '0.1px', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ color: '#dc2626' }}>🚨</span> Report an Issue via Email
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                    Auto-screenshot & telemetry attached • Exclusively handled via direct email
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                style={{
                  background: '#f1f5f9',
                  border: '1px solid #e2e8f0',
                  color: '#475569',
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                  fontWeight: 900,
                  fontSize: 14,
                  transition: 'background 0.2s, color 0.2s'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#e2e8f0'
                  e.currentTarget.style.color = '#0f172a'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#f1f5f9'
                  e.currentTarget.style.color = '#475569'
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body (Scrollable) */}
            <div style={{ padding: '20px 22px', overflowY: 'auto', flex: 1 }}>
              {submitSuccess ? (
                /* SUCCESS CONFIRMATION STATE */
                <div style={{ textAlign: 'center', padding: '24px 12px' }}>
                  <div style={{
                    width: 64,
                    height: 64,
                    borderRadius: '50%',
                    background: '#dcfce7',
                    color: '#16a34a',
                    fontSize: 32,
                    display: 'grid',
                    placeItems: 'center',
                    margin: '0 auto 16px',
                    boxShadow: '0 8px 24px rgba(22, 163, 74, 0.2)'
                  }}>
                    ✓
                  </div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 19, fontWeight: 900, color: '#0f172a' }}>
                    Issue Report Dispatched via Email!
                  </h3>
                  <p style={{ margin: '0 0 16px', fontSize: 13, color: '#64748b', maxWidth: 440, marginLeft: 'auto', marginRight: 'auto', lineHeight: 1.5 }}>
                    Your report with attached screenshot has been delivered to <strong>ashirwadenterprisesbihar@gmail.com</strong> and a confirmation receipt was sent to <strong>{userEmail}</strong>.
                  </p>

                  <div style={{
                    background: '#f0fdf4',
                    border: '1.5px solid #bbf7d0',
                    borderRadius: 10,
                    padding: '10px 14px',
                    margin: '0 auto 18px',
                    maxWidth: 460,
                    textAlign: 'left'
                  }}>
                    <p style={{ margin: 0, fontSize: 12, color: '#166534', fontWeight: 700, lineHeight: 1.4 }}>
                      ✉️ <strong>Email-Only Support Channel:</strong> All review, diagnosis, and engineer responses for this ticket are conducted exclusively through direct email. Simply reply to the confirmation email to communicate directly with our team.
                    </p>
                  </div>

                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 10,
                    background: '#fffaf5',
                    padding: '8px 16px',
                    borderRadius: 12,
                    border: '1.5px dashed #fed7aa',
                    marginBottom: 24
                  }}>
                    <span style={{ fontSize: 12, color: '#64748b', fontWeight: 700 }}>Ticket Reference:</span>
                    <strong style={{ fontSize: 15, fontFamily: 'monospace', color: '#ea580c' }}>
                      {submitSuccess.ticketId}
                    </strong>
                    <button
                      type="button"
                      onClick={copyTicketId}
                      style={{
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        border: '1px solid #bfdbfe',
                        borderRadius: 6,
                        padding: '3px 8px',
                        fontSize: 11,
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      {copiedId ? '✓ Copied!' : 'Copy'}
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      style={{
                        padding: '12px 36px',
                        borderRadius: 10,
                        background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                        color: '#ffffff',
                        border: 'none',
                        fontWeight: 800,
                        fontSize: 14,
                        cursor: 'pointer',
                        boxShadow: '0 4px 14px rgba(234, 88, 12, 0.3)'
                      }}
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                /* REPORT FORM */
                <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
                  {/* Automatic Diagnostic Telemetry Card */}
                  <div style={{
                    padding: '12px 14px',
                    background: '#f8fafc',
                    borderRadius: 12,
                    border: '1.5px solid #e2e8f0',
                    fontSize: 11.5,
                    color: '#475569',
                    display: 'grid',
                    gap: 8
                  }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderBottom: '1px solid #e2e8f0',
                      paddingBottom: 6
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#334155', fontSize: 11, letterSpacing: '0.4px' }}>
                        <span>💻</span>
                        <span>AUTOMATIC DIAGNOSTIC TELEMETRY</span>
                      </div>
                      <span style={{
                        fontSize: 10,
                        fontWeight: 800,
                        color: '#16a34a',
                        background: '#dcfce7',
                        padding: '2px 8px',
                        borderRadius: 4,
                        letterSpacing: '0.3px'
                      }}>
                        SAFE • NO SECRETS
                      </span>
                    </div>

                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                      gap: '4px 12px',
                      fontSize: 12
                    }}>
                      <div>
                        <span style={{ color: '#64748b' }}>Browser: </span>
                        <strong style={{ color: '#0f172a' }}>{telemetry.browser}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>OS: </span>
                        <strong style={{ color: '#0f172a' }}>{telemetry.os}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>App Version: </span>
                        <strong style={{ color: '#0f172a' }}>{telemetry.appVersion}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Error ID: </span>
                        <strong style={{ color: '#dc2626', fontFamily: 'monospace' }}>{errorId}</strong>
                      </div>
                    </div>

                    <div style={{ fontSize: 11.5 }}>
                      <span style={{ color: '#64748b' }}>Current Page: </span>
                      <strong style={{ color: '#ea580c', fontFamily: 'monospace' }}>
                        {telemetry.pathname}
                      </strong>
                    </div>
                  </div>

                  {/* Page & Section Selector Bar */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                        AFFECTED PAGE
                      </label>
                      <select
                        value={selectedPage}
                        onChange={(e) => {
                          const val = e.target.value
                          setSelectedPage(val)
                          if (val !== 'current') {
                            handleNavigateToPage(val)
                          }
                        }}
                        style={{
                          width: '100%',
                          padding: '9px 11px',
                          borderRadius: 8,
                          border: '1.5px solid #cbd5e1',
                          fontSize: 12.5,
                          background: '#ffffff',
                          fontWeight: 600,
                          color: '#0f172a'
                        }}
                      >
                        {AVAILABLE_PAGES.map((p) => (
                          <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                      </select>
                      <p style={{ margin: '3px 0 0', fontSize: 10.5, color: '#64748b', fontFamily: 'monospace' }}>
                        Route: {location.pathname}
                      </p>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                        SPECIFIC SECTION / COMPONENT
                      </label>
                      <select
                        value={selectedSection}
                        onChange={(e) => {
                          const val = e.target.value
                          setSelectedSection(val)
                          captureCurrentView(val)
                        }}
                        style={{
                          width: '100%',
                          padding: '9px 11px',
                          borderRadius: 8,
                          border: '1.5px solid #cbd5e1',
                          fontSize: 12.5,
                          background: '#ffffff',
                          fontWeight: 600,
                          color: '#0f172a'
                        }}
                      >
                        {SECTIONS.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                      <p style={{ margin: '3px 0 0', fontSize: 10.5, color: '#64748b' }}>
                        Captured area updates automatically
                      </p>
                    </div>
                  </div>

                  {/* Screenshot Preview & Retake Bar */}
                  <div style={{
                    padding: 12,
                    background: '#fffaf5',
                    borderRadius: 12,
                    border: '1.5px solid #fed7aa'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 14 }}>📷</span>
                        <strong style={{ fontSize: 12, color: '#c2410c' }}>
                          Captured Screenshot ({screenshots.length})
                        </strong>
                        <span style={{
                          fontSize: 9.5,
                          fontWeight: 800,
                          color: '#ea580c',
                          background: '#ffedd5',
                          padding: '1px 5px',
                          borderRadius: 4
                        }}>
                          Auto Attached
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => captureCurrentView()}
                          disabled={isCapturing}
                          style={{
                            padding: '4px 10px',
                            background: '#ffffff',
                            color: '#c2410c',
                            border: '1px solid #fed7aa',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                        >
                          {isCapturing ? 'Snapping...' : '🔄 Retake'}
                        </button>

                        <label
                          style={{
                            padding: '4px 10px',
                            background: '#ffffff',
                            color: '#c2410c',
                            border: '1px solid #fed7aa',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                        >
                          📎 Attach File
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={handleFileUpload}
                            style={{ display: 'none' }}
                          />
                        </label>
                      </div>
                    </div>

                    {isCapturing ? (
                      <div style={{
                        height: 100,
                        background: '#ffffff',
                        borderRadius: 8,
                        border: '1px dashed #fed7aa',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6
                      }}>
                        <div style={{
                          width: 20,
                          height: 20,
                          border: '2px solid #ea580c',
                          borderTopColor: 'transparent',
                          borderRadius: '50%',
                          animation: 'spin 0.8s linear infinite'
                        }} />
                        <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
                          Capturing page and masking sensitive data...
                        </span>
                      </div>
                    ) : screenshots.length > 0 ? (
                      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
                        {screenshots.map((shot, idx) => (
                          <div
                            key={shot.id}
                            style={{
                              position: 'relative',
                              width: 130,
                              height: 80,
                              borderRadius: 8,
                              overflow: 'hidden',
                              border: '1.5px solid #fed7aa',
                              flexShrink: 0,
                              background: '#ffffff',
                              cursor: 'pointer',
                              boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
                            }}
                            onClick={() => setActiveLightboxImage(shot.dataUrl)}
                            title="Click to view full-size screenshot"
                          >
                            <img
                              src={shot.dataUrl}
                              alt={`Screenshot ${idx + 1}`}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                            <div style={{
                              position: 'absolute',
                              bottom: 0,
                              left: 0,
                              right: 0,
                              background: 'rgba(15, 23, 42, 0.75)',
                              color: '#fff',
                              fontSize: 9,
                              padding: '2px 4px',
                              textAlign: 'center',
                              fontWeight: 700
                            }}>
                              🔍 Zoom #{idx + 1}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setScreenshots(prev => prev.filter(s => s.id !== shot.id))
                              }}
                              style={{
                                position: 'absolute',
                                top: 3,
                                right: 3,
                                width: 18,
                                height: 18,
                                borderRadius: '50%',
                                background: '#dc2626',
                                color: '#ffffff',
                                border: 'none',
                                fontSize: 10,
                                fontWeight: 900,
                                cursor: 'pointer',
                                display: 'grid',
                                placeItems: 'center'
                              }}
                              title="Remove screenshot"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{
                        padding: '12px',
                        background: '#ffffff',
                        borderRadius: 8,
                        border: '1px dashed #fed7aa',
                        textAlign: 'center',
                        fontSize: 11,
                        color: '#64748b'
                      }}>
                        No screenshot attached yet. Click <strong>🔄 Retake</strong> or <strong>📎 Attach File</strong>.
                      </div>
                    )}
                  </div>

                  {/* Issue Summary / Title */}
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                      ISSUE TITLE / SUMMARY *
                    </label>
                    <input
                      type="text"
                      required
                      value={issueTitle}
                      onChange={(e) => setIssueTitle(e.target.value)}
                      placeholder="e.g. Payment failed during checkout or button did not respond"
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1.5px solid #cbd5e1',
                        fontSize: 13,
                        boxSizing: 'border-box',
                        color: '#0f172a',
                        fontWeight: 600
                      }}
                    />
                  </div>

                  {/* Category & Priority Selectors */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.2fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                        CATEGORY
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '9px 11px',
                          borderRadius: 8,
                          border: '1.5px solid #cbd5e1',
                          fontSize: 12.5,
                          background: '#ffffff',
                          fontWeight: 600,
                          color: '#0f172a'
                        }}
                      >
                        {CATEGORIES.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                        PRIORITY LEVEL
                      </label>
                      <div style={{ display: 'flex', gap: 5 }}>
                        {PRIORITIES.map(p => {
                          const isSel = priority === p.id
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setPriority(p.id)}
                              style={{
                                flex: 1,
                                padding: '7px 4px',
                                borderRadius: 6,
                                border: isSel ? `2px solid ${p.color}` : '1px solid #cbd5e1',
                                background: isSel ? p.bg : '#ffffff',
                                color: isSel ? p.color : '#64748b',
                                fontSize: 11,
                                fontWeight: 800,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              {p.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* What Happened / Steps to Reproduce */}
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                      WHAT HAPPENED? (STEPS TO REPRODUCE)
                    </label>
                    <textarea
                      rows={3}
                      value={details}
                      onChange={(e) => setDetails(e.target.value)}
                      placeholder="Please describe what you clicked, any error message shown, or expected behavior..."
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1.5px solid #cbd5e1',
                        fontSize: 12.5,
                        boxSizing: 'border-box',
                        color: '#0f172a',
                        resize: 'vertical'
                      }}
                    />
                  </div>

                  {/* Reporter Contact Info */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                        YOUR NAME / BUSINESS NAME
                      </label>
                      <input
                        type="text"
                        value={userName}
                        onChange={(e) => setUserName(e.target.value)}
                        placeholder="Ashirwad Partner / Customer"
                        style={{
                          width: '100%',
                          padding: '8px 11px',
                          borderRadius: 8,
                          border: '1.5px solid #cbd5e1',
                          fontSize: 12.5,
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                        EMAIL FOR TICKET RECEIPT *
                      </label>
                      <input
                        type="email"
                        required
                        value={userEmail}
                        onChange={(e) => setUserEmail(e.target.value)}
                        placeholder="yourname@gmail.com"
                        style={{
                          width: '100%',
                          padding: '8px 11px',
                          borderRadius: 8,
                          border: '1.5px solid #cbd5e1',
                          fontSize: 12.5,
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>
                  </div>

                  {captureError && (
                    <div style={{
                      padding: '8px 12px',
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderRadius: 8,
                      color: '#dc2626',
                      fontSize: 11.5,
                      fontWeight: 700
                    }}>
                      ⚠️ {captureError}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div style={{
                    display: 'flex',
                    gap: 12,
                    marginTop: 6,
                    paddingTop: 12,
                    borderTop: '1px solid #e2e8f0',
                    alignItems: 'center'
                  }}>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      style={{
                        padding: '11px 20px',
                        borderRadius: 10,
                        background: '#ffffff',
                        color: '#475569',
                        border: '1.5px solid #cbd5e1',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      style={{
                        flex: 1,
                        padding: '11px 24px',
                        borderRadius: 10,
                        background: isSubmitting ? '#94a3b8' : 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                        color: '#ffffff',
                        border: 'none',
                        fontSize: 13.5,
                        fontWeight: 800,
                        cursor: isSubmitting ? 'not-allowed' : 'pointer',
                        boxShadow: '0 4px 14px rgba(234, 88, 12, 0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8
                      }}
                    >
                      {isSubmitting ? (
                        <>
                          <div style={{
                            width: 16,
                            height: 16,
                            border: '2px solid #ffffff',
                            borderTopColor: 'transparent',
                            borderRadius: '50%',
                            animation: 'spin 0.8s linear infinite'
                          }} />
                          Dispatching Report via Email...
                        </>
                      ) : (
                        '✉️ Submit Report & Send Email'
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global CSS Animation Helpers */}
      <style>{`
        @keyframes modalSlideUp {
          from { opacity: 0; transform: translateY(16px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </>
  )
}
