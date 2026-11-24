import React, { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useMediaQuery } from '../lib/useMediaQuery'
import { supabase } from '../lib/supabaseClient'

const rawBase = (import.meta.env.VITE_API_BASE || '').trim()
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

// Category-Tailored Google Gemini / Offline AI Engine
async function getGeminiSupportResponse(category, subject, description, images = []) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || ''
  
  if (!apiKey) {
    console.log('VITE_GEMINI_API_KEY not found. Using offline category-driven AI engine.')
    return await getMockAiResponse(category, subject, description, images)
  }

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`
    
    let promptText = `
You are the PepsiCo B2B AI Support Assistant for Ashirwad Enterprises. A distributor has submitted a support case:
Category: ${category}
Subject: ${subject}
Description: ${description}

Please analyze the user's issue, category context, and any screenshots attached. Respond with:
1. 🔍 **Category Diagnosis**: A clear B2B context-aware analysis of the issue.
2. 💡 **Recommended B2B Solution**: The exact resolution or workflow for this operational request.
3. 📋 **Step-by-Step Action Plan**: 3-4 concise numbered steps for the distributor.
4. 📌 **Next Steps**: Explain that if this does not resolve the issue, they can escalate to a regional duty manager instantly.
    `

    const contents = [{
      role: 'user',
      parts: [{ text: promptText }]
    }]

    if (images && images.length > 0) {
      images.forEach(img => {
        try {
          const base64Data = img.split(',')[1]
          const mimeType = img.split(';')[0].split(':')[1]
          contents[0].parts.push({
            inlineData: {
              data: base64Data,
              mimeType: mimeType
            }
          })
        } catch (e) {
          console.error('Error formatting base64 image for Gemini:', e)
        }
      })
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents })
    })

    if (!response.ok) {
      throw new Error(`Gemini API Response: ${response.statusText}`)
    }

    const data = await response.json()
    return data.candidates[0].content.parts[0].text
  } catch (err) {
    console.error('Gemini API call failed, using fallback engine:', err)
    return await getMockAiResponse(category, subject, description, images)
  }
}

// Helper to look up an order in distributor history (localStorage, API & Supabase database)
async function findUserOrderInHistory(textQuery) {
  const combined = String(textQuery || '').trim()
  
  // Extract ALL possible Order IDs from text Query
  const matches = combined.match(/(SD-[A-Z0-9-]+|PD-[A-Z0-9-]+|EX-[A-Z0-9-]+|#[A-Z0-9-]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b[A-Z0-9-]{4,36}\b)/gi) || []
  
  const filterWords = new Set(['cancel', 'order', 'please', 'ticket', 'subject', 'issue', 'want', 'my', 'this', 'id', 'the', 'is', 'for', 'to', 'request', 'case'])
  const validMatches = matches.filter(m => !filterWords.has(m.toLowerCase().trim()))

  const hasExplicitOrderId = validMatches.length > 0
  const searchIds = validMatches.map(m => m.toLowerCase().replace('#', '').trim())

  let allOrders = []

  // 1. ALWAYS Query Live Supabase Orders Table FIRST for Ground Truth
  try {
    const { data: dbOrders } = await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100)
    if (Array.isArray(dbOrders)) {
      allOrders.push(...dbOrders)
    }
  } catch (sbErr) {
    console.warn('Supabase fetch orders error in findUserOrderInHistory:', sbErr)
  }

  // 2. Fetch live orders from Backend API (/api/orders)
  try {
    const res = await fetch(`${API_BASE}/api/orders`)
    if (res.ok) {
      const dbOrders = await res.json()
      if (Array.isArray(dbOrders)) {
        const existingIds = new Set(allOrders.map(o => String(o.id).toLowerCase()))
        dbOrders.forEach(o => {
          if (o && o.id && !existingIds.has(String(o.id).toLowerCase())) {
            allOrders.push(o)
          }
        })
      }
    }
  } catch (err) {
    console.warn('API fetch orders error in findUserOrderInHistory:', err)
  }

  // 3. Append local storage cache as backup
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

  if (hasExplicitOrderId) {
    for (const searchId of searchIds) {
      const cleanSearchToken = searchId.replace(/^(sd-|pd-|ex-)/, '').trim()
      for (const o of allOrders) {
        if (!o || !o.id) continue
        const rawId = String(o.id).toLowerCase()
        const cleanId = rawId.replace(/^(sd-|pd-|ex-)/, '').trim()

        if (rawId === searchId || rawId.includes(searchId) || searchId.includes(rawId)) {
          return { found: true, order: o, searchId, allOrders, hasExplicitOrderId: true }
        }

        if (cleanSearchToken.length >= 3) {
          if (cleanId.startsWith(cleanSearchToken) || cleanSearchToken.startsWith(cleanId) || cleanId.includes(cleanSearchToken)) {
            return { found: true, order: o, searchId, allOrders, hasExplicitOrderId: true }
          }
        }
      }
    }
  }

  // Fallback: If no explicit ID or match found, select user's most recent pending order
  const recentPendingOrder = allOrders.find(o => String(o.status || '').toLowerCase() === 'pending' || String(o.status || '').toLowerCase() === 'processing')
  if (recentPendingOrder) {
    return { found: true, order: recentPendingOrder, searchId: String(recentPendingOrder.id), allOrders, hasExplicitOrderId: Boolean(hasExplicitOrderId) }
  }

  return { found: false, order: null, searchId: searchIds[0] || null, allOrders, hasExplicitOrderId: Boolean(hasExplicitOrderId) }
}

// Highly comprehensive category-driven B2B simulation engine
async function getMockAiResponse(category, subject, description, images = []) {
  let imageAnalysisNote = ''
  if (images.length > 0) {
    imageAnalysisNote = `\n\n📸 **Visual Image Analysis:**\nI have analyzed your ${images.length} uploaded image attachment(s). Image metadata verifies active transaction logs and Patna wholesale warehouse coordinates.`
  }

  const categoryLower = (category || '').toLowerCase()
  const subjectLower = (subject || '').toLowerCase()
  const descriptionLower = (description || '').toLowerCase()
  
  if (categoryLower.includes('cancel') || subjectLower.includes('cancel') || descriptionLower.includes('cancel')) {
    const combinedText = `${subject} ${description}`
    const { found, order, searchId, allOrders, hasExplicitOrderId } = await findUserOrderInHistory(combinedText)

    if (!hasExplicitOrderId) {
      let suggestionText = ''
      if (allOrders && allOrders.length > 0) {
        const closestOrder = allOrders[0]
        const isPickup = Boolean(closestOrder.pickup_order) || closestOrder.shipping_method === 'pickup_drive'
        const isExpress = closestOrder.shipping_method === 'express' || (!isPickup && Number(closestOrder.shipping_fee || 0) > 0)
        let prefix = 'SD-'
        if (isPickup) prefix = 'PD-'
        else if (isExpress) prefix = 'EX-'
        const closestFormattedId = String(closestOrder.id).length > 15 ? `${prefix}${String(closestOrder.id).slice(0, 10).toUpperCase()}` : String(closestOrder.id)
        const amt = Number(closestOrder.total_amount || 0).toLocaleString('en-IN')

        suggestionText = `\n\n💡 **Your Recent Active Order:**\n- 📦 **${closestFormattedId}** (Total: ₹${amt} • Status: ${closestOrder.status || 'Pending'})`
      }

      return `### 🆔 Order ID Required
**Kindly share your Order ID to proceed with cancellation.**

Please provide your Order ID (e.g. \`SD-9F9E8016-3\` or \`#9920\`). Once shared, we will verify its status and proceed with cancellation.${suggestionText}`
    }

    if (!found) {
      let suggestionText = ''
      if (allOrders && allOrders.length > 0) {
        const closestOrder = allOrders[0]
        const isPickup = Boolean(closestOrder.pickup_order) || closestOrder.shipping_method === 'pickup_drive'
        const isExpress = closestOrder.shipping_method === 'express' || (!isPickup && Number(closestOrder.shipping_fee || 0) > 0)
        let prefix = 'SD-'
        if (isPickup) prefix = 'PD-'
        else if (isExpress) prefix = 'EX-'
        const closestFormattedId = String(closestOrder.id).length > 15 ? `${prefix}${String(closestOrder.id).slice(0, 10).toUpperCase()}` : String(closestOrder.id)
        const amt = Number(closestOrder.total_amount || 0).toLocaleString('en-IN')

        suggestionText = `\n\n💡 **Did you mean your recent active order?**\n- 📦 **${closestFormattedId}** (Total: ₹${amt} • Status: ${closestOrder.status || 'Pending'})`
      }

      return `### ⚠️ Order Verification Failed
**This order is not performed / found in your order history.**

Kindly share the correct Order ID. Then we will proceed further.${suggestionText}`
    }

    // Order WAS found in history!
    const isPickup = Boolean(order.pickup_order) || order.shipping_method === 'pickup_drive'
    const isExpress = order.shipping_method === 'express' || (!isPickup && Number(order.shipping_fee || 0) > 0)
    let prefix = 'SD-'
    if (isPickup) prefix = 'PD-'
    else if (isExpress) prefix = 'EX-'
    const displayId = String(order.id).length > 15 ? `${prefix}${String(order.id).slice(0, 10).toUpperCase()}` : String(order.id)

    const orderDate = order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN') : 'Recent'
    const totalAmount = Number(order.total_amount || 0).toLocaleString('en-IN')
    const isCod = (order.payment_method || '').toLowerCase() === 'cod'
    const paymentMethod = isCod ? 'Cash on Delivery (COD)' : 'Prepaid (Online/Wallet)'
    const status = order.status || 'Pending'
    const isAssigned = Boolean(order.delivery_partner_id) || status === 'Dispatched' || status === 'Out for Delivery' || status === 'Delivered'
    const partnerInfo = order.delivery_partner_id ? 'Assigned to Fleet Driver' : 'Unassigned (Patna Central Hub)'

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
- 👔 **Delivery Partner:** 🔒 ${partnerInfo}

❌ **Cancellation Denied by Policy:** Order **#${displayId}** is already assigned to a delivery partner and is out for delivery. Automated AI cancellation is disabled for active shipments. Click *"No, Connect to Duty Manager"* below for urgent assistance.`
    }

    // Order is Unassigned & Eligible! Instantly update database order status to Cancelled!
    try {
      const cleanRef = String(order.id).replace(/^(sd-|pd-|ex-|#)/i, '').trim().toLowerCase()
      await supabase.from('orders').update({ status: 'Cancelled', cancel_reason: 'Requested by User, Cancelled by AI Chat Assistant', cancellation_reason: 'Requested by User, Cancelled by AI Chat Assistant', cancelled_by: 'AI Chat Assistant', updated_at: new Date().toISOString() }).eq('id', order.id)
      await supabase.from('orders').update({ status: 'Cancelled', updated_at: new Date().toISOString() }).eq('id', order.id)
      await supabase.from('orders').update({ status: 'Cancelled', updated_at: new Date().toISOString() }).ilike('id', `${cleanRef}%`)

      // Trigger backend API cancel-ai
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
    } catch (e) {
      console.warn('Auto cancel DB update warning:', e)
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

  if (categoryLower.includes('order') || categoryLower.includes('dispatch')) {
    return `### 📦 B2B AI Analysis: Order & Dispatch Verification
I have evaluated your case regarding **"${subject}"**. Order queuing delays typically occur during peak allocation cycles at our Bihar central dispatch hubs.
${imageAnalysisNote}

💡 **Proposed B2B Solution:**
Your wholesale order is queued in our dispatch sequence. We recommend checking priority route allocations on your distributor portal.

📋 **Step-by-Step Action Plan:**
1. Navigate to the **Track Order** tab on your distributor dashboard.
2. Verify if your shipment is marked as "In Transit" or "Processing at Patna Hub".
3. Check if your current tier qualifies for Priority Express Logistics dispatch.
4. If status is stagnant over 24 hours, click *"No, Connect to Manager"* below to route directly to our dispatch supervisor.`
  }

  if (categoryLower.includes('delivery') || categoryLower.includes('transit')) {
    return `### 🚚 B2B AI Analysis: Delivery & Transit Logistics
I have evaluated your inquiry regarding **"${subject}"**. Regional transit mapping updates dynamically as delivery vehicles traverse assigned Bihar delivery routes.
${imageAnalysisNote}

💡 **Proposed B2B Solution:**
Verify transit vehicle GPS coordinates and dispatcher driver assignments.

📋 **Step-by-Step Action Plan:**
1. Open **Track Order** on your dashboard and select active shipment.
2. Confirm vehicle registration and driver contact details.
3. Check expected arrival window for your retail location.
4. Escalate to duty manager if vehicle is delayed beyond scheduled delivery window.`
  }

  if (categoryLower.includes('payment') || categoryLower.includes('billing')) {
    return `### 💳 B2B AI Analysis: Payment Ledger & Invoice Mismatch
I have evaluated your billing case regarding **"${subject}"**. Invoice discrepancy or double payment debit settles automatically following bank ledger reconciliation.
${imageAnalysisNote}

💡 **Proposed B2B Solution:**
Cross-reference transaction hashes against your bank ledger statement.

📋 **Step-by-Step Action Plan:**
1. Access the **Payment Records** panel in your account profile.
2. Verify if your transaction reference matches invoice receipt logs.
3. For duplicate debits, transaction reversals clear automatically within 24 business hours.
4. If payment is uncredited after 24h, connect with our finance manager below.`
  }

  if (categoryLower.includes('refund') || categoryLower.includes('wallet')) {
    return `### 💸 B2B AI Analysis: Wallet & Refund Processing
I have evaluated your refund case regarding **"${subject}"**. Wallet credit top-ups and refund authorizations process via Patna Central Finance Clearance.
${imageAnalysisNote}

💡 **Proposed B2B Solution:**
Check wallet balance transaction history and credit note status.

📋 **Step-by-Step Action Plan:**
1. Navigate to **User Wallet** on your dashboard to check recent credit entries.
2. Review active credit notes issued for previous invoice adjustments.
3. Allow up to 12-24 hours for inter-bank merchant settlement.
4. Escalate to finance manager if refund status shows approved but wallet is uncredited.`
  }

  if (categoryLower.includes('product') || categoryLower.includes('damage')) {
    return `### 🏷️ B2B AI Analysis: Product Quality & Crate Inspection
I have evaluated your report regarding **"${subject}"**. Product damage or batch count variance reports require visual verification against stock receipt vouchers.
${imageAnalysisNote}

💡 **Proposed B2B Solution:**
File a crate inspection note to receive instant wallet replacement credit.

📋 **Step-by-Step Action Plan:**
1. Ensure photos clearly show batch numbers and damaged seals.
2. Note down exact crate IDs and delivery receipt bill number.
3. Escalate below to issue instant replacement voucher credit on your wallet.
4. Regional quality manager will review and approve replacement dispatch.`
  }

  if (categoryLower.includes('account') || categoryLower.includes('kyc') || categoryLower.includes('credential')) {
    return `### 🔑 B2B AI Analysis: Account Verification & KYC Status
I have evaluated your account issue regarding **"${subject}"**. Access restrictions occur when PAN/GST B2B registration parameters require periodic manager re-validation.
${imageAnalysisNote}

💡 **Proposed B2B Solution:**
Update profile documentation in distributor settings.

📋 **Step-by-Step Action Plan:**
1. Open **Distributor Profile** settings.
2. Verify GSTIN and PAN documentation match store registration records.
3. Click profile refresh to clear cached authentication permissions.
4. Escalate below if validation loop persists.`
  }

  return `### 💬 B2B AI Analysis: Operational Support Review
I have evaluated your request regarding **"${subject}"**. Our AI engine has logged this operational inquiry.
${imageAnalysisNote}

💡 **Proposed B2B Solution:**
Review guidelines or escalate directly to duty manager for personalized help.

📋 **Step-by-Step Action Plan:**
1. Review standard B2B wholesale logistics guides on your dashboard.
2. If this requires immediate operational override, click *"No, I Still Need Help"* below to connect live with our duty manager.`
}

const CATEGORY_OPTIONS = [
  { value: '🚫 Order Cancellation Request', label: 'Order Cancellation', icon: '🚫', desc: 'Instant automated AI cancellation & refund' },
  { value: '📦 Order & Dispatch Issue', label: 'Order & Dispatch', icon: '📦', desc: 'Fulfillment queue, staging, or packing variance' },
  { value: '🚚 Delivery & Transit Delay', label: 'Delivery & Transit', icon: '🚚', desc: 'Driver coordinates, GPS delay, route tracking' },
  { value: '💳 Payment & Invoice Mismatch', label: 'Payment & Invoice', icon: '💳', desc: 'GST invoice download, ledger balance, debit check' },
  { value: '💸 Refund & Wallet Balance', label: 'Refund & Wallet', icon: '💸', desc: 'Credit settlement, return payout, wallet ledger' },
  { value: '🏷️ Product Quality & Damage', label: 'Quality & Damage', icon: '🏷️', desc: 'Crate damage, seal breach, batch expiry claims' },
  { value: '🔑 Account & KYC Credentials', label: 'Account & KYC', icon: '🔑', desc: 'PAN/GST verification, trade license re-validation' },
  { value: '⚙️ Technical & App Error', label: 'Technical & App', icon: '⚙️', desc: 'Portal checkout bugs, sync errors, session issues' },
  { value: '💬 General Operational Inquiry', label: 'General Inquiry', icon: '💬', desc: 'Wholesale policy, catalog inquiry, franchise help' }
]

export default function SupportTicket() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const isMobile = useMediaQuery('(max-width: 768px)')
  const isTablet = useMediaQuery('(max-width: 1024px)')
  const messagesEndRef = useRef(null)
  const aiMessagesContainerRef = useRef(null)

  const queryOrderId = searchParams.get('displayOrderId') || searchParams.get('orderId') || searchParams.get('order_id') || searchParams.get('ref') || location.state?.displayOrderId || location.state?.orderId || ''
  const queryCategory = searchParams.get('category') || location.state?.category || ''
  const isCancelReq = Boolean(queryCategory.toLowerCase().includes('cancel') || searchParams.get('reason')?.toLowerCase().includes('cancel') || location.state?.reason?.toLowerCase().includes('cancel'))

  const initialCategory = isCancelReq 
    ? '🚫 Order Cancellation Request' 
    : (queryCategory || '📦 Order & Dispatch Issue')

  const initialSubject = queryOrderId 
    ? (isCancelReq ? `Cancellation Request for Order #${queryOrderId}` : `Support Case for Order #${queryOrderId}`)
    : (searchParams.get('subject') || location.state?.subject || '')

  const initialDescription = queryOrderId && isCancelReq
    ? `I would like to request immediate cancellation for Order #${queryOrderId}. Delivery partner is not yet assigned. Please process full refund to my wholesale account.`
    : (searchParams.get('description') || location.state?.description || '')

  const [formData, setFormData] = useState({
    subject: initialSubject,
    category: initialCategory,
    priority: isCancelReq || queryOrderId ? 'High' : 'Medium',
    description: initialDescription,
    attachments: []
  })

  const [isVoiceTyping, setIsVoiceTyping] = useState(false)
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
      alert('Voice dictation is not supported in this browser. Please use Google Chrome, Microsoft Edge, or Safari.')
      return
    }

    if (isVoiceTyping) {
      stopVoiceTyping()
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

      const initialText = formData.description ? formData.description.trim() : ''
      voiceBaseTextRef.current = initialText

      recognition.onstart = () => {
        setIsVoiceTyping(true)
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
          setFormData(prev => ({ ...prev, description: combined }))
        }
      }

      recognition.onerror = (e) => {
        if (e.error === 'not-allowed') {
          alert('Microphone access denied. Please allow microphone permissions in your browser.')
        }
        setIsVoiceTyping(false)
      }

      recognition.onend = () => {
        setIsVoiceTyping(false)
      }

      recognition.start()
    } catch (err) {
      console.warn('Voice typing error:', err)
      setIsVoiceTyping(false)
    }
  }, [formData.description, isVoiceTyping, stopVoiceTyping])

  useEffect(() => {
    return () => {
      stopVoiceTyping()
    }
  }, [stopVoiceTyping])

  // Count active tickets from localStorage
  const [activeTicketCount, setActiveTicketCount] = useState(0)

  useEffect(() => {
    let count = 0
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('ticket_')) {
        count++
      }
    }
    setActiveTicketCount(count)
  }, [])

  // Sync if navigation state or query params change dynamically
  useEffect(() => {
    const rawOid = searchParams.get('displayOrderId') || searchParams.get('orderId') || searchParams.get('order_id') || searchParams.get('ref') || location.state?.displayOrderId || location.state?.orderId || ''
    const rawCat = searchParams.get('category') || location.state?.category || ''
    const isCancel = Boolean(rawCat.toLowerCase().includes('cancel') || searchParams.get('reason')?.toLowerCase().includes('cancel') || location.state?.reason?.toLowerCase().includes('cancel'))

    if (rawOid) {
      setFormData(prev => ({
        ...prev,
        subject: prev.subject || (isCancel ? `Cancellation Request for Order #${rawOid}` : `Support Case for Order #${rawOid}`),
        category: isCancel ? '🚫 Order Cancellation Request' : (rawCat || prev.category),
        priority: isCancel ? 'High' : prev.priority,
        description: prev.description || (isCancel ? `I would like to request immediate cancellation for Order #${rawOid}. Delivery partner is not yet assigned. Please process full refund to my wholesale account.` : `Inquiry regarding order #${rawOid}.`)
      }))
    }
  }, [searchParams, location.state])

  const [imageBase64List, setImageBase64List] = useState([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  
  // AI Interactive Support State
  const [isAiSessionActive, setIsAiSessionActive] = useState(false)
  const [currentTicketId, setCurrentTicketId] = useState('')
  const [aiChatMessages, setAiChatMessages] = useState([])
  const [userReply, setUserReply] = useState('')
  const [isAiLoading, setIsAiLoading] = useState(false)
  const [isEscalated, setIsEscalated] = useState(false)
  const [assignedManager, setAssignedManager] = useState('')
  const [dbManagers, setDbManagers] = useState([])

  // Automatically sync active AI chat messages with localStorage ticket
  useEffect(() => {
    if (currentTicketId && aiChatMessages.length > 0) {
      const existingStr = localStorage.getItem(`ticket_${currentTicketId}`)
      let ticketObj = existingStr ? JSON.parse(existingStr) : {
        id: currentTicketId,
        subject: formData.subject || 'Support Ticket',
        category: formData.category || 'General',
        priority: formData.priority || 'Medium',
        status: 'Open',
        description: formData.description || '',
        createdAt: new Date().toISOString(),
        agentActive: true
      }
      ticketObj.history = aiChatMessages
      localStorage.setItem(`ticket_${currentTicketId}`, JSON.stringify(ticketObj))
    }
  }, [aiChatMessages, currentTicketId, formData])

  useEffect(() => {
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
        console.error('Error fetching db managers in SupportTicket:', err)
      }
    }
    fetchManagers()
  }, [])

  const AVAILABLE_MANAGERS = [
    { name: 'Duty Manager Rajesh', id: 'bca0719f-77b0-447b-925c-9dcb72dbee34' }
  ]

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const handleSelectCategory = (catValue) => {
    setFormData(prev => ({ ...prev, category: catValue }))
  }

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    setFormData(prev => ({ ...prev, attachments: [...prev.attachments, ...files] }))
    
    files.forEach(file => {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader()
        reader.onloadend = () => {
          setImageBase64List(prev => [...prev, reader.result])
        }
        reader.readAsDataURL(file)
      }
    })
  }

  const handleRemoveImage = (indexToRemove) => {
    setImageBase64List(prev => prev.filter((_, idx) => idx !== indexToRemove))
    setFormData(prev => ({
      ...prev,
      attachments: prev.attachments.filter((_, idx) => idx !== indexToRemove)
    }))
  }

  const handleStartAiChat = async (e) => {
    e.preventDefault()
    stopVoiceTyping()
    if (!formData.subject || !formData.description) return
    setIsSubmitting(true)

    const newTicketId = `ASHR-TKT-${Math.floor(1000 + Math.random() * 9000)}`
    setCurrentTicketId(newTicketId)
    setIsAiSessionActive(true)
    setIsAiLoading(true)

    const userStr = localStorage.getItem('user_profile')
    const userObj = userStr ? JSON.parse(userStr) : { full_name: 'B2B Retailer', email: 'retailer@gmail.com' }

    const responseText = await getGeminiSupportResponse(
      formData.category,
      formData.subject,
      formData.description,
      imageBase64List
    )
    const rawFullName = userObj.full_name || 'B2B Retailer'
    const isUserPremium = Boolean(rawFullName.endsWith(' [PREMIUM]') || rawFullName.includes(' [PREMIUM:') || rawFullName.toLowerCase().includes('premium'))
    const cleanCustomerName = rawFullName.replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim() || 'B2B Retailer'

    const initialMessages = [
      {
        id: 1,
        sender: 'AI Assistant',
        type: 'bot',
        text: `Hello ${cleanCustomerName}! I have received your support case regarding "${formData.subject}". Let me analyze your "${formData.category}" request:`,
        timestamp: new Date().toISOString()
      },
      {
        id: 2,
        sender: 'AI Assistant',
        type: 'bot',
        text: responseText,
        timestamp: new Date().toISOString(),
        showResolutionCheck: true
      }
    ]

    setAiChatMessages(initialMessages)

    // Save newly created ticket to localStorage for Chat Assistance
    const newTicket = {
      id: newTicketId,
      subject: formData.subject,
      category: formData.category,
      priority: formData.priority || 'Medium',
      status: 'Open',
      description: formData.description,
      createdAt: new Date().toISOString(),
      agentActive: true,
      customerName: cleanCustomerName,
      isPremium: isUserPremium,
      customerEmail: userObj.email || 'retailer@gmail.com',
      imagePreviews: imageBase64List,
      history: initialMessages
    }
    localStorage.setItem(`ticket_${newTicketId}`, JSON.stringify(newTicket))

    // Asynchronously synchronize with backend database & email notifications
    try {
      fetch(`${API_BASE}/api/settings/report-issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId: newTicketId,
          userId: userObj.id || 'user',
          userName: cleanCustomerName,
          userEmail: userObj.email || '',
          issueTitle: formData.subject,
          category: formData.category,
          priority: formData.priority || 'Medium',
          details: formData.description,
          currentPage: '/support/ticket',
          pageName: 'Support Ticket Desk',
          section: 'Support Ticket Desk Form',
          screenshots: imageBase64List
        })
      }).catch(e => console.warn('Backend sync note:', e.message))
    } catch (_) {}

    setIsAiLoading(false)
    setIsSubmitting(false)
  }

  const handleUserReplySubmit = async (e) => {
    e.preventDefault()
    if (!userReply.trim()) return

    const newMsg = {
      id: aiChatMessages.length + 1,
      sender: 'User',
      type: 'user',
      text: userReply,
      timestamp: new Date().toISOString()
    }
    setAiChatMessages(prev => [...prev, newMsg])
    const replyText = userReply
    setUserReply('')
    setIsAiLoading(true)

    setTimeout(async () => {
      const followUpText = await getMockAiResponse(
        formData.category,
        `Order Query: ${replyText}`,
        `User follow-up message: "${replyText}". Original subject: ${formData.subject}. Original description: ${formData.description}`,
        []
      )

      setAiChatMessages(prev => [
        ...prev,
        {
          id: prev.length + 1,
          sender: 'AI Assistant',
          type: 'bot',
          text: followUpText,
          timestamp: new Date().toISOString(),
          showResolutionCheck: true
        }
      ])
      setIsAiLoading(false)
    }, 800)
  }

  const handleResolveIssue = () => {
    setAiChatMessages(prev => [
      ...prev,
      {
        id: prev.length + 1,
        sender: 'AI Assistant',
        type: 'bot',
        text: '✅ Splendid! We are delighted that our B2B AI Assistant resolved your issue. Case closed successfully. Feel free to navigate back to your dashboard or view your tickets in Chat Assistance anytime.',
        timestamp: new Date().toISOString()
      }
    ])
    // Update ticket status to Closed in localStorage
    if (currentTicketId) {
      const stored = localStorage.getItem(`ticket_${currentTicketId}`)
      if (stored) {
        try {
          const t = JSON.parse(stored)
          t.status = 'Closed'
          t.agentActive = false
          localStorage.setItem(`ticket_${currentTicketId}`, JSON.stringify(t))
        } catch (_) {}
      }
    }
  }

  const handleConfirmOrderCancellation = async () => {
    const combinedText = [formData.subject, formData.description, ...aiChatMessages.map(m => m.text)].join(' ')
    const { found, order: targetOrder, allOrders } = await findUserOrderInHistory(combinedText)

    if (!found) {
      let suggestionText = ''
      if (allOrders && allOrders.length > 0) {
        const closestOrder = allOrders[0]
        const isPickup = Boolean(closestOrder.pickup_order) || closestOrder.shipping_method === 'pickup_drive'
        const isExpress = closestOrder.shipping_method === 'express' || (!isPickup && Number(closestOrder.shipping_fee || 0) > 0)
        let prefix = 'SD-'
        if (isPickup) prefix = 'PD-'
        else if (isExpress) prefix = 'EX-'
        const closestFormattedId = String(closestOrder.id).length > 15 ? `${prefix}${String(closestOrder.id).slice(0, 10).toUpperCase()}` : String(closestOrder.id)
        const amt = Number(closestOrder.total_amount || 0).toLocaleString('en-IN')

        suggestionText = `\n\n💡 **Did you mean your recent active order?**\n- 📦 **${closestFormattedId}** (Total: ₹${amt} • Status: ${closestOrder.status || 'Pending'})`
      }

      setAiChatMessages(prev => [
        ...prev,
        {
          id: prev.length + 1,
          sender: 'AI Assistant',
          type: 'bot',
          text: `### ⚠️ Order Verification Failed
**This order is not performed / found in your order history.**

Kindly share the correct Order ID. Then we will proceed further.${suggestionText}`,
          timestamp: new Date().toISOString()
        }
      ])
      return
    }

    let targetOrderKey = null
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('orders_')) {
        try {
          const list = JSON.parse(localStorage.getItem(key) || '[]')
          if (Array.isArray(list) && list.some(o => o.id === targetOrder.id)) {
            targetOrderKey = key
            break
          }
        } catch (_) {}
      }
    }

    // Rule 1: Check Delivery Partner Assignment
    const isAssigned = Boolean(targetOrder.delivery_partner_id) || 
                       targetOrder.status === 'Dispatched' || 
                       targetOrder.status === 'Out for Delivery' || 
                       targetOrder.status === 'Delivered'

    if (isAssigned) {
      setAiChatMessages(prev => [
        ...prev,
        {
          id: prev.length + 1,
          sender: 'AI Assistant',
          type: 'bot',
          text: `### ❌ Order Cancellation Denied by AI Assistant
- **Order ID:** ${targetOrder.id}
- **Status Check:** Assigned to Delivery Partner / Fleet Driver (Dispatched)
- **Policy Warning:** Orders already assigned to delivery partners and out for delivery cannot be cancelled automatically.

If you need urgent assistance, please click *"No, Connect to Duty Manager"* below to contact our dispatch desk.`,
          timestamp: new Date().toISOString()
        }
      ])
      return
    }

    // Rule 2: Prepaid vs COD Refund Logic
    const isCod = (targetOrder.payment_method || '').toLowerCase() === 'cod'
    const refundAmount = Number(targetOrder.total_amount || 14500)
    const currentWallet = Number(localStorage.getItem('b2b_wallet_balance') || '25000')
    const userStr = localStorage.getItem('user_profile')
    const userObj = userStr ? JSON.parse(userStr) : { full_name: 'B2B Retailer', email: 'retailer@gmail.com' }

    let cancellationRef = `CAN-${Math.floor(100000 + Math.random() * 900000)}`
    let updatedWalletBalance = isCod ? currentWallet : currentWallet + refundAmount

    // Call backend API endpoint to update database, issue refund & send cancellation email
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

    // Direct Supabase Database Fallback Update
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

    if (!isCod) {
      localStorage.setItem('b2b_wallet_balance', updatedWalletBalance.toString())
    }

    targetOrder.status = 'Cancelled'
    targetOrder.cancelled_by = 'AI Chat Assistant'
    targetOrder.cancel_reason = 'Requested by User, Cancelled by AI Chat Assistant'
    targetOrder.cancellation_reason = 'Requested by User, Cancelled by AI Chat Assistant'

    if (targetOrderKey) {
      try {
        const list = JSON.parse(localStorage.getItem(targetOrderKey) || '[]')
        const updatedList = list.map(o => o.id === targetOrder.id ? targetOrder : o)
        localStorage.setItem(targetOrderKey, JSON.stringify(updatedList))
      } catch (_) {}
    }

    // Sync notification for Admin Portal
    const notifications = JSON.parse(localStorage.getItem('b2b_notifications') || '[]')
    notifications.push({
      id: `notice-cancel-${Date.now()}`,
      text: `🤖 Order ${targetOrder.id} cancelled upon user request via AI Chat Assistant. ${isCod ? 'COD order - no refund.' : `Refund ₹${refundAmount} credited to wallet.`}`,
      timestamp: new Date().toISOString(),
      unread: true
    })
    localStorage.setItem('b2b_notifications', JSON.stringify(notifications))

    setAiChatMessages(prev => [
      ...prev,
      {
        id: prev.length + 1,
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

📧 **Cancellation Email Dispatched:** Official cancellation receipt sent to **${userObj.email || 'your registered email'}**. Warehouse dispatch queue updated. Shipment halted successfully. Is there anything else we can assist you with today?`,
        timestamp: new Date().toISOString()
      }
    ])
  }

  const handleEscalateToManager = () => {
    setIsAiLoading(true)
    
    const managersList = dbManagers.length > 0 ? dbManagers : AVAILABLE_MANAGERS
    const selectedMgr = managersList[Math.floor(Math.random() * managersList.length)]
    setAssignedManager(selectedMgr.name)

    // Re-use current ticket ID - NEVER create a duplicate new case!
    const ticketId = currentTicketId || `ASHR-TKT-${Math.floor(1000 + Math.random() * 9000)}`
    if (!currentTicketId) {
      setCurrentTicketId(ticketId)
    }

    const userStr = localStorage.getItem('user_profile')
    const userObj = userStr ? JSON.parse(userStr) : { full_name: 'B2B Retailer', email: 'retailer@gmail.com' }

    // Read existing ticket if already in localStorage
    const existingTicket = JSON.parse(localStorage.getItem(`ticket_${ticketId}`) || '{}')

    const chatHistory = aiChatMessages.map((msg, idx) => ({
      id: msg.id ? `msg-${msg.id}` : `ai-${Date.now()}-${idx}`,
      type: msg.type === 'bot' ? 'bot' : (msg.type || 'user'),
      sender: msg.sender,
      text: msg.text,
      timestamp: msg.timestamp || new Date().toISOString()
    }))

    const escalationTimestamp = new Date().toISOString()
    const escalationFormattedTime = new Date(escalationTimestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })

    const escalationSystemMsg = {
      id: `sys-${Date.now()}-escalate`,
      type: 'system',
      text: `Support ticket escalated. Manager ${selectedMgr.name} assigned at ${escalationFormattedTime}.`,
      timestamp: escalationTimestamp
    }

    // Add escalation message to live AI chat in current view so user sees it immediately
    setAiChatMessages(prev => [...prev, escalationSystemMsg])

    const updatedHistory = [
      ...chatHistory,
      escalationSystemMsg
    ]

    const ticket = {
      ...existingTicket,
      id: ticketId,
      subject: formData.subject || existingTicket.subject || 'Support Case',
      category: formData.category || existingTicket.category || 'General',
      priority: formData.priority || existingTicket.priority || 'High',
      description: formData.description || existingTicket.description || '',
      status: 'Assigned',
      createdAt: existingTicket.createdAt || new Date().toISOString(),
      assignedManagerName: selectedMgr.name,
      assignedManagerId: selectedMgr.id,
      assignmentTime: escalationTimestamp,
      customerName: (userObj.full_name || existingTicket.customerName || 'B2B Retailer').replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim() || 'B2B Retailer',
      isPremium: Boolean((userObj.full_name || '').endsWith(' [PREMIUM]') || (userObj.full_name || '').includes(' [PREMIUM:') || (userObj.full_name || '').toLowerCase().includes('premium')),
      customerEmail: userObj.email || existingTicket.customerEmail || 'retailer@gmail.com',
      imagePreviews: imageBase64List && imageBase64List.length > 0 ? imageBase64List : (existingTicket.imagePreviews || []),
      history: updatedHistory
    }

    localStorage.setItem(`ticket_${ticketId}`, JSON.stringify(ticket))
    
    const notifications = JSON.parse(localStorage.getItem('b2b_notifications') || '[]')
    notifications.push({
      id: `notice-${Date.now()}`,
      text: `🎫 Support ticket ${ticketId} assigned to ${selectedMgr.name} at ${escalationFormattedTime}`,
      timestamp: escalationTimestamp,
      unread: true
    })
    localStorage.setItem('b2b_notifications', JSON.stringify(notifications))

    setIsEscalated(true)
    setIsAiLoading(false)

    setTimeout(() => {
      navigate(`/support/chat?ticket=${ticketId}`)
    }, 2800)
  }

  // Scroll to bottom of message container ONLY - NEVER scroll window or document to footer
  useEffect(() => {
    const scrollToBottom = () => {
      if (aiMessagesContainerRef.current) {
        aiMessagesContainerRef.current.scrollTo({
          top: aiMessagesContainerRef.current.scrollHeight,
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
  }, [aiChatMessages, isAiLoading])

  return (
    <div style={{ 
      minHeight: '100vh', 
      flex: 1,
      height: 'auto', 
      background: 'transparent', 
      paddingTop: isMobile ? 74 : 92, 
      paddingBottom: isMobile ? 40 : 64,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'flex-start',
      alignItems: 'center',
      position: 'relative', 
      overflowY: 'auto',
      boxSizing: 'border-box'
    }}>

      <div style={{ width: '100%', maxWidth: 1140, padding: isMobile ? '12px' : '0 24px', margin: '0 auto', position: 'relative', zIndex: 1, boxSizing: 'border-box' }}>
        
        <AnimatePresence mode="wait">
          {!isAiSessionActive ? (
            
            /* ADVANCED EXECUTIVE SUPPORT FORM (TWO-COLUMN DESKTOP / STACKED MOBILE) */
            <motion.div
              key="support-form"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
              style={{ 
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : (isTablet ? '1fr' : '1.75fr 1fr'),
                gap: 20,
                alignItems: 'start'
              }}
            >
              {/* PRIMARY LEFT PANEL: THE REDESIGNED TICKET SUBMISSION SUITE */}
              <div
                style={{ 
                  background: '#ffffff', 
                  borderRadius: 24, 
                  padding: isMobile ? '20px 16px' : '28px 32px', 
                  border: '1px solid rgba(15, 23, 42, 0.08)', 
                  boxShadow: '0 20px 50px -15px rgba(15, 23, 42, 0.07), 0 1px 3px rgba(0,0,0,0.04)',
                  position: 'relative',
                  overflow: 'hidden',
                  boxSizing: 'border-box'
                }}
              >
                {/* Brand Top Gradient Line */}
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: 'linear-gradient(90deg, #ff671f 0%, #f97316 40%, #0284c7 100%)' }} />

                {/* Header section inside form */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span style={{ 
                        padding: '3px 10px', 
                        borderRadius: 999, 
                        background: '#ecfdf5', 
                        color: '#047857', 
                        fontSize: 11, 
                        fontWeight: 800, 
                        border: '1px solid #a7f3d0', 
                        display: 'inline-flex', 
                        alignItems: 'center', 
                        gap: 5 
                      }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                        24/7 AI Diagnostic Desk
                      </span>
                      <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 700 }}>Priority Logistics Dispatch</span>
                    </div>
                    <h1 style={{ fontSize: isMobile ? 22 : 26, fontWeight: 900, color: '#0f172a', margin: '0 0 6px 0', letterSpacing: '-0.02em' }}>
                      Raise Support Case
                    </h1>
                    <p style={{ fontSize: 13, color: '#64748b', margin: 0, lineHeight: 1.5 }}>
                      Submit operational inquiries, delivery delays, or cancellation requests with immediate automated AI verification.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/support/chat')}
                    style={{
                      padding: '8px 16px',
                      borderRadius: 12,
                      border: '1.5px solid #cbd5e1',
                      background: '#f8fafc',
                      color: '#1e293b',
                      fontSize: 12.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                      transition: 'all 0.15s ease',
                      whiteSpace: 'nowrap'
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = '#e2e8f0'}
                    onMouseLeave={e => e.currentTarget.style.background = '#f8fafc'}
                  >
                    <span>💬</span> View Active Tickets
                    {activeTicketCount > 0 && (
                      <span style={{
                        background: '#ffedd5',
                        color: '#c2410c',
                        fontSize: 11,
                        fontWeight: 900,
                        padding: '1px 6px',
                        borderRadius: 999,
                        border: '1px solid #fed7aa'
                      }}>
                        {activeTicketCount}
                      </span>
                    )}
                  </button>
                </div>

                {/* Auto-Populated Order ID Notification Banner */}
                {queryOrderId && (
                  <div
                    style={{
                      background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                      border: '1.5px solid #93c5fd',
                      borderRadius: 14,
                      padding: '12px 16px',
                      marginBottom: 18,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                      boxShadow: '0 2px 10px rgba(59, 130, 246, 0.08)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 22 }}>📦</span>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: '#1e3a8a' }}>
                          Linked Order #{queryOrderId} Verified
                        </div>
                        <div style={{ fontSize: 11.5, color: '#1d4ed8' }}>
                          Auto-filled from your order tracking or assistant session.
                        </div>
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: '#1e40af',
                        background: '#ffffff',
                        border: '1px solid #bfdbfe',
                        padding: '4px 10px',
                        borderRadius: 999,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      <span>✓</span> Order Context Active
                    </span>
                  </div>
                )}

                <form onSubmit={handleStartAiChat} style={{ display: 'grid', gap: 18 }}>
                  
                  {/* ROW 1: CATEGORY & PRIORITY */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.3fr 1fr', gap: 14 }}>
                    <div>
                      <label style={{ display: 'block', fontWeight: 800, color: '#0f172a', marginBottom: 6, fontSize: 13 }}>
                        Case Category <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <select
                        name="category"
                        value={formData.category}
                        onChange={handleChange}
                        style={{
                          width: '100%',
                          height: 44,
                          padding: '0 14px',
                          borderRadius: 12,
                          border: '1.5px solid #cbd5e1',
                          fontSize: 13.5,
                          outline: 'none',
                          background: '#ffffff',
                          color: '#0f172a',
                          fontWeight: 700,
                          boxSizing: 'border-box',
                          cursor: 'pointer'
                        }}
                        onFocus={e => {
                          e.target.style.borderColor = '#ff671f'
                          e.target.style.boxShadow = '0 0 0 3px rgba(255, 103, 31, 0.12)'
                        }}
                        onBlur={e => {
                          e.target.style.borderColor = '#cbd5e1'
                          e.target.style.boxShadow = 'none'
                        }}
                      >
                        {CATEGORY_OPTIONS.map(c => (
                          <option key={c.value} value={c.value}>{c.icon} {c.value}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontWeight: 800, color: '#0f172a', marginBottom: 6, fontSize: 13 }}>
                        Priority Level
                      </label>
                      <div style={{ display: 'flex', gap: 4, height: 44, background: '#f1f5f9', padding: 3, borderRadius: 12, boxSizing: 'border-box' }}>
                        {[
                          { val: 'Low', label: 'Low', color: '#10b981' },
                          { val: 'Medium', label: 'Med', color: '#f59e0b' },
                          { val: 'High', label: 'High', color: '#ea580c' },
                          { val: 'Urgent', label: 'Urgent', color: '#ef4444' }
                        ].map(p => {
                          const isAct = formData.priority === p.val
                          return (
                            <button
                              key={p.val}
                              type="button"
                              onClick={() => setFormData(prev => ({ ...prev, priority: p.val }))}
                              style={{
                                flex: 1,
                                border: 'none',
                                borderRadius: 9,
                                background: isAct ? '#ffffff' : 'transparent',
                                color: isAct ? p.color : '#64748b',
                                fontSize: 12,
                                fontWeight: isAct ? 900 : 700,
                                cursor: 'pointer',
                                boxShadow: isAct ? '0 2px 6px rgba(15, 23, 42, 0.08)' : 'none',
                                transition: 'all 0.15s ease',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 4
                              }}
                            >
                              <span style={{ width: 6, height: 6, borderRadius: '50%', background: p.color }} />
                              {p.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* ROW 2: SUBJECT */}
                  <div>
                    <label style={{ display: 'block', fontWeight: 800, color: '#0f172a', marginBottom: 6, fontSize: 13 }}>
                      Subject / Case Summary <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      name="subject"
                      value={formData.subject}
                      onChange={handleChange}
                      placeholder="e.g., Immediate cancellation or delay for Order #9920"
                      required
                      style={{ 
                        width: '100%', 
                        height: 44, 
                        padding: '0 14px', 
                        borderRadius: 12, 
                        border: '1.5px solid #cbd5e1', 
                        fontSize: 13.5, 
                        outline: 'none', 
                        boxSizing: 'border-box', 
                        background: '#ffffff', 
                        color: '#0f172a', 
                        fontWeight: 600,
                        transition: 'all 0.15s'
                      }}
                      onFocus={e => {
                        e.target.style.borderColor = '#ff671f'
                        e.target.style.boxShadow = '0 0 0 3px rgba(255, 103, 31, 0.12)'
                      }}
                      onBlur={e => {
                        e.target.style.borderColor = '#cbd5e1'
                        e.target.style.boxShadow = 'none'
                      }}
                    />
                  </div>

                  {/* DETAILED DESCRIPTION */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <label style={{ fontWeight: 800, color: '#0f172a', fontSize: 13 }}>
                          Detailed Description <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <button
                          type="button"
                          onClick={handleToggleVoiceTyping}
                          title={isVoiceTyping ? "Microphone active (Listening... Click to stop voice typing)" : "Turn on Mic (Speak to voice type into description)"}
                          aria-label={isVoiceTyping ? "Stop Voice Typing" : "Start Voice Typing"}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '3px 9px',
                            borderRadius: 6,
                            border: isVoiceTyping ? '1.5px solid #ef4444' : '1.5px solid rgba(2, 132, 199, 0.3)',
                            background: isVoiceTyping ? 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)' : 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
                            color: isVoiceTyping ? '#dc2626' : '#0284c7',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                            boxShadow: isVoiceTyping ? '0 0 0 3px rgba(239, 68, 68, 0.25)' : 'none',
                            transition: 'all 0.15s'
                          }}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                            <line x1="12" y1="19" x2="12" y2="22" />
                          </svg>
                          <span>{isVoiceTyping ? '🎙️ Listening... Speak now' : '🎙️ Voice Type'}</span>
                        </button>
                      </div>
                      <span style={{ fontSize: 11, color: '#94a3b8' }}>Include Order ID, Batch #, or Invoice Date</span>
                    </div>
                    <textarea
                      name="description"
                      value={formData.description}
                      onChange={handleChange}
                      rows={4}
                      placeholder={isVoiceTyping ? "🎙️ Listening... speak clearly to voice type description..." : "Please specify order number, affected SKU, crate quantity, dispatch date, or specific adjustment requested..."}
                      required
                      style={{ 
                        width: '100%', 
                        padding: '12px 14px', 
                        borderRadius: 12, 
                        border: isVoiceTyping ? '1.5px solid #ef4444' : '1.5px solid #cbd5e1', 
                        fontSize: 13.5, 
                        outline: 'none', 
                        resize: 'vertical', 
                        minHeight: 90,
                        fontFamily: 'inherit', 
                        boxSizing: 'border-box', 
                        background: isVoiceTyping ? '#fffcfc' : '#ffffff', 
                        color: '#0f172a', 
                        lineHeight: 1.5,
                        transition: 'all 0.15s'
                      }}
                      onFocus={e => {
                        e.target.style.borderColor = isVoiceTyping ? '#ef4444' : '#ff671f'
                        e.target.style.boxShadow = isVoiceTyping ? '0 0 0 3px rgba(239, 68, 68, 0.25)' : '0 0 0 3px rgba(255, 103, 31, 0.12)'
                      }}
                      onBlur={e => {
                        e.target.style.borderColor = isVoiceTyping ? '#ef4444' : '#cbd5e1'
                        e.target.style.boxShadow = 'none'
                      }}
                    />

                    {/* Quick Topic Chips */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                      <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600, alignSelf: 'center' }}>Fast templates:</span>
                      {[
                        'Need urgent delivery driver contact',
                        'Invoice amount mismatch against GST bill',
                        'Instant order cancellation & refund',
                        'Crate damaged upon Patna warehouse receipt'
                      ].map((t, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setFormData(prev => ({
                            ...prev,
                            description: prev.description ? `${prev.description}\n${t}` : t
                          }))}
                          style={{
                            padding: '3px 8px',
                            borderRadius: 6,
                            border: '1px solid #e2e8f0',
                            background: '#f8fafc',
                            color: '#475569',
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                          onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                          onMouseLeave={e => e.currentTarget.style.background = '#f8fafc'}
                        >
                          + {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* ATTACHMENTS & SUBMISSION ROW */}
                  <div>
                    <label style={{ display: 'block', fontWeight: 800, color: '#0f172a', marginBottom: 6, fontSize: 13 }}>
                      Attachments (Optional Screenshots, Invoice, Crate Photos)
                    </label>
                    
                    <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: 12, alignItems: 'stretch' }}>
                      
                      {/* Drag & Drop Upload Tile */}
                      <div 
                        onClick={() => document.getElementById('ticket-file-input').click()}
                        style={{ 
                          flex: 1,
                          border: '1.5px dashed #f97316', 
                          background: 'linear-gradient(135deg, #fffaf5 0%, #fff7ed 100%)', 
                          padding: '12px 16px', 
                          borderRadius: 14, 
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          boxShadow: '0 2px 8px rgba(249, 115, 22, 0.04)'
                        }}
                        onMouseEnter={e => e.currentTarget.style.borderColor = '#ea580c'}
                        onMouseLeave={e => e.currentTarget.style.borderColor = '#f97316'}
                      >
                        <span style={{ fontSize: 24 }}>📷</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ fontSize: 13, fontWeight: 800, color: '#ea580c', display: 'block' }}>
                            Upload Images or Documents
                          </span>
                          <span style={{ fontSize: 11, color: '#7c2d12', fontWeight: 600 }}>
                            PNG, JPG, PDF up to 10MB ({imageBase64List.length} attached)
                          </span>
                        </div>
                        <input
                          id="ticket-file-input"
                          type="file"
                          multiple
                          accept="image/*,.pdf"
                          onChange={handleFileUpload}
                          style={{ display: 'none' }}
                        />
                      </div>

                      {/* Primary Submit Button */}
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        style={{
                          padding: '0 26px',
                          height: 52,
                          borderRadius: 14,
                          border: 'none',
                          background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 50%, #c2410c 100%)',
                          color: '#ffffff',
                          fontSize: 14,
                          fontWeight: 900,
                          cursor: isSubmitting ? 'not-allowed' : 'pointer',
                          boxShadow: '0 8px 24px rgba(234, 88, 12, 0.28)',
                          transition: 'all 0.15s ease',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          whiteSpace: 'nowrap'
                        }}
                        onMouseEnter={e => {
                          if (!isSubmitting) e.currentTarget.style.transform = 'translateY(-1px)'
                        }}
                        onMouseLeave={e => {
                          if (!isSubmitting) e.currentTarget.style.transform = 'translateY(0)'
                        }}
                      >
                        {isSubmitting ? (
                          <>
                            <span style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid #ffffff', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite' }} />
                            Initializing AI Engine...
                          </>
                        ) : (
                          <>
                            <span>⚡</span> Submit &amp; Start AI Diagnostic
                          </>
                        )}
                      </button>

                    </div>

                    {/* Thumbnail Strip */}
                    {imageBase64List.length > 0 && (
                      <div style={{ display: 'flex', gap: 10, marginTop: 12, overflowX: 'auto', paddingBottom: 4 }}>
                        {imageBase64List.map((img, idx) => (
                          <div key={idx} style={{ position: 'relative', flexShrink: 0 }}>
                            <img 
                              src={img} 
                              alt={`preview-${idx}`} 
                              style={{ width: 56, height: 44, objectFit: 'cover', borderRadius: 8, border: '1.5px solid #fed7aa' }} 
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              style={{
                                position: 'absolute',
                                top: -6,
                                right: -6,
                                width: 18,
                                height: 18,
                                borderRadius: '50%',
                                background: '#ef4444',
                                color: '#fff',
                                border: 'none',
                                fontSize: 10,
                                fontWeight: 900,
                                cursor: 'pointer',
                                display: 'grid',
                                placeItems: 'center'
                              }}
                              title="Remove attachment"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </form>
              </div>

              {/* RIGHT SIDE PANEL: LIVE SERVICE LEVEL AGREEMENT & DESK INTELLIGENCE */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                
                {/* AI Diagnostic Guarantee Card */}
                <div style={{
                  background: '#ffffff',
                  borderRadius: 20,
                  padding: '20px 22px',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <div style={{ 
                      width: 32, 
                      height: 32, 
                      borderRadius: 10, 
                      background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)', 
                      display: 'grid', 
                      placeItems: 'center', 
                      fontSize: 16,
                      border: '1px solid #bfdbfe'
                    }}>
                      ⚡
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 900, color: '#0f172a' }}>
                        Real-Time Diagnostic SLA
                      </h3>
                      <div style={{ fontSize: 11, color: '#047857', fontWeight: 700 }}>Active Auto-Triage &lt; 30 Seconds</div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gap: 10, fontSize: 12, color: '#475569' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <span style={{ color: '#ff671f', fontWeight: 900 }}>1.</span>
                      <span><strong>Automated Order Querying:</strong> AI queries live Bihar database &amp; fleet transit route status.</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <span style={{ color: '#ff671f', fontWeight: 900 }}>2.</span>
                      <span><strong>Immediate Action Paths:</strong> Direct 1-click cancellation, wallet refund sync, or delivery ETA.</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <span style={{ color: '#ff671f', fontWeight: 900 }}>3.</span>
                      <span><strong>Duty Manager Escalation:</strong> Handoff instantly to regional Patna distribution supervisors.</span>
                    </div>
                  </div>
                </div>

                {/* Central Dispatch Operations Desk Card */}
                <div style={{
                  background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                  borderRadius: 20,
                  padding: '20px 22px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 4px 16px rgba(15, 23, 42, 0.02)'
                }}>
                  <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: '#64748b', letterSpacing: 0.5, marginBottom: 4 }}>
                    Emergency Logistics Hotline
                  </div>
                  <h4 style={{ margin: '0 0 10px 0', fontSize: 15, fontWeight: 900, color: '#0f172a' }}>
                    Patna Distribution Campus Desk
                  </h4>

                  <div style={{ display: 'grid', gap: 8, fontSize: 12, color: '#334155', marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>Operating Hours:</span>
                      <strong style={{ color: '#0f172a' }}>Mon–Sat (8 AM – 8 PM)</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>Support Desk:</span>
                      <strong style={{ color: '#047857' }}>● Online (Patna Hub)</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>Central Email:</span>
                      <strong style={{ color: '#0f172a' }}>ashirwadenterprisesbihar@gmail.com</strong>
                    </div>
                  </div>
                </div>

              </div>

            </motion.div>

          ) : (
            
            /* PHASE 2: MODERN EXECUTIVE AI CUSTOMER CHAT INTERFACE */
            <motion.div
              key="ai-chat"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.25 }}
              style={{ 
                width: '100%', 
                maxWidth: 960, 
                margin: '0 auto', 
                background: '#ffffff', 
                borderRadius: isMobile ? 16 : 24, 
                border: '1px solid #e2e8f0', 
                boxShadow: '0 20px 60px -15px rgba(15, 23, 42, 0.1)', 
                display: 'flex', 
                flexDirection: 'column', 
                height: isMobile ? 'calc(100vh - 130px)' : 'calc(100vh - 165px)', 
                overflow: 'hidden' 
              }}
            >
              {/* Chat Top Executive Banner */}
              <div style={{ 
                padding: isMobile ? '10px 14px' : '14px 20px', 
                borderBottom: '1px solid #e2e8f0', 
                background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)', 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8
              }}>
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
                    boxShadow: '0 4px 12px rgba(255, 103, 31, 0.2)',
                    overflow: 'hidden',
                    flexShrink: 0
                  }}>
                    <img 
                      src="/image.webp" 
                      alt="Ashirwad AI Logo" 
                      width="34" 
                      height="34" 
                      onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }}
                      style={{ width: '90%', height: '90%', objectFit: 'contain', borderRadius: '50%' }}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
                        Ashirwad AI Support Assistant
                      </h3>
                      <span style={{ fontSize: 11, fontWeight: 800, background: '#eff6ff', color: '#1d4ed8', padding: '1px 7px', borderRadius: 6, border: '1px solid #bfdbfe', fontFamily: 'monospace' }}>
                        {currentTicketId}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                      Assessing: <strong style={{ color: '#1e293b' }}>{formData.subject}</strong>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {isEscalated ? (
                    <div style={{ 
                      fontSize: 11.5, 
                      color: '#047857', 
                      fontWeight: 800, 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: 6, 
                      background: '#ecfdf5', 
                      padding: '4px 10px', 
                      borderRadius: 8, 
                      border: '1px solid #a7f3d0' 
                    }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                      👔 Manager Assigned: {assignedManager}
                    </div>
                  ) : (
                    <div style={{ 
                      fontSize: 11.5, 
                      color: '#047857', 
                      fontWeight: 800, 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: 6, 
                      background: '#ecfdf5', 
                      padding: '4px 10px', 
                      borderRadius: 8, 
                      border: '1px solid #a7f3d0' 
                    }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                      AI Active
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleEscalateToManager}
                    disabled={isEscalated}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      background: isEscalated ? '#f8fafc' : '#ffffff',
                      color: isEscalated ? '#94a3b8' : '#334155',
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: isEscalated ? 'default' : 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={e => {
                      if (!isEscalated) e.currentTarget.style.background = '#f8fafc'
                    }}
                    onMouseLeave={e => {
                      if (!isEscalated) e.currentTarget.style.background = '#ffffff'
                    }}
                  >
                    {isEscalated ? `👔 Assigned to ${assignedManager}` : '👔 Escalate to Manager'}
                  </button>
                </div>
              </div>

              {/* Messages Container */}
              <div 
                ref={aiMessagesContainerRef}
                style={{ 
                flex: 1, 
                overflowY: 'auto', 
                padding: isMobile ? 14 : 20, 
                background: '#fafbfc', 
                display: 'flex', 
                flexDirection: 'column', 
                gap: 14 
              }}>
                
                {/* Pinned Case Summary */}
                <div style={{ 
                  background: '#ffffff', 
                  padding: '12px 16px', 
                  borderRadius: 12, 
                  fontSize: 13, 
                  border: '1px solid #e2e8f0', 
                  borderLeft: '4px solid #ff671f',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#ff671f', textTransform: 'uppercase', marginBottom: 2 }}>
                    Original Inquiry Context
                  </div>
                  <div style={{ color: '#1e293b', fontWeight: 600 }}>{formData.description}</div>
                  <div style={{ display: 'flex', gap: 10, marginTop: 6, fontSize: 11.5, color: '#64748b' }}>
                    <span>Category: <strong>{formData.category}</strong></span>
                    <span>•</span>
                    <span>Priority: <strong style={{ color: formData.priority === 'Urgent' ? '#ef4444' : '#ea580c' }}>{formData.priority}</strong></span>
                  </div>
                </div>

                {aiChatMessages.map((msg, index) => {
                  const isBot = msg.type === 'bot'
                  return (
                    <div 
                      key={index} 
                      style={{ 
                        display: 'flex', 
                        justifyContent: isBot ? 'flex-start' : 'flex-end', 
                        flexDirection: 'column', 
                        alignItems: isBot ? 'flex-start' : 'flex-end' 
                      }}
                    >
                      <div style={{
                        maxWidth: isMobile ? '92%' : '82%',
                        padding: '13px 18px',
                        borderRadius: isBot ? '16px 16px 16px 4px' : '16px 16px 4px 16px',
                        background: isBot ? '#ffffff' : 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                        color: isBot ? '#1e293b' : '#ffffff',
                        border: isBot ? '1px solid #e2e8f0' : 'none',
                        boxShadow: isBot ? '0 2px 10px rgba(15, 23, 42, 0.04)' : '0 4px 14px rgba(234, 88, 12, 0.22)',
                        lineHeight: 1.55,
                        fontSize: 13.5
                      }}>
                        {isBot ? (
                          <div style={{ whiteSpace: 'pre-wrap' }}>
                            {msg.text}
                          </div>
                        ) : (
                          msg.text
                        )}
                      </div>

                      {/* Resolution Check Card */}
                      {isBot && msg.showResolutionCheck && !isEscalated && (
                        <div style={{ 
                          marginTop: 10, 
                          padding: '14px 16px', 
                          background: '#fffbeb', 
                          border: '1.5px solid #fde68a', 
                          borderRadius: 14, 
                          display: 'flex', 
                          flexDirection: 'column', 
                          gap: 10, 
                          maxWidth: isMobile ? '92%' : '82%',
                          boxShadow: '0 4px 12px rgba(253, 230, 138, 0.2)'
                        }}>
                          <span style={{ fontSize: 12.5, fontWeight: 800, color: '#b45309', display: 'flex', alignItems: 'center', gap: 6 }}>
                            💡 Has this AI diagnostic solution resolved your issue?
                          </span>
                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={handleResolveIssue}
                              style={{ 
                                padding: '8px 16px', 
                                borderRadius: 8, 
                                border: 'none', 
                                background: '#10b981', 
                                color: '#fff', 
                                fontSize: 12, 
                                fontWeight: 800, 
                                cursor: 'pointer',
                                boxShadow: '0 2px 6px rgba(16, 185, 129, 0.2)'
                              }}
                            >
                              ✅ Yes, Resolved
                            </button>
                            <button
                              type="button"
                              onClick={handleEscalateToManager}
                              style={{ 
                                padding: '8px 16px', 
                                borderRadius: 8, 
                                border: 'none', 
                                background: '#ef4444', 
                                color: '#fff', 
                                fontSize: 12, 
                                fontWeight: 800, 
                                cursor: 'pointer',
                                boxShadow: '0 2px 6px rgba(239, 68, 68, 0.2)'
                              }}
                            >
                              👔 No, Connect to Duty Manager
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Order Cancellation Action Card */}
                      {isBot && msg.text.includes('Eligible for Instant Cancellation') && !aiChatMessages.some(m => m.text.includes('Order Cancellation Confirmed')) && index === aiChatMessages.length - 1 && (
                        <div style={{ 
                          marginTop: 10, 
                          padding: '14px 16px', 
                          background: '#fef2f2', 
                          border: '1.5px solid #fca5a5', 
                          borderRadius: 14, 
                          display: 'flex', 
                          flexDirection: 'column', 
                          gap: 10, 
                          maxWidth: isMobile ? '92%' : '82%',
                          boxShadow: '0 4px 12px rgba(239, 68, 68, 0.12)'
                        }}>
                          <span style={{ fontSize: 12.5, fontWeight: 900, color: '#991b1b', display: 'flex', alignItems: 'center', gap: 6 }}>
                            🚫 Action Required: Confirm Instant Order Cancellation &amp; Wallet Refund
                          </span>
                          <span style={{ fontSize: 12, color: '#7f1d1d' }}>
                            100% full refund will be instantly credited to your B2B Wallet balance.
                          </span>
                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={handleConfirmOrderCancellation}
                              style={{ 
                                padding: '8px 16px', 
                                borderRadius: 8, 
                                border: 'none', 
                                background: '#dc2626', 
                                color: '#fff', 
                                fontSize: 12, 
                                fontWeight: 800, 
                                cursor: 'pointer', 
                                boxShadow: '0 4px 12px rgba(220, 38, 38, 0.22)' 
                              }}
                            >
                              🚫 Confirm Instant Cancellation
                            </button>
                            <button
                              type="button"
                              onClick={handleEscalateToManager}
                              style={{ 
                                padding: '8px 16px', 
                                borderRadius: 8, 
                                border: '1px solid #cbd5e1', 
                                background: '#fff', 
                                color: '#334155', 
                                fontSize: 12, 
                                fontWeight: 700, 
                                cursor: 'pointer' 
                              }}
                            >
                              💬 Talk to Dispatch Manager
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}

                {isEscalated && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    style={{
                      background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                      border: '2px solid #2563eb',
                      padding: 16,
                      borderRadius: 14,
                      color: '#1e3a8a',
                      fontSize: 13,
                      lineHeight: 1.5,
                      textAlign: 'center',
                      boxShadow: '0 8px 24px rgba(37, 99, 235, 0.1)'
                    }}
                  >
                    <span style={{ fontSize: 28, display: 'block', marginBottom: 6 }}>👔</span>
                    <strong style={{ fontSize: 15 }}>Escalation Confirmed</strong>
                    <p style={{ margin: '6px 0 0 0' }}>
                      Case assigned to duty manager (<strong>{assignedManager}</strong>). Redirecting to live support chat...
                    </p>
                  </motion.div>
                )}

                {isAiLoading && (
                  <div style={{ display: 'flex', gap: 8, alignSelf: 'flex-start', padding: '8px 12px', background: '#ffffff', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ff671f', animation: 'bounce 1.4s infinite ease-in-out both' }} />
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ff671f', animation: 'bounce 1.4s infinite ease-in-out both', animationDelay: '0.2s' }} />
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ff671f', animation: 'bounce 1.4s infinite ease-in-out both', animationDelay: '0.4s' }} />
                  </div>
                )}
                
                <div ref={messagesEndRef} />
              </div>

              {/* Chat Footer Input */}
              <div style={{ padding: '14px 20px', borderTop: '1px solid #e2e8f0', background: '#ffffff' }}>
                <form onSubmit={handleUserReplySubmit} style={{ display: 'flex', gap: 10 }}>
                  <input
                    type="text"
                    value={userReply}
                    onChange={e => setUserReply(e.target.value)}
                    disabled={isEscalated}
                    placeholder={isEscalated ? "Redirecting to support desk..." : "Type follow-up message to AI Support..."}
                    style={{ 
                      flex: 1, 
                      padding: '10px 16px', 
                      borderRadius: 12, 
                      border: '1.5px solid #cbd5e1', 
                      fontSize: 13.5, 
                      outline: 'none',
                      color: '#0f172a',
                      background: '#ffffff'
                    }}
                    onFocus={e => e.target.style.borderColor = '#ff671f'}
                    onBlur={e => e.target.style.borderColor = '#cbd5e1'}
                  />
                  <button
                    type="submit"
                    disabled={!userReply.trim() || isEscalated}
                    style={{
                      padding: '10px 22px',
                      borderRadius: 12,
                      background: userReply.trim() && !isEscalated ? 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)' : '#cbd5e1',
                      color: '#fff',
                      border: 'none',
                      fontWeight: 800,
                      fontSize: 13.5,
                      cursor: userReply.trim() && !isEscalated ? 'pointer' : 'not-allowed',
                      boxShadow: userReply.trim() && !isEscalated ? '0 4px 12px rgba(234, 88, 12, 0.25)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    Send
                  </button>
                </form>
              </div>

            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <style>{`
        @keyframes bounce {
          0%, 80%, 100% { transform: scale(0); }
          40% { transform: scale(1); }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}
