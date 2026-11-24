import { supabase } from '../lib/supabaseClient'
import { AUTHENTIC_DATABASE_PRODUCTS } from '../data/productImages'

const apiCache = {}
const inFlightRequests = new Map()

export function getCachedDataSync(key, maxAgeMs = 15000) {
  const cached = apiCache[key]
  if (cached && Date.now() - cached.timestamp < maxAgeMs) {
    return cached.data
  }
  return null
}

export function getAnyCachedData(key) {
  return apiCache[key]?.data || null
}

export function setCachedData(key, data) {
  apiCache[key] = {
    data,
    timestamp: Date.now()
  }
}

export function clearApiCache(keyPrefix = '') {
  if (!keyPrefix) {
    for (const key in apiCache) {
      delete apiCache[key]
    }
  } else {
    for (const key in apiCache) {
      if (key.startsWith(keyPrefix)) {
        delete apiCache[key]
      }
    }
  }
}

// In-flight deduplication helper to merge simultaneous requests into 1 promise
export function dedupeRequest(key, requestFn) {
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key)
  }
  const promise = (async () => {
    try {
      return await requestFn()
    } finally {
      inFlightRequests.delete(key)
    }
  })()
  inFlightRequests.set(key, promise)
  return promise
}

// Fetch all product slabs in a single round-trip and populate individual caches
export async function fetchAllSlabs(options = {}) {
  const { forceRefresh = false } = options
  const cacheKey = 'all_slabs'
  if (!forceRefresh) {
    const cached = getCachedDataSync(cacheKey, 60000)
    if (cached) return cached
  }

  return dedupeRequest(cacheKey, async () => {
    let slabs = []
    try {
      const res = await fetch(apiUrl('/api/slabs'))
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data)) {
          slabs = data
        }
      }
    } catch (err) {
      console.warn('fetchAllSlabs API error, attempting Supabase fallback:', err)
    }

    if (slabs.length === 0 && supabase) {
      try {
        const { data: supaSlabs, error: supaErr } = await supabase
          .from('product_slabs')
          .select('*')
          .order('min_quantity', { ascending: true })

        if (!supaErr && Array.isArray(supaSlabs)) {
          slabs = supaSlabs
        }
      } catch (sErr) {
        console.warn('Supabase bulk slabs fallback error:', sErr)
      }
    }

    // Cache the master slabs list
    setCachedData(cacheKey, slabs)

    // Decompose into individual product caches for 0ms lookup
    const grouped = {}
    for (const slab of slabs) {
      if (!grouped[slab.product_id]) grouped[slab.product_id] = []
      grouped[slab.product_id].push(slab)
    }
    for (const [productId, pSlabs] of Object.entries(grouped)) {
      setCachedData(`slabs_${productId}`, pSlabs)
    }

    return slabs
  })
}

// Fetch slabs for a specific product with instant cache & deduplication
export async function fetchProductSlabs(productId) {
  if (!productId) return [];
  const cacheKey = `slabs_${productId}`
  const cached = getCachedDataSync(cacheKey, 60000)
  if (cached) return cached

  // Check if master all_slabs cache exists; if so, extract in 0ms
  const allSlabs = getCachedDataSync('all_slabs', 60000)
  if (Array.isArray(allSlabs)) {
    const pSlabs = allSlabs.filter(s => s.product_id === productId)
    setCachedData(cacheKey, pSlabs)
    return pSlabs
  }

  return dedupeRequest(cacheKey, async () => {
    try {
      const res = await fetch(apiUrl(`/api/products/${productId}/slabs`));
      if (res.ok) {
        const data = await res.json();
        setCachedData(cacheKey, data)
        return Array.isArray(data) ? data : [];
      }
    } catch (err) {
      console.warn('fetchProductSlabs API error, attempting Supabase fallback:', err)
    }

    if (supabase) {
      try {
        const { data: supaSlabs, error: supaErr } = await supabase
          .from('product_slabs')
          .select('*')
          .eq('product_id', productId)

        if (!supaErr && Array.isArray(supaSlabs)) {
          setCachedData(cacheKey, supaSlabs)
          return supaSlabs
        }
      } catch (sErr) {
        console.warn('Supabase slabs fallback error:', sErr)
      }
    }

    return [];
  })
}

export async function fetchUsers() {
  const token = localStorage.getItem('manager_token');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['x-manager-token'] = token;
  const url = token ? apiUrl('/api/manager/users') : apiUrl('/api/admin/users');
  try {
    const res = await fetch(url, { headers });
    if (res.ok) return res.json();
  } catch (err) {
    console.warn('fetchUsers API error, attempting Supabase fallback:', err)
  }
  if (supabase) {
    try {
      const { data, error } = await supabase.from('profiles').select('*')
      if (!error && Array.isArray(data)) return data
    } catch (_) {}
  }
  return [];
}

export const rawBase = (import.meta.env.VITE_API_BASE || '').trim();
export const API_BASE = rawBase 
  ? rawBase.replace(/\/$/, '') 
  : (import.meta.env.PROD 
      ? (typeof window !== 'undefined' && window.location?.hostname?.includes('vercel.app')
          ? 'https://pepsico-backend.vercel.app'
          : '') 
      : `${window.location.protocol}//${window.location.hostname}:5001`);

export function apiUrl(path) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  // In development on Vite dev server (port 5173), prefer relative /api path to utilize Vite's proxy.
  // This completely avoids cross-origin CORS preflight overhead and socket connection dropouts.
  if (typeof window !== 'undefined' && window.location && window.location.port === '5173' && cleanPath.startsWith('/api/')) {
    return cleanPath;
  }
  return `${API_BASE}${cleanPath}`;
}

export async function fetchProducts(options = {}) {
  const { managerMode = false, forceRefresh = false } = options
  const cacheKey = managerMode ? 'products_manager' : 'products'
  if (!forceRefresh) {
    const cached = getCachedDataSync(cacheKey)
    if (cached && Array.isArray(cached) && cached.length > 0) return cached
  }

  const dedupeKey = `fetch_${cacheKey}`
  return dedupeRequest(dedupeKey, async () => {
    const token = localStorage.getItem('manager_token')
    const headers = { 'Content-Type': 'application/json' }

    // User dashboard must always use public products endpoint.
    let url = apiUrl('/api/products')

    if (managerMode && token) {
      headers['x-manager-token'] = token
      url = apiUrl('/api/manager/products')
    }

    let lastError = null

    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 8000)
      const res = await fetch(url, { headers, signal: controller.signal })
      clearTimeout(timeoutId)
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data) && data.length > 0) {
          setCachedData(cacheKey, data)
          return data
        }
      }
    } catch (err) {
      lastError = err
      console.warn('fetchProducts API call failed, attempting Supabase fallback:', err)
    }

    // Gracefully fall back to direct Supabase query
    if (supabase) {
      try {
        const { data: supaData, error: supaErr } = await supabase
          .from('products')
          .select('*')
          .order('name', { ascending: true })

        if (!supaErr && Array.isArray(supaData) && supaData.length > 0) {
          setCachedData(cacheKey, supaData)
          return supaData
        }
        if (supaErr) lastError = supaErr
      } catch (sErr) {
        lastError = sErr
        console.warn('Supabase products fallback error:', sErr)
      }
    }

    // Final fallback to Authentic Database Products if defined
    if (Array.isArray(AUTHENTIC_DATABASE_PRODUCTS) && AUTHENTIC_DATABASE_PRODUCTS.length > 0) {
      setCachedData(cacheKey, AUTHENTIC_DATABASE_PRODUCTS)
      return AUTHENTIC_DATABASE_PRODUCTS
    }

    throw (lastError || new Error('Unable to retrieve products from server or database.'))
  })
}

export async function fetchActiveBestSellers() {
  try {
    const res = await fetch(apiUrl('/api/bestsellers'))
    if (res.ok) {
      return await res.json()
    }
  } catch (err) {
    console.warn('fetchActiveBestSellers failed:', err)
  }
  return {}
}

export async function fetchPublicStats() {
  const cacheKey = 'public_stats'
  const cached = getCachedDataSync(cacheKey, 60000)
  if (cached) return cached

  return dedupeRequest(cacheKey, async () => {
    try {
      const res = await fetch(apiUrl('/api/public/stats'))
      if (res.ok) {
        const data = await res.json()
        if (data && data.success) {
          setCachedData(cacheKey, data)
          return data
        }
      }
    } catch (err) {
      console.warn('fetchPublicStats API error:', err)
    }
    return null
  })
}

export async function createOrder(payload) {
  const { shipping_method, shippingMethod, ...rest } = payload || {}
  const normalizedShippingMethod = shipping_method || shippingMethod || null
  const res = await fetch(apiUrl('/api/orders'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...rest, shipping_method: normalizedShippingMethod })
  })
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({ error: 'Failed to create order' }))
    throw new Error(errorData.error || 'Failed to create order')
  }
  clearApiCache('orders_')
  clearApiCache('products')
  return res.json()
}

export async function fetchNotifications(userId) {
  // UUID validation
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(userId)) return [];
  
  const cacheKey = `notifications_${userId}`
  const cached = getCachedDataSync(cacheKey, 10000)
  if (cached) return cached

  return dedupeRequest(cacheKey, async () => {
    try {
      const headers = { 'Content-Type': 'application/json' };
      const url = apiUrl(`/api/notifications/${userId}`);
      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        setCachedData(cacheKey, data)
        setCachedData('notifications_current_user', data)
        return Array.isArray(data) ? data : [];
      }
    } catch (err) {
      console.warn('fetchNotifications API failed, attempting direct Supabase query:', err)
    }

    // Supabase direct query fallback
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })

        if (!error && Array.isArray(data)) {
          setCachedData(cacheKey, data)
          setCachedData('notifications_current_user', data)
          return data
        }
      } catch (supaErr) {
        console.warn('Supabase notifications query error:', supaErr)
      }
    }

    return [];
  })
}

export async function markNotificationRead(notificationId, isRead = true) {
  if (!notificationId) throw new Error('notificationId is required')

  try {
    const res = await fetch(apiUrl(`/api/notifications/${encodeURIComponent(notificationId)}/read`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_read: Boolean(isRead) })
    })

    if (res.ok) {
      clearApiCache('notifications_')
      return res.json()
    }
  } catch (_) {}

  // Direct Supabase fallback
  if (supabase) {
    try {
      await supabase
        .from('notifications')
        .update({ is_read: Boolean(isRead) })
        .eq('id', notificationId)
      clearApiCache('notifications_')
      return { success: true }
    } catch (_) {}
  }
  return { success: true }
}

export async function markAllNotificationsRead(userId) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  if (!uuidRegex.test(userId)) throw new Error('Invalid user ID')

  try {
    const res = await fetch(apiUrl(`/api/notifications/user/${encodeURIComponent(userId)}/read-all`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' }
    })

    if (res.ok) {
      clearApiCache('notifications_')
      return res.json()
    }
  } catch (_) {}

  // Direct Supabase fallback
  if (supabase) {
    try {
      await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', userId)
      clearApiCache('notifications_')
      return { success: true }
    } catch (_) {}
  }
  return { success: true }
}

export async function upsertAddress(payload) {
  const res = await fetch(apiUrl('/api/addresses/upsert'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  if (!res.ok) {
    let body = null
    try {
      body = await res.json()
    } catch (_) {
      // ignore JSON parse errors
    }
    throw new Error(body?.error || 'Failed to save address')
  }
  return res.json()
}

export async function createProfile({ id, email, full_name }) {
  const res = await fetch(apiUrl('/api/auth/profile'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, email, full_name })
  })
  if (!res.ok) {
    let body = null
    try {
      body = await res.json()
    } catch (_) {}
    throw new Error(body?.error || 'Failed to create profile')
  }
  return res.json()
}

export async function validateCoupon(code, total, items = [], user_id) {
  const res = await fetch(apiUrl('/api/coupons/validate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, total, items, user_id })
  })
  if (!res.ok) throw new Error('Failed to validate coupon')
  return res.json()
}

export async function fetchPincode(pin) {
  const res = await fetch(apiUrl(`/api/geo/pincode/${pin}`))
  if (!res.ok) throw new Error('Invalid pincode')
  return res.json()
}

export async function checkExpressServiceability({ pincode, state, district }) {
  const params = new URLSearchParams()
  if (pincode) params.set('pincode', pincode)
  if (state) params.set('state', state)
  if (district) params.set('district', district)

  const res = await fetch(apiUrl(`/api/express-locations/check?${params.toString()}`))
  if (!res.ok) {
    // If backend not reachable, fail gracefully — assume not eligible
    return { eligible: false, message: 'Unable to verify Express Delivery availability.' }
  }
  return res.json()
}

export async function fetchUserOrders(userId) {
  // UUID validation
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(userId)) return [];
  
  const cacheKey = `orders_${userId}`
  const cached = getCachedDataSync(cacheKey, 15000)
  if (cached) return cached

  return dedupeRequest(cacheKey, async () => {
    const headers = { 'Content-Type': 'application/json' };
    const url = apiUrl(`/api/orders/${userId}`);
    try {
      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        setCachedData(cacheKey, data)
        setCachedData('orders_current_user', data)
        return Array.isArray(data) ? data : [];
      }
    } catch (err) {
      console.warn('fetchUserOrders API error, attempting Supabase fallback:', err)
    }

    if (supabase) {
      try {
        const { data: supaOrders, error: supaErr } = await supabase
          .from('orders')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })

        if (!supaErr && Array.isArray(supaOrders)) {
          setCachedData(cacheKey, supaOrders)
          setCachedData('orders_current_user', supaOrders)
          return supaOrders
        }
      } catch (sErr) {
        console.warn('Supabase orders fallback error:', sErr)
      }
    }

    return [];
  })
}

export async function fetchOffers(userId = null) {
  const cacheKey = userId ? `offers_${userId}` : 'offers_public'
  const cached = getCachedDataSync(cacheKey, 20000)
  if (cached) return cached

  return dedupeRequest(cacheKey, async () => {
    const url = userId ? apiUrl(`/api/offers?user_id=${userId}`) : apiUrl('/api/offers')
    try {
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json();
        setCachedData(cacheKey, data)
        if (!userId) setCachedData('offers_public', data)
        return Array.isArray(data) ? data : [];
      }
    } catch (err) {
      console.warn('fetchOffers API error, attempting Supabase fallback:', err)
    }

    // Supabase direct query fallback for offers
    if (supabase) {
      try {
        const { data: supaOffers, error: supaErr } = await supabase
          .from('offers')
          .select('*')
          .or('active.eq.true,active.is.null')

        if (!supaErr && Array.isArray(supaOffers)) {
          setCachedData(cacheKey, supaOffers)
          if (!userId) setCachedData('offers_public', supaOffers)
          return supaOffers
        }
      } catch (sErr) {
        console.warn('Supabase offers fallback error:', sErr)
      }
    }

    return [];
  })
}

export async function fetchAdminOffers(adminKey) {
  try {
    const res = await fetch(apiUrl('/api/admin/offers'), {
      headers: { 'x-admin-api-key': adminKey }
    })
    const body = await res.json().catch(() => ([]))

    if (!res.ok) {
      const message = (body && body.error) || 'Failed to fetch admin offers'
      if (res.status === 404 || res.status === 500 || /offers table/i.test(message)) {
        console.warn('fetchAdminOffers fallback triggered:', message)
        return []
      }
      throw new Error(message)
    }

    return Array.isArray(body) ? body : []
  } catch (err) {
    console.warn('fetchAdminOffers error, returning empty list', err)
    return []
  }
}

export async function createAdminOffer(adminKey, payload) {
  const res = await fetch(apiUrl('/api/admin/offers'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-api-key': adminKey
    },
    body: JSON.stringify(payload)
  })
  let body = null
  let fallbackText = ''
  try {
    body = await res.json()
  } catch (_) {
    fallbackText = await res.text().catch(() => '')
  }
  if (!res.ok) {
    const message = body?.error || body?.message || fallbackText || `Failed to create offer (HTTP ${res.status})`
    throw new Error(message)
  }
  return body
}

export async function updateAdminOffer(adminKey, id, payload) {
  const res = await fetch(apiUrl(`/api/admin/offers/${id}`), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-api-key': adminKey
    },
    body: JSON.stringify(payload)
  })
  let body = null
  let fallbackText = ''
  try {
    body = await res.json()
  } catch (_) {
    fallbackText = await res.text().catch(() => '')
  }
  if (!res.ok) {
    const message = body?.error || body?.message || fallbackText || `Failed to update offer (HTTP ${res.status})`
    throw new Error(message)
  }
  return body
}

export async function deleteAdminOffer(adminKey, id) {
  const res = await fetch(apiUrl(`/api/admin/offers/${id}`), {
    method: 'DELETE',
    headers: { 'x-admin-api-key': adminKey }
  })
  let body = null
  let fallbackText = ''
  try {
    body = await res.json()
  } catch (_) {
    fallbackText = await res.text().catch(() => '')
  }
  if (!res.ok) {
    const message = body?.error || body?.message || fallbackText || `Failed to delete offer (HTTP ${res.status})`
    throw new Error(message)
  }
  return body
}

export async function fetchAdminOfferAnalytics(adminKey, id) {
  const res = await fetch(apiUrl(`/api/admin/offers/${id}/analytics`), {
    headers: { 'x-admin-api-key': adminKey }
  })
  const body = await res.json()
  if (!res.ok) {
    throw new Error(body?.error || 'Failed to fetch offer analytics')
  }
  return body
}


export async function getPaymentConfig() {
  try {
    const res = await fetch(apiUrl('/api/payments/config'))
    if (res.ok) {
      const data = await res.json()
      if (data?.key_id) return data
    }
  } catch (err) {
    console.warn('Failed to fetch payment config from backend, using env fallback:', err?.message)
  }

  // Resilient fallback to environment variable
  const fallbackKey = import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_TRIda2NzWkRfH0'
  return { key_id: fallbackKey }
}

export async function createRazorpayOrder(amount) {
  const normalizedAmount = Number(amount)
  if (!Number.isFinite(normalizedAmount) || normalizedAmount < 1) {
    throw new Error('Payment amount must be at least ₹1. Please review your cart total.')
  }

  const res = await fetch(apiUrl('/api/payments/create-order'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: normalizedAmount })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body?.error || body?.message || `Failed to create Razorpay order (HTTP ${res.status})`)
  }
  if (!body?.id || !Number.isFinite(Number(body.amount)) || Number(body.amount) <= 0) {
    throw new Error('Razorpay returned an invalid order. Please try again or contact support.')
  }
  return body
}

export async function createRazorpayOrders(amount) {
  const normalizedAmount = Number(amount)
  if (!Number.isFinite(normalizedAmount) || normalizedAmount < 1) {
    throw new Error('Payment amount must be at least ₹1. Please review your cart total.')
  }

  // Request official Razorpay order for the exact full payable amount
  const res = await fetch(apiUrl('/api/payments/create-order'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: normalizedAmount })
  })
  const body = await res.json().catch(() => ({}))
  if (res.ok && body?.id) {
    return [body]
  }

  // If Razorpay returns an explicit error (e.g. amount exceeds limit)
  if (body?.error) {
    throw new Error(body.error)
  }

  // Fallback to /api/payments/create-orders
  const resFallback = await fetch(apiUrl('/api/payments/create-orders'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: normalizedAmount })
  })
  const fallbackBody = await resFallback.json().catch(() => ({}))
  if (resFallback.ok) {
    if (Array.isArray(fallbackBody?.orders) && fallbackBody.orders.length > 0) {
      return fallbackBody.orders
    }
    if (fallbackBody?.id) {
      return [fallbackBody]
    }
  }

  throw new Error(fallbackBody?.error || body?.error || 'Unable to initialize Razorpay payment. Please try again or choose Cash on Delivery.')
}

export async function createPremiumRazorpayOrder(token) {
  const res = await fetch(apiUrl('/api/user/premium/create-order'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || 'Failed to initiate Razorpay order for Premium')
  }
  return res.json()
}

export async function verifyAndUpgradePremium(paymentResponse, token) {
  const res = await fetch(apiUrl('/api/user/premium/verify-and-upgrade'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(paymentResponse)
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || 'Failed to verify payment and upgrade account')
  }
  clearApiCache('profile_')
  return res.json()
}

export async function verifyAndCreateOrder(paymentResponse, orderPayload, provider = 'razorpay') {
  const singleResponse = Array.isArray(paymentResponse) && paymentResponse.length === 1
    ? paymentResponse[0]
    : (!Array.isArray(paymentResponse) ? paymentResponse : null)

  const res = await fetch(apiUrl('/api/payments/verify-and-create-order'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      paymentResponse: singleResponse || paymentResponse,
      ...(singleResponse || {}),
      orderPayload,
      provider
    })
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    // If the server auto-refunded due to INSUFFICIENT_STOCK, return the refund info
    // instead of throwing so the frontend can show a proper refund UI
    if (body.refunded === true) {
      return body
    }
    throw new Error(body.error || 'Failed to verify payment and create order')
  }
  clearApiCache('orders_')
  clearApiCache('products')
  return res.json()
}

/** Live server-side stock check before opening payment gateway */
export async function checkStock(items) {
  const res = await fetch(apiUrl('/api/products/check-stock'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Stock check failed')
  return body // { ok: true } or { ok: false, issues: [...] }
}

export async function verifyIfscCode(ifsc) {
  const res = await fetch(apiUrl(`/api/bank/verify-ifsc?ifsc=${encodeURIComponent(ifsc)}`))
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body.error || 'Failed to verify IFSC Code. Please enter a valid IFSC Code.')
  }
  return body
}

export async function resolveAccountHolderName(accountNumber, ifsc, role, options = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (role === 'user') {
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`
    }
  } else if (role === 'manager') {
    const token = localStorage.getItem('manager_token')
    if (token) {
      headers['x-manager-token'] = token
    }
  } else if (role === 'delivery') {
    if (options.dpId) {
      headers['x-delivery-partner-id'] = options.dpId
    }
  }

  const res = await fetch(
    apiUrl(`/api/bank/resolve-account-holder?account_number=${encodeURIComponent(accountNumber)}&ifsc=${encodeURIComponent(ifsc || '')}`),
    { headers }
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body.error || 'Failed to resolve account holder name')
  }
  return body
}


export async function fetchBankAccount(role, options = {}) {
  let url = ''
  const headers = { 'Content-Type': 'application/json' }

  if (role === 'user') {
    url = apiUrl('/api/user/bank-account')
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`
    }
  } else if (role === 'manager') {
    url = apiUrl('/api/manager/bank-account')
    const token = localStorage.getItem('manager_token')
    if (token) {
      headers['x-manager-token'] = token
    }
  } else if (role === 'delivery') {
    url = apiUrl('/api/delivery/bank-account')
    if (options.dpId) {
      headers['x-delivery-partner-id'] = options.dpId
    }
  } else {
    throw new Error('Invalid role for bank account fetch')
  }

  const res = await fetch(url, { headers })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || 'Failed to fetch bank account details')
  }
  return res.json()
}

export async function saveBankAccount(role, payload, options = {}) {
  let url = ''
  const headers = { 'Content-Type': 'application/json' }

  if (role === 'user') {
    url = apiUrl('/api/user/bank-account')
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`
    }
  } else if (role === 'manager') {
    url = apiUrl('/api/manager/bank-account')
    const token = localStorage.getItem('manager_token')
    if (token) {
      headers['x-manager-token'] = token
    }
  } else if (role === 'delivery') {
    url = apiUrl('/api/delivery/bank-account')
    if (options.dpId) {
      headers['x-delivery-partner-id'] = options.dpId
    }
  } else {
    throw new Error('Invalid role for bank account save')
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body.error || 'Failed to save bank account details')
  }
  return body
}

export async function deleteBankAccount(role, options = {}) {
  let url = ''
  const headers = { 'Content-Type': 'application/json' }

  if (role === 'user') {
    url = apiUrl('/api/user/bank-account')
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`
    }
  } else if (role === 'manager') {
    url = apiUrl('/api/manager/bank-account')
    const token = localStorage.getItem('manager_token')
    if (token) {
      headers['x-manager-token'] = token
    }
  } else if (role === 'delivery') {
    url = apiUrl('/api/delivery/bank-account')
    if (options.dpId) {
      headers['x-delivery-partner-id'] = options.dpId
    }
  } else {
    throw new Error('Invalid role for bank account delete')
  }

  const res = await fetch(url, {
    method: 'DELETE',
    headers
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body.error || 'Failed to remove bank account details')
  }
  return body
}

export async function fetchAdminBankAccounts(adminKey) {
  const res = await fetch(apiUrl('/api/admin/bank-accounts'), {
    headers: { 'x-admin-api-key': adminKey }
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || 'Failed to fetch bank accounts for admin')
  }
  return res.json()
}

export async function adminApproveBankAccount(adminKey, id, notes = '') {
  const res = await fetch(apiUrl(`/api/admin/bank-accounts/${id}/approve`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ notes })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body.error || 'Failed to approve bank account')
  }
  return body
}

export async function adminRejectBankAccount(adminKey, id, notes = '') {
  const res = await fetch(apiUrl(`/api/admin/bank-accounts/${id}/reject`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ notes })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body.error || 'Failed to reject bank account')
  }
  return body
}

export async function adminRequestChangesBankAccount(adminKey, id, notes) {
  const res = await fetch(apiUrl(`/api/admin/bank-accounts/${id}/request-changes`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ notes })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body.error || 'Failed to request bank account changes')
  }
  return body
}

export async function adminUpdateManagerSalaryConfig(adminKey, id, baseSalary, payrollSchedule = 'monthly') {
  const res = await fetch(apiUrl(`/api/admin/managers/${id}/salary-config`), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ base_salary: baseSalary, payroll_schedule: payrollSchedule })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to update manager salary config')
  return body
}

export async function adminCalculateDeliveryPartnerSalary(adminKey, partnerId, startDate, endDate) {
  const params = new URLSearchParams({ delivery_partner_id: partnerId, start_date: startDate, end_date: endDate })
  const res = await fetch(apiUrl(`/api/admin/salaries/calculate-delivery-partner?${params.toString()}`), {
    headers: { 'x-admin-api-key': adminKey }
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to calculate delivery partner salary')
  return body
}

export async function adminInitiateSalary(adminKey, data) {
  const res = await fetch(apiUrl('/api/admin/salaries/initiate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify(data)
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to initiate salary')
  return body
}

export async function fetchAdminSalariesHistory(adminKey) {
  const res = await fetch(apiUrl('/api/admin/salaries/history'), {
    headers: { 'x-admin-api-key': adminKey }
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || 'Failed to fetch salaries history')
  }
  return res.json()
}

export async function adminUpdateSalaryStatus(adminKey, id, status, transactionId = '', remarks = '') {
  const res = await fetch(apiUrl(`/api/admin/salaries/${id}/status`), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ payment_status: status, transaction_id: transactionId, remarks })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to update salary status')
  return body
}

export async function adminInitiateRefund(adminKey, orderIdOrParams, amount, remarks = '', destination = 'bank') {
  let order_id = orderIdOrParams
  let amt = amount
  let rem = remarks
  let dest = destination

  if (orderIdOrParams && typeof orderIdOrParams === 'object') {
    order_id = orderIdOrParams.order_id || orderIdOrParams.orderId
    amt = orderIdOrParams.amount
    rem = orderIdOrParams.remarks
    dest = orderIdOrParams.destination || 'bank'
  }

  const res = await fetch(apiUrl('/api/admin/refunds/initiate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ order_id, amount: amt, remarks: rem, destination: dest })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to initiate refund')
  return body
}


export async function fetchAdminRefundsHistory(adminKey) {
  const res = await fetch(apiUrl('/api/admin/refunds/history'), {
    headers: { 'x-admin-api-key': adminKey }
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || 'Failed to fetch refunds history')
  }
  return res.json()
}

export async function adminUpdateRefundStatus(adminKey, id, status, transactionId = '', remarks = '') {
  const res = await fetch(apiUrl(`/api/admin/refunds/${id}/status`), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ payment_status: status, transaction_id: transactionId, remarks })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to update refund status')
  return body
}

// ── Admin Auto-Refunds (Gateway Safeguard Order Reversals) ────────────────────
export async function fetchAdminAutoRefunds(adminKey, { status = 'all', limit = 200 } = {}) {
  const q = new URLSearchParams()
  if (status && status !== 'all') q.set('status', status)
  if (limit) q.set('limit', limit)
  const qs = q.toString() ? `?${q.toString()}` : ''

  const res = await fetch(apiUrl(`/api/admin/auto-refunds${qs}`), {
    headers: {
      'x-admin-key': adminKey,
      'x-admin-api-key': adminKey
    }
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to fetch auto-refunds')
  return body
}

export async function syncAdminAutoRefund(adminKey, id) {
  const res = await fetch(apiUrl(`/api/admin/auto-refunds/${encodeURIComponent(id)}/sync`), {
    method: 'POST',
    headers: {
      'x-admin-key': adminKey,
      'x-admin-api-key': adminKey
    }
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to sync refund with gateway')
  return body
}

export async function updateAdminAutoRefundStatus(adminKey, id, status, remarks = '') {
  const res = await fetch(apiUrl(`/api/admin/auto-refunds/${encodeURIComponent(id)}/status`), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-key': adminKey,
      'x-admin-api-key': adminKey
    },
    body: JSON.stringify({ status, remarks })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to update auto-refund status')
  return body
}

export async function fetchAdminFinancialRecords(adminKey) {
  const res = await fetch(apiUrl('/api/admin/financials/records'), {
    headers: { 'x-admin-api-key': adminKey }
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || 'Failed to fetch financial records')
  }
  return res.json()
}

// ============================================================
// Wallet API Methods
// ============================================================

/** User: Fetch my wallet balance & metrics */
export async function fetchUserWallet(token, userId = null) {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3500)
    const res = await fetch(apiUrl('/api/user/wallet'), {
      headers: { 'Authorization': `Bearer ${token}` },
      signal: controller.signal
    })
    clearTimeout(timer)
    if (res.ok) {
      const body = await res.json().catch(() => ({}))
      if (body?.wallet) return body.wallet
    }
  } catch (_) {}

  // Direct Supabase fallback
  if (supabase) {
    try {
      let targetId = userId
      if (!targetId) {
        const { data: session } = await supabase.auth.getSession()
        targetId = session?.session?.user?.id
      }
      if (!targetId) {
        const local = JSON.parse(localStorage.getItem('user_profile') || '{}')
        targetId = local?.id
      }
      if (targetId) {
        const { data } = await supabase
          .from('wallets')
          .select('*')
          .eq('user_id', targetId)
          .maybeSingle()
        if (data) return data
      }
    } catch (_) {}
  }
  return { balance: 0, total_cashback: 0, total_refunds: 0, total_spent: 0, pending_credits: 0 }
}

/** User: Fetch my wallet transaction history */
export async function fetchUserWalletHistory(token, userId = null) {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3500)
    const res = await fetch(apiUrl('/api/user/wallet/history'), {
      headers: { 'Authorization': `Bearer ${token}` },
      signal: controller.signal
    })
    clearTimeout(timer)
    if (res.ok) {
      const body = await res.json().catch(() => ({}))
      if (Array.isArray(body?.transactions)) return body.transactions
    }
  } catch (_) {}

  // Direct Supabase fallback
  if (supabase) {
    try {
      let targetId = userId
      if (!targetId) {
        const { data: session } = await supabase.auth.getSession()
        targetId = session?.session?.user?.id
      }
      if (!targetId) {
        const local = JSON.parse(localStorage.getItem('user_profile') || '{}')
        targetId = local?.id
      }
      if (targetId) {
        const { data } = await supabase
          .from('wallet_transactions')
          .select('*')
          .eq('user_id', targetId)
          .order('created_at', { ascending: false })
        if (Array.isArray(data)) return data
      }
    } catch (_) {}
  }
  return []
}

/** Admin: Fetch all user wallets */
export async function fetchAdminWallets(adminKey) {
  const res = await fetch(apiUrl('/api/admin/wallets'), {
    headers: { 'x-admin-api-key': adminKey }
  })
  const body = await res.json().catch(() => [])
  if (!res.ok) throw new Error((body && body.error) || 'Failed to fetch wallets')
  return Array.isArray(body) ? body : []
}

/** Admin: Fetch wallet transaction history for a specific user */
export async function fetchAdminUserWalletHistory(adminKey, userId) {
  const res = await fetch(apiUrl(`/api/admin/wallets/${userId}/history`), {
    headers: { 'x-admin-api-key': adminKey }
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to fetch user wallet history')
  return body.transactions || []
}

/** Admin: Manually credit a user's wallet */
export async function adminCreditWallet(adminKey, { user_id, amount, reason, transaction_type = 'manual_credit' }) {
  const res = await fetch(apiUrl('/api/admin/wallets/manual-credit'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ user_id, amount, reason, transaction_type })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to credit wallet')
  return body
}

/** Admin: Manually debit a user's wallet */
export async function adminDebitWallet(adminKey, { user_id, amount, reason }) {
  const res = await fetch(apiUrl('/api/admin/wallets/manual-debit'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ user_id, amount, reason })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to debit wallet')
  return body
}

/** Admin: Fetch transaction summary metrics */
export async function fetchAdminTransactionsSummary(adminKey, startDate = '', endDate = '') {
  const params = new URLSearchParams()
  if (startDate) params.append('startDate', startDate)
  if (endDate) params.append('endDate', endDate)
  
  const res = await fetch(apiUrl(`/api/admin/transactions/summary?${params.toString()}`), {
    headers: { 'x-admin-api-key': adminKey }
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to fetch transaction summary')
  return body
}

/** Admin: Deposit money to Admin Wallet Pool */
export async function adminDepositWallet(adminKey, { amount, reason }) {
  const res = await fetch(apiUrl('/api/admin/transactions/deposit'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ amount, reason })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to deposit to admin wallet')
  return body
}

/** Admin: Withdraw money from Admin Wallet Pool */
export async function adminWithdrawWallet(adminKey, { amount, reason }) {
  const res = await fetch(apiUrl('/api/admin/transactions/withdraw'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-api-key': adminKey },
    body: JSON.stringify({ amount, reason })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to withdraw from admin wallet')
  return body
}

/** Chatbot: Send OTP for unauthenticated guest verification */
export async function sendGuestChatbotOtp({ name, phone, email }) {
  const res = await fetch(apiUrl('/api/chatbot/guest/send-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, phone, email })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to send verification code')
  return body
}

/** Chatbot: Verify email OTP for unauthenticated guest */
export async function verifyGuestChatbotOtp({ email, otp }) {
  const res = await fetch(apiUrl('/api/chatbot/guest/verify-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, otp })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to verify code')
  return body
}

/** Chatbot: Send message and context to backend chatbot engine */
export async function sendChatbotMessage({ message, history, user, cart, distributorTitle, isGuest, guestToken }) {
  const headers = { 'Content-Type': 'application/json' }
  if (guestToken) {
    headers['x-guest-token'] = guestToken
  }
  const res = await fetch(apiUrl('/api/chatbot/message'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ message, history, user, cart, distributorTitle, isGuest, guestToken })
  })
  const contentType = res.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new Error('Received non-JSON response from backend')
  }
  const body = await res.json()
  if (!res.ok) {
    if (res.status === 401 && body?.requiresOtpVerification) {
      return body
    }
    throw new Error(body.error || 'Failed to communicate with assistant')
  }
  if (!body || (!body.reply && !body.requiresOtpVerification)) {
    throw new Error('Invalid or empty backend chatbot response')
  }
  return body
}

/** Chatbot: Fetch verified company info */
export async function fetchChatbotCompanyInfo() {
  const res = await fetch(apiUrl('/api/chatbot/company-info'))
  if (!res.ok) throw new Error('Failed to fetch company information')
  return res.json()
}

/** Chatbot: Submit user feedback on AI responses */
export async function sendChatbotFeedback({ queryId, userId, helpful, rating, comment }) {
  const res = await fetch(apiUrl('/api/chatbot/feedback'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ queryId, userId, helpful, rating, comment })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to submit feedback')
  return body
}

/** Chatbot: Fetch conversation history */
export async function fetchChatbotHistory(userId) {
  const url = userId ? apiUrl(`/api/chatbot/history?userId=${encodeURIComponent(userId)}`) : apiUrl('/api/chatbot/history')
  const res = await fetch(url)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to fetch history')
  return body
}

/** Chatbot: Clear conversation history */
export async function clearChatbotHistory(userId) {
  const res = await fetch(apiUrl('/api/chatbot/history/clear'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to clear history')
  return body
}

/** Chatbot: Summarize active conversation */
export async function summarizeChatbotConversation({ history, userId }) {
  const res = await fetch(apiUrl('/api/chatbot/summarize'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ history, userId })
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to summarize conversation')
  return body
}

/** Chatbot: Fetch analytics */
export async function fetchChatbotAnalytics() {
  const res = await fetch(apiUrl('/api/chatbot/analytics'))
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to fetch chatbot analytics')
  return body
}

/** Refund: Fetch full refund dossier by reference ID, payment ID, or refund ID */
export async function fetchRefundDetails(identifier) {
  if (!identifier) throw new Error('Refund identifier is required')
  const cleanId = encodeURIComponent(String(identifier).trim())
  const res = await fetch(apiUrl(`/api/refunds/${cleanId}`))
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to fetch refund details')
  return body.refund
}

/** Refund: List all refunds for a specific user */
export async function fetchUserRefunds(userId) {
  if (!userId) return []
  const res = await fetch(apiUrl(`/api/users/${encodeURIComponent(userId)}/refunds`))
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Failed to fetch user refunds')
  return body.refunds || []
}

/** Admin 2FA: Initiate login with administrative key */
export async function adminLoginInitiate(accessKey) {
  try {
    const res = await fetch(apiUrl('/api/admin/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessKey: String(accessKey || '').trim() })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (res.status === 404) {
        throw new Error('Backend 2FA service endpoint not found (404). Please restart the backend server with `npm run dev` in pepsico/backend.')
      }
      throw new Error(data.error || 'Invalid administrative access key')
    }
    return data
  } catch (err) {
    if (err.message && err.message.includes('Failed to fetch')) {
      throw new Error('Cannot connect to backend server. Please check if the backend is running on port 5001.')
    }
    throw err
  }
}

/** Admin 2FA: Verify 6-digit OTP code */
export async function adminVerify2FaOtp(tempToken, otp) {
  const res = await fetch(apiUrl('/api/admin/auth/verify-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tempToken, otp: String(otp || '').trim() })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || 'Invalid verification code')
    err.attemptsRemaining = data.attemptsRemaining
    throw err
  }
  return data
}

/** Admin 2FA: Resend 6-digit OTP code */
export async function adminResend2FaOtp(tempToken) {
  const res = await fetch(apiUrl('/api/admin/auth/resend-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tempToken })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || 'Failed to resend verification code')
  }
  return data
}

/** Admin 2FA: Verify active 2FA admin session */
export async function adminVerifySession(token) {
  if (!token) return { valid: false }
  try {
    const res = await fetch(apiUrl('/api/admin/auth/verify-session'), {
      headers: { 
        'x-admin-key': token,
        'x-client-role': 'admin-web'
      }
    })
    if (!res.ok) return { valid: false }
    return await res.json()
  } catch (_) {
    return { valid: false }
  }
}

// ==========================================
// MANAGER TWO-FACTOR AUTHENTICATION (2FA) API
// ==========================================

/** Manager 2FA: Step 1 - Submit credentials, check registration status & trigger OTP or setup */
export async function managerLoginInitiate(email, password) {
  try {
    const res = await fetch(apiUrl('/api/manager/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        email: String(email || '').trim().toLowerCase(), 
        password: String(password || '') 
      })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (res.status === 404) {
        throw new Error(data.error || 'Manager account not found')
      }
      throw new Error(data.error || 'Invalid credentials')
    }
    return data
  } catch (err) {
    if (err.message && err.message.includes('Failed to fetch')) {
      throw new Error('Cannot connect to backend server. Please check if the backend is running on port 5001.')
    }
    throw err
  }
}

/** Manager 2FA: Step 2A (First-Time) - Register personal email and send initial verification OTP */
export async function managerRegisterPersonalEmail(tempToken, personalEmail) {
  const res = await fetch(apiUrl('/api/manager/auth/register-email'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ 
      tempToken, 
      personalEmail: String(personalEmail || '').trim().toLowerCase() 
    })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || 'Failed to register personal email')
  }
  return data
}

/** Manager 2FA: Step 2B - Verify 6-digit OTP and obtain verified 2FA session token */
export async function managerVerify2FaOtp(tempToken, otp) {
  const res = await fetch(apiUrl('/api/manager/auth/verify-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tempToken, otp: String(otp || '').trim() })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || 'Invalid verification code')
    err.attemptsRemaining = data.attemptsRemaining
    throw err
  }
  return data
}

/** Manager 2FA: Resend 6-digit OTP with cooldown limit */
export async function managerResend2FaOtp(tempToken) {
  const res = await fetch(apiUrl('/api/manager/auth/resend-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tempToken })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || 'Failed to resend verification code')
  }
  return data
}

/** Manager 2FA: Verify active 2FA manager session token for route guards */
export async function managerVerifySession(token) {
  if (!token) return { valid: false }
  try {
    const res = await fetch(apiUrl('/api/manager/auth/verify-session'), {
      headers: { 
        'x-manager-token': token,
        'x-client-role': 'manager-web'
      }
    })
    if (!res.ok) return { valid: false }
    return await res.json()
  } catch (_) {
    return { valid: false }
  }
}





