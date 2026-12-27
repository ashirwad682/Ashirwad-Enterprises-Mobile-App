/**
 * Live Location Service for Ashirwad User App
 * Mirrors website sessionTelemetry.js strict hardware GPS verification + reverse geocoding + continuous watch.
 * Uses safe Promise timeouts (no AbortController RedBox errors) and HTTPS endpoints compliant with iOS ATS.
 */

import { NativeModules } from 'react-native';

export interface LiveLocationResult {
  city: string;
  state: string;
  country: string;
  locality?: string;
  street?: string;
  postcode?: string;
  latitude: number;
  longitude: number;
  label: string;
  location_label: string;
  accuracy?: number;
  is_gps: boolean;
  source: 'gps' | 'network_ip' | 'depot_default';
  timestamp: number;
  detected_at: string;
}

export function extractCleanPincode(raw?: unknown): string {
  const str = String(raw || '').trim();
  if (!str) return '';
  const collapsed = str.replace(/(\d)\s+(?=\d)/g, '$1');
  const match = collapsed.match(/\b([1-9]\d{5})\b/);
  return match ? match[1] : '';
}

export interface StrictLocationResponse {
  ok: boolean;
  status: 'granted' | 'denied' | 'unavailable';
  canAskAgain: boolean;
  location?: LiveLocationResult;
  error?: string;
}

// Legacy reference constant retained for backward compatibility where explicit fallback is needed
export const ASHIRWAD_CENTRAL_DEPOT: LiveLocationResult = {
  city: 'Patna',
  state: 'Bihar',
  country: 'India',
  latitude: 25.5941,
  longitude: 85.1376,
  label: 'Patna, Bihar, India',
  location_label: 'Patna, Bihar, India',
  is_gps: false,
  source: 'depot_default',
  timestamp: Date.now(),
  detected_at: new Date().toISOString(),
};

let cachedLocation: LiveLocationResult | null = null;
const geocodeCache = new Map<
  string,
  {
    city: string;
    state: string;
    country: string;
    locality?: string;
    street?: string;
    postcode?: string;
    label: string;
  }
>();

export function clearCachedDeviceLocation(): void {
  cachedLocation = null;
}

export function getCachedDeviceLocation(): LiveLocationResult | null {
  return cachedLocation;
}

/**
 * Safe fetch helper using Promise.race timeouts (avoids RN AbortController RedBox errors).
 */
async function safeFetchJson<T = any>(url: string, timeoutMs = 3000): Promise<T | null> {
  try {
    let timeoutId: any;
    const timeoutPromise = new Promise<null>((resolve) => {
      timeoutId = setTimeout(() => resolve(null), timeoutMs);
    });

    const fetchPromise = fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AshirwadConnect/1.0',
      },
    })
      .then(async (res) => {
        if (res && res.ok) {
          try {
            return (await res.json()) as T;
          } catch (_) {
            return null;
          }
        }
        return null;
      })
      .catch(() => null);

    const result = await Promise.race([fetchPromise, timeoutPromise]);
    if (timeoutId) clearTimeout(timeoutId);
    return result;
  } catch (_) {
    return null;
  }
}

function raceWithTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    let done = false;
    const id = setTimeout(() => {
      if (!done) {
        done = true;
        resolve(null);
      }
    }, timeoutMs);

    promise
      .then((res) => {
        if (!done) {
          done = true;
          clearTimeout(id);
          resolve(res);
        }
      })
      .catch(() => {
        if (!done) {
          done = true;
          clearTimeout(id);
          resolve(null);
        }
      });
  });
}

/**
 * Checks if expo-location native module is registered in the current runtime.
 */
export const isExpoLocationAvailable = (): boolean => {
  try {
    const core = require('expo-modules-core');
    if (typeof core?.requireOptionalNativeModule === 'function') {
      if (core.requireOptionalNativeModule('ExpoLocation')) return true;
    }
    if (core?.NativeModulesProxy?.ExpoLocation) return true;
    if (NativeModules && (NativeModules.ExpoLocation || NativeModules.EXLocation)) return true;
    const Location = require('expo-location');
    if (Location && typeof Location.getForegroundPermissionsAsync === 'function') {
      return true;
    }
  } catch (_) {}
  return false;
};

/**
 * Inspect current foreground location permission without prompting.
 */
export async function getLocationPermissionState(): Promise<{
  status: 'granted' | 'denied' | 'undetermined' | 'unavailable';
  canAskAgain: boolean;
}> {
  if (!isExpoLocationAvailable()) {
    return { status: 'unavailable', canAskAgain: false };
  }
  try {
    const Location = require('expo-location');
    const perm = await Location.getForegroundPermissionsAsync();
    const canAskAgain = perm?.canAskAgain !== false;
    if (perm?.status === 'granted') return { status: 'granted', canAskAgain };
    if (perm?.status === 'denied') return { status: 'denied', canAskAgain };
    return { status: 'undetermined', canAskAgain };
  } catch (_) {
    return { status: 'unavailable', canAskAgain: false };
  }
}

/**
 * Format clean exact address label matching website reverseGeocodeCoordinates.
 */
function buildExactLabel(parts: {
  locality?: string;
  city?: string;
  state?: string;
  country?: string;
  latitude: number;
  longitude: number;
}): string {
  const uniqueParts: string[] = [];
  for (const raw of [parts.locality, parts.city, parts.state, parts.country]) {
    const val = (raw || '').trim();
    if (!val) continue;
    const lower = val.toLowerCase();
    if (!uniqueParts.some((p) => p.toLowerCase() === lower)) {
      uniqueParts.push(val);
    }
  }
  return uniqueParts.length > 0
    ? uniqueParts.join(', ')
    : `${Number(parts.latitude).toFixed(4)}°, ${Number(parts.longitude).toFixed(4)}°`;
}

/**
 * Reverse geocode latitude & longitude using BigDataCloud + native OS geocoder (Apple/Android) + Nominatim.
 * Always resolves a 6-digit Indian PIN code when available (many BigDataCloud India responses omit postcode).
 */
export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number
): Promise<{
  city: string;
  state: string;
  country: string;
  locality?: string;
  street?: string;
  postcode?: string;
  label: string;
} | null> {
  const cacheKey = `${Number(latitude).toFixed(4)},${Number(longitude).toFixed(4)}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached && extractCleanPincode(cached.postcode)) {
    return cached;
  }

  let city = '';
  let state = '';
  let country = 'India';
  let locality = '';
  let street = '';
  let postcode = '';

  const applyField = (target: string, candidate?: string | null) => {
    const clean = (candidate || '').trim();
    return target || clean;
  };

  // 1. Primary web reverse geocoder (BigDataCloud - matches website sessionTelemetry.js)
  try {
    const data = await safeFetchJson<any>(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
      2600
    );

    if (data && (data.city || data.locality || data.principalSubdivision)) {
      locality = applyField(locality, data.locality);
      city = applyField(city, data.city || data.locality || data.principalSubdivision);
      state = applyField(state, data.principalSubdivision);
      country = applyField(country, data.countryName || 'India');
      postcode = postcode || extractCleanPincode(data.postcode);
    }
  } catch (_) {}

  // 2. Native OS reverse geocoder (Apple CoreLocation / Android Geocoder)
  // Always run when postcode or street is still missing, because CoreLocation/Google Geocoder accurately supplies postalCode & street.
  if ((!postcode || !city || !state || !street) && isExpoLocationAvailable()) {
    try {
      const Location = require('expo-location');
      const nativePlaces = await raceWithTimeout<any[]>(
        Location.reverseGeocodeAsync({ latitude, longitude }),
        2600
      );
      const place = Array.isArray(nativePlaces) && nativePlaces[0] ? nativePlaces[0] : null;
      if (place) {
        locality = applyField(locality, place.district || place.subregion || place.name);
        city = applyField(city, place.city || place.subregion || place.district);
        state = applyField(state, place.region);
        country = applyField(country, place.country || 'India');
        postcode = postcode || extractCleanPincode(place.postalCode) || extractCleanPincode(place.name);
        const streetParts = [place.streetNumber, place.street, place.district]
          .map((p) => String(p || '').trim())
          .filter(Boolean);
        if (!street && streetParts.length > 0) {
          street = Array.from(new Set(streetParts)).join(', ');
        }
      }
    } catch (_) {}
  }

  // 3. Secondary fallback (Nominatim with addressdetails=1&zoom=18 for granular street + postcode)
  if (!postcode || !city || !state || !street) {
    try {
      const data2 = await safeFetchJson<any>(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
        2800
      );
      if (data2) {
        const addr = data2.address || {};
        locality = applyField(locality, addr.suburb || addr.neighbourhood || addr.road || addr.residential);
        city = applyField(
          city,
          addr.city || addr.town || addr.village || addr.state_district || addr.county
        );
        state = applyField(state, addr.state);
        country = applyField(country, addr.country || 'India');
        postcode =
          postcode ||
          extractCleanPincode(addr.postcode) ||
          extractCleanPincode(data2.display_name);
        if (!street) {
          const nomStreet = [addr.house_number, addr.road, addr.neighbourhood || addr.suburb]
            .map((p) => String(p || '').trim())
            .filter(Boolean);
          if (nomStreet.length > 0) {
            street = Array.from(new Set(nomStreet)).join(', ');
          }
        }
      }
    } catch (_) {}
  }

  const label = buildExactLabel({ locality, city, state, country, latitude, longitude });
  const finalResult = {
    city: city || 'Unavailable',
    state: state || 'Unavailable',
    country: country || 'India',
    locality: locality || undefined,
    street: street || locality || undefined,
    postcode: postcode || '',
    label,
  };

  if (city || state || postcode) {
    geocodeCache.set(cacheKey, finalResult);
  }
  return finalResult;
}

/**
 * Resolve fresh hardware GPS fix once permission is granted.
 */
async function readFreshHardwareGpsPosition(): Promise<LiveLocationResult | null> {
  if (!isExpoLocationAvailable()) return null;
  const Location = require('expo-location');

  let position = await raceWithTimeout<any>(
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    }),
    7500
  );

  // If high-accuracy lock timed out indoors, try balanced accuracy before last known recent (<30s)
  if (!position?.coords?.latitude) {
    position = await raceWithTimeout<any>(
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }),
      4500
    );
  }

  if (!position?.coords?.latitude) {
    position = await raceWithTimeout<any>(
      Location.getLastKnownPositionAsync({
        maxAge: 30000,
        requiredAccuracy: 150,
      }),
      2000
    );
  }

  if (!position?.coords?.latitude || !position?.coords?.longitude) {
    return null;
  }

  const lat = Number(position.coords.latitude.toFixed(6));
  const lon = Number(position.coords.longitude.toFixed(6));
  const accuracy = position.coords.accuracy != null ? Math.round(position.coords.accuracy) : undefined;
  const geo = await reverseGeocodeCoordinates(lat, lon);
  const label = geo?.label || `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;

  const result: LiveLocationResult = {
    city: geo?.city || 'Unavailable',
    state: geo?.state || 'Unavailable',
    country: geo?.country || 'India',
    locality: geo?.locality,
    street: geo?.street,
    postcode: geo?.postcode,
    latitude: lat,
    longitude: lon,
    label,
    location_label: label,
    accuracy,
    is_gps: true,
    source: 'gps',
    timestamp: Date.now(),
    detected_at: new Date().toISOString(),
  };

  cachedLocation = result;
  return result;
}

/**
 * Strict Device Hardware GPS Location Request (Mirrors website requestDeviceGpsLocation(true)).
 * - Never returns fake hardcoded Patna fallback when permission is denied or hardware GPS fails.
 * - Clears cachedLocation immediately on permission denial.
 */
export async function requestStrictDeviceGpsLocation(
  promptIfNeeded = true
): Promise<StrictLocationResponse> {
  if (!isExpoLocationAvailable()) {
    clearCachedDeviceLocation();
    return {
      ok: false,
      status: 'unavailable',
      canAskAgain: false,
      error: 'Native location module is unavailable in this build.',
    };
  }

  try {
    const Location = require('expo-location');
    const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);
    if (!servicesEnabled) {
      clearCachedDeviceLocation();
      return {
        ok: false,
        status: 'denied',
        canAskAgain: true,
        error: 'Device Location Services (GPS) are turned off. Please enable Location Services in device Settings.',
      };
    }

    let perm = await Location.getForegroundPermissionsAsync();
    if (perm?.status !== 'granted' && promptIfNeeded && perm?.canAskAgain !== false) {
      perm = await Location.requestForegroundPermissionsAsync();
    }

    const canAskAgain = perm?.canAskAgain !== false;
    if (perm?.status !== 'granted') {
      clearCachedDeviceLocation();
      return {
        ok: false,
        status: 'denied',
        canAskAgain,
        error: canAskAgain
          ? 'Location permission is required. Please allow location access to verify your device and sign in.'
          : 'Location permission is blocked in device Settings. Please enable Location Access for Ashirwad Connect in Settings.',
      };
    }

    const loc = await readFreshHardwareGpsPosition();
    if (!loc || !loc.is_gps) {
      clearCachedDeviceLocation();
      return {
        ok: false,
        status: 'denied',
        canAskAgain: true,
        error: 'Accurate device GPS coordinates could not be acquired. Please check GPS signal and try again.',
      };
    }

    return {
      ok: true,
      status: 'granted',
      canAskAgain: true,
      location: loc,
    };
  } catch (err: any) {
    clearCachedDeviceLocation();
    return {
      ok: false,
      status: 'denied',
      canAskAgain: true,
      error: err?.message || 'Unable to verify device GPS location.',
    };
  }
}

/**
 * Watch live device GPS location continuously (mirrors website watchDeviceGpsLocation).
 * Invokes callback whenever position moves by > ~12 meters. Returns cleanup function.
 */
export function watchDeviceGpsLocation(
  onLocation: (loc: LiveLocationResult) => void,
  onPermissionDenied?: () => void
): () => void {
  if (!isExpoLocationAvailable()) {
    return () => {};
  }

  let subscription: { remove: () => void } | null = null;
  let cancelled = false;
  let lastLat: number | null = null;
  let lastLon: number | null = null;

  (async () => {
    try {
      const Location = require('expo-location');
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm?.status !== 'granted') {
        if (!cancelled) onPermissionDenied?.();
        return;
      }

      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 8000,
          distanceInterval: 15,
        },
        async (pos: any) => {
          if (cancelled || !pos?.coords?.latitude || !pos?.coords?.longitude) return;

          const lat = Number(pos.coords.latitude.toFixed(6));
          const lon = Number(pos.coords.longitude.toFixed(6));

          if (lastLat !== null && lastLon !== null) {
            if (Math.abs(lat - lastLat) < 0.0001 && Math.abs(lon - lastLon) < 0.0001) {
              return;
            }
          }
          lastLat = lat;
          lastLon = lon;

          const accuracy = pos.coords.accuracy != null ? Math.round(pos.coords.accuracy) : undefined;
          const geo = await reverseGeocodeCoordinates(lat, lon);
          const label = geo?.label || `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;

          const updated: LiveLocationResult = {
            city: geo?.city || 'Unavailable',
            state: geo?.state || 'Unavailable',
            country: geo?.country || 'India',
            locality: geo?.locality,
            street: geo?.street,
            postcode: geo?.postcode,
            latitude: lat,
            longitude: lon,
            label,
            location_label: label,
            accuracy,
            is_gps: true,
            source: 'gps',
            timestamp: Date.now(),
            detected_at: new Date().toISOString(),
          };
          cachedLocation = updated;
          if (!cancelled) onLocation(updated);
        }
      );

      if (cancelled) {
        sub?.remove?.();
      } else {
        subscription = sub;
      }
    } catch (_) {}
  })();

  return () => {
    cancelled = true;
    try {
      subscription?.remove?.();
    } catch (_) {}
  };
}

/**
 * Network/IP-based geolocation lookup using pure HTTPS endpoints (non-strict fallback helper).
 */
export async function fetchNetworkIpLocation(): Promise<LiveLocationResult | null> {
  try {
    const data = await safeFetchJson<any>('https://ipwho.is/', 2500);
    if (data && data.success) {
      const city = data.city || 'Unavailable';
      const state = data.region || 'Unavailable';
      const country = data.country || 'India';
      const lat = data.latitude != null ? Number(Number(data.latitude).toFixed(4)) : 25.5941;
      const lon = data.longitude != null ? Number(Number(data.longitude).toFixed(4)) : 85.1376;
      const label = buildExactLabel({ city, state, country, latitude: lat, longitude: lon });

      return {
        city,
        state,
        country,
        latitude: lat,
        longitude: lon,
        label,
        location_label: label,
        is_gps: false,
        source: 'network_ip',
        timestamp: Date.now(),
        detected_at: new Date().toISOString(),
      };
    }
  } catch (_) {}

  try {
    const bdcData = await safeFetchJson<any>('https://api.bigdatacloud.net/data/client-info', 2500);
    if (bdcData) {
      const city = bdcData.city || 'Unavailable';
      const state = bdcData.principalSubdivision || 'Unavailable';
      const country = bdcData.countryName || 'India';
      const lat = bdcData.latitude ? Number(Number(bdcData.latitude).toFixed(4)) : 25.5941;
      const lon = bdcData.longitude ? Number(Number(bdcData.longitude).toFixed(4)) : 85.1376;
      const label = buildExactLabel({ city, state, country, latitude: lat, longitude: lon });

      return {
        city,
        state,
        country,
        latitude: lat,
        longitude: lon,
        label,
        location_label: label,
        is_gps: false,
        source: 'network_ip',
        timestamp: Date.now(),
        detected_at: new Date().toISOString(),
      };
    }
  } catch (_) {}

  return null;
}

/**
 * Convenience resolver for non-gating screens (prefers real hardware GPS when permitted).
 */
export async function getLiveDeviceLocation(forceRefresh = false): Promise<LiveLocationResult> {
  if (!forceRefresh && cachedLocation && Date.now() - cachedLocation.timestamp < 30000) {
    return cachedLocation;
  }

  const strictRes = await requestStrictDeviceGpsLocation(true);
  if (strictRes.ok && strictRes.location) {
    return strictRes.location;
  }

  const ipResult = await fetchNetworkIpLocation();
  if (ipResult) {
    cachedLocation = ipResult;
    return ipResult;
  }

  cachedLocation = { ...ASHIRWAD_CENTRAL_DEPOT, timestamp: Date.now(), detected_at: new Date().toISOString() };
  return cachedLocation;
}
