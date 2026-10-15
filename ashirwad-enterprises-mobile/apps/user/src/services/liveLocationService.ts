/**
 * Live Location Service for Ashirwad User App
 * Multi-layer live geolocation resolver with GPS, reverse geocoding, and network IP fallback.
 * Uses safe Promise timeouts (no AbortController errors) and HTTPS endpoints compliant with iOS ATS.
 */

import { NativeModules, Platform } from 'react-native';

export interface LiveLocationResult {
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  label: string;
  accuracy?: number;
  source: 'gps' | 'network_ip' | 'depot_default';
  timestamp: number;
}

// Ashirwad Central Hub / Headquarters default fallback
export const ASHIRWAD_CENTRAL_DEPOT: LiveLocationResult = {
  city: 'Patna',
  state: 'Bihar',
  country: 'India',
  latitude: 25.5941,
  longitude: 85.1376,
  label: 'Patna, Bihar, India',
  source: 'depot_default',
  timestamp: Date.now(),
};

// In-memory cache for fast lookups
let cachedLocation: LiveLocationResult | null = null;
const geocodeCache = new Map<string, { city: string; state: string; country: string; label: string }>();

/**
 * Safe fetch helper that uses Promise.race for timeouts.
 * Completely avoids AbortController.abort() which triggers "Network request timed out" RedBox errors in React Native.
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

/**
 * Checks if expo-location native module is registered in the current runtime.
 */
export const isExpoLocationAvailable = (): boolean => {
  try {
    const { NativeModulesProxy } = require('expo-modules-core');
    if (NativeModulesProxy && NativeModulesProxy.ExpoLocation) return true;
    if (NativeModules && (NativeModules.ExpoLocation || NativeModules.EXLocation)) return true;
  } catch (_) {}
  return false;
};

/**
 * Reverse geocode latitude and longitude to obtain real city, state, country, and readable label.
 */
export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number
): Promise<{ city: string; state: string; country: string; label: string } | null> {
  const cacheKey = `${Number(latitude).toFixed(2)},${Number(longitude).toFixed(2)}`;
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey)!;
  }

  // 1. Primary fast reverse geocoder (BigDataCloud - HTTPS)
  try {
    const data = await safeFetchJson<any>(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
      2500
    );

    if (data) {
      const city = data.city || data.locality || data.principalSubdivision || '';
      const state = data.principalSubdivision || '';
      const country = data.countryName || 'India';
      const parts = [city, state, country].filter(Boolean);
      const label = parts.length > 0 ? parts.join(', ') : `${Number(latitude).toFixed(4)}°, ${Number(longitude).toFixed(4)}°`;

      const result = {
        city: city || 'Patna',
        state: state || 'Bihar',
        country: country || 'India',
        label,
      };
      geocodeCache.set(cacheKey, result);
      return result;
    }
  } catch (_) {}

  // 2. Secondary fallback (Nominatim - HTTPS)
  try {
    const data2 = await safeFetchJson<any>(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
      2500
    );

    if (data2) {
      const addr = data2.address || {};
      const city = addr.city || addr.town || addr.village || addr.county || '';
      const state = addr.state || '';
      const country = addr.country || 'India';
      const parts = [city, state, country].filter(Boolean);

      const result = {
        city: city || 'Patna',
        state: state || 'Bihar',
        country: country || 'India',
        label: parts.length > 0 ? parts.join(', ') : `${Number(latitude).toFixed(4)}°, ${Number(longitude).toFixed(4)}°`,
      };
      geocodeCache.set(cacheKey, result);
      return result;
    }
  } catch (_) {}

  return null;
}

/**
 * Fast network/IP-based geolocation lookup using pure HTTPS endpoints.
 */
export async function fetchNetworkIpLocation(): Promise<LiveLocationResult | null> {
  // 1. ipwho.is (Pure HTTPS, fast, accurate Indian ISP resolution)
  try {
    const data = await safeFetchJson<any>('https://ipwho.is/', 2500);

    if (data && data.success) {
      const city = data.city || 'Patna';
      const state = data.region || 'Bihar';
      const country = data.country || 'India';
      const lat = data.latitude != null ? Number(Number(data.latitude).toFixed(4)) : 25.5941;
      const lon = data.longitude != null ? Number(Number(data.longitude).toFixed(4)) : 85.1376;
      const parts = [city, state, country].filter(Boolean);

      return {
        city,
        state,
        country,
        latitude: lat,
        longitude: lon,
        label: parts.length > 0 ? parts.join(', ') : 'Patna, Bihar, India',
        source: 'network_ip',
        timestamp: Date.now(),
      };
    }
  } catch (_) {}

  // 2. BigDataCloud client-info (Pure HTTPS secondary fallback)
  try {
    const bdcData = await safeFetchJson<any>(
      'https://api.bigdatacloud.net/data/client-info',
      2500
    );
    if (bdcData) {
      const city = bdcData.city || 'Patna';
      const state = bdcData.principalSubdivision || 'Bihar';
      const country = bdcData.countryName || 'India';
      const lat = bdcData.latitude ? Number(Number(bdcData.latitude).toFixed(4)) : 25.5941;
      const lon = bdcData.longitude ? Number(Number(bdcData.longitude).toFixed(4)) : 85.1376;
      const parts = [city, state, country].filter(Boolean);

      return {
        city,
        state,
        country,
        latitude: lat,
        longitude: lon,
        label: parts.length > 0 ? parts.join(', ') : 'Patna, Bihar, India',
        source: 'network_ip',
        timestamp: Date.now(),
      };
    }
  } catch (_) {}

  return null;
}

/**
 * Request real device live location:
 * 1. Native GPS via expo-location if available and permitted
 * 2. Network IP Geolocation
 * 3. Ashirwad Central Hub depot default
 */
export async function getLiveDeviceLocation(forceRefresh = false): Promise<LiveLocationResult> {
  if (!forceRefresh && cachedLocation && Date.now() - cachedLocation.timestamp < 30000) {
    return cachedLocation;
  }

  // 1. Try Native Expo Location (Hardware GPS / CoreLocation) if module is linked
  if (isExpoLocationAvailable()) {
    try {
      const Location = require('expo-location');
      const { status } = await Location.requestForegroundPermissionsAsync().catch(() => ({ status: 'denied' }));
      if (status === 'granted') {
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }).catch(() => null);

        if (position?.coords?.latitude && position?.coords?.longitude) {
          const lat = Number(position.coords.latitude.toFixed(4));
          const lon = Number(position.coords.longitude.toFixed(4));
          const accuracy = Math.round(position.coords.accuracy || 10);

          // Reverse geocode coords to real locality
          const geo = await reverseGeocodeCoordinates(lat, lon);
          const city = geo?.city || 'Patna';
          const state = geo?.state || 'Bihar';
          const country = geo?.country || 'India';
          const label = geo?.label || `${city}, ${state}, ${country}`;

          const result: LiveLocationResult = {
            city,
            state,
            country,
            latitude: lat,
            longitude: lon,
            label,
            accuracy,
            source: 'gps',
            timestamp: Date.now(),
          };
          cachedLocation = result;
          return result;
        }
      }
    } catch (_) {}
  }

  // 2. Network IP Geolocation Fallback
  const ipResult = await fetchNetworkIpLocation();
  if (ipResult) {
    cachedLocation = ipResult;
    return ipResult;
  }

  // 3. Fallback to Ashirwad Central Hub (Patna, Bihar, India)
  cachedLocation = { ...ASHIRWAD_CENTRAL_DEPOT, timestamp: Date.now() };
  return cachedLocation;
}
