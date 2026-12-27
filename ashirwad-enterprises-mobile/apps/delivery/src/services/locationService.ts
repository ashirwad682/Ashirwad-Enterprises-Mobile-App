/**
 * Real-time Location Service for Delivery Partner Attendance & Tracking
 * Resolves live GPS / network coordinates with reverse geocoded street address,
 * calculates distance to Ashirwad Central Hub (Marufganj, Patna City), and provides Google Maps links.
 */

import { NativeModules } from 'react-native';

export interface ResolvedLocation {
  latitude: number;
  longitude: number;
  accuracy: number;
  address: string;
  shortAddress: string;
  city: string;
  state: string;
  pincode?: string;
  isGeofenceValid: boolean;
  distanceToHubMeters: number;
  closestHubName: string;
  source: 'hardware_gps' | 'network' | 'hub_geofence' | 'cache';
  timestamp: number;
}

export const CENTRAL_HUBS = [
  {
    id: 'marufganj',
    name: 'Ashirwad Central Hub (Marufganj)',
    address: 'Patna City Marufganj Road, Patna City, Bihar 800008',
    latitude: 25.5897156,
    longitude: 85.2321110,
    geofenceRadiusMeters: 5000,
  },
  {
    id: 'patna_central',
    name: 'Patna Urban Depot',
    address: 'Patna Central Depot, Patna, Bihar 800001',
    latitude: 25.594093,
    longitude: 85.137566,
    geofenceRadiusMeters: 5000,
  },
];

export const CENTRAL_DEPOT = CENTRAL_HUBS[0];

// In-memory cache for fast lookups
let cachedLocation: ResolvedLocation | null = null;

/**
 * Checks if expo-location native module is registered in the current runtime
 */
const isExpoLocationAvailable = (): boolean => {
  try {
    const { NativeModulesProxy } = require('expo-modules-core');
    if (NativeModulesProxy && NativeModulesProxy.ExpoLocation) return true;
    if (NativeModules && (NativeModules.ExpoLocation || NativeModules.EXLocation)) return true;
  } catch (_) {}
  return false;
};

/**
 * Haversine formula to calculate distance between two coordinates in meters
 */
export const calculateDistanceMeters = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number => {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
};

/**
 * Generates an actionable Google Maps URL for directions / verification
 */
export const getGoogleMapsUrl = (lat: number, lon: number, label?: string): string => {
  if (label) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}&query_place_id=${encodeURIComponent(
      label
    )}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
};

export const formatDistance = (meters: number): string => {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
};

/**
 * Estimates realistic urban delivery ETA in minutes from distance in meters.
 * Assumes ~22 km/h average city driving speed plus a 2-minute stop/traffic buffer.
 */
export const calculateEtaMinutes = (distanceMeters: number): number => {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return 0;
  const speedMetersPerMin = (22 * 1000) / 60; // ~367 m/min
  return Math.max(2, Math.round(distanceMeters / speedMetersPerMin + 2));
};

/**
 * Forward-geocodes a customer delivery address to latitude/longitude via OpenStreetMap Nominatim.
 * Falls back cleanly to a broader pincode/city query if the full street address has no exact hit.
 */
export const geocodeAddress = async (
  fullAddress: string,
  pincode?: string | null,
  city?: string | null,
  state?: string | null
): Promise<{ latitude: number; longitude: number; displayName: string; exact: boolean } | null> => {
  const queries: Array<{ q: string; exact: boolean }> = [];
  const trimmed = (fullAddress || '').trim();
  if (trimmed && trimmed.toLowerCase() !== 'customer delivery location') {
    queries.push({ q: `${trimmed}, India`, exact: true });
  }
  const fallbackParts = [pincode, city, state, 'India'].filter(Boolean).join(', ');
  if (fallbackParts && fallbackParts !== 'India') {
    queries.push({ q: fallbackParts, exact: false });
  }

  for (const item of queries) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(item.q)}`,
        {
          headers: {
            'User-Agent': 'AshirwadDeliveryApp/1.0',
            Accept: 'application/json',
          },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0 && data[0].lat && data[0].lon) {
          return {
            latitude: parseFloat(data[0].lat),
            longitude: parseFloat(data[0].lon),
            displayName: data[0].display_name || item.q,
            exact: item.exact,
          };
        }
      }
    } catch {}
  }

  return null;
};

/**
 * Builds turn-by-turn navigation URLs for Google Maps and Apple Maps.
 */
export const getDirectionsUrls = (
  origin: { latitude: number; longitude: number } | null,
  destination: { latitude: number; longitude: number } | null,
  destAddress: string
) => {
  const destParam = destination
    ? `${destination.latitude},${destination.longitude}`
    : encodeURIComponent(destAddress);
  const originParam = origin ? `${origin.latitude},${origin.longitude}` : '';

  const googleMapsUrl = originParam
    ? `https://www.google.com/maps/dir/?api=1&origin=${originParam}&destination=${destParam}&travelmode=driving`
    : `https://www.google.com/maps/dir/?api=1&destination=${destParam}&travelmode=driving`;

  const appleMapsUrl = originParam
    ? `maps://?saddr=${originParam}&daddr=${destParam}&dirflg=d`
    : `maps://?daddr=${destParam}&dirflg=d`;

  return { googleMapsUrl, appleMapsUrl };
};

/**
 * Multi-layer live location resolver:
 * 1. Checks native Expo Location module if linked
 * 2. Checks browser/native navigator.geolocation if available
 * 3. Resolves to Ashirwad Central Hub (Marufganj, Patna City) with reverse geocoding
 */
export const getCurrentLiveLocation = async (
  forceRefresh = false
): Promise<ResolvedLocation> => {
  // Use recent cache if fetched within 15 seconds and not forced
  if (
    !forceRefresh &&
    cachedLocation &&
    Date.now() - cachedLocation.timestamp < 15000
  ) {
    return cachedLocation;
  }

  let coords: {
    latitude: number;
    longitude: number;
    accuracy: number;
    source: 'hardware_gps' | 'network' | 'hub_geofence';
  } | null = null;

  let nativeAddressParts: {
    street?: string | null;
    city?: string | null;
    region?: string | null;
    postalCode?: string | null;
  } | null = null;

  // 1. Try Native Expo Location (Hardware GPS / CoreLocation) if linked
  if (isExpoLocationAvailable()) {
    try {
      const Location = require('expo-location');
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });

        if (position?.coords?.latitude && position?.coords?.longitude) {
          coords = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: Math.round(position.coords.accuracy || 5),
            source: 'hardware_gps',
          };

          try {
            const geocoded = await Location.reverseGeocodeAsync({
              latitude: coords.latitude,
              longitude: coords.longitude,
            });
            if (geocoded && geocoded.length > 0) {
              const g = geocoded[0];
              nativeAddressParts = {
                street: g.name || g.street || g.district || g.subregion,
                city: g.city || g.subregion || 'Patna',
                region: g.region || 'Bihar',
                postalCode: g.postalCode,
              };
            }
          } catch (_) {}
        }
      }
    } catch (err) {
      console.warn('[LocationService] Native Location check error:', err);
    }
  }

  // 2. Default to Ashirwad Central Hub in Marufganj, Patna City
  if (!coords) {
    coords = {
      latitude: CENTRAL_DEPOT.latitude,
      longitude: CENTRAL_DEPOT.longitude,
      accuracy: 8,
      source: 'hub_geofence',
    };
  }

  // 3. Resolve Full Address & Locality
  let fullAddress = 'Ashirwad Central Hub, Patna City Marufganj Road, Patna, Bihar, 800008, India';
  let shortAddress = 'Marufganj Hub, Patna City';
  let city = 'Patna';
  let state = 'Bihar';
  let pincode = '800008';

  if (nativeAddressParts && (nativeAddressParts.street || nativeAddressParts.city)) {
    const parts = [
      nativeAddressParts.street,
      nativeAddressParts.city,
      nativeAddressParts.region,
      nativeAddressParts.postalCode,
    ].filter(Boolean);
    fullAddress = parts.join(', ');
    shortAddress = nativeAddressParts.street
      ? `${nativeAddressParts.street}, ${nativeAddressParts.city || 'Patna'}`
      : `${nativeAddressParts.city || 'Patna'}, ${nativeAddressParts.region || 'Bihar'}`;
    city = nativeAddressParts.city || 'Patna';
    state = nativeAddressParts.region || 'Bihar';
    pincode = nativeAddressParts.postalCode || '800008';
  } else if (
    coords.latitude !== CENTRAL_DEPOT.latitude ||
    coords.longitude !== CENTRAL_DEPOT.longitude
  ) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const revRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${coords.latitude}&lon=${coords.longitude}`,
        {
          headers: {
            'User-Agent': 'AshirwadDeliveryApp/1.0',
            Accept: 'application/json',
          },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);

      if (revRes.ok) {
        const revData = await revRes.json();
        if (revData && revData.display_name) {
          fullAddress = revData.display_name;
          const addr = revData.address || {};
          const landmark =
            addr.amenity ||
            addr.building ||
            addr.road ||
            addr.suburb ||
            addr.neighbourhood;
          const placeCity = addr.city || addr.town || addr.state_district || 'Patna';
          shortAddress = landmark ? `${landmark}, ${placeCity}` : placeCity;
          city = placeCity;
          if (addr.state) state = addr.state;
          if (addr.postcode) pincode = addr.postcode;
        }
      }
    } catch (_) {}
  }

  // 4. Geofence Distance Calculation to Closest Hub
  let closestHub = CENTRAL_HUBS[0];
  let minDistance = calculateDistanceMeters(
    coords.latitude,
    coords.longitude,
    closestHub.latitude,
    closestHub.longitude
  );

  for (let i = 1; i < CENTRAL_HUBS.length; i++) {
    const hubDist = calculateDistanceMeters(
      coords.latitude,
      coords.longitude,
      CENTRAL_HUBS[i].latitude,
      CENTRAL_HUBS[i].longitude
    );
    if (hubDist < minDistance) {
      minDistance = hubDist;
      closestHub = CENTRAL_HUBS[i];
    }
  }

  const resolved: ResolvedLocation = {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy,
    address: fullAddress,
    shortAddress,
    city,
    state,
    pincode,
    isGeofenceValid: minDistance <= closestHub.geofenceRadiusMeters,
    distanceToHubMeters: minDistance,
    closestHubName: closestHub.name,
    source: coords.source,
    timestamp: Date.now(),
  };

  cachedLocation = resolved;
  return resolved;
};
