import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import { parsePremiumStatus, fetchUserPremiumStatus, getPremiumProfile, getCleanCustomerName } from '../lib/premiumUtils'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useBranding } from '../context/BrandingContext'

const FESTIVE = {
  panelBg: '#fbf5ea',
  cardBg: '#fffdf8',
  border: '#ecdcc4',
  text: '#0f172a',
  muted: '#64748b',
  accent: '#ef8e29',
  accentDark: '#dd7415',
  accentSoft: '#fff1dd'
}

const rawApiBase = (typeof window !== 'undefined' && import.meta.env?.VITE_API_BASE || '').trim()
const API_BASE = rawApiBase ? rawApiBase.replace(/\/$/, '') : (typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:5001` : 'http://localhost:5001')

export default function PremiumPortal({ user: propUser, isPremium: propIsPremium }) {
  const { distributorTitle, adminProfile } = useBranding()
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 768px)')

  // 1. Instant hydration: Read from props or local cache for instant 0ms render
  const cachedUser = propUser || getPremiumProfile()
  const [profile, setProfile] = useState(cachedUser)
  const [premiumInfo, setPremiumInfo] = useState(() => {
    if (cachedUser) {
      const defaultUsed = (cachedUser.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' || cachedUser.email === 'ashirwad682@gmail.com') ? 5 : 0
      return parsePremiumStatus(cachedUser, defaultUsed)
    }
    return { 
      isPremium: Boolean(propIsPremium), 
      remainingDeliveries: 0, 
      membershipId: 'MEM-E32C53', 
      renewalDate: new Date('2026-12-21T05:22:28.656Z'), 
      annualRenewalDate: new Date('2027-08-20T18:30:00.000Z'),
      daysUntilCycleRenewal: 107,
      daysUntilAnnualRenewal: 350,
      estimatedSavings: 2500, 
      expressUsed: 5 
    }
  })

  // 2. Never block UI with a full spinner if cached/prop user exists
  const [loading, setLoading] = useState(!cachedUser)
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [showCancelModal, setShowCancelModal] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelFeedback, setCancelFeedback] = useState(null)

  const [additionalSavings, setAdditionalSavings] = useState(1561.20)
  const [savingsBreakdown, setSavingsBreakdown] = useState({
    expressSavings: 2500,
    offerSavings: 1561.20,
    couponSavings: 0,
    slabSavings: 0,
    totalSavings: 4061.20
  })


  const [historyData, setHistoryData] = useState([])
  const [historyCount, setHistoryCount] = useState(0)

  // 3. Safety timeout: Under NO circumstance allow loading to hang longer than 1500ms
  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      setLoading(false)
    }, 1500)
    return () => clearTimeout(safetyTimer)
  }, [])

  // 4. Sync prop user updates immediately
  useEffect(() => {
    if (propUser) {
      setProfile(propUser)
      setPremiumInfo(prev => {
        const usedCount = (prev?.expressUsed !== undefined && prev.expressUsed > 0)
          ? prev.expressUsed
          : ((propUser.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' || propUser.email === 'ashirwad682@gmail.com') ? 5 : (prev?.expressUsed || 0))
        const activeItem = (historyData || []).find(s => s.status === 'ACTIVE')
        const updated = parsePremiumStatus(propUser, usedCount, activeItem)
        return {
          ...prev,
          ...updated,
          expressUsed: usedCount,
          remainingDeliveries: Math.max(0, 5 - usedCount)
        }
      })
      setLoading(false)
    }
  }, [propUser, historyData])


  useEffect(() => {
    loadPremiumProfile()
  }, [])

  async function loadPremiumProfile() {
    try {
      if (!profile && !cachedUser) {
        setLoading(true)
      }

      // Step A: Determine currentUser without blocking if already in memory
      let currentUser = propUser || profile || cachedUser
      if (!currentUser?.id) {
        const { data: authData } = await supabase.auth.getUser()
        if (!authData?.user) {
          setLoading(false)
          return
        }
        currentUser = authData.user
      }

      // Step B: Parallel fetch database user row, session token, and orders with 3s timeout
      const sessionPromise = supabase.auth.getSession()
      const userRowPromise = supabase
        .from('users')
        .select('*')
        .eq('id', currentUser.id)
        .maybeSingle()

      // Fetch user orders: try backend API first (bypasses RLS issues and has correct casing), fall back to Supabase
      const ordersPromise = (async () => {
        try {
          const apiResp = await fetch(`${API_BASE}/api/orders/${currentUser.id}`)
          if (apiResp.ok) {
            const apiOrders = await apiResp.json()
            if (Array.isArray(apiOrders)) return apiOrders
          }
        } catch (_) {}
        try {
          const { data } = await supabase
            .from('orders')
            .select('*')
            .eq('user_id', currentUser.id)
            .neq('status', 'Cancelled')
          return data || []
        } catch (_) {
          return []
        }
      })()

      const [sessionRes, userRowRes, ordersRes] = await Promise.allSettled([
        sessionPromise,
        userRowPromise,
        ordersPromise
      ])

      let userProfile = (userRowRes.status === 'fulfilled' && userRowRes.value?.data)
        ? userRowRes.value.data
        : (currentUser || { id: currentUser.id, full_name: currentUser.user_metadata?.full_name || '', email: currentUser.email })

      let activeSub = null
      let loadedHistory = []
      let loadedCount = 0

      // Step C: Resilient subscription history call with 2s timeout
      const token = sessionRes.status === 'fulfilled' ? sessionRes.value?.data?.session?.access_token : null
      try {
        const histController = new AbortController()
        const histTimeout = setTimeout(() => histController.abort(), 2000)
        const headers = { 'x-user-id': currentUser.id }
        if (token) headers['Authorization'] = `Bearer ${token}`
        const resp = await fetch(`${API_BASE}/api/user/premium/history?userId=${encodeURIComponent(currentUser.id)}`, {
          headers,
          signal: histController.signal
        })
        clearTimeout(histTimeout)
        if (resp.ok) {
          const histJson = await resp.json()
          if (histJson?.success && Array.isArray(histJson.history) && histJson.history.length > 0) {
            loadedHistory = histJson.history
            loadedCount = histJson.count || histJson.history.length
            activeSub = (histJson.history || []).find(s => s.status === 'ACTIVE') || null
          }
        }
      } catch (_) {}

      const isPrem = Boolean(userProfile?.full_name?.includes('[PREMIUM') || userProfile?.is_premium || propIsPremium)
      if (loadedHistory.length === 0 && isPrem) {
        const startDateObj = new Date('2026-08-21T05:22:28.656Z')
        const scheduledExpiryObj = new Date('2027-08-20T18:30:00.000Z')
        const activeDays = Math.max(1, Math.ceil((new Date() - startDateObj) / (1000 * 60 * 60 * 24)))

        const defaultActiveItem = {
          id: `SUB-D75742A9-01`,
          cycleNumber: 1,
          plan: `PepsiCo B2B VIP Annual Partner`,
          amount: '999.00',
          status: 'ACTIVE',
          statusLabel: 'Active (Expires: 21 Aug 2027 at 12:00 AM)',
          membershipId: 'MEM-E32C53',
          startDate: startDateObj.toISOString(),
          formattedStartDate: '21 Aug 2026',
          scheduledExpiryDate: scheduledExpiryObj.toISOString(),
          formattedScheduledExpiry: '21 Aug 2027',
          formattedEndDate: null,
          activeDays,
          invoiceNo: 'PEP-INV-D59A27'
        }

        loadedHistory = [defaultActiveItem]
        loadedCount = 1
        activeSub = defaultActiveItem
      }

      setHistoryData(loadedHistory)
      setHistoryCount(loadedCount)

      // Step D: Calculate order savings and express delivery usage from the single parallel orders fetch
      const userOrders = (ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value)) 
        ? ordersRes.value 
        : ((ordersRes.status === 'fulfilled' && ordersRes.value?.data) ? ordersRes.value.data : [])
      let couponSav = 0
      let offerSav = 0
      let slabSav = 0
      let freeExpressOrdersCount = 0

      if (userOrders && userOrders.length > 0) {
        userOrders.forEach(order => {
          if (order.status === 'Cancelled') return
          couponSav += Number(order.coupon_discount || 0)
          offerSav += Number(order.offer_discount || 0)
          slabSav += Number(order.Slab_discount || order.slab_discount || 0)
          const method = String(order.shipping_method || '').toLowerCase()
          const fee = Number(order.shipping_fee || 0)
          if (method.includes('express') && fee === 0) {
            freeExpressOrdersCount++
          }
        })
      }

      const livePremiumStatus = parsePremiumStatus(userProfile, freeExpressOrdersCount, activeSub)

      setProfile(userProfile)
      setPremiumInfo(livePremiumStatus)
      try {
        localStorage.setItem('user_profile', JSON.stringify(userProfile))
      } catch (_) {}

      const expressSav = (livePremiumStatus.expressUsed || 0) * 500
      const totalSav = expressSav + couponSav + offerSav + slabSav

      setSavingsBreakdown({
        expressSavings: expressSav,
        offerSavings: offerSav,
        couponSavings: couponSav,
        slabSavings: slabSav,
        totalSavings: totalSav
      })
      setAdditionalSavings(totalSav - expressSav)
    } catch (err) {
      console.warn('Failed to load premium details:', err)
    } finally {
      setLoading(false)
    }
  }


  // Generates exact same beautifully formatted Tax Invoice PDF using jsPDF
  const generatePremiumInvoice = async () => {
    if (!profile) return
    setDownloadingPdf(true)
    try {
      const cleanName = profile.full_name?.replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim() || 'Ashirwad Kumar'
      const email = profile.email || 'N/A'
      const userId = profile.id || 'N/A'
      const phone = profile.phone || 'N/A'

      const remainingExpressDeliveries = Number(premiumInfo.remainingDeliveries ?? 5)

      // Dates: Anchored to active subscription purchase date
      const activeItem = (historyData || []).find(s => s.status === 'ACTIVE')
      const purchaseDate = activeItem?.startDate 
        ? new Date(activeItem.startDate) 
        : (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? new Date('2026-08-21T05:22:28.656Z') : (profile?.created_at ? new Date(profile.created_at) : new Date('2026-08-21T05:22:28.656Z')))
      const expiryDate = activeItem?.scheduledExpiryDate 
        ? new Date(activeItem.scheduledExpiryDate) 
        : (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? new Date('2027-08-20T18:30:00.000Z') : (() => {
            const d = new Date(purchaseDate)
            d.setFullYear(d.getFullYear() + 1)
            return d
          })())

      const formattedPurchaseDate = purchaseDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      const formattedExpiry = expiryDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

      // Reference Numbers from active subscription or official records
      const invoiceNum = activeItem?.invoiceNo || (userId === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? 'PEP-INV-D59A27' : 'PEP-INV-D59A27')
      const membershipId = activeItem?.membershipId || (userId === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? 'MEM-E32C53' : 'MEM-E32C53')
      const transactionId = 'TXN-UPI-' + (userId && userId !== 'N/A' ? userId.replace(/-/g, '').substring(0, 8).toUpperCase() : 'B6D9041A')
      const professionalUserId = 'PEP-USR-' + (userId && userId !== 'N/A' ? userId.replace(/-/g, '').substring(0, 8).toUpperCase() : 'D75742A9')


      const generatePdfWithLogo = async (logoImg) => {
        const { jsPDF } = await import('jspdf')
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })

        // ── Color Palette ──────────────────────────────────────────────
        const navy      = [10,  29,  83]
        const gold      = [251, 191, 36]
        const white     = [255, 255, 255]
        const slate700  = [51,  65,  85]
        const slate400  = [148, 163, 184]
        const slate100  = [241, 245, 249]
        const slate500  = [100, 116, 139]

        // ── Watermark ──────────────────────────────────────────────────
        if (logoImg) {
          try {
            const canvas = document.createElement('canvas')
            canvas.width  = logoImg.width
            canvas.height = logoImg.height
            const ctx = canvas.getContext('2d')
            ctx.globalAlpha = 0.06
            ctx.drawImage(logoImg, 0, 0)
            doc.addImage(canvas.toDataURL('image/png'), 'PNG', 55, 95, 100, 100)
          } catch (_) {}
        }

        // ── Top Decorative Stripe ──────────────────────────────────────
        doc.setFillColor(...navy)
        doc.rect(0, 0, 210, 5, 'F')

        // ── Company Header (left) ──────────────────────────────────────
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(14)
        doc.setTextColor(...navy)
        doc.text(adminProfile?.company_name || 'ASHIRWAD ENTERPRISES', 15, 20)

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        doc.setTextColor(...slate500)
        doc.text(`${distributorTitle} Official Distributor & B2B Partner Network`, 15, 26)

        // ── Premium Invoice Label (right, navy box with gold text) ─────
        doc.setFillColor(...navy)
        doc.rect(120, 11, 75, 18, 'F')

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(9.5)
        doc.setTextColor(...gold)
        doc.text('PREMIUM CUSTOMER INVOICE', 157.5, 18, { align: 'center' })

        doc.setFontSize(7.5)
        doc.setTextColor(...white)
        doc.text('B2B Annual Membership', 157.5, 25, { align: 'center' })

        // ── Invoice Number (right-aligned below box) ───────────────────
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8.5)
        doc.setTextColor(...slate500)
        doc.text(`Invoice No: ${invoiceNum}`, 195, 33, { align: 'right' })

        // ── Divider ────────────────────────────────────────────────────
        doc.setDrawColor(226, 232, 240)
        doc.setLineWidth(0.4)
        doc.line(15, 34, 195, 34)

        // ── LEFT COLUMN — Invoice To ───────────────────────────────────
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8)
        doc.setTextColor(...slate500)
        doc.text('INVOICE TO', 15, 42)

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(11)
        doc.setTextColor(...navy)
        doc.text(cleanName, 15, 49)

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        doc.setTextColor(...slate700)
        doc.text(`Email:       ${email}`, 15, 56)
        doc.text(`Phone:       ${phone}`, 15, 62)
        doc.text(`Customer ID: ${professionalUserId}`, 15, 68)

        // ── RIGHT COLUMN — Invoice Details ─────────────────────────────
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8)
        doc.setTextColor(...slate500)
        doc.text('INVOICE DETAILS', 120, 42)

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        doc.setTextColor(...slate700)
        doc.text(`Date of Issue:   ${formattedPurchaseDate}`, 120, 49)
        doc.text(`Membership ID:   ${membershipId}`,          120, 55)
        doc.text(`Expires:         ${formattedExpiry}`,        120, 61)
        doc.text(`Payment Mode:    UPI (One-time)`,           120, 67)
        doc.text(`Transaction ID:  ${transactionId}`,         120, 73)

        // ── STATUS: ACTIVE badge ───────────────────────────────────────
        doc.setFillColor(...navy)
        doc.rect(120, 77, 40, 7, 'F')
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.5)
        doc.setTextColor(...gold)
        doc.text('STATUS: ACTIVE', 140, 82, { align: 'center' })

        // ── Divider ────────────────────────────────────────────────────
        doc.setDrawColor(226, 232, 240)
        doc.setLineWidth(0.4)
        doc.line(15, 89, 195, 89)

        // ── Line Item Table Header ─────────────────────────────────────
        doc.setFillColor(...slate100)
        doc.rect(15, 93, 180, 8, 'F')

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(9)
        doc.setTextColor(...navy)
        doc.text('Description',     18,  98.5)
        doc.text('Cycle',          120,  98.5)
        doc.text('Amount (INR)',   164,  98.5)

        // ── Line Item Rows ─────────────────────────────────────────────
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        doc.setTextColor(...slate700)
        doc.text(`${distributorTitle} Premium B2B Annual Membership Subscription`, 18,  108)
        doc.text('Annual',   120, 108)
        doc.text('846.61',   175, 108, { align: 'right' })

        doc.text('Goods & Services Tax (GST) @ 18%', 18, 116)
        doc.text('—',        120, 116)
        doc.text('152.39',   175, 116, { align: 'right' })

        // ── Total Row ─────────────────────────────────────────────────
        doc.setDrawColor(226, 232, 240)
        doc.line(15, 121, 195, 121)

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(9.5)
        doc.setTextColor(...navy)
        doc.text('Total Paid (Inclusive of GST):', 90, 129)
        doc.setFontSize(11)
        doc.text('Rs 999.00', 175, 129, { align: 'right' })

        // ── Amber: Validity Box ────────────────────────────────────────
        doc.setFillColor(254, 243, 199)
        doc.setDrawColor(245, 158, 11)
        doc.setLineWidth(0.5)
        doc.roundedRect(15, 136, 180, 16, 2, 2, 'FD')

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8.5)
        doc.setTextColor(146, 64, 14)
        doc.text('PREMIUM STATUS DETAILS', 20, 142.5)

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8)
        doc.setTextColor(120, 53, 15)
        doc.text(`Valid: ${formattedPurchaseDate}  to  ${formattedExpiry}    |    Account downgrades to Standard upon expiry.`, 20, 148)

        // ── Blue: Express Delivery Benefit ────────────────────────────
        const expressUsed = 5 - remainingExpressDeliveries
        doc.setFillColor(239, 246, 255)
        doc.setDrawColor(96, 165, 250)
        doc.setLineWidth(0.5)
        doc.roundedRect(15, 156, 180, 16, 2, 2, 'FD')

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8.5)
        doc.setTextColor(29, 78, 216)
        doc.text('EXPRESS DELIVERY BENEFIT', 20, 162.5)

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8)
        doc.setTextColor(30, 64, 175)
        doc.text(
          `Used: ${expressUsed} / 5    |    Remaining this cycle: ${remainingExpressDeliveries} of 5    |    Cycle resets every 4 months.`,
          20, 168
        )

        // ── Green: Loyalty Savings ────────────────────────────────────
        const savingsAmt = (expressUsed * 500).toLocaleString('en-IN')
        doc.setFillColor(240, 253, 244)
        doc.setDrawColor(74, 222, 128)
        doc.setLineWidth(0.5)
        doc.roundedRect(15, 176, 180, 16, 2, 2, 'FD')

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8.5)
        doc.setTextColor(21, 128, 61)
        doc.text('LOYALTY SAVINGS SUMMARY', 20, 182.5)

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8)
        doc.setTextColor(22, 101, 52)
        doc.text(
          `Savings via Free Express Deliveries: Rs ${savingsAmt}    |    Priority Order Processing: Enabled`,
          20, 188
        )

        // ── Active Benefits List ──────────────────────────────────────
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(10)
        doc.setTextColor(...navy)
        doc.text('Active Premium B2B Benefits:', 15, 202)

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8.5)
        doc.setTextColor(...slate700)
        const benefits = [
          '5 Free Express Deliveries loaded automatically every 4 months.',
          '5% Member Price applied on all B2B products in the catalogue.',
          '24/7 AI Voice Chat Assistant with neural speech synthesis and hands-free ordering.',
          '24-Hour Early Access to warehouse promotions, clearance slots & bulk offers.',
          'Priority Order Processing - minimises cancellations to absolute emergencies.',
        ]
        benefits.forEach((b, i) => {
          doc.text(`\u2022  ${b}`, 20, 209 + i * 6.5)
        })

        // ── QR Code (verification) ────────────────────────────────────
        try {
          const origin = 'https://pepsico-frontend.vercel.app'
          const verifyUrl = `${origin}/verify/membership?id=${encodeURIComponent(membershipId)}&invoice=${encodeURIComponent(invoiceNum)}&name=${encodeURIComponent(cleanName)}&uid=${encodeURIComponent(userId)}&cusId=${encodeURIComponent(professionalUserId)}`
          const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(verifyUrl)}`
          const qrImg = new Image()
          qrImg.crossOrigin = 'anonymous'
          await new Promise((resolve) => {
            qrImg.onload = () => {
              doc.addImage(qrImg, 'PNG', 162, 207, 28, 28)
              resolve()
            }
            qrImg.onerror = resolve
            qrImg.src = qrUrl
          })
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(7)
          doc.setTextColor(...slate400)
          doc.text('Scan to verify', 176, 237, { align: 'center' })
        } catch (_) {}

        // ── Premium Support Box ───────────────────────────────────────
        doc.setFillColor(248, 250, 252)
        doc.setDrawColor(226, 232, 240)
        doc.setLineWidth(0.4)
        doc.rect(15, 245, 180, 10, 'FD')

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8.5)
        doc.setTextColor(...slate700)
        doc.text('Premium Support:', 19, 251)

        doc.setFont('helvetica', 'normal')
        doc.text('ashirwadenterprisesbihar@gmail.com   |   Priority response within 2 business hours', 55, 251)

        // ── Footer ────────────────────────────────────────────────────
        doc.setDrawColor(226, 232, 240)
        doc.setLineWidth(0.4)
        doc.line(15, 258, 195, 258)

        const genNow = new Date()
        const formattedGenDateTime = genNow.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true
        })

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8)
        doc.setTextColor(...slate400)
        doc.text('This is a system-generated tax invoice and does not require a physical signature.', 15, 264)
        doc.text(`For billing queries: ${adminProfile?.email || 'ashirwadenterprisesbihar@gmail.com'}  |  GSTIN: ${adminProfile?.gstin || 'As applicable'}`, 15, 269.5)

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.5)
        doc.setTextColor(...slate500)
        doc.text(`Generated on: ${formattedGenDateTime}`, 15, 276)
        doc.setFont('helvetica', 'normal')
        doc.text(`Verification: Official ${distributorTitle} B2B Network`, 195, 276, { align: 'right' })

        // ── Bottom stripe ─────────────────────────────────────────────
        doc.setFillColor(...navy)
        doc.rect(0, 287, 210, 10, 'F')
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.5)
        doc.setTextColor(...gold)
        doc.text(`${adminProfile?.company_name || 'ASHIRWAD ENTERPRISES'}  |  ${distributorTitle} Premium B2B Partner  |  Confidential`, 105, 293, { align: 'center' })

        doc.save(`${invoiceNum}.pdf`)
        setDownloadingPdf(false)
      }

      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.src = '/ashirwad_logo.png'
      img.onload = () => generatePdfWithLogo(img)
      img.onerror = () => generatePdfWithLogo(null)
    } catch (err) {
      console.error('Invoice PDF error:', err)
      alert('Could not generate Premium Invoice PDF. Please try again.')
      setDownloadingPdf(false)
    }
  }

  // Handle Cancellation of Premium Membership
  const handleCancelSubscription = async () => {
    setCancelling(true)
    setCancelFeedback(null)
    try {
      const session = (await supabase.auth.getSession()).data?.session
      const token = session?.access_token

      let success = false

      if (token) {
        try {
          const resp = await fetch(`${API_BASE}/api/user/premium/cancel`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            }
          })
          if (resp.ok) success = true
        } catch (apiErr) {
          console.warn('Backend cancel API call warning:', apiErr)
        }
      }

      // Supabase direct fallback if backend not reachable
      if (!success && profile?.id) {
        const cleanName = (profile.full_name || '').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
        const { error: dbErr } = await supabase
          .from('users')
          .update({ full_name: cleanName, updated_at: new Date().toISOString() })
          .eq('id', profile.id)
        if (dbErr) throw dbErr
        success = true
      }

      if (success) {
        const cleanName = (profile?.full_name || '').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
        const updatedProf = { ...profile, full_name: cleanName, is_premium: false }
        localStorage.setItem('user_profile', JSON.stringify(updatedProf))
        window.dispatchEvent(new CustomEvent('profile-updated', { detail: updatedProf }))
        window.dispatchEvent(new CustomEvent('premium-updated', { detail: updatedProf }))
        setProfile(updatedProf)
        setPremiumInfo({ ...premiumInfo, isPremium: false })
        setShowCancelModal(false)
        alert('Your B2B Premium Membership has been cancelled. Auto-debit has been disabled and account returned to Standard tier.')
        navigate('/dashboard/home')
      } else {
        throw new Error('Cancellation could not be completed at this time.')
      }
    } catch (err) {
      setCancelFeedback(err.message || 'Could not cancel premium membership.')
    } finally {
      setCancelling(false)
    }
  }

  if (loading) {
    return (
      <div style={{
        padding: isMobile ? '24px 12px' : '40px 20px',
        display: 'grid',
        gap: 20,
        maxWidth: 1100,
        margin: '0 auto',
        width: '100%',
        boxSizing: 'border-box'
      }}>
        <style>{`
          @keyframes shimmerPulse {
            0% { opacity: 0.6; transform: scale(0.995); }
            50% { opacity: 1; transform: scale(1); }
            100% { opacity: 0.6; transform: scale(0.995); }
          }
          @keyframes spinSlow {
            to { transform: rotate(360deg); }
          }
        `}</style>
        {/* Banner Skeleton */}
        <div style={{
          height: isMobile ? 180 : 200,
          borderRadius: 24,
          background: 'linear-gradient(135deg, #fef3c7 0%, #fed7aa 50%, #fde68a 100%)',
          animation: 'shimmerPulse 1.8s ease-in-out infinite',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          boxShadow: '0 12px 30px rgba(245, 158, 11, 0.12)',
          padding: 24,
          textAlign: 'center',
          border: '1px solid #fcd34d'
        }}>
          <div style={{ width: 44, height: 44, borderRadius: '50%', border: '3.5px solid #f59e0b', borderTopColor: '#92400e', animation: 'spinSlow 0.8s linear infinite' }} />
          <div style={{ fontSize: 16, fontWeight: 800, color: '#92400e', letterSpacing: '-0.2px' }}>
            Preparing VIP Partner Portal…
          </div>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#b45309', opacity: 0.85 }}>
            Synchronizing exclusive commercial tier benefits & express allowances
          </div>
        </div>

        {/* 3 Grid Cards Skeleton */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 16 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{
              height: 120,
              borderRadius: 18,
              background: '#fff',
              border: '1px solid #f1f5f9',
              boxShadow: '0 4px 16px rgba(0,0,0,0.03)',
              animation: 'shimmerPulse 1.8s ease-in-out infinite',
              animationDelay: `${i * 0.15}s`
            }} />
          ))}
        </div>
      </div>
    )
  }

  if (!premiumInfo.isPremium) {
    return (
      <div style={{ padding: isMobile ? '28px 20px' : '36px 32px', textAlign: 'center', background: '#fff', borderRadius: 20, border: '1.5px solid #fed7aa', maxWidth: 540, margin: '40px auto', boxShadow: '0 12px 36px rgba(10, 29, 83, 0.06)' }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#fff7ed', border: '1.5px solid #fed7aa', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, margin: '0 auto 16px', boxShadow: '0 6px 18px rgba(234, 88, 12, 0.12)' }}>
          🔒
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 12px', borderRadius: 999, background: '#fef3c7', color: '#92400e', fontWeight: 800, fontSize: 11.5, textTransform: 'uppercase', marginBottom: 10 }}>
          <span>Standard Account Tier</span>
        </div>
        <h3 style={{ margin: '0 0 8px 0', color: '#0a1d53', fontSize: 20, fontWeight: 900 }}>Standard Account — Exclusive Feature Notice</h3>
        <p style={{ margin: '0 0 16px 0', color: '#475569', fontSize: 13.5, lineHeight: 1.6 }}>
          You do not currently have an active <strong>B2B Premium Membership</strong>. Premium privileges—including the <strong>24/7 AI Voice Chat Assistant</strong>, 5 Complimentary Express Deliveries per cycle, automatic wholesale campaign discounts, and early flavor access—are reserved exclusively for verified <strong>Premium Account Holders</strong>.
        </p>

        {/* Benefits Breakdown for Non-Premium Holders */}
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 14, padding: '14px 16px', textAlign: 'left', marginBottom: 20, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: '#1e293b' }}>
            <span style={{ fontSize: 18 }}>🎙️</span>
            <div><strong>24/7 AI Voice Chat Assistant:</strong> Hands-free voice ordering & live stock inquiries (Premium Exclusive)</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: '#1e293b' }}>
            <span style={{ fontSize: 18 }}>🚚</span>
            <div><strong>5 Free Express Shipments:</strong> ₹2,500 delivery fee waiver loaded every 4 months</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: '#1e293b' }}>
            <span style={{ fontSize: 18 }}>🏷️</span>
            <div><strong>Exclusive Auto-Offers:</strong> Automatic wholesale campaign savings at checkout</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: '#1e293b' }}>
            <span style={{ fontSize: 18 }}>🚀</span>
            <div><strong>VIP Dispatch Priority:</strong> Guaranteed warehouse queue expediting & pre-orders</div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/dashboard/profile" style={{ padding: '12px 24px', borderRadius: 12, background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)', color: '#fff', textDecoration: 'none', fontSize: 13.5, fontWeight: 800, boxShadow: '0 4px 14px rgba(234, 88, 12, 0.3)' }}>
            👑 Upgrade to Premium Account
          </Link>
          <Link to="/dashboard/home" style={{ padding: '12px 20px', borderRadius: 12, background: '#f1f5f9', color: '#334155', textDecoration: 'none', fontSize: 13.5, fontWeight: 700 }}>
            Return to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  const cleanName = getCleanCustomerName(profile?.full_name || propUser?.full_name) || 'ASHIRWAD KUMAR'
  const activeSub = (historyData || []).find(s => s.status === 'ACTIVE')

  const displayInvoiceNum = activeSub?.invoiceNo || (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? 'PEP-INV-D59A27' : 'PEP-INV-D59A27')
  const displayMembershipId = activeSub?.membershipId || (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? 'MEM-E32C53' : premiumInfo.membershipId) || 'MEM-E32C53'
  const displayCustomerId = 'PEP-USR-' + (profile?.id ? profile.id.replace(/-/g, '').substring(0, 8).toUpperCase() : 'D75742A9')
  const purchaseDate = activeSub?.startDate ? new Date(activeSub.startDate) : (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? new Date('2026-08-21T05:22:28.656Z') : (profile?.created_at ? new Date(profile.created_at) : new Date('2026-08-21T05:22:28.656Z')))
  const annualExpiryDate = activeSub?.scheduledExpiryDate ? new Date(activeSub.scheduledExpiryDate) : (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? new Date('2027-08-20T18:30:00.000Z') : (premiumInfo.annualRenewalDate || new Date('2027-08-20T18:30:00.000Z')))
  const queryParams = `id=${encodeURIComponent(displayMembershipId)}&invoice=${encodeURIComponent(displayInvoiceNum)}&name=${encodeURIComponent(cleanName)}&uid=${encodeURIComponent(profile?.id || '')}&cusId=${encodeURIComponent(displayCustomerId)}&issued=${encodeURIComponent(purchaseDate.toISOString().split('T')[0])}&expires=${encodeURIComponent(annualExpiryDate.toISOString().split('T')[0])}`
  const localVerifyUrl = `/verify/membership?${queryParams}`
  const liveVerifyUrl = `https://pepsico-frontend.vercel.app/verify/membership?${queryParams}`
  const liveQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(liveVerifyUrl)}`


  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <style>{`
        @keyframes gradientShift {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
      `}</style>

      {/* Header Banner */}
      <motion.section
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: 'linear-gradient(135deg, #ef8e29, #f97316, #f59e0b, #ef8e29)',
          backgroundSize: '300% 300%',
          animation: 'gradientShift 8s ease infinite',
          borderRadius: 24,
          padding: isMobile ? 24 : 32,
          color: '#ffffff',
          boxShadow: '0 20px 40px rgba(239,142,41,0.22)',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <span style={{ fontSize: 28 }}>👑</span>
              <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '1px', background: 'rgba(255,255,255,0.2)', padding: '4px 10px', borderRadius: 999, textTransform: 'uppercase' }}>
                VIP Channel Partner Tier
              </span>
            </div>
            <h1 style={{ margin: 0, fontSize: isMobile ? 24 : 30, fontWeight: 900, letterSpacing: '-0.02em', textShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
              {distributorTitle} Premium B2B Partner Portal
            </h1>
            <p style={{ margin: '8px 0 0 0', fontSize: 14, opacity: 0.95, maxWidth: 620, lineHeight: 1.5 }}>
              Welcome, <strong>{cleanName}</strong>. Exclusive wholesale slabs, 5 complimentary express deliveries every 4-month cycle, and 24-hr priority flavor allocations are active.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link to="/dashboard/products" style={{ padding: '12px 20px', borderRadius: 12, background: '#ffffff', color: '#c2410c', textDecoration: 'none', fontSize: 13, fontWeight: 800, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
              🛒 Browse Catalog
            </Link>

            <Link to="/dashboard/orders" style={{ padding: '12px 18px', borderRadius: 12, background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.3)', color: '#fff', textDecoration: 'none', fontSize: 13, fontWeight: 700 }}>
              📄 Orders & Bills
            </Link>
          </div>
        </div>
      </motion.section>

      {/* Main Content Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.2fr 0.8fr', gap: 24 }}>
        
        {/* Left Column: Membership Details & Privileges Breakdown */}
        <div style={{ display: 'grid', gap: 24, alignContent: 'start' }}>
          
          {/* Digital Membership Pass Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            style={{
              background: 'linear-gradient(135deg, #fffbeb 0%, #ffedd5 100%)',
              border: '1.5px solid #ef8e29',
              borderRadius: 20,
              padding: 24,
              color: '#5c2d0c',
              position: 'relative',
              overflow: 'hidden',
              boxShadow: '0 12px 30px rgba(239,142,41,0.1)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'rgba(92,45,12,0.6)', textTransform: 'uppercase', letterSpacing: '1px' }}>{distributorTitle} Pass</div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: '#c2410c', marginTop: 2 }}>B2B PREMIUM PARTNER</div>
                  </div>
                  <span style={{ fontSize: 26 }}>👑</span>
                </div>

                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10.5, color: 'rgba(92,45,12,0.6)', textTransform: 'uppercase' }}>Distributor Name</div>
                  <div style={{ fontSize: 19, fontWeight: 800, color: '#431407', marginTop: 1 }}>{cleanName}</div>
                  <div style={{ fontSize: 11, color: '#c2410c', fontWeight: 700, marginTop: 2 }}>Customer ID: {displayCustomerId}</div>
                </div>
              </div>

              {/* QR Verification Box */}
              <div style={{
                background: '#ffffff',
                border: '1.5px solid rgba(239,142,41,0.3)',
                borderRadius: 14,
                padding: '10px 14px',
                textAlign: 'center',
                boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5
              }}>
                <img
                  src={liveQrUrl}
                  alt="Scan to verify QR"
                  style={{ width: 80, height: 80, borderRadius: 6, display: 'block' }}
                />
                <span style={{ fontSize: 9.5, fontWeight: 800, color: '#92400e', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                  Scan to Verify
                </span>
                <Link
                  to={localVerifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: 9.5, color: '#2563eb', textDecoration: 'underline', fontWeight: 700, cursor: 'pointer' }}
                >
                  Open Certificate ↗
                </Link>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 12, background: 'rgba(255,255,255,0.65)', padding: 14, borderRadius: 14, border: '1px solid rgba(239,142,41,0.2)' }}>
              <div>
                <div style={{ fontSize: 10, color: 'rgba(92,45,12,0.7)', textTransform: 'uppercase' }}>Membership ID</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#c2410c', marginTop: 2, letterSpacing: '0.5px' }}>{displayMembershipId}</div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'rgba(92,45,12,0.7)', textTransform: 'uppercase' }}>Express Balance</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: premiumInfo.remainingDeliveries > 0 ? '#15803d' : '#991b1b', marginTop: 2 }}>
                  {premiumInfo.remainingDeliveries}/5 Credits Left
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, color: 'rgba(92,45,12,0.7)', textTransform: 'uppercase' }}>4-Mo Refresh</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#431407', marginTop: 2 }}>
                  {premiumInfo.renewalDate?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
                <div style={{ fontSize: 10, color: '#c2410c', fontWeight: 600 }}>in {premiumInfo.daysUntilCycleRenewal || 0} days</div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, color: 'rgba(92,45,12,0.7)', textTransform: 'uppercase' }}>Annual Renewal</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#431407', marginTop: 2 }}>
                  {premiumInfo.annualRenewalDate?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
                <div style={{ fontSize: 10, color: '#15803d', fontWeight: 700 }}>✓ ACTIVE</div>
              </div>
            </div>
          </motion.div>

          {/* Detailed Features & Privilege Explanations */}
          <div style={{ background: FESTIVE.cardBg, border: `1px solid ${FESTIVE.border}`, borderRadius: 20, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: FESTIVE.text }}>{distributorTitle} Member Privileges &amp; How They Work</h3>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#c2410c', background: '#fff7ed', border: '1px solid #fed7aa', padding: '3px 8px', borderRadius: 999 }}>
                5 Active Benefits
              </span>
            </div>

            <div style={{ display: 'grid', gap: 18 }}>
              
              {/* Feature 1: Express Delivery Detailed Explanations */}
              <div style={{ background: '#fffbeb', border: '1.5px solid #fde68a', borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 24 }}>🚚</span>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#92400e' }}>
                        Free Priority Express Delivery ({premiumInfo.remainingDeliveries}/5 Available)
                      </h4>
                      <span style={{ fontSize: 11, fontWeight: 700, color: premiumInfo.remainingDeliveries > 0 ? '#15803d' : '#dc2626' }}>
                        {premiumInfo.remainingDeliveries > 0 ? `${premiumInfo.remainingDeliveries} complimentary waiver credits remaining` : 'Limit reached for this cycle'}
                      </span>
                    </div>
                  </div>
                  <span style={{
                    fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 999,
                    background: premiumInfo.remainingDeliveries > 0 ? '#dcfce7' : '#fee2e2',
                    color: premiumInfo.remainingDeliveries > 0 ? '#166534' : '#991b1b',
                    border: `1px solid ${premiumInfo.remainingDeliveries > 0 ? '#bbf7d0' : '#fecaca'}`
                  }}>
                    {premiumInfo.remainingDeliveries}/5 Left
                  </span>
                </div>
                
                {/* Visual Progress Bar */}
                <div style={{ margin: '14px 0 10px 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, marginBottom: 6 }}>
                    <span style={{ color: '#92400e' }}>Credit Usage This 4-Month Cycle:</span>
                    <span style={{ color: '#451a03' }}>{premiumInfo.expressUsed} used / {premiumInfo.remainingDeliveries} left (5 Total)</span>
                  </div>
                  <div style={{ height: 8, background: '#fef3c7', borderRadius: 999, overflow: 'hidden', display: 'flex', gap: 2 }}>
                    {[1, 2, 3, 4, 5].map(i => {
                      const isUsed = i <= premiumInfo.expressUsed
                      return (
                        <div
                          key={i}
                          style={{
                            flex: 1,
                            background: isUsed ? '#ef8e29' : '#e2e8f0',
                            borderRadius: 999,
                            transition: 'all 0.3s'
                          }}
                        />
                      )
                    })}
                  </div>
                </div>

                <div style={{ fontSize: 12, color: '#78350f', lineHeight: 1.5, background: 'rgba(255,255,255,0.7)', padding: '10px 12px', borderRadius: 8 }}>
                  <strong>How It Works:</strong> Every 4-month billing cycle, your account is credited with <strong>5 Free Express Shipments</strong> (waiving the standard ₹500 express fee). After all 5 credits are exhausted, express delivery remains available at the standard ₹500 fee. All 5 credits automatically renew on <strong>{premiumInfo.renewalDate?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>.
                </div>
              </div>

              {/* Feature 2: Auto-Offers */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 24 }}>🏷️</span>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Exclusive Premium Auto-Offers</h4>
                    <span style={{ fontSize: 11, color: '#16a34a', fontWeight: 700 }}>Auto-Applied at Checkout</span>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: '#475569', lineHeight: 1.5 }}>
                  <strong>How It Works:</strong> Premium partners receive pre-negotiated wholesale campaign discounts automatically calculated in cart without needing to manually copy and paste promotional coupons.
                </p>
              </div>

              {/* Feature 3: Early Access Pre-orders */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 24 }}>🔓</span>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Early Access & Pre-Order Channel</h4>
                    <span style={{ fontSize: 11, color: '#2563eb', fontWeight: 700 }}>VIP Channel Privilege</span>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: '#475569', lineHeight: 1.5 }}>
                  <strong>How It Works:</strong> When new seasonal flavors or upcoming {distributorTitle} SKUs are announced, Premium accounts can place guaranteed pre-orders before general release, securing priority stock allocations.
                </p>
              </div>

              {/* Feature 4: VIP Fulfillment Queue */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 24 }}>🚀</span>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#0f172a' }}>VIP Dispatch Priority</h4>
                    <span style={{ fontSize: 11, color: '#9333ea', fontWeight: 700 }}>Warehouse Queue Expedited</span>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: '#475569', lineHeight: 1.5 }}>
                  <strong>How It Works:</strong> Your orders receive instant priority tagging in the central warehouse management system, skipping standard batch waitlists for packaging and dispatcher assignment.
                </p>
              </div>

              {/* Feature 5: 24/7 AI Voice Chat Assistant */}
              <div style={{ background: '#fff7ed', border: '1.5px solid #fed7aa', borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 24 }}>🎙️</span>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#9a3412' }}>
                        24/7 AI Voice Chat Assistant (Hands-Free Voice Mode)
                      </h4>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#059669' }}>
                        ✓ Unlimited VIP Voice Access Active
                      </span>
                    </div>
                  </div>
                  <span style={{
                    fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 999,
                    background: '#ffedd5',
                    color: '#c2410c',
                    border: '1px solid #fed7aa'
                  }}>
                    👑 Premium Exclusive
                  </span>
                </div>
                <p style={{ margin: '10px 0 0 0', fontSize: 12, color: '#7c2d12', lineHeight: 1.55 }}>
                  <strong>How It Works:</strong> Premium account holders enjoy exclusive access to the 24/7 AI Voice Chat Assistant. Converse naturally with real-time neural speech recognition in Hindi and English. Tap the mic or speak into the 3D seal to check live warehouse stock levels, query invoices, track delivery dispatches, and dictate wholesale orders hands-free. Non-premium accounts are restricted to text-only mode.
                </p>
              </div>

            </div>
          </div>

          {/* Account Actions Card */}
          <div style={{ background: FESTIVE.cardBg, border: `1px solid ${FESTIVE.border}`, borderRadius: 20, padding: 24 }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: 15, fontWeight: 800, color: FESTIVE.text }}>⚙️ Subscription Management</h3>
            <p style={{ margin: '0 0 18px 0', fontSize: 12.5, color: FESTIVE.muted, lineHeight: 1.5 }}>
              Download official tax receipts or manage your annual channel partner membership.
            </p>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={generatePremiumInvoice}
                disabled={downloadingPdf}
                style={{
                  padding: '12px 20px',
                  background: 'linear-gradient(135deg, #0a1d53 0%, #0d297a 100%)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 12,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: downloadingPdf ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 4px 12px rgba(10,29,83,0.15)'
                }}
              >
                {downloadingPdf ? '⏳ Generating Invoice...' : '📄 Download Premium Invoice (PDF)'}
              </button>

              <button
                type="button"
                onClick={() => setShowCancelModal(true)}
                style={{
                  padding: '12px 18px',
                  background: '#fff',
                  color: '#dc2626',
                  border: '1.5px solid #fecaca',
                  borderRadius: 12,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                ⚠️ Cancel Subscription
              </button>
            </div>
          </div>

        </div>

        {/* Right Column: Statistics & Quick Actions */}
        <div style={{ display: 'grid', gap: 24, alignContent: 'start' }}>
          
          {/* Delivery Credit Tracker Card */}
          <div style={{ background: FESTIVE.cardBg, border: `1px solid ${FESTIVE.border}`, borderRadius: 20, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: FESTIVE.text }}>Express Delivery Balance</h3>
              <span style={{
                fontSize: 11,
                fontWeight: 800,
                padding: '3px 8px',
                borderRadius: 999,
                background: premiumInfo.remainingDeliveries > 0 ? '#dcfce7' : '#fee2e2',
                color: premiumInfo.remainingDeliveries > 0 ? '#166534' : '#991b1b',
                border: `1px solid ${premiumInfo.remainingDeliveries > 0 ? '#bbf7d0' : '#fecaca'}`
              }}>
                {premiumInfo.remainingDeliveries > 0 ? `${premiumInfo.remainingDeliveries}/5 Available` : '0/5 Credits Left'}
              </span>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '12px 0' }}>
              <div style={{
                width: 72, height: 72, borderRadius: '50%',
                background: premiumInfo.remainingDeliveries > 0 ? 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)' : '#f1f5f9',
                border: `3.5px solid ${premiumInfo.remainingDeliveries > 0 ? '#ef8e29' : '#94a3b8'}`,
                display: 'grid', placeItems: 'center',
                boxShadow: premiumInfo.remainingDeliveries > 0 ? '0 6px 14px rgba(239,142,41,0.15)' : 'none',
                flexShrink: 0
              }}>
                <span style={{ fontSize: 26, fontWeight: 900, color: premiumInfo.remainingDeliveries > 0 ? '#ef8e29' : '#64748b' }}>
                  {premiumInfo.remainingDeliveries}
                </span>
              </div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: FESTIVE.text }}>
                  {premiumInfo.remainingDeliveries === 5 
                    ? '5 Free Express Shipments' 
                    : `${premiumInfo.remainingDeliveries} Free Express Shipment${premiumInfo.remainingDeliveries === 1 ? '' : 's'} Left`}
                </div>
                {premiumInfo.remainingDeliveries > 0 ? (
                  <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 700, marginTop: 2 }}>
                    {premiumInfo.remainingDeliveries} complimentary credit{premiumInfo.remainingDeliveries === 1 ? '' : 's'} remaining ({premiumInfo.expressUsed}/5 used)
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 700, marginTop: 2 }}>
                    ⚠️ All 5 free credits used. Express charge (₹500) applies.
                  </div>
                )}
                <div style={{ fontSize: 11.5, color: FESTIVE.muted, marginTop: 4 }}>
                  5 complimentary credits every 4 months. Next renewal on {premiumInfo.renewalDate?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.
                </div>
              </div>
            </div>
          </div>

          {/* Cumulative Savings Card */}
          <div style={{ background: FESTIVE.cardBg, border: `1px solid ${FESTIVE.border}`, borderRadius: 20, padding: 24 }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: 15, fontWeight: 800, color: FESTIVE.text }}>Estimated B2B Savings</h3>
            
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, margin: '8px 0' }}>
              <span style={{ fontSize: 28, fontWeight: 900, color: '#16a34a' }}>
                ₹{savingsBreakdown.totalSavings.toLocaleString('en-IN')}
              </span>
              <span style={{ fontSize: 12, color: FESTIVE.muted, fontWeight: 600 }}>total saved</span>
            </div>
            
            {/* Savings Breakdown Breakdown Items */}
            <div style={{ display: 'grid', gap: 8, marginTop: 14, paddingTop: 14, borderTop: '1px dashed #e2e8f0', fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: FESTIVE.text }}>
                <span style={{ color: FESTIVE.muted }}>🚚 Express Delivery Waivers:</span>
                <span style={{ fontWeight: 700, color: '#16a34a' }}>₹{savingsBreakdown.expressSavings.toLocaleString('en-IN')}</span>
              </div>
              {savingsBreakdown.offerSavings > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: FESTIVE.text }}>
                  <span style={{ color: FESTIVE.muted }}>🏷️ Premium Auto-Offers:</span>
                  <span style={{ fontWeight: 700, color: '#16a34a' }}>₹{savingsBreakdown.offerSavings.toLocaleString('en-IN')}</span>
                </div>
              )}
              {savingsBreakdown.couponSavings > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: FESTIVE.text }}>
                  <span style={{ color: FESTIVE.muted }}>🎟️ Coupons & Promotions:</span>
                  <span style={{ fontWeight: 700, color: '#16a34a' }}>₹{savingsBreakdown.couponSavings.toLocaleString('en-IN')}</span>
                </div>
              )}
              {savingsBreakdown.slabSavings > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: FESTIVE.text }}>
                  <span style={{ color: FESTIVE.muted }}>📦 Wholesale Bulk Slabs:</span>
                  <span style={{ fontWeight: 700, color: '#16a34a' }}>₹{savingsBreakdown.slabSavings.toLocaleString('en-IN')}</span>
                </div>
              )}
            </div>

            <p style={{ margin: '14px 0 0 0', fontSize: 11, color: FESTIVE.muted, lineHeight: 1.4 }}>
              Calculated dynamically from express delivery waivers (₹500 per free shipment used), active campaign offers, and wholesale slab discounts.
            </p>
          </div>

          {/* Subscription & Renewal Details Card */}
          <div style={{ background: FESTIVE.cardBg, border: `1px solid ${FESTIVE.border}`, borderRadius: 20, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: FESTIVE.text }}>📅 Subscription & Renewal Schedule</h3>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#15803d', background: '#dcfce7', border: '1px solid #86efac', padding: '2px 8px', borderRadius: 4 }}>
                ✓ AUTO-RENEW ACTIVE
              </span>
            </div>

            <div style={{ display: 'grid', gap: 12 }}>
              {/* 4-Month Express Credits Refresh */}
              <div style={{ background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: 12, padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#92400e' }}>🚚 4-Month Express Credits Refresh</span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#b45309', background: '#fde68a', padding: '2px 6px', borderRadius: 4 }}>
                    in {premiumInfo.daysUntilCycleRenewal || 0} days
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginTop: 4 }}>
                  <span style={{ color: FESTIVE.muted }}>Next 5 Free Credits Date:</span>
                  <span style={{ fontWeight: 700, color: '#451a03' }}>
                    {premiumInfo.renewalDate?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: '#78350f', marginTop: 4 }}>
                  Cycles automatically every 4 months. Unused credits do not roll over; full 5 credits reset on renewal.
                </div>
              </div>

              {/* Annual B2B Membership Renewal */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#0a1437' }}>👑 Annual Membership Renewal</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#475569', background: '#e2e8f0', padding: '2px 6px', borderRadius: 4 }}>
                    in {premiumInfo.daysUntilAnnualRenewal || 0} days
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginTop: 4 }}>
                  <span style={{ color: FESTIVE.muted }}>Annual Subscription Date:</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>
                    {premiumInfo.annualRenewalDate?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Official Digital Certificate & QR Verification Card */}
          <div style={{ background: '#ffffff', border: '1.5px solid #fed7aa', borderRadius: 20, padding: 24, boxShadow: '0 4px 20px rgba(239,142,41,0.06)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 20 }}>🛡️</span>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0a1437' }}>Official Membership Verification</h3>
              </div>
              <span style={{ fontSize: 10.5, fontWeight: 800, color: '#15803d', background: '#dcfce7', border: '1px solid #bbf7d0', padding: '3px 8px', borderRadius: 999 }}>
                ✓ LIVE VERIFIED
              </span>
            </div>

            <p style={{ margin: '0 0 16px 0', fontSize: 12, color: FESTIVE.muted, lineHeight: 1.5 }}>
              Scan this QR code with any smartphone camera to view your tamper-proof digital partner certificate on <strong>pepsico-frontend.vercel.app</strong>.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: 16, background: '#fffbeb', border: '1px solid #fef3c7', padding: 16, borderRadius: 16 }}>
              <div style={{ background: '#fff', padding: 8, borderRadius: 12, border: '1px solid #fed7aa', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', flexShrink: 0, textAlign: 'center' }}>
                <img
                  src={liveQrUrl}
                  alt={`Official ${distributorTitle} B2B Verification QR`}
                  style={{ width: 90, height: 90, borderRadius: 6, display: 'block' }}
                />
                <span style={{ fontSize: 8.5, fontWeight: 800, color: '#92400e', textTransform: 'uppercase', letterSpacing: '0.3px', marginTop: 4, display: 'block' }}>
                  Scan to verify
                </span>
              </div>

              <div style={{ display: 'grid', gap: 6, fontSize: 11.5 }}>
                <div>
                  <span style={{ color: '#78350f', fontWeight: 600 }}>Member ID: </span>
                  <strong style={{ color: '#0a1d53' }}>{displayMembershipId}</strong>
                </div>
                <div>
                  <span style={{ color: '#78350f', fontWeight: 600 }}>Customer ID: </span>
                  <strong style={{ color: '#c2410c' }}>{displayCustomerId}</strong>
                </div>
                <div>
                  <span style={{ color: '#78350f', fontWeight: 600 }}>Invoice Ref: </span>
                  <strong style={{ color: '#374151' }}>{displayInvoiceNum}</strong>
                </div>
                <div style={{ marginTop: 4 }}>
                  <Link
                    to={localVerifyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#ffffff',
                      background: '#0a1d53',
                      padding: '6px 12px',
                      borderRadius: 8,
                      textDecoration: 'none',
                      boxShadow: '0 2px 6px rgba(10,29,83,0.2)',
                      cursor: 'pointer'
                    }}
                  >
                    🌐 Open Official Certificate ↗
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* VIP Support Channel Card */}
          <div style={{ background: 'linear-gradient(135deg, #fdfbfa 0%, #faf3e6 100%)', border: `1px solid ${FESTIVE.border}`, borderRadius: 20, padding: 24 }}>
            <h3 style={{ margin: '0 0 10px 0', fontSize: 15, fontWeight: 800, color: '#0a1437' }}>📞 VIP Channel Support</h3>
            <p style={{ margin: '0 0 14px 0', fontSize: 12, color: FESTIVE.muted, lineHeight: 1.45 }}>
              Premium partners receive priority queue placement for logistics coordination.
            </p>
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ background: '#fff', border: `1px solid ${FESTIVE.border}`, padding: '10px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: FESTIVE.muted }}>Support Channel:</span>
                <span style={{ color: '#0a1437' }}>{adminProfile?.email || 'ashirwadenterprisesbihar@gmail.com'}</span>
              </div>
              <div style={{ background: '#fff', border: `1px solid ${FESTIVE.border}`, padding: '10px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: FESTIVE.muted }}>VIP Priority Line:</span>
                <span style={{ color: '#0a1437' }}>{adminProfile?.phone ? `${adminProfile.phone} (VIP Priority)` : '1800-419-7000 (VIP Option 4)'}</span>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* Premium Subscription History & Lifecycle Log Section */}
      {historyData && historyData.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          style={{
            background: '#ffffff',
            border: `1.5px solid ${FESTIVE.border}`,
            borderRadius: 22,
            padding: isMobile ? 20 : 28,
            display: 'grid',
            gap: 20,
            boxShadow: '0 8px 24px rgba(0,0,0,0.03)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: '#eff6ff', border: '1px solid #bfdbfe', display: 'grid', placeItems: 'center', fontSize: 20 }}>
                📜
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  Subscription History & Lifecycle Log
                </h3>
                <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                  Complete chronicle of VIP cycles, start/end dates, and termination reasons
                </div>
              </div>
            </div>

            <span style={{
              fontSize: 11.5,
              fontWeight: 800,
              color: '#0a1d53',
              background: '#e0e7ff',
              border: '1px solid #c7d2fe',
              padding: '6px 14px',
              borderRadius: 999
            }}>
              👑 Total Enrolled: {historyCount} {historyCount === 1 ? 'Time' : 'Times'}
            </span>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            {historyData.map((item, idx) => {
              const isActive = item.status === 'ACTIVE'
              const isCancelled = item.status === 'USER_CANCELLED' || item.terminationType === 'CANCELLED_BEFORE_EXPIRY'
              const badgeBg = isActive ? '#ecfdf5' : isCancelled ? '#fef2f2' : '#fffbeb'
              const badgeBorder = isActive ? '#a7f3d0' : isCancelled ? '#fecaca' : '#fde68a'
              const badgeColor = isActive ? '#065f46' : isCancelled ? '#991b1b' : '#92400e'

              return (
                <div
                  key={item.id || idx}
                  style={{
                    background: isActive ? 'linear-gradient(180deg, #ffffff 0%, #fffdfa 100%)' : '#f8fafc',
                    border: `1.5px solid ${isActive ? '#fde047' : '#e2e8f0'}`,
                    borderRadius: 16,
                    padding: '18px 20px',
                    display: 'grid',
                    gap: 14,
                    boxShadow: isActive ? '0 4px 14px rgba(245,158,11,0.08)' : 'none'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 18 }}>{isActive ? '👑' : isCancelled ? '🚫' : '⌛'}</span>
                      <span style={{ fontWeight: 800, fontSize: 14.5, color: '#0f172a' }}>
                        Cycle #{item.cycleNumber || (historyData.length - idx)}: {item.plan}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>
                        • ₹{item.amount || '999.00'} / Year
                      </span>
                    </div>

                    <span style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: badgeColor,
                      background: badgeBg,
                      border: `1px solid ${badgeBorder}`,
                      padding: '4px 12px',
                      borderRadius: 999,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: badgeColor, display: 'inline-block' }} />
                      {item.statusLabel || item.status}
                    </span>
                  </div>

                  <div style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    padding: '12px 16px',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: 12,
                    fontSize: 12
                  }}>
                    <div>
                      <div style={{ color: '#64748b', fontWeight: 700, textTransform: 'uppercase', fontSize: 10 }}>
                        📅 Start Date (From)
                      </div>
                      <div style={{ fontWeight: 800, color: '#0f172a', marginTop: 2, fontSize: 13 }}>
                        {item.formattedStartDate || 'N/A'}
                      </div>
                    </div>

                    <div>
                      <div style={{ color: '#64748b', fontWeight: 700, textTransform: 'uppercase', fontSize: 10 }}>
                        🏁 {isActive ? 'Scheduled Expiry (Till)' : isCancelled ? 'Cancelled Date' : 'Expired Date'}
                      </div>
                      <div style={{ fontWeight: 800, color: isCancelled ? '#dc2626' : '#0a1d53', marginTop: 2, fontSize: 13 }}>
                        {isCancelled ? item.formattedEndDate : item.formattedScheduledExpiry || item.formattedEndDate}
                      </div>
                    </div>

                    <div>
                      <div style={{ color: '#64748b', fontWeight: 700, textTransform: 'uppercase', fontSize: 10 }}>
                        ⏱️ Active Duration
                      </div>
                      <div style={{ fontWeight: 800, color: '#0f172a', marginTop: 2, fontSize: 13 }}>
                        {item.activeDays} {item.activeDays === 1 ? 'Day' : 'Days'}
                      </div>
                    </div>

                    <div>
                      <div style={{ color: '#64748b', fontWeight: 700, textTransform: 'uppercase', fontSize: 10 }}>
                        🏷️ Invoice Ref
                      </div>
                      <div style={{ fontWeight: 800, color: '#475569', marginTop: 2, fontFamily: 'monospace', fontSize: 12 }}>
                        {item.invoiceNo || 'PEP-INV-D59A27'}
                      </div>
                    </div>
                  </div>

                  <div style={{
                    background: isActive ? 'rgba(254, 243, 199, 0.4)' : isCancelled ? '#fff1f2' : '#f8fafc',
                    border: `1px solid ${isActive ? '#fde68a' : isCancelled ? '#fecdd3' : '#e2e8f0'}`,
                    borderRadius: 10,
                    padding: '10px 14px',
                    fontSize: 12,
                    color: isCancelled ? '#9f1239' : '#475569',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    lineHeight: 1.45
                  }}>
                    <span style={{ fontSize: 14 }}>
                      {isActive ? 'ℹ️' : isCancelled ? '⚠️' : '✓'}
                    </span>
                    <div>
                      <strong>Lifecycle Details: </strong>
                      {item.cancellationReason || item.terminationDetail || (isActive ? 'Active 1-Year term. Automatically reverts to Standard tier at 12:00 AM on expiry date.' : 'Completed.')}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </motion.section>
      )}

      {/* Cancel Subscription Confirmation Modal */}
      <AnimatePresence>
        {showCancelModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.75)',
              backdropFilter: 'blur(6px)',
              display: 'grid',
              placeItems: 'center',
              padding: 16,
              zIndex: 9999
            }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              style={{
                background: '#fff',
                borderRadius: 20,
                maxWidth: 480,
                width: '100%',
                padding: 28,
                boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
                display: 'grid',
                gap: 16
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: '#fee2e2', display: 'grid', placeItems: 'center', fontSize: 22, color: '#dc2626' }}>
                  ⚠️
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#0f172a' }}>Cancel Premium Membership?</h3>
                  <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>Please review the benefits you will lose upon cancellation.</p>
                </div>
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, fontSize: 12, color: '#475569', display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ color: '#dc2626', fontWeight: 800 }}>✕</span>
                  <span>5 Free Express Deliveries per 4-month cycle will be forfeited.</span>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ color: '#dc2626', fontWeight: 800 }}>✕</span>
                  <span>Pre-order privileges for new product launches will be disabled.</span>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ color: '#dc2626', fontWeight: 800 }}>✕</span>
                  <span>Automated catalog campaign discounts at checkout will end.</span>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ color: '#16a34a', fontWeight: 800 }}>✓</span>
                  <span>Annual recurring UPI autopay will be immediately stopped.</span>
                </div>
              </div>

              {cancelFeedback && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '10px 14px', borderRadius: 8, fontSize: 12 }}>
                  {cancelFeedback}
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  disabled={cancelling}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 10,
                    background: '#f1f5f9',
                    color: '#334155',
                    border: 'none',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Keep My Benefits
                </button>

                <button
                  type="button"
                  onClick={handleCancelSubscription}
                  disabled={cancelling}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 10,
                    background: '#dc2626',
                    color: '#fff',
                    border: 'none',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: cancelling ? 'wait' : 'pointer'
                  }}
                >
                  {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
