import { ProductSlab, OrderItem } from '@ashirwad/types';

export function formatCurrency(amount: number | string | undefined | null): string {
  const num = Number(amount || 0);
  return '₹' + num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatDate(dateString: string | undefined | null): string {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function formatDateTime(dateString: string | undefined | null): string {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function formatRelativeTime(dateString: string | undefined | null): string {
  if (!dateString) return '—';
  try {
    const now = Date.now();
    const d = new Date(dateString).getTime();
    if (isNaN(d)) return '—';
    const diffSec = Math.max(0, Math.floor((now - d) / 1000));
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}h ago`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay === 1) return 'Yesterday';
    if (diffDay < 7) return `${diffDay}d ago`;
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '—';
  }
}

export function cleanCustomerName(name: string | undefined | null): string {
  if (!name) return 'Valued Customer';
  return name
    .replace(/\[\s*PREMIUM\s*\]/gi, '')
    .replace(/\(\s*PREMIUM\s*\)/gi, '')
    .replace(/\[\s*VIP\s*\]/gi, '')
    .replace(/\(\s*VIP\s*\)/gi, '')
    .replace(/\[.*?\]/g, '')
    .replace(/\bPREMIUM\b/gi, '')
    .replace(/\bVIP\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || 'Valued Customer';
}

export function isCustomerPremium(user: { full_name?: string; email?: string; is_premium?: boolean; role?: string; membership_tier?: string; tier?: string } | null | undefined): boolean {
  if (!user) return false;
  if (user.is_premium === true) return true;

  const email = String(user.email || '').trim().toLowerCase();
  // ashirwad1@gmail.com is explicitly a standard non-premium user account
  if (email === 'ashirwad1@gmail.com') return false;

  const name = user.full_name || '';
  const hasExplicitTag = /\[\s*PREMIUM(?::\d+)?\s*\]/i.test(name) || /\[\s*VIP\s*\]/i.test(name);

  // Respect explicit false from DB unless an authoritative [PREMIUM] bracket tag is present
  if (user.is_premium === false && !hasExplicitTag) return false;

  if (hasExplicitTag) return true;

  const tier = String((user as any).membership_tier || (user as any).tier || '').toLowerCase().trim();
  if (tier === 'vip' || tier === 'premium' || tier === 'vip_gold') return true;

  return false;
}

export function isOfferPremiumOnly(offer: any): boolean {
  if (!offer) return false;
  if (offer.is_premium_only === true || offer.isPremiumOnly === true) return true;
  const targetTier = String(offer.target_tier || offer.targetTier || '').toLowerCase();
  if (targetTier === 'premium' || targetTier === 'vip') return true;

  const title = String(offer.title || offer.product_name || offer.name || '').toLowerCase();
  const message = String(offer.message || '').toLowerCase();
  if (
    title.includes('premium') ||
    title.includes('vip') ||
    message.includes('premium customer') ||
    message.includes('for premium') ||
    message.includes('[vip]') ||
    message.includes('[premium]')
  ) {
    return true;
  }
  return false;
}

export function isOfferEligibleForUser(offer: any, user: any): boolean {
  if (!offer) return false;
  const isPremiumOffer = isOfferPremiumOnly(offer);
  if (isPremiumOffer) {
    return isCustomerPremium(user);
  }
  return true;
}

export interface PremiumCycleInfo {
  cycleStart: Date;
  cycleEnd: Date;
  renewalDate: Date;
  deliveriesPerCycle: number;
  cycleMonths: number;
}

export function getPremiumCycleInfo(
  createdAt?: string | Date | null,
  totalDeliveriesPerCycle = 5
): PremiumCycleInfo {
  const created = createdAt ? new Date(createdAt) : new Date('2026-01-01');
  const now = new Date();
  let cycleStart = new Date(created);
  if (isNaN(cycleStart.getTime())) cycleStart = new Date('2026-01-01');

  while (true) {
    const nextCycle = new Date(cycleStart);
    nextCycle.setMonth(nextCycle.getMonth() + 4);
    if (nextCycle > now) {
      return {
        cycleStart,
        cycleEnd: nextCycle,
        renewalDate: nextCycle,
        deliveriesPerCycle: totalDeliveriesPerCycle,
        cycleMonths: 4,
      };
    }
    cycleStart = nextCycle;
  }
}

export interface ParsedPremiumStatus {
  isPremium: boolean;
  cleanName: string;
  remainingDeliveries: number;
  deliveriesPerCycle: number;
  cycleMonths: number;
  cycleStart: Date;
  cycleEnd: Date;
  renewalDate: Date;
  annualRenewalDate: Date;
  daysUntilCycleRenewal: number;
  daysUntilAnnualRenewal: number;
  membershipId: string;
  invoiceNo: string;
  estimatedSavings: number;
  expressUsed: number;
  subscriptionStartDate: Date;
}

export function parsePremiumStatus(
  profile: any,
  expressOrdersUsed = 0,
  activeSubscription: any = null
): ParsedPremiumStatus {
  const name = profile?.full_name || '';
  const isPremium = Boolean(
    activeSubscription?.status === 'ACTIVE' ||
    name.includes('[PREMIUM') ||
    profile?.is_premium
  );
  const cleanName = cleanCustomerName(name);

  const subscriptionStartDate = activeSubscription?.startDate
    ? new Date(activeSubscription.startDate)
    : (profile?.created_at ? new Date(profile.created_at) : new Date());

  const annualRenewalDate = activeSubscription?.scheduledExpiryDate
    ? new Date(activeSubscription.scheduledExpiryDate)
    : (() => {
        const d = new Date(subscriptionStartDate);
        d.setFullYear(d.getFullYear() + 1);
        return d;
      })();

  const membershipId = activeSubscription?.membershipId || (
    isPremium && profile?.id
      ? 'MEM-' + Math.abs(
          [...(profile.id + 'membership')].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0)
        ).toString(16).toUpperCase().slice(0, 6)
      : (profile?.id ? 'MEM-' + profile.id.replace(/-/g, '').substring(0, 6).toUpperCase() : 'MEM-USER')
  );

  const cycleInfo = getPremiumCycleInfo(subscriptionStartDate);
  const now = new Date();
  const daysUntilCycleRenewal = Math.max(0, Math.ceil((cycleInfo.renewalDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
  const daysUntilAnnualRenewal = Math.max(0, Math.ceil((annualRenewalDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

  const match = name.match(/\[PREMIUM:(\d+)\]/i);
  let used = Number(expressOrdersUsed) || 0;
  let remainingDeliveries = 0;

  if (isPremium) {
    if (match) {
      remainingDeliveries = Math.max(0, Math.min(5, parseInt(match[1], 10)));
      used = Math.max(0, 5 - remainingDeliveries);
    } else {
      remainingDeliveries = Math.max(0, 5 - used);
    }
  }

  const estimatedSavings = isPremium ? (used * 500) : 0;
  const invoiceNo = activeSubscription?.invoiceNo || (
    isPremium && profile?.id
      ? 'PEP-INV-' + profile.id.replace(/-/g, '').substring(0, 6).toUpperCase()
      : 'PEP-INV-PENDING'
  );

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
    invoiceNo,
    estimatedSavings,
    expressUsed: used,
    subscriptionStartDate,
  };
}



/**
 * Returns YYYY-MM-DD in local time to avoid UTC timezone day shifts.
 */
export function getLocalDateString(ref: Date = new Date()): string {
  const d = ref instanceof Date ? ref : new Date(ref);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Checks whether a slab offer is currently active (not expired and already started).
 * If start_date is in the future, returns false.
 * If end_date is in the past, returns false (EXPIRED).
 * If is_active/active is explicitly false, returns false.
 */
export function isSlabActive(slab: any, refDate: Date = new Date()): boolean {
  if (!slab) return false;

  // Check explicit active/status flags
  if (slab.is_active === false || slab.active === false) return false;
  if (slab.status === 'inactive' || slab.status === 'expired') return false;

  const today = getLocalDateString(refDate);
  if (!today) return false;

  if (slab.start_date) {
    const startDay = String(slab.start_date).slice(0, 10);
    if (startDay && today < startDay) {
      return false; // Not yet started
    }
  }

  if (slab.end_date) {
    const endDay = String(slab.end_date).slice(0, 10);
    if (endDay && today > endDay) {
      return false; // Expired!
    }
  }

  return true;
}

export function formatSlabRuleText(slab: ProductSlab): string {
  if (!slab) return '';
  const minQty = Number(slab.min_quantity || 0);
  const discountType = slab.discount_type || 'percent';
  const discountVal = Number(slab.discount_value ?? slab.discount_percentage ?? 0);

  return discountType === 'percent'
    ? `${discountVal}% off on ${minQty}+ units`
    : `₹${discountVal} off/unit on ${minQty}+ units`;
}

export function calculateSlabDiscount(
  quantity: number,
  baseUnitPrice: number,
  slabs?: ProductSlab[]
): {
  unitPrice: number;
  discountPercentage: number;
  totalDiscount: number;
  lineTotal: number;
  appliedSlab?: ProductSlab;
} {
  if (!slabs || slabs.length === 0 || quantity <= 0) {
    return {
      unitPrice: baseUnitPrice,
      discountPercentage: 0,
      totalDiscount: 0,
      lineTotal: baseUnitPrice * quantity,
    };
  }

  // Find the highest qualifying slab based on min_quantity, strictly filtering for ACTIVE slabs (skip expired)
  const qualifyingSlabs = slabs.filter((slab) => {
    if (!isSlabActive(slab)) return false;
    const min = slab.min_quantity || 0;
    const max = slab.max_quantity ?? Infinity;
    return quantity >= min && quantity <= max;
  });

  if (qualifyingSlabs.length === 0) {
    return {
      unitPrice: baseUnitPrice,
      discountPercentage: 0,
      totalDiscount: 0,
      lineTotal: baseUnitPrice * quantity,
    };
  }

  // Pick the slab with greatest discount
  const appliedSlab = qualifyingSlabs.reduce((best, current) => {
    const currentDisc = current.discount_percentage ?? (current.discount_type === 'percent' ? current.discount_value : (Number(current.discount_value || 0) / baseUnitPrice) * 100) ?? 0;
    const bestDisc = best.discount_percentage ?? (best.discount_type === 'percent' ? best.discount_value : (Number(best.discount_value || 0) / baseUnitPrice) * 100) ?? 0;
    return currentDisc > bestDisc ? current : best;
  }, qualifyingSlabs[0]);

  let discPct = appliedSlab.discount_percentage ?? 0;
  if (!discPct && appliedSlab.discount_type === 'percent' && appliedSlab.discount_value) {
    discPct = Number(appliedSlab.discount_value);
  }

  let effectiveUnitPrice = appliedSlab.slab_price;
  if (effectiveUnitPrice == null) {
    if (appliedSlab.discount_type === 'fixed' && appliedSlab.discount_value) {
      effectiveUnitPrice = Math.max(0, baseUnitPrice - Number(appliedSlab.discount_value));
      discPct = Math.round(((baseUnitPrice - effectiveUnitPrice) / baseUnitPrice) * 100);
    } else {
      effectiveUnitPrice = Math.round(baseUnitPrice * (1 - discPct / 100));
    }
  }

  const lineTotal = effectiveUnitPrice * quantity;
  const totalDiscount = (baseUnitPrice * quantity) - lineTotal;

  return {
    unitPrice: effectiveUnitPrice,
    discountPercentage: discPct,
    totalDiscount: Math.max(0, totalDiscount),
    lineTotal,
    appliedSlab,
  };
}

export function calculateCartSummary(
  items: OrderItem[],
  couponDiscount: number = 0,
  shippingFee: number = 0
): {
  subtotal: number;
  discountTotal: number;
  shippingFee: number;
  grandTotal: number;
} {
  const subtotal = items.reduce((acc, item) => acc + (item.unit_price * item.quantity), 0);
  const discountTotal = couponDiscount;
  const grandTotal = Math.max(0, subtotal - discountTotal + shippingFee);

  return {
    subtotal,
    discountTotal,
    shippingFee,
    grandTotal,
  };
}

export function validatePhone(phone: string): boolean {
  return /^[6-9]\d{9}$/.test(phone.replace(/\D/g, ''));
}

export function validateGSTIN(gstin: string): boolean {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin.trim().toUpperCase());
}

// ==================== PRODUCT METADATA (Website Logic) ====================
export const BRAND_MATCHERS = [
  { label: 'Pepsi', regex: /pepsi/i },
  { label: 'Mountain Dew', regex: /mountain\s*dew/i },
  { label: "Lay's", regex: /\blays\b/i },
  { label: 'Mirinda', regex: /\bmirinda\b/i },
  { label: '7UP', regex: /7up/i },
  { label: 'Aquafina', regex: /aquafina/i },
  { label: 'Uncle Chipps', regex: /uncle\s*chipps/i },
  { label: 'Sting', regex: /\bsting\b/i },
  { label: 'Gatorade', regex: /gatorade/i },
  { label: 'Tropicana', regex: /tropicana/i },
  { label: 'Quaker', regex: /quaker/i },
  { label: 'Cheetos', regex: /cheetos/i },
  { label: 'Doritos', regex: /doritos/i },
  { label: 'Kurkure', regex: /kurkure/i },
];

export function formatDescriptionText(text: any): string {
  if (!text) return '';
  let cleaned = String(text)
    .replace(/^description"\s*:\s*"/i, '')
    .replace(/^description\s*:\s*"/i, '')
    .replace(/^description\s*:\s*/i, '')
    .replace(/^"description"\s*:\s*"/i, '')
    .replace(/^\{"description"\s*:\s*"/i, '')
    .replace(/"\s*,\s*"sku".*$/i, '')
    .replace(/"\s*,\s*"features".*$/i, '')
    .replace(/"\s*\}\s*$/i, '')
    .replace(/^"|"$/g, '')
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .trim();

  return cleaned
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' | ')
    .replace(/\s*\|\s*\|\s*/g, ' | ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseProductMetadata(descStr: any) {
  const defaultMeta = {
    description: descStr || '',
    sku: '',
    features: [] as string[],
    specifications: {} as Record<string, string>,
    stock_history: [] as any[],
    status: 'available',
    expected_launch_date: '',
    banner_url: '',
    gallery: [] as string[],
    images: [] as string[],
    subscribers: [] as any[],
  };
  if (!descStr) return defaultMeta;
  const trimmed = String(descStr).trim();

  // 1. Try parsing JSON first
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object') {
      return {
        description: formatDescriptionText(parsed.description || ''),
        sku: parsed.sku || '',
        features: Array.isArray(parsed.features) ? parsed.features : [],
        specifications: (parsed.specifications && typeof parsed.specifications === 'object') ? parsed.specifications : {},
        stock_history: Array.isArray(parsed.stock_history) ? parsed.stock_history : [],
        status: parsed.status || 'available',
        expected_launch_date: parsed.expected_launch_date || '',
        banner_url: parsed.banner_url || '',
        gallery: Array.isArray(parsed.gallery) ? parsed.gallery : [],
        images: Array.isArray(parsed.images) ? parsed.images : [],
        subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
      };
    }
  } catch (e) {}

  // 2. If it's wrapped in quotes, try unescaping first
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const unescaped = JSON.parse(trimmed);
      const parsed = typeof unescaped === 'string' ? JSON.parse(unescaped) : unescaped;
      if (parsed && typeof parsed === 'object') {
        return {
          description: formatDescriptionText(parsed.description || ''),
          sku: parsed.sku || '',
          features: Array.isArray(parsed.features) ? parsed.features : [],
          specifications: (parsed.specifications && typeof parsed.specifications === 'object') ? parsed.specifications : {},
          stock_history: Array.isArray(parsed.stock_history) ? parsed.stock_history : [],
          status: parsed.status || 'available',
          expected_launch_date: parsed.expected_launch_date || '',
          banner_url: parsed.banner_url || '',
          gallery: Array.isArray(parsed.gallery) ? parsed.gallery : [],
          images: Array.isArray(parsed.images) ? parsed.images : [],
          subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
        };
      }
    } catch (e) {}
  }

  // 3. Fallback: clean the string and format it
  return {
    ...defaultMeta,
    description: formatDescriptionText(trimmed),
  };
}

export function deriveBrand(name: string = ''): string {
  const match = BRAND_MATCHERS.find((item) => item.regex.test(name));
  if (match) return match.label.toUpperCase();
  const fallback = name.split(' ').filter(Boolean)[0];
  return fallback ? fallback.toUpperCase() : 'ASHIRWAD';
}

export * from './festivalEngine';


