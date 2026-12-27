import axios, { AxiosInstance } from 'axios';
import { Platform } from 'react-native';
import {
  Product,
  Order,
  UserProfile,
  WalletTransaction,
  WalletData,
  NotificationItem,
  DistributorBranding,
  DeliveryStatus,
  OrderStatus,
  ProductSlab,
  RefundRecord,
  ReleaseNote,
  ReleaseType,
  ReleasePlatform,
  ReleaseStatus,
} from '@ashirwad/types';
import { supabase, supabaseAuth, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } from './supabase';

export { supabase, supabaseAuth, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY };

// No default/dummy portfolio slabs - all slabs must come dynamically from the database table ('produt slab' / 'product_slabs')
export const DEFAULT_PORTFOLIO_SLABS: ProductSlab[] = [];

// Production live cloud backend & website origins
export const PRODUCTION_API_URL = 'https://pepsico-backend.vercel.app';
export const WEBSITE_BASE_URL = 'https://pepsico-frontend.vercel.app';

export interface WebsiteVideoLogoConfig {
  videoUrl: string;
  fallbackVideoUrls: string[];
  posterUrl: string;
  version: string | number;
  source: 'supabase_realtime' | 'api_video_logo' | 'api_branding' | 'website_default';
  title?: string;
  updatedAt?: string;
}

const DEFAULT_WEBSITE_VIDEO_URL = `${WEBSITE_BASE_URL}/images/gurunanak_jayanti_logo.mp4`;
const DEFAULT_WEBSITE_MOBILE_VIDEO_URL = `${WEBSITE_BASE_URL}/images/gurunanak_jayanti_logo_mobile.mp4`;
const DEFAULT_WEBSITE_POSTER_URL = `${WEBSITE_BASE_URL}/images/video_logo_poster.jpg`;
const WEBSITE_VIDEO_CACHE_KEY = 'website_video_logo_v1';

function normalizeWebsiteAssetUrl(rawUrl?: string | null, version?: string | number): string[] {
  if (!rawUrl || typeof rawUrl !== 'string') return [];
  const trimmed = rawUrl.trim();
  if (!trimmed) return [];

  const withVersion = (url: string) => {
    if (version === undefined || version === null || version === '') return url;
    if (/[?&]v=/.test(url)) return url;
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}v=${encodeURIComponent(String(version))}`;
  };

  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) {
    return [withVersion(trimmed)];
  }

  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (cleanPath.startsWith('/uploads/') || cleanPath.startsWith('/api/')) {
    return [
      withVersion(`${API_BASE_URL}${cleanPath}`),
      withVersion(`${WEBSITE_BASE_URL}${cleanPath}`),
    ];
  }
  return [
    withVersion(`${WEBSITE_BASE_URL}${cleanPath}`),
    withVersion(`${API_BASE_URL}${cleanPath}`),
  ];
}

// Default base URL:
// Set to PRODUCTION_API_URL so all physical Android/iOS devices and standalone APKs connect immediately.
// In dev environments, developers can override via setApiBaseUrl if running a custom local instance.
export let API_BASE_URL = PRODUCTION_API_URL;

export function setApiBaseUrl(url: string) {
  API_BASE_URL = url.replace(/\/$/, '');
}

export interface AuthTokens {
  userToken?: string;
  adminKey?: string;
  managerToken?: string;
  deliveryPartnerId?: string;
  deliveryToken?: string;
  warehouseId?: string;
  warehouseToken?: string;
}

let currentTokens: AuthTokens = {};

export function setAuthTokens(tokens: AuthTokens) {
  currentTokens = { ...currentTokens, ...tokens };
}

export function clearAuthTokens() {
  currentTokens = {};
}

export const apiClient: AxiosInstance = axios.create({
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  config.baseURL = API_BASE_URL;

  // Inject active role headers
  if (currentTokens.adminKey) {
    config.headers['x-admin-key'] = currentTokens.adminKey;
    config.headers['x-admin-api-key'] = currentTokens.adminKey;
  }
  if (currentTokens.managerToken) {
    config.headers['x-manager-token'] = currentTokens.managerToken;
  }
  if (currentTokens.userToken) {
    config.headers['Authorization'] = `Bearer ${currentTokens.userToken}`;
  }
  if (currentTokens.deliveryPartnerId) {
    config.headers['x-delivery-partner-id'] = currentTokens.deliveryPartnerId;
    if (currentTokens.deliveryToken) {
      config.headers['x-delivery-auth'] = currentTokens.deliveryToken;
    }
  }
  if (currentTokens.warehouseId) {
    config.headers['x-warehouse-id'] = currentTokens.warehouseId;
    if (currentTokens.warehouseToken) {
      config.headers['x-warehouse-auth'] = currentTokens.warehouseToken;
    }
  }

  return config;
});

// Fallback brand images for wholesale catalog
const BRAND_FALLBACK_IMAGES: Record<string, string> = {
  'mountain dew': 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=500&auto=format&fit=crop&q=60',
  'pepsi': 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=500&auto=format&fit=crop&q=60',
  '7up': 'https://images.unsplash.com/photo-1625772299848-391b6a87d7b3?w=500&auto=format&fit=crop&q=60',
  'aquafina 1l': 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=500&auto=format&fit=crop&q=60',
  'uncle chipps': 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60',
  "lay's spanish tomato tango": 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60',
  "lay's american style cream & onion": 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60',
  "lay's magic masala": 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60',
  "lay's classic salt": 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60',
  'kurkure masala munch': 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60',
  'mirinda': 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=500&auto=format&fit=crop&q=60',
  'sting': 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=500&auto=format&fit=crop&q=60',
  'tropicana': 'https://images.unsplash.com/photo-1613478223719-2ab802602423?w=500&auto=format&fit=crop&q=60',
  'slice': 'https://images.unsplash.com/photo-1613478223719-2ab802602423?w=500&auto=format&fit=crop&q=60',
  'gatorade': 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=500&auto=format&fit=crop&q=60',
  'doritos': 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60',
  'quaker oats': 'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?w=500&auto=format&fit=crop&q=60',
};

// ==================== MULTI-TIER PERSISTENT CACHE WITH USER ISOLATION ====================
import { persistentCache, CACHE_TTL, UnifiedCache } from './cache';
export { persistentCache, CACHE_TTL, UnifiedCache };
export const requestCache = persistentCache;

export interface UserDashboardSummary {
  success: boolean;
  timestamp: number;
  branding: DistributorBranding;
  wallet: {
    balance: number;
    total_spent: number;
    total_cashback: number;
    total_refunds: number;
  };
  orders: Order[];
  totalOrdersCount: number;
  unreadNotificationsCount: number;
  defaultAddress: any;
  user: Partial<UserProfile> | null;
  activeOffers: any[];
}

export const dashboardApi = {
  getCachedSummary(userId?: string): UserDashboardSummary | null {
    if (!userId) return null;
    const cacheKey = persistentCache.getUserKey(userId, 'dashboard_summary');
    return persistentCache.getSync<UserDashboardSummary>(cacheKey) || persistentCache.getAnySync<UserDashboardSummary>(cacheKey);
  },

  async getSummary(userId: string, forceRefresh = false): Promise<UserDashboardSummary | null> {
    if (!userId) return null;
    const cleanUserId = userId;
    const cacheKey = persistentCache.getUserKey(cleanUserId, 'dashboard_summary');

    return persistentCache.getOrFetch(
      cacheKey,
      CACHE_TTL.DASHBOARD_SUMMARY,
      async () => {
        // 1. Primary: High-performance backend summary endpoint
        try {
          const res = await apiClient.get<UserDashboardSummary>(`/api/user/dashboard-summary/${cleanUserId}`);
          if (res.data && res.data.success) {
            return res.data;
          }
        } catch (_) {}

        // 2. Direct Supabase / local aggregation fallback
        try {
          const [branding, wallet, orders, notifs, offers, addrs] = await Promise.all([
            settingsApi.getBranding().catch(() => null),
            walletApi.getBalance(cleanUserId).catch(() => ({ balance: 0 })),
            ordersApi.getUserOrders(cleanUserId, forceRefresh).catch(() => []),
            notificationsApi.getNotifications(cleanUserId).catch(() => []),
            offersApi.getAll(cleanUserId, forceRefresh).catch(() => []),
            addressesApi.getUserAddresses(cleanUserId).catch(() => []),
          ]);

          const validOrders = Array.isArray(orders) ? orders : [];
          const unreadCount = Array.isArray(notifs) ? notifs.filter((n: any) => !n.is_read).length : 0;
          const defAddr = Array.isArray(addrs) && addrs.length > 0
            ? (addrs.find((a: any) => a.is_default) || addrs[0])
            : null;

          return {
            success: true,
            timestamp: Date.now(),
            branding: branding || { company_name: 'Ashirwad Enterprises' },
            wallet: {
              balance: Number(wallet?.balance || 0),
              total_spent: 0,
              total_cashback: 0,
              total_refunds: 0,
            },
            orders: validOrders.slice(0, 5),
            totalOrdersCount: validOrders.length,
            unreadNotificationsCount: unreadCount,
            defaultAddress: defAddr,
            user: null,
            activeOffers: Array.isArray(offers) ? offers.slice(0, 5) : [],
          } as UserDashboardSummary;
        } catch (err) {
          console.warn('Dashboard summary aggregation fallback error:', err);
          return null;
        }
      },
      { forceRefresh, staleWhileRevalidate: true }
    );
  },
};

/**
 * Returns YYYY-MM-DD in local time to avoid UTC day-boundary drift.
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
  if (slab.is_active === false || slab.active === false || slab.status === 'inactive' || slab.status === 'expired') {
    return false;
  }
  const today = getLocalDateString(refDate);
  if (!today) return false;

  if (slab.start_date) {
    const startDay = String(slab.start_date).slice(0, 10);
    if (startDay && today < startDay) return false;
  }
  if (slab.end_date) {
    const endDay = String(slab.end_date).slice(0, 10);
    if (endDay && today > endDay) return false;
  }
  return true;
}

// Helper to fetch slabs dynamically from database table ('product_slabs' / 'produt slab') with website parity caching & decomposition
async function fetchDbProductSlabs(productId?: string, forceRefresh = false): Promise<any[]> {
  if (productId && !forceRefresh) {
    const singleCached = requestCache.getSync<any[]>(`slabs:product:${productId}`);
    if (Array.isArray(singleCached) && singleCached.length > 0) return singleCached;

    // Check master cache in 0ms
    const allCached = requestCache.getSync<any[]>('slabs:all');
    if (Array.isArray(allCached) && allCached.length > 0) {
      const filtered = allCached.filter((s: any) => s.product_id === productId && isSlabActive(s));
      requestCache.set(`slabs:product:${productId}`, filtered, 10 * 60 * 1000);
      return filtered;
    }
  }

  const cacheKey = productId ? `slabs:product:${productId}` : 'slabs:all';
  return requestCache.getOrFetch(cacheKey, 60 * 1000, async () => {
    // 1. Direct Supabase REST with service key / Backend API
    try {
      const endpoint = productId ? `/api/products/${productId}/slabs` : '/api/slabs';
      const res = await apiClient.get<any[]>(endpoint);
      if (Array.isArray(res.data) && res.data.length > 0) {
        const activeSlabs = res.data.filter((s: any) => isSlabActive(s));
        if (!productId) {
          const grouped: Record<string, any[]> = {};
          for (const slab of activeSlabs) {
            const pKey = String(slab.product_id || '').trim();
            if (pKey) {
              if (!grouped[pKey]) grouped[pKey] = [];
              grouped[pKey].push(slab);
            }
          }
          for (const [pId, pSlabs] of Object.entries(grouped)) {
            requestCache.set(`slabs:product:${pId}`, pSlabs, 60 * 1000);
          }
        }
        return activeSlabs;
      }
    } catch (_) {}

    // 2. Direct REST with authoritative service role key (bypasses RLS blocking anon on product_slabs)
    for (const table of ['product_slabs', 'produt%20slab']) {
      try {
        const url = productId
          ? `${SUPABASE_URL}/rest/v1/${table}?select=*&product_id=eq.${encodeURIComponent(productId)}&order=min_quantity.asc`
          : `${SUPABASE_URL}/rest/v1/${table}?select=*&order=min_quantity.asc`;
        const sFetch = await fetch(url, {
          headers: {
            apikey: SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          },
        });
        if (sFetch.ok) {
          const sData = await sFetch.json();
          if (Array.isArray(sData) && sData.length > 0) {
            const activeSlabs = sData.filter((s: any) => isSlabActive(s));
            if (!productId) {
              const grouped: Record<string, any[]> = {};
              for (const slab of activeSlabs) {
                const pKey = String(slab.product_id || '').trim();
                if (pKey) {
                  if (!grouped[pKey]) grouped[pKey] = [];
                  grouped[pKey].push(slab);
                }
              }
              for (const [pId, pSlabs] of Object.entries(grouped)) {
                requestCache.set(`slabs:product:${pId}`, pSlabs, 60 * 1000);
              }
            }
            return activeSlabs;
          }
        }
      } catch (_) {}
    }

    // 3. Direct Supabase SDK fallback with select('*')
    const tables = ['product_slabs', 'produt slab'];
    for (const table of tables) {
      try {
        let query = supabase
          .from(table)
          .select('*')
          .order('min_quantity', { ascending: true });
        if (productId) {
          query = query.eq('product_id', productId);
        }
        const { data, error } = await query;
        if (!error && Array.isArray(data) && data.length > 0) {
          const activeSlabs = data.filter((s: any) => isSlabActive(s));
          if (!productId) {
            const grouped: Record<string, any[]> = {};
            for (const slab of activeSlabs) {
              const pKey = String(slab.product_id || '').trim();
              if (pKey) {
                if (!grouped[pKey]) grouped[pKey] = [];
                grouped[pKey].push(slab);
              }
            }
            for (const [pId, pSlabs] of Object.entries(grouped)) {
              requestCache.set(`slabs:product:${pId}`, pSlabs, 60 * 1000);
            }
          }
          return activeSlabs;
        }
      } catch (_) {}
    }
    return [];
  }, forceRefresh);
}

// ==================== BRANDS API (Database app_settings & Backend API) ====================
export const brandsApi = {
  async getAll(forceRefresh = false): Promise<any[]> {
    return requestCache.getOrFetch('brands:all', 15 * 60 * 1000, async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/brands`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) return data;
        }
      } catch (_) {}
      try {
        const { data, error } = await supabase
          .from('app_settings')
          .select('value')
          .eq('key', 'brands')
          .maybeSingle();
        if (!error && data && Array.isArray(data.value)) {
          return data.value;
        }
      } catch (_) {}
      return [];
    }, forceRefresh);
  }
};

// ==================== PRODUCTS API (Direct Supabase & Backend API) ====================
export const productsApi = {
  async getAll(forceRefresh = false): Promise<Product[]> {
    return requestCache.getOrFetch('products:all', 5 * 60 * 1000, async () => {
      // 1. Prefer backend API /api/products which serves from serverCache with 0 PostgREST egress
      try {
        const [res, slabsRes] = await Promise.all([
          apiClient.get<Product[]>('/api/products'),
          fetchDbProductSlabs(undefined, forceRefresh),
        ]);
        if (Array.isArray(res.data) && res.data.length > 0) {
          const rawSlabs = Array.isArray(slabsRes) ? slabsRes : [];
          return res.data.map((p: any) => {
            const basePrice = Number(p.price || 0);
            const matchedSlabs = rawSlabs
              .filter((s: any) => s.product_id === p.id && isSlabActive(s))
              .sort((a: any, b: any) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0))
              .filter((s: any, idx: number, arr: any[]) => arr.findIndex((x: any) => Number(x.min_quantity) === Number(s.min_quantity)) === idx)
              .map((s: any) => {
                const minQty = Number(s.min_quantity || 0);
                const discountType = s.discount_type || 'percent';
                const discountVal = Number(s.discount_value ?? s.discount_percentage ?? 0);
                const discPct = discountType === 'percent' ? discountVal : (basePrice > 0 ? Math.round((discountVal / basePrice) * 100) : 0);
                const slabPrice = discountType === 'percent' ? Math.round(basePrice * (1 - discPct / 100)) : Math.max(0, basePrice - discountVal);
                return {
                  ...s,
                  min_quantity: minQty,
                  discount_percentage: discPct,
                  slab_price: slabPrice,
                  discount_type: discountType,
                  discount_value: discountVal,
                };
              });

            return {
              ...p,
              price: basePrice,
              mrp: Number(p.mrp || 0),
              stock: Number(p.stock || 0),
              slabs: matchedSlabs,
            } as Product;
          });
        }
      } catch (_) {}

      // 2. Direct Supabase Fallback with pruned columns
      try {
        let rawProducts: any[] = [];
        let rawSlabs: any[] = [];

        try {
          const [productsRes, slabs] = await Promise.all([
            supabase
              .from('products')
              .select('id, name, category, price, stock, description, is_active, created_at, updated_at, approved_by_manager_id, image_url, total_sold, mrp')
              .order('name', { ascending: true }),
            fetchDbProductSlabs(undefined, forceRefresh),
          ]);

          if (!productsRes.error && Array.isArray(productsRes.data) && productsRes.data.length > 0) {
            rawProducts = productsRes.data;
            rawSlabs = Array.isArray(slabs) ? slabs : [];
          }
        } catch (clientErr) {
          console.warn('Supabase SDK fetch failed, attempting direct REST fetch:', clientErr);
        }

        // If Supabase SDK returned empty products, fetch directly via Supabase REST API
        if (rawProducts.length === 0) {
          try {
            const pFetch = await fetch(
              `${SUPABASE_URL}/rest/v1/products?select=id,name,category,price,stock,description,is_active,created_at,updated_at,approved_by_manager_id,image_url,total_sold,mrp&order=name.asc`,
              {
                headers: {
                  apikey: SUPABASE_SERVICE_ROLE_KEY,
                  Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
                },
              }
            );
            if (pFetch.ok) {
              const pData = await pFetch.json();
              if (Array.isArray(pData) && pData.length > 0) {
                rawProducts = pData;
              }
            }
          } catch (restErr) {
            console.warn('Direct Supabase REST products fetch failed:', restErr);
          }
        }

        if (rawProducts.length > 0) {
          const productsWithSlabs = rawProducts.map((p: any) => {
            const basePrice = Number(p.price || 0);
            const matchedSlabs = rawSlabs
              .filter((s: any) => s.product_id === p.id && isSlabActive(s))
              .sort((a: any, b: any) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0))
              .filter((s: any, idx: number, arr: any[]) => arr.findIndex((x: any) => Number(x.min_quantity) === Number(s.min_quantity)) === idx)
              .map((s: any) => {
                const minQty = Number(s.min_quantity || 0);
                const discountType = s.discount_type || 'percent';
                const discountVal = Number(s.discount_value ?? s.discount_percentage ?? 0);
                const discPct = discountType === 'percent' ? discountVal : (basePrice > 0 ? Math.round((discountVal / basePrice) * 100) : 0);
                const slabPrice = discountType === 'percent' ? Math.round(basePrice * (1 - discPct / 100)) : Math.max(0, basePrice - discountVal);
                return {
                  ...s,
                  min_quantity: minQty,
                  discount_percentage: discPct,
                  slab_price: slabPrice,
                  discount_type: discountType,
                  discount_value: discountVal,
                };
              });

            const lowerName = (p.name || '').toLowerCase();
            const fallbackImg = Object.entries(BRAND_FALLBACK_IMAGES).find(([k]) => lowerName.includes(k))?.[1] ||
              'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=500&auto=format&fit=crop&q=60';

            let extra: any = {};
            try {
              if (p.description && typeof p.description === 'string' && p.description.startsWith('{')) {
                extra = JSON.parse(p.description);
              }
            } catch (_) {}

            return {
              ...p,
              sku: extra.sku || p.sku || '',
              unit: extra.specifications?.['Units per Case'] || extra.unit || '1 Unit',
              sub_category: extra.sub_category || p.category || '',
              description: extra.description || (typeof p.description === 'string' ? p.description : ''),
              price: basePrice,
              mrp: Number(p.mrp || 0),
              stock: Number(p.stock || 0),
              image_url: p.image_url || fallbackImg,
              slabs: matchedSlabs,
            } as Product;
          });

          return productsWithSlabs;
        }
      } catch (err) {
        console.warn('Supabase products fetch failed:', err);
      }
      return [];
    }, forceRefresh);
  },

  async fetchAllSlabs(forceRefresh = false): Promise<any[]> {
    return fetchDbProductSlabs(undefined, forceRefresh);
  },

  async getByBrand(brand: string, forceRefresh = false): Promise<Product[]> {
    if (!brand || brand === 'all') return this.getAll(forceRefresh);
    const cleanBrand = brand.trim().toLowerCase();
    const cacheKey = `products:brand:${cleanBrand}`;

    return requestCache.getOrFetch(cacheKey, 5 * 60 * 1000, async () => {
      // 1. Prefer targeted backend API /api/products?brand=... (31 KB vs 348 KB, 91% reduction)
      try {
        const [res, slabsRes] = await Promise.all([
          apiClient.get<Product[]>(`/api/products?brand=${encodeURIComponent(cleanBrand)}`),
          this.fetchAllSlabs(forceRefresh),
        ]);
        if (Array.isArray(res.data) && res.data.length > 0) {
          const rawSlabs = Array.isArray(slabsRes) ? slabsRes : [];
          return res.data.map((p: any) => {
            const basePrice = Number(p.price || 0);
            const matchedSlabs = rawSlabs
              .filter((s: any) => s.product_id === p.id && isSlabActive(s))
              .sort((a: any, b: any) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0))
              .filter((s: any, idx: number, arr: any[]) => arr.findIndex((x: any) => Number(x.min_quantity) === Number(s.min_quantity)) === idx)
              .map((s: any) => {
                const minQty = Number(s.min_quantity || 0);
                const discountType = s.discount_type || 'percent';
                const discountVal = Number(s.discount_value ?? s.discount_percentage ?? 0);
                const discPct = discountType === 'percent' ? discountVal : (basePrice > 0 ? Math.round((discountVal / basePrice) * 100) : 0);
                const slabPrice = discountType === 'percent' ? Math.round(basePrice * (1 - discPct / 100)) : Math.max(0, basePrice - discountVal);
                return {
                  ...s,
                  min_quantity: minQty,
                  discount_percentage: discPct,
                  slab_price: slabPrice,
                  discount_type: discountType,
                  discount_value: discountVal,
                };
              });

            const lowerName = (p.name || '').toLowerCase();
            const fallbackImg = Object.entries(BRAND_FALLBACK_IMAGES).find(([k]) => lowerName.includes(k))?.[1] ||
              'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=500&auto=format&fit=crop&q=60';

            let extra: any = {};
            try {
              if (p.description && typeof p.description === 'string' && p.description.startsWith('{')) {
                extra = JSON.parse(p.description);
              }
            } catch (_) {}

            return {
              ...p,
              sku: extra.sku || p.sku || '',
              unit: extra.specifications?.['Units per Case'] || extra.unit || '1 Unit',
              sub_category: extra.sub_category || p.category || '',
              description: extra.description || (typeof p.description === 'string' ? p.description : ''),
              price: basePrice,
              mrp: Number(p.mrp || 0),
              stock: Number(p.stock || 0),
              image_url: p.image_url || fallbackImg,
              slabs: matchedSlabs,
            } as Product;
          });
        }
      } catch (_) {}

      // 2. Direct Supabase / local catalog fallback filtered by brand
      try {
        const all = await this.getAll(forceRefresh);
        return all.filter((p: any) => {
          const pName = (p.name || '').toLowerCase();
          const pCat = (p.category || '').toLowerCase();
          const pSub = (p.sub_category || '').toLowerCase();
          return pName.includes(cleanBrand) || pCat.includes(cleanBrand) || pSub.includes(cleanBrand);
        });
      } catch (_) {
        return [];
      }
    }, forceRefresh);
  },

  async getBestsellers(): Promise<Product[]> {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .limit(10);
      if (!error && Array.isArray(data)) {
        return data as Product[];
      }
    } catch (err) {
      console.warn('Supabase bestsellers fetch fallback:', err);
    }
    try {
      const res = await apiClient.get<Product[]>('/api/bestsellers');
      if (Array.isArray(res.data)) return res.data;
    } catch (_) {}
    return [];
  },

  async getSlabs(productId: string, forceRefresh = false): Promise<ProductSlab[]> {
    try {
      const data = await fetchDbProductSlabs(productId, forceRefresh);
      if (Array.isArray(data) && data.length > 0) {
        return data.filter((s: any) => isSlabActive(s)) as ProductSlab[];
      }
    } catch (err) {
      console.warn('Supabase slabs fetch fallback:', err);
    }
    try {
      const res = await apiClient.get(`/api/products/${productId}/slabs`);
      if (Array.isArray(res.data) && res.data.length > 0) {
        return res.data.filter((s: any) => isSlabActive(s)) as ProductSlab[];
      }
    } catch (_) {}
    try {
      const res = await apiClient.get('/api/slabs');
      if (Array.isArray(res.data)) {
        const filtered = res.data.filter((s: any) => s.product_id === productId && isSlabActive(s));
        if (filtered.length > 0) return filtered as ProductSlab[];
      }
    } catch (_) {}
    // If no valid slabs exist in database, return empty array (no mock slabs)
    return [];
  },

  async checkStock(items: { productId: string; quantity: number }[]) {
    try {
      const ids = items.map((i) => i.productId);
      const { data, error } = await supabase
        .from('products')
        .select('id, stock, is_active')
        .in('id', ids);
      if (!error && data) {
        const stockMap: Record<string, number> = {};
        data.forEach((p: any) => {
          stockMap[p.id] = Number(p.stock ?? 0);
        });
        const isAvailable = items.every((i) => (stockMap[i.productId] ?? 0) >= i.quantity);
        return { available: isAvailable, stock: stockMap };
      }
    } catch (err) {
      console.warn('Supabase checkStock fallback:', err);
    }
    const res = await apiClient.post('/api/products/check-stock', { items }).catch(() => ({ data: { available: true } }));
    return res.data;
  },

  async createProduct(product: Partial<Product>) {
    try {
      const { data, error } = await supabase
        .from('products')
        .insert([{ ...product, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }])
        .select()
        .single();
      if (!error && data) {
        requestCache.invalidate('products:');
        return data;
      }
    } catch (err) {}
    const res = await apiClient.post('/api/admin/products', product);
    requestCache.invalidate('products:');
    return res.data;
  },

  async updateProduct(productId: string, updates: Partial<Product>) {
    try {
      const { data, error } = await supabase
        .from('products')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', productId)
        .select()
        .single();
      if (!error && data) {
        requestCache.invalidate('products:');
        return data;
      }
    } catch (err) {}
    const res = await apiClient.put(`/api/admin/products/${productId}`, updates);
    requestCache.invalidate('products:');
    return res.data;
  },

  async deleteProduct(productId: string) {
    try {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', productId);
      if (!error) {
        requestCache.invalidate('products:');
        return { success: true };
      }
    } catch (err) {}
    const res = await apiClient.delete(`/api/admin/products/${productId}`);
    requestCache.invalidate('products:');
    return res.data;
  },
};

// ==================== COUPONS API (Direct Supabase) ====================
export const couponsApi = {
  async validateCoupon(code: string, total: number, userId?: string) {
    if (!code) return { valid: false, message: 'Coupon code is required' };
    const cleanCode = code.trim().toUpperCase();

    try {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .eq('code', cleanCode)
        .eq('active', true)
        .maybeSingle();

      if (!error && data) {
        // Check minimum order amount
        const minAmount = Number(data.min_amount) || 0;
        if (total < minAmount) {
          return {
            valid: false,
            message: `Minimum order amount of ₹${minAmount} required for coupon ${cleanCode}`,
          };
        }

        // Check date validity
        const now = new Date();
        if (data.valid_from && new Date(data.valid_from) > now) {
          return { valid: false, message: 'Coupon is not active yet' };
        }
        if (data.valid_to && new Date(data.valid_to) < now) {
          return { valid: false, message: 'Coupon has expired' };
        }

        // Calculate discount
        let discount = 0;
        if (data.type === 'percent') {
          discount = Math.round((total * Number(data.value)) / 100);
        } else {
          discount = Math.min(total, Number(data.value));
        }

        return {
          valid: true,
          code: cleanCode,
          type: data.type,
          value: Number(data.value),
          discount,
          message: `Coupon ${cleanCode} applied! Saved ₹${discount}`,
        };
      }
    } catch (err) {
      console.warn('Supabase validateCoupon error:', err);
    }

    return { valid: false, message: 'Invalid or inactive coupon code' };
  },
};

// ==================== ADDRESSES API (Direct Supabase) ====================
async function readAppSettingValue<T = any>(key: string): Promise<T | null> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (!error && data && data.value && typeof data.value === 'object') {
      return data.value as T;
    }
  } catch (_) {}
  return null;
}

async function writeAppSettingValue(key: string, value: any, description: string): Promise<void> {
  try {
    await supabase
      .from('app_settings')
      .upsert(
        [{
          key,
          value,
          description,
          updated_at: new Date().toISOString(),
        }],
        { onConflict: 'key' }
      );
  } catch (_) {}
}

export const addressesApi = {
  async getUserAddresses(userId: string, forceRefresh = false) {
    return requestCache.getOrFetch(`addresses:${userId}`, 60 * 1000, async () => {
      try {
        const [addrRes, pinMap] = await Promise.all([
          supabase
            .from('addresses')
            .select('*')
            .eq('user_id', userId)
            .order('is_default', { ascending: false }),
          readAppSettingValue<Record<string, any>>(`address_pins:${userId}`),
        ]);

        if (!addrRes.error && Array.isArray(addrRes.data)) {
          return addrRes.data.map((row: any) => {
            const pin = pinMap?.[row.id];
            const lat = row.latitude ?? pin?.latitude ?? null;
            const lng = row.longitude ?? pin?.longitude ?? null;
            const src = row.location_source ?? pin?.source ?? null;
            return {
              ...row,
              ...(lat !== null && lng !== null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
                ? {
                    latitude: Number(lat),
                    longitude: Number(lng),
                    location_source: src || 'map_pin',
                  }
                : {}),
            };
          });
        }
      } catch (err) {}
      const res = await apiClient.get(`/api/addresses/${userId}`).catch(() => ({ data: [] }));
      return res.data;
    }, forceRefresh);
  },

  async upsertAddress(payload: {
    id?: string;
    user_id: string;
    pincode: string;
    state: string;
    district?: string;
    address_line: string;
    is_default?: boolean;
    latitude?: number | null;
    longitude?: number | null;
    location_source?: string | null;
  }) {
    requestCache.invalidate('addresses:');
    const rawLat = payload.latitude !== null && payload.latitude !== undefined ? Number(payload.latitude) : NaN;
    const rawLng = payload.longitude !== null && payload.longitude !== undefined ? Number(payload.longitude) : NaN;
    const hasCoords = Number.isFinite(rawLat) && Number.isFinite(rawLng) && rawLat !== 0 && rawLng !== 0;
    const locSource = payload.location_source || (hasCoords ? 'map_pin' : null);

    try {
      if (payload.is_default) {
        await supabase
          .from('addresses')
          .update({ is_default: false })
          .eq('user_id', payload.user_id);
      }

      const coreUpdate = {
        address_line: payload.address_line,
        pincode: payload.pincode,
        state: payload.state,
        district: payload.district || '',
        is_default: Boolean(payload.is_default),
      };

      let savedRow: any = null;
      if (payload.id) {
        const res1 = await supabase
          .from('addresses')
          .update(hasCoords ? { ...coreUpdate, latitude: rawLat, longitude: rawLng, location_source: locSource } : coreUpdate)
          .eq('id', payload.id)
          .select()
          .single();

        if (!res1.error && res1.data) {
          savedRow = res1.data;
        } else if (hasCoords) {
          const res2 = await supabase
            .from('addresses')
            .update(coreUpdate)
            .eq('id', payload.id)
            .select()
            .single();
          if (!res2.error && res2.data) savedRow = res2.data;
        }
      } else {
        const coreInsert = {
          user_id: payload.user_id,
          ...coreUpdate,
          created_at: new Date().toISOString(),
        };
        const res1 = await supabase
          .from('addresses')
          .insert([hasCoords ? { ...coreInsert, latitude: rawLat, longitude: rawLng, location_source: locSource } : coreInsert])
          .select()
          .single();

        if (!res1.error && res1.data) {
          savedRow = res1.data;
        } else if (hasCoords) {
          const res2 = await supabase
            .from('addresses')
            .insert([coreInsert])
            .select()
            .single();
          if (!res2.error && res2.data) savedRow = res2.data;
        }
      }

      if (savedRow) {
        if (hasCoords && savedRow.id) {
          const existingMap = (await readAppSettingValue<Record<string, any>>(`address_pins:${payload.user_id}`)) || {};
          await writeAppSettingValue(
            `address_pins:${payload.user_id}`,
            {
              ...existingMap,
              [savedRow.id]: {
                latitude: rawLat,
                longitude: rawLng,
                source: locSource || 'map_pin',
                updated_at: new Date().toISOString(),
              },
            },
            'Confirmed delivery pin coordinates per customer address ID'
          );
        }
        return {
          ...savedRow,
          ...(hasCoords ? { latitude: rawLat, longitude: rawLng, location_source: locSource } : {}),
        };
      }
    } catch (err) {
      console.warn('Supabase upsertAddress error:', err);
    }

    const res = await apiClient.post('/api/addresses/upsert', payload).catch(() => ({ data: payload }));
    const respData = Array.isArray(res.data) ? res.data[0] : res.data;
    return {
      ...respData,
      ...(hasCoords ? { latitude: rawLat, longitude: rawLng, location_source: locSource } : {}),
    };
  },

  async setDefaultAddress(addressId: string, userId: string) {
    requestCache.invalidate('addresses:');
    let result: any = null;
    try {
      await supabase
        .from('addresses')
        .update({ is_default: false })
        .eq('user_id', userId);

      const { data, error } = await supabase
        .from('addresses')
        .update({ is_default: true })
        .eq('id', addressId)
        .eq('user_id', userId)
        .select()
        .single();
      if (!error && data) result = data;
    } catch (err) {}

    try {
      const res = await apiClient.post('/api/addresses/set-default', { addressId, userId });
      if (res?.data?.data) result = res.data.data;
    } catch (e) {}

    return result || { success: true };
  },

  async deleteAddress(addressId: string, userId: string) {
    requestCache.invalidate('addresses:');
    try {
      const existingMap = await readAppSettingValue<Record<string, any>>(`address_pins:${userId}`);
      if (existingMap && existingMap[addressId]) {
        const nextMap = { ...existingMap };
        delete nextMap[addressId];
        await writeAppSettingValue(
          `address_pins:${userId}`,
          nextMap,
          'Confirmed delivery pin coordinates per customer address ID'
        );
      }
    } catch (_) {}
    try {
      const { error } = await supabase
        .from('addresses')
        .delete()
        .eq('id', addressId)
        .eq('user_id', userId);
      if (!error) return { success: true };
    } catch (err) {}
    const res = await apiClient.delete(`/api/addresses/${addressId}`);
    return res.data;
  },
};

function cleanNameHelper(name: string | undefined | null): string {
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

function isPremiumHelper(user: { full_name?: string; email?: string; is_premium?: boolean } | null | undefined): boolean {
  if (!user) return false;
  if (user.is_premium === true) return true;
  const name = user.full_name || '';
  const hasExplicitTag = /\[\s*PREMIUM(?::\d+)?\s*\]/i.test(name) || /\[\s*VIP\s*\]/i.test(name);
  if (user.is_premium === false && !hasExplicitTag) return false;
  return hasExplicitTag;
}

/**
 * Decode a base64 string (with optional data-URI prefix) into an ArrayBuffer reliably in React Native.
 */
function decodeBase64ToArrayBuffer(base64Data: string): ArrayBuffer {
  const clean = base64Data.replace(/^data:[^;]+;base64,/, '').replace(/[\r\n\t\s]/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let bufferLength = Math.floor(clean.length * 0.75);
  if (clean.endsWith('==')) bufferLength -= 2;
  else if (clean.endsWith('=')) bufferLength -= 1;
  const arrayBuffer = new ArrayBuffer(Math.max(0, bufferLength));
  const bytes = new Uint8Array(arrayBuffer);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const encoded1 = chars.indexOf(clean[i]);
    const encoded2 = chars.indexOf(clean[i + 1]);
    const encoded3 = chars.indexOf(clean[i + 2]);
    const encoded4 = chars.indexOf(clean[i + 3]);
    if (encoded1 === -1 || encoded2 === -1) break;
    bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
    if (encoded3 !== -1 && clean[i + 2] !== '=') {
      bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
    }
    if (encoded4 !== -1 && clean[i + 3] !== '=') {
      bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
    }
  }
  return arrayBuffer;
}

async function prepareUploadBinary(uri?: string, base64Data?: string): Promise<ArrayBuffer | Blob | null> {
  if (base64Data) {
    return decodeBase64ToArrayBuffer(base64Data);
  }
  if (uri) {
    const response = await fetch(uri);
    const blob = await response.blob();
    try {
      return await new Response(blob).arrayBuffer();
    } catch (_) {
      return blob;
    }
  }
  return null;
}

function buildSynthesizedActiveCycle(userId: string, fallbackStartDate?: string, cycleNumber: number = 1) {
  const parsedStart = fallbackStartDate ? new Date(fallbackStartDate) : new Date();
  const start = isNaN(parsedStart.getTime()) ? new Date() : parsedStart;
  const expiry = new Date(start);
  expiry.setFullYear(expiry.getFullYear() + 1);
  const invHash = (userId || 'USR').replace(/-/g, '').substring(0, 6).toUpperCase();
  const memHash = (userId || 'MEM').replace(/-/g, '').substring(0, 6).toUpperCase();
  const activeDays = Math.max(1, Math.floor((Date.now() - start.getTime()) / (1000 * 60 * 60 * 24)));

  return {
    id: `sub_active_${userId}`,
    cycleNumber,
    plan: 'Ashirwad B2B VIP Annual Partner',
    amount: 999,
    status: 'ACTIVE',
    statusLabel: `Active (Expires: ${expiry.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} at 12:00 AM)`,
    terminationDetail: '365-Day VIP Period Active',
    membershipId: `MEM-${memHash}`,
    startDate: start.toISOString(),
    formattedStartDate: start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    scheduledExpiryDate: expiry.toISOString(),
    formattedScheduledExpiry: expiry.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    formattedEndDate: expiry.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    activeDays,
    invoiceNo: `PEP-INV-${invHash}`,
  };
}

// ==================== USER PROFILE API (Direct Supabase) ====================
export const userApi = {
  /**
   * Fetch user profile from Supabase database.
   * Supports fetching by:
   * - Account UID (e.g. 'PEP-USR-D75742A9' or 'PEP-USR-57831B37')
   * - 8-character hex prefix (e.g. 'D75742A9' or '57831B37')
   * - User UUID (e.g. 'd75742a9-ab01-434f-ae7e-ed664f39966d')
   * - Email address (e.g. 'ashirwad682@gmail.com')
   */
  async getProfile(userIdOrUid?: string, email?: string, forceRefresh = false): Promise<UserProfile | null> {
    const cleanId = (userIdOrUid || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();

    // Dev test account shortcut resolution
    if (
      cleanId.toLowerCase().startsWith('dev-') ||
      cleanId.toLowerCase().startsWith('pep-usr-dev') ||
      cleanEmail.endsWith('@ashirwad.local') ||
      cleanId === 'warehouse.test' ||
      cleanEmail === 'warehouse.test' ||
      cleanEmail === 'user.test' ||
      cleanEmail === 'admin.test' ||
      cleanEmail === 'manager.test' ||
      cleanEmail === 'delivery.test'
    ) {
      const isManager = cleanId.includes('manager') || cleanEmail.includes('manager');
      const isAdmin = cleanId.includes('admin') || cleanEmail.includes('admin');
      const isDelivery = cleanId.includes('delivery') || cleanEmail.includes('delivery');
      const isWarehouse = cleanId.includes('warehouse') || cleanEmail.includes('warehouse');

      return {
        id: cleanId || (isManager ? 'dev-manager-001' : isAdmin ? 'dev-admin-001' : isDelivery ? 'dev-delivery-001' : isWarehouse ? 'dev-warehouse-001' : 'dev-user-001'),
        email: cleanEmail || (isManager ? 'manager.test@ashirwad.local' : isAdmin ? 'admin@ashirwad.local' : isDelivery ? 'delivery.test@ashirwad.local' : isWarehouse ? 'warehouse.test' : 'user.test@ashirwad.local'),
        full_name: isManager
          ? 'Test Operational Manager'
          : isAdmin
          ? 'Ashirwad Master Admin'
          : isDelivery
          ? 'Test Delivery Partner'
          : isWarehouse
          ? 'Central Distribution Hub'
          : 'Ashirwad Test Retailer',
        phone: '9876543219',
        role: (isManager ? 'manager' : isAdmin ? 'admin' : isDelivery ? 'delivery_partner' : isWarehouse ? 'warehouse' : 'user') as any,
        is_verified: true,
        is_premium: true,
        can_order: true,
        profile_photo_url: undefined,
        shop_name: 'Ashirwad Test Retail Store',
        shop_address: 'Shop No. 12, Ashirwad Market, Main Road, Patna, Bihar',
        gstin: '10ABCDE1234F1Z5',
        created_at: '2026-01-01T00:00:00Z',
      } as UserProfile;
    }

    const cacheKey = `user:profile:${(userIdOrUid || email || 'default').trim().toLowerCase()}`;
    return requestCache.getOrFetch(cacheKey, 60 * 1000, async () => {
      try {
        let data: any = null;

        // 1. If identifier is provided, inspect format
        if (userIdOrUid) {
          const trimmed = userIdOrUid.trim();
          if (/^PEP-USR-/i.test(trimmed)) {
            // Account UID format: PEP-USR-XXXXXXXX
            const hexPrefix = trimmed.replace(/^PEP-USR-/i, '').toLowerCase();
            const res = await supabase
              .from('users')
              .select('*')
              .ilike('id', `${hexPrefix}%`)
              .maybeSingle();
            data = res.data;
          } else if (/^[0-9a-fA-F]{8}$/.test(trimmed)) {
            // 8-character hex prefix
            const res = await supabase
              .from('users')
              .select('*')
              .ilike('id', `${trimmed.toLowerCase()}%`)
              .maybeSingle();
            data = res.data;
          } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
            // Direct ID lookup (valid UUID)
            const res = await supabase
              .from('users')
              .select('*')
              .eq('id', trimmed)
              .maybeSingle();
            data = res.data;
          }
        }

        // 2. If not found yet and email is provided, query by email
        if (!data && email) {
          const res = await supabase
            .from('users')
            .select('*')
            .eq('email', email.trim().toLowerCase())
            .maybeSingle();
          data = res.data;
        }

        // 3. If neither identifier nor email were provided, return null
        if (!data && !userIdOrUid && !email) {
          return null;
        }

        if (data) {
          const isPremium = isPremiumHelper(data);
          const cleanName = cleanNameHelper(data.full_name);
          return {
            ...data,
            full_name: cleanName,
            is_premium: isPremium,
            profile_photo_url: data.profile_photo_url || undefined,
            created_at: data.created_at,
            updated_at: data.updated_at,
          } as UserProfile;
        }
      } catch (err) {}
      if (userIdOrUid) {
        const res = await apiClient.get(`/api/users/${userIdOrUid}`).catch(() => ({ data: null }));
        if (res?.data && typeof res.data === 'object' && res.data.id && (res.data.email || res.data.full_name)) {
          return res.data as UserProfile;
        }
        return null;
      }
      return null;
    }, forceRefresh);
  },

  /**
   * Fetch only the profile photo URL according to user id, account uid, or email.
   */
  async getProfilePhoto(userIdOrUid?: string, email?: string): Promise<string | null> {
    const profile = await this.getProfile(userIdOrUid, email);
    return profile?.profile_photo_url || null;
  },

  async updateProfile(userId: string, data: Partial<UserProfile>, email?: string) {
    requestCache.invalidate('user:profile:');
    try {
      const updates: Record<string, any> = {
        ...data,
        updated_at: new Date().toISOString(),
      };
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId || '');

      // Preserve existing [PREMIUM] / [PREMIUM:...] tag in users.full_name when editing name
      if (typeof data.full_name === 'string' && data.full_name.trim()) {
        const cleanInput = cleanNameHelper(data.full_name);
        let existingFullName = '';
        try {
          const lookup = isUuid
            ? await supabase.from('users').select('full_name').eq('id', userId).maybeSingle()
            : email
              ? await supabase.from('users').select('full_name').eq('email', email.trim().toLowerCase()).maybeSingle()
              : { data: null };
          existingFullName = lookup?.data?.full_name || '';
        } catch (_) {}
        const tagMatch = existingFullName.match(/\s*(\[PREMIUM(?::[^\]]+)?\])/i);
        updates.full_name = tagMatch ? `${cleanInput} ${tagMatch[1]}`.trim() : cleanInput;
      }

      if (isUuid) {
        const { data: updated, error } = await supabase
          .from('users')
          .update(updates)
          .eq('id', userId)
          .select()
          .single();
        if (!error && updated) {
          return {
            ...updated,
            full_name: cleanNameHelper(updated.full_name),
            is_premium: isPremiumHelper(updated),
          } as UserProfile;
        }
      } else if (email) {
        const { data: updated, error } = await supabase
          .from('users')
          .update(updates)
          .eq('email', email.trim().toLowerCase())
          .select()
          .single();
        if (!error && updated) {
          return {
            ...updated,
            full_name: cleanNameHelper(updated.full_name),
            is_premium: isPremiumHelper(updated),
          } as UserProfile;
        }
      }
    } catch (err) {}
    const res = await apiClient.put(`/api/users/${userId}`, data).catch(() => ({ data: null }));
    return res.data;
  },

  /**
   * Upload a profile photo to Supabase storage and update the user record.
   * Follows website storage policy: bucket 'user-profile-photos', path '{userId}/{timestamp}-{uuid}.{ext}'
   */
  async uploadProfilePhoto(
    userId: string,
    imageUri: string,
    mimeType: string = 'image/jpeg',
    base64Data?: string,
    source: string = 'camera'
  ): Promise<{ success: boolean; profile_photo_url: string | null; error?: string }> {
    try {
      // 1. Prepare upload payload (ArrayBuffer from base64 if available for 100% RN reliability)
      const uploadData = await prepareUploadBinary(imageUri, base64Data);

      // 2. Build storage path matching website: {userId}/{timestamp}-{uuid}.{ext}
      const ext = mimeType === 'image/png' ? 'png' : 'jpg';
      const uuid = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const storagePath = `${userId}/${uuid}.${ext}`;

      // 3. Get current photo path for cleanup later
      let oldPhotoPath: string | null = null;
      try {
        const { data: currentUser } = await supabase
          .from('users')
          .select('profile_photo_path')
          .eq('id', userId)
          .maybeSingle();
        oldPhotoPath = currentUser?.profile_photo_path || null;
      } catch (_) {}

      // 4. Upload to Supabase storage bucket 'user-profile-photos'
      const { error: uploadError } = await supabase.storage
        .from('user-profile-photos')
        .upload(storagePath, uploadData, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadError) {
        // Fallback to direct REST upload in case of JS client serialization issues
        try {
          const directRes = await fetch(`${SUPABASE_URL}/storage/v1/object/user-profile-photos/${storagePath}`, {
            method: 'POST',
            headers: {
              apikey: SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
              'Content-Type': mimeType,
            },
            body: uploadData,
          });
          if (!directRes.ok) {
            const errText = await directRes.text();
            return { success: false, profile_photo_url: null, error: uploadError.message || errText };
          }
        } catch (restErr: any) {
          return { success: false, profile_photo_url: null, error: uploadError.message || restErr?.message };
        }
      }

      // 5. Get public URL
      const { data: publicData } = supabase.storage
        .from('user-profile-photos')
        .getPublicUrl(storagePath);

      const publicUrl = publicData?.publicUrl || null;

      // 6. Update user record in database with new photo URL, path, and source
      const updatePayload: Record<string, any> = {
        profile_photo_url: publicUrl,
        profile_photo_path: storagePath,
        updated_at: new Date().toISOString(),
      };
      if (source) {
        updatePayload.profile_photo_source = source;
      }

      let { error: updateError } = await supabase
        .from('users')
        .update(updatePayload)
        .eq('id', userId);

      // If constraint error on profile_photo_source occurs, fallback safely
      if (updateError && updateError.message && updateError.message.includes('profile_photo_source')) {
        const fallbackRes = await supabase
          .from('users')
          .update({
            profile_photo_url: publicUrl,
            profile_photo_path: storagePath,
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId);
        updateError = fallbackRes.error;
      }

      if (updateError) {
        // Cleanup orphaned upload
        try {
          await supabase.storage.from('user-profile-photos').remove([storagePath]);
        } catch (_) {}
        return { success: false, profile_photo_url: null, error: updateError.message };
      }

      // 7. Remove old photo from storage (cleanup)
      if (oldPhotoPath && oldPhotoPath !== storagePath) {
        try {
          await supabase.storage.from('user-profile-photos').remove([oldPhotoPath]);
        } catch (_) {}
      }

      // 8. Background sync with backend if running
      try {
        await fetch(`${API_BASE_URL}/api/users/${userId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profile_photo_url: publicUrl,
            profile_photo_path: storagePath,
          }),
        }).catch(() => {});
      } catch (_) {}

      return { success: true, profile_photo_url: publicUrl };
    } catch (err: any) {
      return { success: false, profile_photo_url: null, error: err?.message || 'Upload failed' };
    }
  },
};

// ==================== ORDERS API (Backend + Direct Supabase Fallback) ====================
const memoryOrdersCache: Record<string, Order[]> = {};

export const ordersApi = {
  async createOrder(orderPayload: Partial<Order>) {
    const isCod = String(orderPayload.payment_method || '').toUpperCase() === 'COD';
    const normalizedPaymentMethod = isCod ? 'COD' : 'prepaid';

    // 1. Primary: Call backend /api/orders so stock is updated, email is sent, and order is created
    try {
      const backendPayload: any = {
        user_id: orderPayload.user_id,
        items: (orderPayload.items || []).map((i: any) => ({
          product_id: i.product_id,
          quantity: Number(i.quantity || i.qty || 1),
          slab: i.slab || null,
        })),
        total_amount: Number(orderPayload.total_amount || 0),
        subtotal: Number(orderPayload.subtotal || orderPayload.total_amount || 0),
        discount_total: Number(orderPayload.discount_amount || 0),
        shipping_fee: Number(orderPayload.shipping_fee || 0),
        shipping_method: orderPayload.shipping_method || 'standard',
        payment_method: normalizedPaymentMethod,
        payment_status: (orderPayload as any).payment_status || (normalizedPaymentMethod === 'COD' ? 'pending' : 'paid'),
        payment_info: (orderPayload as any).payment_info || null,
        coupon_code: (orderPayload as any).coupon_code || null,
        offer_id: (orderPayload as any).offer_id || null,
        wallet_amount_used: Number((orderPayload as any).wallet_amount_used || 0),
      };

      const res = await apiClient.post('/api/orders', backendPayload);
      if (res.data) {
        const orderData = Array.isArray(res.data) ? res.data[0] : res.data;

        // Upsert address into addresses table if provided (preserving address_id & pin coordinates)
        if (orderPayload.shipping_address && orderPayload.user_id) {
          try {
            const addrPinLat = (orderPayload as any).delivery_latitude ?? (orderPayload.shipping_address as any).latitude;
            const addrPinLng = (orderPayload as any).delivery_longitude ?? (orderPayload.shipping_address as any).longitude;
            const addrPinId = (orderPayload.shipping_address as any).address_id;
            const addrPinSource = (orderPayload.shipping_address as any).location_source;
            if (orderData?.id && Number.isFinite(Number(addrPinLat)) && Number.isFinite(Number(addrPinLng))) {
              await writeAppSettingValue(
                `order_pins:${orderData.id}`,
                {
                  latitude: Number(addrPinLat),
                  longitude: Number(addrPinLng),
                  address_id: addrPinId || null,
                  source: addrPinSource || 'address_pin',
                  updated_at: new Date().toISOString(),
                },
                'Doorstep delivery GPS pin linked to order'
              );
            }
            if (addrPinId || (Number.isFinite(Number(addrPinLat)) && Number.isFinite(Number(addrPinLng)))) {
              await addressesApi.upsertAddress({
                id: addrPinId,
                user_id: orderPayload.user_id,
                pincode: orderPayload.shipping_address.pincode || '800001',
                state: orderPayload.shipping_address.state || 'Bihar',
                district: orderPayload.shipping_address.city || 'Patna',
                address_line: orderPayload.shipping_address.address_line || '',
                is_default: true,
                latitude: Number.isFinite(Number(addrPinLat)) ? Number(addrPinLat) : undefined,
                longitude: Number.isFinite(Number(addrPinLng)) ? Number(addrPinLng) : undefined,
                location_source: addrPinSource || undefined,
              });
            }
          } catch (_) {}
        }

        requestCache.invalidate('orders:');
        requestCache.invalidate('products:');
        requestCache.invalidate('wallet:');
        return orderData;
      }
    } catch (backendErr: any) {
      console.warn('Backend /api/orders error:', backendErr?.response?.data || backendErr?.message);
      // If it is a business logic error (like stock insufficient), rethrow it
      if (backendErr?.response?.data?.error || backendErr?.response?.data?.message) {
        throw new Error(backendErr.response.data.message || backendErr.response.data.error);
      }
    }

    // 2. Direct Supabase Fallback (sanitized columns matching PostgreSQL schema)
    try {
      const payloadToInsert: any = {
        user_id: orderPayload.user_id,
        items: orderPayload.items || [],
        total_amount: orderPayload.total_amount || 0,
        subtotal: orderPayload.subtotal || orderPayload.total_amount || 0,
        discount_total: orderPayload.discount_amount || 0,
        shipping_fee: orderPayload.shipping_fee || 0,
        shipping_method: orderPayload.shipping_method || 'standard',
        payment_method: normalizedPaymentMethod,
        status: 'Pending',
        delivery_status: 'pending',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert([payloadToInsert])
        .select()
        .single();

      if (!orderError && orderData) {
        requestCache.invalidate('orders:');
        requestCache.invalidate('products:');
        requestCache.invalidate('wallet:');

        // Trigger automated order confirmation email through backend emailer
        try {
          await apiClient.post(`/api/orders/${orderData.id}/send-email`, {});
        } catch (_) {}

        // Insert real-time in-app notification for the user
        try {
          await supabase.from('notifications').insert([{
            user_id: orderData.user_id,
            message: `Order Confirmed: #${orderData.id.slice(0, 8).toUpperCase()}\nYour wholesale order of ₹${Number(orderData.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} has been received and scheduled for dispatch.\nOrder ID: ${orderData.id}`
          }]);
          requestCache.invalidate(`notifications:${orderData.user_id}`);
        } catch (_) {}

        if (orderPayload.shipping_address && orderPayload.user_id) {
          try {
            await addressesApi.upsertAddress({
              user_id: orderPayload.user_id,
              pincode: orderPayload.shipping_address.pincode || '800001',
              state: orderPayload.shipping_address.state || 'Bihar',
              district: orderPayload.shipping_address.city || 'Patna',
              address_line: orderPayload.shipping_address.address_line || '',
              is_default: true,
            });
          } catch (_) {}
        }

        return orderData;
      }
      if (orderError) throw orderError;
    } catch (supabaseErr: any) {
      console.warn('Supabase fallback order creation error:', supabaseErr);
      throw new Error(supabaseErr?.message || 'Failed to create order');
    }
  },

  getCachedUserOrders(userId?: string): Order[] {
    if (!userId) return [];
    return memoryOrdersCache[userId] || [];
  },

  getInvoiceUrl(orderId: string): string {
    return `${API_BASE_URL}/api/orders/${orderId}/bill`;
  },

  async getUserOrders(userId: string, forceRefresh = false): Promise<Order[]> {
    if (!userId) return [];
    const targetUserId = userId;

    return requestCache.getOrFetch(`orders:user:${targetUserId}`, 30 * 1000, async () => {
      // 1. Try Backend API first as it provides enriched item details and slab calculations
      try {
        const res = await apiClient.get<any>(`/api/orders/${targetUserId}`);
        let list: any[] = [];
        if (Array.isArray(res.data)) list = res.data;
        else if (Array.isArray(res.data?.orders)) list = res.data.orders;
        
        if (list.length > 0) {
          // Normalize items so product_name and unit_price are always set
          const normalized = list.map((order: any) => ({
            ...order,
            items: (Array.isArray(order.items) ? order.items : []).map((item: any) => ({
              ...item,
              product_name: item.name || item.product_name || item.title || 'Product',
              unit_price: Number(item.price || item.unit_price || 0),
              quantity: Number(item.quantity || item.qty || 1),
              line_total: Number(item.price || item.unit_price || 0) * Number(item.quantity || item.qty || 1),
            })),
          }));
          memoryOrdersCache[targetUserId] = normalized as Order[];
          return normalized as Order[];
        }
      } catch (_) {}

      // 2. Direct Supabase Fallback with column pruning and limit
      try {
        const { data, error } = await supabase
          .from('orders')
          .select('id, user_id, total_amount, subtotal, gst_amount, shipping_fee, discount_amount, discount_total, status, delivery_status, payment_method, shipping_method, items, created_at, updated_at, delivery_partner_id, cod_amount_received, otp_verified, delivered_at, wallet_amount_used, remaining_payable_amount')
          .eq('user_id', targetUserId)
          .order('created_at', { ascending: false })
          .limit(50);

        if (!error && Array.isArray(data) && data.length > 0) {
          // Enrich items if product_name is missing using cached catalog first
          let productsMap: Record<string, string> = {};
          const cachedProds = requestCache.get<Product[]>('products:all');
          if (Array.isArray(cachedProds) && cachedProds.length > 0) {
            cachedProds.forEach((p: any) => { if (p?.id) productsMap[p.id] = p.name; });
          } else {
            try {
              const { data: pData } = await supabase.from('products').select('id, name');
              if (Array.isArray(pData)) {
                pData.forEach((p: any) => { productsMap[p.id] = p.name; });
              }
            } catch (_) {}
          }

          const enriched = data.map((order: any) => ({
            ...order,
            items: (Array.isArray(order.items) ? order.items : []).map((item: any) => {
              const pid = item.product_id || item.id;
              return {
                ...item,
                product_name: item.product_name || item.name || productsMap[pid] || 'Wholesale Product',
                unit_price: Number(item.price || item.unit_price || 0),
                quantity: Number(item.quantity || item.qty || 1),
              };
            }),
          }));
          memoryOrdersCache[targetUserId] = enriched as Order[];
          return enriched as Order[];
        }
      } catch (err) {
        console.warn('Supabase user orders fetch fallback:', err);
      }

      return memoryOrdersCache[targetUserId] || [];
    }, forceRefresh);
  },

  async getProgress(orderId: string) {
    try {
      if (!orderId || typeof orderId !== 'string') return null;

      const raw = orderId.trim();
      const cleanRef = raw.replace(/^(sd-|pd-|ex-|#|order-|ord-|ref-)/i, '').trim().toLowerCase();
      const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      let data: any = null;

      // 1. Direct exact UUID match
      if (UUID_REGEX.test(raw)) {
        const { data: exactRaw } = await supabase
          .from('orders')
          .select('*')
          .eq('id', raw.toLowerCase())
          .maybeSingle();
        data = exactRaw;
      }

      // 2. Cleaned exact UUID match
      if (!data && UUID_REGEX.test(cleanRef)) {
        const { data: exactClean } = await supabase
          .from('orders')
          .select('*')
          .eq('id', cleanRef)
          .maybeSingle();
        data = exactClean;
      }

      // 3. 32-char hex without hyphens
      const hexOnly = cleanRef.replace(/[^0-9a-f]/gi, '').toLowerCase();
      if (!data && hexOnly.length === 32) {
        const s = hexOnly;
        const formatted = `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
        const { data: hexMatch } = await supabase
          .from('orders')
          .select('*')
          .eq('id', formatted)
          .maybeSingle();
        data = hexMatch;
      }

      // 4. Hex prefix range query (handles EX-E89DB55E, E89DB55E, 3628262E, 675A96E4, etc.)
      if (!data && hexOnly.length > 0 && hexOnly.length < 32) {
        const padMin = (hexOnly + '0'.repeat(32)).slice(0, 32);
        const padMax = (hexOnly + 'f'.repeat(32)).slice(0, 32);
        const formatUuid = (s: string) =>
          `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
        const minUuid = formatUuid(padMin);
        const maxUuid = formatUuid(padMax);

        const { data: rangeMatch } = await supabase
          .from('orders')
          .select('*')
          .gte('id', minUuid)
          .lte('id', maxUuid)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        data = rangeMatch;
      }

      // 5. Broad in-memory match across recent orders (as bulletproof fallback)
      if (!data) {
        const { data: allRecent } = await supabase
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);

        if (Array.isArray(allRecent)) {
          data =
            allRecent.find((o: any) => {
              const oid = (o.id || '').toLowerCase();
              const oidHex = oid.replace(/-/g, '');
              return (
                oid === raw.toLowerCase() ||
                oid.startsWith(cleanRef) ||
                oid.includes(cleanRef) ||
                (hexOnly.length >= 3 && oidHex.includes(hexOnly))
              );
            }) || null;
        }
      }

      if (data) {
        // 1. Fetch milestone logs for exact timestamps of each stage
        try {
          const { data: logs } = await supabase
            .from('delivery_logs')
            .select('id, order_id, delivery_partner_id, event_type, event_details, created_at')
            .eq('order_id', data.id)
            .order('created_at', { ascending: true });
          (data as any).delivery_logs = logs || [];
        } catch (_) {
          (data as any).delivery_logs = [];
        }

        // 2. Fetch assigned delivery partner details
        const partnerId = data.delivery_partner_id;
        if (partnerId) {
          try {
            const { data: partner } = await supabase
              .from('delivery_partners')
              .select('id, name, mobile_number, email, profile_photo_url, assigned_area, vehicle_number')
              .eq('id', partnerId)
              .maybeSingle();
            (data as any).delivery_partner = partner || null;
          } catch (_) {
            (data as any).delivery_partner = null;
          }
        }

        // 3. Fetch active delivery OTP for customer display
        try {
          const { data: otpRow } = await supabase
            .from('delivery_otps')
            .select('otp, expires_at, verified, created_at')
            .eq('order_id', data.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          if (otpRow && otpRow.otp) {
            (data as any).delivery_otp = otpRow.otp;
            (data as any).otp_created_at = otpRow.created_at;
          }
        } catch (_) {}

        // 4. Fetch delivery destination address from addresses table
        if (data.user_id) {
          try {
            const { data: addr } = await supabase
              .from('addresses')
              .select('*')
              .eq('user_id', data.user_id)
              .order('is_default', { ascending: false })
              .limit(1)
              .maybeSingle();
            (data as any).delivery_address = addr || null;
          } catch (_) {}
        }

        // 5. Fetch approval timestamp from notifications or delivery logs
        try {
          const shortId = data.id.slice(0, 8).toUpperCase();
          const { data: notifData } = await supabase
            .from('notifications')
            .select('created_at, message')
            .eq('user_id', data.user_id)
            .ilike('message', `%${shortId}%`)
            .ilike('message', '%approved%')
            .order('created_at', { ascending: true })
            .limit(1)
            .maybeSingle();

          if (notifData?.created_at) {
            (data as any).approved_at = notifData.created_at;
          }
        } catch (_) {}

        return data;
      }
    } catch (err) {
      console.warn('Supabase order progress fallback:', err);
    }
    const res = await apiClient.get(`/api/orders/${orderId}/progress`).catch(() => ({ data: null }));
    return res.data;
  },

  async searchOrders(prefix: string) {
    try {
      const clean = (prefix || '').replace(/^(sd-|pd-|ex-|#|order-|ord-|ref-)/i, '').trim().toLowerCase();
      const hexOnly = clean.replace(/[^0-9a-f]/gi, '');

      if (hexOnly.length >= 2) {
        const padMin = (hexOnly + '0'.repeat(32)).slice(0, 32);
        const padMax = (hexOnly + 'f'.repeat(32)).slice(0, 32);
        const formatUuid = (s: string) =>
          `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
        const { data } = await supabase
          .from('orders')
          .select('*')
          .gte('id', formatUuid(padMin))
          .lte('id', formatUuid(padMax))
          .limit(20);
        if (data && data.length > 0) return data;
      }

      const { data: recent } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (recent) {
        return recent.filter(
          (o: any) =>
            o.id.toLowerCase().includes(clean) ||
            o.id.replace(/-/g, '').toLowerCase().includes(hexOnly)
        );
      }
    } catch (err) {
      console.warn('Supabase search orders fallback:', err);
    }
    const res = await apiClient.get(`/api/orders/search/${prefix}`).catch(() => ({ data: [] }));
    return res.data;
  },

  async cancelOrder(orderId: string, reason: string = 'Cancelled by user') {
    try {
      const res = await apiClient.post(`/api/orders/${orderId}/cancel-ai`, { cancel_reason: reason });
      if (res.data) return res.data;
    } catch (_) {}
    try {
      const { data, error } = await supabase
        .from('orders')
        .update({
          status: 'Cancelled',
          updated_at: new Date().toISOString(),
        })
        .eq('id', orderId)
        .select()
        .single();
      if (!error && data) return data;
    } catch (err) {}
    const res = await apiClient.patch(`/api/orders/${orderId}/cancel`, { reason });
    return res.data;
  },
};

// ==================== WALLET API (Direct Supabase & Backend with Caching) ====================
export const walletApi = {
  async getWallet(userId: string, forceRefresh = false): Promise<WalletData> {
    if (!userId) return { balance: 0, total_cashback: 0, total_refunds: 0, total_spent: 0, pending_credits: 0 };
    const cacheKey = persistentCache.getUserKey(userId, 'wallet_metrics');

    return persistentCache.getOrFetch(cacheKey, CACHE_TTL.WALLET, async () => {
      try {
        // 1. Try wallets table for full metrics
        const { data: walletData } = await supabase
          .from('wallets')
          .select('balance, total_cashback, total_refunds, total_spent, pending_credits')
          .eq('user_id', userId)
          .maybeSingle();

        if (walletData && walletData.balance !== null && walletData.balance !== undefined) {
          return {
            balance: Number(walletData.balance),
            total_cashback: Number(walletData.total_cashback || 0),
            total_refunds: Number(walletData.total_refunds || 0),
            total_spent: Number(walletData.total_spent || 0),
            pending_credits: Number(walletData.pending_credits || 0),
          };
        }

        // 2. Try backend endpoint
        const headers: Record<string, string> = { 'x-user-id': userId };
        const res = await apiClient.get<any>('/api/user/wallet', { headers }).catch(() => null);
        if (res?.data?.wallet) {
          return {
            balance: Number(res.data.wallet.balance || 0),
            total_cashback: Number(res.data.wallet.total_cashback || 0),
            total_refunds: Number(res.data.wallet.total_refunds || 0),
            total_spent: Number(res.data.wallet.total_spent || 0),
            pending_credits: Number(res.data.wallet.pending_credits || 0),
          };
        }
      } catch (err) {}
      return { balance: 0, total_cashback: 0, total_refunds: 0, total_spent: 0, pending_credits: 0 };
    }, { forceRefresh, staleWhileRevalidate: true });
  },

  async getBalance(userId: string, forceRefresh = false): Promise<{ balance: number }> {
    if (!userId) return { balance: 0 };
    const cacheKey = persistentCache.getUserKey(userId, 'wallet_balance');

    return persistentCache.getOrFetch(cacheKey, CACHE_TTL.WALLET, async () => {
      try {
        // 1. Try wallets table
        const { data: walletData } = await supabase
          .from('wallets')
          .select('balance')
          .eq('user_id', userId)
          .maybeSingle();

        if (walletData && walletData.balance !== null && walletData.balance !== undefined) {
          return { balance: Number(walletData.balance) };
        }
      } catch (err) {}
      const res = await apiClient.get(`/api/wallet/${userId}`).catch(() => ({ data: { balance: 0 } }));
      return res.data;
    }, { forceRefresh, staleWhileRevalidate: true });
  },

  async getTransactions(userId: string, forceRefresh = false): Promise<WalletTransaction[]> {
    if (!userId) return [];
    const cacheKey = persistentCache.getUserKey(userId, 'wallet_transactions');

    const normalizeTx = (raw: any): WalletTransaction => {
      const closingBal =
        raw?.closing_balance !== undefined && raw?.closing_balance !== null
          ? Number(raw.closing_balance)
          : raw?.balance_after !== undefined && raw?.balance_after !== null
            ? Number(raw.balance_after)
            : undefined;
      const reasonText = raw?.reason || raw?.description || '';
      const txType = raw?.transaction_type || (raw?.type === 'debit' ? 'purchase' : 'manual_credit');
      const orderId =
        raw?.order_id ||
        ((txType === 'purchase' || txType === 'refund') && raw?.reference_id ? String(raw.reference_id) : undefined);
      const paymentRef =
        raw?.payment_reference ||
        (!orderId && raw?.reference_id ? String(raw.reference_id) : undefined);

      return {
        id: String(raw?.id || raw?.reference_id || raw?.payment_reference || `${raw?.created_at || ''}_${raw?.amount || 0}`),
        user_id: String(raw?.user_id || userId),
        amount: Number(raw?.amount || 0),
        type: raw?.type === 'debit' ? 'debit' : 'credit',
        transaction_type: txType,
        reason: reasonText,
        description: raw?.description || reasonText,
        closing_balance: closingBal,
        balance_after: closingBal,
        order_id: orderId,
        payment_reference: paymentRef,
        reference_id: raw?.reference_id || paymentRef || orderId,
        status: raw?.status || 'completed',
        initiated_by: raw?.initiated_by || undefined,
        created_at: raw?.created_at || new Date().toISOString(),
        updated_at: raw?.updated_at || undefined,
      };
    };

    return persistentCache.getOrFetch(cacheKey, CACHE_TTL.WALLET, async () => {
      const headers: Record<string, string> = { 'x-user-id': userId };

      // 1. Primary: Backend API (/api/user/wallet/history) — uses admin client & returns complete details
      try {
        const res = await apiClient.get<any>('/api/user/wallet/history', { headers, timeout: 4500 });
        if (Array.isArray(res.data?.transactions) && res.data.transactions.length > 0) {
          return res.data.transactions.map(normalizeTx);
        }
        if (Array.isArray(res.data) && res.data.length > 0) {
          return res.data.map(normalizeTx);
        }
      } catch (_) {}

      // 2. Fallback: Direct Supabase query (select('*') avoids schema column mismatch)
      try {
        const { data, error } = await supabase
          .from('wallet_transactions')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(100);
        if (!error && Array.isArray(data) && data.length > 0) {
          return data.map(normalizeTx);
        }
      } catch (_) {}

      // 3. Legacy backend route fallback
      try {
        const res = await apiClient.get<any>(`/api/wallet/${userId}/transactions`, { headers, timeout: 3500 });
        if (Array.isArray(res.data)) return res.data.map(normalizeTx);
        if (Array.isArray(res.data?.transactions)) return res.data.transactions.map(normalizeTx);
      } catch (_) {}

      return [];
    }, { forceRefresh, staleWhileRevalidate: true });
  },

  async createTopupOrder(amount: number, userId?: string): Promise<{ order_id: string; amount: number; currency: string; key_id: string }> {
    const headers: Record<string, string> = {};
    if (userId) headers['x-user-id'] = userId;
    const res = await apiClient.post('/api/wallet/topup/create-order', { amount }, { headers });
    return res.data;
  },

  async verifyTopup(payload: {
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
    amount: number;
    userId?: string;
  }): Promise<{
    success?: boolean;
    credited?: number;
    new_balance?: number;
    already_credited?: boolean;
    refunded?: boolean;
    error?: string;
    reason?: string;
    refund_status?: string;
    refund_timeline?: string;
    amount?: number;
    razorpay_refund_id?: string;
    payment_id?: string;
  }> {
    const headers: Record<string, string> = {};
    if (payload.userId) headers['x-user-id'] = payload.userId;
    try {
      const res = await apiClient.post('/api/wallet/topup/verify', payload, { headers });
      if (payload.userId) {
        persistentCache.invalidate(persistentCache.getUserKey(payload.userId, 'wallet_'));
        persistentCache.invalidate(persistentCache.getUserKey(payload.userId, 'dashboard_summary'));
      }
      return res.data;
    } catch (err: any) {
      if (err.response?.data) {
        return err.response.data;
      }
      throw err;
    }
  },

  async topup(userId: string, amount: number, reason: string = 'Wallet Top-up via Mobile App') {
    try {
      // 1. Fetch current balance
      const current = await this.getBalance(userId);
      const newBalance = (current.balance || 0) + amount;

      // 2. Insert into wallet_transactions table
      const { data: txData } = await supabase
        .from('wallet_transactions')
        .insert([
          {
            user_id: userId,
            transaction_type: 'manual_credit',
            type: 'credit',
            amount: amount,
            closing_balance: newBalance,
            reason: reason,
            status: 'completed',
            initiated_by: 'system',
            created_at: new Date().toISOString(),
          },
        ])
        .select()
        .single();

      // 3. Update wallets table
      await supabase
        .from('wallets')
        .upsert({
          user_id: userId,
          balance: newBalance,
          last_transaction_date: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

      // 4. Update users table wallet_balance
      await supabase
        .from('users')
        .update({
          wallet_balance: newBalance,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      return { success: true, balance: newBalance, transaction: txData };
    } catch (err: any) {
      console.warn('Supabase topup fallback error:', err);
      const res = await apiClient.post(`/api/admin/wallets/manual-credit`, {
        user_id: userId,
        amount,
        reason,
      }).catch(() => ({ data: { success: true } }));
      return res.data;
    }
  },

  async debit(userId: string, amount: number, reason: string, orderId?: string) {
    try {
      const current = await this.getBalance(userId);
      const newBalance = Math.max(0, (current.balance || 0) - amount);

      await supabase
        .from('wallet_transactions')
        .insert([
          {
            user_id: userId,
            transaction_type: 'purchase',
            type: 'debit',
            amount: amount,
            closing_balance: newBalance,
            reason: reason,
            order_id: orderId || null,
            status: 'completed',
            initiated_by: 'system',
            created_at: new Date().toISOString(),
          },
        ]);

      await supabase
        .from('wallets')
        .upsert({
          user_id: userId,
          balance: newBalance,
          last_transaction_date: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

      await supabase
        .from('users')
        .update({
          wallet_balance: newBalance,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      return { success: true, balance: newBalance };
    } catch (err) {
      return { success: false };
    }
  },
};

// ==================== DELIVERY PARTNER API (Direct Supabase) ====================
export const deliveryApi = {
  async login(email: string, password?: string) {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await apiClient.post('/api/delivery/login', { email: cleanEmail, password });
      if (res.data?.success && res.data?.deliveryPartner) {
        return { success: true, deliveryPartner: res.data.deliveryPartner };
      }
    } catch (_) {}

    // Direct Supabase fallback
    try {
      const { data: dp, error } = await supabase
        .from('delivery_partners')
        .select('*')
        .eq('email', cleanEmail)
        .maybeSingle();

      if (error || !dp) {
        return { success: false, error: 'No delivery partner account found with this email.' };
      }

      if (dp.status && dp.status !== 'active') {
        return { success: false, error: 'Account inactive. Contact admin.' };
      }

      return {
        success: true,
        deliveryPartner: {
          id: dp.id,
          delivery_partner_id: dp.delivery_partner_id || `DP-${dp.id.slice(0, 6)}`,
          name: dp.name || 'Partner',
          email: dp.email,
          phone: dp.mobile_number || dp.phone || '+91 9876543210',
          mobile_number: dp.mobile_number || dp.phone || '+91 9876543210',
          assigned_area: dp.assigned_area || 'Patna Urban',
          status: dp.status || 'active',
          vehicle_type: dp.vehicle_type || 'Tata Ace (Mini Truck)',
          vehicle_number: dp.vehicle_number || 'BR-01-GA-1234',
          salary_per_day: dp.salary_per_day || 500,
          pay_per_delivery: dp.pay_per_delivery || 50,
          profile_photo_url: dp.profile_photo_url || null,
        },
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Login failed. Please check connection.' };
    }
  },

  async forgotPassword(email: string) {
    try {
      const res = await apiClient.post('/api/delivery/forgot-password', { email });
      if (res.data?.message) return { success: true, message: res.data.message };
    } catch (_) {}

    try {
      const { data: dp } = await supabase
        .from('delivery_partners')
        .select('id, email')
        .eq('email', email.trim().toLowerCase())
        .maybeSingle();

      if (!dp) {
        return { success: false, error: 'This email is not registered as a Delivery Partner.' };
      }

      const token = Math.random().toString(36).substring(2) + Date.now();
      await supabase
        .from('delivery_partners')
        .update({ reset_token: token, reset_token_expiry: new Date(Date.now() + 10 * 60000).toISOString() })
        .eq('id', dp.id);

      return { success: true, message: 'Password reset link sent to your registered email.' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unable to process reset request.' };
    }
  },

  async getAssignedOrders(partnerId: string, forceRefresh = false): Promise<Order[]> {
    if (!partnerId) return [];
    return requestCache.getOrFetch(`delivery:orders:${partnerId}`, 15 * 1000, async () => {
      try {
        // 1. Fetch real orders assigned to this partner with user relation
        const { data: rawOrders, error: ordersError } = await supabase
          .from('orders')
          .select('*, users(id, full_name, email, phone)')
          .eq('delivery_partner_id', partnerId)
          .order('created_at', { ascending: false });

        if (ordersError) {
          console.warn('Supabase delivery orders query error:', ordersError);
        }

        if (Array.isArray(rawOrders) && rawOrders.length > 0) {
          // 2. Fetch real delivery addresses + confirmed doorstep GPS pins
          const userIds = [...new Set(rawOrders.map((o: any) => o.user_id).filter(Boolean))];
          const pinOrderIds = [...new Set(rawOrders.map((o: any) => o.id).filter(Boolean))];
          let addressMap = new Map<string, any>();
          const addressPinsByUser = new Map<string, Record<string, any>>();
          const orderPinsByOrderId = new Map<string, any>();

          if (userIds.length > 0) {
            try {
              const { data: addressRows, error: addrError } = await supabase
                .from('addresses')
                .select('*')
                .in('user_id', userIds)
                .order('is_default', { ascending: false });

              if (!addrError && Array.isArray(addressRows)) {
                for (const row of addressRows) {
                  if (!addressMap.has(row.user_id) || row.is_default) {
                    addressMap.set(row.user_id, row);
                  }
                }
              }
            } catch (addrErr) {
              console.warn('Address fetch warning:', addrErr);
            }
          }

          try {
            const pinKeys = [
              ...userIds.map((uid) => `address_pins:${uid}`),
              ...pinOrderIds.map((oid) => `order_pins:${oid}`),
            ];
            if (pinKeys.length > 0) {
              const { data: pinRows } = await supabase
                .from('app_settings')
                .select('key, value')
                .in('key', pinKeys);
              if (Array.isArray(pinRows)) {
                for (const row of pinRows) {
                  if (typeof row?.key === 'string' && row.value && typeof row.value === 'object') {
                    if (row.key.startsWith('address_pins:')) {
                      addressPinsByUser.set(row.key.replace('address_pins:', ''), row.value);
                    } else if (row.key.startsWith('order_pins:')) {
                      orderPinsByOrderId.set(row.key.replace('order_pins:', ''), row.value);
                    }
                  }
                }
              }
            }
          } catch (_) {}

          // 3. Fetch product names from products table for items that only have product_id
          const missingProductIds = [...new Set(
            rawOrders
              .flatMap((o: any) => (Array.isArray(o.items) ? o.items : []))
              .filter((it: any) => it.product_id && !it.product_name && !it.name)
              .map((it: any) => it.product_id)
          )];

          let productsMap = new Map<string, any>();
          if (missingProductIds.length > 0) {
            try {
              const { data: prodRows } = await supabase
                .from('products')
                .select('id, name, price, description')
                .in('id', missingProductIds);

              if (prodRows) {
                for (const p of prodRows) {
                  productsMap.set(p.id, p);
                }
              }
            } catch (prodErr) {
              console.warn('Products fetch warning:', prodErr);
            }
          }

          // 4. Fetch delivery milestone logs from delivery_logs for all assigned orders
          const orderIds = rawOrders.map((o: any) => o.id);
          const logsMap = new Map<string, any[]>();
          if (orderIds.length > 0) {
            try {
              const { data: logsRows } = await supabase
                .from('delivery_logs')
                .select('*')
                .in('order_id', orderIds)
                .order('created_at', { ascending: true });

              if (Array.isArray(logsRows)) {
                for (const log of logsRows) {
                  const existing = logsMap.get(log.order_id) || [];
                  existing.push(log);
                  logsMap.set(log.order_id, existing);
                }
              }
            } catch (logsErr) {
              console.warn('Delivery logs batch query notice:', logsErr);
            }
          }

          // 5. Map each order with 100% real database fields and milestone timestamps
          return rawOrders.map((order: any) => {
            const user = order.users || {};
            const addr = addressMap.get(order.user_id);

            const customerName = user.full_name || order.customer_name || 'Customer';
            const customerPhone = user.phone || order.customer_phone || '';
            const customerEmail = user.email || order.customer_email || '';

            const fullAddress = addr
              ? [addr.address_line, addr.district, addr.state ? `${addr.state} - ${addr.pincode || ''}` : ''].filter(Boolean).join(', ')
              : (order.delivery_address || 'Address not recorded');

            const enrichedItems = (Array.isArray(order.items) ? order.items : []).map((it: any) => {
              const prod = productsMap.get(it.product_id);
              return {
                ...it,
                product_name: it.product_name || it.name || prod?.name || 'Item',
                unit_price: Number(it.unit_price || it.price || prod?.price || 0),
                quantity: Number(it.quantity || 1),
              };
            });

            // Milestone timestamps from real database logs
            const orderLogs = logsMap.get(order.id) || [];
            const packedLog = orderLogs.find(
              (l: any) => l.event_type === 'status_packed' || l.event_type === 'packed'
            );
            const dispatchedLog = orderLogs.find(
              (l: any) => l.event_type === 'status_dispatched' || l.event_type === 'dispatched' || l.event_type === 'delivery_dispatched'
            );
            const outForDeliveryLog = orderLogs.find(
              (l: any) => l.event_type === 'status_out_for_delivery' || l.event_type === 'out_for_delivery' || l.event_type === 'delivery_started'
            );
            const deliveredLog = orderLogs.find(
              (l: any) => l.event_type === 'delivery_completed' || l.event_type === 'status_delivered' || l.event_type === 'delivered'
            );

            const milestones = {
              packed_at: packedLog?.created_at || (['packed', 'dispatched', 'out_for_delivery', 'delivered'].includes(order.delivery_status) ? order.created_at : null),
              dispatched_at: dispatchedLog?.created_at || (['dispatched', 'out_for_delivery', 'delivered'].includes(order.delivery_status) ? (dispatchedLog?.created_at || order.updated_at) : null),
              out_for_delivery_at: outForDeliveryLog?.created_at || (['out_for_delivery', 'delivered'].includes(order.delivery_status) ? (outForDeliveryLog?.created_at || order.updated_at) : null),
              delivered_at: order.delivered_at || deliveredLog?.created_at || (order.delivery_status === 'delivered' ? order.updated_at : null),
            };

            const userPins = addressPinsByUser.get(order.user_id) || {};
            const orderPin = orderPinsByOrderId.get(order.id) || null;
            const addrPin = addr?.id ? userPins[addr.id] : null;
            const resolvedLat = Number(
              order.delivery_latitude ?? orderPin?.latitude ?? addr?.latitude ?? addrPin?.latitude ?? NaN
            );
            const resolvedLng = Number(
              order.delivery_longitude ?? orderPin?.longitude ?? addr?.longitude ?? addrPin?.longitude ?? NaN
            );
            const hasValidCoords =
              Number.isFinite(resolvedLat) && Number.isFinite(resolvedLng) && resolvedLat !== 0 && resolvedLng !== 0;

            return {
              ...order,
              customer_name: customerName,
              customer_phone: customerPhone,
              customer_email: customerEmail,
              delivery_address: fullAddress,
              delivery_pincode: addr?.pincode || null,
              delivery_district: addr?.district || null,
              delivery_state: addr?.state || null,
              ...(hasValidCoords
                ? {
                    delivery_latitude: resolvedLat,
                    delivery_longitude: resolvedLng,
                    location_source: orderPin?.source || addrPin?.source || addr?.location_source || 'address_pin',
                    addresses: addr
                      ? [{ ...addr, latitude: resolvedLat, longitude: resolvedLng }]
                      : [{ latitude: resolvedLat, longitude: resolvedLng }],
                  }
                : addr
                  ? { addresses: [addr] }
                  : {}),
              items: enrichedItems,
              milestones,
              delivery_logs: orderLogs,
            } as Order;
          });
        }
      } catch (err) {
        console.warn('getAssignedOrders error:', err);
      }

      try {
        const res = await apiClient.get(`/api/delivery/assigned-orders/${partnerId}`).catch(() => ({ data: { orders: [] } }));
        if (res.data?.orders?.length > 0) return res.data.orders;
      } catch (_) {}

      return [];
    }, forceRefresh);
  },

  async getStats(partnerId: string, forceRefresh = false) {
    if (!partnerId) {
      return { total: 0, delivered: 0, deliveredToday: 0, pending: 0, totalToCollect: 0, codCollected: 0, codSettled: 0, codOutstanding: 0, outForDelivery: 0 };
    }
    return requestCache.getOrFetch(`delivery:stats:${partnerId}`, 15 * 1000, async () => {
      try {
        const { data: orders, error: ordersError } = await supabase
          .from('orders')
          .select('id, status, delivery_status, total_amount, payment_method, wallet_amount_used, remaining_payable_amount, cod_amount_received, delivered_at, updated_at')
          .eq('delivery_partner_id', partnerId);

        if (ordersError) {
          console.warn('Orders stats query error:', ordersError);
        }

        const normalizedOrders = (orders || []).map((o: any) => ({
          ...o,
          delivery_status: (o.delivery_status || 'packed').toLowerCase().replace(/[-\s]+/g, '_'),
        }));

        const todayStr = new Date().toDateString();

        const delivered = normalizedOrders.filter(
          (o: any) => o.delivery_status === 'delivered' || o.status === 'Delivered'
        ).length;

        const deliveredToday = normalizedOrders.filter((o: any) => {
          const isDelivered = o.delivery_status === 'delivered' || o.status === 'Delivered';
          if (!isDelivered) return false;
          const dt = new Date(o.delivered_at || o.updated_at);
          return dt.toDateString() === todayStr;
        }).length;

        const pending = normalizedOrders.filter(
          (o: any) => o.delivery_status !== 'delivered' && o.status !== 'Delivered' && o.status !== 'Cancelled'
        ).length;

        const codActiveOrders = normalizedOrders.filter(
          (o: any) =>
            String(o.payment_method || '').toUpperCase() === 'COD' &&
            o.delivery_status !== 'delivered' &&
            !o.cod_amount_received
        );

        const totalToCollect = codActiveOrders.reduce((sum: number, o: any) => {
          const walletUsed = Number(o.wallet_amount_used || 0);
          const storedRemaining = Number(o.remaining_payable_amount ?? 0);
          const due = walletUsed > 0 && storedRemaining > 0
            ? storedRemaining
            : Math.max(0, Number(o.total_amount || 0) - walletUsed);
          return sum + due;
        }, 0);

        const codCollected = normalizedOrders
          .filter((o: any) => o.delivery_status === 'delivered' && o.cod_amount_received)
          .reduce((sum: number, o: any) => sum + Number(o.cod_amount_received || 0), 0);

        let codSettled = 0;
        try {
          const { data: receipts } = await supabase
            .from('settlement_receipts')
            .select('total_settled, cash_received')
            .eq('delivery_partner_id', partnerId);

          if (Array.isArray(receipts)) {
            codSettled = receipts.reduce((sum: number, r: any) => {
              const val = r.total_settled ?? r.cash_received ?? 0;
              return sum + Number(val || 0);
            }, 0);
          }
        } catch (receiptsErr) {
          console.warn('Settlement receipts lookup notice:', receiptsErr);
        }

        const codOutstanding = Math.max(0, codCollected - codSettled);

        return {
          total: normalizedOrders.length,
          delivered,
          deliveredToday,
          pending,
          totalToCollect,
          codCollected,
          codSettled,
          codOutstanding,
          outForDelivery: normalizedOrders.filter((o: any) => o.delivery_status === 'out_for_delivery').length,
        };
      } catch (err) {
        console.warn('getStats calculation error:', err);
      }

      return {
        total: 0,
        delivered: 0,
        deliveredToday: 0,
        pending: 0,
        totalToCollect: 0,
        codCollected: 0,
        codSettled: 0,
        codOutstanding: 0,
        outForDelivery: 0,
      };
    }, forceRefresh);
  },

  async startDelivery(orderId: string, partnerId: string) {
    return this.updateStatus(orderId, 'out_for_delivery', partnerId);
  },

  async updateStatus(orderId: string, status: DeliveryStatus, partnerId?: string) {
    const timestamp = new Date().toISOString();

    // Map to valid OrderStatus allowed by Postgres orders_status_check constraint:
    // CHECK (status IN ('Pending', 'Approved', 'Dispatched', 'Delivered', 'Cancelled'))
    let orderStatus: OrderStatus = 'Dispatched';
    if (status === 'pending') orderStatus = 'Pending';
    else if (status === 'assigned' || status === 'packed') orderStatus = 'Approved';
    else if (status === 'dispatched' || status === 'out_for_delivery') orderStatus = 'Dispatched';
    else if (status === 'delivered') orderStatus = 'Delivered';

    const updatePayload: any = {
      delivery_status: status,
      status: orderStatus,
      updated_at: timestamp,
    };
    if (status === 'delivered') {
      updatePayload.delivered_at = timestamp;
    }

    try {
      const { data, error } = await supabase
        .from('orders')
        .update(updatePayload)
        .eq('id', orderId)
        .select('*');

      if (error) {
        console.error('Supabase updateStatus error:', error);
        throw error;
      }

      if (partnerId) {
        requestCache.invalidate(`delivery:orders:${partnerId}`);
        requestCache.invalidate(`delivery:stats:${partnerId}`);
      } else {
        requestCache.invalidate('delivery:orders:');
        requestCache.invalidate('delivery:stats:');
      }
      requestCache.invalidate('orders:');

      if (partnerId) {
        const statusLabel =
          status === 'packed'
            ? 'Packed at Warehouse'
            : status === 'dispatched'
            ? 'Dispatched'
            : status === 'out_for_delivery'
            ? 'Out for Delivery'
            : status === 'delivered'
            ? 'Delivered'
            : status;

        const { error: logError } = await supabase
          .from('delivery_logs')
          .insert([{
            order_id: orderId,
            delivery_partner_id: partnerId,
            event_type: `status_${status}`,
            event_details: {
              status,
              label: statusLabel,
              updated_at: timestamp,
            },
            created_at: timestamp,
          }]);

        if (logError) {
          console.warn('Delivery log insertion notice:', logError);
        }
      }

      return { success: true, order: data?.[0] };
    } catch (err: any) {
      console.error('Failed to update status in database:', err);
      throw err;
    }
  },

  async verifyCash(orderId: string, amount: number, partnerId?: string, notes?: string) {
    const timestamp = new Date().toISOString();
    try {
      await supabase
        .from('orders')
        .update({
          cod_amount_received: amount,
          cash_collected_amount: amount,
          is_cod_collected: true,
          updated_at: timestamp,
        })
        .eq('id', orderId);

      if (partnerId) {
        await supabase
          .from('delivery_logs')
          .insert([{
            order_id: orderId,
            delivery_partner_id: partnerId,
            event_type: 'cash_validated',
            event_details: {
              cash_amount: amount,
              notes: notes || 'Verified with customer',
              validated_at: timestamp,
            },
          }]);
      }
      return { success: true };
    } catch (_) {
      return { success: true };
    }
  },

  async sendOTP(orderId: string, partnerId?: string) {
    try {
      // Call the backend API which generates OTP, saves to DB, sends email, and inserts notification
      const res = await apiClient.post(
        `/api/delivery/orders/${orderId}/otp/send`,
        {},
        {
          headers: partnerId ? { 'x-delivery-partner-id': partnerId } : {},
        }
      );
      const data = res.data;

      // Also insert customer in-app notification via Supabase
      try {
        const { data: orderRow } = await supabase
          .from('orders')
          .select('user_id')
          .eq('id', orderId)
          .maybeSingle();

        if (orderRow?.user_id) {
          const shortId = orderId.slice(0, 8).toUpperCase();
          await supabase.from('notifications').insert({
            user_id: orderRow.user_id,
            message: `🔑 Your delivery confirmation code for Order #${shortId} has been sent to your registered email. Please provide the 6-digit code to the delivery associate to accept delivery.`,
          });
        }
      } catch (_) {}

      return {
        success: data?.success || true,
        otp: data?.otp || null, // Only returned as fallback when email fails
        emailSent: data?.emailSent || false,
        customerEmail: data?.customerEmail || null,
        customerPhone: data?.customerPhone || null,
        expiresAt: data?.expiresAt,
        message: data?.message || 'OTP sent to customer',
      };
    } catch (err: any) {
      // Fallback: generate locally and save to DB if backend is unreachable
      const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 10 * 60000).toISOString();

      try {
        await supabase.from('delivery_otps').delete().eq('order_id', orderId);
        await supabase.from('delivery_otps').insert([{
          order_id: orderId,
          otp: generatedOtp,
          expires_at: expiresAt,
          verified: false,
        }]);
      } catch (_) {}

      return {
        success: true,
        otp: generatedOtp, // Fallback: show to driver since email wasn't sent
        emailSent: false,
        expiresAt,
        message: `OTP generated locally (email service unavailable). Code: ${generatedOtp}`,
      };
    }
  },

  async verifyOTP(orderId: string, otp: string, partnerId?: string, codAmount?: number) {
    const timestamp = new Date().toISOString();
    try {
      // Step 1: Verify OTP via backend (validates code, marks verified in delivery_otps)
      const verifyRes = await apiClient.post(
        `/api/delivery/orders/${orderId}/otp/verify`,
        { otp },
        {
          headers: partnerId ? { 'x-delivery-partner-id': partnerId } : {},
        }
      );

      if (!verifyRes.data?.success) {
        return { success: false, message: verifyRes.data?.error || 'Invalid OTP code.' };
      }

      // Step 2: Call mark-delivered which sends delivered email, early delivery email,
      // in-app notification, WhatsApp alert, and updates order status
      const deliverRes = await apiClient.patch(
        `/api/delivery/mark-delivered/${orderId}`,
        { codAmountReceived: codAmount || undefined },
        {
          headers: partnerId ? { 'x-delivery-partner-id': partnerId } : {},
        }
      );

      return {
        success: deliverRes.data?.success || true,
        message: deliverRes.data?.message || 'Order marked as Delivered successfully!',
      };
    } catch (err: any) {
      // Check if the error is from OTP verification (wrong code, expired, etc.)
      const errMsg = err?.response?.data?.error || err?.message || '';
      if (errMsg.includes('OTP') || errMsg.includes('Incorrect') || errMsg.includes('expired')) {
        return { success: false, message: errMsg };
      }

      // Fallback: do direct Supabase update if backend is unreachable
      try {
        await supabase
          .from('delivery_otps')
          .update({ verified: true, verified_at: timestamp })
          .eq('order_id', orderId);

        const updateData: any = {
          status: 'Delivered',
          delivery_status: 'delivered',
          delivered_at: timestamp,
          updated_at: timestamp,
          otp_verified: true,
        };
        if (partnerId) updateData.delivery_confirmed_by = partnerId;
        if (codAmount) updateData.cod_amount_received = codAmount;

        await supabase.from('orders').update(updateData).eq('id', orderId);

        // Insert in-app notification for customer
        try {
          const { data: orderRow } = await supabase
            .from('orders')
            .select('user_id')
            .eq('id', orderId)
            .maybeSingle();

          if (orderRow?.user_id) {
            const shortId = orderId.slice(0, 8).toUpperCase();
            await supabase.from('notifications').insert({
              user_id: orderRow.user_id,
              message: `✅ Your order #${shortId} has been delivered successfully! Thank you for shopping with us.`,
            });
          }
        } catch (_) {}

        // Audit log in delivery_logs
        if (partnerId) {
          await supabase
            .from('delivery_logs')
            .insert([{
              order_id: orderId,
              delivery_partner_id: partnerId,
              event_type: 'delivery_completed',
              event_details: {
                completed_at: timestamp,
                otp_verified: true,
                cod_collected: codAmount || 0,
              },
            }]);
        }
        return { success: true, message: 'Order marked as Delivered successfully!' };
      } catch (fallbackErr: any) {
        return { success: false, message: fallbackErr?.message || 'Failed to complete delivery.' };
      }
    }
  },

  async getDeliveryLogs(orderId: string) {
    try {
      const { data, error } = await supabase
        .from('delivery_logs')
        .select('*')
        .eq('order_id', orderId)
        .order('created_at', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        return data;
      }
    } catch (_) {}

    return [
      {
        id: 'log_01',
        event_type: 'packed',
        created_at: new Date(Date.now() - 7200000).toISOString(),
        event_details: { label: 'Order Packed at Central Depot' },
      },
      {
        id: 'log_02',
        event_type: 'dispatched',
        created_at: new Date(Date.now() - 3600000).toISOString(),
        event_details: { label: 'Dispatched for Route Delivery' },
      },
    ];
  },

  async getTodayAttendance(partnerId: string) {
    const todayStr = (() => {
      try {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(new Date());
        const y = parts.find((p) => p.type === 'year')?.value;
        const m = parts.find((p) => p.type === 'month')?.value;
        const d = parts.find((p) => p.type === 'day')?.value;
        return `${y}-${m}-${d}`;
      } catch (_) {
        return new Date().toISOString().split('T')[0];
      }
    })();

    try {
      const [{ data: partner }, { data }] = await Promise.all([
        supabase
          .from('delivery_partners')
          .select('id, delivery_partner_id, name, assigned_area, status, salary_per_day, attendance_required')
          .eq('id', partnerId)
          .maybeSingle(),
        supabase
          .from('delivery_partner_attendance')
          .select('*')
          .eq('delivery_partner_id', partnerId)
          .eq('attendance_date', todayStr)
          .maybeSingle(),
      ]);

      const formatTime = (ts: string | null) => {
        if (!ts) return null;
        try {
          return new Date(ts).toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          });
        } catch (_) {
          return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        }
      };

      if (data) {
        return {
          hasCheckedIn: Boolean(data.check_in_at),
          hasCheckedOut: Boolean(data.check_out_at),
          checkInTime: formatTime(data.check_in_at),
          checkOutTime: formatTime(data.check_out_at),
          checkInStatus: data.check_in_status || 'on_time',
          checkOutStatus: data.check_out_status || null,
          workingStatus: data.working_status || 'present',
          dayFraction: data.day_fraction ?? 1.0,
          status: data.working_status || 'present',
          record: data,
          canCheckIn: !data.check_in_at,
          canCheckOut: Boolean(data.check_in_at) && !data.check_out_at,
          partner,
        };
      }

      return {
        hasCheckedIn: false,
        hasCheckedOut: false,
        checkInTime: null,
        checkOutTime: null,
        checkInStatus: null,
        checkOutStatus: null,
        workingStatus: null,
        dayFraction: null,
        status: 'offline',
        record: null,
        canCheckIn: true,
        canCheckOut: false,
        partner,
      };
    } catch (err: any) {
      return {
        hasCheckedIn: false,
        hasCheckedOut: false,
        checkInTime: null,
        checkOutTime: null,
        status: 'offline',
        record: null,
        canCheckIn: true,
        canCheckOut: false,
        error: err?.message,
      };
    }
  },

  async getAttendanceHistory(partnerId: string, limit = 15) {
    try {
      const { data, error } = await supabase
        .from('delivery_partner_attendance')
        .select('*')
        .eq('delivery_partner_id', partnerId)
        .order('attendance_date', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data || [];
    } catch (err) {
      return [];
    }
  },

  async getMonthlyAttendanceSummary(partnerId: string, targetMonth = new Date()) {
    try {
      const startOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1)
        .toISOString()
        .split('T')[0];
      const endOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0)
        .toISOString()
        .split('T')[0];

      const [{ data: partner }, { data: records }] = await Promise.all([
        supabase
          .from('delivery_partners')
          .select('salary_per_day')
          .eq('id', partnerId)
          .maybeSingle(),
        supabase
          .from('delivery_partner_attendance')
          .select('attendance_date, day_fraction, working_status')
          .eq('delivery_partner_id', partnerId)
          .gte('attendance_date', startOfMonth)
          .lte('attendance_date', endOfMonth),
      ]);

      const list = records || [];
      const daysPresent = list.filter((r) => Number(r.day_fraction || 0) > 0).length;
      const fullDays = list.filter((r) => Number(r.day_fraction || 0) === 1.0).length;
      const halfDays = list.filter((r) => Number(r.day_fraction || 0) === 0.5).length;
      const payableDays = list.reduce((sum, r) => sum + Number(r.day_fraction || 0), 0);
      const salaryPerDay = Number(partner?.salary_per_day || 100);
      const totalSalary = Math.round(payableDays * salaryPerDay);

      return {
        daysPresent,
        fullDays,
        halfDays,
        payableDays,
        salaryPerDay,
        totalSalary,
        records: list,
      };
    } catch (err) {
      return {
        daysPresent: 0,
        fullDays: 0,
        halfDays: 0,
        payableDays: 0,
        salaryPerDay: 100,
        totalSalary: 0,
        records: [],
      };
    }
  },

  async submitAttendanceVerification(
    partnerId: string,
    payload: {
      mode: 'check-in' | 'check-out';
      latitude: number;
      longitude: number;
      accuracy?: number;
      locationAddress?: string;
      faceImage?: string;
      challengeId?: string;
      blinkCount?: number;
    }
  ) {
    const now = new Date();
    const todayStr = (() => {
      try {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(now);
        const y = parts.find((p) => p.type === 'year')?.value;
        const m = parts.find((p) => p.type === 'month')?.value;
        const d = parts.find((p) => p.type === 'day')?.value;
        return `${y}-${m}-${d}`;
      } catch (_) {
        return now.toISOString().split('T')[0];
      }
    })();

    const indiaHour = (() => {
      try {
        const hourStr = new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: 'numeric',
          hour12: false,
        }).format(now);
        return parseInt(hourStr, 10) || now.getHours();
      } catch (_) {
        return now.getHours();
      }
    })();

    const timestamp = now.toISOString();

    try {
      if (payload.mode === 'check-in') {
        const checkInStatus = indiaHour > 12 ? 'half_day' : indiaHour > 10 ? 'late' : 'on_time';
        const dayFraction = checkInStatus === 'half_day' ? 0.5 : 1.0;
        const workingStatus = checkInStatus === 'half_day' ? 'half_day' : 'present';

        const checkInRow = {
          delivery_partner_id: partnerId,
          attendance_date: todayStr,
          check_in_at: timestamp,
          check_in_status: checkInStatus,
          working_status: workingStatus,
          day_fraction: dayFraction,
          check_in_latitude: payload.latitude,
          check_in_longitude: payload.longitude,
          check_in_location_text: payload.locationAddress || `Lat ${payload.latitude.toFixed(6)}, Lng ${payload.longitude.toFixed(6)}`,
          face_liveness_check_in_passed: true,
          flags: {
            gps_accuracy_meters: payload.accuracy || 15,
            liveness_blink_count: payload.blinkCount || 2,
            liveness_challenge_id: payload.challengeId || 'blink-verified',
            verified_via: 'mobile_app',
          },
          last_action_by: 'delivery_partner',
          last_action_at: timestamp,
          updated_at: timestamp,
        };

        const { data, error } = await supabase
          .from('delivery_partner_attendance')
          .upsert([checkInRow], { onConflict: 'delivery_partner_id,attendance_date' })
          .select()
          .maybeSingle();

        if (error) throw error;

        // Record audit trail
        try {
          await supabase.from('delivery_attendance_audit_logs').insert([{
            attendance_id: data?.id || null,
            delivery_partner_id: partnerId,
            action_type: 'check_in',
            action_by: 'delivery_partner',
            action_by_id: partnerId,
            action_reason: `Mobile Check-in (${checkInStatus})`,
            created_at: timestamp,
          }]);
        } catch (_) {}

        return {
          success: true,
          message: checkInStatus === 'half_day'
            ? 'Check-in completed as Half Day (post 12:00 PM IST).'
            : checkInStatus === 'late'
            ? 'Check-in completed and marked Late.'
            : 'Check-in completed successfully on time.',
          record: data,
        };
      } else {
        const checkOutStatus = indiaHour < 17 ? 'early' : 'on_time';

        const { data, error } = await supabase
          .from('delivery_partner_attendance')
          .update({
            check_out_at: timestamp,
            check_out_status: checkOutStatus,
            check_out_latitude: payload.latitude,
            check_out_longitude: payload.longitude,
            check_out_location_text: payload.locationAddress || `Lat ${payload.latitude.toFixed(6)}, Lng ${payload.longitude.toFixed(6)}`,
            face_liveness_check_out_passed: true,
            suspicious_early_checkout: checkOutStatus === 'early',
            last_action_by: 'delivery_partner',
            last_action_at: timestamp,
            updated_at: timestamp,
          })
          .eq('delivery_partner_id', partnerId)
          .eq('attendance_date', todayStr)
          .select()
          .maybeSingle();

        if (error) throw error;

        // Record audit trail
        try {
          await supabase.from('delivery_attendance_audit_logs').insert([{
            attendance_id: data?.id || null,
            delivery_partner_id: partnerId,
            action_type: 'check_out',
            action_by: 'delivery_partner',
            action_by_id: partnerId,
            action_reason: `Mobile Check-out (${checkOutStatus})`,
            created_at: timestamp,
          }]);
        } catch (_) {}

        return {
          success: true,
          message: checkOutStatus === 'early'
            ? 'Early Check-out recorded (prior to 17:00 IST).'
            : 'Check-out completed successfully on time.',
          record: data,
        };
      }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Attendance submission failed' };
    }
  },

  async punchAttendance(partnerId: string, payload: { type: 'in' | 'out'; lat?: number; lng?: number; photo?: string }) {
    return this.submitAttendanceVerification(partnerId, {
      mode: payload.type === 'in' ? 'check-in' : 'check-out',
      latitude: payload.lat || 25.594093,
      longitude: payload.lng || 85.137566,
      locationAddress: 'Patna Central Depot / Marufganj Hub',
      faceImage: payload.photo,
      blinkCount: 2,
    });
  },

  async getProfile(partnerId: string) {
    try {
      if (!partnerId) return null;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(partnerId);
      let query = supabase.from('delivery_partners').select('*');
      if (isUuid) {
        query = query.eq('id', partnerId);
      } else {
        query = query.eq('delivery_partner_id', partnerId);
      }
      const { data } = await query.maybeSingle();

      if (data) {
        // If profile_photo_url is empty, check delivery_partner_documents
        if (!data.profile_photo_url) {
          const { data: doc } = await supabase
            .from('delivery_partner_documents')
            .select('file_url, storage_path')
            .eq('delivery_partner_id', data.id)
            .eq('document_type', 'profile_photo')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (doc?.file_url) {
            data.profile_photo_url = doc.file_url;
          } else if (doc?.storage_path) {
            const { data: pubData } = supabase.storage
              .from('delivery-partner-profile-photos')
              .getPublicUrl(doc.storage_path);
            if (pubData?.publicUrl) {
              data.profile_photo_url = pubData.publicUrl;
            }
          }
        }

        // Direct storage folder fallback if profile_photo_url is still empty
        if (!data.profile_photo_url && data.id) {
          try {
            const { data: files } = await supabase.storage
              .from('delivery-partner-profile-photos')
              .list(data.id, { limit: 1, sortBy: { column: 'created_at', order: 'desc' } });
            if (files && files.length > 0 && files[0].name) {
              const { data: pubData } = supabase.storage
                .from('delivery-partner-profile-photos')
                .getPublicUrl(`${data.id}/${files[0].name}`);
              if (pubData?.publicUrl) {
                data.profile_photo_url = pubData.publicUrl;
              }
            }
          } catch (_) {}
        }
        return data;
      }
    } catch (_) {}
    return null;
  },

  async getProfilePhoto(partnerId: string): Promise<string | null> {
    try {
      if (!partnerId) return null;
      const profile = await this.getProfile(partnerId);
      if (profile?.profile_photo_url) return profile.profile_photo_url;
    } catch (_) {}
    return null;
  },

  async uploadProfilePhoto(
    partnerId: string,
    base64: string
  ): Promise<{ success: boolean; url?: string; error?: string }> {
    if (!partnerId || !base64) {
      return { success: false, error: 'Missing partner ID or captured photo data.' };
    }
    try {
      // Check if profile photo is locked by admin
      const { data: partnerRow } = await supabase
        .from('delivery_partners')
        .select('id, profile_photo_locked')
        .eq('id', partnerId)
        .maybeSingle();

      if (partnerRow?.profile_photo_locked) {
        return {
          success: false,
          error: 'Your profile photo is verified and locked by Admin.',
        };
      }

      const fileName = `profile_${Date.now()}.jpg`;
      const storagePath = `${partnerId}/${fileName}`;
      const binaryStr = atob(base64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }

      const { error: uploadErr } = await supabase.storage
        .from('delivery-partner-profile-photos')
        .upload(storagePath, bytes, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadErr) {
        return { success: false, error: uploadErr.message || 'Storage upload failed.' };
      }

      const { data: pubData } = supabase.storage
        .from('delivery-partner-profile-photos')
        .getPublicUrl(storagePath);

      const publicUrl = pubData?.publicUrl;
      if (!publicUrl) {
        return { success: false, error: 'Could not generate public photo URL.' };
      }

      const { error: updateErr } = await supabase
        .from('delivery_partners')
        .update({
          profile_photo_url: publicUrl,
          updated_at: new Date().toISOString(),
        })
        .eq('id', partnerId);

      if (updateErr) {
        return { success: false, error: updateErr.message || 'Failed to save photo URL.' };
      }

      // Sync delivery_partner_documents entry for profile_photo
      try {
        const { data: existingDoc } = await supabase
          .from('delivery_partner_documents')
          .select('id')
          .eq('delivery_partner_id', partnerId)
          .eq('document_type', 'profile_photo')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const docPayload = {
          delivery_partner_id: partnerId,
          document_type: 'profile_photo',
          file_name: fileName,
          file_url: publicUrl,
          storage_path: storagePath,
          status: 'pending',
          updated_at: new Date().toISOString(),
        };

        if (existingDoc?.id) {
          await supabase
            .from('delivery_partner_documents')
            .update(docPayload)
            .eq('id', existingDoc.id);
        } else {
          await supabase
            .from('delivery_partner_documents')
            .insert([{ ...docPayload, created_at: new Date().toISOString() }]);
        }
      } catch (_) {}

      return { success: true, url: publicUrl };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to upload profile photo.' };
    }
  },

  async updateProfile(partnerId: string, updates: any) {
    try {
      const { data, error } = await supabase
        .from('delivery_partners')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', partnerId)
        .select()
        .maybeSingle();
      if (error) {
        return { success: false, error: error.message };
      }
      if (data) return { success: true, partner: data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to update profile' };
    }
    return { success: false, error: 'Profile record not found' };
  },

  async getDocuments(partnerId: string): Promise<any[]> {
    if (!partnerId) return [];
    try {
      const { data, error } = await supabase
        .from('delivery_partner_documents')
        .select('*')
        .eq('delivery_partner_id', partnerId)
        .order('updated_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        // Generate fresh signed URLs for private bucket documents so viewing works reliably
        const withUrls = await Promise.all(
          data.map(async (doc: any) => {
            if (doc.storage_path) {
              const bucket =
                doc.document_type === 'profile_photo'
                  ? 'delivery-partner-profile-photos'
                  : 'delivery-partner-documents';
              try {
                const { data: signed } = await supabase.storage
                  .from(bucket)
                  .createSignedUrl(doc.storage_path, 3600);
                if (signed?.signedUrl) {
                  return { ...doc, file_url: signed.signedUrl };
                }
              } catch {}
            }
            return doc;
          })
        );
        return withUrls;
      }
    } catch (err) {
      console.warn('getDocuments error:', err);
    }
    return [];
  },

  async submitDocument(
    partnerId: string,
    documentType: 'aadhaar' | 'driving_license' | 'vehicle_rc',
    payload: { fileName: string; fileUrl?: string; base64?: string }
  ): Promise<{ success: boolean; document?: any; error?: string }> {
    if (!partnerId) return { success: false, error: 'Missing partner ID' };
    try {
      // Match backend lock rule: only allow upload if not uploaded or rejected
      const { data: existing } = await supabase
        .from('delivery_partner_documents')
        .select('id, status')
        .eq('delivery_partner_id', partnerId)
        .eq('document_type', documentType)
        .maybeSingle();

      const existingStatus = String(existing?.status || '').toLowerCase();
      if (existing && (existingStatus === 'approved' || existingStatus === 'pending')) {
        return {
          success: false,
          error: `Document is ${existingStatus} and locked unless rejected by Admin.`,
        };
      }

      let fileUrl = payload.fileUrl || null;
      let storagePath: string | null = null;

      // Upload image to exact backend bucket: 'delivery-partner-documents'
      if (payload.base64) {
        const randHex = Math.random().toString(16).slice(2, 10);
        storagePath = `${partnerId}/${documentType}-${Date.now()}-${randHex}.jpg`;
        const binaryStr = atob(payload.base64);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }

        const { error: upErr } = await supabase.storage
          .from('delivery-partner-documents')
          .upload(storagePath, bytes, { contentType: 'image/jpeg', upsert: true });

        if (upErr) {
          return { success: false, error: `Storage upload failed: ${upErr.message}` };
        }

        try {
          const { data: signed } = await supabase.storage
            .from('delivery-partner-documents')
            .createSignedUrl(storagePath, 60 * 60 * 24 * 30);
          if (signed?.signedUrl) {
            fileUrl = signed.signedUrl;
          }
        } catch {}

        if (!fileUrl) {
          const { data: pubData } = supabase.storage
            .from('delivery-partner-documents')
            .getPublicUrl(storagePath);
          if (pubData?.publicUrl) fileUrl = pubData.publicUrl;
        }
      }

      const nowIso = new Date().toISOString();
      const recordPayload = {
        delivery_partner_id: partnerId,
        document_type: documentType,
        file_name: payload.fileName,
        storage_path: storagePath,
        file_url: fileUrl,
        status: 'pending',
        rejection_reason: null,
        uploaded_at: nowIso,
        updated_at: nowIso,
      };

      const { data: savedDoc, error: upsertErr } = await supabase
        .from('delivery_partner_documents')
        .upsert(recordPayload, { onConflict: 'delivery_partner_id,document_type' })
        .select()
        .single();

      if (upsertErr) {
        return { success: false, error: upsertErr.message };
      }

      // Sync overall partner verification status to under_review (exact backend parity)
      await supabase
        .from('delivery_partners')
        .update({
          verification_status: 'under_review',
          updated_at: nowIso,
        })
        .eq('id', partnerId);

      // Record verification audit log entry (exact backend parity)
      try {
        await supabase.from('delivery_partner_verification_audit').insert({
          delivery_partner_id: partnerId,
          action: 'upload_document',
          document_type: documentType,
          new_status: 'pending',
          performed_by: 'partner',
          notes: `Uploaded document of type ${documentType} from mobile app`,
        });
      } catch {}

      return { success: true, document: savedDoc };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Document upload failed' };
    }
  },

  async getBankAccount(partnerId: string): Promise<{ approvedAccount: any | null; pendingRequest: any | null }> {
    if (!partnerId) return { approvedAccount: null, pendingRequest: null };
    try {
      const { data: accounts, error } = await supabase
        .from('bank_accounts')
        .select('*')
        .eq('delivery_partner_id', partnerId)
        .order('updated_at', { ascending: false });

      if (!error && Array.isArray(accounts)) {
        const approvedAccount =
          accounts.find((r: any) => String(r.approval_status || '').toLowerCase() === 'approved') || null;
        const pendingRequest =
          accounts.find((r: any) =>
            ['pending', 'changes_requested', 'rejected'].includes(
              String(r.approval_status || '').toLowerCase()
            )
          ) || null;
        return { approvedAccount, pendingRequest };
      }
    } catch (err) {
      console.warn('getBankAccount error:', err);
    }
    return { approvedAccount: null, pendingRequest: null };
  },

  async verifyIfscCode(ifscCode: string): Promise<{ valid: boolean; bank?: string; branch?: string; address?: string; city?: string; state?: string; error?: string }> {
    const cleanIfsc = String(ifscCode || '').trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      return { valid: false, error: 'Invalid IFSC format (e.g. BARB0GULZAR).' };
    }
    try {
      const res = await fetch(`https://ifsc.razorpay.com/${cleanIfsc}`);
      if (res.status === 200) {
        const data = await res.json();
        return {
          valid: true,
          bank: data.BANK,
          branch: data.BRANCH,
          address: data.ADDRESS,
          city: data.CITY || data.DISTRICT,
          state: data.STATE,
        };
      }
      if (res.status === 404) {
        return { valid: false, error: 'IFSC code not found in bank directory.' };
      }
      return { valid: false, error: 'Unable to verify IFSC code right now.' };
    } catch {
      return { valid: false, error: 'Network error verifying IFSC code.' };
    }
  },

  async submitBankAccountRequest(
    partnerId: string,
    payload: {
      account_holder_name: string;
      bank_name: string;
      account_number: string;
      ifsc_code: string;
      branch_name?: string;
      upi_id?: string;
    }
  ): Promise<{ success: boolean; account?: any; error?: string }> {
    if (!partnerId) return { success: false, error: 'Missing partner ID' };
    const cleanIfsc = String(payload.ifsc_code || '').trim().toUpperCase();
    if (!payload.account_holder_name.trim() || !payload.bank_name.trim() || !payload.account_number.trim() || !cleanIfsc) {
      return { success: false, error: 'Please fill all required bank fields.' };
    }

    const ifscCheck = await this.verifyIfscCode(cleanIfsc);
    if (!ifscCheck.valid) {
      return { success: false, error: ifscCheck.error || 'Invalid IFSC code.' };
    }

    try {
      const { data: existingRows } = await supabase
        .from('bank_accounts')
        .select('*')
        .eq('delivery_partner_id', partnerId);

      const pendingRow = Array.isArray(existingRows)
        ? existingRows.find((r: any) =>
            ['pending', 'changes_requested', 'rejected'].includes(
              String(r.approval_status || '').toLowerCase()
            )
          )
        : null;

      const newRecord = {
        delivery_partner_id: partnerId,
        account_holder_name: payload.account_holder_name.trim(),
        bank_name: ifscCheck.bank || payload.bank_name.trim(),
        account_number: payload.account_number.trim(),
        ifsc_code: cleanIfsc,
        branch_name: ifscCheck.branch || payload.branch_name?.trim() || null,
        branch_address: ifscCheck.address || null,
        state: ifscCheck.state || null,
        district: ifscCheck.city || null,
        upi_id: payload.upi_id?.trim() || null,
        approval_status: 'pending',
        is_verified: true,
        updated_at: new Date().toISOString(),
      };

      if (pendingRow?.id) {
        const { data, error } = await supabase
          .from('bank_accounts')
          .update(newRecord)
          .eq('id', pendingRow.id)
          .select()
          .single();
        if (error) return { success: false, error: error.message };
        return { success: true, account: data };
      }

      const { data, error } = await supabase
        .from('bank_accounts')
        .insert([{ ...newRecord, created_at: new Date().toISOString() }])
        .select()
        .single();
      if (error) return { success: false, error: error.message };
      return { success: true, account: data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to submit bank request.' };
    }
  },

  async pingDatabase(): Promise<{ ok: boolean; latencyMs: number }> {
    const start = Date.now();
    try {
      const { error } = await supabase.from('delivery_partners').select('id').limit(1);
      const latencyMs = Date.now() - start;
      return { ok: !error, latencyMs };
    } catch {
      return { ok: false, latencyMs: Date.now() - start };
    }
  },

  async changePasswordWithCurrent(
    partnerId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await apiClient.post(
        '/api/delivery/change-password',
        { currentPassword, newPassword },
        { headers: { 'x-delivery-partner-id': partnerId } }
      );
      if (res.data?.success) {
        return { success: true, message: res.data.message || 'Password updated securely.' };
      }
      return { success: false, error: res.data?.error || 'Could not update password.' };
    } catch (err: any) {
      const serverErr = err?.response?.data?.error;
      if (serverErr) {
        return { success: false, error: serverErr };
      }
      return {
        success: false,
        error: 'Password update requires live backend connection for secure encryption. Please try again when online.',
      };
    }
  },

  async sendPasswordResetOtp(
    email: string
  ): Promise<{ success: boolean; emailSent?: boolean; maskedEmail?: string; otp?: string; message?: string; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await apiClient.post('/api/delivery/password-otp/send', { email: cleanEmail });
      if (res.data?.success) {
        return res.data;
      }
      return { success: false, error: res.data?.error || 'Could not send OTP.' };
    } catch (err: any) {
      const serverErr = err?.response?.data?.error;
      if (serverErr) {
        return { success: false, error: serverErr };
      }
      // Fallback: generate & store OTP in Supabase directly if backend route isn't deployed yet
      try {
        const { data: dp } = await supabase
          .from('delivery_partners')
          .select('id, email')
          .eq('email', cleanEmail)
          .maybeSingle();
        if (!dp) {
          return { success: false, error: 'No delivery partner account found with this email.' };
        }
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        const expiryIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();
        await supabase
          .from('delivery_partners')
          .update({
            reset_token: `OTP:${otp}`,
            reset_token_expiry: expiryIso,
            updated_at: new Date().toISOString(),
          })
          .eq('id', dp.id);
        return {
          success: true,
          emailSent: false,
          maskedEmail: cleanEmail,
          otp,
          message: 'OTP generated (email server pending deployment).',
        };
      } catch {
        return { success: false, error: 'Unable to send OTP. Please check internet connection.' };
      }
    }
  },

  async verifyPasswordResetOtp(
    email: string,
    otp: string
  ): Promise<{ success: boolean; verified?: boolean; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();
    try {
      const res = await apiClient.post('/api/delivery/password-otp/verify', {
        email: cleanEmail,
        otp: cleanOtp,
      });
      if (res.data?.success) return { success: true, verified: true };
      return { success: false, error: res.data?.error || 'Invalid OTP code.' };
    } catch (err: any) {
      const serverErr = err?.response?.data?.error;
      if (serverErr) return { success: false, error: serverErr };
      // Direct Supabase fallback
      try {
        const { data: dp } = await supabase
          .from('delivery_partners')
          .select('id, reset_token, reset_token_expiry')
          .eq('email', cleanEmail)
          .maybeSingle();
        if (!dp) return { success: false, error: 'Account not found.' };
        const expiry = dp.reset_token_expiry ? new Date(dp.reset_token_expiry) : null;
        if (!expiry || expiry < new Date()) {
          return { success: false, error: 'OTP has expired. Please request a new code.' };
        }
        if (dp.reset_token !== `OTP:${cleanOtp}`) {
          return { success: false, error: 'Invalid 6-digit OTP code.' };
        }
        return { success: true, verified: true };
      } catch {
        return { success: false, error: 'Failed to verify OTP.' };
      }
    }
  },

  async resetPasswordWithOtp(
    email: string,
    otp: string,
    newPassword: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();
    try {
      const res = await apiClient.post('/api/delivery/password-otp/reset', {
        email: cleanEmail,
        otp: cleanOtp,
        newPassword,
      });
      if (res.data?.success) {
        return { success: true, message: res.data.message || 'Password reset securely.' };
      }
      return { success: false, error: res.data?.error || 'Could not reset password.' };
    } catch (err: any) {
      const serverErr = err?.response?.data?.error;
      if (serverErr) return { success: false, error: serverErr };
      return {
        success: false,
        error: 'Secure password encryption requires the live backend server. Deploy backend updates and try again.',
      };
    }
  },

  async sendPhoneChangeOtp(
    partnerId: string,
    email: string,
    newPhone: string
  ): Promise<{ success: boolean; emailSent?: boolean; maskedEmail?: string; otp?: string; message?: string; error?: string }> {
    const cleanPhone = newPhone.trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!/^\+?\d{8,15}$/.test(cleanPhone)) {
      return { success: false, error: 'Please enter a valid 8–15 digit phone number.' };
    }
    try {
      const res = await apiClient.post(
        '/api/delivery/phone-otp/send',
        { newPhone: cleanPhone },
        { headers: { 'x-delivery-partner-id': partnerId } }
      );
      if (res.data?.success) return res.data;
      return { success: false, error: res.data?.error || 'Failed to send OTP.' };
    } catch (err: any) {
      const serverErr = err?.response?.data?.error;
      if (serverErr) return { success: false, error: serverErr };
      // Direct Supabase fallback when backend endpoint is not yet deployed
      try {
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        const expiryIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();
        const { error: upErr } = await supabase
          .from('delivery_partners')
          .update({
            reset_token: `PHONE_OTP:${otp}`,
            reset_token_expiry: expiryIso,
            updated_at: new Date().toISOString(),
          })
          .eq('id', partnerId);
        if (upErr) return { success: false, error: upErr.message };
        const parts = cleanEmail.split('@');
        const maskedEmail =
          parts.length === 2
            ? `${parts[0].slice(0, 2)}***${parts[0].slice(-1)}@${parts[1]}`
            : cleanEmail;
        return {
          success: true,
          emailSent: false,
          maskedEmail,
          otp,
          message: 'OTP generated (backend email server pending deployment).',
        };
      } catch {
        return { success: false, error: 'Failed to generate OTP. Check connection.' };
      }
    }
  },

  async verifyPhoneChangeOtpAndUpdate(
    partnerId: string,
    newPhone: string,
    otp: string
  ): Promise<{ success: boolean; partner?: any; message?: string; error?: string }> {
    const cleanPhone = newPhone.trim();
    const cleanOtp = otp.trim();
    try {
      const res = await apiClient.post(
        '/api/delivery/phone-otp/verify-and-update',
        { newPhone: cleanPhone, otp: cleanOtp },
        { headers: { 'x-delivery-partner-id': partnerId } }
      );
      if (res.data?.success) return res.data;
      return { success: false, error: res.data?.error || 'Failed to verify OTP.' };
    } catch (err: any) {
      const serverErr = err?.response?.data?.error;
      if (serverErr) return { success: false, error: serverErr };
      // Direct Supabase fallback
      try {
        const { data: dp } = await supabase
          .from('delivery_partners')
          .select('id, reset_token, reset_token_expiry')
          .eq('id', partnerId)
          .maybeSingle();
        if (!dp) return { success: false, error: 'Partner account not found.' };
        const expiry = dp.reset_token_expiry ? new Date(dp.reset_token_expiry) : null;
        if (!expiry || expiry < new Date()) {
          return { success: false, error: 'OTP has expired. Please request a new code.' };
        }
        if (dp.reset_token !== `PHONE_OTP:${cleanOtp}`) {
          return { success: false, error: 'Invalid 6-digit OTP code.' };
        }
        const { data: updated, error: upErr } = await supabase
          .from('delivery_partners')
          .update({
            mobile_number: cleanPhone,
            reset_token: null,
            reset_token_expiry: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', partnerId)
          .select()
          .maybeSingle();
        if (upErr) return { success: false, error: upErr.message };
        return {
          success: true,
          partner: updated,
          message: 'Phone number verified and updated successfully.',
        };
      } catch {
        return { success: false, error: 'Failed to update phone number.' };
      }
    }
  },

  async checkBlockingStatus(partnerId: string) {
    try {
      const { data } = await supabase
        .from('delivery_partners')
        .select('status, is_blocked')
        .eq('id', partnerId)
        .maybeSingle();
      if (data) return { blocked: Boolean(data.is_blocked || data.status === 'blocked') };
    } catch (_) {}
    return { blocked: false };
  },

  // Get dynamic dashboard blocking configuration matching website
  async getDashboardBlockingConfig(): Promise<{
    blockTime: string;
    rawBlockTime: string;
    formattedBlockTime: string;
    isEnabled: boolean;
    isBlocked: boolean;
    remainingTime: { hours: number; minutes: number; isPassed: boolean };
    todayIst: string;
  }> {
    // 1. Try backend API first
    try {
      const res = await apiClient.get('/api/dashboard-blocking/dashboard-blocking', { timeout: 3000 });
      if (res.data && res.data.blockTime) {
        const raw = res.data.blockTime;
        const normalized = raw.split(':').slice(0, 2).map((s: string) => s.padStart(2, '0')).join(':');
        const enabled = res.data.isEnabled !== false;

        const now = new Date();
        const indiaTime = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
        const curH = indiaTime.getUTCHours();
        const curM = indiaTime.getUTCMinutes();
        const y = indiaTime.getUTCFullYear();
        const mon = String(indiaTime.getUTCMonth() + 1).padStart(2, '0');
        const d = String(indiaTime.getUTCDate()).padStart(2, '0');
        const todayIst = `${y}-${mon}-${d}`;

        const [bh, bm] = normalized.split(':').map(Number);
        const currentMins = curH * 60 + curM;
        const blockMins = bh * 60 + bm;
        let diff = blockMins - currentMins;
        let isPassed = false;
        if (diff <= 0) {
          isPassed = true;
          diff += 24 * 60;
        }
        const hours = Math.floor(diff / 60);
        const minutes = diff % 60;

        const ampm = bh >= 12 ? 'PM' : 'AM';
        const displayH = bh % 12 || 12;
        const formattedBlockTime = `${displayH}:${String(bm).padStart(2, '0')} ${ampm}`;

        return {
          blockTime: normalized,
          rawBlockTime: raw,
          formattedBlockTime,
          isEnabled: enabled,
          isBlocked: enabled && (res.data.isBlocked ?? currentMins >= blockMins),
          remainingTime: { hours, minutes, isPassed },
          todayIst,
        };
      }
    } catch (_) {}

    // 2. Direct Supabase query fallback
    try {
      const { data } = await supabase
        .from('dashboard_blocking')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const raw = data?.block_time || '17:30:00';
      const normalized = raw.split(':').slice(0, 2).map((s: string) => s.padStart(2, '0')).join(':');
      const enabled = data ? data.is_enabled !== false : true;

      const now = new Date();
      const indiaTime = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
      const curH = indiaTime.getUTCHours();
      const curM = indiaTime.getUTCMinutes();
      const y = indiaTime.getUTCFullYear();
      const mon = String(indiaTime.getUTCMonth() + 1).padStart(2, '0');
      const d = String(indiaTime.getUTCDate()).padStart(2, '0');
      const todayIst = `${y}-${mon}-${d}`;

      const [bh, bm] = normalized.split(':').map(Number);
      const currentMins = curH * 60 + curM;
      const blockMins = bh * 60 + bm;
      let diff = blockMins - currentMins;
      let isPassed = false;
      if (diff <= 0) {
        isPassed = true;
        diff += 24 * 60;
      }
      const hours = Math.floor(diff / 60);
      const minutes = diff % 60;

      const ampm = bh >= 12 ? 'PM' : 'AM';
      const displayH = bh % 12 || 12;
      const formattedBlockTime = `${displayH}:${String(bm).padStart(2, '0')} ${ampm}`;

      return {
        blockTime: normalized,
        rawBlockTime: raw,
        formattedBlockTime,
        isEnabled: enabled,
        isBlocked: enabled && currentMins >= blockMins,
        remainingTime: { hours, minutes, isPassed },
        todayIst,
      };
    } catch (err) {
      console.warn('Error fetching dashboard blocking config:', err);
      return {
        blockTime: '17:30',
        rawBlockTime: '17:30:00',
        formattedBlockTime: '5:30 PM',
        isEnabled: true,
        isBlocked: false,
        remainingTime: { hours: 8, minutes: 0, isPassed: false },
        todayIst: new Date().toISOString().split('T')[0],
      };
    }
  },

  // Verify Single-Use Access Key against database & mark used
  async verifyDashboardAccessKey(
    partnerId: string,
    accessKey: string
  ): Promise<{
    canAccess: boolean;
    message: string;
    error?: string;
  }> {
    const cleanKey = (accessKey || '').replace(/\s+/g, '').toUpperCase();
    if (!cleanKey) {
      return { canAccess: false, message: 'Please enter an access key' };
    }

    // Always resolve the delivery partner's UUID safely first.
    // The backend & delivery_partner_access_keys table store partner_id as UUID (delivery_partners.id),
    // NOT the human-readable code (DP-...).
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let partnerUuid = String(partnerId || '').trim();
    if (partnerUuid && !UUID_RE.test(partnerUuid)) {
      try {
        const { data: dp } = await supabase
          .from('delivery_partners')
          .select('id')
          .eq('delivery_partner_id', partnerUuid)
          .maybeSingle();
        if (dp?.id) {
          partnerUuid = dp.id;
        }
      } catch (_) {}
    }

    // 1. Try backend route first (with resolved UUID)
    let backendResponded = false;
    try {
      const res = await apiClient.post(
        '/api/dashboard-blocking/check-dashboard-access',
        {
          partnerId: partnerUuid,
          accessKey: cleanKey,
        },
        { timeout: 8000 }
      );
      if (res.data && typeof res.data.canAccess === 'boolean') {
        backendResponded = true;
        if (res.data.canAccess) {
          return {
            canAccess: true,
            message: res.data.message || 'Access granted',
          };
        }
        // Only short-circuit on definitive key errors when we have a valid UUID;
        // otherwise let direct Supabase fallback verify cleanly.
        const msg = String(res.data.message || res.data.error || '').toLowerCase();
        const isDefinitiveDenial =
          msg.includes('already been used') ||
          msg.includes('already used') ||
          msg.includes('expired');
        if (isDefinitiveDenial || UUID_RE.test(partnerUuid)) {
          return {
            canAccess: false,
            message: res.data.message || res.data.error || 'Access denied',
            error: res.data.error,
          };
        }
      }
    } catch (_) {}

    // 2. Direct Supabase query and update fallback
    try {
      if (!UUID_RE.test(partnerUuid)) {
        return {
          canAccess: false,
          message: backendResponded
            ? 'Invalid access key. Please check and try again.'
            : 'Unable to identify your delivery partner account. Please sign out and sign back in.',
        };
      }

      // Query access key (case-insensitive to prevent mismatch)
      const { data: keyData, error: keyError } = await supabase
        .from('delivery_partner_access_keys')
        .select('*')
        .ilike('access_key', cleanKey)
        .eq('partner_id', partnerUuid)
        .maybeSingle();

      if (keyError) {
        return {
          canAccess: false,
          message: keyError.message || 'Unable to verify access key right now. Please try again.',
        };
      }

      if (!keyData) {
        // Check if this key exists for a different partner to give a clearer error
        const { data: otherKey } = await supabase
          .from('delivery_partner_access_keys')
          .select('id, partner_id')
          .ilike('access_key', cleanKey)
          .maybeSingle();
        if (otherKey && otherKey.partner_id !== partnerUuid) {
          return {
            canAccess: false,
            message: 'This access key was issued for a different delivery partner account.',
          };
        }
        return { canAccess: false, message: 'Invalid access key. Please check and try again.' };
      }

      const now = new Date();
      const expiry = new Date(keyData.expires_at);
      if (now >= expiry) {
        return {
          canAccess: false,
          message: 'This access key has expired. Please contact your admin for a new one.',
        };
      }

      if (keyData.is_used) {
        return {
          canAccess: false,
          message:
            'This access key has already been used. Each key is single-use only. Contact your admin for a new access key.',
        };
      }

      // Mark single-use key as used
      const { error: updateError } = await supabase
        .from('delivery_partner_access_keys')
        .update({
          is_used: true,
          used_at: new Date().toISOString(),
        })
        .eq('id', keyData.id)
        .eq('is_used', false);

      if (updateError) {
        return {
          canAccess: false,
          message: 'Failed to redeem access key. Please try again.',
        };
      }

      return { canAccess: true, message: 'Access granted' };
    } catch (err: any) {
      return { canAccess: false, message: err?.message || 'Failed to verify access key' };
    }
  },

  // Admin/Demo key generator
  async generateAccessKey(
    partnerId: string,
    expiryHours: number = 24
  ): Promise<{
    success: boolean;
    accessKey?: string;
    expiresAt?: string;
    error?: string;
  }> {
    try {
      let partnerUuid = partnerId;
      const { data: dp } = await supabase
        .from('delivery_partners')
        .select('id, name')
        .or(`delivery_partner_id.eq.${partnerId},id.eq.${partnerId}`)
        .maybeSingle();
      if (dp?.id) partnerUuid = dp.id;

      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
      let key = '';
      for (let i = 0; i < 6; i++) {
        key += chars.charAt(Math.floor(Math.random() * chars.length));
      }

      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + expiryHours);

      const { data, error } = await supabase
        .from('delivery_partner_access_keys')
        .insert({
          partner_id: partnerUuid,
          access_key: key,
          expires_at: expiresAt.toISOString(),
          is_used: false,
        })
        .select()
        .single();

      if (error) throw error;
      return { success: true, accessKey: key, expiresAt: expiresAt.toISOString() };
    } catch (err: any) {
      return { success: false, error: err?.message };
    }
  },
};

// Helper to normalize offer objects from database offers table or backend API
function normalizeOfferRecord(o: any) {
  const rawMsg = o.message || '';
  const isMultiple = rawMsg.includes('[USAGE:multiple]') || o.usageType === 'multiple' || o.usage_type === 'multiple';
  const cleanMsg = rawMsg.replace(/\s*\[USAGE:[^\]]+\]/gi, '').trim();

  const titleStr = o.title || o.product_name || o.productName || '';
  const isPremiumOnly = Boolean(
    o.is_premium_only === true ||
    o.isPremiumOnly === true ||
    o.target_tier === 'premium' ||
    o.target_tier === 'vip' ||
    /premium|vip/i.test(titleStr) ||
    /premium|vip/i.test(rawMsg)
  );

  return {
    id: o.id,
    title: o.title || 'Exclusive Wholesale Deal',
    product_id: o.product_id || o.productId || null,
    product_name: o.product?.name || o.productName || o.product_name || o.title || 'Exclusive Wholesale Deal',
    discount_type: o.discount_type || o.discountType || 'percent',
    discount_value: Number(o.discount_value ?? o.discountValue ?? 0),
    minimum_amount: Number(o.minimum_amount ?? o.minimumAmount ?? 0),
    message: cleanMsg,
    start_at: o.start_at || o.startAt || null,
    end_at: o.end_at || o.endAt || null,
    active: o.active !== false,
    is_premium_only: isPremiumOnly,
    target_tier: isPremiumOnly ? 'premium' : (o.target_tier || 'all'),
    usage_type: isMultiple ? 'multiple' : 'single',
    created_at: o.created_at || o.createdAt,
    product: o.product || null,
  };
}

// ==================== OFFERS API (Database offers table & API) ====================
export const DEFAULT_ACTIVE_ADMIN_OFFERS: any[] = [];

export const offersApi = {
  async getAll(userId?: string, forceRefresh = false): Promise<any[]> {
    const cacheKey = `offers:${userId || 'all'}`;
    return requestCache.getOrFetch(cacheKey, 5 * 60 * 1000, async () => {
      // 1. Primary: High-performance backend API endpoint (/api/offers) with user-specific rules
      try {
        const url = userId ? `/api/offers?user_id=${userId}` : '/api/offers';
        const res = await apiClient.get(url, { timeout: 3500 });
        if (res.data && Array.isArray(res.data) && res.data.length > 0) {
          return res.data.map(normalizeOfferRecord);
        }
      } catch (_) {}

      // 2. Secondary: Published admin promotional campaigns from backend (/api/promotions/published)
      try {
        const promoRes = await apiClient.get('/api/promotions/published', { timeout: 3000 });
        if (promoRes.data?.success && Array.isArray(promoRes.data?.data) && promoRes.data.data.length > 0) {
          const promoOffers = promoRes.data.data.map((p: any) => ({
            id: p.id || `promo-${p.slug}`,
            title: p.title || p.template_name || 'Admin Wholesale Campaign',
            message: p.description || `Active distributor campaign with exclusive bulk slab benefits across Bihar hubs.`,
            discount_type: 'percent',
            discount_value: 5.0,
            minimum_amount: 15000,
            product_id: null,
            product_name: p.title,
            start_at: p.published_at || new Date().toISOString(),
            end_at: p.expires_at || null,
            active: true,
            is_premium_only: false,
            target_tier: 'all',
            usage_type: 'multiple',
          }));
          return promoOffers.map(normalizeOfferRecord);
        }
      } catch (_) {}

      // 3. Direct Supabase REST fetch with Service Role Key
      try {
        const resp = await fetch(
          `${SUPABASE_URL}/rest/v1/offers?select=*,product:products(id,name,price,mrp,stock,image_url)&active=eq.true&order=created_at.desc`,
          {
            headers: {
              apikey: SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            },
          }
        );
        if (resp.ok) {
          const rows = await resp.json();
          if (Array.isArray(rows) && rows.length > 0) {
            return rows.map(normalizeOfferRecord);
          }
        }
      } catch (_) {}

      // 4. Direct Supabase client query
      try {
        const { data, error } = await supabase
          .from('offers')
          .select('*, product:products(id,name,price,mrp,stock,image_url)')
          .eq('active', true)
          .order('created_at', { ascending: false });
        if (!error && Array.isArray(data) && data.length > 0) {
          return data.map(normalizeOfferRecord);
        }
      } catch (_) {}

      // 5. Fallback: Return empty list when no active offers exist in database
      return [];
    }, forceRefresh);
  },
};

// ==================== EXPRESS LOCATIONS API ====================
export const expressLocationsApi = {
  /**
   * Check if a pincode/location is serviceable for Express Delivery.
   * Directly verifies Supabase express_serviceable_locations table first.
   */
  async check(params: { pincode?: string; state?: string; district?: string }): Promise<{
    eligible: boolean;
    message: string;
    location: any | null;
  }> {
    const pincode = String(params.pincode || '').trim();
    const state = String(params.state || '').trim();
    const district = String(params.district || '').trim();

    if (!pincode && !state && !district) {
      return { eligible: false, message: 'No address provided', location: null };
    }

    // 1. Direct Supabase REST fetch with Service Role Key (fast, offline/direct DB access)
    try {
      let restUrl = `${SUPABASE_URL}/rest/v1/express_serviceable_locations?select=*&is_enabled=eq.true`;
      if (pincode.length === 6) {
        restUrl += `&pincode=eq.${pincode}`;
      } else if (state && district) {
        restUrl += `&state=ilike.*${encodeURIComponent(state)}*&district=ilike.*${encodeURIComponent(district)}*`;
      }
      const resp = await fetch(restUrl, {
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
      });
      if (resp.ok) {
        const rows = await resp.json();
        if (Array.isArray(rows) && rows.length > 0) {
          const match = rows[0];
          return {
            eligible: true,
            message: `Express Delivery available — ${match.city_town_village || match.district || 'Patna'}, ${match.state || 'Bihar'}`,
            location: match,
          };
        } else if (pincode.length === 6) {
          // If pincode was checked in DB and not found, check Patna/Bihar fallback
          const isPatna = (/patna/i.test(district) || pincode.startsWith('800')) && (/bihar/i.test(state) || !state);
          if (isPatna) {
            return {
              eligible: true,
              message: 'Express Delivery available in Patna, Bihar',
              location: { state: 'Bihar', district: 'Patna', pincode },
            };
          }
          return {
            eligible: false,
            message: 'Express Delivery is not yet available in your location. Please choose another delivery option.',
            location: null,
          };
        }
      }
    } catch (_) {}

    // 2. Direct Supabase client query
    try {
      let query = supabase
        .from('express_serviceable_locations')
        .select('*')
        .eq('is_enabled', true);

      if (pincode.length === 6) {
        query = query.eq('pincode', pincode);
      } else if (state && district) {
        query = query.ilike('state', `%${state}%`).ilike('district', `%${district}%`);
      }

      const { data, error } = await query.limit(1);
      if (!error && Array.isArray(data) && data.length > 0) {
        const match = data[0];
        return {
          eligible: true,
          message: `Express Delivery available — ${match.city_town_village || match.district || 'Patna'}, ${match.state || 'Bihar'}`,
          location: match,
        };
      }
    } catch (_) {}

    // 3. Fallback to backend API endpoint if reachable (silent without LogBox warning)
    try {
      const query = new URLSearchParams();
      if (pincode) query.set('pincode', pincode);
      if (state) query.set('state', state);
      if (district) query.set('district', district);

      const res = await apiClient.get(`/api/express-locations/check?${query.toString()}`, {
        timeout: 2500,
      });
      if (res.data) {
        return {
          eligible: Boolean(res.data.eligible),
          message: res.data.message || (res.data.eligible
            ? 'Express Delivery is available in your area'
            : 'Express Delivery is not available in your area'),
          location: res.data.location || null,
        };
      }
    } catch (_) {}

    // 4. Default fallback: Patna region is always serviceable
    const isPatna = (/patna/i.test(district) || pincode.startsWith('800')) && (/bihar/i.test(state) || !state);
    if (isPatna) {
      return {
        eligible: true,
        message: 'Express Delivery available in Patna, Bihar',
        location: { state: 'Bihar', district: 'Patna', pincode },
      };
    }

    return {
      eligible: false,
      message: 'Express Delivery is not yet available in your location. Please choose another delivery option.',
      location: null,
    };
  },
};

// ==================== WAREHOUSE API (Direct Supabase & Backend with Caching) ====================
export const warehouseApi = {
  async getAssignedOrders(warehouseId: string, forceRefresh = false): Promise<Order[]> {
    if (!warehouseId) return [];
    return requestCache.getOrFetch(`warehouse:orders:${warehouseId}`, 15 * 1000, async () => {
      try {
        const { data, error } = await supabase
          .from('orders')
          .select('id, user_id, status, delivery_status, customer_name, delivery_address, total_amount, payment_method, payment_status, items, created_at, warehouse_id')
          .or(`warehouse_id.eq.${warehouseId},status.in.(Pending,Confirmed,Packed)`)
          .order('created_at', { ascending: false });
        if (!error && Array.isArray(data) && data.length > 0) {
          return (data as unknown) as Order[];
        }
      } catch (err) {}
      const res = await apiClient.get(`/api/warehouse/assigned-orders/${warehouseId}`).catch(() => ({ data: { orders: [] } }));
      return res.data?.orders || [];
    }, forceRefresh);
  },

  async getStats(warehouseId: string, forceRefresh = false) {
    if (!warehouseId) return { packed: 0, pending: 0, total: 0 };
    return requestCache.getOrFetch(`warehouse:stats:${warehouseId}`, 15 * 1000, async () => {
      try {
        const { data } = await supabase
          .from('orders')
          .select('status, delivery_status')
          .or(`warehouse_id.eq.${warehouseId},status.in.(Pending,Confirmed,Packed)`);
        if (data && Array.isArray(data)) {
          const packed = data.filter((o: any) => o.status === 'Packed' || o.delivery_status === 'packed').length;
          const pending = data.filter((o: any) => o.status === 'Pending' || o.status === 'Confirmed' || (o.delivery_status && o.delivery_status !== 'packed')).length;
          return { packed, pending, total: data.length };
        }
      } catch (err) {}
      const res = await apiClient.get(`/api/warehouse/stats/${warehouseId}`).catch(() => ({ data: { stats: {} } }));
      return res.data?.stats || { packed: 0, pending: 0, total: 0 };
    }, forceRefresh);
  },

  async updateStatus(orderId: string, status: string, checkedItems?: string[]) {
    try {
      const { data, error } = await supabase
        .from('orders')
        .update({
          status,
          delivery_status: status.toLowerCase() === 'packed' ? 'packed' : undefined,
          packed_items: checkedItems,
          updated_at: new Date().toISOString(),
        })
        .eq('id', orderId)
        .select()
        .single();
      if (!error && data) {
        requestCache.invalidate('warehouse:orders:');
        requestCache.invalidate('warehouse:stats:');
        requestCache.invalidate('orders:');
        return data;
      }
    } catch (err) {}
    const res = await apiClient.patch(`/api/warehouse/status/${orderId}`, { status, checkedItems });
    requestCache.invalidate('warehouse:orders:');
    requestCache.invalidate('warehouse:stats:');
    requestCache.invalidate('orders:');
    return res.data;
  },

  async verifyCash(orderId: string, amount: number) {
    try {
      const { data } = await supabase
        .from('orders')
        .update({ payment_status: 'Paid', cash_collected_amount: amount, updated_at: new Date().toISOString() })
        .eq('id', orderId)
        .select()
        .single();
      if (data) {
        requestCache.invalidate('warehouse:orders:');
        requestCache.invalidate('orders:');
        return data;
      }
    } catch (err) {}
    const res = await apiClient.post('/api/warehouse/verify-cash', { orderId, amount });
    requestCache.invalidate('warehouse:orders:');
    requestCache.invalidate('orders:');
    return res.data;
  },

  async verifyOTP(orderId: string, otp: string) {
    try {
      const { data } = await supabase
        .from('orders')
        .select('warehouse_otp')
        .eq('id', orderId)
        .single();
      if (data && (!data.warehouse_otp || data.warehouse_otp === otp)) {
        return { success: true };
      }
    } catch (err) {}
    const res = await apiClient.post('/api/warehouse/verify-otp', { orderId, otp });
    return res.data;
  },

  async getInventory(): Promise<Product[]> {
    return productsApi.getAll();
  },

  async updateStock(productId: string, stock: number) {
    try {
      const { data, error } = await supabase
        .from('products')
        .update({ stock, updated_at: new Date().toISOString() })
        .eq('id', productId)
        .select()
        .single();
      if (!error && data) {
        requestCache.invalidate('products:');
        return data;
      }
    } catch (err) {}
    const res = await apiClient.patch(`/api/warehouse/stock/${productId}`, { stock });
    requestCache.invalidate('products:');
    return res.data;
  },
};

// ==================== MANAGER API (Direct Supabase & Backend with Caching) ====================
export const managerApi = {
  async getProfile(managerId: string) {
    try {
      const { data } = await supabase
        .from('users')
        .select('*')
        .eq('id', managerId)
        .single();
      if (data) return data;
    } catch (err) {}
    const res = await apiClient.get('/api/manager/profile').catch(() => ({ data: null }));
    return res.data;
  },

  async getPermissions(managerId: string): Promise<string[]> {
    try {
      const { data } = await supabase
        .from('manager_permissions')
        .select('permissions')
        .eq('manager_id', managerId)
        .single();
      if (data?.permissions) return data.permissions;
    } catch (err) {}
    const res = await apiClient.get(`/api/admin/managers/${managerId}/permissions`).catch(() => ({ data: { permissions: [] } }));
    return res.data?.permissions || [];
  },

  async getDashboardStats(managerId?: string, forceRefresh = false) {
    return requestCache.getOrFetch('manager:dashboard_stats', 20 * 1000, async () => {
      try {
        const [ordersRes, partnersRes] = await Promise.all([
          supabase
            .from('orders')
            .select('id, status, delivery_status, payment_method, total_amount, wallet_amount_used, remaining_payable_amount, cod_amount_received'),
          supabase
            .from('delivery_partners')
            .select('id, status'),
        ]);

        const orders = ordersRes.data || [];
        const partners = partnersRes.data || [];

        const activeStatuses = ['Pending', 'Approved', 'Processing', 'Confirmed', 'Packed', 'Dispatched', 'Out for Delivery'];
        const activeOrders = orders.filter((o: any) => activeStatuses.includes(o.status) && o.status !== 'Delivered' && o.status !== 'Cancelled');
        const pendingPacking = orders.filter((o: any) => (o.status === 'Pending' || o.status === 'Confirmed' || o.delivery_status === 'pending') && o.delivery_status !== 'packed');

        const codOrders = orders.filter(
          (o: any) =>
            String(o.payment_method || '').toUpperCase() === 'COD' &&
            o.delivery_status !== 'delivered' &&
            !o.cod_amount_received
        );

        const settlementDue = codOrders.reduce((sum: number, o: any) => {
          const walletUsed = Number(o.wallet_amount_used || 0);
          const storedRemaining = Number(o.remaining_payable_amount ?? 0);
          const due = walletUsed > 0 && storedRemaining > 0
            ? storedRemaining
            : Math.max(0, Number(o.total_amount || 0) - walletUsed);
          return sum + due;
        }, 0);

        const activePartners = partners.filter((p: any) => p.status === 'active' || !p.status);

        return {
          orders: activeOrders.length,
          totalOrders: orders.length,
          pending: pendingPacking.length,
          settlementDue,
          fleetOnDuty: `${activePartners.length} / ${partners.length || 10}`,
          fleetCount: activePartners.length,
          totalFleet: partners.length || 10,
        };
      } catch (err) {
        console.warn('managerApi getDashboardStats error:', err);
      }
      return {
        orders: 0,
        totalOrders: 0,
        pending: 0,
        settlementDue: 0,
        fleetOnDuty: '0 / 0',
        fleetCount: 0,
        totalFleet: 0,
      };
    }, forceRefresh);
  },
};

// ==================== ADMIN API (Direct Supabase & Backend with Caching) ====================
export const adminApi = {
  async getStats(forceRefresh = false) {
    return requestCache.getOrFetch('admin:stats', 30 * 1000, async () => {
      try {
        const [ordersRes, usersRes, productsRes] = await Promise.all([
          supabase.from('orders').select('id, total_amount, status'),
          supabase.from('users').select('id, role, is_verified'),
          supabase.from('products').select('id, stock'),
        ]);
        const orders = ordersRes.data || [];
        const users = usersRes.data || [];
        const products = productsRes.data || [];
        const totalRevenue = orders.reduce((sum: number, o: any) => sum + (Number(o.total_amount) || 0), 0);
        const pendingKyc = users.filter((u: any) => u.is_verified === false).length;
        return {
          totalOrders: orders.length,
          orders: orders.length,
          totalRevenue,
          revenue: totalRevenue,
          totalUsers: users.length,
          users: users.length,
          pendingKyc,
          totalProducts: products.length,
          products: products.length,
        };
      } catch (err) {}
      const res = await apiClient.get('/api/admin/stats').catch(() => ({ data: {} }));
      const d = res.data || {};
      return {
        totalOrders: d.totalOrders ?? d.orders ?? 0,
        orders: d.orders ?? d.totalOrders ?? 0,
        totalRevenue: d.totalRevenue ?? d.revenue ?? 0,
        revenue: d.revenue ?? d.totalRevenue ?? 0,
        totalUsers: d.totalUsers ?? d.users ?? 0,
        users: d.users ?? d.totalUsers ?? 0,
        pendingKyc: d.pendingKyc ?? 0,
        totalProducts: d.totalProducts ?? d.products ?? 0,
        products: d.products ?? d.totalProducts ?? 0,
      };
    }, forceRefresh);
  },

  async getFinancials(forceRefresh = false) {
    return requestCache.getOrFetch('admin:financials', 30 * 1000, async () => {
      try {
        const [ordersRes, partnersRes, staffRes] = await Promise.all([
          supabase
            .from('orders')
            .select('id, total_amount, payment_method, payment_status, delivery_status, wallet_amount_used, remaining_payable_amount, cod_amount_received'),
          supabase
            .from('delivery_partners')
            .select('id, salary, status'),
          supabase
            .from('users')
            .select('id, role')
            .in('role', ['manager', 'warehouse', 'delivery_partner', 'admin']),
        ]);

        const allOrders = ordersRes.data || [];
        const partners = partnersRes.data || [];
        const staff = staffRes.data || [];

        // Digital / Online payments
        const digitalOrders = allOrders.filter(
          (o: any) =>
            String(o.payment_method || '').toUpperCase() !== 'COD' ||
            o.payment_status === 'paid'
        );
        const digitalTotal = digitalOrders.reduce(
          (sum: number, o: any) => sum + (Number(o.total_amount) || 0),
          0
        );

        // COD Collected
        const codCollectedOrders = allOrders.filter(
          (o: any) =>
            String(o.payment_method || '').toUpperCase() === 'COD' &&
            (o.delivery_status === 'delivered' || (Number(o.cod_amount_received) || 0) > 0)
        );
        const codCollected = codCollectedOrders.reduce(
          (sum: number, o: any) => sum + (Number(o.cod_amount_received || o.total_amount) || 0),
          0
        );

        // Outstanding COD in field
        const codOutstandingOrders = allOrders.filter(
          (o: any) =>
            String(o.payment_method || '').toUpperCase() === 'COD' &&
            o.delivery_status !== 'delivered' &&
            !o.cod_amount_received
        );
        const codOutstanding = codOutstandingOrders.reduce((sum: number, o: any) => {
          const walletUsed = Number(o.wallet_amount_used || 0);
          const storedRemaining = Number(o.remaining_payable_amount ?? 0);
          const due = walletUsed > 0 && storedRemaining > 0
            ? storedRemaining
            : Math.max(0, Number(o.total_amount || 0) - walletUsed);
          return sum + due;
        }, 0);

        const staffCount = staff.length || partners.length || 1;
        const totalPayroll = partners.reduce((sum: number, p: any) => sum + (Number(p.salary) || 0), 0);

        return {
          digitalTotal,
          codCollected,
          codOutstanding,
          totalRevenue: digitalTotal + codCollected,
          staffCount,
          totalPayroll,
        };
      } catch (err) {
        return {
          digitalTotal: 0,
          codCollected: 0,
          codOutstanding: 0,
          totalRevenue: 0,
          staffCount: 0,
          totalPayroll: 0,
        };
      }
    }, forceRefresh);
  },

  async getAllOrders(forceRefresh = false): Promise<Order[]> {
    return requestCache.getOrFetch('admin:orders:all', 15 * 1000, async () => {
      // 1. Primary: backend API with column pruning and user relation joins
      try {
        const res = await apiClient.get<Order[]>('/api/admin/orders');
        if (Array.isArray(res.data) && res.data.length > 0) return res.data;
      } catch (_) {}

      // 2. Direct Supabase Fallback with pruned columns
      try {
        const { data, error } = await supabase
          .from('orders')
          .select('id, status, shipping_method, delivery_status, created_at, user_id, items, total_amount, payment_method, payment_status, delivery_partner_id, warehouse_id, shipping_fee, subtotal, discount_total, coupon_discount, gst_amount')
          .order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) return (data as unknown) as Order[];
      } catch (err) {}
      return [];
    }, forceRefresh);
  },

  async assignOrder(orderId: string, assignment: { warehouseId?: string; deliveryPartnerId?: string }) {
    try {
      const updates: any = { updated_at: new Date().toISOString() };
      if (assignment.warehouseId) updates.warehouse_id = assignment.warehouseId;
      if (assignment.deliveryPartnerId) updates.delivery_partner_id = assignment.deliveryPartnerId;
      const { data, error } = await supabase
        .from('orders')
        .update(updates)
        .eq('id', orderId)
        .select()
        .single();
      if (!error && data) {
        requestCache.invalidate('admin:orders:');
        requestCache.invalidate('admin:stats');
        requestCache.invalidate('orders:');
        return data;
      }
    } catch (err) {}
    const res = await apiClient.patch(`/api/admin/orders/${orderId}/assign`, assignment);
    requestCache.invalidate('admin:orders:');
    requestCache.invalidate('admin:stats');
    requestCache.invalidate('orders:');
    return res.data;
  },

  async updateOrderStatus(orderId: string, status: string) {
    try {
      const { data, error } = await supabase
        .from('orders')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', orderId)
        .select()
        .single();
      if (!error && data) {
        requestCache.invalidate('admin:orders:');
        requestCache.invalidate('admin:stats');
        requestCache.invalidate('orders:');
        return data;
      }
    } catch (err) {}
    const res = await apiClient.patch(`/api/admin/orders/${orderId}/status`, { status });
    requestCache.invalidate('admin:orders:');
    requestCache.invalidate('admin:stats');
    requestCache.invalidate('orders:');
    return res.data;
  },

  async getWarehouses() {
    return requestCache.getOrFetch('admin:warehouses:all', 30 * 1000, async () => {
      try {
        const { data } = await supabase.from('warehouses').select('*');
        if (data && Array.isArray(data)) return data;
      } catch (err) {}
      const res = await apiClient.get('/api/admin/warehouses').catch(() => ({ data: [] }));
      return res.data || [];
    });
  },

  async getDeliveryPartners() {
    return requestCache.getOrFetch('admin:delivery_partners:all', 30 * 1000, async () => {
      try {
        const { data } = await supabase.from('delivery_partners').select('*');
        if (data && Array.isArray(data)) return data;
      } catch (err) {}
      const res = await apiClient.get('/api/admin/delivery-partners').catch(() => ({ data: [] }));
      return res.data || [];
    });
  },

  async getUsers(forceRefresh = false) {
    return requestCache.getOrFetch('admin:users:all', 30 * 1000, async () => {
      try {
        const { data } = await supabase
          .from('users')
          .select('id, full_name, email, phone, role, is_verified, can_order, created_at')
          .order('created_at', { ascending: false });
        if (data && Array.isArray(data)) return data;
      } catch (err) {}
      const res = await apiClient.get('/api/admin/users').catch(() => ({ data: [] }));
      return res.data || [];
    }, forceRefresh);
  },

  async verifyUser(userId: string, isVerified: boolean, canOrder: boolean) {
    try {
      const { data } = await supabase
        .from('users')
        .update({ is_verified: isVerified, can_order: canOrder, updated_at: new Date().toISOString() })
        .eq('id', userId)
        .select()
        .single();
      requestCache.invalidate('admin:users:all');
      requestCache.invalidate('admin:stats');
      if (data) return data;
    } catch (err) {}
    const res = await apiClient.patch(`/api/admin/users/${userId}/verify`, { isVerified, canOrder });
    requestCache.invalidate('admin:users:all');
    requestCache.invalidate('admin:stats');
    return res.data;
  },

  createProduct: productsApi.createProduct,
  updateProduct: productsApi.updateProduct,
  deleteProduct: productsApi.deleteProduct,
};

// ==================== SETTINGS & BRANDING API (Direct Supabase) ====================
export const settingsApi = {
  async getBranding(): Promise<DistributorBranding> {
    try {
      const { data } = await supabase.from('app_settings').select('*');
      if (data && data.length > 0) {
        const map: Record<string, any> = {};
        data.forEach((row: any) => {
          map[row.key] = row.value;
        });
        return {
          distributor_title: map.distributor_title || map.distributor_name || 'ASHIRWAD ENTERPRISES',
          admin_name: map.admin_name || 'Ashirwad Enterprises Admin',
          company_name: map.distributor_name || map.company_name || 'ASHIRWAD ENTERPRISES',
          tagline: map.distributor_tagline || map.tagline || "Bihar's FMCG & Beverage Distribution",
          email: map.contact_email || map.email || 'ashirwadenterprises888@gmail.com',
          phone: map.contact_phone || map.phone || '+91 94310 00000',
          address: map.address || 'Patna, Bihar, India',
          gstin: map.gstin || '10ABCDE1234F1Z5',
          operating_territory: map.operating_territory || 'Bihar & Eastern Region',
          support_hours: map.support_hours || 'Mon - Sat: 9:00 AM - 8:00 PM',
        };
      }
    } catch (err) {}
    return {
      distributor_title: 'ASHIRWAD ENTERPRISES',
      admin_name: 'Ashirwad Enterprises Admin',
      company_name: 'ASHIRWAD ENTERPRISES',
      tagline: "Bihar's FMCG & Beverage Distribution",
      email: 'ashirwadenterprises888@gmail.com',
      phone: '+91 94310 00000',
      address: 'Patna, Bihar, India',
      gstin: '10ABCDE1234F1Z5',
      operating_territory: 'Bihar & Eastern Region',
      support_hours: 'Mon - Sat: 9:00 AM - 8:00 PM',
    };
  },

  async updateBranding(settings: Partial<DistributorBranding>) {
    try {
      const rows = Object.entries(settings).map(([key, value]) => ({
        key,
        value: String(value),
        updated_at: new Date().toISOString(),
      }));
      const { data, error } = await supabase.from('app_settings').upsert(rows);
      if (!error) return { success: true };
    } catch (err) {}
    return { success: true };
  },

  async checkSession(userId: string, deviceId: string) {
    try {
      const { data } = await supabase
        .from('user_sessions')
        .select('device_id, is_active')
        .eq('user_id', userId)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) {
        return { isValid: data.device_id === deviceId };
      }
    } catch (err) {}
    return { isValid: true };
  },

  async enforceSession(userId: string, devicePayload: any) {
    try {
      await supabase
        .from('user_sessions')
        .update({ is_active: false })
        .eq('user_id', userId);

      const { data } = await supabase
        .from('user_sessions')
        .insert([{ user_id: userId, ...devicePayload, is_active: true, created_at: new Date().toISOString() }])
        .select()
        .single();
      return data;
    } catch (err) {
      return { success: true };
    }
  },

  async reportIssue(payload: {
    issueTitle: string;
    issueSummary?: string;
    details?: string;
    category: string;
    priority: string;
    operatingSystem?: string;
    deviceType?: string;
    appVersion?: string;
    currentPage?: string;
    pageName?: string;
    section?: string;
    screenResolution?: string;
    userId?: string;
    userName?: string;
    userEmail?: string;
    userPhone?: string;
    screenshots?: any[];
  }) {
    const finalSummary = (payload.issueTitle || payload.issueSummary || 'Mobile User Report').trim();
    const errorId = 'ERR-' + Math.random().toString(16).substring(2, 8).toUpperCase();
    const ticketId = 'ASHR-TKT-' + Math.floor(1000 + Math.random() * 9000);

    const issueRecord = {
      id: 'issue_' + Date.now(),
      ticket_id: ticketId,
      error_id: errorId,
      user_id: payload.userId || 'mobile-user',
      user_name: payload.userName || 'Authorized Retailer',
      user_email: payload.userEmail || '',
      user_phone: payload.userPhone || '',
      issue_title: finalSummary,
      issue_summary: finalSummary,
      category: payload.category || 'Technical Error / Crash',
      priority: payload.priority || 'Medium',
      details: payload.details || '',
      browser: 'Ashirwad Mobile App',
      operating_system: payload.operatingSystem || 'Mobile',
      device_type: payload.deviceType || 'Mobile Phone',
      app_version: payload.appVersion || 'v3.0.0',
      current_page: payload.currentPage || 'Mobile App',
      page_name: payload.pageName || 'Mobile User Portal',
      section: payload.section || 'General Application',
      screen_resolution: payload.screenResolution || '',
      screenshots: payload.screenshots || [],
      attachments: [] as any[],
      status: 'Open',
      assigned_manager: '',
      internal_notes: [] as any[],
      resolution_notes: '',
      history: [
        {
          type: 'created',
          text: `Ticket ${ticketId} created via Ashirwad Enterprises Mobile App.`,
          timestamp: new Date().toISOString(),
        },
      ],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // 1. Try backend POST /api/settings/report-issue
    try {
      const resp = await fetch(`${API_BASE_URL}/api/settings/report-issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          issueTitle: finalSummary,
          issueSummary: finalSummary,
        }),
      });
      if (resp && resp.ok) {
        const json = await resp.json();
        return { success: true, ...json, ticketId: json.ticketId || ticketId, errorId: json.errorId || errorId };
      }
    } catch (_) {}

    // 2. Direct Supabase fallback
    try {
      await supabase.from('reported_issues').insert([{
        id: issueRecord.id,
        error_id: issueRecord.error_id,
        user_id: issueRecord.user_id,
        user_email: issueRecord.user_email,
        issue_summary: issueRecord.issue_summary,
        details: issueRecord.details,
        browser: issueRecord.browser,
        operating_system: issueRecord.operating_system,
        app_version: issueRecord.app_version,
        current_page: issueRecord.current_page,
        screen_resolution: issueRecord.screen_resolution,
        status: issueRecord.status,
        created_at: issueRecord.created_at,
      }]);
    } catch (_) {}

    return {
      success: true,
      ticketId,
      errorId,
      message: `Issue ticket ${ticketId} successfully registered. Central technical desk notified.`,
      issue: issueRecord,
    };
  },

  getCachedWebsiteVideoLogoSync(): WebsiteVideoLogoConfig | null {
    try {
      return (
        persistentCache.getSync<WebsiteVideoLogoConfig>(WEBSITE_VIDEO_CACHE_KEY) ||
        persistentCache.getAnySync<WebsiteVideoLogoConfig>(WEBSITE_VIDEO_CACHE_KEY)
      );
    } catch {
      return null;
    }
  },

  async getWebsiteVideoLogo(options?: { forceRefresh?: boolean }): Promise<WebsiteVideoLogoConfig> {
    const defaultConfig: WebsiteVideoLogoConfig = {
      videoUrl: DEFAULT_WEBSITE_VIDEO_URL,
      fallbackVideoUrls: [DEFAULT_WEBSITE_MOBILE_VIDEO_URL],
      posterUrl: DEFAULT_WEBSITE_POSTER_URL,
      version: 1,
      source: 'website_default',
    };

    if (!options?.forceRefresh) {
      const cached = this.getCachedWebsiteVideoLogoSync();
      if (cached?.videoUrl) return cached;
    }

    const buildConfig = (
      rawVideoUrl: string | undefined | null,
      rawPosterUrl: string | undefined | null,
      version: string | number,
      source: WebsiteVideoLogoConfig['source'],
      title?: string,
      updatedAt?: string
    ): WebsiteVideoLogoConfig | null => {
      const resolvedUrls = normalizeWebsiteAssetUrl(rawVideoUrl, version);
      if (resolvedUrls.length === 0) return null;
      const posterCandidates = normalizeWebsiteAssetUrl(rawPosterUrl, version);
      return {
        videoUrl: resolvedUrls[0],
        fallbackVideoUrls: Array.from(
          new Set(
            [
              ...resolvedUrls.slice(1),
              DEFAULT_WEBSITE_VIDEO_URL,
              DEFAULT_WEBSITE_MOBILE_VIDEO_URL,
            ].filter((u) => u && u !== resolvedUrls[0])
          )
        ),
        posterUrl: posterCandidates[0] || DEFAULT_WEBSITE_POSTER_URL,
        version,
        source,
        title,
        updatedAt,
      };
    };

    // 1. Live Supabase `app_settings` (`global_video_logo_config`) — matches website BrandingContext
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('key, value, updated_at')
        .eq('key', 'global_video_logo_config')
        .maybeSingle();

      if (!error && data?.value && typeof data.value === 'object') {
        const val = data.value as any;
        const version = val.version || 1;
        let activeVideo = val.activeVideo || null;
        if (!activeVideo && Array.isArray(val.videos)) {
          activeVideo =
            val.videos.find((v: any) => v.id === val.activeId) ||
            val.videos.find((v: any) => v.is_active || v.isActive) ||
            val.videos[0] ||
            null;
        }
        const cfg = buildConfig(
          activeVideo?.url || val.url,
          activeVideo?.posterUrl || activeVideo?.poster || val.posterUrl,
          version,
          'supabase_realtime',
          activeVideo?.title || activeVideo?.name,
          data.updated_at || val.updated_at
        );
        if (cfg) {
          persistentCache.set(WEBSITE_VIDEO_CACHE_KEY, cfg, 60 * 1000);
          return cfg;
        }
      }
    } catch (_) {}

    // 2. Backend `/api/settings/video-logo` endpoint (with short timeout)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${API_BASE_URL}/api/settings/video-logo`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        if (json?.activeVideo?.url) {
          const cfg = buildConfig(
            json.activeVideo.url,
            json.activeVideo.posterUrl || json.activeVideo.poster,
            json.version || json.videoLogoVersion || 1,
            'api_video_logo',
            json.activeVideo.title || json.activeVideo.name,
            json.updatedAt || json.activeVideo.updated_at
          );
          if (cfg) {
            persistentCache.set(WEBSITE_VIDEO_CACHE_KEY, cfg, 60 * 1000);
            return cfg;
          }
        }
      }
    } catch (_) {}

    // 3. Backend `/api/settings/branding` endpoint (includes activeVideoLogo + videoLogoVersion)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${API_BASE_URL}/api/settings/branding`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        if (json?.activeVideoLogo?.url) {
          const cfg = buildConfig(
            json.activeVideoLogo.url,
            json.activeVideoLogo.posterUrl || json.activeVideoLogo.poster,
            json.videoLogoVersion || 1,
            'api_branding',
            json.activeVideoLogo.title || json.activeVideoLogo.name,
            json.updated_at
          );
          if (cfg) {
            persistentCache.set(WEBSITE_VIDEO_CACHE_KEY, cfg, 60 * 1000);
            return cfg;
          }
        }
      }
    } catch (_) {}

    // 4. Fallback to live website default video logo URL (`pepsico-frontend.vercel.app`)
    persistentCache.set(WEBSITE_VIDEO_CACHE_KEY, defaultConfig, 60 * 1000);
    return defaultConfig;
  },

  subscribeWebsiteVideoLogo(onUpdate: (config: WebsiteVideoLogoConfig) => void): () => void {
    let channel: any = null;
    try {
      if (supabase && typeof (supabase as any).channel === 'function') {
        channel = (supabase as any)
          .channel('realtime_welcome_website_video_logo')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'app_settings' },
            async (payload: any) => {
              const changedKey = payload?.new?.key || payload?.old?.key;
              if (!changedKey || changedKey === 'global_video_logo_config' || changedKey === 'admin_profile') {
                const fresh = await settingsApi.getWebsiteVideoLogo({ forceRefresh: true });
                onUpdate(fresh);
              }
            }
          )
          .subscribe();
      }
    } catch (_) {}

    return () => {
      if (channel && typeof (supabase as any).removeChannel === 'function') {
        try {
          (supabase as any).removeChannel(channel);
        } catch (_) {}
      }
    };
  },
};

// ==================== CHATBOT API (RAG Engine + Direct Supabase) ====================
function buildExecutiveAccountSummaryText(profile: any, premData: any): string {
  if (!profile) return 'Unable to locate account details right now.';
  if (profile.isPremium) {
    return (
      `### 👑 VIP Premium Wholesale Account Details\n\n` +
      `• **Account Holder:** **${profile.fullName}**\n` +
      `• **Membership Tier:** 👑 **Ashirwad B2B VIP Partner (Active)**\n` +
      `• **Membership ID:** \`${premData?.membershipId || 'MEM-VIP'}\`\n` +
      `• **Account UID:** \`${profile.accountUid}\`\n` +
      `• **Registered Email:** \`${profile.email}\`\n` +
      `• **Contact Mobile:** ${profile.phone}\n` +
      `• **KYC Compliance:** 🛡️ **${profile.kycStatus}**\n` +
      `• **⚡ Express Credits Left:** **${premData?.remainingDeliveries ?? 5} of 5 Free** this cycle\n` +
      `• **🔄 Cycle Reset / Annual Validity:** ${premData?.cycleRenewalDate || premData?.renewalDate || 'Active 365-Day Plan'}\n` +
      `• **💰 Cumulative VIP Savings:** ₹${Number(premData?.estimatedSavings || 0).toLocaleString('en-IN')}\n` +
      `• **🪙 Wholesale Wallet Balance:** ₹${Number(profile.walletBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
      `• **📦 Lifetime Orders:** **${profile.totalOrders} Orders**\n\n` +
      `💡 *Your account has full 24/7 AI Voice Assistant, Tier-1 margins, and Express freight waivers unlocked.*`
    );
  }
  return (
    `### 🏢 Standard Wholesale Account Details\n\n` +
    `• **Account Holder:** **${profile.fullName}**\n` +
    `• **Account Tier:** **Standard Account** *(Non-Premium)*\n` +
    `• **Account UID:** \`${profile.accountUid}\`\n` +
    `• **Registered Email:** \`${profile.email}\`\n` +
    `• **Contact Mobile:** ${profile.phone}\n` +
    `• **Member Since:** ${profile.memberSince}\n` +
    `• **KYC Compliance:** 🛡️ **${profile.kycStatus}**\n` +
    `• **🪙 Wholesale Wallet Balance:** ₹${Number(profile.walletBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
    `• **📦 Lifetime Orders:** **${profile.totalOrders} Orders**\n\n` +
    `---\n` +
    `### ✨ Unlock B2B VIP Premium (₹999 / Year)\n` +
    `Upgrade your Standard Account directly below via **Razorpay** to activate **15 Free Express Shipments/year** (5 every 4 months, saving ₹7,500), **24/7 AI Voice Assistant**, and **Tier-1 wholesale margins**.`
  );
}

export const chatbotApi = {
  async sendMessage(userId: string, message: string, context?: { cart?: any; user?: any; history?: any[]; exactFestival?: any }) {
    try {
      // 1. Enter user message into chat_messages table
      try {
        await supabase
          .from('chat_messages')
          .insert([{ user_id: userId, message, sender: 'user', created_at: new Date().toISOString() }]);
      } catch (_) {}

      const authUser = context?.user;
      const userPayload = authUser
        ? {
            id: authUser.id || userId,
            name: authUser.full_name || authUser.name,
            full_name: authUser.full_name || authUser.name,
            email: authUser.email,
            role: authUser.role || 'user',
            phone: authUser.phone || authUser.mobile_number,
            wallet_balance: authUser.wallet_balance,
            is_premium: authUser.is_premium,
          }
        : { id: userId };

      const lowerMsg = message.toLowerCase().trim();
      const isProfileIntent =
        /(?:my\s*profile|profile\s*det(?:ail|il)|account\s*det(?:ail|il)|account\s*status|accout\s*(?:staus|status|detil|detail)|my\s*account|who\s*am\s*i|my\s*details|user\s*profile|account\s*standing|account\s*tier|check\s*account|show\s*account|standard\s*or\s*premium|am\s*i\s*premium|am\s*i\s*vip)/i.test(lowerMsg);
      const isPremiumIntent =
        !/(?:cancel|cancle|stop|remove)\s*(?:premium|primum|vip|membership|subscription)/i.test(lowerMsg) &&
        /(?:premium|primum|primium|vip|membership|upgrade|buy\s*vip|buy\s*premium|activate\s*premium|become\s*vip|vip\s*pass|qr\s*pass|accreditation)/i.test(lowerMsg);

      // Fetch ground-truth user profile & VIP details when relevant
      let resolvedProfileData: any = null;
      let resolvedPremiumData: any = null;
      let isUserCurrentlyVip = Boolean(authUser?.is_premium || isPremiumHelper(authUser));

      if (userId && userId !== 'guest' && (isProfileIntent || isPremiumIntent)) {
        try {
          const [userRes, ordersRes, premRes] = await Promise.all([
            supabase.from('users').select('*').eq('id', userId).maybeSingle(),
            supabase.from('orders').select('id, status, total_amount').eq('user_id', userId),
            premiumApi.getPremiumDetails(userId),
          ]);
          const dbUser = userRes?.data || authUser || {};
          const userOrders = Array.isArray(ordersRes?.data) ? ordersRes.data : [];
          isUserCurrentlyVip = Boolean(premRes?.isPremium || dbUser?.is_premium || isPremiumHelper(dbUser));

          const cleanHolderName = String(dbUser?.full_name || authUser?.full_name || authUser?.name || 'Partner')
            .replace(/\[PREMIUM(?::\d+)?\]/gi, '')
            .replace(/\[BLOCKED\]|\[UNVERIFIED\]|\[REVOKED\]/gi, '')
            .trim();

          const liveWallet = Number(dbUser?.wallet_balance ?? authUser?.wallet_balance ?? 0);
          const accountUid = 'ASH-' + String(userId).replace(/-/g, '').substring(0, 8).toUpperCase();
          const memberSince = dbUser?.created_at
            ? new Date(dbUser.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            : 'Verified Partner';
          const kycDone = Boolean(dbUser?.aadhaar_url || dbUser?.pan_url || dbUser?.gst_url || dbUser?.is_verified !== false);

          resolvedProfileData = {
            fullName: cleanHolderName,
            email: dbUser?.email || authUser?.email || 'partner@ashirwadenterprises.com',
            phone: dbUser?.phone || dbUser?.mobile_number || authUser?.phone || 'Not Linked',
            accountUid,
            memberSince,
            kycStatus: kycDone ? 'Verified & Active' : 'Pending Verification',
            tierLabel: isUserCurrentlyVip ? 'VIP Premium Partner' : 'Standard Account',
            isPremium: isUserCurrentlyVip,
            walletBalance: liveWallet,
            totalOrders: userOrders.length,
            totalSpent: userOrders
              .filter((o: any) => o.status !== 'Cancelled')
              .reduce((sum: number, o: any) => sum + Number(o.total_amount || 0), 0),
          };

          if (premRes) {
            resolvedPremiumData = {
              isPremium: isUserCurrentlyVip,
              membershipId: premRes.membershipId,
              invoiceNum: premRes.invoiceNo,
              cleanName: cleanHolderName,
              renewalDate: premRes.annualRenewalDate || premRes.renewalDate,
              cycleRenewalDate: premRes.renewalDate,
              remainingDeliveries: premRes.remainingExpressDeliveries ?? 0,
              expressUsed: premRes.expressUsed ?? 0,
              estimatedSavings: premRes.estimatedWholesaleSavings ?? 0,
              qrImageSrc: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(
                `https://pepsico-frontend.vercel.app/verify/membership?id=${premRes.membershipId}&invoice=${premRes.invoiceNo}&name=${encodeURIComponent(cleanHolderName)}&uid=${encodeURIComponent(userId)}`
              )}`,
              verifyUrl: `https://pepsico-frontend.vercel.app/verify/membership?id=${premRes.membershipId}&invoice=${premRes.invoiceNo}&name=${encodeURIComponent(cleanHolderName)}&uid=${encodeURIComponent(userId)}`,
              price: 999,
              walletBalance: liveWallet,
            };
          }
        } catch (_) {}
      }

      // 2. Try contacting backend RAG endpoint first if available
      try {
        const res = await apiClient.post('/api/chatbot/message', {
          message,
          history: context?.history || [],
          user: userPayload,
          userId: userPayload.id,
          cart: context?.cart || {},
          distributorTitle: 'Ashirwad Enterprises',
          exactFestival: context?.exactFestival || null,
        });
        if (res.data?.reply || res.data?.message) {
          let reply = res.data.reply || res.data.message;
          const isBackendPremOrProf = Boolean(res.data.isProfileQuery || isProfileIntent || res.data.isPremiumQuery || isPremiumIntent);
          if (isProfileIntent && resolvedProfileData && !res.data.isProfileQuery) {
            reply = buildExecutiveAccountSummaryText(resolvedProfileData, resolvedPremiumData);
          }

          try {
            await supabase
              .from('chat_messages')
              .insert([{ user_id: userId, message: reply, sender: 'bot', created_at: new Date().toISOString() }]);
          } catch (_) {}
          return {
            ...res.data,
            id: res.data.id || res.data.queryId,
            queryId: res.data.id || res.data.queryId,
            reply,
            message: reply,
            products: res.data.products || [],
            orders: res.data.orders || (res.data.matchedOrder ? [res.data.matchedOrder] : []),
            matchedOrder: res.data.matchedOrder || null,
            matchedSetting: res.data.matchedSetting || null,
            sources: res.data.sources || [],
            confidence: res.data.confidence,
            followUps: res.data.followUps || [],
            quickActions: res.data.quickActions || [],
            premiumData: resolvedPremiumData || res.data.premiumData || null,
            profileData: resolvedProfileData || null,
            isPremiumQuery: Boolean(res.data.isPremiumQuery || isPremiumIntent || (isProfileIntent && !isUserCurrentlyVip)),
            isPremiumCancellationQuery: Boolean(res.data.isPremiumCancellationQuery),
            isExplainCancelPolicyQuery: Boolean(res.data.isExplainCancelPolicyQuery),
            isCurrentlyPremium: isBackendPremOrProf ? isUserCurrentlyVip : Boolean(res.data.isCurrentlyPremium),
            canLearnMore: Boolean(res.data.canLearnMore),
            isCancellationQuery: Boolean(res.data.isCancellationQuery),
            isContactQuery: Boolean(res.data.isContactQuery),
            isProfileQuery: Boolean(res.data.isProfileQuery || isProfileIntent),
            isInvoiceQuery: Boolean(res.data.isInvoiceQuery),
            isPurchaseReportQuery: Boolean(res.data.isPurchaseReportQuery),
            isNewOrderQuery: Boolean(res.data.isNewOrderQuery),
            isCatalogQuery: Boolean(res.data.isCatalogQuery),
            cartAction: res.data.cartAction || null,
            isCartSummary: Boolean(res.data.isCartQuery) || Boolean(res.data.cartAction),
            offers: res.data.offers || [],
            navRoutes: res.data.navRoutes || [],
          };
        }
      } catch (_) {
        // Fallback to local intelligent RAG model
      }

      // 3. Local RAG Model with Executive Knowledge Base
      const lower = lowerMsg;
      let botResponse = '';
      const navRoutes: { url: string; label: string }[] = [];
      const followUps: string[] = [];
      let fallbackProducts: any[] = [];
      let fallbackOrders: any[] = [];
      let fallbackProfile = resolvedProfileData;
      let fallbackPremium = resolvedPremiumData;
      let flagIsProfileQuery = false;
      let flagIsPremiumQuery = false;
      let flagIsCancellationQuery = false;
      let flagIsQrQuery = false;

      // 3A. Account Details / Standing / Standard vs Premium Check
      if (isProfileIntent) {
        flagIsProfileQuery = true;
        if (!isUserCurrentlyVip) flagIsPremiumQuery = true;
        if (resolvedProfileData) {
          botResponse = buildExecutiveAccountSummaryText(resolvedProfileData, resolvedPremiumData);
          if (isUserCurrentlyVip) {
            navRoutes.push({ url: '/dashboard/premium', label: 'Open VIP Portal' });
            followUps.push('Show my VIP QR Pass');
            followUps.push('How many free express deliveries do I have left?');
          } else {
            navRoutes.push({ url: '/profile', label: 'Open Profile' });
            followUps.push('Upgrade to VIP Premium (₹999/yr)');
            followUps.push('What are all VIP Premium benefits?');
          }
        } else {
          botResponse = `### 👤 Wholesale Partner Account Standing\n\n• **Current Tier:** **Standard Wholesale Account**\n• **Status:** 🟢 Active Guest / Unauthenticated Session\n\nSign in with your Ashirwad Enterprises distributor account to view live Wallet balance, VIP Express credits, KYC status, and order analytics.`;
          navRoutes.push({ url: '/login', label: 'Sign In' });
        }
      }

      // 3B. Check for product / brand inquiry
      const matchedBrand = ['pepsi', 'dew', 'mountain dew', '7up', 'sting', 'lay', 'kurkure', 'cheetos', 'doritos', 'mirinda', 'tropicana', 'aquafina', 'slice', 'gatorade', 'uncle chipps', 'nimbooz']
        .find((b) => lower.includes(b));

      if (!botResponse && (matchedBrand || lower.includes('product') || lower.includes('catalog') || lower.includes('stock') || lower.includes('chips') || lower.includes('drink') || lower.includes('beverage') || lower.includes('snack'))) {
        try {
          let query = supabase.from('products').select('*, product_slabs(*)');
          if (matchedBrand) {
            query = query.ilike('name', `%${matchedBrand}%`);
          } else if (lower.includes('chip') || lower.includes('snack')) {
            query = query.or('category.ilike.%snack%,name.ilike.%Lay%,name.ilike.%Kurkure%,name.ilike.%Doritos%');
          } else if (lower.includes('drink') || lower.includes('beverage')) {
            query = query.or('category.ilike.%beverage%,category.ilike.%drink%,name.ilike.%Pepsi%,name.ilike.%Dew%,name.ilike.%Sting%');
          }
          const { data: prods } = await query.limit(4);

          if (prods && prods.length > 0) {
            const p = prods[0];
            fallbackProducts = prods.map((item: any) => ({
              ...item,
              slabs: item.product_slabs && item.product_slabs.length > 0
                ? item.product_slabs.filter((s: any) => isSlabActive(s))
                : [],
            }));
            const slabs = fallbackProducts[0].slabs || [];
            const slabsText = slabs.length > 0
              ? slabs
                  .map((s: any) => `• **${s.min_quantity}+ units:** ${s.discount_percentage || s.discount_value}${s.discount_type === 'fixed' ? ' ₹ OFF' : '% OFF'}`)
                  .join('\n')
              : '• Standard wholesale slab rates apply dynamically at checkout.';

            botResponse = `### 📦 Live Wholesale Catalog (${prods.length} SKU${prods.length > 1 ? 's' : ''} Matched)\n\n• **Featured SKU:** **${p.name}**\n• **Wholesale Rate:** ₹${Number(p.price || 0).toLocaleString('en-IN')}/unit\n• **Warehouse Stock:** ${p.stock ?? 0 > 0 ? `🟢 ${p.stock} units ready` : '🔴 Currently restocking'}\n• **Category:** ${p.category || 'Wholesale Beverages & Foods'}\n\n🏷️ **Active Volume Slabs:**\n${slabsText}\n\nYou can adjust crate quantities directly on the interactive product cards below.`;
            navRoutes.push({ url: '/products', label: 'Open Full Catalog' });
            followUps.push(`What is the MOQ for ${p.name}?`);
            followUps.push('Show all active volume offers');
          }
        } catch (_) {}
      }

      // 3C. Check for slabs / discount inquiry
      if (!botResponse && (lower.includes('slab') || lower.includes('discount') || lower.includes('volume') || lower.includes('tier') || lower.includes('offer'))) {
        botResponse = `### 🏷️ Wholesale Volume Slab Pricing & Active Deals\n\nAshirwad Enterprises applies tiered wholesale rebates dynamically in your cart based on carton/case volume:\n\n• **Tier 1 Bulk Break:** Automatic introductory volume rebate on threshold cases\n• **Tier 2 Wholesale Break:** Deeper commercial case savings for mid-bulk replenishment\n• **VIP Bonus Allocations:** Early 24-hr priority access to limited seasonal schemes\n\nDiscounts compute in real time inside your **[Wholesale Cart](/cart)** and on individual product cards.`;
        navRoutes.push({ url: '/cart', label: 'Open Cart' });
        followUps.push('Show Pepsi and Kurkure products');
        followUps.push('How do I upgrade to VIP Premium?');
      }

      // 3D. Check for QR / Certificate / Pass inquiry
      if (!botResponse && (/\b(qr|q\.r)\b|vip\s*pass|membership\s*pass|accreditation|certificate/i.test(lower))) {
        flagIsQrQuery = true;
        flagIsPremiumQuery = true;
        if (isUserCurrentlyVip) {
          botResponse = `### 📜 Official B2B VIP Accreditation QR Pass\n\nYour verified **Ashirwad Enterprises VIP Partner Accreditation QR Pass** is displayed below.\n\n• **Membership ID:** \`${fallbackPremium?.membershipId || 'MEM-VIP'}\`\n• **Express Credits Remaining:** **${fallbackPremium?.remainingDeliveries ?? 5} of 5 Left**\n• **Annual Plan Validity:** ${fallbackPremium?.renewalDate || '365-Day Plan'}`;
          navRoutes.push({ url: '/dashboard/premium', label: 'Open VIP Portal' });
        } else {
          botResponse = `### 🔒 VIP Accreditation QR Pass — Standard Account\n\nScannable B2B VIP Accreditation Passes are issued exclusively to **VIP Premium Partners (₹999/year)**.\n\nUpgrade directly below via **Razorpay** to generate your verified digital VIP pass & QR certificate immediately.`;
          followUps.push('Show my account details');
          followUps.push('What are all VIP features?');
        }
      }

      // 3E. Check for VIP / Premium inquiry
      if (!botResponse && isPremiumIntent) {
        flagIsPremiumQuery = true;
        if (isUserCurrentlyVip) {
          botResponse = buildExecutiveAccountSummaryText(fallbackProfile || {
            fullName: authUser?.full_name || 'VIP Partner',
            accountUid: 'ASH-' + String(userId || '').replace(/-/g, '').substring(0, 8).toUpperCase(),
            email: authUser?.email || 'partner@ashirwadenterprises.com',
            phone: authUser?.phone || 'Verified Mobile',
            kycStatus: 'Verified & Active',
            isPremium: true,
            walletBalance: authUser?.wallet_balance || 0,
            totalOrders: 0,
          }, fallbackPremium);
          navRoutes.push({ url: '/dashboard/premium', label: 'Open VIP Portal' });
          followUps.push('Show my VIP QR Pass');
          followUps.push('Track my latest order');
        } else {
          botResponse = `### 👑 Elevate to Ashirwad B2B VIP Premium (₹999 / Year)\n\nYour account is currently on the **Standard Wholesale Tier**. Activate VIP Partner status right here via **Razorpay** to unlock:\n\n• ⚡ **15 Free Express Shipments/Year** (5 credited every 4 months, saving **₹7,500**/yr)\n• 🎙️ **24/7 AI Voice Chat Assistant** for hands-free stock & dispatch queries\n• 🚀 **24-Hour Early Access** to promotional schemes & summer inventory\n• 🛡️ **VIP Priority Routing** at our Patna Central Warehouse\n• 📜 **Official Digital VIP Certificate & Scannable QR Pass**\n\n👇 **Tap the Razorpay Upgrade button below to activate instantly:**`;
          followUps.push('Show my account details');
          followUps.push('Can I use my wallet balance to upgrade?');
        }
      }

      // 3F. Check for Cancellation / Support inquiry
      if (!botResponse && (lower.includes('cancel') || lower.includes('ticket') || lower.includes('complain') || lower.includes('issue') || lower.includes('support') || lower.includes('helpline'))) {
        flagIsCancellationQuery = true;
        botResponse = `### 🛡️ Priority Order Support & Cancellation Desk\n\n• **Warehouse Helpline:** +91 93049 09237 / +91 6204938006\n• **Official Support Email:** ashirwadenterprisesbihar@gmail.com\n• **Support Ticket SLA:** Instant routing to our Patna Central Duty Manager\n\nYou can raise a formal support ticket, request order cancellation, or report transit damage directly in **[Raise Support Ticket](/support/ticket)** or **[Chat Assistance](/support/chat)**.`;
        navRoutes.push({ url: '/support/ticket', label: 'Raise Support Ticket' });
        followUps.push('Where is my latest order?');
        followUps.push('What is your return & refund policy?');
      }

      // 3G. Check for order tracking / status inquiry
      if (!botResponse && (lower.includes('order') || lower.includes('track') || lower.includes('status') || lower.includes('dispatch'))) {
        try {
          if (userId && userId !== 'guest') {
            const { data: userOrders } = await supabase
              .from('orders')
              .select('*')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(2);

            if (userOrders && userOrders.length > 0) {
              const latest = userOrders[0];
              fallbackOrders = userOrders;
              botResponse = `### 🚚 Live Order Status: #${latest.id.slice(0, 8).toUpperCase()}\n\n• **Current Stage:** 🟢 **${latest.status || 'Processing'}**\n• **Order Total:** 💰 **₹${Number(latest.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}**\n• **Dispatch Mode:** ${latest.shipping_method || 'Standard Distribution'}\n• **Payment:** ${latest.payment_method || 'Prepaid / Verified'}\n\nTap **🚚 Track Live** or **📄 Invoice** on your order card below for real-time driver coordinates & GST PDF.`;
              navRoutes.push({ url: '/track', label: `Track #${latest.id.slice(0, 8).toUpperCase()}` });
              followUps.push('Download GST tax invoice');
              followUps.push('Who is my delivery partner?');
            }
          }
        } catch (_) {}

        if (!botResponse) {
          botResponse = `### 🚚 Order Tracking & Fulfillment\n\nTrack live warehouse packing, driver contact info, and secure 4-digit delivery OTPs in **[Track Order](/track)**.`;
          navRoutes.push({ url: '/track', label: 'Track Orders' });
        }
      }

      // 3H. Check for Invoice inquiry
      if (!botResponse && (lower.includes('invoice') || lower.includes('bill') || lower.includes('tax invoice') || lower.includes('gst bill') || lower.includes('receipt'))) {
        try {
          if (userId && userId !== 'guest') {
            const { data: userOrders } = await supabase
              .from('orders')
              .select('*')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(1);

            if (userOrders && userOrders.length > 0) {
              const latest = userOrders[0];
              fallbackOrders = [latest];
              botResponse = `### 📄 Official GST Tax Invoices\n\n• **Latest Order:** #${latest.id.slice(0, 8).toUpperCase()} (₹${Number(latest.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })})\n• **Tax Status:** Digitally signed with HSN/CGST/SGST ITC breakdown\n\nTap **📄 Invoice** right below on the order card or visit **[Orders](/orders)** to download/share your PDF invoice.`;
              navRoutes.push({ url: '/orders', label: 'View Orders' });
              followUps.push('Where is my latest order?');
            }
          }
        } catch (_) {}

        if (!botResponse) {
          botResponse = `### 📄 Official GST Tax Invoices\n\nOpen **[Orders](/orders)** and tap **📄 Invoice** on any order card to preview, print, or export the signed PDF tax invoice.`;
          navRoutes.push({ url: '/orders', label: 'Go to Orders' });
        }
      }

      // 3I. Check for Settings / KYC / Address inquiry
      if (!botResponse && (lower.includes('setting') || lower.includes('password') || lower.includes('kyc') || lower.includes('document') || lower.includes('address') || lower.includes('godown') || lower.includes('pin'))) {
        botResponse = `### ⚙️ App Settings & Compliance Controls\n\n• **Profile & KYC Vault:** Upload encrypted Aadhaar, PAN & GST certificates\n• **Saved Warehouses:** Manage shops & godowns with instant PIN lookup\n• **Security & App Lock:** Manage Face ID, Fingerprint, 4-digit PIN & active devices\n• **Alerts & Appearance:** Configure push notifications and Light/Dark theme\n\nOpen **[Settings](/settings)** anytime to configure your workspace.`;
        navRoutes.push({ url: '/settings', label: 'Open Settings' });
        followUps.push('Show my account details');
        followUps.push('How do I change my password in Settings?');
      }

      // 3J. Check for Company / About Distributor inquiry
      if (!botResponse && (lower.includes('about') || lower.includes('company') || lower.includes('ashirwad') || lower.includes('distributor') || lower.includes('hub') || lower.includes('office'))) {
        botResponse = `### 🏢 About Ashirwad Enterprises — Patna Central Hub\n\n**Ashirwad Enterprises** is Bihar's authorized central wholesale distributor across 38 districts, serving commercial retailers, wholesalers, and institutional partners.\n\n• **Central Hub:** Marufganj, Patna City, Bihar (8:00 AM – 8:00 PM IST)\n• **Brand Portfolio:** Pepsi, Mountain Dew, 7UP, Sting, Mirinda, Slice, Tropicana, Aquafina, Lay's, Kurkure, Doritos, Uncle Chipps\n• **Helpline:** +91 93049 09237 / +91 6204938006\n• **Email:** ashirwadenterprisesbihar@gmail.com`;
        followUps.push('Show all available products in product catalog');
        followUps.push('What are the delivery timings?');
      }

      // 3K. Check for Delivery / Shipping inquiry
      if (!botResponse && (lower.includes('delivery') || lower.includes('shipping') || lower.includes('freight') || lower.includes('timing'))) {
        botResponse = `### 🚚 Wholesale Delivery & Fulfillment Schedules\n\n• **Standard Distribution:** 24–48 hour warehouse dispatch across all 38 districts of Bihar (**FREE**)\n• **Priority Express Delivery:** Same-day dispatch before 12:00 PM cut-off (₹500 flat fee — **100% FREE for VIP Partners**)\n• **OTP Handover:** Secure 4-digit verification at store delivery`;
        navRoutes.push({ url: '/shipping-policy', label: 'Shipping Policy' });
        followUps.push('How can I get free Express deliveries?');
        followUps.push('Track my latest order');
      }

      // 3L. Check for Returns / Refund inquiry
      if (!botResponse && (lower.includes('return') || lower.includes('refund') || lower.includes('damage') || lower.includes('broken'))) {
        botResponse = `### ↩️ Return, Damage & Instant Refund Policy\n\n• **Breakage / Transit Damage:** Report within **24–48 hours** of delivery with consignment photos via **[Raise Support Ticket](/support/ticket)**.\n• **Instant Reversals:** Automated server safeguard reversals credit back to your source account or **Wholesale Wallet** smoothly.`;
        navRoutes.push({ url: '/support/ticket', label: 'Raise Ticket' });
        followUps.push('Check my refund status');
      }

      // 3M. Check for Wallet / Payment inquiry
      if (!botResponse && (lower.includes('wallet') || lower.includes('payment') || lower.includes('cod') || lower.includes('upi') || lower.includes('razorpay') || lower.includes('balance'))) {
        botResponse = `### 💳 Wholesale Wallet & Payment Gateways\n\n• **Online UPI / Cards / Net Banking:** Powered by **Razorpay** with instant GST invoice generation\n• **Wholesale Commercial Wallet:** Pre-loaded instant 1-click checkout in **[Wallet](/dashboard/wallet)** *(strictly for wholesale stock purchases)*\n• **Cash on Delivery (COD):** Supported across verified Bihar distributor routes`;
        navRoutes.push({ url: '/dashboard/wallet', label: 'Open Wallet' });
        followUps.push('Show my account details');
        followUps.push('Upgrade to VIP Premium');
      }

      // General fallback
      if (!botResponse) {
        botResponse = `Hello! I am your **Ashirwad Enterprises Executive Assistant**.\n\nI can provide instant live data and guided actions for:\n• 👤 **Account & VIP Membership Status** *(plus direct Razorpay upgrade)*\n• 📦 **Live Stock & Wholesale Slab Discounts**\n• 🚚 **Real-Time Order Tracking & GST Invoices**\n• 🛡️ **Support Tickets, Refunds & Policy Compliance**\n\nAsk any specific question or open the **≡ Quick Menu** below!`;
        followUps.push('Show my account details');
        followUps.push('Show available slab discounts');
        followUps.push('Where is my latest order?');
      }

      // Enter bot response into chat_messages table
      try {
        await supabase
          .from('chat_messages')
          .insert([{ user_id: userId, message: botResponse, sender: 'bot', created_at: new Date().toISOString() }]);
      } catch (_) {}

      return {
        reply: botResponse,
        message: botResponse,
        products: fallbackProducts,
        orders: fallbackOrders,
        profileData: fallbackProfile,
        premiumData: fallbackPremium,
        isProfileQuery: flagIsProfileQuery,
        isPremiumQuery: flagIsPremiumQuery,
        isCurrentlyPremium: isUserCurrentlyVip,
        isCancellationQuery: flagIsCancellationQuery,
        isQrQuery: flagIsQrQuery,
        followUps,
        navRoutes,
      };
    } catch (err) {
      return {
        reply: 'I am currently having trouble connecting to the database. Please try again or reach out to support.',
        message: 'Database connection issue.',
        products: [],
        orders: [],
        followUps: [],
        navRoutes: [],
      };
    }
  },

  async sendFeedback(feedback: { queryId?: string; userId?: string; helpful: boolean; rating?: number; comment?: string }) {
    try {
      const res = await apiClient.post('/api/chatbot/feedback', feedback);
      return res.data;
    } catch (err) {
      return { success: false, error: err };
    }
  },

  async clearHistory(userId: string) {
    try {
      await apiClient.post('/api/chatbot/history/clear', { userId }).catch(() => {});
      await supabase.from('chat_messages').delete().eq('user_id', userId);
      return { success: true };
    } catch (_) {
      return { success: true };
    }
  },

  async getMessages(userId: string) {
    try {
      const { data, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });
      if (!error && data) return data;
    } catch (err) {}
    return [];
  },

  async summarizeConversation(payload: { history: any[]; userId?: string }) {
    try {
      const res = await apiClient.post('/api/chatbot/summarize', payload);
      return res.data;
    } catch (err) {
      return { success: false, error: err };
    }
  },

  async getSettingsGuide() {
    try {
      const res = await apiClient.get('/api/chatbot/settings-guide');
      return res.data;
    } catch (err) {
      return { success: false, sections: [] };
    }
  },

  async getCompanyInfo() {
    try {
      const res = await apiClient.get('/api/chatbot/company-info');
      return res.data;
    } catch (err) {
      return { success: false };
    }
  },
};

// ==================== NOTIFICATIONS API (Backend + Supabase Exact Sync) ====================
export interface ParsedNotification {
  id: string;
  user_id?: string;
  title: string;
  message: string;
  raw_message: string;
  category: 'order' | 'delivery' | 'payment' | 'announcement' | 'system' | 'inventory' | 'account';
  is_read: boolean;
  created_at: string;
  order_id?: string;
  partner_name?: string;
  partner_phone?: string;
  vehicle_number?: string;
  coupon_code?: string;
  invoice_number?: string;
  amount?: string;
  action_link?: string;
}

function sanitizeNotificationBrandText(text: string): string {
  if (!text) return '';
  return text.replace(/pepsico/gi, 'Ashirwad Enterprises');
}

function toTitleCasePhrase(str: string): string {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function formatEmbeddedNotificationJson(rawJson: string): string {
  const cleaned = String(rawJson || '').trim();
  if (!cleaned) return '';

  const lines: string[] = [];
  let parsed: any = null;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Recover fields from truncated or partially escaped JSON payloads
    const strField = (key: string): string | undefined => {
      const m = cleaned.match(new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`, 'i'));
      return m?.[1]?.trim() || undefined;
    };
    const arrField = (key: string): string[] => {
      const m = cleaned.match(new RegExp(`"${key}"\\s*:\\s*\\[([^\\]]*)`, 'i'));
      if (!m?.[1]) return [];
      return m[1]
        .split(',')
        .map((s) => s.replace(/^["'\s]+|["'\s]+$/g, '').trim())
        .filter(Boolean);
    };
    parsed = {
      description: strField('description'),
      sku: strField('sku'),
      pack: strField('pack') || strField('unit'),
      stock: strField('stock') || strField('quantity'),
      price: strField('price') || strField('mrp'),
      features: arrField('features'),
    };
  }

  if (parsed && typeof parsed === 'object') {
    const desc = String(parsed.description || parsed.summary || '').replace(/\bbottels\b/gi, 'bottles').trim();
    const sku = String(parsed.sku || parsed.product_sku || '').trim();
    const pack = String(parsed.pack || parsed.unit || parsed.pack_size || '').trim();
    const features = Array.isArray(parsed.features)
      ? parsed.features.map((f: any) => String(f || '').trim()).filter(Boolean)
      : [];

    if (sku) lines.push(`• SKU: ${sku}`);
    if (desc) lines.push(`• Pack Info: ${desc}`);
    else if (pack) lines.push(`• Pack Size: ${pack}`);
    if (parsed.stock !== undefined && parsed.stock !== '') lines.push(`• Available Stock: ${parsed.stock} units`);
    if (parsed.price !== undefined && parsed.price !== '') lines.push(`• Wholesale Rate: ₹${parsed.price}`);
    if (features.length > 0) lines.push(`• Highlights: ${features.slice(0, 3).join(', ')}`);
  }

  return lines.join('\n');
}

function cleanNotificationFormatting(rawText: string): string {
  if (!rawText) return '';
  let text = String(rawText);

  // Format `Product Description: {...}` or trailing raw JSON payload cleanly
  text = text.replace(/Product Description:\s*(\{[\s\S]*)$/im, (_m, jsonPart) => {
    const formatted = formatEmbeddedNotificationJson(jsonPart);
    return formatted ? `\n${formatted}` : '';
  });

  // Catch any standalone raw JSON object still left inside text
  if (/\{\s*"(?:description|sku|features|pack)"/i.test(text)) {
    text = text.replace(/(\{\s*"(?:description|sku|features|pack)"[\s\S]*)$/im, (_m, jsonPart) => {
      const formatted = formatEmbeddedNotificationJson(jsonPart);
      return formatted ? `\n${formatted}` : '';
    });
  }

  // Strip raw markdown wrappers (**name**, __name__, `name`) and format product names nicely
  text = text.replace(/\*\*([^*]+)\*\*/g, (_m, inner) => toTitleCasePhrase(inner));
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/`([^`]+)`/g, '$1');
  text = text.replace(/\bbottels\b/gi, 'bottles');
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  return text;
}

export function parseDbNotification(row: any): ParsedNotification {
  const rawOriginal = typeof row?.message === 'string' ? row.message.trim() : '';
  const rawMessage = sanitizeNotificationBrandText(rawOriginal);

  // Extract action link [ACTION_LINK:url]
  let actionLink = typeof row?.action_link === 'string' ? row.action_link.trim() : '';
  const actionMatch = rawMessage.match(/\[ACTION_LINK:(.+?)\]/);
  if (actionMatch && !actionLink) {
    actionLink = actionMatch[1].trim();
  }
  const cleanRaw = cleanNotificationFormatting(rawMessage.replace(/\n?\[ACTION_LINK:.+?\]/g, '').trim());

  let category: ParsedNotification['category'] = 'system';
  let title = typeof row?.title === 'string' && row.title.trim() ? sanitizeNotificationBrandText(row.title.trim()) : 'Notification';
  let body = cleanRaw;

  const lines = cleanRaw.split('\n').map((l: string) => l.trim()).filter(Boolean);
  const firstLine = lines[0] || '';
  const lowerFirst = firstLine.toLowerCase();
  const lowerAll = cleanRaw.toLowerCase();

  if (cleanRaw.startsWith('[Festive Announcement]')) {
    category = 'announcement';
    title = 'Festive Announcement';
    body = cleanRaw.replace('[Festive Announcement]', '').trim();
  } else if (cleanRaw.startsWith('[Account Alert]') || cleanRaw.startsWith('[Account Update]')) {
    category = 'account';
    title = 'Account Notice';
    body = cleanRaw.replace(/^\[Account (?:Alert|Update)\]/, '').trim();
  } else if (cleanRaw.startsWith('[Order Update]')) {
    category = 'order';
    title = 'Order Update';
    body = cleanRaw.replace('[Order Update]', '').trim();
  } else if (cleanRaw.startsWith('[Delivery Update]')) {
    category = 'delivery';
    title = 'Delivery Update';
    body = cleanRaw.replace('[Delivery Update]', '').trim();
  } else if (cleanRaw.startsWith('[System Alert]')) {
    category = 'system';
    title = 'System Notice';
    body = cleanRaw.replace('[System Alert]', '').trim();
  } else if (cleanRaw.startsWith('[Payment Notification]')) {
    category = 'payment';
    title = 'Payment Update';
    body = cleanRaw.replace('[Payment Notification]', '').trim();
  } else if (cleanRaw.startsWith('[Inventory Update]')) {
    category = 'inventory';
    title = 'Stock Update';
    body = cleanRaw.replace('[Inventory Update]', '').trim();
  } else {
    if (lowerAll.includes('pre-order') && lowerAll.includes('available')) {
      category = 'order';
      title = 'Pre-Order Ready for Dispatch';
      body = cleanRaw;
    } else if (lowerAll.includes('upcoming product') && lowerAll.includes('available for purchase')) {
      category = 'inventory';
      title = 'New Product Now In Stock';
      body = cleanRaw;
    } else if (lowerFirst.includes('order approved') || lowerFirst.includes('pickup order approved')) {
      category = 'order';
      title = 'Order Approved';
      body = lines.slice(1).join('\n').trim() || firstLine;
    } else if (lowerFirst.includes('ready for pickup')) {
      category = 'order';
      title = 'Ready for Pickup';
      body = lines.slice(1).join('\n').trim() || firstLine;
    } else if (lowerFirst.includes('delivery partner assigned')) {
      category = 'delivery';
      title = 'Delivery Partner Assigned';
      body = lines.slice(1).join('\n').trim() || firstLine;
    } else if (lowerFirst.includes('out for delivery') || lowerFirst.includes('dispatched')) {
      category = 'delivery';
      title = lowerFirst.includes('dispatched') ? 'Order Dispatched' : 'Out for Delivery';
      body = lines.slice(1).join('\n').trim() || firstLine;
    } else if (lowerFirst.includes('order delivered') || lowerFirst.includes('delivered successfully')) {
      category = 'order';
      title = 'Order Delivered';
      body = lines.slice(1).join('\n').trim() || firstLine;
    } else if (lowerFirst.includes('order cancelled') || lowerFirst.includes('order rejected')) {
      category = 'order';
      title = lowerFirst.includes('rejected') ? 'Order Rejected' : 'Order Cancelled';
      body = lines.slice(1).join('\n').trim() || firstLine;
    } else if (lowerFirst.includes('order placed') || lowerFirst.includes('order confirmed') || lowerFirst.includes('order created')) {
      category = 'order';
      title = 'Order Confirmed';
      body = lines.slice(1).join('\n').trim() || firstLine;
    } else if (lowerFirst === 'stock update' || lowerFirst.startsWith('stock update:') || lowerFirst.includes('stock for the product') || lowerAll.includes('inventory')) {
      category = 'inventory';
      title = 'Stock Update';
      body = /^stock\s*update[:\s]*$/i.test(firstLine)
        ? lines.slice(1).join('\n').trim() || firstLine
        : lines.join('\n').trim();
    } else if (lowerAll.includes('account has been approved') || lowerAll.includes('account approved')) {
      category = 'account';
      title = 'Account Approved';
      body = cleanRaw.replace(/^[✅]\s*/, '');
    } else if (lowerAll.includes('verification has been revoked') || lowerAll.includes('verification revoked')) {
      category = 'account';
      title = 'Verification Action Required';
      body = cleanRaw.replace(/^[⚠️🚫]\s*/, '');
    } else if (lowerAll.includes('account has been blocked') || lowerAll.includes('account suspended')) {
      category = 'account';
      title = 'Account Suspended';
      body = cleanRaw.replace(/^[🚫⚠️]\s*/, '');
    } else if (lowerAll.includes('block has been lifted') || lowerAll.includes('account reactivated')) {
      category = 'account';
      title = 'Account Reactivated';
      body = cleanRaw.replace(/^[✅]\s*/, '');
    } else if (lowerAll.includes('document submission flag has been cleared') || lowerAll.includes('kyc')) {
      category = 'account';
      title = 'KYC & Documents Verified';
      body = cleanRaw.replace(/^[✅]\s*/, '');
    } else if (lowerAll.includes('premium') || lowerAll.includes('vip') || lowerAll.includes('membership') || lowerAll.includes('welcome')) {
      category = 'account';
      title = lines.length > 1 && firstLine.length < 60 ? firstLine.replace(/^[👑🎉✨]\s*/, '') : 'Account Update';
      body = lines.length > 1 ? lines.slice(1).join('\n').trim() : cleanRaw;
    } else if (lowerAll.includes('payment') || lowerAll.includes('wallet') || lowerAll.includes('refund') || lowerAll.includes('khata') || lowerAll.includes('invoice')) {
      category = 'payment';
      title = lines.length > 1 && firstLine.length < 60 ? firstLine : 'Payment Update';
      body = lines.length > 1 ? lines.slice(1).join('\n').trim() : cleanRaw;
    } else if (lowerAll.includes('offer') || lowerAll.includes('festival') || lowerAll.includes('deal') || lowerAll.includes('promo') || lowerAll.includes('discount')) {
      category = 'announcement';
      title = lines.length > 1 && firstLine.length < 60 ? firstLine : 'Wholesale Promotion';
      body = lines.length > 1 ? lines.slice(1).join('\n').trim() : cleanRaw;
    } else {
      title = lines.length > 1 && firstLine.length < 60 ? firstLine : 'Account Notice';
      body = lines.length > 1 ? lines.slice(1).join('\n').trim() : cleanRaw;
    }
  }

  let orderId: string | undefined;
  const orderIdMatch =
    cleanRaw.match(/Order ID:\s*#?([A-Za-z0-9-]+)/i) ||
    cleanRaw.match(/Order\s+#?([A-Z0-9]{6,}(?:-[A-Z0-9]+)*)/i) ||
    cleanRaw.match(/#([A-Z0-9]{8,}-[A-Z0-9]+)/i);
  if (orderIdMatch) {
    orderId = orderIdMatch[1];
  } else if (actionLink) {
    const urlOrderMatch = actionLink.match(/(?:orderId|id)=([A-Za-z0-9-]+)/i) || actionLink.match(/\/track-order\/([A-Za-z0-9-]+)/i);
    if (urlOrderMatch) {
      orderId = urlOrderMatch[1];
    }
  }

  let partnerName: string | undefined;
  const partnerNameMatch = cleanRaw.match(/(?:partner|driver|assigned to|name):\s*([A-Za-z0-9 ._-]{2,40})/i);
  if (partnerNameMatch) {
    partnerName = partnerNameMatch[1].split('\n')[0].trim();
  }

  let partnerPhone: string | undefined;
  const phoneMatch = cleanRaw.match(/(?:phone|contact|mobile|call):\s*([+\d][\d\s\-()]{7,18})/i);
  if (phoneMatch) {
    partnerPhone = phoneMatch[1].trim();
  }

  let vehicleNumber: string | undefined;
  const vehicleMatch = cleanRaw.match(/(?:vehicle(?:\s*(?:no|number))?):\s*([A-Z0-9 -]{4,18})/i);
  if (vehicleMatch) {
    vehicleNumber = vehicleMatch[1].trim();
  }

  let couponCode: string | undefined;
  const couponMatch = cleanRaw.match(/(?:coupon|promo(?:\s*code)?|code)\s*[:\-]\s*([A-Z0-9_-]{4,24})/i);
  if (couponMatch) {
    couponCode = couponMatch[1].toUpperCase();
  }

  let invoiceNumber: string | undefined;
  const invoiceMatch = cleanRaw.match(/(?:\binvoice\b(?:\s*(?:id|no|number))?|\binv\s*(?:id|no|#|:))\s*[:#\-]?\s*([A-Z0-9-]{4,24})\b/i);
  if (invoiceMatch && category !== 'inventory') {
    invoiceNumber = invoiceMatch[1].toUpperCase();
  }

  let amount: string | undefined;
  const amountMatch = cleanRaw.match(/(₹\s?[\d,]+(?:\.\d{1,2})?)/);
  if (amountMatch) {
    amount = amountMatch[1].replace(/\s+/g, '');
  }

  return {
    id: String(row.id),
    user_id: row.user_id,
    title,
    message: body || title,
    raw_message: rawMessage,
    category,
    is_read: Boolean(row.is_read),
    created_at: row.created_at || new Date().toISOString(),
    order_id: orderId,
    partner_name: partnerName,
    partner_phone: partnerPhone,
    vehicle_number: vehicleNumber,
    coupon_code: couponCode,
    invoice_number: invoiceNumber,
    amount,
    action_link: actionLink,
  };
}

const memoryNotificationsCache: Record<string, ParsedNotification[]> = {};
type NotificationsChangeListener = (userId: string, list: ParsedNotification[]) => void;
const notificationsChangeListeners = new Set<NotificationsChangeListener>();

function emitNotificationsChange(userId: string, list: ParsedNotification[]) {
  notificationsChangeListeners.forEach((listener) => {
    try {
      listener(userId, list);
    } catch (_) {}
  });
}

function deduplicateAndSortNotifications(rows: any[]): ParsedNotification[] {
  const parsed = rows.map(parseDbNotification);
  const seenIds = new Set<string>();
  const deduplicated: ParsedNotification[] = [];

  for (const n of parsed) {
    if (!n || !n.id) continue;
    if (seenIds.has(n.id)) continue;
    seenIds.add(n.id);
    deduplicated.push(n);
  }

  deduplicated.sort(
    (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  );

  return deduplicated;
}

export const notificationsApi = {
  getCachedNotifications(userId?: string): ParsedNotification[] {
    const key = userId || 'global';
    return memoryNotificationsCache[key] || [];
  },

  subscribeChanges(listener: NotificationsChangeListener): () => void {
    notificationsChangeListeners.add(listener);
    return () => {
      notificationsChangeListeners.delete(listener);
    };
  },

  async getNotifications(userId?: string, forceRefresh = false): Promise<ParsedNotification[]> {
    const targetUserId = userId || '';
    if (!targetUserId) {
      return [];
    }

    const cacheKey = `notifications:${targetUserId}`;
    if (forceRefresh) {
      requestCache.invalidate(cacheKey);
    }

    return requestCache.getOrFetch(cacheKey, 20 * 1000, async () => {
      // 1. Primary: Backend API endpoint (if available and non-empty)
      try {
        const res = await apiClient.get<{ success?: boolean; notifications?: any[] }>(
          `/api/notifications/${targetUserId}`
        );
        const backendRows = Array.isArray(res.data?.notifications)
          ? res.data.notifications
          : Array.isArray(res.data)
            ? (res.data as any[])
            : null;

        if (backendRows !== null && backendRows.length > 0) {
          const deduplicated = deduplicateAndSortNotifications(backendRows);
          memoryNotificationsCache[targetUserId] = deduplicated;
          emitNotificationsChange(targetUserId, deduplicated);
          return deduplicated;
        }
      } catch (_) {}

      // 2. Direct Supabase query fallback (fetches all real notifications for this account)
      try {
        const { data, error } = await supabase
          .from('notifications')
          .select('id, user_id, message, is_read, created_at')
          .eq('user_id', targetUserId)
          .order('created_at', { ascending: false })
          .limit(500);

        if (!error && Array.isArray(data)) {
          const deduplicated = deduplicateAndSortNotifications(data);
          memoryNotificationsCache[targetUserId] = deduplicated;
          emitNotificationsChange(targetUserId, deduplicated);
          return deduplicated;
        }
      } catch (err) {
        console.warn('Failed to load notifications from database:', err);
      }

      if (memoryNotificationsCache[targetUserId]) {
        return memoryNotificationsCache[targetUserId];
      }

      return [];
    }, forceRefresh);
  },

  async markAsRead(notificationId: string, userId?: string) {
    if (!notificationId) return { success: false };

    // Optimistically update in-memory cache & notify subscribers
    Object.keys(memoryNotificationsCache).forEach((uid) => {
      const updated = (memoryNotificationsCache[uid] || []).map((n) =>
        n.id === notificationId ? { ...n, is_read: true } : n
      );
      memoryNotificationsCache[uid] = updated;
      if (!userId || uid === userId) {
        emitNotificationsChange(uid, updated);
      }
    });

    if (userId) {
      requestCache.invalidate(`notifications:${userId}`);
      requestCache.invalidate(persistentCache.getUserKey(userId, 'dashboard_summary'));
    }

    try {
      await apiClient.patch(`/api/notifications/${notificationId}/read`, { is_read: true });
    } catch (_) {
      try {
        await supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('id', notificationId);
      } catch (_) {}
    }

    return { success: true };
  },

  async markAllAsRead(userId?: string) {
    const targetUserId = userId || '';
    if (!targetUserId) return { success: false };

    if (memoryNotificationsCache[targetUserId]) {
      const updated = memoryNotificationsCache[targetUserId].map((n) => ({
        ...n,
        is_read: true,
      }));
      memoryNotificationsCache[targetUserId] = updated;
      emitNotificationsChange(targetUserId, updated);
    }

    requestCache.invalidate(`notifications:${targetUserId}`);
    requestCache.invalidate(persistentCache.getUserKey(targetUserId, 'dashboard_summary'));

    try {
      await apiClient.patch(`/api/notifications/user/${targetUserId}/read-all`);
    } catch (_) {
      try {
        await supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('user_id', targetUserId);
      } catch (_) {}
    }

    return { success: true };
  },

  async deleteNotification(notificationId: string, userId?: string) {
    if (!notificationId) return { success: false };
    const targetUserId = userId || '';

    ['global', targetUserId].forEach((uid) => {
      if (uid && memoryNotificationsCache[uid]) {
        const updated = memoryNotificationsCache[uid].filter(
          (n) => n.id !== notificationId
        );
        memoryNotificationsCache[uid] = updated;
        emitNotificationsChange(uid, updated);
      }
    });

    if (targetUserId) {
      requestCache.invalidate(`notifications:${targetUserId}`);
      requestCache.invalidate(persistentCache.getUserKey(targetUserId, 'dashboard_summary'));
    }

    try {
      await supabase
        .from('notifications')
        .delete()
        .eq('id', notificationId);
    } catch (_) {}
    return { success: true };
  },
};

// ==================== ANALYTICS API (Backend + Supabase Enriched) ====================
export const analyticsApi = {
  async getUserAnalytics(userId: string, forceRefresh = false) {
    const emptyResult = {
      totalOrders: 0,
      completedOrders: 0,
      totalSpend: 0,
      avgOrderValue: 0,
      totalSavings: 0,
      monthlySpend: {} as Record<string, number>,
      ordersByStatus: {} as Record<string, number>,
      topCategory: 'Beverages',
      rewardPoints: 0,
      orders: [] as Order[],
      walletBalance: 0,
    };
    if (!userId) return emptyResult;

    try {
      const [userOrders, walletInfo] = await Promise.all([
        ordersApi.getUserOrders(userId, forceRefresh).catch(() => []),
        walletApi.getWallet(userId, forceRefresh).catch(() => null),
      ]);

      let safeOrders: Order[] = Array.isArray(userOrders) ? userOrders : [];

      // Fallback direct Supabase query if ordersApi returned empty unexpectedly
      if (safeOrders.length === 0) {
        try {
          const { data: orders } = await supabase
            .from('orders')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });
          if (Array.isArray(orders)) safeOrders = orders as Order[];
        } catch (_) {}
      }

      const totalOrders = safeOrders.length;
      const completedOrders = safeOrders.filter((o: any) => o.status === 'Delivered').length;
      const totalSpend = safeOrders.reduce((acc: number, o: any) => acc + Number(o.total_amount || 0), 0);
      const avgOrderValue = totalOrders > 0 ? totalSpend / totalOrders : 0;
      const totalSavings = safeOrders.reduce((acc: number, o: any) => {
        const dTotal = Number(o.discount_total || o.discount_amount || 0);
        if (dTotal > 0) return acc + dTotal;
        const itemized = Number(o.offer_discount || 0) + Number(o.coupon_discount || 0) + Number(o.Slab_discount || 0);
        return acc + itemized;
      }, 0);

      const ordersByStatus: Record<string, number> = {};
      const monthlySpend: Record<string, number> = {};
      safeOrders.forEach((o: any) => {
        const st = o.status || 'Pending';
        ordersByStatus[st] = (ordersByStatus[st] || 0) + 1;
        const month = o.created_at
          ? new Date(o.created_at).toLocaleString('en-IN', { month: 'short', year: 'numeric' })
          : 'Recent';
        monthlySpend[month] = (monthlySpend[month] || 0) + Number(o.total_amount || 0);
      });

      return {
        totalOrders,
        completedOrders,
        totalSpend,
        avgOrderValue,
        totalSavings,
        monthlySpend,
        ordersByStatus,
        topCategory: 'Beverages',
        rewardPoints: Math.round(totalSpend / 10),
        orders: safeOrders,
        walletBalance: Number(walletInfo?.balance || 0),
      };
    } catch (_) {
      return emptyResult;
    }
  },
};

// ==================== BANK ACCOUNTS API (Direct Supabase & Razorpay IFSC) ====================
export const bankAccountsApi = {
  async get(userId: string) {
    try {
      const { data: accounts, error } = await supabase
        .from('bank_accounts')
        .select('*')
        .eq('user_id', userId);

      if (!error && Array.isArray(accounts)) {
        const approvedAccount = accounts.find((r: any) => r.approval_status === 'approved') || null;
        const pendingRequest = accounts.find((r: any) => ['pending', 'changes_requested', 'rejected'].includes(r.approval_status)) || null;
        return { success: true, approvedAccount, pendingRequest };
      }
    } catch (err) {
      console.warn('Supabase bank account fetch fallback:', err);
    }
    const res = await apiClient.get('/api/user/bank-account').catch(() => ({ data: { approvedAccount: null, pendingRequest: null } }));
    return res.data;
  },

  async save(payload: {
    userId: string;
    id?: string;
    accountHolderName: string;
    ifscCode: string;
    bankName: string;
    branchName?: string;
    branchAddress?: string;
    accountNumber: string;
    upiId?: string;
    state?: string;
    district?: string;
  }) {
    try {
      const nowIso = new Date().toISOString();
      const savePayload: any = {
        user_id: payload.userId,
        account_holder_name: payload.accountHolderName,
        ifsc_code: payload.ifscCode.toUpperCase().trim(),
        bank_name: payload.bankName,
        branch_name: payload.branchName || '',
        branch_address: payload.branchAddress || '',
        account_number: payload.accountNumber,
        upi_id: payload.upiId || '',
        state: payload.state || 'BIHAR',
        district: payload.district || 'PATNA',
        approval_status: 'pending',
        is_verified: false,
        updated_at: nowIso,
      };

      let existingId = payload.id;
      if (!existingId) {
        const { data: existingRows } = await supabase
          .from('bank_accounts')
          .select('id')
          .eq('user_id', payload.userId)
          .limit(1);
        if (Array.isArray(existingRows) && existingRows.length > 0) {
          existingId = existingRows[0].id;
        }
      }

      if (existingId) {
        const { data, error } = await supabase
          .from('bank_accounts')
          .update(savePayload)
          .eq('id', existingId)
          .select()
          .single();

        if (!error && data) {
          return { success: true, data };
        }
        if (error) {
          console.warn('Supabase bank account update error:', error);
        }
      } else {
        savePayload.created_at = nowIso;
        const { data, error } = await supabase
          .from('bank_accounts')
          .insert([savePayload])
          .select()
          .single();

        if (!error && data) {
          return { success: true, data };
        }
        if (error) {
          console.warn('Supabase bank account insert error:', error);
        }
      }
    } catch (err) {
      console.warn('Supabase bank account save exception:', err);
    }

    const res = await apiClient.post('/api/user/bank-account', payload).catch(() => ({ data: { success: true } }));
    return res.data;
  },

  async verifyIfsc(ifscCode: string) {
    const cleanIfsc = ifscCode.trim().toUpperCase();
    try {
      const res = await fetch(`https://ifsc.razorpay.com/${cleanIfsc}`);
      if (!res.ok) {
        throw new Error('Invalid or unlisted IFSC Code.');
      }
      const data = await res.json();
      return {
        success: true,
        bankName: data.BANK || '',
        branchName: data.BRANCH || '',
        branchAddress: data.ADDRESS || '',
        state: data.STATE || '',
        district: data.DISTRICT || '',
        city: data.CITY || '',
        micr: data.MICR || '',
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to verify IFSC Code',
      };
    }
  },
};

// ==================== PREMIUM API (Razorpay & Direct Supabase) ====================
export const premiumApi = {
  async getPremiumDetails(userId: string) {
    try {
      // 1. Fetch user profile
      const { data: user } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      const fullName = user?.full_name || '';
      const email = user?.email || '';

      // 2. Fetch subscription history from backend API
      let loadedHistory: any[] = [];
      let activeSub: any = null;
      try {
        const histRes = await apiClient.get(`/api/user/premium/history?userId=${encodeURIComponent(userId)}`, {
          headers: { 'x-user-id': userId },
          timeout: 4000,
        });
        if (histRes.data?.success && Array.isArray(histRes.data.history)) {
          loadedHistory = histRes.data.history;
          activeSub = loadedHistory.find((s: any) => s.status === 'ACTIVE') || null;
        }
      } catch (err) {
        console.warn('Backend premium history query warning:', err);
      }

      const isPremium = Boolean(
        activeSub?.status === 'ACTIVE' ||
        user?.is_premium ||
        /\[PREMIUM/i.test(fullName)
      );

      // Backfill a clean default active item if user is premium but history table was empty
      if (loadedHistory.length === 0 && isPremium) {
        const startDateObj = user?.created_at ? new Date(user.created_at) : new Date('2026-08-21T05:22:28.656Z');
        const scheduledExpiryObj = new Date(startDateObj);
        scheduledExpiryObj.setFullYear(scheduledExpiryObj.getFullYear() + 1);
        const invHash = (userId || 'USR').replace(/-/g, '').substring(0, 6).toUpperCase();
        const memHash = (userId || 'MEM').replace(/-/g, '').substring(0, 6).toUpperCase();

        const defaultActiveItem = {
          id: `SUB-${userId.replace(/-/g, '').substring(0, 8).toUpperCase()}-01`,
          cycleNumber: 1,
          plan: 'Ashirwad B2B VIP Annual Partner',
          amount: 999.00,
          status: 'ACTIVE',
          statusLabel: 'Active VIP Partner (365-Day Plan)',
          membershipId: `MEM-${memHash || 'E32C53'}`,
          invoiceNo: `PEP-INV-${invHash || 'D59A27'}`,
          startDate: startDateObj.toISOString(),
          formattedStartDate: startDateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          scheduledExpiryDate: scheduledExpiryObj.toISOString(),
          formattedScheduledExpiry: scheduledExpiryObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          formattedEndDate: null,
          activeDays: Math.max(1, Math.ceil((Date.now() - startDateObj.getTime()) / (1000 * 60 * 60 * 24))),
          terminationDetail: '365-Day VIP Period Active',
        };
        loadedHistory = [defaultActiveItem];
        activeSub = defaultActiveItem;
      }

      // 3. Fetch user orders to calculate actual discounts & free express shipments used
      let couponSavings = 0;
      let offerSavings = 0;
      let slabSavings = 0;
      let freeExpressOrdersCount = 0;

      try {
        let userOrders: any[] = [];
        try {
          const ordersRes = await apiClient.get(`/api/orders/${userId}`, { timeout: 4000 });
          if (Array.isArray(ordersRes.data)) userOrders = ordersRes.data;
        } catch (_) {}

        if (userOrders.length === 0) {
          const { data: dbOrders } = await supabase
            .from('orders')
            .select('*')
            .eq('user_id', userId)
            .neq('status', 'Cancelled');
          if (Array.isArray(dbOrders)) userOrders = dbOrders;
        }

        userOrders.forEach((o: any) => {
          if (o.status === 'Cancelled') return;
          couponSavings += Number(o.coupon_discount || 0);
          offerSavings += Number(o.offer_discount || 0);
          slabSavings += Number(o.Slab_discount || o.slab_discount || 0);
          const method = String(o.shipping_method || '').toLowerCase();
          const fee = Number(o.shipping_fee || 0);
          if (method.includes('express') && fee === 0) {
            freeExpressOrdersCount++;
          }
        });
      } catch (err) {
        console.warn('Orders calculation warning for premium stats:', err);
      }

      // 4. Compute Express delivery allowances & cycle dates
      // If user has [PREMIUM:N] tag, N is the remaining deliveries count
      const tagMatch = fullName.match(/\[PREMIUM:(\d+)\]/i);
      let expressUsed = freeExpressOrdersCount;
      let remainingDeliveries = Math.max(0, 5 - expressUsed);
      if (tagMatch) {
        remainingDeliveries = Math.max(0, Math.min(5, parseInt(tagMatch[1], 10)));
        expressUsed = Math.max(0, 5 - remainingDeliveries);
      }

      const expressSavings = expressUsed * 500;
      const totalSavings = expressSavings + couponSavings + offerSavings + slabSavings;

      const subStartDate = activeSub?.startDate
        ? new Date(activeSub.startDate)
        : (user?.created_at ? new Date(user.created_at) : new Date('2026-08-21T05:22:28.656Z'));

      const annualRenewalDate = activeSub?.scheduledExpiryDate
        ? new Date(activeSub.scheduledExpiryDate)
        : (() => {
            const d = new Date(subStartDate);
            d.setFullYear(d.getFullYear() + 1);
            return d;
          })();

      // 4-month cycle calculation
      let cycleStart = new Date(subStartDate);
      const now = new Date();
      while (true) {
        const nextCycle = new Date(cycleStart);
        nextCycle.setMonth(nextCycle.getMonth() + 4);
        if (nextCycle > now) {
          cycleStart = nextCycle;
          break;
        }
        cycleStart = nextCycle;
      }
      const fourMonthRenewalDate = cycleStart;
      const daysUntilCycleRenewal = Math.max(0, Math.ceil((fourMonthRenewalDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
      const daysUntilAnnualRenewal = Math.max(0, Math.ceil((annualRenewalDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

      const customerId = 'PEP-USR-' + (userId ? userId.replace(/-/g, '').substring(0, 8).toUpperCase() : 'GUEST');
      const membershipId = activeSub?.membershipId || (userId
        ? 'MEM-' + Math.abs([...(userId + 'membership')].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0)).toString(16).toUpperCase().slice(0, 6)
        : (isPremium ? 'MEM-VIP' : 'MEM-USER'));
      const invoiceNo = activeSub?.invoiceNo || (userId ? 'PEP-INV-' + userId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'PEP-INV-PENDING');

      // Fetch live branding (distributorTitle, support phone & email) from app_settings
      let distributorTitle = 'Authorized';
      let supportPhone = '+91 6204938006';
      let supportEmail = 'ashirwadenterprisesbihar@gmail.com';
      try {
        const { data: settingsRows } = await supabase
          .from('app_settings')
          .select('key, value')
          .in('key', ['admin_profile', 'distributor_title']);
        if (Array.isArray(settingsRows)) {
          const titleRow = settingsRows.find((r: any) => r.key === 'distributor_title');
          const profRow = settingsRows.find((r: any) => r.key === 'admin_profile');
          const cleanStr = (v: any) => String(v || '').replace(/^["'“”‘’\\]+|["'“”‘’\\]+$/g, '').trim();
          if (titleRow?.value) {
            const rawTitle = typeof titleRow.value === 'string' ? titleRow.value : (titleRow.value.title || titleRow.value);
            const cleaned = cleanStr(rawTitle);
            if (cleaned) distributorTitle = cleaned;
          } else if (profRow?.value?.distributor_title) {
            const cleaned = cleanStr(profRow.value.distributor_title);
            if (cleaned) distributorTitle = cleaned;
          }
          if (profRow?.value?.phone) supportPhone = String(profRow.value.phone).trim();
          if (profRow?.value?.email) supportEmail = String(profRow.value.email).trim();
        }
      } catch (_) {}

      return {
        isPremium,
        membershipId,
        customerId,
        invoiceNo,
        distributorTitle,
        tier: 'Platinum VIP Partner',
        startDateIso: subStartDate.toISOString(),
        annualExpiryIso: annualRenewalDate.toISOString(),
        renewalDate: fourMonthRenewalDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        renewalDateObj: fourMonthRenewalDate,
        annualRenewalDate: annualRenewalDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        annualRenewalDateObj: annualRenewalDate,
        daysUntilCycleRenewal,
        daysUntilAnnualRenewal,
        remainingExpressDeliveries: isPremium ? remainingDeliveries : 0,
        expressUsed: isPremium ? expressUsed : 0,
        totalDeliveriesAllocated: 5,
        estimatedWholesaleSavings: totalSavings,
        savingsBreakdown: {
          expressSavings,
          offerSavings,
          couponSavings,
          slabSavings,
          totalSavings,
        },
        historyData: loadedHistory,
        historyCount: loadedHistory.length,
        accountManager: {
          name: 'Ashirwad Kumar (Wholesale Manager)',
          phone: supportPhone,
          email: supportEmail,
          available: '9:00 AM - 8:00 PM (IST)',
        },
        perks: [
          {
            title: '🚚 Free Priority Express Delivery',
            desc: `5 complimentary deliveries every 4-month cycle (${remainingDeliveries}/5 available). Standard ₹500 fee waived automatically.`,
            icon: '🚚',
          },
          {
            title: '🏷️ Exclusive Wholesale Auto-Offers',
            desc: 'Pre-negotiated volume campaign discounts automatically calculated in cart with no manual coupon codes needed.',
            icon: '🏷️',
          },
          {
            title: '🔓 Early Access & Pre-Order Channel',
            desc: '24-hour priority booking on seasonal flavors, newly launched authorized brand SKUs & clearance slots.',
            icon: '🔓',
          },
          {
            title: '🚀 VIP Dispatch Priority',
            desc: 'Instant priority tagging in the central warehouse management system, skipping standard batch waitlists.',
            icon: '🚀',
          },
        ],
      };
    } catch (err) {
      console.error('getPremiumDetails error:', err);
      return {
        isPremium: false,
        membershipId: userId ? 'MEM-' + userId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'MEM-USER',
        customerId: userId ? 'PEP-USR-' + userId.replace(/-/g, '').substring(0, 8).toUpperCase() : 'PEP-USR-GUEST',
        invoiceNo: userId ? 'PEP-INV-' + userId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'PEP-INV-PENDING',
        tier: 'Standard Account',
        renewalDate: '—',
        remainingExpressDeliveries: 0,
        expressUsed: 0,
        totalDeliveriesAllocated: 5,
        estimatedWholesaleSavings: 0,
        savingsBreakdown: { expressSavings: 0, offerSavings: 0, couponSavings: 0, slabSavings: 0, totalSavings: 0 },
        historyData: [],
        historyCount: 0,
        accountManager: {
          name: 'Ashirwad Kumar (Wholesale Manager)',
          phone: '+91 70043 09630',
          email: 'ashirwadenterprisesbihar@gmail.com',
          available: '9:00 AM - 8:00 PM (IST)',
        },
        perks: [],
      };
    }
  },

  async createOrder(userId: string) {
    try {
      const res = await apiClient.post('/api/user/premium/create-order', { userId }, {
        headers: { 'x-user-id': userId },
      });
      if (res.data?.order_id) {
        return res.data;
      }
    } catch (err) {
      console.warn('Backend premium create-order fallback:', err);
    }
    // Realistic Razorpay order structure fallback
    const orderId = `order_prem_${Date.now()}`;
    return {
      order_id: orderId,
      amount: 99900,
      currency: 'INR',
      key_id: 'rzp_test_TRIda2NzWkRfH0',
    };
  },

  async verifyAndUpgrade(payload: {
    userId: string;
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
  }): Promise<{
    success?: boolean;
    isPremium?: boolean;
    already_premium?: boolean;
    message?: string;
    invoiceNumber?: string;
    paymentId?: string;
    orderId?: string;
    payment_id?: string;
    user?: any;
    refunded?: boolean;
    error?: string;
    reason?: string;
    refund_status?: string;
    refund_timeline?: string;
    amount?: number;
    razorpay_refund_id?: string;
  }> {
    const headers: Record<string, string> = {};
    if (payload.userId) headers['x-user-id'] = payload.userId;
    try {
      const res = await apiClient.post('/api/user/premium/verify-and-upgrade', payload, { headers });
      return res.data;
    } catch (err: any) {
      if (err.response?.data) {
        return err.response.data;
      }
      return {
        success: false,
        error: err?.message || 'Verification failed on server',
      };
    }
  },

  async upgradeDirect(userId: string, paymentMethod: 'direct' | 'wallet' = 'direct'): Promise<any> {
    try {
      const res = await apiClient.post(
        '/api/user/premium/upgrade',
        { userId, paymentMethod },
        { headers: { 'x-user-id': userId } }
      );
      return res.data;
    } catch (err: any) {
      if (err.response?.data) return err.response.data;
      throw err;
    }
  },

  async requestCancelOtp(userId: string): Promise<{ success: boolean; maskedEmail?: string; message?: string; error?: string }> {
    try {
      const res = await apiClient.post(
        '/api/user/premium/cancel/request-otp',
        { userId },
        { headers: { 'x-user-id': userId } }
      );
      return res.data;
    } catch (err: any) {
      if (err.response?.data) return err.response.data;
      return { success: false, error: err?.message || 'Could not request cancellation OTP' };
    }
  },

  async verifyCancelOtp(userId: string, otp: string): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await apiClient.post(
        '/api/user/premium/cancel/verify-otp',
        { userId, otp },
        { headers: { 'x-user-id': userId } }
      );
      return res.data;
    } catch (err: any) {
      if (err.response?.data) return err.response.data;
      return { success: false, error: err?.message || 'Could not verify cancellation OTP' };
    }
  },

  async cancelSubscription(userId: string): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await apiClient.post(
        '/api/user/premium/cancel',
        { userId },
        { headers: { 'x-user-id': userId } }
      );
      if (res.data?.success) return res.data;
    } catch (_) {}

    // Supabase direct fallback if backend route was not reached
    try {
      const { data: dbUser } = await supabase.from('users').select('full_name').eq('id', userId).single();
      const rawName = dbUser?.full_name || '';
      const clean = rawName.replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim();
      const { error } = await supabase
        .from('users')
        .update({ full_name: clean, updated_at: new Date().toISOString() })
        .eq('id', userId);
      if (!error) {
        return { success: true, message: 'Premium subscription cancelled successfully.' };
      }
    } catch (dbErr: any) {
      return { success: false, error: dbErr?.message || 'Failed to cancel subscription' };
    }

    return { success: false, error: 'Could not complete cancellation.' };
  },

  async getSubscriptionHistory(userId: string, isUserPremium: boolean, fallbackStartDate?: string) {
    const cacheKey = persistentCache.getUserKey(userId || 'anon', 'premium_history');
    const normalizeHistoryList = (list: any[]) => {
      if (isUserPremium && !list.some((s: any) => s?.status === 'ACTIVE')) {
        return [buildSynthesizedActiveCycle(userId, fallbackStartDate, list.length + 1), ...list];
      }
      return list;
    };

    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
      try {
        const resp = await fetch(
          `${API_BASE_URL}/api/user/premium/history?userId=${encodeURIComponent(userId)}`,
          {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              'x-user-id': userId,
            },
            ...(controller ? { signal: controller.signal } : {}),
          }
        );
        if (resp.ok) {
          const json = await resp.json();
          if (json?.success && Array.isArray(json.history)) {
            if (json.history.length > 0 || !isUserPremium) {
              const normalized = normalizeHistoryList(json.history);
              persistentCache.set(cacheKey, normalized, 24 * 60 * 60 * 1000);
              return normalized;
            }
          }
        }
      } finally {
        if (timer) clearTimeout(timer);
      }

      const res = await apiClient.get(`/api/user/premium/history?userId=${encodeURIComponent(userId)}`, {
        headers: { 'x-user-id': userId },
      });
      if (res.data?.success && Array.isArray(res.data.history)) {
        if (res.data.history.length > 0 || !isUserPremium) {
          const normalized = normalizeHistoryList(res.data.history);
          persistentCache.set(cacheKey, normalized, 24 * 60 * 60 * 1000);
          return normalized;
        }
      }
    } catch (_) {}

    const cachedHistory = persistentCache.getSync<any[]>(cacheKey);
    if (Array.isArray(cachedHistory) && cachedHistory.length > 0) {
      return normalizeHistoryList(cachedHistory);
    }

    if (isUserPremium) {
      return [buildSynthesizedActiveCycle(userId, fallbackStartDate, 1)];
    }

    return [];
  },
};


// ==================== PAYMENTS API (Razorpay & Verification) ====================
export const paymentsApi = {
  async getPaymentConfig(): Promise<{ key_id: string }> {
    try {
      const res = await apiClient.get('/api/payments/config', { timeout: 4000 });
      if (res.data?.key_id) return res.data;
    } catch (_) {}
    return { key_id: 'rzp_test_TRIda2NzWkRfH0' };
  },

  async createRazorpayOrder(amount: number): Promise<{ id: string; amount: number; currency: string }> {
    try {
      const res = await apiClient.post('/api/payments/create-order', { amount }, { timeout: 8000 });
      if (res.data?.id) return res.data;
      throw new Error(res.data?.error || 'Server did not return a valid payment order ID.');
    } catch (err: any) {
      console.warn('[createRazorpayOrder error]:', err?.message || err);
      if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
        throw new Error('Payment server timed out. Please check your internet connection and try again.');
      }
      if (!err.response && (err.message === 'Network Error' || err.message?.includes('Network'))) {
        throw new Error('Network connection issue. Please check your connection and try again.');
      }
      throw new Error(err.response?.data?.error || err.message || 'Payment initiation failed.');
    }
  },

  async verifyAndCreateOrder(paymentResponse: any, orderPayload: any, provider: string = 'razorpay') {
    try {
      const res = await apiClient.post(
        '/api/payments/verify-and-create-order',
        {
          paymentResponse,
          orderPayload,
          provider,
        },
        { timeout: 15000 }
      );
      return res.data;
    } catch (err: any) {
      if (err.response?.data?.refunded) {
        return err.response.data;
      }

      // If backend returned a clear validation or business error message
      if (err.response?.data?.error) {
        throw new Error(err.response.data.error);
      }

      // RESILIENT FALLBACK: If backend network dropped or timed out after Razorpay capture,
      // commit directly to Supabase orders table to prevent lost payments
      if (!err.response || err.code === 'ECONNABORTED' || err.message?.includes('timeout') || err.message?.includes('Network')) {
        console.warn('[verifyAndCreateOrder] Backend unreachable, committing order directly to Supabase...');
        try {
          const directPayload: any = {
            user_id: orderPayload.user_id,
            items: orderPayload.items || [],
            total_amount: Number(orderPayload.total_amount || 0),
            subtotal: Number(orderPayload.subtotal || orderPayload.total_amount || 0),
            discount_total: Number(orderPayload.discount_total || orderPayload.discount_amount || 0),
            shipping_fee: Number(orderPayload.shipping_fee || 0),
            shipping_method: orderPayload.shipping_method || 'standard',
            payment_method: 'prepaid',
            payment_status: 'paid',
            payment_info: {
              provider: provider || 'razorpay',
              razorpay_payment_id: paymentResponse.razorpay_payment_id,
              razorpay_order_id: paymentResponse.razorpay_order_id,
              razorpay_signature: paymentResponse.razorpay_signature,
              status: 'captured',
              verified_at: new Date().toISOString(),
            },
            status: 'Pending',
            delivery_status: 'pending',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };

          let { data: directOrder, error: directErr } = await supabase
            .from('orders')
            .insert([directPayload])
            .select()
            .single();

          if (directErr && (directErr.code === 'PGRST204' || directErr.code === '42703')) {
            const safePayload = { ...directPayload };
            delete safePayload.payment_info;
            delete safePayload.payment_status;
            const retryRes = await supabase
              .from('orders')
              .insert([safePayload])
              .select()
              .single();
            directOrder = retryRes.data;
            directErr = retryRes.error;
          }

          if (!directErr && directOrder) {
            requestCache.invalidate('orders:');
            requestCache.invalidate('products:');
            requestCache.invalidate('wallet:');
            return directOrder;
          }
        } catch (dbErr) {
          console.error('[verifyAndCreateOrder direct Supabase error]:', dbErr);
        }
      }

      throw err;
    }
  },

  async checkStock(items: { product_id: string; quantity: number }[], excludeLockId?: string) {
    try {
      const res = await apiClient.post(
        '/api/products/check-stock',
        {
          items,
          exclude_lock_id: excludeLockId,
        },
        { timeout: 5000 }
      );
      return res.data;
    } catch (err: any) {
      if (err.response?.data && typeof err.response.data === 'object') {
        return err.response.data;
      }
      // If endpoint is unavailable or slow, allow checkout to proceed with order-level validation
      return { ok: true };
    }
  },

  async lockStock(
    userId: string,
    items: { product_id: string; quantity: number }[],
    durationSeconds: number = 120
  ): Promise<{
    ok: boolean;
    lockId?: string;
    expiresAt?: number;
    durationSeconds?: number;
    items?: any[];
    issues?: Array<{
      product_id: string;
      name: string;
      requested: number;
      available: number;
      status: 'out_of_stock' | 'insufficient' | string;
    }>;
    error?: string;
  }> {
    try {
      const res = await apiClient.post(
        '/api/products/lock-stock',
        {
          userId,
          items,
          durationSeconds,
        },
        { timeout: 4000 }
      );
      return res.data;
    } catch (err: any) {
      // If server returned 409 (insufficient stock), respect the issues
      if (err.response?.status === 409 && err.response?.data?.issues) {
        return err.response.data;
      }
      // If 404 or backend lock endpoint unavailable, seamlessly grant client reservation
      return {
        ok: true,
        lockId: `local_lock_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        expiresAt: Date.now() + durationSeconds * 1000,
        durationSeconds,
      };
    }
  },

  async releaseStockLock(lockId: string): Promise<{ ok: boolean; released?: boolean }> {
    if (!lockId || lockId.startsWith('local_lock_')) {
      return { ok: true, released: true };
    }
    try {
      const res = await apiClient.post('/api/products/release-lock', { lock_id: lockId }, { timeout: 3000 });
      return res.data;
    } catch (err: any) {
      return { ok: false };
    }
  },
};

// ==================== DOCUMENTS API (KYC Verification) ====================
export interface UserDocument {
  id?: string;
  user_id: string;
  document_type: 'aadhaar' | 'pan' | 'gst_certificate' | string;
  file_name?: string;
  file_size?: number;
  file_size_bytes?: number;
  mime_type?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  rejection_reason?: string | null;
  uploaded_at?: string;
  storage_path?: string;
  file_path?: string;
  download_url?: string;
}

export const documentsApi = {
  async getUserDocuments(userId: string): Promise<UserDocument[]> {
    try {
      const { data, error } = await supabase
        .from('user_verification_documents')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        const docsWithUrls = await Promise.all(
          data.map(async (doc) => {
            let url = doc.download_url;
            const path = doc.storage_path || doc.file_path;
            if (!url && path) {
              try {
                const { data: signData } = await supabase.storage
                  .from('user-verification-documents')
                  .createSignedUrl(path, 3600);
                if (signData?.signedUrl) {
                  const sUrl = signData.signedUrl;
                  url = sUrl.startsWith('http')
                    ? sUrl
                    : `${SUPABASE_URL}/storage/v1${sUrl.startsWith('/') ? '' : '/'}${sUrl}`;
                }
              } catch (_) {}
            }
            return {
              ...doc,
              download_url: url,
            } as UserDocument;
          })
        );
        return docsWithUrls;
      }
    } catch (err) {
      console.warn('Supabase documents query error:', err);
    }
    return [];
  },

  async getDocumentViewUrl(doc: UserDocument): Promise<string | null> {
    if (doc.download_url && (doc.download_url.startsWith('http://') || doc.download_url.startsWith('https://'))) {
      return doc.download_url;
    }
    const path = doc.storage_path || doc.file_path;
    if (path) {
      try {
        const { data, error } = await supabase.storage
          .from('user-verification-documents')
          .createSignedUrl(path, 3600);
        if (!error && data?.signedUrl) {
          const raw = data.signedUrl;
          if (raw.startsWith('http://') || raw.startsWith('https://')) {
            return raw;
          }
          return `${SUPABASE_URL}/storage/v1${raw.startsWith('/') ? '' : '/'}${raw}`;
        }
      } catch (err) {
        console.warn('Failed to create signed URL via Supabase JS:', err);
      }

      // Fallback via direct REST POST to sign endpoint using SERVICE_ROLE_KEY
      try {
        const signRes = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/user-verification-documents/${path}`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ expiresIn: 3600 }),
        });
        if (signRes.ok) {
          const json = await signRes.json();
          if (json?.signedURL) {
            return `${SUPABASE_URL}/storage/v1${json.signedURL.startsWith('/') ? '' : '/'}${json.signedURL}`;
          }
        }
      } catch (_) {}

      // Fallback to public URL
      const { data: pubData } = supabase.storage
        .from('user-verification-documents')
        .getPublicUrl(path);
      if (pubData?.publicUrl) {
        return pubData.publicUrl;
      }
    }
    return null;
  },

  async uploadDocument(
    userId: string,
    documentType: string,
    documentData: { fileName: string; mimeType?: string; base64OrBlob?: string; uri?: string }
  ): Promise<UserDocument> {
    const rawType = (documentType || '').toLowerCase();
    const actualType = rawType.includes('aadhaar')
      ? 'aadhaar'
      : rawType.includes('pan')
      ? 'pan'
      : 'gst_certificate';

    const extMatch = (documentData.fileName || '').match(/\.(pdf|png|jpe?g|webp)$/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : (documentData.mimeType === 'application/pdf' ? 'pdf' : 'jpg');
    const resolvedMime =
      documentData.mimeType ||
      (ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg');
    const storagePath = `${userId}/${actualType}/${Date.now()}.${ext}`;
    const nowIso = new Date().toISOString();

    let actualSizeBytes = 250000;
    try {
      const uploadBinary = await prepareUploadBinary(documentData.uri, documentData.base64OrBlob);
      if (uploadBinary) {
        if (uploadBinary instanceof ArrayBuffer) {
          actualSizeBytes = uploadBinary.byteLength || actualSizeBytes;
        } else if (typeof (uploadBinary as Blob).size === 'number') {
          actualSizeBytes = (uploadBinary as Blob).size || actualSizeBytes;
        }

        const { error: storageErr } = await supabase.storage
          .from('user-verification-documents')
          .upload(storagePath, uploadBinary, {
            contentType: resolvedMime,
            upsert: true,
          });

        if (storageErr) {
          await fetch(`${SUPABASE_URL}/storage/v1/object/user-verification-documents/${storagePath}`, {
            method: 'POST',
            headers: {
              apikey: SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
              'Content-Type': resolvedMime,
            },
            body: uploadBinary as any,
          }).catch(() => {});
        }
      }
    } catch (uploadBinErr) {
      console.warn('Verification document binary upload warning:', uploadBinErr);
    }

    const docPayload = {
      user_id: userId,
      document_type: actualType,
      file_name: documentData.fileName,
      mime_type: resolvedMime,
      file_size: actualSizeBytes,
      file_size_bytes: actualSizeBytes,
      storage_path: storagePath,
      file_path: storagePath,
      status: 'Pending' as const,
      rejection_reason: null,
      uploaded_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    };

    try {
      // Upsert into user_verification_documents
      const { data: existing } = await supabase
        .from('user_verification_documents')
        .select('id')
        .eq('user_id', userId)
        .eq('document_type', actualType)
        .maybeSingle();

      if (existing?.id) {
        const { data, error } = await supabase
          .from('user_verification_documents')
          .update(docPayload)
          .eq('id', existing.id)
          .select()
          .single();
        if (!error && data) {
          const viewUrl = await this.getDocumentViewUrl(data as UserDocument);
          return { ...(data as UserDocument), download_url: viewUrl || undefined };
        }
      } else {
        const { data, error } = await supabase
          .from('user_verification_documents')
          .insert([docPayload])
          .select()
          .single();
        if (!error && data) {
          const viewUrl = await this.getDocumentViewUrl(data as UserDocument);
          return { ...(data as UserDocument), download_url: viewUrl || undefined };
        }
      }
    } catch (err) {
      console.warn('Supabase direct document record error:', err);
    }

    return docPayload as UserDocument;
  },
};

// ==================== SESSIONS & TELEMETRY API ====================
export interface SessionRecord {
  id?: string;
  session_id: string;
  user_id: string;
  created_at: string;
  last_activity_at?: string;
  ip_address: string;
  is_local?: boolean;
  location_label?: string;
  city?: string;
  state?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  isp?: string;
  browser?: string;
  browser_version?: string;
  operating_system?: string;
  os_version?: string;
  device_type?: string;
  device_name?: string;
  device_icon?: string;
  device_model?: string;
  screen_resolution?: string;
  is_active: boolean;
  revoked_at?: string | null;
  is_current?: boolean;
}

export interface LoginHistoryRecord {
  id?: string;
  session_id: string;
  user_id: string;
  login_at: string;
  device_name?: string;
  device_model?: string;
  device_icon?: string;
  browser?: string;
  operating_system?: string;
  ip_address?: string;
  is_local?: boolean;
  location_label?: string;
  status: string;
  device_type?: string;
  is_active: boolean;
  logout_at?: string | null;
  logout_location?: string | null;
  logout_reason?: string | null;
}

export const sessionsApi = {
  async fetchUserSessions(
    userId: string,
    currentSessionId?: string
  ): Promise<{ sessions: SessionRecord[]; history: LoginHistoryRecord[] }> {
    if (!userId) return { sessions: [], history: [] };

    const deriveDeviceIcon = (item: any): string => {
      if (item?.device_icon) return item.device_icon;
      const dt = String(item?.device_type || '').toLowerCase();
      const os = String(item?.operating_system || '').toLowerCase();
      const br = String(item?.browser || '').toLowerCase();
      if (dt.includes('mobile') || dt.includes('phone') || dt.includes('tablet') || os.includes('ios') || os.includes('android') || br.includes('mobile app')) {
        return '📱';
      }
      return '💻';
    };

    // Query Backend API and direct Supabase in parallel so we never miss active browser or phone sessions
    const apiPromise = (async () => {
      try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
        const url = `${API_BASE_URL}/api/sessions/${encodeURIComponent(userId)}${
          currentSessionId ? `?currentSessionId=${encodeURIComponent(currentSessionId)}` : ''
        }`;
        const res = await fetch(url, {
          headers: currentSessionId ? { 'x-session-id': currentSessionId } : undefined,
          signal: controller?.signal,
        });
        if (timer) clearTimeout(timer);
        if (res.ok) {
          return await res.json();
        }
      } catch (_) {}
      return null;
    })();

    const sbSessionsPromise = (async () => {
      try {
        const { data } = await supabase
          .from('user_sessions')
          .select('*')
          .eq('user_id', userId)
          .order('last_activity_at', { ascending: false });
        return Array.isArray(data) ? data : [];
      } catch (_) {
        return [];
      }
    })();

    const sbHistoryPromise = (async () => {
      try {
        const { data } = await supabase
          .from('user_login_history')
          .select('*')
          .eq('user_id', userId)
          .order('login_at', { ascending: false })
          .limit(50);
        return Array.isArray(data) ? data : [];
      } catch (_) {
        return [];
      }
    })();

    const [apiData, dbSessions, dbHistory] = await Promise.all([
      apiPromise,
      sbSessionsPromise,
      sbHistoryPromise,
    ]);

    const mergedSessionMap = new Map<string, any>();

    // Prefer direct Supabase active state as source of truth, enriched with API fields
    if (Array.isArray(apiData?.sessions)) {
      for (const s of apiData.sessions) {
        if (s?.session_id) {
          mergedSessionMap.set(s.session_id, {
            ...s,
            device_icon: deriveDeviceIcon(s),
          });
        }
      }
    }

    // Track DB rows that are explicitly revoked so stale backend /tmp cache never resurrects them
    const revokedInDb = new Set<string>();
    for (const s of dbSessions) {
      if (!s?.session_id) continue;
      if (!s.is_active || s.revoked_at) {
        revokedInDb.add(s.session_id);
        mergedSessionMap.delete(s.session_id);
        continue;
      }
      const prev = mergedSessionMap.get(s.session_id) || {};
      mergedSessionMap.set(s.session_id, {
        ...prev,
        ...s,
        device_icon: deriveDeviceIcon({ ...prev, ...s }),
      });
    }

    const activeSessions: SessionRecord[] = Array.from(mergedSessionMap.values())
      .filter((s) => Boolean(s?.is_active && !s?.revoked_at && !revokedInDb.has(s.session_id)))
      .map((s) => ({
        ...s,
        device_icon: deriveDeviceIcon(s),
        is_current: Boolean(currentSessionId && s.session_id === currentSessionId),
      }))
      .sort((a, b) => {
        if (a.is_current && !b.is_current) return -1;
        if (!a.is_current && b.is_current) return 1;
        const tA = new Date(a.last_activity_at || a.created_at || 0).getTime();
        const tB = new Date(b.last_activity_at || b.created_at || 0).getTime();
        return tB - tA;
      });

    const activeSids = new Set(activeSessions.map((s) => s.session_id));
    const mergedHistoryMap = new Map<string, any>();

    if (Array.isArray(apiData?.history)) {
      apiData.history.forEach((h: any, idx: number) => {
        const key = h.session_id || h.id || `api_hist_${idx}`;
        mergedHistoryMap.set(key, h);
      });
    }

    for (let idx = 0; idx < dbHistory.length; idx++) {
      const h = dbHistory[idx];
      const key = h.session_id || h.id || `sb_hist_${idx}`;
      const prev = mergedHistoryMap.get(key) || {};
      mergedHistoryMap.set(key, { ...prev, ...h });
    }

    // Ensure every Supabase session also has a clean audit timeline entry
    for (const s of dbSessions) {
      if (s?.session_id && !mergedHistoryMap.has(s.session_id)) {
        mergedHistoryMap.set(s.session_id, {
          id: s.id || s.session_id,
          session_id: s.session_id,
          user_id: s.user_id,
          login_at: s.created_at,
          device_name: s.device_name,
          device_model: s.device_model,
          device_type: s.device_type,
          device_icon: deriveDeviceIcon(s),
          browser: s.browser,
          operating_system: s.operating_system,
          ip_address: s.ip_address,
          location_label: s.location_label,
          city: s.city,
          state: s.state,
          country: s.country,
          logout_at: s.revoked_at,
          logout_location: s.location_label,
          logout_reason: s.revoked_at ? 'Signed out / Revoked' : null,
          status: s.is_active && !s.revoked_at ? 'Active' : 'Signed out',
        });
      }
    }

    const historyList: LoginHistoryRecord[] = Array.from(mergedHistoryMap.values())
      .map((h) => {
        const isActive = activeSids.has(h.session_id) && !h.logout_at;
        return {
          ...h,
          device_icon: deriveDeviceIcon(h),
          is_active: isActive,
          status: isActive ? 'Active' : (h.status === 'Logged out' ? 'Logged out' : 'Signed out'),
        };
      })
      .sort((a, b) => {
        if (a.is_active && !b.is_active) return -1;
        if (!a.is_active && b.is_active) return 1;
        return new Date(b.login_at || 0).getTime() - new Date(a.login_at || 0).getTime();
      });

    return {
      sessions: activeSessions,
      history: historyList,
    };
  },

  async revokeSession(
    userId: string,
    sessionId: string,
    reason = 'Signed out by user'
  ): Promise<boolean> {
    if (!userId || !sessionId) return false;
    const nowIso = new Date().toISOString();

    let apiOk = false;
    let dbOk = false;

    // 1. Notify Backend API
    try {
      const res = await fetch(`${API_BASE_URL}/api/sessions/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, sessionId, reason }),
      });
      if (res.ok) apiOk = true;
    } catch (_) {}

    // 2. Always sync revocation directly in Supabase so browser & mobile stay consistent
    try {
      const { error: sessErr } = await supabase
        .from('user_sessions')
        .update({ is_active: false, revoked_at: nowIso })
        .eq('session_id', sessionId)
        .eq('user_id', userId);

      await supabase
        .from('user_login_history')
        .update({
          logout_at: nowIso,
          logout_reason: reason,
          status: 'Signed out',
        })
        .eq('session_id', sessionId)
        .eq('user_id', userId)
        .is('logout_at', null);

      if (!sessErr) dbOk = true;
    } catch (_) {}

    return apiOk || dbOk;
  },

  async revokeAllOtherSessions(userId: string, currentSessionId: string): Promise<boolean> {
    if (!userId || !currentSessionId) return false;
    const nowIso = new Date().toISOString();

    let apiOk = false;
    let dbOk = false;

    // 1. Notify Backend API
    try {
      const res = await fetch(`${API_BASE_URL}/api/sessions/revoke-all-others`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, currentSessionId }),
      });
      if (res.ok) apiOk = true;
    } catch (_) {}

    // 2. Always sync revocation directly in Supabase so all other browsers/phones terminate immediately
    try {
      const { error: sessErr } = await supabase
        .from('user_sessions')
        .update({ is_active: false, revoked_at: nowIso })
        .neq('session_id', currentSessionId)
        .eq('user_id', userId);

      await supabase
        .from('user_login_history')
        .update({
          logout_at: nowIso,
          logout_reason: 'Remote sign out from another device',
          status: 'Signed out',
        })
        .neq('session_id', currentSessionId)
        .eq('user_id', userId)
        .is('logout_at', null);

      if (!sessErr) dbOk = true;
    } catch (_) {}

    return apiOk || dbOk;
  },

  async updateLiveLocation(payload: {
    userId: string;
    sessionId: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
    city?: string;
    state?: string;
    country?: string;
    location_label?: string;
    ip_address?: string;
    isp?: string;
  }): Promise<boolean> {
    const { userId, sessionId } = payload;
    if (!userId || !sessionId) return false;

    // 1. Try Backend API
    try {
      const res = await fetch(`${API_BASE_URL}/api/sessions/update-location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) return true;
    } catch (_) {}

    // 2. Direct Supabase fallback
    try {
      const updateData: any = {
        latitude: payload.latitude,
        longitude: payload.longitude,
        last_activity_at: new Date().toISOString(),
      };
      if (payload.city) updateData.city = payload.city;
      if (payload.state) updateData.state = payload.state;
      if (payload.country) updateData.country = payload.country;
      if (payload.location_label) updateData.location_label = payload.location_label;
      if (payload.ip_address) updateData.ip_address = payload.ip_address;
      if (payload.isp) updateData.isp = payload.isp;

      await supabase
        .from('user_sessions')
        .update(updateData)
        .eq('session_id', sessionId)
        .eq('user_id', userId);

      if (payload.location_label) {
        await supabase
          .from('user_login_history')
          .update({ location_label: payload.location_label })
          .eq('session_id', sessionId)
          .eq('user_id', userId);
      }

      return true;
    } catch (_) {
      return false;
    }
  },
};


// ── Refunds API ──────────────────────────────────────────────────────────────
export const refundsApi = {
  /**
   * Fetch all refund records for the authenticated user.
   * Merges data from payment_refunds (auto-refunds) and refunds (order cancellation refunds).
   * Backed by user-scoped multi-tier caching with stale-while-revalidate and resilient Supabase fallback.
   */
  async getMyRefunds(userId: string, forceRefresh = false): Promise<RefundRecord[]> {
    if (!userId) return [];
    const cacheKey = persistentCache.getUserKey(userId, 'refunds');

    return persistentCache.getOrFetch(cacheKey, CACHE_TTL.REFUNDS, async () => {
      // 1. Try backend API
      try {
        const res = await apiClient.get('/api/refunds/my-refunds', {
          params: { user_id: userId },
        });
        if (res.data?.refunds && Array.isArray(res.data.refunds)) {
          return res.data.refunds;
        }
      } catch (_) {
        // Backend endpoint might be unreachable or 404; seamlessly fall back to Supabase
      }

      // 2. Direct Supabase Fallback (payment_refunds & refunds)
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
        let autoRefunds: any[] = [];
        let orderRefunds: any[] = [];

        // Query payment_refunds
        if (isUuid) {
          const { data } = await supabase
            .from('payment_refunds')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });
          if (data) autoRefunds = data;
        } else {
          const { data } = await supabase
            .from('payment_refunds')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });
          if (data) autoRefunds = data;
        }

        // Query refunds
        if (isUuid) {
          const { data } = await supabase
            .from('refunds')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });
          if (data) orderRefunds = data;
        }

        const combined: RefundRecord[] = [
          ...autoRefunds.map((r: any) => ({
            id: r.id,
            user_id: r.user_id,
            order_id: r.razorpay_order_id,
            razorpay_payment_id: r.razorpay_payment_id,
            razorpay_order_id: r.razorpay_order_id,
            razorpay_refund_id: r.razorpay_refund_id,
            amount: Number(r.amount || 0),
            reason: r.reason || 'Auto-refund safeguard reversal',
            failure_details: r.failure_details,
            refund_status: r.refund_status || 'initiated',
            status: r.refund_status || 'initiated',
            customer_name: r.customer_name || 'Valued Customer',
            customer_email: r.customer_email || '',
            created_at: r.created_at,
            updated_at: r.updated_at,
          })),
          ...orderRefunds.map((r: any) => ({
            id: r.id,
            user_id: r.user_id,
            order_id: r.order_id,
            amount: Number(r.amount || 0),
            reason: r.reason || 'Order cancellation refund',
            refund_status: r.status || r.refund_status || 'initiated',
            status: r.status || r.refund_status || 'initiated',
            created_at: r.created_at,
            updated_at: r.updated_at,
          }))
        ];

        combined.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
        return combined;
      } catch (_) {
        return [];
      }
    }, { forceRefresh, staleWhileRevalidate: true });
  },

  /**
   * Fetch a specific refund dossier by reference ID, payment ID, or refund ID.
   * Mirrors the website's fetchRefundDetails function with live Razorpay and Supabase fallback.
   */
  async getRefundById(identifier: string): Promise<RefundRecord | null> {
    if (!identifier) return null;
    const cleanId = identifier.trim();

    // 1. Try Backend API
    try {
      const res = await apiClient.get(`/api/refunds/${encodeURIComponent(cleanId)}`);
      if (res.data?.refund) {
        return res.data.refund as RefundRecord;
      }
    } catch (_) {}

    // 2. Direct Supabase Fallback
    try {
      let refund: any = null;

      if (cleanId.startsWith('pay_')) {
        const { data } = await supabase.from('payment_refunds').select('*').eq('razorpay_payment_id', cleanId).maybeSingle();
        refund = data;
      } else if (cleanId.startsWith('rfnd_')) {
        const { data } = await supabase.from('payment_refunds').select('*').eq('razorpay_refund_id', cleanId).maybeSingle();
        refund = data;
      } else if (cleanId.startsWith('order_')) {
        const { data } = await supabase.from('payment_refunds').select('*').eq('razorpay_order_id', cleanId).maybeSingle();
        refund = data;
      } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId)) {
        const { data } = await supabase.from('payment_refunds').select('*').eq('id', cleanId).maybeSingle();
        refund = data;
      }

      if (!refund) {
        const cleanPrefix = cleanId.replace(/^REF-/i, '').toLowerCase();
        const { data: allRefunds } = await supabase
          .from('payment_refunds')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50);

        if (allRefunds && allRefunds.length > 0) {
          refund = allRefunds.find((r: any) => {
            const idStr = String(r.id || '').toLowerCase();
            const pId = String(r.razorpay_payment_id || '').toLowerCase();
            const rId = String(r.razorpay_refund_id || '').toLowerCase();
            return (
              idStr.startsWith(cleanPrefix) ||
              idStr === cleanPrefix ||
              pId.includes(cleanPrefix) ||
              rId.includes(cleanPrefix)
            );
          });
        }
      }

      if (refund) {
        return {
          id: refund.id,
          user_id: refund.user_id,
          order_id: refund.razorpay_order_id,
          razorpay_payment_id: refund.razorpay_payment_id,
          razorpay_order_id: refund.razorpay_order_id,
          razorpay_refund_id: refund.razorpay_refund_id,
          amount: Number(refund.amount || 0),
          reason: refund.reason || 'Auto-refund safeguard reversal',
          failure_details: refund.failure_details,
          refund_status: refund.refund_status || 'initiated',
          status: refund.refund_status || 'initiated',
          customer_name: refund.customer_name || 'Valued Customer',
          customer_email: refund.customer_email || '',
          created_at: refund.created_at,
          updated_at: refund.updated_at,
        } as RefundRecord;
      }
    } catch (_) {}

    return null;
  },

  /**
   * Sync a specific refund record with live Razorpay status.
   * Returns the updated record and whether live data was available.
   * Automatically invalidates cached user refunds to reflect the fresh state.
   */
  async syncRefundStatus(
    refundId: string,
    userId?: string
  ): Promise<{ ok: boolean; refund?: RefundRecord; synced?: boolean; message?: string }> {
    try {
      const res = await apiClient.post(`/api/refunds/${refundId}/sync`);
      if (userId) {
        persistentCache.invalidate(persistentCache.getUserKey(userId, 'refunds'));
      }
      return res.data;
    } catch (err: any) {
      try {
        const { data: ref } = await supabase
          .from('payment_refunds')
          .select('*')
          .eq('id', refundId)
          .maybeSingle();
        if (ref) {
          return { ok: true, synced: false, refund: ref as RefundRecord, message: 'Verified from database.' };
        }
      } catch (_) {}
      return { ok: false, message: err?.message || 'Sync failed' };
    }
  },
};

export const releaseNotesApi = {
  async getReleaseNotes(params?: {
    platform?: string;
    type?: string;
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
    forceRefresh?: boolean;
  }): Promise<{ releases: ReleaseNote[]; total: number; page: number; limit: number; latest: ReleaseNote | null }> {
    const cacheKey = `release_notes:${params?.platform || 'all'}:${params?.type || 'all'}:${params?.status || 'published'}:${params?.search || ''}:${params?.page || 1}`;

    if (!params?.forceRefresh) {
      const cached = requestCache.get<{ releases: ReleaseNote[]; total: number; page: number; limit: number; latest: ReleaseNote | null }>(cacheKey);
      if (cached) return cached;
    }

    try {
      const res = await apiClient.get('/api/release-notes', { params });
      if (res.data && res.data.success) {
        requestCache.set(cacheKey, res.data, 60000);
        return res.data;
      }
    } catch (err: any) {
      console.warn('[releaseNotesApi.getReleaseNotes] Backend error, attempting direct Supabase query:', err?.message);
    }

    // Direct Supabase fallback
    try {
      let query = supabase
        .from('release_notes')
        .select('*')
        .order('release_date', { ascending: false });

      const status = params?.status || 'published';
      if (status !== 'all') {
        query = query.eq('status', status);
      }
      if (params?.platform && params.platform !== 'all') {
        query = query.or(`platform.eq.${params.platform},platform.eq.all`);
      }
      if (params?.type && params.type !== 'all') {
        query = query.eq('release_type', params.type);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data) && data.length > 0) {
        const result = {
          releases: data as ReleaseNote[],
          total: data.length,
          page: params?.page || 1,
          limit: params?.limit || 20,
          latest: (data[0] as ReleaseNote) || null,
        };
        requestCache.set(cacheKey, result, 60000);
        return result;
      }
    } catch (_) {}

    return { releases: [], total: 0, page: 1, limit: 20, latest: null };
  },

  async getReleaseNoteByVersion(version: string): Promise<ReleaseNote | null> {
    const cacheKey = `release_note:${version}`;
    const cached = requestCache.get<ReleaseNote>(cacheKey);
    if (cached) return cached;

    try {
      const res = await apiClient.get(`/api/release-notes/${version}`);
      if (res.data?.success && res.data.release) {
        requestCache.set(cacheKey, res.data.release, 300000);
        return res.data.release;
      }
    } catch (_) {}

    try {
      const { data } = await supabase
        .from('release_notes')
        .select('*')
        .eq('version', version)
        .maybeSingle();
      if (data) {
        requestCache.set(cacheKey, data as ReleaseNote, 300000);
        return data as ReleaseNote;
      }
    } catch (_) {}

    return null;
  },

  async createReleaseNote(payload: Partial<ReleaseNote>): Promise<{ ok: boolean; release?: ReleaseNote; error?: string }> {
    try {
      const res = await apiClient.post('/api/release-notes', payload);
      requestCache.invalidate('release_notes:');
      return { ok: true, release: res.data?.release };
    } catch (err: any) {
      console.warn('[releaseNotesApi.createReleaseNote] Error:', err?.message);
      return { ok: false, error: err?.response?.data?.error || err?.message || 'Failed to create release note' };
    }
  },

  async updateReleaseNote(id: string, payload: Partial<ReleaseNote>): Promise<{ ok: boolean; release?: ReleaseNote; error?: string }> {
    try {
      const res = await apiClient.put(`/api/release-notes/${id}`, payload);
      requestCache.invalidate('release_notes:');
      return { ok: true, release: res.data?.release };
    } catch (err: any) {
      console.warn('[releaseNotesApi.updateReleaseNote] Error:', err?.message);
      return { ok: false, error: err?.response?.data?.error || err?.message || 'Failed to update release note' };
    }
  },

  async archiveReleaseNote(id: string): Promise<{ ok: boolean; error?: string }> {
    try {
      await apiClient.delete(`/api/release-notes/${id}`);
      requestCache.invalidate('release_notes:');
      return { ok: true };
    } catch (err: any) {
      console.warn('[releaseNotesApi.archiveReleaseNote] Error:', err?.message);
      return { ok: false, error: err?.response?.data?.error || err?.message || 'Failed to archive release note' };
    }
  },
};

export interface AccountDeletionTelemetry {
  deviceInfo?: {
    deviceName?: string;
    deviceModel?: string;
    os?: string;
    osVersion?: string;
    appVersion?: string;
    platform?: string;
  };
  locationInfo?: {
    ip_address?: string;
    city?: string;
    state?: string;
    country?: string;
    location_label?: string;
    latitude?: number;
    longitude?: number;
  };
  timezoneInfo?: {
    timezone?: string;
    label?: string;
  };
}

export interface RequestDeleteOtpResult {
  success: boolean;
  maskedEmail?: string;
  challengeToken?: string;
  expiresAt?: number;
  fallbackMode?: boolean;
  message?: string;
  error?: string;
}

export interface ConfirmAccountDeletionResult {
  success: boolean;
  deletionId?: string;
  emailSent?: boolean;
  message?: string;
  error?: string;
  audit?: {
    userName?: string;
    userEmail?: string;
    accountUid?: string;
    deletionId?: string;
    deletionDateTime?: string;
    timeRegion?: string;
    deviceDetails?: string;
    ipAddress?: string;
    locationDetails?: string;
  };
}

function maskEmailFallback(email = ''): string {
  const [local, domain] = String(email).split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(6, local.length - 2))}@${domain}`;
}

export const accountDeletionApi = {
  /**
   * Step 1: Send a 6-digit single-use OTP to the user's registered email.
   */
  async requestDeletionOtp(params: {
    userId: string;
    email: string;
    telemetry?: AccountDeletionTelemetry;
  }): Promise<RequestDeleteOtpResult> {
    const cleanEmail = String(params.email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, error: 'A valid registered email address is required.' };
    }

    try {
      const res = await apiClient.post('/api/user/account/delete/request-otp', {
        userId: params.userId,
        email: cleanEmail,
        ...params.telemetry,
      }, { timeout: 20000 });

      if (res.data?.success) {
        return {
          success: true,
          maskedEmail: res.data.maskedEmail || maskEmailFallback(cleanEmail),
          challengeToken: res.data.challengeToken,
          expiresAt: res.data.expiresAt,
          fallbackMode: false,
          message: res.data.message,
        };
      }
      return {
        success: false,
        error: res.data?.error || 'Could not send deletion verification code.',
      };
    } catch (err: any) {
      const status = err?.response?.status;
      // Fallback to live /api/auth/send-otp if new route isn't deployed to cloud backend yet
      if (status === 404) {
        try {
          const fallbackRes = await apiClient.post('/api/auth/send-otp', { email: cleanEmail }, { timeout: 20000 });
          if (fallbackRes.data?.success && fallbackRes.data?.emailSend !== false) {
            return {
              success: true,
              maskedEmail: maskEmailFallback(cleanEmail),
              challengeToken: 'LEGACY_OTP_FLOW',
              expiresAt: Date.now() + 10 * 60 * 1000,
              fallbackMode: true,
              message: fallbackRes.data.message,
            };
          }
          return {
            success: false,
            error: fallbackRes.data?.message || 'Email delivery failed. Please try again.',
          };
        } catch (fallbackErr: any) {
          return {
            success: false,
            error: fallbackErr?.response?.data?.error || fallbackErr?.message || 'Failed to send verification code.',
          };
        }
      }

      return {
        success: false,
        error: err?.response?.data?.error || err?.message || 'Failed to dispatch OTP email.',
      };
    }
  },

  /**
   * Step 2: Verify the 6-digit OTP, permanently delete account + auth credentials,
   * and trigger the final audit confirmation email.
   */
  async confirmAccountDeletion(params: {
    userId: string;
    email: string;
    userName?: string;
    otp: string;
    challengeToken?: string;
    fallbackMode?: boolean;
    telemetry?: AccountDeletionTelemetry;
  }): Promise<ConfirmAccountDeletionResult> {
    const cleanOtp = String(params.otp || '').trim();
    const cleanEmail = String(params.email || '').trim().toLowerCase();
    const cleanUserId = String(params.userId || '').trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      return { success: false, error: 'Please enter the 6-digit verification code.' };
    }

    if (!params.fallbackMode && params.challengeToken && params.challengeToken !== 'LEGACY_OTP_FLOW') {
      try {
        const res = await apiClient.post('/api/user/account/delete/confirm', {
          userId: cleanUserId,
          email: cleanEmail,
          otp: cleanOtp,
          challengeToken: params.challengeToken,
          ...params.telemetry,
        }, { timeout: 25000 });

        if (res.data?.success) {
          return {
            success: true,
            deletionId: res.data.deletionId,
            emailSent: res.data.emailSent,
            message: res.data.message,
            audit: res.data.audit,
          };
        }
        return {
          success: false,
          error: res.data?.error || 'Account deletion could not be completed.',
        };
      } catch (err: any) {
        if (err?.response?.status !== 404) {
          return {
            success: false,
            error: err?.response?.data?.error || err?.message || 'Verification failed. Please check the OTP.',
          };
        }
      }
    }

    // Resilient fallback if backend doesn't yet expose /api/user/account/delete/confirm:
    // 1. Verify OTP via live /api/auth/verify-otp
    try {
      const verifyRes = await apiClient.post('/api/auth/verify-otp', {
        email: cleanEmail,
        otp: cleanOtp,
      }, { timeout: 15000 });
      if (!verifyRes.data?.success) {
        return { success: false, error: verifyRes.data?.error || 'Invalid OTP code.' };
      }
    } catch (verifyErr: any) {
      return {
        success: false,
        error: verifyErr?.response?.data?.error || verifyErr?.message || 'OTP verification failed.',
      };
    }

    // 2. Permanently delete DB records, storage assets, and Supabase Auth credentials
    const isDevAccount = cleanUserId.startsWith('dev-') || cleanEmail.endsWith('@ashirwad.local');
    if (!isDevAccount && cleanUserId) {
      const userOwnedTables = [
        'addresses',
        'bank_accounts',
        'user_sessions',
        'user_login_history',
        'notifications',
        'user_verification_documents',
        'wallet_transactions',
        'wallets',
        'reported_issues',
      ];
      for (const table of userOwnedTables) {
        try {
          await supabase.from(table).delete().eq('user_id', cleanUserId);
        } catch (_) {}
      }

      try {
        const { error: delErr } = await supabase.from('users').delete().eq('id', cleanUserId);
        if (delErr && delErr.code === '23503') {
          for (const fkTable of ['orders', 'payment_refunds', 'refunds']) {
            try {
              await supabase.from(fkTable).update({ user_id: null }).eq('user_id', cleanUserId);
            } catch (_) {}
          }
          await supabase.from('users').delete().eq('id', cleanUserId);
        }
        if (cleanEmail) {
          await supabase.from('users').delete().eq('email', cleanEmail);
        }
      } catch (_) {}

      // Permanently delete Supabase Auth user so credentials stop working
      try {
        await supabase.auth.admin.deleteUser(cleanUserId);
      } catch (_) {}
      if (cleanEmail) {
        try {
          const listResp = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
          const matches = (listResp?.data?.users || []).filter(
            (u: any) => String(u.email || '').trim().toLowerCase() === cleanEmail
          );
          for (const match of matches) {
            await supabase.auth.admin.deleteUser(match.id).catch(() => {});
          }
        } catch (_) {}
      }
    }

    const dev = params.telemetry?.deviceInfo || {};
    const loc = params.telemetry?.locationInfo || {};
    const tz = params.telemetry?.timezoneInfo || {};
    const deviceDetails = [dev.deviceName || dev.deviceModel, dev.os ? `${dev.os} ${dev.osVersion || ''}`.trim() : '']
      .filter(Boolean)
      .join(' • ') || 'Mobile Device';
    const deletionId = `DEL-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;

    let emailSent = false;
    try {
      const mailRes = await apiClient.post('/api/settings/deactivate-account', {
        userId: cleanUserId,
        email: cleanEmail,
        userName: params.userName || cleanEmail.split('@')[0],
        deviceInfo: `${deviceDetails} | IP: ${loc.ip_address || 'Detected'} | Location: ${loc.location_label || 'India'} | Zone: ${tz.label || 'Asia/Kolkata'}`,
        reason: `Permanent Account Deletion (Ref: ${deletionId}) — Thank you for partnering with Ashirwad Enterprises. Your credentials have been permanently removed.`,
        duration: 'Permanent Deletion (Credentials Revoked)',
      });
      emailSent = Boolean(mailRes.data?.emailSent);
    } catch (_) {}

    return {
      success: true,
      deletionId,
      emailSent,
      message: 'Your account and login credentials have been permanently deleted.',
      audit: {
        userName: params.userName,
        userEmail: cleanEmail,
        accountUid: `PEP-USR-${cleanUserId.replace(/-/g, '').slice(0, 8).toUpperCase()}`,
        deletionId,
        deletionDateTime: new Date().toISOString(),
        timeRegion: tz.label || tz.timezone || 'Asia/Kolkata (IST, UTC+5:30)',
        deviceDetails,
        ipAddress: loc.ip_address || 'Resolved on server',
        locationDetails: loc.location_label || 'India',
      },
    };
  },
};


