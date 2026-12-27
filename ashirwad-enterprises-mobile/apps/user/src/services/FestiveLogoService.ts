import * as FileSystem from 'expo-file-system';
import { API_BASE_URL, WEBSITE_BASE_URL, persistentCache } from '@ashirwad/api';
import defaultFestiveSchema from '../config/festive_logo_config.json';

export interface FestiveLogoEntry {
  festival_name: string;
  festival_date: string; // YYYY-MM-DD (IST)
  active_from: string;   // ISO with +05:30 (festival_date - 2 days)
  active_until: string;  // ISO with +05:30 (festival_date + 2 days)
  base_logo_locked: true;
  overlay_url: string;
  fallback_logo_url: string;
  priority: number;
  theme_preset?: 'new_year' | 'diwali' | 'holi' | 'chhath' | 'tricolor' | 'makar_sankranti' | 'default';
  badge_label?: string;
}

export interface FestiveLogoConfigPayload {
  schema_version?: string;
  timezone?: string;
  festivals: FestiveLogoEntry[];
}

export interface ResolvedFestiveLogoState {
  isActive: boolean;
  activeEntry: FestiveLogoEntry | null;
  localOverlayUri: string | null;
  remoteOverlayUrl: string | null;
  fallbackLogoUrl: string | null;
  baseLogoLocked: true;
  themePreset: FestiveLogoEntry['theme_preset'] | null;
  evaluatedAtIst: string;
  source: 'remote_cached' | 'remote_live' | 'bundled_schema' | 'default_logo';
}

const CACHE_KEY_CONFIG = 'festive_logo_remote_config_v1';
const CACHE_KEY_SERVER_OFFSET = 'festive_logo_server_offset_ms_v1';
const OVERLAY_CACHE_DIR = `${FileSystem.cacheDirectory || ''}festive_logos/`;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function parseIstDateMs(isoOrDate: string, endOfDayFallback = false): number {
  const trimmed = String(isoOrDate || '').trim();
  if (!trimmed) return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = endOfDayFallback ? 'T23:59:59+05:30' : 'T00:00:00+05:30';
    return Date.parse(`${trimmed}${suffix}`);
  }
  if (!/[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed}+05:30`);
  }
  return Date.parse(trimmed);
}

function formatNowIstIso(utcMs: number): string {
  const ist = new Date(utcMs + IST_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())}+05:30`;
}

function sanitizeFileName(input: string): string {
  const clean = input.replace(/[^a-zA-Z0-9._-]/g, '_');
  return clean.slice(-64) || `overlay_${Date.now()}.png`;
}

class FestiveLogoService {
  private currentState: ResolvedFestiveLogoState | null = null;
  private listeners = new Set<(state: ResolvedFestiveLogoState) => void>();
  private fetchPromise: Promise<ResolvedFestiveLogoState> | null = null;

  subscribe(listener: (state: ResolvedFestiveLogoState) => void): () => void {
    this.listeners.add(listener);
    if (this.currentState) {
      listener(this.currentState);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(state: ResolvedFestiveLogoState) {
    this.currentState = state;
    this.listeners.forEach((cb) => {
      try {
        cb(state);
      } catch (_) {}
    });
  }

  getActiveFestiveEntry(
    entries: FestiveLogoEntry[],
    serverAdjustedNowMs: number
  ): FestiveLogoEntry | null {
    const active = (entries || []).filter((entry) => {
      if (!entry?.festival_name || !entry?.active_from || !entry?.active_until) return false;
      const fromMs = parseIstDateMs(entry.active_from, false);
      const untilMs = parseIstDateMs(entry.active_until, true);
      if (isNaN(fromMs) || isNaN(untilMs)) return false;
      return serverAdjustedNowMs >= fromMs && serverAdjustedNowMs <= untilMs;
    });

    if (active.length === 0) return null;

    active.sort((a, b) => {
      const prioDiff = Number(b.priority || 0) - Number(a.priority || 0);
      if (prioDiff !== 0) return prioDiff;
      const aDiff = Math.abs(parseIstDateMs(a.festival_date) - serverAdjustedNowMs);
      const bDiff = Math.abs(parseIstDateMs(b.festival_date) - serverAdjustedNowMs);
      return aDiff - bDiff;
    });

    return {
      ...active[0],
      base_logo_locked: true,
    };
  }

  private async ensureOverlayCached(overlayUrl?: string | null): Promise<string | null> {
    if (!overlayUrl || !/^https?:\/\//i.test(overlayUrl) || !FileSystem.cacheDirectory) {
      return null;
    }

    try {
      const dirInfo = await FileSystem.getInfoAsync(OVERLAY_CACHE_DIR);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(OVERLAY_CACHE_DIR, { intermediates: true });
      }

      const extMatch = overlayUrl.split('?')[0].match(/\.(png|svg|webp|json)$/i);
      const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '.png';
      const localPath = `${OVERLAY_CACHE_DIR}${sanitizeFileName(overlayUrl)}${ext.endsWith(overlayUrl.slice(-4)) ? '' : ext}`;

      const existing = await FileSystem.getInfoAsync(localPath);
      if (existing.exists && Number((existing as any).size || 0) > 128) {
        return localPath;
      }

      const downloadRes = await FileSystem.downloadAsync(overlayUrl, localPath);
      if (downloadRes.status >= 200 && downloadRes.status < 300) {
        const downloadedInfo = await FileSystem.getInfoAsync(downloadRes.uri);
        if (downloadedInfo.exists && Number((downloadedInfo as any).size || 0) > 128) {
          return downloadRes.uri;
        }
      }
      // Clean up invalid / HTML 404 cached file so client safely falls back
      await FileSystem.deleteAsync(localPath, { idempotent: true }).catch(() => {});
      return null;
    } catch (_) {
      return null;
    }
  }

  private async fetchRemoteConfig(): Promise<{
    config: FestiveLogoConfigPayload | null;
    serverOffsetMs: number;
    fromRemote: boolean;
  }> {
    const urls = [
      `${API_BASE_URL}/api/settings/festive-logo`,
      `${WEBSITE_BASE_URL}/festive-logo-config.json`,
    ];

    for (const url of urls) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeout = controller ? setTimeout(() => controller.abort(), 5000) : null;
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          ...(controller ? { signal: controller.signal } : {}),
        });
        const dateHeader = res.headers.get('date');
        let offsetMs = 0;
        if (dateHeader) {
          const serverUtc = Date.parse(dateHeader);
          if (!isNaN(serverUtc)) {
            offsetMs = serverUtc - Date.now();
            persistentCache.set(CACHE_KEY_SERVER_OFFSET, offsetMs, 24 * 60 * 60 * 1000);
          }
        }
        if (res.ok) {
          const data = await res.json();
          const festivals = Array.isArray(data?.festivals)
            ? data.festivals
            : Array.isArray(data?.data?.festivals)
              ? data.data.festivals
              : null;
          if (festivals && festivals.length > 0) {
            const payload: FestiveLogoConfigPayload = {
              schema_version: data.schema_version || '1.0.0',
              timezone: data.timezone || 'Asia/Kolkata (+05:30)',
              festivals,
            };
            persistentCache.set(CACHE_KEY_CONFIG, payload, 12 * 60 * 60 * 1000);
            return { config: payload, serverOffsetMs: offsetMs, fromRemote: true };
          }
        }
      } catch (_) {
        // Try next endpoint or fallback
      } finally {
        if (timeout) clearTimeout(timeout);
      }
    }

    const cachedConfig = persistentCache.getSync<FestiveLogoConfigPayload>(CACHE_KEY_CONFIG);
    const cachedOffset = Number(persistentCache.getSync<number>(CACHE_KEY_SERVER_OFFSET) || 0);
    return {
      config: cachedConfig || (defaultFestiveSchema as FestiveLogoConfigPayload),
      serverOffsetMs: isNaN(cachedOffset) ? 0 : cachedOffset,
      fromRemote: false,
    };
  }

  getSnapshotSync(): ResolvedFestiveLogoState {
    if (this.currentState) return this.currentState;
    const cachedConfig =
      persistentCache.getSync<FestiveLogoConfigPayload>(CACHE_KEY_CONFIG) ||
      (defaultFestiveSchema as FestiveLogoConfigPayload);
    const cachedOffset = Number(persistentCache.getSync<number>(CACHE_KEY_SERVER_OFFSET) || 0);
    const nowUtcMs = Date.now() + (isNaN(cachedOffset) ? 0 : cachedOffset);
    const activeEntry = this.getActiveFestiveEntry(cachedConfig.festivals || [], nowUtcMs);

    return {
      isActive: Boolean(activeEntry),
      activeEntry,
      localOverlayUri: null,
      remoteOverlayUrl: activeEntry?.overlay_url || null,
      fallbackLogoUrl: activeEntry?.fallback_logo_url || null,
      baseLogoLocked: true,
      themePreset: activeEntry?.theme_preset || null,
      evaluatedAtIst: formatNowIstIso(nowUtcMs),
      source: activeEntry ? 'bundled_schema' : 'default_logo',
    };
  }

  async resolveActiveFestiveLogo(forceRefresh = false): Promise<ResolvedFestiveLogoState> {
    if (this.fetchPromise && !forceRefresh) {
      return this.fetchPromise;
    }

    this.fetchPromise = (async () => {
      try {
        const { config, serverOffsetMs, fromRemote } = await this.fetchRemoteConfig();
        const effectiveUtcMs = Date.now() + serverOffsetMs;
        const activeEntry = this.getActiveFestiveEntry(config?.festivals || [], effectiveUtcMs);

        if (!activeEntry) {
          const defaultState: ResolvedFestiveLogoState = {
            isActive: false,
            activeEntry: null,
            localOverlayUri: null,
            remoteOverlayUrl: null,
            fallbackLogoUrl: null,
            baseLogoLocked: true,
            themePreset: null,
            evaluatedAtIst: formatNowIstIso(effectiveUtcMs),
            source: 'default_logo',
          };
          this.emit(defaultState);
          return defaultState;
        }

        const localOverlayUri = await this.ensureOverlayCached(activeEntry.overlay_url);
        const resolved: ResolvedFestiveLogoState = {
          isActive: true,
          activeEntry,
          localOverlayUri,
          remoteOverlayUrl: activeEntry.overlay_url || null,
          fallbackLogoUrl: activeEntry.fallback_logo_url || null,
          baseLogoLocked: true,
          themePreset: activeEntry.theme_preset || 'default',
          evaluatedAtIst: formatNowIstIso(effectiveUtcMs),
          source: localOverlayUri ? 'remote_cached' : fromRemote ? 'remote_live' : 'bundled_schema',
        };
        this.emit(resolved);
        return resolved;
      } catch (_) {
        const safeFallback = this.getSnapshotSync();
        this.emit(safeFallback);
        return safeFallback;
      } finally {
        this.fetchPromise = null;
      }
    })();

    return this.fetchPromise;
  }
}

export const festiveLogoService = new FestiveLogoService();
