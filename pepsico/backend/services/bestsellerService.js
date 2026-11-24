import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'data') : path.join(__dirname, '..', 'data');
const STATE_FILE = path.join(DATA_DIR, 'bestseller_state.json');

try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (_) {}

// Default business configuration
const DEFAULT_CONFIG = {
  badgeValidityHours: 24, // 1 day only
  recalculationIntervalMs: 60 * 1000, // Every 1 minute
  rollingWindowHours: 24, // 1 day rolling evaluation window
  minQuantityThreshold: 1000, // Minimum 1,000 units sold (from single or multiple users)
  topN: 5 // Top 2 to 5 products
};

class BestSellerService {
  constructor() {
    this.supabase = null;
    this.config = { ...DEFAULT_CONFIG };
    this.activeBestSellers = {}; // { [productId]: { productId, productName, recentUnitsSold, awardedAt, expiresAt } }
    this.lastEvaluatedAt = null;
    this.timer = null;
    this.isEvaluating = false;
    this.loadState();
  }

  loadState() {
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, 'utf8');
        const data = JSON.parse(raw);
        if (data.config) {
          this.config = { ...DEFAULT_CONFIG, ...data.config };
        }
        if (data.activeBestSellers && typeof data.activeBestSellers === 'object') {
          this.activeBestSellers = data.activeBestSellers;
        }
        if (data.lastEvaluatedAt) {
          this.lastEvaluatedAt = data.lastEvaluatedAt;
        }
      }
    } catch (err) {
      console.warn('[BestSellerService] Could not load state file, using defaults:', err.message);
    }
  }

  saveState() {
    try {
      const payload = {
        config: this.config,
        lastEvaluatedAt: this.lastEvaluatedAt,
        activeBestSellers: this.activeBestSellers
      };
      fs.writeFileSync(STATE_FILE, JSON.stringify(payload, null, 2), 'utf8');
    } catch (err) {
      console.warn('[BestSellerService] Could not save state file:', err.message);
    }
  }

  init(supabaseClient) {
    this.supabase = supabaseClient;
    console.log('🚀 [BestSellerService] Initialized with 1-day badge validity, 1-min recalculation, and 1,000-unit threshold.');

    // Run initial calculation immediately
    this.recalculate().catch(err => {
      console.error('[BestSellerService] Initial recalculation error:', err);
    });

    // Schedule recalculation every 1 minute
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.recalculate().catch(err => {
        console.error('[BestSellerService] Periodic recalculation error:', err);
      });
    }, this.config.recalculationIntervalMs);

    if (this.timer.unref) {
      this.timer.unref();
    }
  }

  async recalculate() {
    if (!this.supabase || this.isEvaluating) return this.getActiveBestSellers();
    this.isEvaluating = true;

    try {
      const now = new Date();
      const nowIso = now.toISOString();
      const rollingCutoff = new Date(now.getTime() - this.config.rollingWindowHours * 60 * 60 * 1000).toISOString();

      const safeQuery = async (promise, ms = 1500) => {
        let timer;
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Supabase query timeout')), ms);
        });
        try {
          return await Promise.race([promise, timeoutPromise]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      };

      // 1. Fetch valid, non-cancelled orders from the rolling 24-hour window
      let orders = [];
      try {
        let q = this.supabase
          .from('orders')
          .select('id, status, created_at, items');
        if (typeof q.neq === 'function') q = q.neq('status', 'Cancelled');
        if (typeof q.gte === 'function') q = q.gte('created_at', rollingCutoff);
        if (typeof q.order === 'function') q = q.order('created_at', { ascending: false });
        const res = await safeQuery(q);
        orders = res?.data || [];
        if (res?.error) {
          console.error('[BestSellerService] Orders fetch error:', res.error);
        }
      } catch (err) {
        console.error('[BestSellerService] Orders fetch error:', err);
      }

      // 2. Fetch current in-stock, active products
      let products = [];
      try {
        const q = this.supabase
          .from('products')
          .select('id, name, stock, is_active');
        const res = await safeQuery(q);
        products = res?.data || [];
        if (res?.error) {
          console.error('[BestSellerService] Products fetch error:', res.error);
        }
      } catch (err) {
        console.error('[BestSellerService] Products fetch error:', err);
      }

      const productMap = new Map();
      (products || []).forEach(p => {
        productMap.set(p.id, p);
      });

      // 3. Aggregate quantities sold in the rolling 24-hour window per product
      const salesAggregation = {}; // { [productId]: { totalQty, productName, orderCount } }

      (orders || []).forEach(order => {
        if (Array.isArray(order.items)) {
          order.items.forEach(item => {
            if (item.product_id) {
              const pid = item.product_id;
              const qty = Number(item.quantity || 0);
              if (qty > 0) {
                if (!salesAggregation[pid]) {
                  salesAggregation[pid] = {
                    productId: pid,
                    productName: item.name || productMap.get(pid)?.name || 'Unknown Product',
                    totalQty: 0,
                    orderCount: 0
                  };
                }
                salesAggregation[pid].totalQty += qty;
                salesAggregation[pid].orderCount += 1;
              }
            }
          });
        }
      });

      // 4. Filter for eligible products:
      // - Must meet minimum quantity threshold (>= 1,000 units) from single or multiple users
      // - Must be currently active (is_active !== false)
      // - Must be in stock (stock > 0)
      const candidates = Object.values(salesAggregation).filter(item => {
        const prod = productMap.get(item.productId);
        if (!prod) return false;
        if (prod.is_active === false) return false;
        if (Number(prod.stock || 0) <= 0) return false; // In-stock only
        return item.totalQty >= this.config.minQuantityThreshold;
      });

      // 5. Sort candidates by sales volume descending and take Top N (2–5)
      candidates.sort((a, b) => b.totalQty - a.totalQty);
      const topPerformers = candidates.slice(0, this.config.topN);
      const topPerformerMap = new Map(topPerformers.map(c => [c.productId, c]));

      // 6. Dynamic Evaluation & Expiry Update:
      // Product becomes Top Seller -> badge valid for 1 day (24 hours) -> check latest sales -> Renew or Remove
      const nextActiveBestSellers = {};
      const validityMs = this.config.badgeValidityHours * 60 * 60 * 1000;

      // Handle existing badges
      for (const [pid, currentBadge] of Object.entries(this.activeBestSellers)) {
        const expiresAt = new Date(currentBadge.expiresAt || 0);
        const isExpired = now >= expiresAt;
        const stillQualifies = topPerformerMap.has(pid);

        if (stillQualifies) {
          const performer = topPerformerMap.get(pid);
          if (isExpired) {
            // Expired, but product achieved strong sales again in the new window -> RENEW for another 1 day!
            nextActiveBestSellers[pid] = {
              productId: pid,
              productName: performer.productName,
              recentUnitsSold: performer.totalQty,
              orderCount: performer.orderCount,
              awardedAt: nowIso,
              expiresAt: new Date(now.getTime() + validityMs).toISOString(),
              isActive: true
            };
          } else {
            // Still within 1-day validity, update latest sales count
            nextActiveBestSellers[pid] = {
              ...currentBadge,
              productName: performer.productName,
              recentUnitsSold: performer.totalQty,
              orderCount: performer.orderCount,
              isActive: true
            };
          }
        } else {
          // No longer among top performers meeting threshold
          if (!isExpired) {
            // If still within its original 1-day validity, keep until expiresAt
            const prod = productMap.get(pid);
            if (prod && prod.is_active !== false && Number(prod.stock || 0) > 0) {
              nextActiveBestSellers[pid] = currentBadge;
            }
          }
          // If expired, it is intentionally omitted -> AUTOMATICALLY REMOVED!
        }
      }

      // Add newly qualifying top performers
      for (const performer of topPerformers) {
        if (!nextActiveBestSellers[performer.productId]) {
          nextActiveBestSellers[performer.productId] = {
            productId: performer.productId,
            productName: performer.productName,
            recentUnitsSold: performer.totalQty,
            orderCount: performer.orderCount,
            awardedAt: nowIso,
            expiresAt: new Date(now.getTime() + validityMs).toISOString(),
            isActive: true
          };
        }
      }

      this.activeBestSellers = nextActiveBestSellers;
      this.lastEvaluatedAt = nowIso;
      this.saveState();

      return this.getActiveBestSellers();
    } catch (err) {
      console.error('[BestSellerService] Error during recalculation:', err);
      return this.getActiveBestSellers();
    } finally {
      this.isEvaluating = false;
    }
  }

  getActiveBestSellers() {
    const now = new Date();
    const result = {};

    for (const [pid, item] of Object.entries(this.activeBestSellers)) {
      if (item && item.expiresAt && new Date(item.expiresAt) > now) {
        result[pid] = {
          isBestSeller: true,
          recentUnitsSold: item.recentUnitsSold || 0,
          awardedAt: item.awardedAt,
          expiresAt: item.expiresAt,
          productName: item.productName
        };
      }
    }

    return result;
  }

  isProductBestSeller(productId) {
    if (!productId) return false;
    const active = this.getActiveBestSellers();
    return Boolean(active[productId]?.isBestSeller);
  }

  augmentProducts(productsList) {
    if (!Array.isArray(productsList)) return productsList;
    const activeMap = this.getActiveBestSellers();

    return productsList.map(prod => {
      const best = activeMap[prod.id];
      const isBest = Boolean(best?.isBestSeller);

      return {
        ...prod,
        is_best_seller: isBest,
        recent_sold_24h: best ? best.recentUnitsSold : 0,
        best_seller_expires_at: best ? best.expiresAt : null
      };
    });
  }

  getConfig() {
    return {
      ...this.config,
      lastEvaluatedAt: this.lastEvaluatedAt,
      activeCount: Object.keys(this.getActiveBestSellers()).length
    };
  }

  updateConfig(updates = {}) {
    if (typeof updates.badgeValidityHours === 'number' && updates.badgeValidityHours > 0) {
      this.config.badgeValidityHours = updates.badgeValidityHours;
    }
    if (typeof updates.minQuantityThreshold === 'number' && updates.minQuantityThreshold >= 0) {
      this.config.minQuantityThreshold = updates.minQuantityThreshold;
    }
    if (typeof updates.topN === 'number' && updates.topN > 0) {
      this.config.topN = updates.topN;
    }
    if (typeof updates.rollingWindowHours === 'number' && updates.rollingWindowHours > 0) {
      this.config.rollingWindowHours = updates.rollingWindowHours;
    }
    this.saveState();
    return this.getConfig();
  }

  async onOrderCreated() {
    // Immediate recalculation when a new order is completed
    try {
      await this.recalculate();
    } catch (_) {}
  }
}

export const bestsellerService = new BestSellerService();
export default bestsellerService;
