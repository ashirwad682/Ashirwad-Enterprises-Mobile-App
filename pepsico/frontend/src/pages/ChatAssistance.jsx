import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMediaQuery } from '../lib/useMediaQuery'
import { supabase } from '../lib/supabaseClient'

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

    // 2. Matching formatted truncated ID prefix like SD-89E06CC2-3 against raw UUID 89e06cc2-3f42-4b65-9014-ef877e6e5f48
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
  const [statusFilter, setStatusFilter] = useState('All') // 'All', 'Open', 'Closed'
  const [dbManagers, setDbManagers] = useState([])
  const [selectedAttachment, setSelectedAttachment] = useState(null)
  const [previewModalImage, setPreviewModalImage] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const messagesEndRef = useRef(null)

  const hasManagerRequestedImage = () => {
    return messages.some(msg => {
      if (msg.type !== 'agent') return false
      const txt = (msg.text || '').toLowerCase()
      return txt.includes('attach') || 
             txt.includes('upload') || 
             txt.includes('screenshot') || 
             txt.includes('image') || 
             txt.includes('capture')
    })
  }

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
    if (!hasManagerRequestedImage()) return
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
    if (!hasManagerRequestedImage()) return
    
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
    if (!hasManagerRequestedImage()) return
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

  useEffect(() => {
    const style = document.createElement('style')
    style.id = 'chat-assistance-styles'
    style.innerHTML = `
      @keyframes festivePulse {
        0%, 100% { transform: scale(1); opacity: 0.8; }
        50% { transform: scale(1.05); opacity: 1; }
      }
      .festive-pulse {
        animation: festivePulse 3s ease-in-out infinite;
      }
      .ticket-list-item {
        padding: 14px 16px;
        border-radius: 16px;
        border: 1.5px solid #e2e8f0;
        background: #ffffff;
        cursor: pointer;
        transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1);
        position: relative;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        min-height: 94px;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.02);
      }
      .ticket-list-item:hover {
        border-color: #f0641c;
        background: #fffcf9;
        transform: translateY(-2px);
        box-shadow: 0 8px 20px rgba(240, 100, 28, 0.08);
      }
      .ticket-list-item.active {
        border-color: #f0641c;
        background: #fff8f5;
        box-shadow: 0 8px 22px rgba(240, 100, 28, 0.12);
      }
      .custom-scroll::-webkit-scrollbar {
        width: 6px;
      }
      .custom-scroll::-webkit-scrollbar-track {
        background: transparent;
      }
      .custom-scroll::-webkit-scrollbar-thumb {
        background: rgba(0,0,0,0.12);
        border-radius: 4px;
      }
      .custom-scroll::-webkit-scrollbar-thumb:hover {
        background: rgba(0,0,0,0.22);
      }
      .ticket-subject-clamp {
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
        line-height: 1.4;
      }
    `
    document.head.appendChild(style)
    return () => {
      const existing = document.getElementById('chat-assistance-styles')
      if (existing) document.head.removeChild(existing)
    }
  }, [])

  // Helper to load all tickets from localStorage
  const loadAllTickets = () => {
    const list = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('ticket_')) {
        try {
          const val = localStorage.getItem(key)
          if (val) {
            const raw = JSON.parse(val)
            if (raw && raw.id) {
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
    // Sort by creation date descending
    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    setAllTickets(list)
  }

  // Load tickets on mount (without seeding mock tickets)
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
            // Seed default chat messages relative to this ticket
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
                text: `Hello! I have analyzed your ticket regarding "${cleanSubject(ticketData.subject)}". A Support agent has been flagged to review this immediately.`,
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
                text: `Namaste! I am checking your case. Please let me know any additional details or invoice references below.`,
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

  // Poll selected ticket updates from localStorage to enable live customer-to-manager chat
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

  const messagesScrollContainerRef = useRef(null)

  // Position chat scroll container at top when opening/selecting a ticket case
  useEffect(() => {
    if (messagesScrollContainerRef.current) {
      messagesScrollContainerRef.current.scrollTop = 0
    }
  }, [ticketId])

  const cleanSubject = (subj) => {
    if (!subj) return 'General Support Request'
    return subj.replace(/^Subject:\s*/i, '').trim()
  }

  const getAutoResponse = async (message) => {
    const lowerMsg = (message || '').toLowerCase().trim()
    const customer = ticket?.customerName || ticket?.user_name || 'Valued Retailer'
    const tktId = ticket?.id || 'TKT'
    const cat = ticket?.category || 'Support'

    // Check for Order ID lookup or cancellation in message or ticket context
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
              
              fetch(`${API_BASE}/api/orders/${order.id}/cancel-ai`, {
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
      return `I understand you are inquiring about order cancellation for Ticket **#${tktId}**.\n\n• **Status:** Your request is currently under review by our Patna Central Distribution desk.\n• **Action:** If your order is in *Processing* or *Pending* status and unassigned, it will be cancelled instantly with full wallet/online refund.\n• **Refund Policy:** Prepaid amounts are credited back within 24–48 hours to your original payment method or wholesale wallet.\n\nYou can also click **Escalate to Manager** above if you need immediate human intervention.`
    }

    if (lowerMsg.includes('account') || lowerMsg.includes('profile') || lowerMsg.includes('login') || lowerMsg.includes('password') || lowerMsg.includes('register') || lowerMsg.includes('credential')) {
      return `I understand you have a query regarding your distributor account profile. Let me check your B2B registration parameters. If you are experiencing validation or OTP checks failures, please share your registered store email/number so I can verify it in our system.`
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
      // 1. Try server-side chatbot router first
      const backendResp = await fetch(`${API_BASE}/api/chatbot/message`, {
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
    } catch (_) {
      // Ignore backend fetch error and try direct Gemini or smart fallback
    }

    const apiKey = import.meta.env.VITE_GEMINI_API_KEY || ''
    if (apiKey) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`
        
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
    const trimmed = (inputMessage || '').trim()
    if (!trimmed || !ticket) return

    const userMsg = {
      id: messages.length + 1,
      type: 'user',
      sender: ticket?.customerName || ticket?.user_name || 'Customer',
      text: trimmed,
      timestamp: new Date().toISOString()
    }

    const updatedMessages = [...messages, userMsg]
    setMessages(updatedMessages)
    setInputMessage('')

    // Save to localStorage immediately
    const updatedTicket = { ...ticket, history: updatedMessages }
    localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(updatedTicket))

    // Get AI response
    try {
      const aiReply = await getGeminiResponse(trimmed, updatedMessages)
      const botMsg = {
        id: updatedMessages.length + 1,
        type: 'bot',
        sender: 'AI Assistant',
        text: aiReply,
        timestamp: new Date().toISOString()
      }
      const finalMessages = [...updatedMessages, botMsg]
      setMessages(finalMessages)

      const finalTicket = { ...ticket, history: finalMessages }
      localStorage.setItem(`ticket_${ticket.id}`, JSON.stringify(finalTicket))
      setTicket(finalTicket)
    } catch (err) {
      console.error('Error fetching Gemini response, using local autoresponse fallback:', err)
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
    const confirmEscalate = window.confirm('Would you like to escalate this case to a support manager? This will connect you to a live chat agent.')
    if (!confirmEscalate) return

    const fallbackManagers = [
      { name: 'Manager 1', id: 'bca0719f-77b0-447b-925c-9dcb72dbee34' }
    ]
    const managersList = dbManagers.length > 0 ? dbManagers : fallbackManagers
    const selectedMgr = managersList[Math.floor(Math.random() * managersList.length)]

    const updatedHistory = [
      ...messages,
      {
        id: messages.length + 1,
        type: 'system',
        text: `Support ticket escalated. Manager ${selectedMgr.name} assigned.`,
        timestamp: new Date().toISOString()
      }
    ]

    const escalatedTicket = {
      ...ticket,
      status: 'Assigned',
      assignedManagerName: selectedMgr.name,
      assignedManagerId: selectedMgr.id,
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
    const { found, order: targetOrder, searchId, allOrders } = await findUserOrderInHistory(combinedText)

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

    // 1. Call Backend API endpoint to update database, issue refund & send email
    try {
      const apiRes = await fetch(`${API_BASE}/api/orders/${targetOrder.id}/cancel-ai`, {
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
    const confirmClose = window.confirm('Are you sure you want to close this ticket? This will deactivate the live chat.')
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
        text: `🔒 Support ticket closed by the customer. Chat locked.`,
        timestamp: new Date().toISOString()
      }
    ])
  }

  // Filtered tickets list for side panel
  const filteredTickets = allTickets.filter(tkt => {
    const matchesSearch = cleanSubject(tkt.subject).toLowerCase().includes(searchQuery.toLowerCase()) || 
                          tkt.id?.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesStatus = statusFilter === 'All' || tkt.status === statusFilter
    return matchesSearch && matchesStatus
  })

  // Status Badge Helper
  const renderStatusBadge = (status) => {
    const isClosed = status === 'Closed' || status === 'Resolved'
    const isOpen = status === 'Open'
    
    let bg = '#ecfdf5'
    let color = '#047857'
    let border = '#a7f3d0'

    if (isOpen) {
      bg = '#eff6ff'
      color = '#1d4ed8'
      border = '#bfdbfe'
    } else if (status === 'Assigned' || status === 'In Progress') {
      bg = '#fffbeb'
      color = '#b45309'
      border = '#fde68a'
    } else if (isClosed) {
      bg = '#f1f5f9'
      color = '#475569'
      border = '#cbd5e1'
    }

    return (
      <span style={{ 
        fontSize: 10, 
        fontWeight: 800, 
        padding: '3px 8px', 
        borderRadius: 6,
        background: bg,
        color: color,
        border: `1px solid ${border}`,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4
      }}>
        {status}
        {isClosed && <span style={{ fontSize: 9 }}>🔒</span>}
      </span>
    )
  }

  return (
    <div style={{
      height: 'calc(100vh - 68px)',
      maxHeight: 'calc(100vh - 68px)',
      width: '100vw',
      overflow: 'hidden',
      background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
      paddingTop: '8px',
      paddingBottom: isMobile ? '8px' : '12px',
      paddingLeft: isMobile ? '8px' : (isTablet ? '14px' : '20px'),
      paddingRight: isMobile ? '8px' : (isTablet ? '14px' : '20px'),
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      position: 'relative'
    }}>
      
      {/* Background Ambient Glows */}
      <div className="festive-pulse" style={{ position: 'fixed', top: '10%', left: '5%', width: '280px', height: '280px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(255, 103, 31, 0.05), transparent 70%)', filter: 'blur(60px)', zIndex: 0, pointerEvents: 'none' }} />
      <div className="festive-pulse" style={{ position: 'fixed', bottom: '12%', right: '5%', width: '320px', height: '320px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(4, 106, 56, 0.05), transparent 70%)', filter: 'blur(65px)', zIndex: 0, pointerEvents: 'none', animationDelay: '1s' }} />

      <div style={{ maxWidth: 1440, width: '100%', margin: '0 auto', flex: 1, height: '100%', minHeight: 0, maxHeight: '100%', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : (isTablet ? '290px 1fr' : '360px 1fr'), gap: isMobile ? 10 : (isTablet ? 12 : 16), position: 'relative', zIndex: 1, boxSizing: 'border-box', overflow: 'hidden' }}>
        
        {/* LEFT SIDE PANEL - ALL RAISED TICKETS */}
        {(!isMobile || !ticketId) && (
          <motion.div
            initial={{ opacity: 0, x: -15 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3 }}
            style={{ 
              background: '#ffffff', 
              borderRadius: 20, 
              padding: '18px 20px', 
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
            {/* Header and Action */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h2 style={{ fontSize: 18, fontWeight: 900, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>Support Desk</h2>
                  <span style={{ fontSize: 11, fontWeight: 800, background: '#fef3c7', color: '#b45309', padding: '2px 8px', borderRadius: 12, border: '1px solid #fde68a' }}>
                    {allTickets.length}
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, marginTop: 2 }}>Raised Tickets &amp; History</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {allTickets.length > 0 && (
                  <button
                    onClick={handleDeleteAllTickets}
                    title="Delete all raised tickets"
                    style={{ 
                      padding: '7px 10px', 
                      borderRadius: 10, 
                      border: '1.5px solid #fee2e2', 
                      background: '#fef2f2', 
                      color: '#dc2626', 
                      fontSize: 11.5, 
                      fontWeight: 800, 
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      whiteSpace: 'nowrap'
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = '#fecaca'}
                    onMouseLeave={e => e.currentTarget.style.background = '#fef2f2'}
                  >
                    🗑️ Clear All
                  </button>
                )}
                <button
                  onClick={() => navigate('/support/ticket')}
                  style={{ 
                    padding: '7px 12px', 
                    borderRadius: 10, 
                    border: 'none', 
                    background: 'linear-gradient(135deg, var(--brand-saffron) 0%, var(--brand-amber) 100%)', 
                    color: '#fff', 
                    fontSize: 12, 
                    fontWeight: 800, 
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(240, 100, 28, 0.22)',
                    transition: 'all 0.2s',
                    whiteSpace: 'nowrap'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-1px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  + Raise Ticket
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', marginBottom: 10 }}>
              <input 
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search by ticket ID or topic..."
                style={{ 
                  width: '100%', 
                  padding: '9px 12px 9px 34px', 
                  borderRadius: 10, 
                  border: '1.5px solid #e2e8f0', 
                  fontSize: 12.5, 
                  outline: 'none',
                  boxSizing: 'border-box',
                  background: '#f8fafc',
                  color: '#0f172a',
                  transition: 'all 0.2s'
                }}
                onFocus={e => {
                  e.target.style.borderColor = '#f0641c'
                  e.target.style.background = '#ffffff'
                }}
                onBlur={e => {
                  e.target.style.borderColor = '#e2e8f0'
                  e.target.style.background = '#f8fafc'
                }}
              />
              <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 13, opacity: 0.55, pointerEvents: 'none' }}>
                🔍
              </span>
            </div>

            {/* Filter Tabs */}
            <div style={{ display: 'flex', gap: 4, marginBottom: 12, background: '#f1f5f9', padding: 3, borderRadius: 10 }}>
              {['All', 'Open', 'Closed'].map(tab => {
                const active = statusFilter === tab
                return (
                  <button
                    key={tab}
                    onClick={() => setStatusFilter(tab)}
                    style={{
                      flex: 1,
                      padding: '5px 8px',
                      borderRadius: 8,
                      border: 'none',
                      background: active ? '#ffffff' : 'transparent',
                      color: active ? '#0f172a' : '#64748b',
                      fontSize: 11.5,
                      fontWeight: active ? 800 : 600,
                      cursor: 'pointer',
                      boxShadow: active ? '0 1px 4px rgba(15, 23, 42, 0.08)' : 'none',
                      transition: 'all 0.15s'
                    }}
                  >
                    {tab}
                  </button>
                )
              })}
            </div>

            {/* Tickets List */}
            <div className="custom-scroll" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingRight: 2, minHeight: 0 }}>
              {filteredTickets.length > 0 ? (
                filteredTickets.map(tkt => {
                  const isActive = ticketId === tkt.id

                  return (
                    <div
                      key={tkt.id}
                      onClick={() => setSearchParams({ ticket: tkt.id })}
                      className={`ticket-list-item ${isActive ? 'active' : ''}`}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 12,
                        border: isActive ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                        background: isActive ? '#eff6ff' : '#ffffff',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 900, color: isActive ? '#1d4ed8' : '#f0641c', letterSpacing: 0.2 }}>{tkt.id}</span>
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
                            🗑️
                          </button>
                        </div>
                      </div>

                      <h4 
                        className="ticket-subject-clamp"
                        style={{ margin: '4px 0 6px 0', fontSize: 13, fontWeight: 800, color: '#0f172a', lineHeight: 1.35 }}
                        title={cleanSubject(tkt.subject)}
                      >
                        {cleanSubject(tkt.subject)}
                      </h4>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10.5, color: '#64748b', fontWeight: 600, marginTop: 'auto' }}>
                        <span style={{ background: '#f8fafc', padding: '2px 6px', borderRadius: 4, border: '1px solid #e2e8f0' }}>{tkt.category || 'General'}</span>
                        <span>{tkt.createdAt ? new Date(tkt.createdAt).toLocaleDateString('en-IN') : 'Recent'}</span>
                      </div>
                    </div>
                  )
                })
              ) : (
                <div style={{ textAlign: 'center', padding: '40px 16px', color: '#94a3b8' }}>
                  <span style={{ fontSize: 32, display: 'block', marginBottom: 8 }}>🎫</span>
                  <span style={{ fontSize: 13, fontWeight: 700, display: 'block', color: '#475569' }}>No tickets found</span>
                  <span style={{ fontSize: 11.5, opacity: 0.8 }}>Try tweaking your search or status filter</span>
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
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onPaste={handlePaste}
                style={{ 
                  background: '#ffffff', 
                  borderRadius: 20, 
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
                      background: 'rgba(240, 100, 28, 0.94)',
                      zIndex: 999999,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      alignItems: 'center',
                      color: '#fff',
                      border: '4px dashed #fff',
                      borderRadius: 20,
                      margin: 12,
                      pointerEvents: 'none'
                    }}
                  >
                    <span style={{ fontSize: 48, marginBottom: 8 }}>📥</span>
                    <strong style={{ fontSize: 20, fontWeight: 900 }}>Drop Image to Attach</strong>
                    <span style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>Release file to attach image to chat</span>
                  </div>
                )}

                {/* Top Bar Ticket Details */}
                <div style={{ padding: '12px 18px', borderBottom: '1px solid #e2e8f0', background: '#fafbfc', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    {isMobile && (
                      <button
                        onClick={() => setSearchParams({})}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 8,
                          border: '1px solid #cbd5e1',
                          background: '#fff',
                          color: '#0f172a',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          flexShrink: 0
                        }}
                      >
                        ← Back
                      </button>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ color: '#f0641c', fontWeight: 900, fontFamily: 'monospace', fontSize: 13, background: '#fff7ed', padding: '1px 6px', borderRadius: 4, border: '1px solid #ffedd5' }}>
                          {ticket.id}
                        </span>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 900, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {cleanSubject(ticket.subject)}
                        </h3>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5, color: '#64748b', fontWeight: 600, marginTop: 3 }}>
                        <span>Category: <strong style={{ color: '#334155' }}>{ticket.category}</strong></span>
                        <span>•</span>
                        <span style={{ 
                          color: ticket.priority === 'Urgent' ? '#ef4444' : ticket.priority === 'High' ? '#ea580c' : '#f59e0b',
                          fontWeight: 800
                        }}>
                          Priority: {ticket.priority}
                        </span>
                        <span>•</span>
                        <span style={{ 
                          color: ticket.status === 'Open' ? '#2563eb' : '#059669',
                          fontWeight: 800
                        }}>
                          {ticket.status === 'Open' ? '🤖 AI Support' : `👔 Manager: ${(ticket.assignedManagerName || 'Support Desk').replace(/^Manager\s+Manager/i, 'Manager')}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    {ticket.status !== 'Closed' && ticket.status !== 'Resolved' ? (
                      <button
                        onClick={handleCloseTicket}
                        style={{
                          padding: '6px 14px',
                          borderRadius: 8,
                          border: '1.5px solid #cbd5e1',
                          background: '#fff',
                          color: '#475569',
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'all 0.15s'
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                        onMouseLeave={e => e.currentTarget.style.background = '#fff'}
                      >
                        Close Ticket
                      </button>
                    ) : (
                      <span style={{ fontSize: 11.5, color: '#475569', fontWeight: 800, background: '#f1f5f9', padding: '5px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}>
                        🔒 Closed
                      </span>
                    )}
                  </div>
                </div>

                {/* Messages Scroll Area */}
                <div ref={messagesScrollContainerRef} className="custom-scroll" style={{ flex: 1, overflowY: 'auto', minHeight: 0, padding: '16px 20px', background: '#fafbfc' }}>
                  <div style={{ display: 'grid', gap: 12 }}>
                    
                    {/* Pinned Case Description & Overview */}
                    {ticket.description && (
                      <div style={{ background: '#ffffff', padding: '12px 16px', borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)', marginBottom: 2 }}>
                        <div style={{ fontSize: 10.5, fontWeight: 900, color: '#f0641c', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3, display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span>📋</span> Case Description &amp; Overview
                        </div>
                        <div style={{ fontSize: 13, color: '#1e293b', fontWeight: 600, lineHeight: 1.5 }}>
                          {ticket.description}
                        </div>
                      </div>
                    )}

                    {messages.map((msg, idx) => (
                      <MessageBubble key={msg.id ? `msg-${msg.id}-${idx}` : `msg-idx-${idx}`} message={msg} onPreviewImage={setPreviewModalImage} />
                    ))}
                    
                    {ticket.status === 'Open' && messages.length > 0 && messages[messages.length - 1].type === 'bot' && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        style={{ 
                          padding: '14px 18px', 
                          background: '#fffbeb', 
                          border: '1.5px solid #fde68a', 
                          borderRadius: 14, 
                          boxShadow: '0 4px 12px rgba(253, 230, 138, 0.2)', 
                          display: 'flex', 
                          flexDirection: 'column', 
                          gap: 10, 
                          maxWidth: '80%', 
                          alignSelf: 'flex-start',
                          marginLeft: 48
                        }}
                      >
                        <div style={{ fontSize: 12.5, fontWeight: 800, color: '#b45309', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>💡</span> Has this AI solution resolved your B2B issue?
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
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
                              padding: '7px 14px', 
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
                            onClick={handleEscalateTicket}
                            style={{ 
                              padding: '7px 14px', 
                              borderRadius: 8, 
                              border: 'none', 
                              background: '#ef4444', 
                              color: '#fff', 
                              fontSize: 11.5, 
                              fontWeight: 800, 
                              cursor: 'pointer' 
                            }}
                          >
                            ❌ No, Connect to Manager
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {/* Order Cancellation Action Card for Live Support Desk */}
                    {ticket.status === 'Open' && messages.some(m => m.text?.includes('Eligible for Instant Cancellation')) && !messages.some(m => m.text?.includes('Order Cancellation Confirmed')) && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        style={{ 
                          padding: '14px 18px', 
                          background: '#fef2f2', 
                          border: '1.5px solid #fca5a5', 
                          borderRadius: 14, 
                          boxShadow: '0 4px 12px rgba(239, 68, 68, 0.1)', 
                          display: 'flex', 
                          flexDirection: 'column', 
                          gap: 10, 
                          maxWidth: '80%', 
                          alignSelf: 'flex-start',
                          marginLeft: 48
                        }}
                      >
                        <div style={{ fontSize: 12, color: '#7f1d1d' }}>
                          Wholesale orders in Pending/Processing status are eligible for 100% full refund credited instantly to your B2B Wallet balance.
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            onClick={handleConfirmOrderCancellation}
                            style={{ 
                              padding: '7px 14px', 
                              borderRadius: 8, 
                              border: 'none', 
                              background: '#dc2626', 
                              color: '#fff', 
                              fontSize: 11.5, 
                              fontWeight: 800, 
                              cursor: 'pointer',
                              boxShadow: '0 4px 12px rgba(220, 38, 38, 0.2)'
                            }}
                          >
                            🚫 Confirm Instant Cancellation
                          </button>
                          <button
                            onClick={handleEscalateTicket}
                            style={{ 
                              padding: '7px 14px', 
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
                        <div style={{ width: 32, height: 32, borderRadius: '50%', background: ticket.status === 'Open' ? '#3b82f6' : '#ffb088', display: 'grid', placeItems: 'center', color: '#fff', fontSize: 11, fontWeight: 800 }}>
                          {ticket.status === 'Open' ? 'AI' : (ticket.assignedManagerName ? ticket.assignedManagerName.split(' ').map(n => n[0]).join('').toUpperCase() : 'SM')}
                        </div>
                        <div style={{ padding: '10px 16px', borderRadius: '16px 16px 16px 4px', background: '#fff', maxWidth: '65%', border: '1px solid #e2e8f0', boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f0641c', animation: 'bounce 1.4s infinite ease-in-out both', animationDelay: '0s' }} />
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f0641c', animation: 'bounce 1.4s infinite ease-in-out both', animationDelay: '0.2s' }} />
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f0641c', animation: 'bounce 1.4s infinite ease-in-out both', animationDelay: '0.4s' }} />
                          </div>
                        </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>
                </div>

                {/* Footer Chat Input Area */}
                <div style={{ padding: '12px 18px', borderTop: '1px solid #e2e8f0', background: '#ffffff' }}>
                  {ticket.status !== 'Closed' && ticket.status !== 'Resolved' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                      
                      <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        {hasManagerRequestedImage() && (
                          <label style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center', 
                            width: 40, 
                            height: 40, 
                            borderRadius: 10, 
                            border: '1.5px solid #cbd5e1', 
                            background: '#f8fafc', 
                            cursor: 'pointer', 
                            flexShrink: 0,
                            boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                            transition: 'all 0.15s'
                          }} title="Attach requested image">
                            <span style={{ fontSize: 16 }}>📎</span>
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={handleFileSelect} 
                              style={{ display: 'none' }} 
                            />
                          </label>
                        )}
                        
                        <input 
                          type="text"
                          value={inputMessage}
                          onChange={e => setInputMessage(e.target.value)}
                          placeholder={ticket.status === 'Open' ? "Type message to AI Support..." : `Type message to ${ticket.assignedManagerName || 'Support Manager'}...`}
                          style={{
                            flex: 1,
                            padding: '10px 16px',
                            borderRadius: 10,
                            border: '1.5px solid #cbd5e1',
                            fontSize: 13,
                            outline: 'none',
                            background: '#ffffff',
                            color: '#0f172a'
                          }}
                          onFocus={e => e.target.style.borderColor = '#f0641c'}
                          onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                        />
                        <button
                          type="submit"
                          disabled={!inputMessage.trim() && !selectedAttachment}
                          style={{
                            padding: '10px 20px',
                            borderRadius: 10,
                            border: 'none',
                            background: (inputMessage.trim() || selectedAttachment) ? 'linear-gradient(135deg, var(--brand-saffron) 0%, var(--brand-amber) 100%)' : '#cbd5e1',
                            color: '#fff',
                            fontSize: 13,
                            fontWeight: 800,
                            cursor: (inputMessage.trim() || selectedAttachment) ? 'pointer' : 'not-allowed',
                            boxShadow: (inputMessage.trim() || selectedAttachment) ? '0 4px 12px rgba(240, 100, 28, 0.25)' : 'none',
                            transition: 'all 0.15s'
                          }}
                        >
                          Send
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div style={{ 
                      padding: '12px 16px', 
                      borderRadius: 10, 
                      background: '#fef2f2', 
                      border: '1px solid #fee2e2', 
                      textAlign: 'center', 
                      color: '#991b1b', 
                      fontSize: 12.5, 
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8
                    }}>
                      <span style={{ fontSize: 16 }}>🔒</span>
                      This ticket is Closed. Live Chat is deactivated.
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              /* ELEGANT EMPTY CHAT SCREEN STATE */
              <div style={{ 
                background: '#ffffff', 
                borderRadius: 20, 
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
                  width: 80, 
                  height: 80, 
                  borderRadius: 24, 
                  background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)', 
                  border: '1px solid #fed7aa',
                  display: 'grid', 
                  placeItems: 'center', 
                  fontSize: 36,
                  marginBottom: 16,
                  boxShadow: '0 8px 24px rgba(240, 100, 28, 0.08)'
                }}>
                  💬
                </div>
                <h3 style={{ fontSize: 18, fontWeight: 900, color: '#0f172a', margin: '0 0 6px 0' }}>Support Workspace Ready</h3>
                <p style={{ fontSize: 13, color: '#64748b', maxWidth: 360, lineHeight: 1.5, margin: '0 0 20px 0' }}>
                  Select an active ticket from the left panel to review responses, or raise a new case with our AI Engine.
                </p>
                <button
                  onClick={() => navigate('/support/ticket')}
                  style={{
                    padding: '10px 22px',
                    borderRadius: 12,
                    border: 'none',
                    background: 'linear-gradient(135deg, var(--brand-saffron) 0%, var(--brand-amber) 100%)',
                    color: '#fff',
                    fontSize: 13.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 6px 18px rgba(240, 100, 28, 0.22)',
                    transition: 'all 0.2s'
                  }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.02)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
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
            background: 'rgba(15, 23, 42, 0.9)',
            zIndex: 999999,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            cursor: 'zoom-out',
            backdropFilter: 'blur(5px)',
            padding: 24
          }}
        >
          <button
            onClick={() => setPreviewModalImage(null)}
            style={{
              position: 'absolute',
              top: 24,
              right: 28,
              background: 'rgba(255,255,255,0.15)',
              border: '1px solid rgba(255,255,255,0.3)',
              color: '#fff',
              fontSize: 20,
              fontWeight: 'bold',
              cursor: 'pointer',
              width: 40,
              height: 40,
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
              gap: 12,
              marginTop: 14,
              alignItems: 'center'
            }}
          >
            <div style={{ color: '#fff', fontSize: 12.5, fontWeight: 700, background: 'rgba(0,0,0,0.6)', padding: '6px 16px', borderRadius: 20 }}>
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
                background: '#f0641c',
                padding: '6px 16px',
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
    </div>
  )
}

function MessageBubble({ message, onPreviewImage }) {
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
      <div style={{ textAlign: 'center', padding: '4px 0' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 16px', borderRadius: 999, background: '#f1f5f9', border: '1px solid #e2e8f0', fontSize: 11, fontWeight: 700, color: '#475569' }}>
          {message.text}
        </div>
      </div>
    )
  }

  if (message.type === 'user') {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '4px 0' }}>
        <div style={{ maxWidth: '70%' }}>
          <div style={{ 
            padding: '12px 16px', 
            borderRadius: '16px 16px 4px 16px', 
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', 
            color: '#fff', 
            fontSize: 13.5, 
            lineHeight: 1.5, 
            boxShadow: '0 4px 14px rgba(15, 23, 42, 0.08)' 
          }}>
            <div>{message.text}</div>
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
                <img src={message.attachment} alt="attachment" style={{ width: '100%', maxHeight: 150, display: 'block', objectFit: 'cover' }} />
                <div style={{ padding: '3px 8px', background: 'rgba(0,0,0,0.65)', fontSize: 10, color: '#cbd5e1', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                  <span>📸 Attachment</span>
                  <span>Click to view 🔍</span>
                </div>
              </div>
            )}
          </div>
          <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 3, textAlign: 'right', fontWeight: 700, letterSpacing: '0.2px' }}>
            ✓ Sent • {formatTime(message.timestamp)}
          </div>
        </div>
      </div>
    )
  }

  // AI Assistant response bubble
  if (message.type === 'bot') {
    return (
      <div style={{ display: 'flex', gap: 10, margin: '4px 0' }}>
        <div style={{ 
          width: 34, 
          height: 34, 
          borderRadius: 10, 
          background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', 
          display: 'grid', 
          placeItems: 'center', 
          color: '#fff', 
          fontSize: 17, 
          boxShadow: '0 2px 8px rgba(59, 130, 246, 0.2)', 
          flexShrink: 0 
        }}>
          🤖
        </div>
        <div style={{ maxWidth: '75%' }}>
          <div style={{ fontSize: 11.5, fontWeight: 900, color: '#1e3a8a', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
            {message.sender || 'AI Assistant'}
            <span style={{ fontSize: 9, fontWeight: 900, textTransform: 'uppercase', background: '#dbeafe', color: '#1e40af', padding: '1px 5px', borderRadius: 4, letterSpacing: '0.5px' }}>
              ✓ Core Engine
            </span>
          </div>
          <div style={{ 
            padding: '13px 16px', 
            borderRadius: '4px 16px 16px 16px', 
            background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)', 
            border: '1px solid #bfdbfe', 
            fontSize: 13.5, 
            lineHeight: 1.5, 
            color: '#1e293b', 
            boxShadow: '0 2px 8px rgba(59, 130, 246, 0.04)',
            whiteSpace: 'pre-wrap'
          }}>
            {message.text}
          </div>
          <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 3, fontWeight: 700, letterSpacing: '0.2px' }}>
            AI Assistant • {formatTime(message.timestamp)}
          </div>
        </div>
      </div>
    )
  }

  // Real Manager response bubble
  return (
    <div style={{ display: 'flex', gap: 10, margin: '4px 0' }}>
      <div style={{ 
        width: 34, 
        height: 34, 
        borderRadius: 10, 
        background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)', 
        display: 'grid', 
        placeItems: 'center', 
        color: '#fff', 
        fontSize: 13, 
        fontWeight: 900, 
        boxShadow: '0 2px 8px rgba(16, 185, 129, 0.2)', 
        flexShrink: 0 
      }}>
        {message.sender?.split(' ').map(n => n[0]).join('').toUpperCase() || 'M'}
      </div>
      <div style={{ maxWidth: '75%' }}>
        <div style={{ fontSize: 11.5, fontWeight: 900, color: '#064e3b', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
          {message.sender}
          <span style={{ fontSize: 9, fontWeight: 900, textTransform: 'uppercase', background: '#d1fae5', color: '#065f46', padding: '1px 5px', borderRadius: 4, letterSpacing: '0.5px' }}>
            ✓ Verified Support
          </span>
        </div>
        <div style={{ 
          padding: '13px 16px', 
          borderRadius: '4px 16px 16px 16px', 
          background: 'linear-gradient(135deg, #f0fdf4 0%, #d1fae5 100%)', 
          border: '1px solid #a7f3d0', 
          fontSize: 13.5, 
          lineHeight: 1.5, 
          color: '#111827', 
          boxShadow: '0 2px 8px rgba(16, 185, 129, 0.04)' 
        }}>
          <div>{message.text}</div>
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
              <img src={message.attachment} alt="attachment" style={{ width: '100%', maxHeight: 150, display: 'block', objectFit: 'cover' }} />
              <div style={{ padding: '3px 8px', background: 'rgba(16, 185, 129, 0.9)', fontSize: 10, color: '#fff', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                <span>📸 Attachment</span>
                <span>Click to view 🔍</span>
              </div>
            </div>
          )}
        </div>
        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 3, fontWeight: 700, letterSpacing: '0.2px' }}>
          {message.role || 'Support Manager'} • {formatTime(message.timestamp)}
        </div>
      </div>
    </div>
  )
}
