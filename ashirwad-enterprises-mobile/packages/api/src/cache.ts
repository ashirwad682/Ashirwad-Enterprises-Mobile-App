
/**
 * Ashirwad Enterprises Mobile - Unified Multi-Tier Cache Layer
 *
 * Implements:
 * 1. L1 In-Memory Cache: 0ms synchronous lookup for instant UI rendering.
 * 2. L2 Persistent Disk Vault: Automatic persistence across app restarts, reboots, and backgrounding.
 * 3. Request Deduplication: Merges concurrent in-flight requests into a single promise.
 * 4. Stale-While-Revalidate: Returns cached data immediately while refreshing in the background.
 * 5. Strict User Isolation: Namespaces private user data (`user:${userId}:...`) to prevent data leakage.
 * 6. Explicit Logout Purge: Removes all user-specific data from both L1 and L2 upon session termination.
 *
 * Fully compatible with both iOS and Android.
 */

// Dynamically resolve FileSystem and SecureStore for native environments without crashing in test/web
let FileSystem: typeof import('expo-file-system') | null = null;
try {
  FileSystem = require('expo-file-system');
} catch (_) {}

let SecureStore: typeof import('expo-secure-store') | null = null;
try {
  SecureStore = require('expo-secure-store');
} catch (_) {}

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  
  expiresAt: number;
  version?: number;
}

const VAULT_CACHE_FILE = '.ashirwad_data_cache_v2.json';
const CACHE_VERSION = 2;

// Standard Cache Policy TTLs (in milliseconds)
export const CACHE_TTL = {
  BRANDS: 60 * 60 * 1000,          // 60 minutes
  PRODUCTS: 15 * 60 * 1000,        // 15 minutes
  USER_PROFILE: 15 * 60 * 1000,    // 15 minutes
  DASHBOARD_SUMMARY: 60 * 1000,    // 60 seconds
  ORDERS_RECENT: 60 * 1000,        // 60 seconds
  WALLET: 30 * 1000,               // 30 seconds
  NOTIFICATIONS: 60 * 1000,        // 60 seconds
  ADDRESSES: 30 * 60 * 1000,       // 30 minutes
  SLABS: 30 * 60 * 1000,           // 30 minutes
  SETTINGS: 60 * 60 * 1000,        // 60 minutes
  REFUNDS: 30 * 1000,              // 30 seconds
} as const;

export class UnifiedCache {
  private memoryCache = new Map<string, CacheEntry<any>>();
  private inFlight = new Map<string, Promise<any>>();
  private isVaultLoaded = false;
  private vaultWriteTimeout: any = null;
  private pendingVaultKeys = new Set<string>();

  constructor() {
    this.initVault();
  }

  private async getVaultFilePath(): Promise<string | null> {
    try {
      if (FileSystem?.documentDirectory) {
        return `${FileSystem.documentDirectory}${VAULT_CACHE_FILE}`;
      }
    } catch (_) {}
    return null;
  }

  private async initVault(): Promise<void> {
    if (this.isVaultLoaded) return;
    try {
      const path = await this.getVaultFilePath();
      if (!path || !FileSystem) {
        this.isVaultLoaded = true;
        return;
      }

      const info = await FileSystem.getInfoAsync(path);
      if (info.exists) {
        const raw = await FileSystem.readAsStringAsync(path);
        if (raw) {
          const parsed = JSON.parse(raw);
          const now = Date.now();
          if (parsed && typeof parsed === 'object') {
            for (const [key, entry] of Object.entries<CacheEntry<any>>(parsed)) {
              // Only load non-expired entries from disk
              if (entry && entry.expiresAt > now && entry.version === CACHE_VERSION) {
                if (!this.memoryCache.has(key)) {
                  this.memoryCache.set(key, entry);
                }
              }
            }
          }
        }
      }
    } catch (err) {
      // Non-critical: vault initialization failure should not stop memory cache
      console.warn('[UnifiedCache] Vault init warning:', err);
    } finally {
      this.isVaultLoaded = true;
    }
  }

  private scheduleVaultSave(): void {
    if (this.vaultWriteTimeout) {
      clearTimeout(this.vaultWriteTimeout);
    }
    this.vaultWriteTimeout = setTimeout(async () => {
      try {
        const path = await this.getVaultFilePath();
        if (!path || !FileSystem) return;

        const serializable: Record<string, CacheEntry<any>> = {};
        const now = Date.now();
        for (const [k, v] of this.memoryCache.entries()) {
          // Do not persist transient data or expired entries
          if (v.expiresAt > now) {
            serializable[k] = v;
          }
        }
        await FileSystem.writeAsStringAsync(path, JSON.stringify(serializable));
      } catch (err) {
        console.warn('[UnifiedCache] Vault write error:', err);
      }
    }, 1500); // Debounce write by 1.5s to batch updates
  }

  /**
   * Generates a user-isolated cache key to prevent cross-user data leakage
   */
  getUserKey(userId: string | undefined | null, key: string): string {
    const cleanId = String(userId || 'anonymous').trim();
    return `user:${cleanId}:${key}`;
  }

  /**
   * Synchronous 0ms lookup from L1 memory cache (100% backward compatible with RequestCache.get)
   */
  get<T>(key: string): T | undefined {
    const entry = this.memoryCache.get(key);
    if (entry && entry.expiresAt > Date.now()) {
      return entry.data as T;
    }
    return undefined;
  }

  /**
   * Synchronous 0ms lookup from L1 memory cache
   */
  getSync<T>(key: string): T | null {
    const entry = this.memoryCache.get(key);
    if (entry && entry.expiresAt > Date.now()) {
      return entry.data as T;
    }
    return null;
  }

  /**
   * Synchronous lookup returning any cached data even if expired (for optimistic display)
   */
  getAnySync<T>(key: string): T | null {
    const entry = this.memoryCache.get(key);
    return entry ? (entry.data as T) : null;
  }

  /**
   * Asynchronous lookup ensuring L2 vault is inspected
   */
  async getAsync<T>(key: string): Promise<T | null> {
    const cached = this.getSync<T>(key);
    if (cached !== null) return cached;

    if (!this.isVaultLoaded) {
      await this.initVault();
      return this.getSync<T>(key);
    }
    return null;
  }

  /**
   * Store data in L1 memory and schedule background L2 persistence
   */
  set<T>(key: string, data: T, ttlMs: number = CACHE_TTL.PRODUCTS): void {
    if (data === undefined || data === null) return;
    const now = Date.now();
    const entry: CacheEntry<T> = {
      data,
      timestamp: now,
      expiresAt: now + ttlMs,
      version: CACHE_VERSION,
    };
    this.memoryCache.set(key, entry);
    this.scheduleVaultSave();
  }

  /**
   * Fetch with cache-first and in-flight request deduplication.
   * Supports both boolean `forceRefresh` (for backward compatibility) and options object.
   */
  async getOrFetch<T>(
    key: string,
    ttlMs: number,
    fetcher: () => Promise<T>,
    options?: {
      forceRefresh?: boolean;
      staleWhileRevalidate?: boolean;
      onBackgroundUpdate?: (data: T) => void;
    } | boolean
  ): Promise<T> {
    const forceRefresh = typeof options === 'boolean' ? options : (options?.forceRefresh ?? false);
    const staleWhileRevalidate = typeof options === 'object' ? (options?.staleWhileRevalidate ?? false) : false;
    const onBackgroundUpdate = typeof options === 'object' ? options?.onBackgroundUpdate : undefined;
    const now = Date.now();

    // 1. If not forcing refresh, check L1 memory cache
    const existing = this.memoryCache.get(key);
    if (!forceRefresh && existing) {
      if (existing.expiresAt > now) {
        return existing.data as T;
      }
      // If expired but staleWhileRevalidate is requested, return stale immediately
      if (staleWhileRevalidate) {
        // Trigger background revalidation
        this.revalidateInBackground(key, ttlMs, fetcher, onBackgroundUpdate);
        return existing.data as T;
      }
    }

    // 2. Deduplicate simultaneous in-flight network requests
    if (this.inFlight.has(key)) {
      return this.inFlight.get(key) as Promise<T>;
    }

    const promise = (async () => {
      try {
        const freshData = await fetcher();
        if (freshData !== undefined && freshData !== null) {
          this.set(key, freshData, ttlMs);
        }
        return freshData;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  private revalidateInBackground<T>(
    key: string,
    ttlMs: number,
    fetcher: () => Promise<T>,
    onBackgroundUpdate?: (data: T) => void
  ): void {
    if (this.inFlight.has(key)) return;

    const promise = (async () => {
      try {
        const fresh = await fetcher();
        if (fresh !== undefined && fresh !== null) {
          this.set(key, fresh, ttlMs);
          onBackgroundUpdate?.(fresh);
        }
      } catch (err) {
        // Silent background failure: user still sees stale cache
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
  }

  /**
   * Invalidate specific key or keys matching prefix
   */
  invalidate(prefix?: string): void {
    if (!prefix) {
      this.memoryCache.clear();
    } else {
      for (const k of Array.from(this.memoryCache.keys())) {
        if (k.startsWith(prefix)) {
          this.memoryCache.delete(k);
        }
      }
    }
    this.scheduleVaultSave();
  }

  /**
   * Explicitly purge all private user data on logout (security requirement)
   */
  async clearUserCache(userId?: string | null): Promise<void> {
    const prefix = userId ? `user:${userId}:` : 'user:';
    for (const k of Array.from(this.memoryCache.keys())) {
      if (k.startsWith(prefix)) {
        this.memoryCache.delete(k);
      }
    }
    this.scheduleVaultSave();
  }
}

export const persistentCache = new UnifiedCache();
