import React, { useState, useEffect, useMemo, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import { useSearchParams, useParams, Link } from 'react-router-dom'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useBranding } from '../context/BrandingContext'
import { useTheme } from '../theme/ThemeContext'
import { getAuthenticProductImage, AUTHENTIC_DATABASE_PRODUCTS } from '../data/productImages'
import { toast } from 'react-hot-toast'
import { apiUrl } from '../api/client'

const rawBase = (import.meta.env.VITE_API_BASE || '').trim()
const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

export default function TrackOrder({ userId: propUserId } = {}) {
  const { distributorTitle } = useBranding()
  const { isDark } = useTheme()
  const isMobile = useMediaQuery('(max-width: 768px)')
  const [searchParams, setSearchParams] = useSearchParams()
  const { id: routeId } = useParams()

  const targetInitialId = routeId || searchParams.get('id') || searchParams.get('ref') || ''
  const [orderId, setOrderId] = useState(targetInitialId)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [order, setOrder] = useState(null)
  const [partner, setPartner] = useState(null)
  const [deliveryOtp, setDeliveryOtp] = useState(null)
  const [shippingAddress, setShippingAddress] = useState(null)
  const [warehouse, setWarehouse] = useState(null)
  const [error, setError] = useState('')
  const [user, setUser] = useState(null)
  const [recentOrders, setRecentOrders] = useState([])
  const [loadingRecent, setLoadingRecent] = useState(false)
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null)
  const [toastMsg, setToastMsg] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const searchInputRef = useRef(null)

  // Executive Theme Tokens
  const T = useMemo(() => {
    return isDark ? {
      pageBg: '#090f1e',
      cardBg: '#0f172a',
      cardAlt: '#14203b',
      cardHover: '#1a294d',
      border: '#1e293b',
      borderAlt: '#334155',
      borderHighlight: '#f59e0b',
      text: '#f8fafc',
      textMuted: '#94a3b8',
      textDim: '#64748b',
      accent: '#ff671f',
      accentGold: '#f59e0b',
      accentSoft: 'rgba(255, 103, 31, 0.12)',
      greenSoft: 'rgba(16, 185, 129, 0.14)',
      greenText: '#34d399',
      greenBorder: 'rgba(16, 185, 129, 0.3)',
      shadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
      innerGlow: '0 0 0 1px rgba(255, 255, 255, 0.05)'
    } : {
      pageBg: 'transparent',
      cardBg: '#ffffff',
      cardAlt: '#fffdfa',
      cardHover: '#fef9ee',
      border: '#ebd2aa',
      borderAlt: '#ecdcc4',
      borderHighlight: '#f97316',
      text: '#0f172a',
      textMuted: '#475569',
      textDim: '#94a3b8',
      accent: '#ff671f',
      accentGold: '#d97706',
      accentSoft: '#fff1dd',
      greenSoft: '#ecfdf5',
      greenText: '#059669',
      greenBorder: '#86efac',
      shadow: '0 10px 30px rgba(44, 36, 22, 0.04)',
      innerGlow: '0 0 0 1px rgba(235, 210, 170, 0.2)'
    }
  }, [isDark])

  // Normalization Helpers
  const normalizeDeliveryStatusString = (status) => {
    if (!status) return null
    const normalized = status.toString().toLowerCase().replace(/[-\s]+/g, '_')
    const allowed = ['pending', 'assigned', 'packed', 'dispatched', 'out_for_delivery', 'delivered']
    return allowed.includes(normalized) ? normalized : null
  }

  const formatConsignmentRef = (ord) => {
    if (!ord || !ord.id) return ''
    const isPickup = Boolean(ord.pickup_order) || ord.shipping_method === 'pickup_drive'
    const isExpress = ord.shipping_method === 'express' || (!isPickup && Number(ord.shipping_fee || 0) > 0)
    let prefix = 'SD-'
    if (isPickup) prefix = 'PD-'
    else if (isExpress) prefix = 'EX-'
    return `${prefix}${String(ord.id).slice(0, 10).toUpperCase()}`
  }

  const triggerToast = (msg) => {
    setToastMsg(msg)
    try { toast.success(msg) } catch (_) {}
    setTimeout(() => setToastMsg(''), 3000)
  }

  const copyToClipboard = (text, label = 'Copied to clipboard!') => {
    if (!text) return
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        triggerToast(label)
      }).catch(() => {
        fallbackCopy(text, label)
      })
    } else {
      fallbackCopy(text, label)
    }
  }

  const fallbackCopy = (text, label) => {
    try {
      const el = document.createElement('textarea')
      el.value = text
      el.setAttribute('readonly', '')
      el.style.position = 'absolute'
      el.style.left = '-9999px'
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      document.body.removeChild(el)
      triggerToast(label)
    } catch (_) {}
  }

  // Load User and Recent Orders
  useEffect(() => {
    loadUser()
  }, [propUserId])

  // Auto-track if route param :id or URL query param 'id' is present
  useEffect(() => {
    const targetUrlId = routeId || searchParams.get('id') || searchParams.get('ref')
    if (targetUrlId && !loading) {
      const currentRef = order ? formatConsignmentRef(order) : ''
      const currentId = order?.id ? String(order.id) : ''
      if (!order || (currentRef !== targetUrlId && currentId !== targetUrlId)) {
        setOrderId(targetUrlId)
        handleTrackOrder(targetUrlId)
      }
    }
  }, [routeId, searchParams])

  // Real-time Supabase Subscription & Polling Fallback
  useEffect(() => {
    if (!order?.id) return

    const channel = supabase
      .channel(`order-telemetry-${order.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'orders',
        filter: `id=eq.${order.id}`
      }, (payload) => {
        console.log('Realtime order telemetry update received:', payload)
        if (payload?.new) {
          setOrder(prev => ({
            ...prev,
            ...payload.new,
            delivery_status: normalizeDeliveryStatusString(payload.new.delivery_status) || prev?.delivery_status
          }))
          // Re-fetch auxiliary records on update
          fetchAuxiliaryData(order.id, payload.new)
        }
      })
      .subscribe()

    const interval = setInterval(() => {
      refreshOrderSilently(order.id)
    }, 15000)

    return () => {
      channel.unsubscribe()
      clearInterval(interval)
    }
  }, [order?.id])

  const loadUser = async () => {
    let authUser = null
    try {
      const { data } = await supabase.auth.getUser()
      authUser = data?.user
    } catch (_) {}

    let uId = propUserId || authUser?.id
    if (!uId) {
      try {
        const local = JSON.parse(localStorage.getItem('user_profile') || '{}')
        uId = local?.id
      } catch (_) {}
    }

    if (uId) {
      try {
        const { data: profile } = await supabase
          .from('users')
          .select('*')
          .eq('id', uId)
          .maybeSingle()
        if (profile) setUser(profile)
      } catch (_) {}
      fetchRecentOrders(uId)
    }
    return authUser
  }

  const fetchRecentOrders = async (userId) => {
    try {
      setLoadingRecent(true)
      const { data, error: recentErr } = await supabase
        .from('orders')
        .select('id, created_at, total_amount, status, delivery_status, shipping_method, shipping_fee, pickup_order, items')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(20)

      if (!recentErr && data) {
        // Filter out delivered/cancelled for active switcher deck
        const undelivered = data.filter((o) => {
          const st = (o.status || '').toLowerCase()
          const ds = (o.delivery_status || '').toLowerCase()
          return st !== 'delivered' && ds !== 'delivered' && st !== 'cancelled'
        })
        setRecentOrders(undelivered)
      }
    } catch (err) {
      console.warn('Failed to fetch recent orders:', err)
    } finally {
      setLoadingRecent(false)
    }
  }

  // Fetch Auxiliary Real Data (Delivery Partner, Handshake OTP, Address, Warehouse)
  const fetchAuxiliaryData = async (orderIdToFetch, orderPayload) => {
    const targetUserId = orderPayload?.user_id || user?.id
    const partnerId = orderPayload?.delivery_partner_id
    const warehouseId = orderPayload?.pickup_warehouse_id

    try {
      // 1. Handshake OTP from delivery_otps
      const { data: otpRow } = await supabase
        .from('delivery_otps')
        .select('*')
        .eq('order_id', orderIdToFetch)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (otpRow) {
        setDeliveryOtp(otpRow)
      } else if (orderPayload?.delivery_otp) {
        setDeliveryOtp(orderPayload.delivery_otp)
      }

      // 2. Delivery Partner details
      if (partnerId) {
        const { data: dpData } = await supabase
          .from('delivery_partners')
          .select('id, name, mobile_number, email, vehicle_number, assigned_area, vehicle_type')
          .eq('id', partnerId)
          .maybeSingle()
        if (dpData) setPartner(dpData)
      } else if (orderPayload?.partner) {
        setPartner(orderPayload.partner)
      }

      // 3. Consignee Delivery Address
      if (targetUserId) {
        const { data: addrData } = await supabase
          .from('addresses')
          .select('*')
          .eq('user_id', targetUserId)
          .order('is_default', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (addrData) setShippingAddress(addrData)
      } else if (orderPayload?.shipping_address) {
        setShippingAddress(orderPayload.shipping_address)
      }

      // 4. Warehouse details for pickup
      if (warehouseId) {
        const { data: whData } = await supabase
          .from('warehouses')
          .select('id, name, address, contact_number')
          .eq('id', warehouseId)
          .maybeSingle()
        if (whData) setWarehouse(whData)
      } else if (orderPayload?.warehouse) {
        setWarehouse(orderPayload.warehouse)
      }
    } catch (auxErr) {
      console.warn('Auxiliary data fetch error:', auxErr)
    }
  }

  const mapTrackedOrderPayload = (payload) => {
    if (!payload || !payload.order) return null
    const tracked = payload.order
    return {
      id: tracked.id,
      user_id: tracked.user_id,
      created_at: tracked.created_at,
      status: tracked.status || 'Pending',
      delivery_status: normalizeDeliveryStatusString(tracked.delivery_status),
      total_amount: tracked.total_amount,
      payment_mode: (tracked.payment_method || '').toUpperCase() === 'COD' ? 'Cash on Delivery' : 'Prepaid',
      payment_method: tracked.payment_method,
      cod_amount_received: tracked.cod_amount_received,
      delivered_at: tracked.delivered_at,
      updated_at: tracked.updated_at,
      delivery_partner_id: tracked.delivery_partner_id,
      shipping_method: tracked.shipping_method,
      shipping_fee: tracked.shipping_fee,
      pickup_order: tracked.pickup_order,
      pickup_available_from: tracked.pickup_available_from,
      pickup_available_until: tracked.pickup_available_until,
      pickup_warehouse_id: tracked.pickup_warehouse_id,
      items: tracked.items || [],
      otp_verified: tracked.otp_verified,
      partner: tracked.partner || null,
      delivery_otp: tracked.delivery_otp || null,
      customer: tracked.customer || null,
      shipping_address: tracked.shipping_address || null,
      warehouse: tracked.warehouse || null,
      timeline: payload.timeline || []
    }
  }

  const refreshOrderSilently = async (id) => {
    try {
      const response = await fetch(`${API_BASE}/api/delivery/track/${id}`)
      if (!response.ok) return
      const payload = await response.json()
      const trackedOrder = mapTrackedOrderPayload(payload)
      if (trackedOrder) {
        setOrder(prev => ({ ...prev, ...trackedOrder }))
        setLastRefreshedAt(new Date())
        if (trackedOrder.partner) setPartner(trackedOrder.partner)
        if (trackedOrder.delivery_otp) setDeliveryOtp(trackedOrder.delivery_otp)
        if (trackedOrder.shipping_address) setShippingAddress(trackedOrder.shipping_address)
        if (trackedOrder.warehouse) setWarehouse(trackedOrder.warehouse)
      }
    } catch (err) {
      console.warn('Silent refresh error:', err)
    }
  }

  const handleManualRefresh = async () => {
    if (!order?.id || refreshing) return
    setRefreshing(true)
    try {
      await refreshOrderSilently(order.id)
      await fetchAuxiliaryData(order.id, order)
      triggerToast('Consignment telemetry synchronized successfully!')
    } finally {
      setTimeout(() => setRefreshing(false), 600)
    }
  }

  // Main Tracking Handler
  const handleTrackOrder = async (trackingId = null) => {
    const idToTrack = trackingId || orderId
    if (!idToTrack || !idToTrack.trim()) {
      setError('Please enter an Order ID or Consignment Reference.')
      return
    }

    setLoading(true)
    setError('')

    const trimmedId = idToTrack.trim()
    setSearchParams({ id: trimmedId })

    const cleanToken = trimmedId.replace(/^(sd-|pd-|ex-|#)/i, '').trim().toLowerCase()
    const hexChars = cleanToken.replace(/[^0-9a-f]/gi, '').toLowerCase()

    try {
      let trackedOrder = null

      // Tier 1: Instant match against active recent orders already loaded in memory
      const memoryMatch = recentOrders.find(ro => {
        if (!ro?.id) return false
        const ref = formatConsignmentRef(ro).toLowerCase()
        const rawId = String(ro.id).toLowerCase()
        return ref === trimmedId.toLowerCase() ||
               rawId === cleanToken ||
               rawId.startsWith(cleanToken) ||
               (hexChars.length >= 6 && rawId.replace(/[^0-9a-f]/gi, '').startsWith(hexChars))
      })

      if (memoryMatch) {
        trackedOrder = {
          ...memoryMatch,
          delivery_status: normalizeDeliveryStatusString(memoryMatch.delivery_status),
          timeline: []
        }
        setOrder(trackedOrder)
      }

      // Tier 2: Fetch full live telemetry from backend endpoint via Vite proxy with 8s timeout
      try {
        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), 8000)
        const response = await fetch(apiUrl(`/api/delivery/track/${encodeURIComponent(trimmedId)}`), {
          signal: controller.signal
        }).catch(() => null)
        clearTimeout(timeoutId)

        if (response && response.ok) {
          const payload = await response.json().catch(() => null)
          const apiOrder = mapTrackedOrderPayload(payload)
          if (apiOrder) {
            trackedOrder = apiOrder
            if (payload?.partner) setPartner(payload.partner)
            if (payload?.deliveryOtp) setDeliveryOtp(payload.deliveryOtp)
            if (payload?.shippingAddress) setShippingAddress(payload.shippingAddress)
            if (payload?.warehouse) setWarehouse(payload.warehouse)
          }
        }
      } catch (apiErr) {
        console.warn('Track order API error, proceeding to direct database query:', apiErr)
      }

      // Tier 3: Fallback to direct client Supabase query if API didn't return order
      if (!trackedOrder) {
        // 3a. Check localStorage orders for rapid cache hits
        let localOrders = []
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i)
          if (key && (key.startsWith('orders_') || key === 'b2b_orders' || key === 'my_orders' || key === 'orders')) {
            try {
              const list = JSON.parse(localStorage.getItem(key) || '[]')
              if (Array.isArray(list)) localOrders.push(...list)
              else if (list && typeof list === 'object') localOrders.push(list)
            } catch (_) {}
          }
        }

        let foundOrder = localOrders.find(o => {
          if (!o || !o.id) return false
          const rawId = String(o.id).toLowerCase()
          const cleanId = rawId.replace(/^(sd-|pd-|ex-)/, '').trim()
          return rawId === trimmedId.toLowerCase() ||
                 rawId.includes(cleanToken) ||
                 cleanId.startsWith(cleanToken) ||
                 cleanToken.startsWith(cleanId)
        })

        // 3b. Query database orders by prefix match safely
        if (!foundOrder) {
          try {
            const { data: publicMatch } = await supabase
              .from('orders')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(100)

            if (Array.isArray(publicMatch)) {
              foundOrder = publicMatch.find(o => {
                if (!o || !o.id) return false
                const rawId = String(o.id).toLowerCase()
                const rawHex = rawId.replace(/[^0-9a-f]/gi, '')
                return rawId === trimmedId.toLowerCase() ||
                       rawId.includes(cleanToken) ||
                       (hexChars.length >= 6 && rawHex.startsWith(hexChars))
              })
            }
          } catch (_) {}
        }

        // 3c. Query orders by authenticated user id
        if (!foundOrder) {
          let currentUser = user
          if (!currentUser) currentUser = await loadUser()
          const uId = propUserId || currentUser?.id
          if (uId) {
            const { data: userOrders } = await supabase
              .from('orders')
              .select('*')
              .eq('user_id', uId)
              .order('created_at', { ascending: false })
              .limit(50)

            foundOrder = userOrders?.find(o => {
              if (!o || !o.id) return false
              const rawId = String(o.id).toLowerCase()
              const cleanId = rawId.replace(/^(sd-|pd-|ex-)/, '').trim()
              return rawId === trimmedId.toLowerCase() ||
                     rawId.includes(cleanToken) ||
                     cleanId.startsWith(cleanToken) ||
                     cleanToken.startsWith(cleanId) ||
                     (hexChars.length >= 6 && rawId.replace(/[^0-9a-f]/gi, '').startsWith(hexChars))
            })
          }
        }

        if (foundOrder) {
          const { data: userData } = await supabase
            .from('users')
            .select('full_name, email, phone')
            .eq('id', foundOrder.user_id)
            .maybeSingle()

          const paymentMode = (foundOrder.payment_method || '').toUpperCase() === 'COD'
            ? 'Cash on Delivery'
            : 'Prepaid'

          trackedOrder = {
            ...foundOrder,
            customer: userData,
            payment_mode: paymentMode,
            delivery_status: normalizeDeliveryStatusString(foundOrder.delivery_status),
            items: foundOrder.items || [],
            timeline: []
          }
        }
      }

      if (!trackedOrder) {
        setError(`No consignment found matching "${trimmedId}". Verify the Order ID or select from your active orders below.`)
        setOrder(null)
        setLoading(false)
        return
      }

      setOrder(trackedOrder)
      setLastRefreshedAt(new Date())

      // Fetch auxiliary partner, OTP, address, warehouse
      await fetchAuxiliaryData(trackedOrder.id, trackedOrder)

    } catch (err) {
      console.error('Track order error:', err)
      setError('Unable to fetch live consignment details. Please check your connection and retry.')
    } finally {
      setLoading(false)
    }
  }

  // Invoice / Bill Generation
  const downloadBill = async (ord) => {
    if (!ord?.id) return
    try {
      triggerToast('Preparing official GST tax invoice / waybill docket...')
      const url = `${API_BASE}/api/orders/${ord.id}/bill?_ts=${Date.now()}`
      const response = await fetch(url, { cache: 'no-store' })
      if (!response.ok) throw new Error('Invoice route returned an error')

      const html = await response.text()
      const printWindow = window.open('', `_invoice_${ord.id}_${Date.now()}`)
      if (printWindow) {
        printWindow.document.write(html)
        printWindow.document.close()
        setTimeout(() => {
          printWindow.print()
        }, 600)
      } else {
        window.location.href = url
      }
    } catch (err) {
      console.error('Download bill failed:', err)
      triggerToast('Unable to open invoice docket right now. Please retry in a few moments.')
    }
  }

  // Logistics Milestone Steps Setup
  const statusSteps = useMemo(() => [
    { key: 'Pending', label: 'Order Placed', icon: '📝', desc: 'Order logged & inventory reserved at depot' },
    { key: 'Approved', label: 'Approved & Verified', icon: '✅', desc: `Quality verified by ${distributorTitle}` },
    { key: 'Packed', label: 'Packed & Staged', icon: '📦', desc: 'Cases palletized with barcode tamper seal' },
    { key: 'Dispatched', label: 'Dispatched from Hub', icon: '🚚', desc: 'Transit manifest issued, vehicle departs sorting bay' },
    { key: 'Out for Delivery', label: 'Out for Final Delivery', icon: '🛵', desc: 'Delivery executive en route to your destination' },
    { key: 'Delivered', label: 'Consignment Handed Over', icon: '🎉', desc: 'Handshake OTP validated & POD invoice signed' }
  ], [distributorTitle])

  const getCurrentStepIndex = (rawStatus, deliveryStatus) => {
    const ds = (deliveryStatus || '').toLowerCase()
    if (ds === 'delivered') return 5
    if (ds === 'out_for_delivery') return 4
    if (ds === 'dispatched') return 3
    if (ds === 'packed') return 2
    if (ds === 'assigned') return 1

    const st = (rawStatus || '').toLowerCase().replace(/[-\s]+/g, '')
    if (st === 'delivered') return 5
    if (st === 'outfordelivery') return 4
    if (st === 'dispatched') return 3
    if (st === 'packed' || st === 'prepared') return 2
    if (st === 'approved' || st === 'confirmed') return 1
    if (st === 'pending' || st === 'placed') return 0
    return 0
  }

  const currentStepIndex = order ? getCurrentStepIndex(order.status, order.delivery_status) : -1
  const isDelivered = order && (
    order.status?.toLowerCase() === 'delivered' ||
    order.delivery_status === 'delivered' ||
    Boolean(order.delivered_at)
  )
  const isCancelled = order && (order.status?.toLowerCase() === 'cancelled')
  const isApproved = order && currentStepIndex >= 1
  const isPickupOrder = Boolean(order?.pickup_order) || order?.shipping_method === 'pickup_drive'
  const isExpressShipment = order?.shipping_method === 'express' || (!isPickupOrder && Number(order?.shipping_fee || 0) > 0)

  const deliveredAtFormatted = useMemo(() => {
    if (!order) return ''
    const dt = order.delivered_at || order.updated_at
    if (!dt) return 'Recently Handed Over'
    try {
      return new Date(dt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      return 'Delivered'
    }
  }, [order])

  // Autocomplete matching items for search bar
  const matchingRecentOrders = useMemo(() => {
    if (!orderId.trim()) return []
    const q = orderId.trim().toLowerCase().replace(/^(sd-|pd-|ex-|#)/i, '')
    return recentOrders.filter(ro => {
      const idStr = String(ro.id).toLowerCase()
      const refStr = formatConsignmentRef(ro).toLowerCase()
      return idStr.includes(q) || refStr.includes(q)
    }).slice(0, 4)
  }, [orderId, recentOrders])

  // Calculated items list with authentic thumbnails
  const enrichedManifestItems = useMemo(() => {
    if (!order || !Array.isArray(order.items) || order.items.length === 0) return []
    return order.items.map((item, idx) => {
      const prodId = item.product_id || item.id
      const rawName = item.name || item.product_name || ''
      const matchedProd = AUTHENTIC_DATABASE_PRODUCTS.find(p => p.id === prodId || (rawName && p.name?.toLowerCase() === rawName.toLowerCase()))

      const displayName = rawName || matchedProd?.name || `Consignment Item #${idx + 1}`
      const unitPrice = Number(item.price || item.unit_price || matchedProd?.price || 0)
      const qty = Number(item.quantity || item.qty || 1)
      const lineTotal = unitPrice * qty
      const imgUrl = getAuthenticProductImage(displayName, item.image_url || matchedProd?.image_url)

      return {
        id: prodId || `manifest-item-${idx}`,
        name: displayName,
        category: item.category || matchedProd?.category || 'Wholesale Goods',
        unitPrice,
        qty,
        lineTotal,
        imageUrl: imgUrl
      }
    })
  }, [order])

  const formattedFormattedId = order ? formatConsignmentRef(order) : ''

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', display: 'grid', gap: 24, padding: isMobile ? '24px 10px 40px' : '36px 16px 48px' }}>

      {/* Toast Notification Banner */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            style={{
              position: 'fixed',
              top: 24,
              right: 24,
              zIndex: 9999,
              background: '#0f172a',
              color: '#ffffff',
              padding: '12px 20px',
              borderRadius: 14,
              boxShadow: '0 16px 36px rgba(0,0,0,0.3)',
              fontSize: 13,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              border: '1px solid rgba(255, 103, 31, 0.4)'
            }}
          >
            <span style={{ color: '#ff671f', fontSize: 16 }}>⚡</span>
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Breadcrumb & Executive Hero Header */}
      <motion.section
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: isDark
            ? 'linear-gradient(135deg, #0b152d 0%, #0d1a38 50%, #11234a 100%)'
            : 'linear-gradient(135deg, #ffffff 0%, #faf6f0 50%, #f7ede0 100%)',
          border: `1px solid ${T.border}`,
          borderRadius: isMobile ? 18 : 24,
          padding: isMobile ? '20px 18px' : '32px 30px',
          color: T.text,
          position: 'relative',
          overflow: 'hidden',
          boxShadow: T.shadow
        }}
      >
        <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', gap: 18 }}>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                fontSize: 11,
                background: T.accentSoft,
                color: T.accent,
                border: `1px solid ${isDark ? 'rgba(255,103,31,0.35)' : 'rgba(255,103,31,0.25)'}`,
                borderRadius: 8,
                padding: '4px 10px',
                fontWeight: 900,
                textTransform: 'uppercase',
                letterSpacing: '0.6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#ff671f', display: 'inline-block', boxShadow: '0 0 8px #ff671f' }} />
                Real-Time Telemetry Tracking
              </span>

              {lastRefreshedAt && (
                <span style={{ fontSize: 11, color: T.textDim, fontWeight: 600 }}>
                  Live sync • {lastRefreshedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </div>

            <h1 style={{ margin: 0, fontSize: isMobile ? 22 : 30, fontWeight: 900, color: T.text, letterSpacing: '-0.025em' }}>
              Track Your Consignment
            </h1>
            <p style={{ margin: 0, color: T.textMuted, fontSize: 13.5, maxWidth: 620, lineHeight: 1.5 }}>
              Live GPS dispatch updates, warehouse packing milestones, and delivery executive telemetry.
            </p>
          </div>

          {/* Quick Header Metric / Action */}
          {order && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: isMobile ? '100%' : 'auto', justifyContent: isMobile ? 'space-between' : 'flex-end' }}>
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleManualRefresh}
                disabled={refreshing}
                title="Refresh latest telemetry status"
                style={{
                  padding: '9px 16px',
                  borderRadius: 12,
                  background: isDark ? 'rgba(255, 255, 255, 0.08)' : '#ffffff',
                  border: `1px solid ${T.borderAlt}`,
                  color: T.text,
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: refreshing ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                }}
              >
                <motion.span
                  animate={{ rotate: refreshing ? 360 : 0 }}
                  transition={{ repeat: refreshing ? Infinity : 0, duration: 0.8, ease: 'linear' }}
                  style={{ display: 'inline-block', fontSize: 14 }}
                >
                  🔄
                </motion.span>
                {refreshing ? 'Syncing...' : 'Live Sync'}
              </motion.button>
            </div>
          )}
        </div>

        {/* Decorative background aura */}
        <div style={{
          position: 'absolute',
          right: '-50px',
          bottom: '-50px',
          width: 260,
          height: 260,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,103,31,0.22) 0%, rgba(251,191,36,0.08) 50%, rgba(0,0,0,0) 75%)',
          filter: 'blur(35px)',
          pointerEvents: 'none'
        }} />
      </motion.section>

      {/* Universal Search Section */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        style={{
          padding: isMobile ? '18px 16px' : '24px 26px',
          background: T.cardBg,
          borderRadius: isMobile ? 18 : 22,
          border: `1px solid ${T.border}`,
          boxShadow: T.shadow,
          position: 'relative'
        }}
      >
        <span style={{ fontSize: 11.5, fontWeight: 900, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.6px', display: 'block', marginBottom: 10 }}>
          Search by Consignment Reference or Order ID
        </span>

        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: 12, position: 'relative' }}>
          <div style={{ position: 'relative', flex: 1, width: '100%' }}>
            <span style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', color: T.textDim, fontSize: 16 }}>
              🔍
            </span>
            <input
              ref={searchInputRef}
              type="text"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 250)}
              onKeyDown={(e) => e.key === 'Enter' && handleTrackOrder()}
              placeholder="Enter Order ID (e.g. PD-722533FD-1, SD-7F4D43C2-F, or UUID)"
              disabled={loading}
              style={{
                width: '100%',
                padding: '13px 40px 13px 44px',
                fontSize: 14,
                borderRadius: 14,
                border: `1px solid ${T.borderAlt}`,
                outline: 'none',
                transition: 'all 0.2s',
                background: isDark ? T.cardAlt : '#ffffff',
                color: T.text,
                fontWeight: 600
              }}
            />
            {orderId && (
              <button
                type="button"
                onClick={() => {
                  setOrderId('')
                  searchInputRef.current?.focus()
                }}
                style={{
                  position: 'absolute',
                  right: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: T.textDim,
                  fontSize: 16,
                  cursor: 'pointer',
                  padding: 4
                }}
              >
                ✕
              </button>
            )}

            {/* Autocomplete Dropdown */}
            {searchFocused && matchingRecentOrders.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  right: 0,
                  background: isDark ? '#0f172a' : '#ffffff',
                  border: `1px solid ${T.border}`,
                  borderRadius: 14,
                  boxShadow: '0 16px 36px rgba(0,0,0,0.18)',
                  zIndex: 50,
                  overflow: 'hidden'
                }}
              >
                <div style={{ padding: '8px 14px', fontSize: 11, fontWeight: 800, color: T.textDim, textTransform: 'uppercase', background: isDark ? '#14203b' : '#faf5ec' }}>
                  Matching User Consignments
                </div>
                {matchingRecentOrders.map((m) => {
                  const mRef = formatConsignmentRef(m)
                  return (
                    <div
                      key={m.id}
                      onMouseDown={() => {
                        setOrderId(mRef)
                        handleTrackOrder(mRef)
                      }}
                      style={{
                        padding: '10px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        borderBottom: `1px solid ${isDark ? '#1e293b' : '#f1f5f9'}`,
                        transition: 'background 0.15s'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = isDark ? '#1e293b' : '#f8fafc' }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 14 }}>📦</span>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 800, color: T.text, fontFamily: 'monospace' }}>{mRef}</div>
                          <div style={{ fontSize: 11, color: T.textDim }}>₹{Number(m.total_amount || 0).toLocaleString('en-IN')}</div>
                        </div>
                      </div>
                      <span style={{ fontSize: 11, color: '#ff671f', fontWeight: 800 }}>Select & Track →</span>
                    </div>
                  )
                })}
              </motion.div>
            )}
          </div>

          <motion.button
            whileHover={{ scale: loading ? 1 : 1.02 }}
            whileTap={{ scale: loading ? 1 : 0.98 }}
            onClick={() => handleTrackOrder()}
            disabled={loading}
            style={{
              padding: '13px 32px',
              fontSize: 14,
              fontWeight: 900,
              borderRadius: 14,
              background: loading ? '#94a3b8' : 'linear-gradient(135deg, #f7a938 0%, #ff671f 100%)',
              color: '#ffffff',
              border: 'none',
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: loading ? 'none' : '0 8px 18px rgba(240, 100, 28, 0.25)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              minWidth: isMobile ? '100%' : 160
            }}
          >
            {loading ? (
              <>
                <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }}>⏳</motion.span>
                Locating...
              </>
            ) : (
              <>
                <span>🚀</span> Locate Order
              </>
            )}
          </motion.button>
        </div>

        {/* Error Notification Banner */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              marginTop: 14,
              padding: '14px 18px',
              background: isDark ? 'rgba(239, 68, 68, 0.12)' : '#fef2f2',
              color: '#ef4444',
              borderRadius: 14,
              border: '1.5px solid rgba(239, 68, 68, 0.3)',
              fontSize: 13,
              fontWeight: 700,
              display: 'flex',
              flexDirection: 'column',
              gap: 10
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 18 }}>⚠️</span>
              <span>{error}</span>
            </div>

            {recentOrders.length > 0 && (
              <div style={{ paddingTop: 10, borderTop: '1px solid rgba(239, 68, 68, 0.2)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: T.textMuted }}>Try tracking your latest active consignment:</span>
                <button
                  type="button"
                  onClick={() => {
                    const ro = recentOrders[0]
                    const ref = formatConsignmentRef(ro)
                    setOrderId(ref)
                    handleTrackOrder(ref)
                  }}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 8,
                    background: '#dc2626',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 900,
                    cursor: 'pointer',
                    fontSize: 11.5,
                    boxShadow: '0 2px 6px rgba(220, 38, 38, 0.25)'
                  }}
                >
                  Track {formatConsignmentRef(recentOrders[0])} →
                </button>
              </div>
            )}
          </motion.div>
        )}
      </motion.section>

      {/* Main Tracked Order Dossier */}
      <AnimatePresence mode="wait">
        {order && (
          <motion.div
            key={order.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            style={{ display: 'grid', gap: 24 }}
          >

            {/* Live Link Expired Notice if Consignment is Delivered */}
            {isDelivered && (
              <motion.section
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  background: T.cardBg,
                  border: isDark ? '1.5px solid rgba(239, 68, 68, 0.35)' : '1.5px solid #fed7aa',
                  borderRadius: isMobile ? 18 : 22,
                  padding: isMobile ? '24px 18px' : '32px 28px',
                  boxShadow: T.shadow,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 16
                }}
              >
                <div style={{
                  width: 58,
                  height: 58,
                  borderRadius: '50%',
                  background: isDark ? 'rgba(234, 88, 12, 0.15)' : '#fff7ed',
                  border: '2px solid #ea580c',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 26,
                  boxShadow: '0 6px 20px rgba(234, 88, 12, 0.2)'
                }}>
                  🔒
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <span style={{
                    padding: '4px 12px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 900,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    background: '#fef2f2',
                    color: '#dc2626',
                    border: '1px solid #fecaca'
                  }}>
                    Live Link Expired
                  </span>
                  <span style={{
                    padding: '4px 12px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 900,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    background: '#ecfdf5',
                    color: '#059669',
                    border: '1px solid #a7f3d0'
                  }}>
                    ✓ Handover Completed
                  </span>
                </div>

                <h2 style={{ fontSize: isMobile ? 20 : 24, fontWeight: 900, color: T.text, margin: 0 }}>
                  Live Tracking Session Has Expired
                </h2>

                <p style={{
                  maxWidth: 580,
                  fontSize: 14,
                  color: T.textMuted,
                  lineHeight: 1.6,
                  margin: 0
                }}>
                  This public live tracking link expired because consignment <strong style={{ color: T.text, fontFamily: 'monospace' }}>{formattedFormattedId}</strong> has already been successfully delivered{deliveredAtFormatted ? ` on ${deliveredAtFormatted}` : ''}. For recipient privacy and security protocols, live GPS telemetry and real-time courier sessions automatically terminate once handover is confirmed.
                </p>

                <div style={{
                  width: '100%',
                  maxWidth: 500,
                  borderRadius: 14,
                  background: isDark ? '#14203b' : '#faf5ec',
                  border: `1px solid ${T.borderAlt}`,
                  padding: '14px 18px',
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                  gap: 12,
                  textAlign: 'left'
                }}>
                  <div>
                    <div style={{ fontSize: 10.5, color: T.textDim, fontWeight: 700, textTransform: 'uppercase' }}>Consignment Ref</div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: T.text, fontFamily: 'monospace', marginTop: 2 }}>{formattedFormattedId}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10.5, color: T.textDim, fontWeight: 700, textTransform: 'uppercase' }}>Delivery Handover</div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#059669', marginTop: 2 }}>✓ Completed & Verified</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10.5, color: T.textDim, fontWeight: 700, textTransform: 'uppercase' }}>Shipping Method</div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: T.text, marginTop: 2 }}>
                      {isPickupOrder ? 'Warehouse Pickup' : isExpressShipment ? 'Express Courier' : 'Standard Freight'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10.5, color: T.textDim, fontWeight: 700, textTransform: 'uppercase' }}>Delivered Date</div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: T.text, marginTop: 2 }}>{deliveredAtFormatted}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                  {user ? (
                    <Link
                      to="/dashboard/orders"
                      style={{
                        padding: '10px 20px',
                        borderRadius: 12,
                        background: 'linear-gradient(135deg, #0a1d53 0%, #1e3a8a 100%)',
                        color: '#ffffff',
                        fontSize: 13,
                        fontWeight: 800,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8
                      }}
                    >
                      <span>📦</span> View Invoice in My Orders
                    </Link>
                  ) : (
                    <Link
                      to="/login"
                      style={{
                        padding: '10px 20px',
                        borderRadius: 12,
                        background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                        color: '#ffffff',
                        fontSize: 13,
                        fontWeight: 800,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        boxShadow: '0 4px 14px rgba(234, 88, 12, 0.25)'
                      }}
                    >
                      <span>🔐</span> Sign In for Complete Invoices
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOrder(null)
                      setOrderId('')
                      setSearchParams({})
                    }}
                    style={{
                      padding: '10px 18px',
                      borderRadius: 12,
                      background: isDark ? '#1e293b' : '#ffffff',
                      color: T.text,
                      border: `1px solid ${T.borderAlt}`,
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Track Another Consignment
                  </button>
                </div>
              </motion.section>
            )}

            {/* Consignment Overview Banner & Quick Actions Bar */}
            <section style={{
              background: T.cardBg,
              border: `1px solid ${T.border}`,
              borderRadius: isMobile ? 18 : 22,
              padding: isMobile ? '20px 16px' : '26px 28px',
              boxShadow: T.shadow,
              display: 'grid',
              gap: 20
            }}>
              <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', gap: 16, borderBottom: `1px solid ${T.borderAlt}`, paddingBottom: 18 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 900, color: T.text, fontFamily: 'monospace' }}>
                      {formattedFormattedId}
                    </h2>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => copyToClipboard(formattedFormattedId, 'Consignment Reference copied to clipboard!')}
                      title="Copy Reference"
                      style={{
                        padding: '4px 10px',
                        borderRadius: 8,
                        background: isDark ? '#1e293b' : '#f1f5f9',
                        border: `1px solid ${T.borderAlt}`,
                        color: T.textMuted,
                        fontSize: 11,
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      📋 Copy ID
                    </motion.button>
                  </div>
                  <div style={{ fontSize: 12, color: T.textDim, marginTop: 4 }}>
                    UUID: {order.id} • Registered on {new Date(order.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>

                {/* Status Badges */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{
                    padding: '6px 14px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 900,
                    textTransform: 'uppercase',
                    letterSpacing: '0.4px',
                    background: isDelivered ? T.greenSoft : '#fef3c7',
                    color: isDelivered ? T.greenText : '#d97706',
                    border: `1px solid ${isDelivered ? T.greenBorder : 'rgba(217, 119, 6, 0.25)'}`
                  }}>
                    {isDelivered ? '✓ Delivered' : order.status || 'In Transit'}
                  </span>

                  <span style={{
                    padding: '6px 14px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 800,
                    background: isPickupOrder ? (isDark ? '#2e1065' : '#ede9fe') : (isDark ? '#1e293b' : '#eff6ff'),
                    color: isPickupOrder ? '#8b5cf6' : '#2563eb',
                    border: `1px solid ${isPickupOrder ? '#c4b5fd' : '#bfdbfe'}`
                  }}>
                    {isPickupOrder ? '🏬 Warehouse Pickup' : isExpressShipment ? '⚡ Express Courier' : '🚛 Standard Freight'}
                  </span>
                </div>
              </div>

              {/* Utility Quick-Action Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <motion.button
                  whileHover={{ scale: isDelivered ? 1 : 1.02 }}
                  whileTap={{ scale: isDelivered ? 1 : 0.98 }}
                  onClick={() => {
                    if (isDelivered) {
                      toast('This live tracking link has expired because the consignment is already delivered.', { icon: '🔒' })
                      return
                    }
                    const trackingLink = `${window.location.origin}/track?id=${encodeURIComponent(formattedFormattedId)}`
                    copyToClipboard(trackingLink, 'Public live tracking link copied! Anyone can view live progress without logging in until delivered.')
                  }}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 12,
                    background: isDelivered ? (isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9') : (isDark ? '#1e293b' : '#ffffff'),
                    color: isDelivered ? T.textDim : T.text,
                    border: `1px solid ${T.borderAlt}`,
                    fontSize: 12.5,
                    fontWeight: 800,
                    cursor: isDelivered ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    opacity: isDelivered ? 0.8 : 1
                  }}
                >
                  <span>{isDelivered ? '🔒' : '🔗'}</span> {isDelivered ? 'Live Link Expired (Delivered)' : 'Share Live Link'}
                </motion.button>

                <Link
                  to={`/support/ticket?ref=${encodeURIComponent(formattedFormattedId)}`}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 12,
                    background: isDark ? '#1e293b' : '#ffffff',
                    color: T.text,
                    border: `1px solid ${T.borderAlt}`,
                    fontSize: 12.5,
                    fontWeight: 800,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <span>🎫</span> Priority Helpdesk
                </Link>
              </div>
            </section>

            {/* Two-Column Core Layout (Milestone Timeline & Logistics Dossier) */}
            <div style={{ display: 'grid', gridTemplateColumns: (isApproved && !isMobile) ? 'minmax(0, 1.3fr) minmax(0, 1fr)' : '1fr', gap: 24 }}>

              {/* Left Column: Progress Milestones */}
              {isApproved && !isCancelled && (
                <section style={{
                  padding: isMobile ? '20px 16px' : '28px 24px',
                  borderRadius: isMobile ? 18 : 22,
                  border: `1px solid ${T.border}`,
                  boxShadow: T.shadow,
                  background: T.cardBg
                }}>
                  <div style={{ borderBottom: `1px solid ${T.borderAlt}`, paddingBottom: 14, marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: T.text, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>🚚</span> Delivery Journey Milestones
                    </h3>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#10b981', background: T.greenSoft, padding: '3px 8px', borderRadius: 6 }}>
                      Active Corridor
                    </span>
                  </div>

                  <div style={{ position: 'relative', paddingLeft: 10 }}>
                    {statusSteps.map((step, index) => {
                      const isCompleted = index <= currentStepIndex
                      const isCurrent = index === currentStepIndex
                      const isLast = index === statusSteps.length - 1

                      // Find logged timestamp from timeline if present
                      const timelineItem = (order.timeline || []).find(t => t.key === step.key.toLowerCase().replace(/[-\s]+/g, '_'))
                      const reachedAtDate = timelineItem?.reached_at
                        ? new Date(timelineItem.reached_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })
                        : null

                      return (
                        <div key={step.key} style={{ position: 'relative', paddingBottom: isLast ? 0 : 38 }}>
                          {/* Connecting tracking line */}
                          {!isLast && (
                            <div style={{
                              position: 'absolute',
                              left: 19,
                              top: 40,
                              width: 3,
                              height: 'calc(100% - 26px)',
                              background: isCompleted ? 'linear-gradient(180deg, #10b981 0%, #059669 100%)' : (isDark ? '#1e293b' : '#e2e8f0'),
                              borderRadius: 2
                            }} />
                          )}

                          <motion.div
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.04 * index }}
                            style={{ display: 'flex', alignItems: 'flex-start', gap: 16, position: 'relative' }}
                          >
                            {/* Step bullet icon circle */}
                            <div style={{
                              width: 40,
                              height: 40,
                              borderRadius: '50%',
                              background: isCompleted
                                ? (isCurrent ? 'linear-gradient(135deg, #ff671f 0%, #f9b23d 100%)' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)')
                                : (isDark ? '#1e293b' : '#f1f5f9'),
                              color: isCompleted ? '#ffffff' : T.textDim,
                              border: isCurrent ? '3px solid rgba(255,103,31,0.3)' : 'none',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 16,
                              fontWeight: 900,
                              flexShrink: 0,
                              boxShadow: isCompleted || isCurrent ? '0 4px 12px rgba(0,0,0,0.1)' : 'none'
                            }}>
                              {isCompleted && !isCurrent ? '✓' : step.icon}
                            </div>

                            {/* Details */}
                            <div style={{ flex: 1, paddingTop: 2 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                <div style={{
                                  fontSize: 14,
                                  fontWeight: 900,
                                  color: isCompleted ? (isCurrent ? '#ff671f' : '#10b981') : T.textDim
                                }}>
                                  {step.label}
                                </div>
                                {reachedAtDate && (
                                  <span style={{ fontSize: 11, color: T.textDim, fontWeight: 600 }}>
                                    {reachedAtDate}
                                  </span>
                                )}
                              </div>

                              <div style={{
                                fontSize: 12.5,
                                color: isCompleted || isCurrent ? T.textMuted : T.textDim,
                                marginTop: 3,
                                lineHeight: 1.4
                              }}>
                                {step.desc}
                              </div>

                              {isCurrent && (
                                <span style={{
                                  marginTop: 8,
                                  padding: '3px 10px',
                                  background: T.accentSoft,
                                  color: '#ff671f',
                                  fontSize: 10.5,
                                  fontWeight: 900,
                                  borderRadius: 6,
                                  display: 'inline-block',
                                  border: '1px solid rgba(255, 103, 31, 0.2)'
                                }}>
                                  ● Current Active Stage
                                </span>
                              )}
                            </div>
                          </motion.div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* Right Column: Logistics Party Dossiers & Itemized Manifest */}
              <div style={{ display: 'grid', gap: 20, alignContent: 'start' }}>

                {/* Cancelled State Card */}
                {isCancelled && (
                  <div style={{
                    padding: 24,
                    background: isDark ? 'rgba(239, 68, 68, 0.14)' : '#fee2e2',
                    borderRadius: 20,
                    border: '1px solid #fca5a5',
                    textAlign: 'center'
                  }}>
                    <div style={{ fontSize: 44, marginBottom: 8 }}>❌</div>
                    <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 900, color: '#b91c1c' }}>Order Cancelled</h3>
                    <p style={{ margin: 0, color: '#7f1d1d', fontSize: 13, lineHeight: 1.5 }}>
                      This consignment was cancelled. For reversal ledger questions, visit Finance & Settlements or reach the {distributorTitle} support desk.
                    </p>
                  </div>
                )}

                {/* Assigned Logistics Partner Dossier */}
                {isApproved && (
                  <section style={{
                    padding: isMobile ? '18px 16px' : '22px 20px',
                    background: isDark ? T.cardAlt : 'linear-gradient(135deg, #fffaf5 0%, #ffffff 100%)',
                    borderRadius: isMobile ? 18 : 20,
                    border: partner ? '1.5px solid #ff671f' : `1px dashed ${T.borderAlt}`,
                    display: 'grid',
                    gap: 14,
                    boxShadow: partner ? '0 8px 22px rgba(255, 103, 31, 0.06)' : 'none'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 900, color: T.text, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>🛵</span> Assigned Logistics Executive
                      </h3>
                      {partner && (
                        <span style={{ fontSize: 10.5, fontWeight: 800, background: T.greenSoft, color: T.greenText, padding: '2px 8px', borderRadius: 6 }}>
                          Verified Agent
                        </span>
                      )}
                    </div>

                    {partner ? (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          <div style={{
                            width: 48,
                            height: 48,
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #0a1d53 0%, #1e3a8a 100%)',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 18,
                            fontWeight: 900,
                            boxShadow: '0 4px 10px rgba(10,29,83,0.2)'
                          }}>
                            {partner.name?.slice(0, 1).toUpperCase() || 'P'}
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 14, fontWeight: 900, color: T.text }}>
                              {partner.name || 'PepsiCo Logistics Partner'}
                            </div>
                            <div style={{ fontSize: 12, color: T.textMuted, marginTop: 2 }}>
                              📞 {partner.mobile_number || 'Mobile not provided'}
                            </div>
                            {partner.vehicle_number && (
                              <div style={{ fontSize: 11, color: T.textDim, marginTop: 2 }}>
                                Vehicle: {partner.vehicle_number} {partner.vehicle_type ? `(${partner.vehicle_type})` : ''}
                              </div>
                            )}
                          </div>
                        </div>

                        {partner.mobile_number && (
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <motion.a
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              href={`tel:${partner.mobile_number}`}
                              style={{
                                padding: '10px 14px',
                                background: 'linear-gradient(135deg, #ff671f 0%, #f9b23d 100%)',
                                color: '#ffffff',
                                borderRadius: 10,
                                fontSize: 12,
                                fontWeight: 800,
                                textAlign: 'center',
                                textDecoration: 'none',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                boxShadow: '0 4px 12px rgba(255, 103, 31, 0.2)'
                              }}
                            >
                              <span>📞</span> Call Agent
                            </motion.a>

                            <motion.a
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              href={`https://wa.me/${String(partner.mobile_number).replace(/[^0-9]/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{
                                padding: '10px 14px',
                                background: '#25d366',
                                color: '#ffffff',
                                borderRadius: 10,
                                fontSize: 12,
                                fontWeight: 800,
                                textAlign: 'center',
                                textDecoration: 'none',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                boxShadow: '0 4px 12px rgba(37, 211, 102, 0.2)'
                              }}
                            >
                              <span>💬</span> WhatsApp
                            </motion.a>
                          </div>
                        )}
                      </>
                    ) : (
                      <div style={{ padding: '12px 14px', borderRadius: 12, background: isDark ? '#1e293b' : '#f8fafc', fontSize: 12, color: T.textDim }}>
                        Logistics officer allocation in progress at warehouse sorting desk. Direct contact details will reveal here as soon as the consignment is assigned.
                      </div>
                    )}
                  </section>
                )}

                {/* Recipient & Destination Store Particulars */}
                <section style={{
                  padding: isMobile ? '18px 16px' : '22px 20px',
                  background: T.cardBg,
                  borderRadius: isMobile ? 18 : 20,
                  border: `1px solid ${T.border}`,
                  boxShadow: T.shadow,
                  display: 'grid',
                  gap: 12
                }}>
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 900, color: T.text, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>📍</span> Destination Consignee Particulars
                  </h3>
                  <div style={{ display: 'grid', gap: 6, fontSize: 12.5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: T.textDim }}>Recipient</span>
                      <strong style={{ color: T.text }}>{order.customer?.full_name || user?.full_name || 'Distributor Storefront'}</strong>
                    </div>
                    {user?.phone && (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: T.textDim }}>Contact Phone</span>
                        <span style={{ color: T.text }}>{user.phone}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: T.textDim }}>Destination Address</span>
                      <span style={{ color: T.text, textAlign: 'right', maxWidth: 220 }}>
                        {shippingAddress?.address_line
                          ? `${shippingAddress.address_line}, ${shippingAddress.district || ''}, ${shippingAddress.state || ''} - ${shippingAddress.pincode || ''}`
                          : user?.address || 'Registered B2B Outlet Location'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: T.textDim }}>Payment Mode</span>
                      <strong style={{ color: order.payment_mode === 'Prepaid' ? T.greenText : '#ff671f' }}>
                        {order.payment_mode || 'Prepaid via Razorpay'}
                      </strong>
                    </div>
                  </div>
                </section>

                {/* Itemized Consignment Manifest with Official Product Images */}
                <section style={{
                  padding: isMobile ? '18px 16px' : '22px 20px',
                  background: T.cardBg,
                  borderRadius: isMobile ? 18 : 20,
                  border: `1px solid ${T.border}`,
                  boxShadow: T.shadow,
                  display: 'grid',
                  gap: 14
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${T.borderAlt}`, paddingBottom: 10 }}>
                    <h3 style={{ margin: 0, fontSize: 14, fontWeight: 900, color: T.text, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>📦</span> Shipment Manifest ({enrichedManifestItems.length > 0 ? enrichedManifestItems.length : '1'} SKUs)
                    </h3>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#ff671f' }}>
                      Total: ₹{Number(order.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  {enrichedManifestItems.length > 0 ? (
                    <div style={{ display: 'grid', gap: 10, maxHeight: 320, overflowY: 'auto' }}>
                      {enrichedManifestItems.map((sku) => (
                        <div
                          key={sku.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            padding: '10px 12px',
                            borderRadius: 12,
                            background: isDark ? T.cardAlt : '#faf8f5',
                            border: `1px solid ${T.borderAlt}`
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <img
                              src={sku.imageUrl}
                              alt={sku.name}
                              style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 8, background: '#ffffff', border: `1px solid ${T.borderAlt}` }}
                              onError={(e) => { e.currentTarget.src = 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=100' }}
                            />
                            <div>
                              <div style={{ fontSize: 12.5, fontWeight: 800, color: T.text }}>{sku.name}</div>
                              <div style={{ fontSize: 11, color: T.textDim }}>
                                {sku.qty} Units • ₹{sku.unitPrice} each
                              </div>
                            </div>
                          </div>
                          <div style={{ fontSize: 12.5, fontWeight: 900, color: T.text }}>
                            ₹{sku.lineTotal.toLocaleString('en-IN')}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', borderRadius: 12, background: isDark ? T.cardAlt : '#faf8f5' }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: T.text }}>Standard B2B Bulk Pallet Consignment</div>
                        <div style={{ fontSize: 11, color: T.textDim, marginTop: 2 }}>Order ID: {formattedFormattedId}</div>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#ff671f' }}>
                        ₹{Number(order.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  )}

                  {/* Financial Summary */}
                  <div style={{ borderTop: `1px solid ${T.borderAlt}`, paddingTop: 10, display: 'grid', gap: 6, fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: T.textDim }}>
                      <span>Wholesale Subtotal</span>
                      <span>₹{Number(order.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: T.textDim }}>
                      <span>Shipping & Transit Routing</span>
                      <span style={{ color: Number(order.shipping_fee || 0) === 0 ? T.greenText : T.text }}>
                        {Number(order.shipping_fee || 0) === 0 ? 'FREE B2B Delivery' : `₹${Number(order.shipping_fee).toLocaleString('en-IN')}`}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 900, color: T.text, marginTop: 4 }}>
                      <span>Net Billed Amount</span>
                      <span style={{ color: '#ff671f' }}>₹{Number(order.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </section>

              </div>
            </div>

          </motion.div>
        )}
      </AnimatePresence>

      {/* If No Order Tracked yet & Recent Orders Exist */}
      {!order && !loading && recentOrders.length > 0 && (
        <motion.section
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          style={{
            padding: isMobile ? 18 : 26,
            background: T.cardBg,
            border: `1px solid ${T.border}`,
            borderRadius: isMobile ? 18 : 22,
            boxShadow: T.shadow
          }}
        >
          <div style={{ borderBottom: `1px solid ${T.borderAlt}`, paddingBottom: 12, marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: T.text, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>⚡</span> Select from Your Active Orders to Track
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: T.textMuted }}>
              Your account has {recentOrders.length} active consignments currently in transit or fulfillment.
            </p>
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            {recentOrders.map((ro) => {
              const roRef = formatConsignmentRef(ro)
              const roDate = new Date(ro.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
              const roPickup = Boolean(ro.pickup_order) || ro.shipping_method === 'pickup_drive'
              const roExpress = ro.shipping_method === 'express' || (!roPickup && Number(ro.shipping_fee || 0) > 0)

              return (
                <div
                  key={ro.id}
                  style={{
                    display: 'flex',
                    flexDirection: isMobile ? 'column' : 'row',
                    alignItems: isMobile ? 'stretch' : 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                    background: isDark ? T.cardAlt : '#ffffff',
                    padding: isMobile ? '16px 14px' : '14px 20px',
                    borderRadius: 16,
                    border: `1px solid ${T.border}`,
                    boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      background: isDark ? '#1e293b' : '#fff7ed',
                      color: '#ff671f',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20
                    }}>
                      {roPickup ? '🏬' : roExpress ? '⚡' : '📦'}
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 900, color: T.text, fontFamily: 'monospace' }}>
                        {roRef}
                      </div>
                      <div style={{ fontSize: 12, color: T.textDim, marginTop: 2 }}>
                        Placing Date: {roDate} • Subtotal: ₹{Number(ro.total_amount || 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'space-between' : 'flex-end', gap: 12, width: isMobile ? '100%' : 'auto' }}>
                    <span style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 10.5,
                      fontWeight: 900,
                      background: '#fef3c7',
                      color: '#d97706',
                      textTransform: 'uppercase'
                    }}>
                      {ro.status || 'Pending'}
                    </span>
                    <motion.button
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        setOrderId(roRef)
                        handleTrackOrder(roRef)
                      }}
                      style={{
                        padding: '8px 18px',
                        fontSize: 12,
                        fontWeight: 900,
                        border: '1.5px solid #ff671f',
                        borderRadius: 10,
                        background: '#ffffff',
                        color: '#ff671f',
                        cursor: 'pointer'
                      }}
                    >
                      Track Progress →
                    </motion.button>
                  </div>
                </div>
              )
            })}
          </div>
        </motion.section>
      )}

    </div>
  )
}
