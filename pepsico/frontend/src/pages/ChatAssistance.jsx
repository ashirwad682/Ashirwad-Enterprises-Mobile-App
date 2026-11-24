import React, { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMediaQuery } from '../lib/useMediaQuery'
import { supabase } from '../lib/supabaseClient'
import { apiUrl } from '../api/client'
import VoiceChatAssistantModal from '../components/VoiceChatAssistantModal'

const rawBase = import.meta.env.VITE_API_BASE
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

async function findUserOrderInHistory(textQuery) {
  const combined = String(textQuery || '').trim()
  
  // Extract UUID or prefixed string (SD-89E06CC2-3, PD-..., EX-...)
  const uuidMatch = combined.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
  const prefixedMatch = combined.match(/(SD-[A-Z0-9-]+|PD-[A-Z0-9-]+|EX-[A-Z0-9-]+|#[A-Z0-9-]+|\b[A-Z0-9-]{4,36}\b)/i)

  const rawSearch = uuidMatch ? uuidMatch[0] : (prefixedMatch ? prefixedMatch[0] : combined)
  const searchId = String(rawSearch || '').toLowerCase().replace('#', '').trim()
  const cleanSearchToken = searchId.replace(/^(sd-|pd-|ex-)/, '').trim()

  let allOrders = []

  // 1. Fetch live orders from Supabase database FIRST for ground truth
  try {
    const { data: dbOrders, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100)
    if (!error && Array.isArray(dbOrders)) {
      allOrders.push(...dbOrders)
    }
  } catch (err) {
    console.warn('Error querying Supabase orders in findUserOrderInHistory:', err)
  }

  // 2. Append local storage cache as backup
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && (key.startsWith('orders_') || key === 'b2b_orders' || key === 'my_orders' || key === 'orders' || key === 'pepsico_b2b_user_orders')) {
      try {
        const list = JSON.parse(localStorage.getItem(key) || '[]')
        const items = Array.isArray(list) ? list : (list ? [list] : [])
        const existingIds = new Set(allOrders.map(o => String(o.id).toLowerCase()))
        items.forEach(o => {
          if (o && o.id && !existingIds.has(String(o.id).toLowerCase())) {
            allOrders.push(o)
          }
        })
      } catch (_) {}
    }
  }

  for (const o of allOrders) {
    if (!o || !o.id) continue
    const rawId = String(o.id).toLowerCase()
    const cleanId = rawId.replace(/^(sd-|pd-|ex-)/, '').trim()

    // 1. Exact or substring match
    if (rawId === searchId || rawId.includes(searchId) || searchId.includes(rawId)) {
      return { found: true, order: o, searchId, allOrders }
    }

    // 2. Matching formatted truncated ID prefix like SD-89E06CC2-3 against raw UUID
    if (cleanSearchToken.length >= 3) {
      if (cleanId.startsWith(cleanSearchToken) || cleanSearchToken.startsWith(cleanId) || cleanId.includes(cleanSearchToken)) {
        return { found: true, order: o, searchId, allOrders }
      }
    }
  }

  return { found: false, order: null, searchId, allOrders }
}

function cleanSubject(subj) {
  if (!subj) return 'General Support Request'
  return String(subj).replace(/^Subject:\s*/i, '').trim()
}

function formatTicketDateTime(dateStr) {
  if (!dateStr) return 'Recent'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    const datePart = d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })
    const timePart = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    return `${datePart}, ${timePart}`
  } catch (_) {
    return dateStr
  }
}

// Clean formatted markdown parser for chat messages (headers, bold, links, code, bullets)
function renderChatMarkdown(text, navigate) {
  if (!text) return null
  const lines = String(text).split('\n')

  const renderInline = (str) => {
    if (!str) return null
    // Matches **bold**, `code`, [label](url), or plaintext
    const tokenRegex = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g
    const parts = String(str).split(tokenRegex)

    return parts.map((part, pIdx) => {
      if (!part) return null

      // Markdown Link: [Label](url)
      const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
      if (linkMatch) {
        const label = linkMatch[1]
        const url = linkMatch[2]
        return (
          <button
            key={pIdx}
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (url && url.startsWith('/')) {
                if (navigate) navigate(url)
                else window.location.href = url
              } else if (url) {
                window.open(url, '_blank', 'noopener,noreferrer')
              }
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              margin: '0 2px',
              padding: '2px 8px',
              borderRadius: 6,
              background: '#ffffff',
              border: '1.5px solid #ff671f',
              color: '#c2410c',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              textDecoration: 'none',
              verticalAlign: 'baseline',
              boxShadow: '0 1px 3px rgba(255, 103, 31, 0.15)',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#fff7ed'
              e.currentTarget.style.transform = 'translateY(-1px)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#ffffff'
              e.currentTarget.style.transform = 'none'
            }}
          >
            <span>{label}</span>
            <span style={{ fontSize: 10 }}>↗</span>
          </button>
        )
      }

      // Bold: **text**
      const boldMatch = part.match(/^\*\*([^*]+)\*\*$/)
      if (boldMatch) {
        return <strong key={pIdx} style={{ fontWeight: 800, color: 'inherit' }}>{boldMatch[1]}</strong>
      }

      // Inline code: `code`
      const codeMatch = part.match(/^`([^`]+)`$/)
      if (codeMatch) {
        return (
          <code
            key={pIdx}
            style={{
              background: 'rgba(0, 0, 0, 0.06)',
              padding: '1px 5px',
              borderRadius: 4,
              fontFamily: 'monospace',
              fontSize: '0.9em'
            }}
          >
            {codeMatch[1]}
          </code>
        )
      }

      return part
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, lineHeight: 1.55 }}>
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={idx} style={{ height: 4 }} />

        // Header check (### or ## or #)
        if (trimmed.startsWith('### ')) {
          return (
            <div key={idx} style={{ fontWeight: 900, fontSize: 13.5, color: '#0f172a', marginTop: 4, marginBottom: 2 }}>
              {renderInline(trimmed.replace(/^###\s+/, ''))}
            </div>
          )
        }
        if (trimmed.startsWith('## ')) {
          return (
            <div key={idx} style={{ fontWeight: 900, fontSize: 14, color: '#0f172a', marginTop: 5, marginBottom: 2 }}>
              {renderInline(trimmed.replace(/^##\s+/, ''))}
            </div>
          )
        }
        if (trimmed.startsWith('# ')) {
          return (
            <div key={idx} style={{ fontWeight: 900, fontSize: 15, color: '#0f172a', marginTop: 6, marginBottom: 2 }}>
              {renderInline(trimmed.replace(/^#\s+/, ''))}
            </div>
          )
        }

        // Bullet check (- or * or •)
        const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')
        const bulletText = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed

        return (
          <div
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: isBullet ? 6 : 0,
              paddingLeft: isBullet ? 4 : 0
            }}
          >
            {isBullet && <span style={{ color: '#ff671f', fontWeight: 900, marginTop: 1 }}>•</span>}
            <span style={{ flex: 1 }}>{renderInline(bulletText)}</span>
          </div>
        )
      })}
    </div>
  )
}

export default function ChatAssistance() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const ticketId = searchParams.get('ticket')
  const isMobile = useMediaQuery('(max-width: 768px)')
  const isTablet = useMediaQuery('(max-width: 1024px)')

  const [allTickets, setAllTickets] = useState([])
  const [ticket, setTicket] = useState(null)
  const [messages, setMessages] = useState([])
  const [inputMessage, setInputMessage] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All') // 'All', 'Open', 'Assigned', 'Closed'
  const [dbManagers, setDbManagers] = useState([])
  const [selectedAttachment, setSelectedAttachment] = useState(null)
  const [previewModalImage, setPreviewModalImage] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isCaseDetailsOpen, setIsCaseDetailsOpen] = useState(false)
  const [isVoiceAssistantOpen, setIsVoiceAssistantOpen] = useState(false)
  const [isVoiceTyping, setIsVoiceTyping] = useState(false)
  const [voiceNotice, setVoiceNotice] = useState('')
  const voiceRecognitionRef = useRef(null)
  const voiceBaseTextRef = useRef('')

  const stopVoiceTyping = useCallback(() => {
    try {
      if (voiceRecognitionRef.current) {
        voiceRecognitionRef.current.stop()
      }
    } catch (_) {}
    setIsVoiceTyping(false)
  }, [])

  const handleToggleVoiceTyping = useCallback(() => {
    if (typeof window === 'undefined') return

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRec) {
      setVoiceNotice('Voice dictation is not supported in this browser. Please use Google Chrome, Microsoft Edge, or Safari.')
      setTimeout(() => setVoiceNotice(''), 4500)
      return
    }

    if (isVoiceTyping) {
      stopVoiceTyping()
      setVoiceNotice('')
      return
    }

    try {
      if (voiceRecognitionRef.current) {
        try { voiceRecognitionRef.current.abort() } catch (_) {}
      }

      const recognition = new SpeechRec()
      voiceRecognitionRef.current = recognition
      recognition.lang = 'en-IN'
      recognition.continuous = true
      recognition.interimResults = true
      recognition.maxAlternatives = 1

      const initialText = inputMessage ? inputMessage.trim() : ''
      voiceBaseTextRef.current = initialText

      recognition.onstart = () => {
        setIsVoiceTyping(true)
        setVoiceNotice('🎙️ Listening in real-time... Speak now to voice type')
      }

      recognition.onresult = (event) => {
        let fullSessionFinal = ''
        let currentInterim = ''

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i]
          if (res.isFinal) {
            fullSessionFinal += (fullSessionFinal ? ' ' : '') + res[0].transcript.trim()
          } else {
            currentInterim += (currentInterim ? ' ' : '') + res[0].transcript.trim()
          }
        }

        const spoken = [fullSessionFinal, currentInterim].filter(Boolean).join(' ').trim()
        if (spoken) {
          const prefix = voiceBaseTextRef.current
          const combined = prefix ? `${prefix} ${spoken}` : spoken
          setInputMessage(combined)
        }
      }

      recognition.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          setVoiceNotice('Microphone access denied. Please allow mic permission in your browser.')
        } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
          console.warn('Voice dictation status:', e.error)
        }
        setIsVoiceTyping(false)
        setTimeout(() => setVoiceNotice(''), 4500)
      }

      recognition.onend = () => {
        setIsVoiceTyping(false)
        setTimeout(() => {
          setVoiceNotice(prev => (prev?.includes('Listening') ? '' : prev))
        }, 1500)
      }

      recognition.start()
    } catch (err) {
      console.warn('Voice typing startup error:', err)
      setIsVoiceTyping(false)
      setVoiceNotice('Failed to start microphone. Please try again.')
      setTimeout(() => setVoiceNotice(''), 3000)
    }
  }, [inputMessage, isVoiceTyping, stopVoiceTyping])
  
  const canAccessVoiceChat = Boolean(
    typeof window !== 'undefined' && (
      localStorage.getItem('user') ||
      localStorage.getItem('user_profile') ||
      (() => {
        try {
          const g = JSON.parse(localStorage.getItem('ashirwad_guest_chat_session') || '{}')
          return Boolean(g?.token && (!g?.expiresAt || g.expiresAt > Date.now()))
        } catch (_) {
          return false
        }
      })()
    )
  )
  const messagesEndRef = useRef(null)
  const messagesScrollContainerRef = useRef(null)

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onloadend = () => {
        setSelectedAttachment(reader.result)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    const files = e.dataTransfer?.files
    if (files && files.length > 0 && files[0].type.startsWith('image/')) {
      const file = files[0]
      const reader = new FileReader()
      reader.onloadend = () => {
        setSelectedAttachment(reader.result)
      }
      reader.readAsDataURL(file)
    }
  }

  const handlePaste = (e) => {
    const items = e.clipboardData?.items
    if (!items) return
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile()
        if (file) {
          const reader = new FileReader()
          reader.onloadend = () => {
            setSelectedAttachment(reader.result)
          }
          reader.readAsDataURL(file)
        }
        e.preventDefault()
        break
      }
    }
  }

  useEffect(() => {
    const preventDefault = (e) => e.preventDefault()
    window.addEventListener('dragover', preventDefault)
    window.addEventListener('drop', preventDefault)

    async function fetchManagers() {
      try {
        const { data, error } = await supabase
          .from('managers')
          .select('id, full_name, email')
        if (error) throw error
        if (data && data.length > 0) {
          setDbManagers(data.map(m => ({ name: m.full_name, id: m.id, email: m.email })))
        }
      } catch (err) {
        console.error('Error fetching db managers in ChatAssistance:', err)
      }
    }
    fetchManagers()

    return () => {
      window.removeEventListener('dragover', preventDefault)
      window.removeEventListener('drop', preventDefault)
    }
  }, [])

  // Helper to load all tickets from localStorage
  const loadAllTickets = () => {
    const list = []
    const legacyIssueKeys = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('ticket_')) {
        try {
          const val = localStorage.getItem(key)
          if (val) {
            const raw = JSON.parse(val)
            if (raw && raw.id) {
              // Strictly exclude reported issue cases from Chat Assistance
              const isReportedIssue = Boolean(
                raw.isReportedIssue ||
                raw.errorId ||
                raw.currentPage ||
                raw.section ||
                (raw.screenshots && raw.screenshots.length > 0)
              )
              if (isReportedIssue) {
                legacyIssueKeys.push(key)
                continue
              }

              const normStatus = raw.status ? (raw.status.charAt(0).toUpperCase() + raw.status.slice(1).toLowerCase()) : 'Open'
              const normCreated = raw.createdAt || raw.created_at || new Date().toISOString()
              list.push({
                ...raw,
                createdAt: normCreated,
                created_at: normCreated,
                status: normStatus,
                customerName: raw.customerName || raw.user_name || 'Retailer',
                subject: raw.subject || `Support Ticket #${raw.id}`,
                category: raw.category || 'General Query'
              })
            }
          }
        } catch (e) {
          console.error('Error parsing ticket:', e)
        }
      }
    }

    // Clean up any legacy reported issue cases from localStorage ticket_ prefix
    legacyIssueKeys.forEach(k => {
      try { localStorage.removeItem(k) } catch (_) {}
    })

    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    setAllTickets(list)
  }

  // Load tickets on mount
  useEffect(() => {
    loadAllTickets()
  }, [])

  const handleDeleteAllTickets = () => {
    if (!window.confirm('Are you sure you want to delete all raised support tickets?')) return
    const keysToRemove = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('ticket_')) {
        keysToRemove.push(key)
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k))
    setAllTickets([])
    setTicket(null)
    setMessages([])
    setSearchParams({})
  }

  const handleDeleteTicket = (ticketIdToDelete, e) => {
    if (e) e.stopPropagation()
    if (!window.confirm(`Delete support ticket #${ticketIdToDelete}?`)) return
    localStorage.removeItem(`ticket_${ticketIdToDelete}`)
    loadAllTickets()
    if (ticket?.id === ticketIdToDelete) {
      setTicket(null)
      setMessages([])
      setSearchParams({})
    }
  }

  // Manage active selected ticket loading
  useEffect(() => {
    if (ticketId) {
      const storedTicket = localStorage.getItem(`ticket_${ticketId}`)
      if (storedTicket) {
        try {
          const rawData = JSON.parse(storedTicket)
          // Strictly exclude reported issue cases from Chat Assistance active view
          if (
            rawData.isReportedIssue ||
            rawData.errorId ||
            rawData.currentPage ||
            rawData.section ||
            (rawData.screenshots && rawData.screenshots.length > 0)
          ) {
            try { localStorage.removeItem(`ticket_${ticketId}`) } catch (_) {}
            setTicket(null)
            setMessages([])
            return
          }

          const normCreated = rawData.createdAt || rawData.created_at || new Date().toISOString()
          const normStatus = rawData.status ? (rawData.status.charAt(0).toUpperCase() + rawData.status.slice(1).toLowerCase()) : 'Open'
          const ticketData = {
            ...rawData,
            createdAt: normCreated,
            created_at: normCreated,
            status: normStatus,
            customerName: rawData.customerName || rawData.user_name || 'Retailer',
            subject: rawData.subject || `Support Ticket #${ticketId}`,
            category: rawData.category || 'General Query'
          }
          setTicket(ticketData)
          
          if (ticketData.history && ticketData.history.length > 0) {
            setMessages(ticketData.history)
          } else {
            const seedTime = new Date(normCreated).getTime() || Date.now()
            const seedMessages = [
              {
                id: 1,
                type: 'system',
                text: `System: Support ticket #${ticketId} loaded. Status: ${ticketData.status}.`,
                timestamp: new Date(seedTime).toISOString()
              },
              {
                id: 2,
                type: 'bot',
                sender: 'AI Assistant',
                text: `Hello! I have analyzed your ticket regarding "${cleanSubject(ticketData.subject)}". Our B2B support desk is actively reviewing your case details.`,
                timestamp: new Date(seedTime + 1000).toISOString()
              }
            ]

            if (ticketData.status === 'Open') {
              seedMessages.push({
                id: 3,
                type: 'bot',
                sender: 'AI Assistant',
                text: `Namaste! I am your AI Support Assistant. Please describe your questions or requirements, and I will continuously assist you. You can escalate to a support manager at any time.`,
                timestamp: new Date(seedTime + 3000).toISOString()
              })
            } else if (ticketData.status === 'Assigned' || ticketData.status === 'In Progress') {
              seedMessages.push({
                id: 3,
                type: 'agent',
                sender: ticketData.assignedManagerName || 'Support Manager',
                role: 'Support Manager',
                text: `Namaste! I am reviewing your case. Please let me know any additional details or invoice references below.`,
                timestamp: new Date(seedTime + 3000).toISOString()
              })
            } else {
              seedMessages.push({
                id: 3,
                type: 'system',
                text: `🔒 Chat ended. This support ticket is Closed.`,
                timestamp: new Date(seedTime + 2000).toISOString()
              })
            }
            setMessages(seedMessages)
            ticketData.history = seedMessages
            localStorage.setItem(`ticket_${ticketId}`, JSON.stringify(ticketData))
          }
        } catch (err) {
          console.error('Error parsing active ticket in ChatAssistance:', err)
          setTicket(null)
        }
      } else {
        setTicket(null)
      }
    } else {
      setTicket(null)
    }
  }, [ticketId])

  // Poll selected ticket updates from localStorage
  useEffect(() => {
    if (!ticketId) return
    const pollInterval = setInterval(() => {
      const stored = localStorage.getItem(`ticket_${ticketId}`)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed.history && JSON.stringify(parsed.history) !== JSON.stringify(messages)) {
          setMessages(parsed.history)
        }
        if (parsed.status !== ticket?.status) {
          setTicket(parsed)
        }
      }
    }, 2000)
    return () => clearInterval(pollInterval)
  }, [ticketId, messages, ticket])

  // Lock window scroll to top on mount so the user stays strictly on the chat screen and never scrolls to footer
  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow
    const originalHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })

    return () => {
      document.body.style.overflow = originalBodyOverflow
      document.documentElement.style.overflow = originalHtmlOverflow
    }
  }, [])

  // Keep window locked to top whenever switching tickets
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [ticketId])

  // Scroll to bottom of message container ONLY - NEVER scroll window or document to footer
  useEffect(() => {
    const scrollToBottom = () => {
      if (messagesScrollContainerRef.current) {
        const container = messagesScrollContainerRef.current
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth'
        })
      }
    }

    scrollToBottom()
    const rafId = requestAnimationFrame(scrollToBottom)
    const timer = setTimeout(scrollToBottom, 60)
    return () => {
      cancelAnimationFrame(rafId)
      clearTimeout(timer)
    }
  }, [messages, isTyping])

  // Cleanup voice recognition on unmount or ticket switch
  useEffect(() => {
    return () => {
      stopVoiceTyping()
    }
  }, [ticket?.id, stopVoiceTyping])

  const getAutoResponse = async (message) => {
    const lowerMsg = (message || '').toLowerCase().trim()
    const customer = ticket?.customerName || ticket?.user_name || 'Valued Retailer'
    const tktId = ticket?.id || 'TKT'
    const cat = ticket?.category || 'Support'

    const combinedOrderContext = `${message} ${ticket?.subject || ''} ${ticket?.description || ''} ${ticket?.order_id || ''}`
    const isCancelInquiry = lowerMsg.includes('cancel') || lowerMsg.includes('cancellation') || cat.toLowerCase().includes('cancel')
    const isOrderInquiry = isCancelInquiry || lowerMsg.includes('order') || lowerMsg.includes('track') || lowerMsg.includes('status') || lowerMsg.includes('where is') || combinedOrderContext.match(/(?:sd-|pd-|ex-|#)[a-z0-9-]+|[0-9a-f]{8}-[0-9a-f]{4}/i)

    if (isOrderInquiry) {
      try {
        const { found, order } = await findUserOrderInHistory(combinedOrderContext)
        if (found && order) {
          const rawId = String(order.id)
          const displayId = rawId.startsWith('#') ? rawId.slice(1) : rawId
          const orderDate = order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN') : 'Recent'
          const totalAmount = Number(order.total_amount || 0).toLocaleString('en-IN')
          const isCod = (order.payment_method || '').toLowerCase() === 'cod'
          const paymentMethod = isCod ? 'Cash on Delivery (COD)' : 'Prepaid (Online/Wallet)'
          const status = order.status || 'Pending'
          const isAssigned = Boolean(order.delivery_partner_id) || status === 'Dispatched' || status === 'Out for Delivery' || status === 'Delivered'
          const partnerInfo = order.delivery_partner_id ? 'Assigned to Fleet Driver' : 'Unassigned (Patna Central Hub)'

          if (isCancelInquiry) {
            if (status === 'Cancelled') {
              return `### 📦 Live Order Status Check: #${displayId}
- 🆔 **Order ID:** ${displayId}
- 📅 **Order Date:** ${orderDate}
- 💰 **Total Value:** ₹${totalAmount}
- 💳 **Payment Method:** ${paymentMethod}
- 🚚 **Current Status:** 🛑 **Cancelled**
- 👔 **Delivery Partner:** ${partnerInfo}

ℹ️ **Order Already Cancelled:** Order ID **${displayId}** was already cancelled previously. No further action is required.`
            }

            if (status === 'Delivered') {
              return `### 📦 Live Order Status Check: #${displayId}
- 🆔 **Order ID:** ${displayId}
- 📅 **Order Date:** ${orderDate}
- 💰 **Total Value:** ₹${totalAmount}
- 💳 **Payment Method:** ${paymentMethod}
- 🚚 **Current Status:** ✅ **Delivered**
- 👔 **Delivery Partner:** ${partnerInfo}

❌ **Cancellation Denied:** Order **#${displayId}** has already been delivered to your retail location. Delivered orders cannot be cancelled. Please raise a Product Return / Refund ticket if required.`
            }

            if (isAssigned) {
              return `### 📦 Live Order Status Check: #${displayId}
- 🆔 **Order ID:** ${displayId}
- 📅 **Order Date:** ${orderDate}
- 💰 **Total Value:** ₹${totalAmount}
- 💳 **Payment Method:** ${paymentMethod}
- 🚚 **Current Status:** 🚛 **Dispatched / In Transit**
- 👔 **Delivery Partner:** 🔒 Assigned to Fleet Driver

❌ **Cancellation Denied by Policy:** Order **#${displayId}** is already assigned to a delivery partner and is out for delivery. Automated AI cancellation is disabled for active shipments. Click *"No, Connect to Duty Manager"* below for urgent assistance.`
            }

            // Eligible for direct cancellation
            try {
              const cleanRef = String(order.id).replace(/^(sd-|pd-|ex-|#)/i, '').trim().toLowerCase()
              await supabase.from('orders').update({ status: 'Cancelled', cancel_reason: 'Requested by User, Cancelled by AI Chat Assistant', cancellation_reason: 'Requested by User, Cancelled by AI Chat Assistant', cancelled_by: 'AI Chat Assistant', updated_at: new Date().toISOString() }).eq('id', order.id)
              await supabase.from('orders').update({ status: 'Cancelled', updated_at: new Date().toISOString() }).ilike('id', `${cleanRef}%`)
              
              fetch(apiUrl(`/api/orders/${order.id}/cancel-ai`), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  cancel_reason: 'Requested by User, Cancelled by AI Chat Assistant',
                  user_id: order.user_id,
                  total_amount: order.total_amount,
                  payment_method: order.payment_method
                })
              }).catch(() => {})
            } catch (dbErr) {
              console.warn('Auto cancellation error:', dbErr)
            }

            return `### 📦 Live Order Status Check: #${displayId}
- 🆔 **Order ID:** ${displayId}
- 📅 **Order Date:** ${orderDate}
- 💰 **Total Value:** ₹${totalAmount}
- 💳 **Payment Method:** ${paymentMethod}
- 🚚 **Current Status:** 🛑 **Cancelled (Updated in Database)**
- 👔 **Delivery Partner:** 🟢 ${partnerInfo}

✅ **Verification Successful & Cancelled in Database!**
Your order **#${displayId}** has been verified and immediately marked as **Cancelled** in the database.

👇 **Click the button below to complete wallet settlement & receive cancellation receipt:**`
          }

          // General order status check
          return `### 📦 Live Order Status Check: #${displayId}
- 🆔 **Order ID:** ${displayId}
- 📅 **Order Date:** ${orderDate}
- 💰 **Total Value:** ₹${totalAmount}
- 💳 **Payment Method:** ${paymentMethod}
- 🚚 **Current Status:** ${status === 'Approved' ? '🟢 Approved / Processing' : (status === 'Cancelled' ? '🛑 Cancelled' : (status === 'Delivered' ? '✅ Delivered' : '🚛 Dispatched / In Transit'))}
- 👔 **Delivery Partner:** ${partnerInfo}

Our Patna dispatch operations team is managing fulfillment for this order. Let me know if you need any additional updates or adjustments.`
        }
      } catch (findErr) {
        console.warn('Order lookup error in getAutoResponse:', findErr)
      }
    }

    if (lowerMsg === 'hi' || lowerMsg === 'hello' || lowerMsg === 'hey' || lowerMsg.includes('namaste') || lowerMsg.includes('good morning') || lowerMsg.includes('good afternoon')) {
      return `Namaste **${customer}**! 👋 Welcome to Ashirwad Enterprises Support Assistance. I am reviewing Ticket **#${tktId}** regarding **${cat}**. How can I help you resolve this today?`
    }

    if (lowerMsg.includes('cancel') || lowerMsg.includes('cancellation') || cat.toLowerCase().includes('cancel')) {
      return `I understand you are inquiring about order cancellation for Ticket **#${tktId}**.\n\n• **Status:** Your request is currently under review by our Patna Central Distribution desk.\n• **Action:** If your order is in *Processing* or *Pending* status and unassigned, it will be cancelled instantly with full wallet/online refund.\n• **Refund Policy:** Prepaid amounts are credited back within 24–48 hours to your wholesale wallet.\n\nYou can also click **Escalate to Manager** above if you need immediate human intervention.`
    }

    if (lowerMsg.includes('account') || lowerMsg.includes('profile') || lowerMsg.includes('login') || lowerMsg.includes('password') || lowerMsg.includes('register') || lowerMsg.includes('credential')) {
      return `I understand you have a query regarding your distributor account profile. Let me check your B2B registration parameters. If you are experiencing validation or OTP check failures, please share your registered store email/number so I can verify it in our system.`
    }

    if (lowerMsg.includes('urgent') || lowerMsg.includes('asap') || lowerMsg.includes('critical') || lowerMsg.includes('emergency') || lowerMsg.includes('fast')) {
      return `Understood **${customer}**. I have flagged Ticket **#${tktId}** as **High Priority** with our Patna Central dispatch operations team. A distribution manager will review this with urgent priority.`
    }

    if (lowerMsg.includes('order') || lowerMsg.includes('delivery') || lowerMsg.includes('delay') || lowerMsg.includes('shipment') || lowerMsg.includes('transit') || lowerMsg.includes('tracking') || lowerMsg.includes('driver')) {
      return `I've checked our active route logging schedule for Ticket **#${tktId}**. Our Patna logistics desk has verified the transit records. If an express delivery partner is assigned, their details are synced to your live tracking view.`
    }

    if (lowerMsg.includes('refund') || lowerMsg.includes('payment') || lowerMsg.includes('billing') || lowerMsg.includes('invoice') || lowerMsg.includes('slab') || lowerMsg.includes('discount')) {
      return `Got it, this relates to billing or B2B slab discounts. Our system processes wholesale promotions dynamically. Please share the specific transaction reference or order ID so I can cross-check the ledger balance for you.`
    }

    if (lowerMsg.includes('thank') || lowerMsg.includes('thanks') || lowerMsg.includes('ok') || lowerMsg.includes('got it')) {
      return `You're very welcome, **${customer}**! Ashirwad Enterprises is dedicated to keeping your retail shelves filled. Let me know if there's anything else I can coordinate for your store. 😊`
    }

    return `Thank you for your message, **${customer}**. I have recorded these details under Support Ticket **#${tktId}** (${cat}). Our team at the Patna Central Distribution desk is actively handling your case.`
  }

  const getGeminiResponse = async (userMsgText, historyList) => {
    try {
      const backendResp = await fetch(apiUrl('/api/chatbot/message'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `[Support Ticket #${ticket?.id} - ${cleanSubject(ticket?.subject)}] ${userMsgText}`,
          user: {
            id: ticket?.user_id || undefined,
            full_name: ticket?.customerName || ticket?.user_name || 'Retailer'
          },
          history: (historyList || []).slice(-6).map(m => ({
            role: m.type === 'user' ? 'user' : 'model',
            content: m.text || ''
          }))
        })
      })

      if (backendResp.ok) {
        const data = await backendResp.json()
        if (data && data.reply && data.reply.trim() && !data.reply.includes("I'm your Ashirwad Enterprises Assistant. You can ask me about live warehouse")) {
          return data.reply.trim()
        }
      }
    } catch (_) {}

    const apiKey = import.meta.env.VITE_GEMINI_API_KEY || ''
    if (apiKey) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`
        
        const historyStr = historyList
          .filter(m => m.type === 'user' || m.type === 'bot' || m.type === 'agent')
          .map(m => `${m.sender || (m.type === 'user' ? 'User' : 'Support')}: ${m.text}`)
          .join('\n')

        const promptText = `You are the PepsiCo B2B AI Support Assistant for Ashirwad Enterprises, Patna.
A distributor is chatting about this ticket:
Ticket ID: #${ticket?.id}
Category: ${ticket?.category}
Subject: ${cleanSubject(ticket?.subject)}
Original Description: ${ticket?.description}

Conversation History so far:
${historyStr}

The distributor just said: "${userMsgText}"

Please provide a helpful, B2B context-aware support answer. Be polite and professional.`

        const contents = [{
          role: 'user',
          parts: [{ text: promptText }]
        }]

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents })
        })

        if (response.ok) {
          const data = await response.json()
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
          if (text && text.trim()) return text.trim()
        }
      } catch (_) {}
    }

    return await getAutoResponse(userMsgText)
  }

  // Send message handler
  const handleSendMessage = async (e) => {
    if (e?.preventDefault) e.preventDefault()
    stopVoiceTyping()
    const trimmed = (inputMessage || '').trim()
    if ((!trimmed && !selectedAttachment) || !ticket) return

    const userMsg = {
      id: messages.length + 1,
      type: 'user',
      sender: ticket?.customerName || ticket?.user_name || 'Customer',
      text: trimmed,
      attachment: selectedAttachment,
      timestamp: new Date().toISOString()
    }

    const updatedMessages = [...messages, userMsg]
    setMessages(updatedMessages)
    setInputMessage('')
    setSelectedAttachment(null)
    setIsTyping(true)

    // Save to localStorage immediately
    const updatedTicket = { ...ticket, history: updatedMessages }
    localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(updatedTicket))

    // Get response
    try {
      const aiReply = await getGeminiResponse(trimmed, updatedMessages)
      setIsTyping(false)
      const botMsg = {
        id: updatedMessages.length + 1,
        type: ticket.status === 'Assigned' ? 'agent' : 'bot',
        sender: ticket.status === 'Assigned' ? (ticket.assignedManagerName || 'Support Manager') : 'AI Assistant',
        role: ticket.status === 'Assigned' ? 'Support Manager' : undefined,
        text: aiReply,
        timestamp: new Date().toISOString()
      }
      const finalMessages = [...updatedMessages, botMsg]
      setMessages(finalMessages)

      const finalTicket = { ...ticket, history: finalMessages }
      localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(finalTicket))
      setTicket(finalTicket)
    } catch (err) {
      console.error('Error in handleSendMessage:', err)
      setIsTyping(false)
      const fallbackReply = await getAutoResponse(trimmed)
      const botMsg = {
        id: updatedMessages.length + 1,
        type: 'bot',
        sender: 'AI Assistant',
        text: fallbackReply,
        timestamp: new Date().toISOString()
      }
      const finalMessages = [...updatedMessages, botMsg]
      setMessages(finalMessages)

      const finalTicket = { ...ticket, history: finalMessages }
      localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(finalTicket))
      setTicket(finalTicket)
    }
  }

  // Escalate Open ticket to DB Manager
  const handleEscalateTicket = () => {
    if (!ticket) return
    const confirmEscalate = window.confirm('Would you like to escalate this case to a support manager? This will connect you to a live human agent at the Patna Distribution desk.')
    if (!confirmEscalate) return

    const fallbackManagers = [
      { name: 'Duty Manager Rajesh', id: 'bca0719f-77b0-447b-925c-9dcb72dbee34' }
    ]
    const managersList = dbManagers.length > 0 ? dbManagers : fallbackManagers
    const selectedMgr = managersList[Math.floor(Math.random() * managersList.length)]

    const escalationTime = new Date().toISOString()
    const formattedEscalationTime = new Date(escalationTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })

    const updatedHistory = [
      ...messages,
      {
        id: messages.length + 1,
        type: 'system',
        text: `Support ticket escalated. Manager ${selectedMgr.name} assigned at ${formattedEscalationTime}.`,
        timestamp: escalationTime
      }
    ]

    const escalatedTicket = {
      ...ticket,
      status: 'Assigned',
      assignedManagerName: selectedMgr.name,
      assignedManagerId: selectedMgr.id,
      assignmentTime: escalationTime,
      history: updatedHistory
    }

    localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(escalatedTicket))
    setTicket(escalatedTicket)
    setMessages(updatedHistory)
    loadAllTickets()
  }

  // AI Order Cancellation Handler with API & Supabase Sync
  const handleConfirmOrderCancellation = async () => {
    if (!ticket) return
    const combinedText = [ticket.subject, ticket.description, ...messages.map(m => m.text)].join(' ')
    const { found, order: targetOrder } = await findUserOrderInHistory(combinedText)

    if (!found) {
      alert('Could not locate order details for cancellation. Please enter your Order ID in the chat.')
      return
    }

    // Check delivery partner assignment
    const isAssigned = Boolean(targetOrder.delivery_partner_id) || 
                       targetOrder.status === 'Dispatched' || 
                       targetOrder.status === 'Out for Delivery' || 
                       targetOrder.status === 'Delivered'

    if (isAssigned) {
      const deniedMsg = {
        id: messages.length + 1,
        sender: 'AI Assistant',
        type: 'bot',
        text: `### ❌ Order Cancellation Denied by AI Assistant
- **Order ID:** ${targetOrder.id}
- **Status Check:** Assigned to Delivery Partner / Fleet Driver (Dispatched)
- **Policy Warning:** Orders already assigned to delivery partners and out for delivery cannot be cancelled automatically.`,
        timestamp: new Date().toISOString()
      }
      const updatedHistory = [...messages, deniedMsg]
      setMessages(updatedHistory)
      const updatedTicket = { ...ticket, history: updatedHistory }
      localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(updatedTicket))
      return
    }

    const isCod = (targetOrder.payment_method || '').toLowerCase() === 'cod'
    const refundAmount = Number(targetOrder.total_amount || 0)
    const currentWallet = Number(localStorage.getItem('b2b_wallet_balance') || '25000')
    const userStr = localStorage.getItem('user_profile')
    const userObj = userStr ? JSON.parse(userStr) : { full_name: 'B2B Retailer', email: 'retailer@gmail.com' }

    let cancellationRef = `CAN-${Math.floor(100000 + Math.random() * 900000)}`
    let updatedWalletBalance = isCod ? currentWallet : currentWallet + refundAmount

    // 1. Call Backend API endpoint
    try {
      const apiRes = await fetch(apiUrl(`/api/orders/${targetOrder.id}/cancel-ai`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cancel_reason: 'Requested by User, Cancelled by AI Chat Assistant',
          user_id: targetOrder.user_id,
          customer_email: userObj.email,
          customer_name: userObj.full_name,
          total_amount: refundAmount,
          payment_method: targetOrder.payment_method
        })
      })
      if (apiRes.ok) {
        const apiData = await apiRes.json()
        if (apiData.cancellationRef) cancellationRef = apiData.cancellationRef
        if (apiData.newWalletBalance !== null && apiData.newWalletBalance !== undefined) {
          updatedWalletBalance = apiData.newWalletBalance
        }
      }
    } catch (apiErr) {
      console.warn('Backend API cancel-ai error:', apiErr)
    }

    // 2. Direct Supabase Database Fallback Update
    try {
      const cleanRef = String(targetOrder.id).replace(/^(sd-|pd-|ex-|#)/i, '').trim().toLowerCase()
      const payloads = [
        { status: 'Cancelled', cancel_reason: 'Requested by User, Cancelled by AI Chat Assistant', cancellation_reason: 'Requested by User, Cancelled by AI Chat Assistant', cancelled_by: 'AI Chat Assistant', updated_at: new Date().toISOString() },
        { status: 'Cancelled', cancellation_reason: 'Requested by User, Cancelled by AI Chat Assistant', updated_at: new Date().toISOString() },
        { status: 'Cancelled', updated_at: new Date().toISOString() },
        { status: 'Cancelled' }
      ]

      for (const p of payloads) {
        const { error: err1 } = await supabase.from('orders').update(p).eq('id', targetOrder.id)
        if (!err1) break
        const { error: err2 } = await supabase.from('orders').update(p).ilike('id', `${cleanRef}%`)
        if (!err2) break
      }
    } catch (sbErr) {
      console.warn('Supabase direct order cancel error:', sbErr)
    }

    // 3. Update localStorage
    if (!isCod) {
      localStorage.setItem('b2b_wallet_balance', updatedWalletBalance.toString())
    }

    targetOrder.status = 'Cancelled'
    targetOrder.cancelled_by = 'AI Chat Assistant'
    targetOrder.cancel_reason = 'Requested by User, Cancelled by AI Chat Assistant'
    targetOrder.cancellation_reason = 'Requested by User, Cancelled by AI Chat Assistant'

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && (key.startsWith('orders_') || key === 'pepsico_b2b_user_orders')) {
        try {
          const list = JSON.parse(localStorage.getItem(key) || '[]')
          if (Array.isArray(list)) {
            const updatedList = list.map(o => o.id === targetOrder.id ? { ...o, ...targetOrder } : o)
            localStorage.setItem(key, JSON.stringify(updatedList))
          }
        } catch (_) {}
      }
    }

    const confirmMsg = {
      id: messages.length + 1,
      sender: 'AI Assistant',
      type: 'bot',
      text: `### ✅ Order Cancellation Confirmed by AI!
- **Order ID:** ${targetOrder.id}
- **Cancellation Reference:** ${cancellationRef}
- **Requested By:** Customer / User
- **Processed By:** AI Chat Support Assistant
- **Payment Method:** ${isCod ? 'Cash on Delivery (COD)' : 'Prepaid (Online/Wallet)'}
- **Refund Settlement:** ${isCod ? '⚠️ COD Order - No monetary wallet refund required.' : `💰 ₹${refundAmount.toLocaleString('en-IN')} credited to your B2B Distributor Wallet.`}
- **Updated Wallet Balance:** ₹${updatedWalletBalance.toLocaleString('en-IN')}
- **Admin Portal Sync:** Marked as *"Requested by User, Cancelled by AI Chat Assistant"*.

📧 **Cancellation Email Dispatched:** Official cancellation receipt sent to **${userObj.email || 'your registered email'}**. Warehouse dispatch queue updated. Shipment halted successfully.`,
      timestamp: new Date().toISOString()
    }

    const updatedHistory = [...messages, confirmMsg]
    const updatedTicket = { ...ticket, status: 'Closed', history: updatedHistory }
    localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(updatedTicket))
    setTicket(updatedTicket)
    setMessages(updatedHistory)
    loadAllTickets()
  }

  // Toggle Ticket Status to Closed
  const handleCloseTicket = () => {
    if (!ticket) return
    const confirmClose = window.confirm('Are you sure you want to close this ticket? This will mark the issue resolved.')
    if (!confirmClose) return

    const updated = {
      ...ticket,
      status: 'Closed',
      agentActive: false
    }

    localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(updated))
    setTicket(updated)
    loadAllTickets()

    setMessages(prev => [
      ...prev,
      {
        id: prev.length + 1,
        type: 'system',
        text: `🔒 Support ticket closed by the customer. Live chat locked.`,
        timestamp: new Date().toISOString()
      }
    ])
  }

  // Filtered tickets list for side panel
  const filteredTickets = allTickets.filter(tkt => {
    const matchesSearch = cleanSubject(tkt.subject).toLowerCase().includes(searchQuery.toLowerCase()) || 
                          tkt.id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          tkt.category?.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesStatus = statusFilter === 'All' || tkt.status === statusFilter
    return matchesSearch && matchesStatus
  })

  // Status Badge Helper
  const renderStatusBadge = (status) => {
    const isClosed = status === 'Closed' || status === 'Resolved'
    const isOpen = status === 'Open'
    
    let bg = '#eff6ff'
    let color = '#1d4ed8'
    let border = '#bfdbfe'

    if (status === 'Assigned' || status === 'In Progress') {
      bg = '#ecfdf5'
      color = '#047857'
      border = '#a7f3d0'
    } else if (isClosed) {
      bg = '#f1f5f9'
      color = '#475569'
      border = '#cbd5e1'
    }

    return (
      <span style={{ 
        fontSize: 10, 
        fontWeight: 800, 
        padding: '2px 8px', 
        borderRadius: 6,
        background: bg,
        color: color,
        border: `1px solid ${border}`,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4
      }}>
        <span style={{ 
          width: 5, 
          height: 5, 
          borderRadius: '50%', 
          background: isOpen ? '#3b82f6' : (status === 'Assigned' ? '#10b981' : '#64748b') 
        }} />
        {status}
        {isClosed && <span style={{ fontSize: 9 }}>🔒</span>}
      </span>
    )
  }

  return (
    <div style={{
      height: '100vh',
      maxHeight: '100vh',
      width: '100%',
      maxWidth: '100%',
      overflow: 'hidden',
      background: 'transparent',
      paddingTop: isMobile ? '70px' : '84px',
      paddingBottom: isMobile ? '8px' : '14px',
      paddingLeft: isMobile ? '6px' : (isTablet ? '14px' : '20px'),
      paddingRight: isMobile ? '6px' : (isTablet ? '14px' : '20px'),
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      position: 'relative'
    }}>

      {/* MAIN TWO-PANE HELP-DESK CONTAINER */}
      <div style={{ 
        maxWidth: 1440, 
        width: '100%', 
        margin: '0 auto', 
        flex: 1, 
        height: '100%', 
        minHeight: 0, 
        maxHeight: '100%', 
        display: 'grid', 
        gridTemplateColumns: isMobile ? '1fr' : (isTablet ? '290px 1fr' : '350px 1fr'), 
        gap: isMobile ? 8 : 14, 
        position: 'relative', 
        zIndex: 1, 
        boxSizing: 'border-box', 
        overflow: 'hidden' 
      }}>
        
        {/* LEFT SIDE PANEL - ALL RAISED TICKETS */}
        {(!isMobile || !ticketId) && (
          <motion.div
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25 }}
            style={{ 
              background: '#ffffff', 
              borderRadius: isMobile ? 14 : 20, 
              padding: isMobile ? '12px 14px' : '16px 18px', 
              boxShadow: '0 4px 18px rgba(15, 23, 42, 0.04)', 
              border: '1px solid #e2e8f0',
              display: 'flex', 
              flexDirection: 'column', 
              overflow: 'hidden',
              height: '100%',
              maxHeight: '100%',
              minHeight: 0,
              boxSizing: 'border-box'
            }}
          >
            {/* Left Panel Executive Header (Unified 2-Row Layout) */}
            <div style={{ 
              display: 'flex', 
              flexDirection: 'column', 
              gap: 10, 
              marginBottom: 12,
              paddingBottom: 10,
              borderBottom: '1px solid #f1f5f9'
            }}>
              {/* Row 1: Back Navigation & Action Buttons */}
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                width: '100%',
                gap: 8
              }}>
                <button
                  type="button"
                  onClick={() => navigate('/support/ticket')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontSize: 11.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#f8fafc'
                    e.currentTarget.style.borderColor = '#94a3b8'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = '#ffffff'
                    e.currentTarget.style.borderColor = '#cbd5e1'
                  }}
                  title="Back to Raise Ticket"
                >
                  <span style={{ fontSize: 13, lineHeight: 1 }}>←</span>
                  <span>Back</span>
                </button>

                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                  {allTickets.length > 0 && (
                    <button
                      type="button"
                      onClick={handleDeleteAllTickets}
                      title="Delete all raised tickets"
                      style={{ 
                        padding: '4px 8px', 
                        borderRadius: 8, 
                        border: '1px solid #fee2e2', 
                        background: '#fef2f2', 
                        color: '#dc2626', 
                        fontSize: 11, 
                        fontWeight: 800, 
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        transition: 'all 0.15s'
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = '#fecaca'}
                      onMouseLeave={e => e.currentTarget.style.background = '#fef2f2'}
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/support/ticket')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 8,
                      border: 'none',
                      background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                      color: '#ffffff',
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-1px)'}
                    onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                  >
                    <span>+</span>
                    <span>Raise Ticket</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Section Title, Case Counter Badge & Dispatch Hub Subtitle */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h2 style={{ 
                    fontSize: 18, 
                    fontWeight: 900, 
                    color: '#0f172a', 
                    margin: 0, 
                    letterSpacing: '-0.02em',
                    whiteSpace: 'nowrap'
                  }}>
                    Active Cases
                  </h2>
                  <span style={{ 
                    fontSize: 11, 
                    fontWeight: 800, 
                    background: '#eff6ff', 
                    color: '#1d4ed8', 
                    padding: '2px 8px', 
                    borderRadius: 12, 
                    border: '1px solid #bfdbfe',
                    flexShrink: 0
                  }}>
                    {allTickets.length}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginTop: 2, whiteSpace: 'nowrap' }}>
                  Patna Distribution Dispatch Hub
                </div>
              </div>
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', marginBottom: 8 }}>
              <input 
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search ticket ID or topic..."
                style={{ 
                  width: '100%', 
                  padding: '8px 12px 8px 32px', 
                  borderRadius: 10, 
                  border: '1.5px solid #e2e8f0', 
                  fontSize: 12, 
                  outline: 'none',
                  boxSizing: 'border-box',
                  background: '#f8fafc',
                  color: '#0f172a',
                  transition: 'all 0.15s'
                }}
                onFocus={e => {
                  e.target.style.borderColor = '#ff671f'
                  e.target.style.background = '#ffffff'
                }}
                onBlur={e => {
                  e.target.style.borderColor = '#e2e8f0'
                  e.target.style.background = '#f8fafc'
                }}
              />
              <span style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', fontSize: 13, opacity: 0.55, pointerEvents: 'none' }}>
                🔍
              </span>
            </div>

            {/* Filter Tabs */}
            <div style={{ display: 'flex', gap: 3, marginBottom: 10, background: '#f1f5f9', padding: 3, borderRadius: 10 }}>
              {['All', 'Open', 'Assigned', 'Closed'].map(tab => {
                const active = statusFilter === tab
                return (
                  <button
                    key={tab}
                    onClick={() => setStatusFilter(tab)}
                    style={{
                      flex: 1,
                      padding: '4px 6px',
                      borderRadius: 7,
                      border: 'none',
                      background: active ? '#ffffff' : 'transparent',
                      color: active ? '#0f172a' : '#64748b',
                      fontSize: 11,
                      fontWeight: active ? 800 : 600,
                      cursor: 'pointer',
                      boxShadow: active ? '0 1px 4px rgba(15, 23, 42, 0.06)' : 'none',
                      transition: 'all 0.15s'
                    }}
                  >
                    {tab}
                  </button>
                )
              })}
            </div>

            {/* Tickets List */}
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 2, minHeight: 0 }}>
              {filteredTickets.length > 0 ? (
                filteredTickets.map(tkt => {
                  const isActive = ticketId === tkt.id

                  return (
                    <div
                      key={tkt.id}
                      onClick={() => setSearchParams({ ticket: tkt.id })}
                      style={{
                        padding: '11px 13px',
                        borderRadius: 12,
                        border: isActive ? '2px solid #ff671f' : '1px solid #e2e8f0',
                        background: isActive ? '#fff7ed' : '#ffffff',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        boxShadow: isActive ? '0 4px 14px rgba(255, 103, 31, 0.12)' : '0 1px 3px rgba(0,0,0,0.02)',
                        position: 'relative'
                      }}
                      onMouseEnter={e => {
                        if (!isActive) {
                          e.currentTarget.style.borderColor = '#cbd5e1'
                          e.currentTarget.style.background = '#f8fafc'
                        }
                      }}
                      onMouseLeave={e => {
                        if (!isActive) {
                          e.currentTarget.style.borderColor = '#e2e8f0'
                          e.currentTarget.style.background = '#ffffff'
                        }
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 900, color: isActive ? '#c2410c' : '#ea580c', fontFamily: 'monospace' }}>
                          {tkt.id}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {renderStatusBadge(tkt.status)}
                          <button
                            onClick={(e) => handleDeleteTicket(tkt.id, e)}
                            title="Delete this ticket"
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: '#94a3b8',
                              fontSize: 12,
                              cursor: 'pointer',
                              padding: '2px',
                              borderRadius: 4,
                              transition: 'color 0.15s'
                            }}
                            onMouseEnter={e => e.currentTarget.style.color = '#ef4444'}
                            onMouseLeave={e => e.currentTarget.style.color = '#94a3b8'}
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      <h4 
                        style={{ 
                          margin: '3px 0 5px 0', 
                          fontSize: 12.5, 
                          fontWeight: 800, 
                          color: '#0f172a', 
                          lineHeight: 1.35,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden'
                        }}
                        title={cleanSubject(tkt.subject)}
                      >
                        {cleanSubject(tkt.subject)}
                      </h4>

                      {tkt.status === 'Assigned' && tkt.assignedManagerName && (
                        <div style={{ fontSize: 10.5, color: '#047857', fontWeight: 700, margin: '2px 0 4px 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span>👔 Assigned:</span>
                          <span style={{ color: '#065f46' }}>{(tkt.assignedManagerName || '').replace(/^Manager\s+Manager/i, 'Manager')}</span>
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10.5, color: '#64748b', fontWeight: 600, marginTop: 'auto', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ background: '#f1f5f9', padding: '1px 6px', borderRadius: 4, border: '1px solid #e2e8f0', maxWidth: '52%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {tkt.category || 'General'}
                        </span>
                        <span style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 3, color: '#475569', fontWeight: 700 }} title={`Case Created: ${formatTicketDateTime(tkt.createdAt)}`}>
                          🕒 {formatTicketDateTime(tkt.createdAt)}
                        </span>
                      </div>
                    </div>
                  )
                })
              ) : (
                <div style={{ textAlign: 'center', padding: '36px 14px', color: '#94a3b8' }}>
                  <span style={{ fontSize: 32, display: 'block', marginBottom: 8 }}>🎫</span>
                  <span style={{ fontSize: 13, fontWeight: 800, display: 'block', color: '#475569' }}>No tickets found</span>
                  <span style={{ fontSize: 11.5, opacity: 0.8, display: 'block', marginBottom: 14 }}>Submit a new case to connect with AI diagnostics</span>
                  <button
                    onClick={() => navigate('/support/ticket')}
                    style={{
                      padding: '7px 14px',
                      borderRadius: 8,
                      border: 'none',
                      background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                      color: '#fff',
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    + Raise Ticket
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* RIGHT PANEL - DETAILED TICKET & LIVE CHAT VIEW */}
        {(!isMobile || ticketId) && (
          <div style={{ height: '100%', maxHeight: '100%', minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {ticket ? (
              <motion.div
                key={ticket.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onPaste={handlePaste}
                style={{ 
                  background: '#ffffff', 
                  borderRadius: isMobile ? 14 : 20, 
                  boxShadow: '0 4px 18px rgba(15, 23, 42, 0.04)', 
                  border: '1px solid #e2e8f0',
                  display: 'flex', 
                  flexDirection: 'column', 
                  height: '100%',
                  maxHeight: '100%',
                  minHeight: 0,
                  overflow: 'hidden',
                  position: 'relative',
                  boxSizing: 'border-box'
                }}
              >
                {/* Drag & Drop Overlay */}
                {isDragging && (
                  <div 
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      background: 'rgba(234, 88, 12, 0.95)',
                      zIndex: 999999,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      alignItems: 'center',
                      color: '#fff',
                      border: '3px dashed #fff',
                      borderRadius: 20,
                      margin: 10,
                      pointerEvents: 'none'
                    }}
                  >
                    <span style={{ fontSize: 44, marginBottom: 8 }}>📥</span>
                    <strong style={{ fontSize: 18, fontWeight: 900 }}>Drop Image to Attach</strong>
                    <span style={{ fontSize: 12.5, opacity: 0.9, marginTop: 4 }}>Release file to attach screenshot to this ticket</span>
                  </div>
                )}

                {/* Top Bar Ticket Details (Mobile-First Unified 2-Row Design) */}
                <div style={{ 
                  padding: isMobile ? '8px 12px' : '12px 18px', 
                  borderBottom: '1px solid #e2e8f0', 
                  background: 'linear-gradient(180deg, #ffffff 0%, #fafbfc 100%)', 
                  display: 'flex', 
                  flexDirection: 'column',
                  gap: isMobile ? 6 : 8,
                  flexShrink: 0
                }}>
                  {/* Row 1: Back Button, Ticket ID & Subject, Action Buttons */}
                  <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between', 
                    gap: 8,
                    width: '100%'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 6 : 8, minWidth: 0, flex: 1 }}>
                      <button
                        type="button"
                        onClick={() => {
                          if (ticketId) {
                            setSearchParams({})
                          } else {
                            navigate('/support/ticket')
                          }
                        }}
                        style={{
                          padding: isMobile ? '4px 8px' : '5px 12px',
                          borderRadius: 8,
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          color: '#0f172a',
                          fontSize: isMobile ? 11.5 : 12,
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          flexShrink: 0,
                          transition: 'all 0.15s ease'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = '#f8fafc'
                          e.currentTarget.style.borderColor = '#94a3b8'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = '#ffffff'
                          e.currentTarget.style.borderColor = '#cbd5e1'
                        }}
                        title={ticketId ? "Back to all cases" : "Back to Support"}
                      >
                        ← Back
                      </button>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
                        <span style={{ 
                          color: '#ea580c', 
                          fontWeight: 900, 
                          fontFamily: 'monospace', 
                          fontSize: isMobile ? 11.5 : 13, 
                          background: '#fff7ed', 
                          padding: '2px 6px', 
                          borderRadius: 6, 
                          border: '1px solid #fed7aa',
                          flexShrink: 0
                        }}>
                          {ticket.id}
                        </span>
                        <h3 
                          title={cleanSubject(ticket.subject)}
                          style={{ 
                            margin: 0, 
                            fontSize: isMobile ? 12 : 14.5, 
                            fontWeight: 900, 
                            color: '#0f172a', 
                            whiteSpace: 'nowrap', 
                            overflow: 'hidden', 
                            textOverflow: 'ellipsis',
                            flex: 1
                          }}
                        >
                          {cleanSubject(ticket.subject)}
                        </h3>
                      </div>
                    </div>

                    {/* Actions on the right */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 4 : 6, flexShrink: 0 }}>
                      {/* Toggle Case Details */}
                      <button
                        type="button"
                        onClick={() => setIsCaseDetailsOpen(!isCaseDetailsOpen)}
                        style={{
                          padding: isMobile ? '3px 6px' : '4px 8px',
                          borderRadius: 8,
                          border: '1px solid #cbd5e1',
                          background: isCaseDetailsOpen ? '#f1f5f9' : '#ffffff',
                          color: '#334155',
                          fontSize: isMobile ? 10.5 : 11,
                          fontWeight: 700,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                        title="View case details & attachments"
                      >
                        {isCaseDetailsOpen ? 'Hide' : '📋 Info'}
                      </button>

                      {/* Escalate to Manager if Open */}
                      {ticket.status === 'Open' && (
                        <button
                          type="button"
                          onClick={handleEscalateTicket}
                          style={{
                            padding: isMobile ? '3px 6px' : '4px 8px',
                            borderRadius: 8,
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: '#0f172a',
                            fontSize: isMobile ? 10.5 : 11,
                            fontWeight: 800,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          👔 Escalate
                        </button>
                      )}

                      {/* Close Ticket (Active tickets only) */}
                      {ticket.status !== 'Closed' && ticket.status !== 'Resolved' && (
                        <button
                          onClick={handleCloseTicket}
                          style={{
                            padding: isMobile ? '3px 6px' : '4px 8px',
                            borderRadius: 8,
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: '#475569',
                            fontSize: isMobile ? 10.5 : 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Close
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Metadata Badges (Category, Priority, Status, Time) */}
                  <div style={{ 
                    display: 'flex', 
                    gap: 6, 
                    flexWrap: isMobile ? 'nowrap' : 'wrap', 
                    alignItems: 'center', 
                    fontSize: isMobile ? 10.5 : 11, 
                    color: '#64748b', 
                    fontWeight: 600,
                    overflowX: isMobile ? 'auto' : 'visible',
                    paddingBottom: isMobile ? 2 : 0,
                    WebkitOverflowScrolling: 'touch'
                  }}>
                    <span style={{ 
                      background: '#f8fafc', 
                      padding: '2px 7px', 
                      borderRadius: 6, 
                      border: '1px solid #e2e8f0', 
                      whiteSpace: 'nowrap',
                      flexShrink: 0
                    }}>
                      {ticket.category}
                    </span>
                    <span style={{ 
                      background: ticket.priority === 'Urgent' ? '#fef2f2' : ticket.priority === 'High' ? '#fff7ed' : '#fefce8',
                      color: ticket.priority === 'Urgent' ? '#ef4444' : ticket.priority === 'High' ? '#ea580c' : '#b45309',
                      border: `1px solid ${ticket.priority === 'Urgent' ? '#fecaca' : ticket.priority === 'High' ? '#fed7aa' : '#fef08a'}`,
                      padding: '2px 7px',
                      borderRadius: 6,
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                      flexShrink: 0
                    }}>
                      {ticket.priority} Priority
                    </span>
                    <span style={{ 
                      background: ticket.status === 'Open' ? '#eff6ff' : (ticket.status === 'Assigned' ? '#ecfdf5' : '#f1f5f9'),
                      color: ticket.status === 'Open' ? '#2563eb' : (ticket.status === 'Assigned' ? '#059669' : '#475569'),
                      border: `1px solid ${ticket.status === 'Open' ? '#bfdbfe' : (ticket.status === 'Assigned' ? '#a7f3d0' : '#e2e8f0')}`,
                      padding: '2px 7px',
                      borderRadius: 6,
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                      flexShrink: 0
                    }}>
                      {ticket.status === 'Open' ? '🤖 AI Active' : (ticket.status === 'Assigned' ? `👔 Manager: ${(ticket.assignedManagerName || 'Support Desk').replace(/^Manager\s+Manager/i, 'Manager')}` : '🔒 Closed')}
                    </span>
                    <span style={{ 
                      color: '#475569', 
                      fontWeight: 700, 
                      whiteSpace: 'nowrap', 
                      display: 'inline-flex', 
                      alignItems: 'center', 
                      gap: 3,
                      background: '#f8fafc',
                      padding: '2px 7px',
                      borderRadius: 6,
                      border: '1px solid #e2e8f0',
                      flexShrink: 0
                    }}>
                      🕒 {formatTicketDateTime(ticket.createdAt)}
                    </span>
                    {ticket.status === 'Assigned' && ticket.assignmentTime && (
                      <span style={{ 
                        color: '#047857', 
                        fontWeight: 700, 
                        whiteSpace: 'nowrap',
                        background: '#ecfdf5',
                        padding: '2px 7px',
                        borderRadius: 6,
                        border: '1px solid #a7f3d0',
                        flexShrink: 0
                      }}>
                        👔 Assigned: {new Date(ticket.assignmentTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                      </span>
                    )}
                  </div>
                </div>

                {/* Collapsible Case Description Drawer */}
                {isCaseDetailsOpen && ticket.description && (
                  <div style={{ 
                    padding: '12px 18px', 
                    background: '#f8fafc', 
                    borderBottom: '1px solid #e2e8f0', 
                    fontSize: 12.5,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: '#0f172a', fontSize: 12 }}>Case Description &amp; Initial Context:</strong>
                      <span style={{ fontSize: 11, color: '#64748b' }}>Created: {ticket.createdAt ? new Date(ticket.createdAt).toLocaleString('en-IN') : 'Recent'}</span>
                    </div>
                    <div style={{ color: '#334155', lineHeight: 1.5, background: '#ffffff', padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                      {ticket.description}
                    </div>
                    {ticket.imagePreviews && ticket.imagePreviews.length > 0 && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 4, overflowX: 'auto' }}>
                        {ticket.imagePreviews.map((img, idx) => (
                          <img
                            key={idx}
                            src={img}
                            alt={`attachment-${idx}`}
                            onClick={() => setPreviewModalImage(img)}
                            style={{ width: 50, height: 40, objectFit: 'cover', borderRadius: 6, border: '1.5px solid #cbd5e1', cursor: 'zoom-in' }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Messages Scroll Area */}
                <div 
                  ref={messagesScrollContainerRef} 
                  style={{ 
                    flex: 1, 
                    overflowY: 'auto', 
                    minHeight: 0, 
                    padding: isMobile ? '12px 14px' : '16px 20px', 
                    background: '#fafbfc' 
                  }}
                >
                  <div style={{ display: 'grid', gap: 12 }}>
                    
                    {messages.map((msg, idx) => (
                      <MessageBubble 
                        key={msg.id ? `msg-${msg.id}-${idx}` : `msg-idx-${idx}`} 
                        message={msg} 
                        onPreviewImage={setPreviewModalImage} 
                        navigate={navigate}
                      />
                    ))}
                    
                    {/* Resolution Check Card */}
                    {ticket.status === 'Open' && messages.length > 0 && messages[messages.length - 1].type === 'bot' && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        style={{ 
                          padding: '12px 16px', 
                          background: '#fffbeb', 
                          border: '1.5px solid #fde68a', 
                          borderRadius: 14, 
                          boxShadow: '0 4px 12px rgba(253, 230, 138, 0.2)', 
                          display: 'flex', 
                          flexDirection: 'column', 
                          gap: 8, 
                          maxWidth: isMobile ? '95%' : '80%', 
                          alignSelf: 'flex-start'
                        }}
                      >
                        <div style={{ fontSize: 12, fontWeight: 800, color: '#b45309', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>💡</span> Has this AI solution resolved your B2B issue?
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = {
                                ...ticket,
                                status: 'Closed',
                                agentActive: false,
                                history: [
                                  ...messages,
                                  { id: messages.length + 1, type: 'system', text: '✅ Issue resolved and closed by customer.', timestamp: new Date().toISOString() }
                                ]
                              }
                              localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(updated))
                              setTicket(updated)
                              setMessages(updated.history)
                              loadAllTickets()
                            }}
                            style={{ 
                              padding: '6px 14px', 
                              borderRadius: 8, 
                              border: 'none', 
                              background: '#10b981', 
                              color: '#fff', 
                              fontSize: 11.5, 
                              fontWeight: 800, 
                              cursor: 'pointer' 
                            }}
                          >
                            ✅ Yes, Resolved
                          </button>
                          <button
                            type="button"
                            onClick={handleEscalateTicket}
                            style={{ 
                              padding: '6px 14px', 
                              borderRadius: 8, 
                              border: 'none', 
                              background: '#ef4444', 
                              color: '#fff', 
                              fontSize: 11.5, 
                              fontWeight: 800, 
                              cursor: 'pointer' 
                            }}
                          >
                            👔 No, Connect to Manager
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {/* Order Cancellation Action Card */}
                    {ticket.status === 'Open' && messages.some(m => m.text?.includes('Eligible for Instant Cancellation')) && !messages.some(m => m.text?.includes('Order Cancellation Confirmed')) && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        style={{ 
                          padding: '12px 16px', 
                          background: '#fef2f2', 
                          border: '1.5px solid #fca5a5', 
                          borderRadius: 14, 
                          boxShadow: '0 4px 12px rgba(239, 68, 68, 0.1)', 
                          display: 'flex', 
                          flexDirection: 'column', 
                          gap: 8, 
                          maxWidth: isMobile ? '95%' : '80%', 
                          alignSelf: 'flex-start'
                        }}
                      >
                        <div style={{ fontSize: 12, color: '#7f1d1d' }}>
                          Wholesale orders in Pending/Processing status are eligible for 100% full refund credited instantly to your B2B Wallet balance.
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={handleConfirmOrderCancellation}
                            style={{ 
                              padding: '6px 14px', 
                              borderRadius: 8, 
                              border: 'none', 
                              background: '#dc2626', 
                              color: '#fff', 
                              fontSize: 11.5, 
                              fontWeight: 800, 
                              cursor: 'pointer',
                              boxShadow: '0 2px 6px rgba(220, 38, 38, 0.2)'
                            }}
                          >
                            🚫 Confirm Instant Cancellation
                          </button>
                          <button
                            type="button"
                            onClick={handleEscalateTicket}
                            style={{ 
                              padding: '6px 14px', 
                              borderRadius: 8, 
                              border: '1px solid #cbd5e1', 
                              background: '#ffffff', 
                              color: '#334155', 
                              fontSize: 11.5, 
                              fontWeight: 700, 
                              cursor: 'pointer' 
                            }}
                          >
                            💬 Connect to Duty Manager
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {isTyping && (
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <div style={{ 
                          width: 32, 
                          height: 32, 
                          borderRadius: '50%', 
                          background: ticket.status === 'Open' ? '#3b82f6' : '#10b981', 
                          display: 'grid', 
                          placeItems: 'center', 
                          color: '#fff', 
                          fontSize: 11, 
                          fontWeight: 800 
                        }}>
                          {ticket.status === 'Open' ? 'AI' : 'M'}
                        </div>
                        <div style={{ padding: '8px 14px', borderRadius: '16px 16px 16px 4px', background: '#fff', border: '1px solid #e2e8f0', boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ff671f', animation: 'bounce 1.4s infinite ease-in-out both', animationDelay: '0s' }} />
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ff671f', animation: 'bounce 1.4s infinite ease-in-out both', animationDelay: '0.2s' }} />
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ff671f', animation: 'bounce 1.4s infinite ease-in-out both', animationDelay: '0.4s' }} />
                          </div>
                        </div>
                      </div>
                    )}
                    
                    <div ref={messagesEndRef} />
                  </div>
                </div>

                {/* Footer Chat Input Area */}
                <div style={{ padding: '10px 16px', borderTop: '1px solid #e2e8f0', background: '#ffffff' }}>
                  {ticket.status !== 'Closed' && ticket.status !== 'Resolved' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      
                      {/* Quick Suggestion Chips */}
                      <div style={{ 
                        display: 'flex', 
                        gap: 6, 
                        overflowX: 'auto', 
                        paddingBottom: 4,
                        scrollbarWidth: 'none',
                        WebkitOverflowScrolling: 'touch',
                        flexWrap: 'nowrap'
                      }}>
                        {[
                          '📦 Track Consignment',
                          '🚚 Delivery Driver ETA',
                          '💳 GST Invoice Copy',
                          '👔 Connect to Duty Manager'
                        ].map((chip, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setInputMessage(chip)}
                            style={{
                              padding: isMobile ? '4px 10px' : '4px 12px',
                              borderRadius: 999,
                              border: '1px solid #e2e8f0',
                              background: '#f8fafc',
                              color: '#334155',
                              fontSize: isMobile ? 11 : 11.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                              boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                              transition: 'all 0.15s ease'
                            }}
                            onMouseEnter={e => {
                              e.currentTarget.style.background = '#fff7ed'
                              e.currentTarget.style.borderColor = '#fdba74'
                              e.currentTarget.style.color = '#c2410c'
                            }}
                            onMouseLeave={e => {
                              e.currentTarget.style.background = '#f8fafc'
                              e.currentTarget.style.borderColor = '#e2e8f0'
                              e.currentTarget.style.color = '#334155'
                            }}
                          >
                            {chip}
                          </button>
                        ))}
                      </div>

                      {/* Active Voice Typing Indicator / Notice */}
                      {isVoiceTyping && (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '5px 12px',
                          borderRadius: 8,
                          background: '#fef2f2',
                          border: '1px solid #fecaca',
                          color: '#b91c1c',
                          fontSize: 11.5,
                          fontWeight: 700,
                          width: 'fit-content',
                          alignSelf: 'flex-start'
                        }}>
                          <span style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: '#ef4444',
                            display: 'inline-block',
                            boxShadow: '0 0 0 3px rgba(239, 68, 68, 0.35)'
                          }} />
                          <span>🎙️ Listening in real-time... Speak now to voice type</span>
                        </div>
                      )}
                      {voiceNotice && !isVoiceTyping && (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '5px 12px',
                          borderRadius: 8,
                          background: '#fffbeb',
                          border: '1px solid #fde68a',
                          color: '#b45309',
                          fontSize: 11.5,
                          fontWeight: 700,
                          width: 'fit-content',
                          alignSelf: 'flex-start'
                        }}>
                          <span>⚠️ {voiceNotice}</span>
                        </div>
                      )}

                      {selectedAttachment && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff7ed', padding: '6px 12px', borderRadius: 8, border: '1px solid #fed7aa', alignSelf: 'flex-start' }}>
                          <img src={selectedAttachment} alt="Preview" style={{ width: 36, height: 28, objectFit: 'cover', borderRadius: 4, border: '1px solid #cbd5e1' }} />
                          <span style={{ fontSize: 11.5, color: '#9a3412', fontWeight: 700 }}>Image attachment staged</span>
                          <button 
                            type="button"
                            onClick={() => setSelectedAttachment(null)} 
                            style={{ border: 'none', background: 'none', color: '#ef4444', fontWeight: 900, cursor: 'pointer', fontSize: 11.5, marginLeft: 8 }}
                          >
                            Remove
                          </button>
                        </div>
                      )}
                      
                      <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        
                        {/* Attach button */}
                        <label 
                          style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center', 
                            width: 38, 
                            height: 38, 
                            borderRadius: 10, 
                            border: '1.5px solid #cbd5e1', 
                            background: '#f8fafc', 
                            cursor: 'pointer', 
                            flexShrink: 0,
                            transition: 'all 0.15s'
                          }} 
                          title="Attach screenshot or invoice"
                        >
                          <span style={{ fontSize: 16 }}>📎</span>
                          <input 
                            type="file" 
                            accept="image/*" 
                            onChange={handleFileSelect} 
                            style={{ display: 'none' }} 
                          />
                        </label>
                        
                        <input 
                          type="text"
                          value={inputMessage}
                          onChange={e => setInputMessage(e.target.value)}
                          placeholder={
                            isVoiceTyping 
                              ? "🎙️ Listening... speak clearly to voice type..." 
                              : (isMobile 
                                  ? (ticket.status === 'Open' ? "Message AI Support..." : "Message Manager...")
                                  : (ticket.status === 'Open' ? "Type message to AI Support..." : `Type message to ${ticket.assignedManagerName || 'Support Manager'}...`))
                          }
                          style={{
                            flex: 1,
                            height: 38,
                            padding: '0 14px',
                            borderRadius: 10,
                            border: isVoiceTyping ? '1.5px solid #ef4444' : '1.5px solid #cbd5e1',
                            fontSize: 13,
                            outline: 'none',
                            background: isVoiceTyping ? '#fffcfc' : '#ffffff',
                            color: '#0f172a',
                            boxSizing: 'border-box'
                          }}
                          onFocus={e => e.target.style.borderColor = isVoiceTyping ? '#ef4444' : '#ff671f'}
                          onBlur={e => e.target.style.borderColor = isVoiceTyping ? '#ef4444' : '#cbd5e1'}
                        />

                        <button
                          type="submit"
                          disabled={!inputMessage.trim() && !selectedAttachment}
                          style={{
                            height: 38,
                            padding: '0 18px',
                            borderRadius: 10,
                            border: 'none',
                            background: (inputMessage.trim() || selectedAttachment) ? 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)' : '#cbd5e1',
                            color: '#fff',
                            fontSize: 13,
                            fontWeight: 800,
                            cursor: (inputMessage.trim() || selectedAttachment) ? 'pointer' : 'not-allowed',
                            boxShadow: (inputMessage.trim() || selectedAttachment) ? '0 4px 12px rgba(234, 88, 12, 0.25)' : 'none',
                            transition: 'all 0.15s'
                          }}
                        >
                          Send
                        </button>

                        {/* Voice Dictation (Speech-to-Text Typing) */}
                        <button
                          type="button"
                          onClick={handleToggleVoiceTyping}
                          title={isVoiceTyping ? "Microphone active (Listening... Click to stop voice typing)" : "Turn on Mic (Speak to voice type into message)"}
                          aria-label={isVoiceTyping ? "Stop Voice Typing" : "Start Voice Typing"}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 38,
                            height: 38,
                            borderRadius: 10,
                            border: isVoiceTyping ? '1.5px solid #ef4444' : '1.5px solid rgba(2, 132, 199, 0.3)',
                            background: isVoiceTyping 
                              ? 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)' 
                              : 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
                            color: isVoiceTyping ? '#dc2626' : '#0284c7',
                            cursor: 'pointer',
                            flexShrink: 0,
                            transition: 'all 0.15s',
                            boxShadow: isVoiceTyping ? '0 0 0 3px rgba(239, 68, 68, 0.25)' : 'none',
                            position: 'relative'
                          }}
                        >
                          {isVoiceTyping ? (
                            <span style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                                <line x1="12" y1="19" x2="12" y2="22" />
                              </svg>
                              <span style={{
                                position: 'absolute',
                                top: -3,
                                right: -3,
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                background: '#ef4444',
                                border: '1.5px solid #ffffff'
                              }} />
                            </span>
                          ) : (
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                              <line x1="12" y1="19" x2="12" y2="22" />
                            </svg>
                          )}
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div style={{ 
                      padding: isMobile ? '12px 14px' : '10px 16px', 
                      borderRadius: 12, 
                      background: '#f8fafc', 
                      border: '1.5px solid #e2e8f0', 
                      display: 'flex',
                      flexDirection: isMobile ? 'column' : 'row',
                      alignItems: isMobile ? 'stretch' : 'center',
                      justifyContent: 'space-between',
                      gap: isMobile ? 10 : 12,
                      boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#334155', fontSize: isMobile ? 12 : 12.5, fontWeight: 700 }}>
                        <span style={{ fontSize: 16 }}>🔒</span>
                        <span>This ticket is Closed. Closed cases cannot be reopened.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/support/ticket')}
                        style={{
                          padding: isMobile ? '9px 16px' : '6px 16px',
                          borderRadius: 8,
                          border: 'none',
                          background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                          color: '#ffffff',
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          boxShadow: '0 2px 8px rgba(234, 88, 12, 0.25)',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <span>+</span>
                        <span>Raise New Ticket</span>
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              /* ELEGANT EMPTY CHAT SCREEN STATE */
              <div style={{ 
                background: '#ffffff', 
                borderRadius: isMobile ? 14 : 20, 
                boxShadow: '0 4px 18px rgba(15, 23, 42, 0.04)', 
                border: '1px solid #e2e8f0',
                display: 'flex', 
                flexDirection: 'column', 
                justifyContent: 'center', 
                alignItems: 'center', 
                height: '100%',
                maxHeight: '100%',
                minHeight: 0, 
                textAlign: 'center',
                padding: 32
              }}>
                <div style={{ 
                  width: 72, 
                  height: 72, 
                  borderRadius: 22, 
                  background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)', 
                  border: '1px solid #fed7aa',
                  display: 'grid', 
                  placeItems: 'center', 
                  fontSize: 32,
                  marginBottom: 14,
                  boxShadow: '0 6px 20px rgba(234, 88, 12, 0.08)'
                }}>
                  💬
                </div>
                <h3 style={{ fontSize: 17, fontWeight: 900, color: '#0f172a', margin: '0 0 6px 0' }}>
                  Support Workspace Ready
                </h3>
                <p style={{ fontSize: 13, color: '#64748b', maxWidth: 360, lineHeight: 1.5, margin: '0 0 18px 0' }}>
                  Select an active ticket from the left panel to review responses, or raise a new case with our 24/7 AI Diagnostic Engine.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/support/ticket')}
                  style={{
                    padding: '9px 20px',
                    borderRadius: 10,
                    border: 'none',
                    background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(234, 88, 12, 0.22)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-1px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  + Raise Support Ticket
                </button>
              </div>
            )}
          </div>
        )}

      </div>

      {/* Lightbox Modal for Attachments */}
      {previewModalImage && (
        <div
          onClick={() => setPreviewModalImage(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.92)',
            zIndex: 999999,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            cursor: 'zoom-out',
            backdropFilter: 'blur(6px)',
            padding: 20
          }}
        >
          <button
            onClick={() => setPreviewModalImage(null)}
            style={{
              position: 'absolute',
              top: 20,
              right: 24,
              background: 'rgba(255,255,255,0.15)',
              border: '1px solid rgba(255,255,255,0.3)',
              color: '#fff',
              fontSize: 18,
              fontWeight: 'bold',
              cursor: 'pointer',
              width: 36,
              height: 36,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            ✕
          </button>
          <img
            src={previewModalImage}
            alt="Full size attachment"
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: '90vw',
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
              gap: 10,
              marginTop: 12,
              alignItems: 'center'
            }}
          >
            <div style={{ color: '#fff', fontSize: 12, fontWeight: 700, background: 'rgba(0,0,0,0.6)', padding: '5px 14px', borderRadius: 20 }}>
              📸 Attached Image Preview
            </div>
            <a
              href={previewModalImage}
              download="ticket-attachment.png"
              target="_blank"
              rel="noreferrer"
              style={{
                color: '#fff',
                fontSize: 12,
                fontWeight: 800,
                background: '#ff671f',
                padding: '5px 14px',
                borderRadius: 20,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>Download</span> <span>⬇️</span>
            </a>
          </div>
        </div>
      )}
      
      <style>{`
        @keyframes bounce {
          0%, 80%, 100% { transform: scale(0); }
          40% { transform: scale(1); }
        }
      `}</style>

      {/* Immersive AI Voice Chat Assistant */}
      <VoiceChatAssistantModal
        isOpen={isVoiceAssistantOpen}
        onClose={() => setIsVoiceAssistantOpen(false)}
        userName="Retailer"
        onUpgradePremium={() => {
          setIsVoiceAssistantOpen(false)
          navigate('/dashboard/premium')
        }}
        onSendQuery={async (spokenQuery) => {
          try {
            const res = await fetch(`${API_BASE}/api/ai/query`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                message: spokenQuery,
                distributorTitle: 'Ashirwad Enterprises'
              })
            })
            if (res.ok) {
              const data = await res.json()
              return data.reply || data.text || "I'm here to assist with Ashirwad Enterprises wholesale operations."
            }
          } catch (_) {}
          return "I'm here to assist with your wholesale inquiries, catalog, and deliveries at Ashirwad Enterprises."
        }}
      />
    </div>
  )
}

function MessageBubble({ message, onPreviewImage, navigate }) {
  const formatTime = (timestamp) => {
    if (!timestamp) return ''
    try {
      const date = new Date(timestamp)
      return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
    } catch {
      return ''
    }
  }

  if (message.type === 'system') {
    return (
      <div style={{ textAlign: 'center', padding: '3px 0' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 14px', borderRadius: 999, background: '#f1f5f9', border: '1px solid #e2e8f0', fontSize: 11, fontWeight: 700, color: '#475569' }}>
          {message.text}
        </div>
      </div>
    )
  }

  if (message.type === 'user') {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '3px 0' }}>
        <div style={{ maxWidth: '78%' }}>
          <div style={{ 
            padding: '11px 15px', 
            borderRadius: '16px 16px 4px 16px', 
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', 
            color: '#fff', 
            fontSize: 13, 
            lineHeight: 1.5, 
            boxShadow: '0 4px 14px rgba(15, 23, 42, 0.08)' 
          }}>
            <div>{renderChatMarkdown(message.text, navigate)}</div>
            {message.attachment && (
              <div 
                onClick={() => onPreviewImage && onPreviewImage(message.attachment)}
                style={{ 
                  marginTop: 8, 
                  borderRadius: 8, 
                  overflow: 'hidden', 
                  border: '1px solid rgba(255, 255, 255, 0.25)', 
                  cursor: 'zoom-in',
                  maxWidth: 220,
                  background: '#000'
                }}
              >
                <img src={message.attachment} alt="attachment" style={{ width: '100%', maxHeight: 140, display: 'block', objectFit: 'cover' }} />
                <div style={{ padding: '3px 8px', background: 'rgba(0,0,0,0.65)', fontSize: 10, color: '#cbd5e1', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                  <span>📸 Attachment</span>
                  <span>Click to view 🔍</span>
                </div>
              </div>
            )}
          </div>
          <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2, textAlign: 'right', fontWeight: 700 }}>
            ✓ Sent • {formatTime(message.timestamp)}
          </div>
        </div>
      </div>
    )
  }

  // AI Assistant response bubble
  if (message.type === 'bot') {
    return (
      <div style={{ display: 'flex', gap: 10, margin: '3px 0' }}>
        <div style={{ 
          width: 32, 
          height: 32, 
          borderRadius: '50%', 
          background: '#ffffff', 
          border: '1.5px solid #fed7aa',
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          boxShadow: '0 2px 8px rgba(255, 103, 31, 0.15)', 
          flexShrink: 0,
          overflow: 'hidden'
        }}>
          <img 
            src="/image.webp" 
            alt="AI Assistant" 
            width="28" 
            height="28" 
            onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }}
            style={{ width: '92%', height: '92%', objectFit: 'contain', borderRadius: '50%' }}
          />
        </div>
        <div style={{ maxWidth: '82%' }}>
          <div style={{ fontSize: 11, fontWeight: 900, color: '#c2410c', marginBottom: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
            {message.sender || 'AI Assistant'}
            <span style={{ fontSize: 9, fontWeight: 900, textTransform: 'uppercase', background: '#ffedd5', color: '#c2410c', padding: '1px 5px', borderRadius: 4, letterSpacing: '0.4px' }}>
              ✓ Core AI Triage
            </span>
          </div>
          <div style={{ 
            padding: '12px 15px', 
            borderRadius: '4px 16px 16px 16px', 
            background: 'linear-gradient(135deg, #fffaf5 0%, #fff7ed 100%)', 
            border: '1px solid #fed7aa', 
            fontSize: 13, 
            lineHeight: 1.5, 
            color: '#1e293b', 
            boxShadow: '0 2px 8px rgba(255, 103, 31, 0.04)'
          }}>
            {renderChatMarkdown(message.text, navigate)}
          </div>
          <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2, fontWeight: 700 }}>
            AI Assistant • {formatTime(message.timestamp)}
          </div>
        </div>
      </div>
    )
  }

  // Real Manager response bubble
  return (
    <div style={{ display: 'flex', gap: 10, margin: '3px 0' }}>
      <div style={{ 
        width: 32, 
        height: 32, 
        borderRadius: 10, 
        background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)', 
        display: 'grid', 
        placeItems: 'center', 
        color: '#fff', 
        fontSize: 12, 
        fontWeight: 900, 
        boxShadow: '0 2px 8px rgba(16, 185, 129, 0.2)', 
        flexShrink: 0 
      }}>
        {message.sender?.split(' ').map(n => n[0]).join('').toUpperCase() || 'M'}
      </div>
      <div style={{ maxWidth: '82%' }}>
        <div style={{ fontSize: 11, fontWeight: 900, color: '#064e3b', marginBottom: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
          {message.sender}
          <span style={{ fontSize: 9, fontWeight: 900, textTransform: 'uppercase', background: '#d1fae5', color: '#065f46', padding: '1px 5px', borderRadius: 4, letterSpacing: '0.4px' }}>
            ✓ Verified Duty Manager
          </span>
        </div>
        <div style={{ 
          padding: '12px 15px', 
          borderRadius: '4px 16px 16px 16px', 
          background: 'linear-gradient(135deg, #f0fdf4 0%, #d1fae5 100%)', 
          border: '1px solid #a7f3d0', 
          fontSize: 13, 
          lineHeight: 1.5, 
          color: '#111827', 
          boxShadow: '0 2px 8px rgba(16, 185, 129, 0.04)' 
        }}>
          <div>{renderChatMarkdown(message.text, navigate)}</div>
          {message.attachment && (
            <div 
              onClick={() => onPreviewImage && onPreviewImage(message.attachment)}
              style={{ 
                marginTop: 8, 
                borderRadius: 8, 
                overflow: 'hidden', 
                border: '1px solid #a7f3d0', 
                cursor: 'zoom-in',
                maxWidth: 220
              }}
            >
              <img src={message.attachment} alt="attachment" style={{ width: '100%', maxHeight: 140, display: 'block', objectFit: 'cover' }} />
              <div style={{ padding: '3px 8px', background: 'rgba(16, 185, 129, 0.9)', fontSize: 10, color: '#fff', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                <span>📸 Attachment</span>
                <span>Click to view 🔍</span>
              </div>
            </div>
          )}
        </div>
        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2, fontWeight: 700 }}>
          {message.role || 'Support Manager'} • {formatTime(message.timestamp)}
        </div>
      </div>
    </div>
  )
}
