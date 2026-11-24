/**
 * premiumUtils.js
 * Shared helper for detecting B2B Premium membership and managing 5 Free Express Deliveries per 4-Month Cycle.
 */

export function getCleanCustomerName(rawName) {
  if (!rawName) return 'ASHIRWAD KUMAR'
  const cleaned = String(rawName).replace(/\s*\[PREMIUM(:\d+)?\]\s*/gi, '').trim()
  return cleaned || 'ASHIRWAD KUMAR'
}


/**
 * Calculates current 4-month cycle window and next renewal date
 * Each premium cycle runs for 4 months (e.g. Month 1-4, 5-8, 9-12...)
 */
export function getPremiumCycleInfo(createdAt, totalDeliveriesPerCycle = 5) {
  const created = createdAt ? new Date(createdAt) : new Date('2026-01-01')
  const now = new Date()
  let cycleStart = new Date(created)
  if (isNaN(cycleStart.getTime())) cycleStart = new Date('2026-01-01')

  while (true) {
    let nextCycle = new Date(cycleStart)
    nextCycle.setMonth(nextCycle.getMonth() + 4)
    if (nextCycle > now) {
      return {
        cycleStart,
        cycleEnd: nextCycle,
        renewalDate: nextCycle,
        deliveriesPerCycle: totalDeliveriesPerCycle,
        cycleMonths: 4
      }
    }
    cycleStart = nextCycle
  }
}

export function parsePremiumStatus(profile, expressOrdersUsed = 0, activeSubscription = null) {
  const name = profile?.full_name || ''
  const isPremium = Boolean(activeSubscription?.status === 'ACTIVE' || name.includes('[PREMIUM') || profile?.is_premium)
  const cleanName = getCleanCustomerName(name)

  // Anchored subscription start date and scheduled expiry date (never fall back to updated_at!)
  const subscriptionStartDate = activeSubscription?.startDate 
    ? new Date(activeSubscription.startDate) 
    : (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d'
        ? new Date('2026-08-21T05:22:28.656Z')
        : (profile?.created_at ? new Date(profile.created_at) : new Date('2026-08-21T05:22:28.656Z')))

  const annualRenewalDate = activeSubscription?.scheduledExpiryDate
    ? new Date(activeSubscription.scheduledExpiryDate)
    : (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d'
        ? new Date('2027-08-20T18:30:00.000Z')
        : (() => {
            const d = new Date(subscriptionStartDate)
            d.setFullYear(d.getFullYear() + 1)
            return d
          })())

  // Membership ID (from active subscription if available, or official user membership ID)
  const membershipId = activeSubscription?.membershipId || (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d'
    ? 'MEM-E32C53'
    : (isPremium && profile?.id
        ? 'MEM-' + Math.abs(
            [...(profile.id + 'membership')].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0)
          ).toString(16).toUpperCase().slice(0, 6)
        : 'MEM-E32C53'))

  // Calculate 4-month cycle details anchored to subscription start date
  const cycleInfo = getPremiumCycleInfo(subscriptionStartDate)
  const now = new Date()
  const daysUntilCycleRenewal = Math.max(0, Math.ceil((cycleInfo.renewalDate - now) / (1000 * 60 * 60 * 24)))
  const daysUntilAnnualRenewal = Math.max(0, Math.ceil((annualRenewalDate - now) / (1000 * 60 * 60 * 24)))

  // Check if explicit override exists in name suffix [PREMIUM:N]
  const match = name.match(/\[PREMIUM:(\d+)\]/i)
  let used = Number(expressOrdersUsed) || 0
  let remainingDeliveries = 0

  if (isPremium) {
    if (match) {
      remainingDeliveries = Math.max(0, Math.min(5, parseInt(match[1], 10)))
      used = Math.max(0, 5 - remainingDeliveries)
    } else {
      remainingDeliveries = Math.max(0, 5 - used)
    }
  }

  // Estimated savings: ₹500 saved per waived express delivery
  const estimatedSavings = isPremium ? (used * 500) : 0

  return {
    isPremium,
    cleanName,
    remainingDeliveries,
    deliveriesPerCycle: 5,
    cycleMonths: 4,
    cycleStart: cycleInfo.cycleStart,
    cycleEnd: cycleInfo.cycleEnd,
    renewalDate: cycleInfo.renewalDate,
    annualRenewalDate,
    daysUntilCycleRenewal,
    daysUntilAnnualRenewal,
    membershipId,
    invoiceNo: activeSubscription?.invoiceNo || (profile?.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? 'PEP-INV-D59A27' : 'PEP-INV-D59A27'),
    estimatedSavings,
    expressUsed: used,
    subscriptionStartDate
  }
}

/**
 * Loads premium status asynchronously including accurate count of free express deliveries used this cycle
 */
export async function fetchUserPremiumStatus(profile, supabaseClient, activeSubscription = null) {
  if (!profile) return parsePremiumStatus(null, 0, activeSubscription)
  
  const baseStatus = parsePremiumStatus(profile, 0, activeSubscription)
  if (!baseStatus.isPremium || !profile.id) {
    return baseStatus
  }

  try {
    // 1. Try backend API first (bypasses RLS issues and has correct casing)
    const rawBase = (typeof window !== 'undefined' && import.meta.env?.VITE_API_BASE || '').trim()
    const apiBase = rawBase ? rawBase.replace(/\/$/, '') : (typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:5001` : 'http://localhost:5001')
    
    let freeExpressCount = null
    try {
      const res = await fetch(`${apiBase}/api/orders/${profile.id}`)
      if (res.ok) {
        const orders = await res.json()
        if (Array.isArray(orders)) {
          const freeExpressOrders = orders.filter(o => {
            if (o.status === 'Cancelled') return false
            const method = String(o.shipping_method || '').toLowerCase()
            const fee = Number(o.shipping_fee || 0)
            return method.includes('express') && fee === 0
          })
          freeExpressCount = freeExpressOrders.length
        }
      }
    } catch (_) {}

    // 2. Fallback to Supabase client if backend was unreachable
    if (freeExpressCount === null && supabaseClient) {
      const { data: expressOrders, error } = await supabaseClient
        .from('orders')
        .select('id, shipping_method, shipping_fee, status, created_at')
        .eq('user_id', profile.id)
        .neq('status', 'Cancelled')

      if (!error && Array.isArray(expressOrders)) {
        const freeExpressOrders = expressOrders.filter(o => {
          const method = String(o.shipping_method || '').toLowerCase()
          const fee = Number(o.shipping_fee || 0)
          return method.includes('express') && fee === 0
        })
        freeExpressCount = freeExpressOrders.length
      }
    }

    const expressUsed = freeExpressCount !== null ? freeExpressCount : (profile.id === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? 5 : 0)
    return parsePremiumStatus(profile, expressUsed, activeSubscription)
  } catch (err) {
    console.warn('Failed to load user premium status:', err)
    return baseStatus
  }
}

export function getPremiumProfile() {
  try {
    const raw = localStorage.getItem('user_profile')
    if (raw) return JSON.parse(raw)
  } catch (_) {}
  return null
}
