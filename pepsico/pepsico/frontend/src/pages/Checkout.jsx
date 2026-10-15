import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react'
import { useCart } from '../context/CartContext'
import { createOrder, upsertAddress, validateCoupon, fetchPincode, checkExpressServiceability, getPaymentConfig, createRazorpayOrder, fetchOffers, fetchProductSlabs, fetchUserWallet, verifyAndCreateOrder, checkStock, lockStock, releaseStockLock } from '../api/client'
import { supabase } from '../lib/supabaseClient'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useMediaQuery } from '../lib/useMediaQuery'
import { calculateSlabDiscountAmount, formatSlabRuleText, resolveApplicableSlab } from '../lib/slabUtils'
import { fetchUserPremiumStatus, parsePremiumStatus } from '../lib/premiumUtils'
import { useBranding } from '../context/BrandingContext'

function loadRazorpay() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true)
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

function buildPickupAvailability(now = new Date()) {
  const placedAt = now instanceof Date ? new Date(now) : new Date(now)
  if (Number.isNaN(placedAt.getTime())) return null

  const cutoff = new Date(placedAt)
  cutoff.setHours(17, 0, 0, 0)

  if (placedAt <= cutoff) {
    const availableUntil = new Date(placedAt)
    availableUntil.setHours(21, 0, 0, 0)
    return {
      availableFrom: placedAt,
      availableUntil,
      mode: 'same_day'
    }
  }

  const availableFrom = new Date(placedAt)
  availableFrom.setDate(availableFrom.getDate() + 1)
  availableFrom.setHours(9, 0, 0, 0)

  const availableUntil = new Date(availableFrom)
  availableUntil.setHours(21, 0, 0, 0)

  return {
    availableFrom,
    availableUntil,
    mode: 'next_day'
  }
}

function formatPickupAvailabilityLabel(pickupWindow) {
  if (!pickupWindow?.availableFrom || !pickupWindow?.availableUntil) {
    return 'Pickup slot will be shared after approval.'
  }

  const start = pickupWindow.availableFrom
  const end = pickupWindow.availableUntil
  const dateLabel = start.toLocaleDateString('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  })
  const startTime = start.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  const endTime = end.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })

  return `${dateLabel}, ${startTime} - ${endTime}`
}

function normalizeOfferForCheckout(offer) {
  if (!offer) return null
  return {
    ...offer,
    id: offer.id || offer.offer_id || null,
    title: offer.title || offer.name || null,
    message: offer.message || offer.description || null,
    productId: offer.productId || offer.product_id || null,
    discountType: String(offer.discountType || offer.discount_type || '').trim().toLowerCase(),
    discountValue: Number(offer.discountValue ?? offer.discount_value ?? 0) || 0,
    minimumAmount: Number(offer.minimumAmount ?? offer.minimum_amount ?? 0) || 0,
    isPremiumOnly: Boolean(offer.isPremiumOnly ?? offer.is_premium_only ?? false)
  }
}

function calculateOfferSavings(offer, items, slabAdjustedSubtotal) {
  const normalized = normalizeOfferForCheckout(offer)
  if (!normalized || slabAdjustedSubtotal <= 0) return 0
  if (slabAdjustedSubtotal < normalized.minimumAmount) return 0

  const baseItems = normalized.productId
    ? items.filter(({ product }) => String(product?.id || '') === String(normalized.productId))
    : items

  // Exclude items that have an active slab discount applied (matches Cart page logic)
  const eligibleItems = baseItems.filter(({ slab, qty }) => {
    if (slab && Number(qty || 0) >= Number(slab.min_quantity || 0)) return false
    return true
  })

  if (!eligibleItems.length) return 0

  const eligibleTotal = eligibleItems.reduce((sum, { product, qty }) => {
    return sum + (Number(product?.price || 0) * Number(qty || 0))
  }, 0)

  const discountValue = (normalized.discountType === 'percent' || normalized.discountType === 'percentage')
    ? eligibleTotal * (normalized.discountValue / 100)
    : normalized.discountValue * eligibleItems.reduce((sum, { qty }) => sum + Number(qty || 0), 0)

  return Math.min(slabAdjustedSubtotal, Math.max(0, discountValue))
}

const calculateAdminOfferSavings = calculateOfferSavings


export default function Checkout() {
  const { distributorTitle } = useBranding()
  const accentFont = "'Space Grotesk', 'Sora', 'Inter', system-ui, -apple-system, sans-serif"
  const { state, dispatch } = useCart()
  const navigate = useNavigate()
  const isTablet = useMediaQuery('(max-width: 1024px)')
  const isMobile = useMediaQuery('(max-width: 640px)')
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)
  const [refundInfo, setRefundInfo] = useState(null)
  const [addr, setAddr] = useState(null)
  const [userProfile, setUserProfile] = useState(null)
  const [premiumDetails, setPremiumDetails] = useState({ isPremium: false, remainingDeliveries: 0, expressUsed: 0, renewalDate: new Date() })
  const [loadingAddr, setLoadingAddr] = useState(true)
  const [addrError, setAddrError] = useState(null)
  const [coupon, setCoupon] = useState('')
  const [offers, setOffers] = useState([])
  const [autoOffer, setAutoOffer] = useState(null)
  const [autoDiscount, setAutoDiscount] = useState(0)
  const [autoOfferEnabled, setAutoOfferEnabled] = useState(true)
  const [couponDiscount, setCouponDiscount] = useState(0)
  const [couponDetails, setCouponDetails] = useState(null)
  const [couponFeedback, setCouponFeedback] = useState(null)
  const [applying, setApplying] = useState(false)
  const [pincodeInsight, setPincodeInsight] = useState(null)
  const [pincodeLoading, setPincodeLoading] = useState(false)
  const [paying, setPaying] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState(null) // no pre-selection
  const [onlineProvider, setOnlineProvider] = useState('razorpay')
  const [paymentConfig, setPaymentConfig] = useState(null)
  const [paymentConfigLoading, setPaymentConfigLoading] = useState(false)
  const [paymentConfigError, setPaymentConfigError] = useState(null)
  const [lastPaymentError, setLastPaymentError] = useState(null)
  const paymentTimerRef = React.useRef(null)
  const [codAcknowledged, setCodAcknowledged] = useState(false)
  const [shippingMethod, setShippingMethod] = useState(null) // no pre-selection — user must explicitly choose
  const [productSlabsById, setProductSlabsById] = useState({})
  const summaryScrollRef = useRef(null)
  const [summaryScrollProgress, setSummaryScrollProgress] = useState(0)
  const [offerLoadError, setOfferLoadError] = useState(null)

  // Wallet
  const [walletBalance, setWalletBalance] = useState(0)
  const [walletAmountToUse, setWalletAmountToUse] = useState(0)
  const [useWallet, setUseWallet] = useState(false)
  const [walletLoading, setWalletLoading] = useState(false)

  // Stock Lock (2-Minute Atomic Reservation)
  const [activeLockId, setActiveLockId] = useState(null)
  const [lockExpiresAt, setLockExpiresAt] = useState(null)
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0)
  const activeLockIdRef = useRef(null)
  activeLockIdRef.current = activeLockId

  // Animated Delivery Vehicle Modal State
  const [vehicleLoadingStage, setVehicleLoadingStage] = useState(null)
  const [vehicleLoadingMessage, setVehicleLoadingMessage] = useState('')

  // ── Section refs for smart error-scroll navigation ──
  const errorBannerRef = useRef(null)
  const addressSectionRef = useRef(null)
  const deliveryMethodRef = useRef(null)
  const paymentMethodRef = useRef(null)

  // Scroll to top on mount (works across mobile, tablet, and desktop)
  useEffect(() => {
    const resetScroll = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      if (document.documentElement) document.documentElement.scrollTop = 0
      if (document.body) document.body.scrollTop = 0
      const scrollContainers = document.querySelectorAll('main, [data-scroll-container], #root, .dashboard-container')
      scrollContainers.forEach(el => {
        if (el) el.scrollTop = 0
      })
    }
    resetScroll()
    const rafId = requestAnimationFrame(resetScroll)
    const timer1 = setTimeout(resetScroll, 20)
    const timer2 = setTimeout(resetScroll, 80)
    return () => {
      cancelAnimationFrame(rafId)
      clearTimeout(timer1)
      clearTimeout(timer2)
    }
  }, [])

  // Auto-scroll to error banner whenever any error is set
  useEffect(() => {
    if (error && errorBannerRef.current) {
      errorBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [error])

  // Release stock lock on unmount, tab close, or navigation away
  useEffect(() => {
    const handleUnload = () => {
      const lockId = activeLockIdRef.current
      if (lockId) {
        const payload = JSON.stringify({ lock_id: lockId })
        const url = '/api/products/release-lock'
        if (navigator.sendBeacon) {
          navigator.sendBeacon(url, new Blob([payload], { type: 'application/json' }))
        } else {
          fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {})
        }
      }
    }
    window.addEventListener('beforeunload', handleUnload)
    window.addEventListener('pagehide', handleUnload)
    return () => {
      window.removeEventListener('beforeunload', handleUnload)
      window.removeEventListener('pagehide', handleUnload)
      if (activeLockIdRef.current) {
        releaseStockLock(activeLockIdRef.current).catch(() => {})
        activeLockIdRef.current = null
      }
    }
  }, [])

  // 2-Minute Lock Countdown Timer — immediately releases reserved stock upon expiry
  useEffect(() => {
    if (!activeLockId || !lockExpiresAt) {
      setLockSecondsLeft(0)
      return
    }
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((lockExpiresAt - Date.now()) / 1000))
      setLockSecondsLeft(remaining)
      if (remaining <= 0) {
        clearInterval(interval)
        const expiredLockId = activeLockIdRef.current || activeLockId
        setActiveLockId(null)
        setLockExpiresAt(null)
        setLockSecondsLeft(0)
        setPaying(false)
        setStatus(null)
        if (expiredLockId) {
          releaseStockLock(expiredLockId).catch(() => {})
        }
        setError('Your 2-minute inventory reservation has expired. The locked product quantity has been immediately released and made available to other buyers. Please click "Place Order" again to re-reserve stock.')
        try {
          if (window.rzpInstance) {
            window.rzpInstance.close()
          }
        } catch (_) {}
      }
    }, 1000)
    return () => clearInterval(interval)
  }, [activeLockId, lockExpiresAt])

  const items = useMemo(() => Object.values(state.items), [state.items])
  const productIds = useMemo(() => {
    return Array.from(new Set(items.map((item) => String(item?.product?.id || '')).filter(Boolean)))
  }, [items])

  useEffect(() => {
    let cancelled = false

    if (productIds.length === 0) {
      setProductSlabsById({})
      return () => {
        cancelled = true
      }
    }

    async function loadSlabs() {
      const entries = await Promise.all(productIds.map(async (productId) => {
        try {
          const slabs = await fetchProductSlabs(productId)
          return [productId, { loaded: true, slabs: Array.isArray(slabs) ? slabs : [] }]
        } catch (error) {
          return [productId, { loaded: true, slabs: [] }]
        }
      }))

      if (!cancelled) {
        setProductSlabsById(Object.fromEntries(entries))
      }
    }

    loadSlabs()

    return () => {
      cancelled = true
    }
  }, [productIds])

  const resolvedItems = useMemo(() => {
    return items.map((item) => {
      const qty = Number(item.qty || 0)
      const price = Number(item.product?.price || 0)
      const productId = String(item.product?.id || '')
      const slabEntry = productSlabsById[productId]
      const candidateSlabs = slabEntry?.loaded ? slabEntry.slabs : (item.slab ? [item.slab] : [])
      const slab = resolveApplicableSlab(candidateSlabs, qty) || null

      return {
        ...item,
        slab,
        slab_discount: calculateSlabDiscountAmount({ price, quantity: qty, slab })
      }
    })
  }, [items, productSlabsById])

  // Subtotal: sum of unit price * quantity for all items (before slab discount)
  const subtotal = useMemo(() => {
    return resolvedItems.reduce((sum, item) => {
      const price = Number(item.product.price);
      const qty = item.qty;
      return sum + (price * qty);
    }, 0);
  }, [resolvedItems]);

  // Slab discount: applies only to the slab quantity, not the entire cart quantity
  const slabDiscount = useMemo(() => {
    return resolvedItems.reduce((sum, item) => {
      const price = Number(item.product.price);
      const qty = item.qty;
      return sum + calculateSlabDiscountAmount({ price, quantity: qty, slab: item.slab });
    }, 0);
  }, [resolvedItems]);


  // Cart total after slab discount (matching Cart.jsx)
  const slabAdjustedSubtotal = useMemo(() => {
    return Math.max(0, subtotal - slabDiscount)
  }, [subtotal, slabDiscount])

  // Manual offer discount: computed only for `state.offer` (user-applied)
  const offerDiscount = useMemo(() => {
    const offer = state.offer
    if (!offer) return 0
    return calculateAdminOfferSavings(offer, resolvedItems, slabAdjustedSubtotal)
  }, [resolvedItems, slabAdjustedSubtotal, state.offer])

  // Keep offer discount source consistent between display and billing totals.
  // Applied offer discount: if auto-offer enabled and available prefer auto, otherwise manual
  const appliedOfferDiscount = useMemo(() => {
    const auto = autoOffer ? Number(autoDiscount) || 0 : 0
    const manual = Number(offerDiscount) || 0
    if (auto > 0) return auto
    if (manual > 0) return manual
    return 0
  }, [autoOffer, autoDiscount, offerDiscount])

  // Total discount: slab + offer + coupon
  const totalDiscount = useMemo(
    () => slabDiscount + appliedOfferDiscount + couponDiscount,
    [slabDiscount, appliedOfferDiscount, couponDiscount]
  )

  // Total after discount
  const subtotalAfterDiscount = useMemo(() => Math.max(0, subtotal - totalDiscount), [subtotal, totalDiscount])
  const orderItemsPayload = useMemo(() => {
    return resolvedItems.map((it) => {
      const qty = Number(it.qty || 0)
      const price = Number(it.product?.price || 0)
      const slab = it.slab
        ? {
            min_quantity: Number(it.slab.min_quantity || 0),
            discount_type: it.slab.discount_type,
            discount_value: Number(it.slab.discount_value || 0),
            start_date: it.slab.start_date || null,
            end_date: it.slab.end_date || null
          }
        : null

      let itemSlabDiscount = 0
      itemSlabDiscount = calculateSlabDiscountAmount({ price, quantity: qty, slab })

      return {
        product_id: it.product.id,
        quantity: qty,
        name: it.product.name,
        price: price,
        mrp: it.product.mrp,
        slab,
        slab_discount: Number(itemSlabDiscount.toFixed(2))
      }
    })
  }, [resolvedItems])

  const isPickupOrder = shippingMethod === 'pickup_drive'
  const pickupWindow = useMemo(() => {
    if (!isPickupOrder) return null
    return buildPickupAvailability(new Date())
  }, [isPickupOrder])
  const pickupAvailabilityLabel = useMemo(() => formatPickupAvailabilityLabel(pickupWindow), [pickupWindow])
  
  // Shipping fee based on method selection (waived for active Premium members with remaining credits in current 4-month cycle)
  const isPremium = useMemo(() => Boolean(premiumDetails?.isPremium || (userProfile?.full_name && (userProfile.full_name.endsWith(' [PREMIUM]') || userProfile.full_name.includes(' [PREMIUM:') || userProfile.is_premium))), [premiumDetails, userProfile])
  const remainingExpressCredits = useMemo(() => Number(premiumDetails?.remainingDeliveries ?? (isPremium ? 5 : 0)), [premiumDetails, isPremium])
  const hasFreeExpressCredits = useMemo(() => isPremium && remainingExpressCredits > 0, [isPremium, remainingExpressCredits])

  const shippingFee = useMemo(() => {
    if (shippingMethod === 'express') {
      if (hasFreeExpressCredits) return 0
      return 500
    }
    return 0
  }, [shippingMethod, hasFreeExpressCredits])
  
  // GST (5%) - applied only on product total, NOT on shipping
  const gstRate = 0.05
  const gstAmount = useMemo(() => Math.round(subtotalAfterDiscount * gstRate), [subtotalAfterDiscount])
  
  // Total payable = product total + GST + shipping
  const totalPayable = useMemo(() => subtotalAfterDiscount + gstAmount + shippingFee, [subtotalAfterDiscount, gstAmount, shippingFee])
  // Wallet deduction (capped to totalPayable and actual balance)
  const walletDeduction = useMemo(() => {
    if (!useWallet || walletBalance <= 0) return 0
    return Math.min(parseFloat(walletAmountToUse || 0), walletBalance, totalPayable)
  }, [useWallet, walletAmountToUse, walletBalance, totalPayable])
  const totalAfterWallet = useMemo(() => Math.max(0, totalPayable - walletDeduction), [totalPayable, walletDeduction])
  const cartIsEmpty = items.length === 0
  const detailGridColumns = isMobile ? '1fr' : '120px 1fr'

  // Estimated delivery label to give quick expectation to user
  const estimatedDeliveryLabel = useMemo(() => {
    if (shippingMethod === 'pickup_drive') return 'Pickup after admin approval'
    const now = new Date()
    const d = new Date(now)
    if (shippingMethod === 'express') {
      // same day if before 12, else next day
      if (now.getHours() < 12) d.setDate(d.getDate())
      else d.setDate(d.getDate() + 1)
    } else {
      // standard: 3-5 business days -> show +4 days estimate
      d.setDate(d.getDate() + 4)
    }
    return d.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' })
  }, [shippingMethod])

  

  useEffect(() => {
    loadSavedAddress()
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadCfg() {
      try {
        setPaymentConfigLoading(true)
        const cfg = await getPaymentConfig()
        if (!cancelled) {
          setPaymentConfig(cfg || null)
          setPaymentConfigError(!cfg?.key_id ? 'Payment not configured' : null)
        }
      } catch (e) {
        if (!cancelled) setPaymentConfigError(e.message || 'Failed to load payment config')
      } finally {
        if (!cancelled) setPaymentConfigLoading(false)
      }
    }
    loadCfg()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadPincodeInsight() {
      const pin = String(addr?.pincode || '').trim()
      if (isPickupOrder) {
        setPincodeInsight(null)
        setPincodeLoading(false)
        return
      }

      if (pin.length !== 6) {
        setPincodeInsight(null)
        setPincodeLoading(false)
        return
      }

      setPincodeLoading(true)
      try {
        // First get geo info for district/state display
        let geoData = null
        try { geoData = await fetchPincode(pin) } catch (_) {}

        const district = String(geoData?.district || addr?.district || '').trim()
        const state = String(geoData?.state || addr?.state || '').trim()

        // Now check against admin-managed express locations database
        const result = await checkExpressServiceability({ pincode: pin, state, district })

        if (!cancelled) {
          setPincodeInsight({
            pincode: pin,
            district: district || null,
            state: state || null,
            country: geoData?.country || 'India',
            serviceable: Boolean(result.eligible),
            message: result.message || (result.eligible
              ? 'Express Delivery is available in your area'
              : 'Express Delivery is not available in your area'
            )
          })
        }
      } catch (e) {
        if (!cancelled) {
          setPincodeInsight({
            pincode: pin,
            district: addr?.district || null,
            state: addr?.state || null,
            country: 'India',
            serviceable: false,
            message: 'Express Delivery availability could not be verified.'
          })
        }
      } finally {
        if (!cancelled) setPincodeLoading(false)
      }
    }

    loadPincodeInsight()

    return () => {
      cancelled = true
    }
  }, [addr?.pincode, addr?.district, addr?.state, isPickupOrder])


  useEffect(() => {
    loadOffers()
  }, [])


  async function loadSavedAddress() {
    try {
      setLoadingAddr(true)
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (!authUser) {
        setAddrError('Please login first')
        return
      }

      // Validate UUID
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      if (!uuidRegex.test(authUser.id)) {
        setAddrError('User ID is not valid. Please contact support.')
        return
      }

      // Fetch user profile
      const { data: profileData } = await supabase
        .from('users')
        .select('*')
        .eq('id', authUser.id)
        .single()
      
      if (profileData) {
        let activeSub = null
        try {
          const { data: sessionData } = await supabase.auth.getSession()
          const token = sessionData?.session?.access_token
          if (token) {
            const rawBase = (import.meta.env.VITE_API_BASE || '').trim()
            const apiBase = rawBase
              ? rawBase.replace(/\/$/, '')
              : (import.meta.env.PROD ? '' : `${window.location.protocol}//${window.location.hostname}:5001`)

            const resp = await fetch(`${apiBase}/api/user/premium/history`, {
              headers: { Authorization: `Bearer ${token}` }
            })
            if (resp.ok) {
              const histJson = await resp.json()
              if (histJson?.success) {
                activeSub = (histJson.history || []).find(s => s.status === 'ACTIVE') || null
                if (histJson.isCurrentlyPremium) {
                  profileData.is_premium = true
                  if (!profileData.full_name?.includes('[PREMIUM')) {
                    profileData.full_name = `${profileData.full_name || 'Retailer'} [PREMIUM]`.trim()
                  }
                }
              }
            }
          }
        } catch (_) {}

        setUserProfile(profileData)
        try {
          const livePremium = await fetchUserPremiumStatus(profileData, supabase, activeSub)
          setPremiumDetails(livePremium)
        } catch (e) {
          console.warn('Failed to load user premium details at checkout:', e)
        }
      }

      // Fetch address
      const { data, error } = await supabase
        .from('addresses')
        .select('*')
        .eq('user_id', authUser.id)
        .eq('is_default', true)
        .single()

      if (error) {
        if (error.code === 'PGRST116') {
          setAddrError('No saved address found. Please add one in your Profile first.')
        } else {
          throw error
        }
        return
      }

      setAddr(data)

      // Load wallet balance (non-blocking)
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (session?.access_token) {
          setWalletLoading(true)
          const walletData = await fetchUserWallet(session.access_token)
          setWalletBalance(parseFloat(walletData?.balance || 0))
        }
      } catch (_) {
        // wallet load failure shouldn't block checkout
      } finally {
        setWalletLoading(false)
      }
    } catch (err) {
      setAddrError(`Error loading address: ${err.message}`)
    } finally {
      setLoadingAddr(false)
    }
  }

  async function loadOffers() {
    try {
      // Get user ID to filter out already-used offers; fallback to public offers if auth lookup fails
      let userId = null
      try {
        const authResult = await supabase.auth.getUser()
        userId = authResult?.data?.user?.id || null
      } catch (authErr) {
        console.warn('[checkout] auth lookup failed while loading offers, falling back to public offers', authErr?.message || authErr)
      }

      let data = []
      try {
        data = await fetchOffers(userId)
      } catch (fetchErr) {
        if (userId) {
          console.warn('[checkout] user-filtered offers fetch failed, retrying public offers', fetchErr?.message || fetchErr)
          data = await fetchOffers()
        } else {
          throw fetchErr
        }
      }
      setOffers(Array.isArray(data) ? data : [])
      setOfferLoadError(null)
    } catch (err) {
      console.warn('Failed to load offers:', err)
      setOfferLoadError(err?.message || 'Failed to load offers')
    }
  }

  useEffect(() => {
    if (!offers.length || slabAdjustedSubtotal <= 0) {
      setAutoOffer(null)
      setAutoDiscount(0)
      return
    }

    let bestOffer = null
    let bestSavings = 0

    for (const offer of offers) {
      if (!offer) continue
      const savings = calculateAdminOfferSavings(offer, resolvedItems, slabAdjustedSubtotal)
      if (savings > bestSavings) {
        bestSavings = savings
        bestOffer = offer
      }
    }

    if (bestOffer) {
      setAutoOffer(bestOffer)
      setAutoDiscount(Number(bestSavings.toFixed(2)))
      console.debug('[checkout] auto offer selected', normalizeOfferForCheckout(bestOffer), { savings: bestSavings, slabAdjustedSubtotal, items: resolvedItems.length, offersCount: offers.length })
    } else {
      setAutoOffer(null)
      setAutoDiscount(0)
      console.debug('[checkout] no auto offer selected', { offersCount: offers.length, slabAdjustedSubtotal, itemsCount: resolvedItems.length, offers: offers.map(normalizeOfferForCheckout) })
    }
  }, [offers, resolvedItems, slabAdjustedSubtotal])

  const cardStyle = {
    background: '#fff',
    borderRadius: 18,
    padding: '18px 18px 20px',
    border: '1px solid #e8edf5',
    boxShadow: '0 18px 60px rgba(15,23,42,0.08)'
  }

  const chipStyle = {
    padding: '6px 12px',
    borderRadius: 999,
    background: '#eef2ff',
    color: '#243bff',
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: 0.2
  }

  async function applyCouponCode() {
    const normalizedCode = coupon.trim().toUpperCase()
    if (!normalizedCode) {
      setCouponFeedback({ type: 'error', message: 'Enter a coupon code first.' })
      return
    }

    setCoupon(normalizedCode)
    setApplying(true)
    setCouponFeedback(null)
    try {
      // Get user_id from supabase auth
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (!authUser) {
        setCouponFeedback({ type: 'error', message: 'Please login to apply a coupon.' })
        setApplying(false)
        return
      }
      const res = await validateCoupon(normalizedCode, subtotal, orderItemsPayload, authUser.id)

      if (!res?.valid) {
        setCouponDiscount(0)
        setCouponDetails(null)

        let message = 'Coupon not applicable to this order.'
        switch (res?.reason) {
          case 'NOT_FOUND':
            message = 'Coupon not recognized. Please check the code.'
            break
          case 'MIN_AMOUNT_NOT_MET':
            message = `This coupon requires a minimum order of ₹${Number(res?.minimumAmount || 0).toFixed(2)}.`
            break
          case 'PRODUCT_NOT_IN_CART':
            message = 'Add the qualifying product to use this coupon.'
            break
          case 'NOT_STARTED':
            message = 'This coupon is not active yet.'
            break
          case 'EXPIRED':
            message = 'This coupon has expired.'
            break
          case 'NO_DISCOUNT':
            message = 'This coupon cannot be applied to the current cart value.'
            break
          case 'COUPON_ALREADY_USED':
            message = 'You have already used this coupon. Each coupon can only be used once per user.'
            break
          default:
            break
        }

        setCouponFeedback({ type: 'error', message })
        return
      }

      const savings = Number(res.discount || 0)
      setCouponDiscount(savings)
      setCouponDetails(res.coupon || { code: normalizedCode })
      setCouponFeedback(null)
    } catch (e) {
      setCouponDiscount(0)
      setCouponDetails(null)
      setCouponFeedback({ type: 'error', message: e.message })
    } finally {
      setApplying(false)
    }
  }

  // ── Utility: smooth scroll a ref into view ──
  function scrollToSection(ref) {
    if (ref?.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  async function payAndPlaceOrder() {
    if (cartIsEmpty) {
      setError('Your cart is empty. Add some products first.')
      return
    }

    if (!shippingMethod) {
      setError('Please select a delivery method before placing your order.')
      setTimeout(() => scrollToSection(deliveryMethodRef), 50)
      return
    }

    if (!paymentMethod) {
      setError('Please select a payment method before placing your order.')
      setTimeout(() => scrollToSection(paymentMethodRef), 50)
      return
    }

    // Express delivery: warn if not serviceable but still allow (admin may override)
    if (shippingMethod === 'express' && pincodeInsight && !pincodeInsight.serviceable) {
      const proceed = window.confirm(`⚠️ Express Delivery Unavailable\n\n${pincodeInsight.message}\n\nDo you want to proceed with Standard Delivery instead?`)
      if (!proceed) return
      setShippingMethod('standard')
      return
    }

    if (!isPickupOrder && !addr) {
      setError('No saved address found. Please add one in your Profile first.')
      setTimeout(() => scrollToSection(addressSectionRef), 50)
      return
    }

    setPaying(true)
    setError(null)
    setVehicleLoadingStage(1)
    setVehicleLoadingMessage('Checking order details & delivery eligibility...')
    setStatus(paymentMethod === 'cod' ? 'Placing order...' : 'Initializing payment...')
    setLastPaymentError(null)

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setVehicleLoadingStage(null)
      setError('Please login before placing an order.')
      setStatus(null)
      setPaying(false)
      return
    }
      // Validate UUID
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      if (!uuidRegex.test(user.id)) {
        setVehicleLoadingStage(null)
        setError('User ID is not valid. Please contact support.')
        setStatus(null)
        setPaying(false)
        return
      }

    try {
      await new Promise(r => setTimeout(r, 450))
      setVehicleLoadingStage(2)
      setVehicleLoadingMessage('Verifying real-time warehouse inventory...')

      // Validate stock before placing order
      const outOfStockItems = resolvedItems.filter(({ product, qty }) => qty > (product.stock || 0))
      if (outOfStockItems.length > 0) {
        setVehicleLoadingStage(null)
        const itemNames = outOfStockItems.map(({ product, qty }) => `${product.name} (ordered: ${qty}, available: ${product.stock || 0})`).join(', ')
        setError(`Insufficient stock for: ${itemNames}. Please update your cart.`)
        setStatus(null)
        setPaying(false)
        return
      }

      setVehicleLoadingStage(3)

      if (paymentMethod === 'cod') {
        // Create single order with all items (using saved address)
        try {
          if (!codAcknowledged) {
            setError('You must acknowledge COD terms before placing a Cash on Delivery order.')
            setStatus(null)
            setPaying(false)
            return
          }
          const res = await createOrder({ 
            user_id: user.id, 
            items: orderItemsPayload,
            total_amount: totalPayable,
            payment_method: 'COD',
            cod_acknowledged: true,
            cod_block_on_fail: true,
            ...(coupon && { coupon_code: coupon }),
            ...(autoOffer?.id && { offer_id: autoOffer.id }),
            subtotal,
            discount_total: totalDiscount,
            slab_discount: slabDiscount,
            coupon_discount: couponDiscount,
            offer_discount: appliedOfferDiscount,
            shipping_fee: shippingFee,
            gst_amount: gstAmount,
            shipping_method: shippingMethod,
            ...(walletDeduction > 0 && { wallet_amount_used: walletDeduction })
          })
          dispatch({ type: 'clear' })
          setStatus('Order placed successfully with Cash on Delivery!')
          setPaying(false)
          const successState = {
            orderId: res[0]?.id || res?.id,
            payment: { method: 'COD', status: 'pending' },
            address: isPickupOrder ? null : addr,
            subtotal,
            discount: totalDiscount,
            shipping: shippingFee,
            shippingMethod: shippingMethod,
            pickupWindow: pickupWindow ? {
              availableFrom: pickupWindow.availableFrom.toISOString(),
              availableUntil: pickupWindow.availableUntil.toISOString()
            } : null,
            gst: gstAmount,
            total: totalPayable,
            items: resolvedItems.map(({ product, qty, slab, slab_discount }) => ({ id: product.id, name: product.name, price: product.price, mrp: product.mrp, qty, slab, slab_discount }))
          }
          try { sessionStorage.setItem('order_success_state', JSON.stringify(successState)) } catch (_) {}
          navigate('/dashboard/order-success', { replace: true, state: successState })
        } catch (e) {
          if (e.message === 'COUPON_ALREADY_USED') {
            setCouponFeedback({ type: 'error', message: 'You have already used this coupon. Each coupon can only be used once per user.' })
            setCoupon('')
            setCouponDiscount(0)
            setCouponDetails(null)
          } else if (e.message === 'OFFER_ALREADY_USED') {
            setError('This offer has already been used on your account and cannot be applied again.')
            setAutoOffer(null)
            setAutoDiscount(0)
            await loadOffers() // Reload offers to remove the used one
          } else {
            setError(e.message)
          }
          setPaying(false)
          setStatus(null)
        }
        return
      }

      // Default: Razorpay
      const loaded = await loadRazorpay()
      if (!loaded) throw new Error('Failed to load Razorpay. Check your connection and try again.')

      if (!paymentConfig || !paymentConfig.key_id) {
        throw new Error(paymentConfigError || 'Payment is not configured. Ask admin to set Razorpay keys.')
      }

      // Calculate net payable amount for Razorpay after applying wallet deduction
      const netPayableForRazorpay = totalAfterWallet

      // If wallet covers 100% of order value, bypass Razorpay and process as full wallet payment
      if (netPayableForRazorpay <= 0 && walletDeduction > 0) {
        const res = await createOrder({ 
          user_id: user.id, 
          items: orderItemsPayload,
          total_amount: totalPayable,
          payment_method: 'wallet',
          ...(coupon && { coupon_code: coupon }),
          ...(autoOffer?.id && { offer_id: autoOffer.id }),
          subtotal,
          discount_total: totalDiscount,
          slab_discount: slabDiscount,
          coupon_discount: couponDiscount,
          offer_discount: appliedOfferDiscount,
          shipping_fee: shippingFee,
          gst_amount: gstAmount,
          shipping_method: shippingMethod,
          wallet_amount_used: walletDeduction
        })
        dispatch({ type: 'clear' })
        setStatus('Order placed successfully using 100% Wallet Balance!')
        setPaying(false)
        const successState = {
          orderId: res[0]?.id || res?.id,
          payment: { method: 'wallet', status: 'paid' },
          address: isPickupOrder ? null : addr,
          subtotal,
          discount: totalDiscount,
          shipping: shippingFee,
          shippingMethod: shippingMethod,
          pickupWindow: pickupWindow ? {
            availableFrom: pickupWindow.availableFrom.toISOString(),
            availableUntil: pickupWindow.availableUntil.toISOString()
          } : null,
          gst: gstAmount,
          total: totalPayable,
          items: resolvedItems.map(({ product, qty, slab, slab_discount }) => ({ id: product.id, name: product.name, price: product.price, mrp: product.mrp, qty, slab, slab_discount }))
        }
        try { sessionStorage.setItem('order_success_state', JSON.stringify(successState)) } catch (_) {}
        navigate('/dashboard/order-success', { replace: true, state: successState })
        return
      }

      // ── 2-MINUTE ATOMIC STOCK LOCK BEFORE OPENING PAYMENT GATEWAY ──────────
      setStatus('Reserving stock for 2 minutes...')
      const stockCheckItems = orderItemsPayload.map(i => ({ product_id: i.product_id, quantity: i.quantity }))

      // Release any lingering lock before acquiring a new one
      if (activeLockIdRef.current) {
        releaseStockLock(activeLockIdRef.current).catch(() => {})
        setActiveLockId(null)
        setLockExpiresAt(null)
      }

      let currentLockId = null
      try {
        const lockResult = await lockStock(user.id, stockCheckItems, 120)
        if (!lockResult.ok) {
          if (lockResult.issues && lockResult.issues.length > 0) {
            const msgs = lockResult.issues.map(issue => {
              if (issue.status === 'out_of_stock') return `❌ ${issue.name} is OUT OF STOCK.`
              if (issue.status === 'insufficient') return `⚠️ ${issue.name}: Only ${issue.available} unit(s) available (you ordered ${issue.requested}).`
              return `❌ ${issue.name} is unavailable.`
            })
            setError(msgs.join('\n'))
          } else {
            setError(lockResult.error || 'Unable to reserve stock. Some items may have just been purchased by another buyer.')
          }
          setStatus(null)
          setPaying(false)
          return
        }
        currentLockId = lockResult.lockId
        setActiveLockId(currentLockId)
        setLockExpiresAt(lockResult.expiresAt)
      } catch (lockErr) {
        console.warn('Stock lock failed, attempting fallback check:', lockErr.message)
        try {
          const stockResult = await checkStock(stockCheckItems)
          if (!stockResult.ok && stockResult.issues?.length > 0) {
            const msgs = stockResult.issues.map(issue => {
              if (issue.status === 'out_of_stock') return `❌ ${issue.name} is OUT OF STOCK.`
              if (issue.status === 'insufficient') return `⚠️ ${issue.name}: Only ${issue.available} unit(s) available (you ordered ${issue.requested}).`
              return `❌ ${issue.name} is unavailable.`
            })
            setError(msgs.join('\n'))
            setStatus(null)
            setPaying(false)
            return
          }
        } catch (_) {}
      }

      setVehicleLoadingStage(null)
      const order = await createRazorpayOrder(netPayableForRazorpay)
      setStatus('Waiting for payment...')

      const options = {
        key: paymentConfig.key_id,
        amount: order.amount,
        currency: order.currency,
        order_id: order.id,
        name: 'Ashirwad Enterprises',
        description: `Official Commercial Order Payment — ${distributorTitle}`,
        image: 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
        prefill: {
          name: userProfile?.full_name || user?.user_metadata?.full_name || 'Valued Retailer',
          email: userProfile?.email || user?.email || '',
          contact: addr?.phone || userProfile?.phone || userProfile?.mobile_number || ''
        },
        notes: {
          distributor: 'Ashirwad Enterprises',
          business: `${distributorTitle} Authorized Distribution Network`
        },
        method: {
          upi: true,
          card: true,
          netbanking: true,
          wallet: false,
          paylater: false,
          emi: false
        },
        retry: {
          enabled: false
        },
        theme: {
          color: '#ff671f',
          backdrop_color: 'rgba(255, 255, 255, 0.5)',
          hide_topbar: false
        },
        modal: {
          confirm_close: true,
          ondismiss: function () {
            document.body.classList.remove('razorpay-open')
            const lockToRelease = currentLockId || activeLockIdRef.current
            if (lockToRelease) {
              releaseStockLock(lockToRelease).catch(() => {})
              setActiveLockId(null)
              setLockExpiresAt(null)
              setLockSecondsLeft(0)
            }
            setError('Payment was cancelled or closed. Your temporarily locked stock has been immediately released and made available to other users. Click "Place Order" to start a new payment attempt.')
            setPaying(false)
            setStatus(null)
            if (paymentTimerRef.current) {
              clearTimeout(paymentTimerRef.current)
              paymentTimerRef.current = null
            }
          }
        },
        handler: async function (response) {
          try {
            document.body.classList.remove('razorpay-open')
            if (paymentTimerRef.current) { clearTimeout(paymentTimerRef.current); paymentTimerRef.current = null }
            const serverPayload = {
              user_id: user.id,
              items: orderItemsPayload,
              total_amount: totalPayable,
              payment_method: 'prepaid',
              ...(currentLockId && { lock_id: currentLockId }),
              ...(coupon && { coupon_code: coupon }),
              ...(autoOffer?.id && { offer_id: autoOffer.id }),
              subtotal,
              discount_total: totalDiscount,
              slab_discount: slabDiscount,
              coupon_discount: couponDiscount,
              offer_discount: appliedOfferDiscount,
              shipping_fee: shippingFee,
              gst_amount: gstAmount,
              shipping_method: shippingMethod,
              ...(walletDeduction > 0 && { wallet_amount_used: walletDeduction })
            }

            const verifyRes = await verifyAndCreateOrder(response, serverPayload, 'razorpay')
            if (verifyRes?.refunded) {
              setRefundInfo(verifyRes)
              setPaying(false)
              setStatus(null)
              const lockToRelease = currentLockId || activeLockIdRef.current
              if (lockToRelease) {
                releaseStockLock(lockToRelease).catch(() => {})
                setActiveLockId(null)
                setLockExpiresAt(null)
                setLockSecondsLeft(0)
              }
              return
            }
            const res = verifyRes
            // Order created successfully — backend releases the lock upon order completion
            setActiveLockId(null)
            setLockExpiresAt(null)
            setLockSecondsLeft(0)
            dispatch({ type: 'clear' })
            setStatus('Payment successful. Order placed!')
            setPaying(false)
            const successState = {
              orderId: res[0]?.id || res?.id,
              payment: response,
              address: isPickupOrder ? null : addr,
              subtotal,
              discount: totalDiscount,
              shipping: shippingFee,
              shippingMethod: shippingMethod,
              pickupWindow: pickupWindow ? {
                availableFrom: pickupWindow.availableFrom.toISOString(),
                availableUntil: pickupWindow.availableUntil.toISOString()
              } : null,
              gst: gstAmount,
              total: totalPayable,
              items: resolvedItems.map(({ product, qty, slab, slab_discount }) => ({ id: product.id, name: product.name, price: product.price, mrp: product.mrp, qty, slab, slab_discount }))
            }
            try { sessionStorage.setItem('order_success_state', JSON.stringify(successState)) } catch (_) {}
            navigate('/dashboard/order-success', { replace: true, state: successState })
          } catch (e) {
            document.body.classList.remove('razorpay-open')
            const lockToRelease = currentLockId || activeLockIdRef.current
            if (lockToRelease) {
              releaseStockLock(lockToRelease).catch(() => {})
              setActiveLockId(null)
              setLockExpiresAt(null)
              setLockSecondsLeft(0)
            }
            if (e.message === 'COUPON_ALREADY_USED') {
              setCouponFeedback({ type: 'error', message: 'You have already used this coupon. Each coupon can only be used once per user.' })
              setCoupon('')
              setCouponDiscount(0)
              setCouponDetails(null)
            } else if (e.message === 'OFFER_ALREADY_USED') {
              setError('This offer has already been used on your account and cannot be applied again.')
              setAutoOffer(null)
              setAutoDiscount(0)
              await loadOffers()
            } else {
              setError('Payment captured but order creation failed: ' + e.message)
            }
            setPaying(false)
            setStatus(null)
          }
        }
      }

      const rzp = new window.Razorpay(options)
      window.rzpInstance = rzp

      rzp.on('payment.failed', function (resp) {
        document.body.classList.remove('razorpay-open')
        const lockToRelease = currentLockId || activeLockIdRef.current
        if (lockToRelease) {
          releaseStockLock(lockToRelease).catch(() => {})
          setActiveLockId(null)
          setLockExpiresAt(null)
          setLockSecondsLeft(0)
        }
        const msg = resp?.error?.description || 'Payment failed. Your temporarily locked stock has been immediately released and made available to other users. Click "Place Order" to start a new payment attempt.'
        setError(msg)
        setLastPaymentError(msg)
        setPaying(false)
        setStatus(null)
        if (paymentTimerRef.current) { clearTimeout(paymentTimerRef.current); paymentTimerRef.current = null }
      })

      document.body.classList.add('razorpay-open')

      paymentTimerRef.current = setTimeout(() => {
        const lockToRelease = currentLockId || activeLockIdRef.current
        if (lockToRelease) {
          releaseStockLock(lockToRelease).catch(() => {})
          setActiveLockId(null)
          setLockExpiresAt(null)
          setLockSecondsLeft(0)
        }
        setError('Payment timed out. Your temporarily locked stock has been immediately released and made available to other users. Click "Place Order" to start a new payment attempt.')
        setLastPaymentError('Payment timed out')
        setPaying(false)
        setStatus(null)
        try { rzp.close() } catch (e) {}
        paymentTimerRef.current = null
      }, 3 * 60 * 1000)

      rzp.open()
    } catch (e) {
      const lockToRelease = activeLockIdRef.current
      if (lockToRelease) {
        releaseStockLock(lockToRelease).catch(() => {})
        setActiveLockId(null)
        setLockExpiresAt(null)
        setLockSecondsLeft(0)
      }
      if (e.message === 'COUPON_ALREADY_USED') {
        setCouponFeedback({ type: 'error', message: 'You have already used this coupon. Each coupon can only be used once per user.' })
      } else {
        setError(e.message)
      }
      setVehicleLoadingStage(null)
      setStatus(null)
      setPaying(false)
    }
  }

  if (cartIsEmpty) {
    return (
      <div style={{ minHeight: '80vh', display: 'grid', placeItems: 'center', background: '#fafbfc', fontFamily: accentFont, padding: isMobile ? 16 : 24 }}>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} style={{ textAlign: 'center', maxWidth: 460 }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🛒</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#0f172a', marginBottom: 10, letterSpacing: '-0.02em' }}>Your cart is empty</div>
          <p style={{ color: '#64748b', marginBottom: 20, fontSize: 14 }}>Add some products to proceed with checkout.</p>
          <button
            onClick={() => navigate('/dashboard/products')}
            style={{ background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 10, padding: '14px 24px', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
          >
            Browse products
          </button>
        </motion.div>
      </div>
    )
  }

  return (
    <div style={{ background: '#fafbfc', minHeight: '100vh', fontFamily: accentFont, paddingBottom: 48 }}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '18px 16px 0' : '24px 24px 0' }}>
        {/* Header with back button */}
        <div style={{ marginBottom: 32 }}>
          <button
            type="button"
            onClick={() => navigate('/dashboard/cart')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 12px',
              border: '1px solid #e5e7eb',
              background: '#fff',
              color: '#64748b',
              fontWeight: 500,
              fontSize: 14,
              cursor: 'pointer',
              borderRadius: 8,
              marginBottom: 20,
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.color = '#3b82f6' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#64748b' }}
          >
            <span style={{ fontSize: 16 }}>←</span>
            <span>Back to cart</span>
          </button>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'flex-start', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 12 : 0 }}>
            <div>
              <h1 style={{ margin: 0, fontSize: 32, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.03em' }}>Checkout</h1>
              <p style={{ margin: '8px 0 0', color: '#64748b', fontSize: 15 }}>Review your order details and complete payment.</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, color: '#15803d', fontSize: 13, fontWeight: 600, alignSelf: isMobile ? 'flex-start' : 'auto' }}>
              <span style={{ fontSize: 16 }}>🔒</span>
              <span>Secure SSL Encryption</span>
            </div>
          </div>
        </div>

        {/* Refund Notification Banner */}
        {refundInfo && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              background: '#fff',
              border: '2px solid #ef4444',
              borderRadius: 16,
              padding: 24,
              marginBottom: 24,
              boxShadow: '0 10px 30px rgba(239, 68, 68, 0.15)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>
                ⚠️
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#991b1b' }}>
                  Payment Received — Order Creation Failed & Auto-Refund Initiated
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: '#7f1d1d' }}>
                  Reason: Insufficient stock available. No stock was deducted.
                </p>
              </div>
            </div>

            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: 16, marginBottom: 16, fontSize: 14, color: '#991b1b', lineHeight: 1.6 }}>
              <strong>Your payment was successful, but the order could not be placed because the requested stock is no longer available. Your paid amount will be refunded.</strong> A formal payment receipt and refund case reference has been created and emailed to you.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, background: '#fafafa', border: '1px solid #f3f4f6', borderRadius: 12, padding: 16, fontSize: 13 }}>
              <div>
                <span style={{ color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Paid & Refund Amount</span>
                <span style={{ fontWeight: 800, color: '#111827', fontSize: 16 }}>₹{Number(refundInfo.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div>
                <span style={{ color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Razorpay Transaction ID</span>
                <span style={{ fontWeight: 700, color: '#004b93', fontFamily: 'monospace' }}>{refundInfo.razorpay_payment_id}</span>
              </div>
              <div>
                <span style={{ color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Razorpay Order ID</span>
                <span style={{ fontWeight: 700, color: '#4b5563', fontFamily: 'monospace' }}>{refundInfo.razorpay_order_id}</span>
              </div>
              <div>
                <span style={{ color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Refund ID</span>
                <span style={{ fontWeight: 700, color: '#166534', fontFamily: 'monospace' }}>{refundInfo.razorpay_refund_id || 'Pending Processing'}</span>
              </div>
              <div>
                <span style={{ color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Refund Status</span>
                <span style={{ display: 'inline-block', background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: 6, fontWeight: 800, fontSize: 12, textTransform: 'uppercase' }}>
                  {refundInfo.refund_status || 'Initiated'}
                </span>
              </div>
              <div>
                <span style={{ color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Case Reference ID</span>
                <span style={{ fontWeight: 700, color: '#4b5563', fontFamily: 'monospace' }}>{refundInfo.refund_record_id ? String(refundInfo.refund_record_id).slice(0, 8).toUpperCase() : 'REF-' + String(refundInfo.razorpay_payment_id).slice(-8)}</span>
              </div>
            </div>

            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setRefundInfo(null)}
                style={{ background: '#004b93', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
              >
                Dismiss & Update Quantities
              </button>
            </div>
          </motion.div>
        )}

        {/* 2-Minute Stock Lock Active Reservation Banner */}
        {Boolean(activeLockId && lockSecondsLeft > 0) && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              marginBottom: 20,
              padding: '14px 18px',
              background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
              border: '1.5px solid #f59e0b',
              borderRadius: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.12)',
              gap: 12
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 24 }}>⏱️</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: '#92400e', display: 'flex', alignItems: 'center', gap: 8 }}>
                  Inventory Reserved For You
                  <span style={{ fontSize: 11, fontWeight: 700, background: '#d97706', color: '#fff', padding: '2px 8px', borderRadius: 999 }}>
                    2-MIN HOLD
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#b45309', marginTop: 2 }}>
                  Your items are temporarily locked to prevent other buyers from claiming them. Complete payment before the timer expires.
                </div>
              </div>
            </div>
            <div style={{
              background: '#92400e',
              color: '#fff',
              fontWeight: 800,
              fontVariantNumeric: 'tabular-nums',
              fontSize: 15,
              padding: '6px 14px',
              borderRadius: 8,
              letterSpacing: '0.5px',
              flexShrink: 0
            }}>
              🔒 {Math.floor(lockSecondsLeft / 60)}:{String(lockSecondsLeft % 60).padStart(2, '0')}
            </div>
          </motion.div>
        )}

        {/* Error and Status Messages */}
        {(error || status || addrError) && !refundInfo && (
          <div ref={errorBannerRef} style={{ marginBottom: 20 }}>
            {error && (
              <div style={{ padding: '14px 16px', background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 12, color: '#991b1b', fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <span style={{ fontSize: 16, flexShrink: 0 }}>⛔</span>
                <span>{error}</span>
              </div>
            )}
            {addrError && !error && !isPickupOrder && (
              <div style={{ padding: '14px 16px', background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 12, color: '#991b1b', fontSize: 13, marginBottom: 12 }}>
                {addrError}
              </div>
            )}
            {status && (
              <div style={{ padding: '14px 16px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 12, color: '#1e40af', fontSize: 13 }}>
                {status}
              </div>
            )}
          </div>
        )}

        {/* Main Content: Two Column Layout */}
        <div style={{ display: 'grid', gridTemplateColumns: isTablet ? '1fr' : '1.85fr 1fr', gap: 24, alignItems: 'start' }}>
          
          {/* Left Column: Shipping, Shipping Method, Payment */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            
            {/* Shipping Information */}
            <motion.div ref={addressSectionRef} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 16, padding: isMobile ? 18 : 24, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'flex-start', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 10 : 0, marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 20 }}>{isPickupOrder ? '🏬' : '🚚'}</span>
                  <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>{isPickupOrder ? 'Pickup Information' : 'Shipping Information'}</h2>
                </div>
                <span style={{
                  padding: '5px 11px',
                  background: isPickupOrder ? '#fef3c7' : '#dcfce7',
                  color: isPickupOrder ? '#92400e' : '#166534',
                  fontSize: 11,
                  fontWeight: 700,
                  borderRadius: 6,
                  textTransform: 'uppercase',
                  letterSpacing: 0.5
                }}>
                  {isPickupOrder ? '● Pickup & Drive selected' : '● Auto-fetched from Profile'}
                </span>
              </div>

              {isPickupOrder ? (
                <div style={{
                  background: '#fff7ed',
                  borderRadius: 12,
                  padding: 18,
                  border: '1px solid #fed7aa',
                  display: 'grid',
                  gap: 10
                }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#9a3412' }}>No delivery address required for Pickup & Drive.</div>
                  <div style={{ fontSize: 13, color: '#7c2d12' }}>
                    Pickup availability: <strong>{pickupAvailabilityLabel}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: '#9a3412' }}>
                    Admin will assign the nearest warehouse after approval. You will receive full warehouse and timing details in notifications.
                  </div>
                </div>
              ) : loadingAddr ? (
                <div style={{ padding: 32, textAlign: 'center', color: '#6b7280', fontSize: 14 }}>Loading address...</div>
              ) : addrError ? (
                <div style={{ padding: 16, background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 12, color: '#991b1b', fontSize: 13 }}>
                  <div style={{ marginBottom: 10 }}>{addrError}</div>
                  <button
                    onClick={() => navigate('/dashboard/profile')}
                    style={{
                      padding: '10px 16px',
                      background: '#dc2626',
                      color: '#fff',
                      border: 0,
                      borderRadius: 8,
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Go to Profile
                  </button>
                </div>
              ) : (
                <div style={{ background: '#f8fafc', borderRadius: 12, padding: 18, display: 'grid', gap: 14 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: detailGridColumns, gap: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.6 }}>NAME</div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a' }}>{userProfile?.full_name || 'User'}</div>
                  </div>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: detailGridColumns, gap: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.6 }}>CONTACT NUMBER</div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a' }}>{userProfile?.phone ? `+91 ${userProfile.phone}` : '+91 00000 00000'}</div>
                  </div>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: detailGridColumns, gap: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.6 }}>DELIVERY ADDRESS</div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a', lineHeight: 1.6 }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                        <span>📍</span>
                        <span>{addr?.address_line}, {addr?.district}, {addr?.state}, {addr?.pincode}</span>
                      </div>
                      {!isPickupOrder && (
                        <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid #e5e7eb', background: '#fff' }}>
                          <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', gap: 12, alignItems: isMobile ? 'stretch' : 'center' }}>
                            <div>
                              <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 2 }}>Serviceability Check</div>
                              <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.4 }}>
                                {shippingMethod !== 'express'
                                  ? 'Serviceability check applies only to Express delivery.'
                                  : pincodeLoading
                                    ? 'Checking delivery availability for this pincode...'
                                    : pincodeInsight?.serviceable
                                      ? `Deliverable in ${pincodeInsight.district || addr?.district || 'your location'}, ${pincodeInsight.state || addr?.state || ''}`
                                      : pincodeInsight
                                        ? pincodeInsight.message || `Express delivery is not available in ${pincodeInsight.district || addr?.district || 'your location'}, ${pincodeInsight.state || addr?.state || ''}.`
                                        : 'No serviceability check yet.'}
                              </div>
                            </div>
                            <span style={{ padding: '5px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: (shippingMethod === 'express' && pincodeInsight?.serviceable) ? '#dcfce7' : '#fef3c7', color: (shippingMethod === 'express' && pincodeInsight?.serviceable) ? '#166534' : '#92400e', alignSelf: isMobile ? 'flex-start' : 'center', width: 'fit-content' }}>
                              {shippingMethod !== 'express' ? 'Express only' : pincodeLoading ? 'Checking' : pincodeInsight?.serviceable ? 'Live' : 'Preview'}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>

            {/* Shipping Method */}
            <motion.div ref={deliveryMethodRef} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.1 }}
              style={{
                background: '#fff',
                border: shippingMethod ? '1px solid #e2e8f0' : '2px dashed #f97316',
                borderRadius: 16,
                padding: isMobile ? 18 : 24,
                boxShadow: shippingMethod ? '0 1px 3px rgba(0,0,0,0.05)' : '0 4px 16px rgba(249,115,22,0.08)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 10,
                    background: shippingMethod ? '#e0f2fe' : '#fff7ed',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18
                  }}>📦</div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#0f172a' }}>Delivery Method</h2>
                    {!shippingMethod && <div style={{ fontSize: 11, color: '#f97316', fontWeight: 700, marginTop: 2 }}>⚠️ Please select a delivery method to continue</div>}
                  </div>
                </div>
                {shippingMethod && (
                  <span style={{ padding: '4px 10px', borderRadius: 20, background: '#f0fdf4', color: '#16a34a', fontSize: 11, fontWeight: 800, border: '1px solid #bbf7d0' }}>✓ Selected</span>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

                {/* Standard Delivery */}
                <button
                  type="button"
                  onClick={() => setShippingMethod('standard')}
                  style={{
                    padding: '16px 18px',
                    border: shippingMethod === 'standard' ? '2px solid #3b82f6' : '1.5px solid #e2e8f0',
                    borderRadius: 14,
                    display: 'flex',
                    flexDirection: isMobile ? 'column' : 'row',
                    justifyContent: 'space-between',
                    alignItems: isMobile ? 'flex-start' : 'center',
                    background: shippingMethod === 'standard' ? 'linear-gradient(135deg, #eff6ff, #dbeafe)' : '#f8fafc',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    textAlign: 'left',
                    gap: 12,
                    width: '100%'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1, width: '100%' }}>
                    <div style={{
                      width: 20, height: 20, borderRadius: '50%',
                      border: shippingMethod === 'standard' ? '6px solid #3b82f6' : '2px solid #cbd5e1',
                      background: '#fff', flexShrink: 0, transition: 'all 0.2s'
                    }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginBottom: 3 }}>📦 Standard Distribution</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Delivered in 3–5 business days</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#16a34a', textAlign: isMobile ? 'left' : 'right', paddingLeft: isMobile ? 34 : 0, flexShrink: 0 }}>Free</div>
                </button>

                {/* Express Delivery — always visible */}
                {(() => {
                  const isEligible = pincodeInsight?.serviceable === true
                  const isChecking = pincodeLoading

                  if (isChecking) {
                    return (
                      <div style={{
                        padding: '16px 18px',
                        border: '1.5px dashed #cbd5e1',
                        borderRadius: 14,
                        background: '#f8fafc',
                        color: '#64748b',
                        fontSize: 13,
                        textAlign: 'center'
                      }}>
                        ⏳ Verifying express delivery serviceability for your location...
                      </div>
                    )
                  }

                  if (isEligible) {
                    // Eligible — fully interactive card
                    return (
                      <button
                        type="button"
                        onClick={() => setShippingMethod('express')}
                        style={{
                          padding: '16px 18px',
                          border: shippingMethod === 'express' ? '2px solid #f97316' : '1.5px solid #e2e8f0',
                          borderRadius: 14,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          background: shippingMethod === 'express' ? 'linear-gradient(135deg, #fff7ed, #ffedd5)' : '#f8fafc',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          textAlign: 'left',
                          gap: 12,
                          flexDirection: 'column',
                          width: '100%'
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', width: '100%', gap: 10 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1, width: '100%' }}>
                            <div style={{
                              width: 20, height: 20, borderRadius: '50%',
                              border: shippingMethod === 'express' ? '6px solid #f97316' : '2px solid #cbd5e1',
                              background: '#fff', flexShrink: 0, transition: 'all 0.2s'
                            }} />
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                                <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>⚡ Express Delivery</span>
                                <span style={{ padding: '2px 7px', background: '#fef3c7', color: '#92400e', fontSize: 10, fontWeight: 800, borderRadius: 4 }}>FAST</span>
                              </div>
                              <div style={{ fontSize: 12, color: '#64748b' }}>Same-day if ordered before 12 PM</div>
                            </div>
                          </div>
                          <div style={{ fontSize: 15, fontWeight: 800, color: hasFreeExpressCredits ? '#16a34a' : '#0f172a', textAlign: isMobile ? 'left' : 'right', paddingLeft: isMobile ? 34 : 0, flexShrink: 0 }}>
                            {hasFreeExpressCredits ? 'FREE (Premium Waiver)' : '₹500'}
                          </div>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                          <div style={{
                            display: 'flex', alignItems: 'center', gap: 6, padding: '4px 9px',
                            borderRadius: 8, fontSize: 11, fontWeight: 700,
                            background: '#dcfce7', color: '#166534',
                            border: '1px solid #bbf7d0', width: 'fit-content'
                          }}>
                            ✅ Eligible — Your pincode is serviceable
                          </div>
                          {isPremium && (
                            <div style={{
                              display: 'flex', alignItems: 'center', gap: 6, padding: '4px 9px',
                              borderRadius: 8, fontSize: 11, fontWeight: 700,
                              background: hasFreeExpressCredits ? '#fff7ed' : '#fee2e2',
                              color: hasFreeExpressCredits ? '#c2410c' : '#991b1b',
                              border: `1px solid ${hasFreeExpressCredits ? '#fed7aa' : '#fecaca'}`,
                              width: 'fit-content'
                            }}>
                              {hasFreeExpressCredits 
                                ? `👑 ${remainingExpressCredits} of 5 free express shipments left this 4-month cycle`
                                : `⚠️ All 5 free shipments used this cycle — Express fee (₹500) applies`}
                            </div>
                          )}
                        </div>
                      </button>
                    )
                  }

                  // Not eligible — visually disabled card with informational message
                  return (
                    <div
                      style={{
                        padding: '16px 18px',
                        border: '1.5px solid #e2e8f0',
                        borderRadius: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                        background: '#f8fafc',
                        opacity: 0.75,
                        cursor: 'not-allowed',
                        textAlign: 'left'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1 }}>
                          <div style={{
                            width: 20, height: 20, borderRadius: '50%',
                            border: '2px solid #cbd5e1',
                            background: '#fff', flexShrink: 0
                          }} />
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                              <span style={{ fontSize: 14, fontWeight: 700, color: '#94a3b8' }}>⚡ Express Delivery</span>
                              <span style={{ padding: '2px 7px', background: '#f1f5f9', color: '#94a3b8', fontSize: 10, fontWeight: 800, borderRadius: 4 }}>FAST</span>
                            </div>
                            <div style={{ fontSize: 12, color: '#94a3b8' }}>Same-day if ordered before 12 PM</div>
                          </div>
                        </div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: '#94a3b8', textAlign: 'right', flexShrink: 0 }}>₹500</div>
                      </div>
                      {/* Unavailable message */}
                      <div style={{
                        padding: '10px 14px',
                        borderRadius: 10,
                        background: '#fff7ed',
                        border: '1px solid #fed7aa',
                        fontSize: 12,
                        color: '#92400e',
                        lineHeight: 1.5,
                        fontWeight: 500
                      }}>
                        🚚 Express Delivery is not yet available in your location. We're expanding our service coverage and will be available in your area soon. Please choose another available delivery option for now.
                      </div>
                    </div>
                  )
                })()}


                {/* Pickup & Drive */}
                <button
                  type="button"
                  onClick={() => setShippingMethod('pickup_drive')}
                  style={{
                    padding: '16px 18px',
                    border: shippingMethod === 'pickup_drive' ? '2px solid #a855f7' : '1.5px solid #e2e8f0',
                    borderRadius: 14,
                    display: 'flex',
                    flexDirection: isMobile ? 'column' : 'row',
                    justifyContent: 'space-between',
                    alignItems: isMobile ? 'flex-start' : 'center',
                    background: shippingMethod === 'pickup_drive' ? 'linear-gradient(135deg, #faf5ff, #f3e8ff)' : '#f8fafc',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    textAlign: 'left',
                    gap: 12,
                    width: '100%'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1, width: '100%' }}>
                    <div style={{
                      width: 20, height: 20, borderRadius: '50%',
                      border: shippingMethod === 'pickup_drive' ? '6px solid #a855f7' : '2px solid #cbd5e1',
                      background: '#fff', flexShrink: 0, transition: 'all 0.2s'
                    }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>🏬 Pickup &amp; Drive</span>
                        <span style={{ padding: '2px 7px', background: '#ecfdf5', color: '#065f46', fontSize: 10, fontWeight: 800, borderRadius: 4 }}>SELF-PICKUP</span>
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        {shippingMethod === 'pickup_drive'
                          ? `Pickup window: ${pickupAvailabilityLabel}`
                          : 'Collect from nearest warehouse after admin approval'}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#16a34a', textAlign: isMobile ? 'left' : 'right', paddingLeft: isMobile ? 34 : 0, flexShrink: 0 }}>Free</div>
                </button>

              </div>
            </motion.div>
            {/* Payment Method */}
            <motion.div ref={paymentMethodRef} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.2 }}
              style={{
                background: '#fff',
                border: paymentMethod ? '1px solid #e2e8f0' : '2px dashed #f97316',
                borderRadius: 16,
                padding: isMobile ? 18 : 24,
                boxShadow: paymentMethod ? '0 1px 3px rgba(0,0,0,0.05)' : '0 4px 16px rgba(249,115,22,0.08)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 10,
                    background: paymentMethod ? '#f0fdf4' : '#fff7ed',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18
                  }}>💳</div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#0f172a' }}>Payment Method</h2>
                    {!paymentMethod && <div style={{ fontSize: 11, color: '#f97316', fontWeight: 700, marginTop: 2 }}>⚠️ Please select a payment method to continue</div>}
                  </div>
                </div>
                {paymentMethod && (
                  <span style={{ padding: '4px 10px', borderRadius: 20, background: '#f0fdf4', color: '#16a34a', fontSize: 11, fontWeight: 800, border: '1px solid #bbf7d0' }}>✓ Selected</span>
                )}
              </div>

                 <style>{`
                .pay-card { transition: box-shadow 0.2s ease, border-color 0.2s ease, background 0.2s ease; }
                .pay-card:hover { box-shadow: 0 4px 16px rgba(0,0,0,0.07); }
                .cod-ack-enter { animation: fadeSlideDown 0.22s ease; }
                @keyframes fadeSlideDown { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
                #cod_ack { accent-color: #16a34a; width: 16px; height: 16px; cursor: pointer; flex-shrink: 0; margin-top: 1px; }
              `}</style>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>

                {/* ── COD Card ── */}
                <div style={{
                  border: paymentMethod === 'cod' ? '2px solid #16a34a' : '1.5px solid #e2e8f0',
                  borderRadius: 16,
                  overflow: 'hidden',
                  background: paymentMethod === 'cod' ? 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)' : '#fff',
                  transition: 'all 0.22s ease',
                  boxShadow: paymentMethod === 'cod' ? '0 4px 20px rgba(22,163,74,0.12)' : '0 1px 4px rgba(0,0,0,0.04)'
                }}>
                  <button
                    type="button"
                    className="pay-card"
                    onClick={() => setPaymentMethod('cod')}
                    style={{
                      padding: '16px 20px',
                      display: 'flex',
                      flexDirection: isMobile ? 'column' : 'row',
                      alignItems: isMobile ? 'flex-start' : 'center',
                      gap: 14,
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%' }}>
                      {/* Radio dot */}
                      <div style={{
                        width: 22, height: 22, borderRadius: '50%',
                        border: paymentMethod === 'cod' ? '7px solid #16a34a' : '2px solid #cbd5e1',
                        background: '#fff', flexShrink: 0,
                        boxShadow: paymentMethod === 'cod' ? '0 0 0 3px rgba(22,163,74,0.15)' : 'none',
                        transition: 'all 0.2s'
                      }} />

                      {/* Icon badge */}
                      <div style={{
                        width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                        background: paymentMethod === 'cod' ? '#bbf7d0' : '#f1f5f9',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 20, transition: 'background 0.2s'
                      }}>💵</div>

                      {/* Label */}
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Cash on Delivery</span>
                          <span style={{
                            padding: '2px 8px', borderRadius: 6,
                            background: paymentMethod === 'cod' ? '#16a34a' : '#e2e8f0',
                            color: paymentMethod === 'cod' ? '#fff' : '#64748b',
                            fontSize: 10, fontWeight: 800, letterSpacing: 0.5,
                            transition: 'all 0.2s'
                          }}>COD</span>
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Pay in cash when your order arrives at your door</div>
                      </div>
                    </div>

                    {/* Badge */}
                    <div style={{
                      display: 'flex', flexDirection: 'column', alignItems: isMobile ? 'flex-start' : 'flex-end', gap: 4, paddingLeft: isMobile ? 92 : 0, width: isMobile ? '100%' : 'auto'
                    }}>
                      <span style={{
                        padding: '4px 10px', borderRadius: 8,
                        background: '#dcfce7', color: '#166534',
                        fontSize: 11, fontWeight: 700,
                        border: '1px solid #bbf7d0'
                      }}>No prepayment</span>
                    </div>
                  </button>

                  {/* COD Acknowledgment — inline, animated */}
                  {paymentMethod === 'cod' && (
                    <div className="cod-ack-enter" style={{
                      margin: '0 16px 16px 16px',
                      padding: '14px 16px',
                      borderRadius: 12,
                      background: '#fffbeb',
                      border: '1.5px solid #fde68a',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10
                    }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        <span style={{ fontSize: 18, flexShrink: 0, marginTop: 1 }}>⚠️</span>
                        <div style={{ fontSize: 13, color: '#78350f', fontWeight: 600, lineHeight: 1.5 }}>
                          Important — COD Policy
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: '#92400e', lineHeight: 1.6, paddingLeft: 28 }}>
                        By placing a COD order, you agree that failure to pay at the time of delivery will result in your account being permanently blocked. You will not be able to register a new account using the same details.
                      </div>
                      <label htmlFor="cod_ack" style={{
                        display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer',
                        paddingLeft: 28
                      }}>
                        <input
                          id="cod_ack"
                          type="checkbox"
                          checked={codAcknowledged}
                          onChange={(e) => setCodAcknowledged(e.target.checked)}
                        />
                        <span style={{ fontSize: 12, color: '#78350f', fontWeight: 600, lineHeight: 1.5 }}>
                          I have read and agree to the COD policy stated above.
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                <div style={{
                  border: paymentMethod === 'online' ? '2px solid #3b82f6' : '1.5px solid #e2e8f0',
                  borderRadius: 16,
                  overflow: 'hidden',
                  background: paymentMethod === 'online' ? 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)' : '#fff',
                  transition: 'all 0.22s ease',
                  boxShadow: paymentMethod === 'online' ? '0 4px 20px rgba(59,130,246,0.12)' : '0 1px 4px rgba(0,0,0,0.04)'
                }}>
                  <button
                    type="button"
                    className="pay-card"
                    onClick={() => {
                      setPaymentMethod('online')
                      if (!onlineProvider) setOnlineProvider('razorpay')
                    }}
                    style={{
                      padding: '16px 20px',
                      display: 'flex',
                      flexDirection: isMobile ? 'column' : 'row',
                      alignItems: isMobile ? 'flex-start' : 'center',
                      gap: 14,
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%' }}>
                      {/* Radio dot */}
                      <div style={{
                        width: 22, height: 22, borderRadius: '50%',
                        border: paymentMethod === 'online' ? '7px solid #3b82f6' : '2px solid #cbd5e1',
                        background: '#fff', flexShrink: 0,
                        boxShadow: paymentMethod === 'online' ? '0 0 0 3px rgba(59,130,246,0.15)' : 'none',
                        transition: 'all 0.2s'
                      }} />

                      {/* Icon badge */}
                      <div style={{
                        width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                        background: paymentMethod === 'online' ? '#bfdbfe' : '#f1f5f9',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 20, transition: 'background 0.2s'
                      }}>🌐</div>

                      {/* Label */}
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Online Payment</span>
                          <span style={{
                            padding: '2px 8px', borderRadius: 6,
                            background: paymentMethod === 'online' ? '#3b82f6' : '#e2e8f0',
                            color: paymentMethod === 'online' ? '#fff' : '#64748b',
                            fontSize: 10, fontWeight: 800, letterSpacing: 0.5,
                            transition: 'all 0.2s'
                          }}>ONLINE</span>
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Pay securely via UPI, NetBanking, Cards or Wallets</div>
                      </div>
                    </div>

                    <div style={{
                      display: 'flex', flexDirection: isMobile ? 'row' : 'column', alignItems: 'center', gap: 6, paddingLeft: isMobile ? 92 : 0, width: isMobile ? '100%' : 'auto'
                    }}>
                      <div style={{
                        width: 32, height: 32, borderRadius: 8, fontSize: 16,
                        background: paymentMethod === 'online' ? '#dbeafe' : '#f1f5f9',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'background 0.2s'
                      }}>🔒</div>
                      <span style={{ fontSize: 9, color: '#64748b', fontWeight: 700 }}>Secure</span>
                    </div>
                  </button>

                  {/* Online payment provider badge */}
                  {paymentMethod === 'online' && (
                    <div style={{
                      margin: '0 16px 16px 16px',
                      padding: '16px',
                      borderRadius: 12,
                      background: '#fff',
                      border: '1.5px solid #dbeafe',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12
                    }}>
                      <div style={{ fontSize: 22 }}>💳</div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>Razorpay Online Checkout</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>Supports UPI, Credit/Debit Cards, NetBanking & Wallets</div>
                      </div>
                    </div>
                  )}
                </div>

              </div>
            </motion.div>
          </div>

          {/* Right Column: Order Summary */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.15 }} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 16, padding: isMobile ? 12 : 20, position: isTablet ? 'static' : 'sticky', top: 24, boxShadow: '0 1px 3px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', gap: isMobile ? 6 : 8, flexDirection: isMobile ? 'column' : 'row', marginBottom: 8 }}>
              <h2 style={{ margin: 0, fontSize: isMobile ? 16 : 17, fontWeight: 700, color: '#0f172a' }}>Order Summary</h2>
              <div style={{ fontSize: 12, color: '#6b7280' }}>Est. Delivery: <strong style={{ color: '#0f172a' }}>{estimatedDeliveryLabel}</strong></div>
            </div>

            {/* Scrollable content: products, pricing, offers */}
            <style>{`
              .copilot-order-summary-scroll::-webkit-scrollbar { width: 10px; }
              .copilot-order-summary-scroll::-webkit-scrollbar-track { background: transparent; }
              .copilot-order-summary-scroll::-webkit-scrollbar-thumb { background-color: rgba(15,23,42,0.12); border-radius: 8px; border: 2px solid transparent; background-clip: padding-box; }
              .copilot-order-summary-scroll { -webkit-overflow-scrolling: touch; scroll-behavior: smooth; }
              .copilot-scroll-fade { position: absolute; left: 0; right: 0; height: 28px; pointer-events: none }
              .copilot-scroll-top-fade { top: 0; background: linear-gradient(180deg, rgba(255,255,255,0.95), rgba(255,255,255,0)); }
              .copilot-scroll-bottom-fade { bottom: 0; background: linear-gradient(0deg, rgba(255,255,255,0.95), rgba(255,255,255,0)); }
            `}</style>
            <div style={{ position: 'relative' }}>
              <div ref={summaryScrollRef} className="copilot-order-summary-scroll" onScroll={() => {
                const el = summaryScrollRef
                if (!el || !el.current) return
                const s = el.current
                const max = s.scrollHeight - s.clientHeight
                const pct = max > 0 ? Math.round((s.scrollTop / max) * 100) : 0
                setSummaryScrollProgress(pct)
              }} style={{ overflowY: 'auto', paddingRight: 12, maxHeight: isMobile ? '38vh' : isTablet ? '56vh' : '68vh' }}>
            {autoOffer && autoDiscount > 0 && (
              <div style={{
                marginBottom: 10,
                padding: '10px 12px',
                borderRadius: 10,
                border: autoOffer.isPremiumOnly ? '1px solid #fde68a' : '1px solid #bbf7d0',
                background: autoOffer.isPremiumOnly ? '#fffbeb' : '#f0fdf4',
                display: 'flex',
                flexDirection: 'column',
                gap: 4
              }}>
                <div style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: autoOffer.isPremiumOnly ? '#b45309' : '#166534',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}>
                  {autoOffer.isPremiumOnly ? '👑 Automatic Premium Offer Applied' : 'Automatic offer applied'}
                </div>
                <div style={{ fontSize: 13, color: autoOffer.isPremiumOnly ? '#78350f' : '#14532d' }}>
                  <strong>{autoOffer.title || autoOffer.message || 'Best Offer'}</strong> • Savings ₹{Number(autoDiscount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
            )}
            {offerLoadError && !autoOffer && (
              <div style={{ marginBottom: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid #fecaca', background: '#fef2f2', color: '#991b1b', fontSize: 12 }}>
                Offer loading issue: {offerLoadError}
              </div>
            )}

            {/* Product List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 20 }}>
              {resolvedItems.map(({ product, qty, slab }) => {
                const price = Number(product.price);
                let totalBefore = price * qty;
                let discount = 0;
                let totalAfter = totalBefore;
                let slabInfo = null;
                let priceDisplay = <span style={{ fontWeight: 700, color: '#0f172a' }}>₹{totalBefore.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>;
                if (slab && qty >= slab.min_quantity) {
                  discount = calculateSlabDiscountAmount({ price, quantity: qty, slab })
                  totalAfter = totalBefore - discount;
                  priceDisplay = (
                    <span>
                      <span style={{ textDecoration: 'line-through', color: '#b91c1c', marginRight: 6 }}>₹{totalBefore.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>₹{totalAfter.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                    </span>
                  );
                  slabInfo = (
                    <div style={{ fontSize: 12, color: '#1976d2', marginTop: 2 }}>
                      <b>Slab Applied:</b> {formatSlabRuleText(slab)}<br />
                      <span>Unit Price: ₹{price.toLocaleString()} | Total Before: ₹{totalBefore.toLocaleString()} | <b>Discount: ₹{discount.toLocaleString()}</b> | <b>Total After: ₹{totalAfter.toLocaleString()}</b></span>
                    </div>
                  );
                }
                return (
                  <div key={product.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'flex-start', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 8 : 12 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <div style={{ width: 20, height: 20, background: '#f3f4f6', borderRadius: 4, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, color: '#6b7280' }}>{product.name.charAt(0)}</div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a' }}>
                          {product.name} {product.mrp && <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>(MRP: ₹{product.mrp}/piece)</span>}
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', marginLeft: 28 }}>Qty: {qty}</div>
                      {typeof product.stock === 'number' && qty > product.stock && (
                        <div style={{ marginLeft: 28, marginTop: 6, fontSize: 12, color: '#991b1b' }}>Only {product.stock} left in stock — please reduce quantity</div>
                      )}
                      {slabInfo}
                    </div>
                    <div style={{ fontSize: 14 }}>{priceDisplay}</div>
                  </div>
                );
              })}
            </div>

            {/* Coupon Code Section */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 }}>COUPON CODE</div>
              <div style={{ display: 'flex', gap: 8, flexDirection: isMobile ? 'column' : 'row' }}>
                <input
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value)}
                  placeholder="Enter code"
                  style={{ flex: 1, padding: '10px 12px', borderRadius: 8, border: '1px solid #d1d5db', outline: 'none', fontSize: 13, fontWeight: 500, textTransform: 'uppercase' }}
                  onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                  onBlur={(e) => e.target.style.borderColor = '#d1d5db'}
                />
                <button
                  type="button"
                  onClick={applyCouponCode}
                  disabled={applying || !coupon.trim()}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 8,
                    border: 'none',
                    background: applying ? '#9ca3af' : '#0f172a',
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: applying ? 'not-allowed' : 'pointer'
                  }}
                >
                  {applying ? 'Applying...' : 'Apply'}
                </button>
              </div>
              {couponFeedback && (
                <div style={{
                  marginTop: 8,
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: couponFeedback.type === 'error' ? '#fef2f2' : '#f0fdf4',
                  border: couponFeedback.type === 'error' ? '1px solid #fecaca' : '1px solid #bbf7d0',
                  color: couponFeedback.type === 'error' ? '#991b1b' : '#166534',
                  fontSize: 11
                }}>
                  {couponFeedback.message}
                </div>
              )}
            </div>

            {/* Price Breakdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 20, borderTop: '1px solid #e5e7eb' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#64748b' }}>
                <span>Subtotal</span>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>

              {/* Slab Discount (if applicable) */}
              {slabDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#1976d2', fontWeight: 600 }}>
                  <span>Slab Discount</span>
                  <span>-₹{slabDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              )}

              {/* Offer Discount (if applicable) */}
              {appliedOfferDiscount > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#059669' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontWeight: 600 }}>Offer Discount</span>
                      <span style={{ fontSize: 11, color: '#6b7280' }}>{autoOffer?.title || autoOffer?.message || state.offer?.title || state.offer?.message || 'Applied offer'}</span>
                    </div>
                    <span style={{ fontWeight: 600 }}>- ₹{appliedOfferDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                </div>
              )}

              {/* Coupon Discount (if applicable) */}
              {couponDiscount > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#7c3aed' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontWeight: 600 }}>Coupon Discount</span>
                      <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>{couponDetails?.code || coupon}</span>
                    </div>
                    <span style={{ fontWeight: 600 }}>- ₹{couponDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                </div>
              )}

              {/* Total discount summary (always show if any discount) */}
              {(slabDiscount > 0 || appliedOfferDiscount > 0 || couponDiscount > 0) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#16a34a', background: '#f0fdf4', padding: '8px 10px', borderRadius: 6, border: '1px solid #bbf7d0' }}>
                  <span style={{ fontWeight: 700 }}>Total Savings</span>
                  <span style={{ fontWeight: 700 }}>- ₹{(slabDiscount + appliedOfferDiscount + couponDiscount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#0f172a', paddingTop: 8, borderTop: '1px dashed #e5e7eb' }}>
                <span style={{ fontWeight: 600 }}>Subtotal after discount</span>
                <span style={{ fontWeight: 700 }}>₹{subtotalAfterDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#64748b' }}>
                <span>Shipping</span>
                <span style={{ fontWeight: 600, color: (shippingMethod === 'express' && hasFreeExpressCredits) ? '#16a34a' : '#0f172a' }}>
                  {(shippingMethod === 'express' && hasFreeExpressCredits) 
                    ? `FREE (Premium Waiver — ${remainingExpressCredits} left)` 
                    : (shippingMethod === 'express' && isPremium && !hasFreeExpressCredits)
                    ? `₹500.00 (Express limit reached)`
                    : `₹${shippingFee.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#64748b' }}>
                <span>GST (5%)</span>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>₹{gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              <div style={{ fontSize: 11, color: '#9ca3af', fontStyle: 'italic', marginTop: -8, paddingLeft: 0 }}>* GST applied on products only, not on shipping</div>

              {/* Wallet section */}
              {walletBalance > 0 && (
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: '700', color: '#166534' }}>💰 Wallet Balance</div>
                      <div style={{ fontSize: '11px', color: '#4ade80' }}>Available: ₹{walletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#166534' }}>
                      <input
                        type="checkbox"
                        checked={useWallet}
                        onChange={e => {
                          setUseWallet(e.target.checked)
                          if (e.target.checked) setWalletAmountToUse(Math.min(walletBalance, totalPayable))
                          else setWalletAmountToUse(0)
                        }}
                        style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                      />
                      Use Wallet
                    </label>
                  </div>
                  {useWallet && (
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={Math.min(walletBalance, totalPayable)}
                        value={walletAmountToUse}
                        onChange={e => setWalletAmountToUse(Math.min(parseFloat(e.target.value || 0), walletBalance, totalPayable))}
                        style={{ flex: 1, padding: '6px 10px', borderRadius: '6px', border: '1.5px solid #86efac', fontSize: '13px', background: '#fff', outline: 'none' }}
                      />
                      <button
                        type="button"
                        onClick={() => setWalletAmountToUse(Math.min(walletBalance, totalPayable))}
                        style={{ padding: '6px 10px', borderRadius: '6px', background: '#16a34a', color: '#fff', border: 'none', fontSize: '11px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        Use Max
                      </button>
                    </div>
                  )}
                  {walletDeduction > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '700', color: '#15803d' }}>
                      <span>Wallet Deduction</span>
                      <span>−₹{walletDeduction.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 700, color: '#0f172a', paddingTop: 12, borderTop: '1px solid #e5e7eb', marginTop: 4 }}>
                <span>Total Payable</span>
                <span style={{ fontSize: 18, color: '#3b82f6' }}>₹{totalAfterWallet.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              {walletDeduction > 0 && (
                <div style={{ fontSize: '11px', color: '#6b7280', textAlign: 'right', marginTop: '-6px' }}>
                  (₹{walletDeduction.toFixed(2)} from wallet + ₹{totalAfterWallet.toFixed(2)} to pay)
                </div>
              )}
            </div>

              </div>

              <div className="copilot-scroll-fade copilot-scroll-top-fade" aria-hidden />
              <div className="copilot-scroll-fade copilot-scroll-bottom-fade" aria-hidden />

              <div style={{ marginTop: 8 }}>
                <div style={{ height: 6, background: '#e6eef9', borderRadius: 6, overflow: 'hidden' }}>
                  <div style={{ width: `${summaryScrollProgress}%`, height: 6, background: '#3b82f6', transition: 'width 160ms linear' }} />
                </div>
                {summaryScrollProgress > 5 && (
                  <button onClick={() => { if (summaryScrollRef?.current) summaryScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' }) }} style={{ marginTop: 8, padding: '6px 10px', fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb', background: '#fff', cursor: 'pointer' }}>Scroll to top</button>
                )}
              </div>

            </div>

            {/* Place Order Button */}
            {(!shippingMethod || !paymentMethod) && (
              <div style={{ marginTop: 16, padding: '10px 14px', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10, fontSize: 12, color: '#92400e', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>⚠️</span>
                <span>
                  {!shippingMethod && !paymentMethod ? 'Please select a delivery method and payment method to continue.' : !shippingMethod ? 'Please select a delivery method.' : 'Please select a payment method.'}
                </span>
              </div>
            )}
            <motion.button
              type="button"
              onClick={payAndPlaceOrder}
              disabled={paying || !shippingMethod || !paymentMethod}
              whileHover={!(paying || !shippingMethod || !paymentMethod) ? { scale: 1.015, translateY: -2 } : {}}
              whileTap={!(paying || !shippingMethod || !paymentMethod) ? { scale: 0.98 } : {}}
              style={{
                width: '100%',
                border: (!shippingMethod || !paymentMethod)
                  ? '1.5px solid #cbd5e1'
                  : '1.5px solid #fed7aa',
                borderRadius: 14,
                padding: paying ? '10px 16px' : '14px 18px',
                minHeight: 56,
                background: (!shippingMethod || !paymentMethod)
                  ? '#cbd5e1'
                  : totalAfterWallet <= 0 && walletDeduction > 0
                  ? 'linear-gradient(135deg, #16a34a, #15803d)'
                  : 'linear-gradient(135deg, #ff671f, #ea580c)',
                color: '#fff',
                cursor: (paying || !shippingMethod || !paymentMethod) ? 'not-allowed' : 'pointer',
                marginTop: (!shippingMethod || !paymentMethod) ? 10 : 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                boxShadow: (!shippingMethod || !paymentMethod)
                  ? 'none'
                  : totalAfterWallet <= 0 && walletDeduction > 0
                  ? '0 8px 24px rgba(22, 163, 74, 0.35)'
                  : '0 8px 24px rgba(234, 88, 12, 0.38)',
                transition: 'all 0.25s ease',
              }}
            >
              {paying ? (
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  {/* Moving Delivery Truck Track Across the Button */}
                  <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' }}>
                    <span style={{ fontSize: 16 }}>🏭</span>
                    <div style={{ flex: 1, position: 'relative', height: 24, overflow: 'hidden', margin: '0 10px', display: 'flex', alignItems: 'center' }}>
                      <div style={{ position: 'absolute', width: '100%', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 11, fontWeight: 900, letterSpacing: 2 }}>
                        — — — — — ➔
                      </div>
                      <motion.div
                        animate={{ x: [0, 160] }}
                        transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                        style={{ position: 'absolute', left: 0, display: 'flex', alignItems: 'center' }}
                      >
                        <motion.div
                          animate={{ y: [-1.5, 1.5, -1.5] }}
                          transition={{ repeat: Infinity, duration: 0.25, ease: 'linear' }}
                          style={{ display: 'flex', alignItems: 'center', gap: 2 }}
                        >
                          <span style={{ fontSize: 11, opacity: 0.85 }}>💨</span>
                          <span style={{ fontSize: 18 }}>🚚</span>
                        </motion.div>
                      </motion.div>
                    </div>
                    <span style={{ fontSize: 16 }}>🏪</span>
                  </div>

                  {/* Live Status Row */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#86efac', display: 'inline-block', boxShadow: '0 0 6px #86efac' }} />
                    <span style={{ fontSize: 11.5, fontWeight: 800, color: '#ffffff', letterSpacing: 0.2 }}>
                      {vehicleLoadingMessage || 'Checking your order & warehouse stock...'}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(255,255,255,0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17 }}>
                    {totalAfterWallet <= 0 && walletDeduction > 0 ? '💼' : paymentMethod === 'cod' ? '🚚' : '🔒'}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <span style={{ fontWeight: 900, fontSize: 16, letterSpacing: 0.3 }}>Place Order</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.92)', marginTop: 2 }}>
                      {(!shippingMethod || !paymentMethod)
                        ? 'Complete selections above'
                        : totalAfterWallet <= 0 && walletDeduction > 0
                        ? '100% Wallet Deducted'
                        : paymentMethod === 'cod'
                        ? 'Cash on Delivery • Pay at Doorstep'
                        : 'Prepaid • 2-Min Stock Lock Secured'}
                    </span>
                  </div>
                  <div style={{ width: 30, height: 30, borderRadius: 15, background: 'rgba(255,255,255,0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 900 }}>
                    →
                  </div>
                </>
              )}
            </motion.button>

            {/* Terms Text */}
            <div style={{ marginTop: 16, textAlign: 'center', fontSize: 11, color: '#9ca3af' }}>
              By placing this order, you agree to our <a href="#" style={{ color: '#ea580c', textDecoration: 'none' }}>Terms of Service</a>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  )
}
