// Session telemetry & device detection client helper (100% Real data, no mockups)

function resolveApiBase() {
  if (typeof window === 'undefined') return '';
  const viteApiBase = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE || '').trim();
  if (viteApiBase && !viteApiBase.includes('localhost:5001')) {
    return viteApiBase.replace(/\/$/, '');
  }
  return '';
}

const API_BASE = resolveApiBase();
const SESSION_KEY = 'pep_session_id';
const GPS_CACHE_KEY = 'pep_gps_location';

/**
 * Gets or creates the persistent unique session ID for this browser tab/instance.
 */
export function getOrCreateSessionId() {
  if (typeof window === 'undefined') return '';
  let sid = localStorage.getItem(SESSION_KEY);
  if (!sid) {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      sid = `sess_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    } else {
      sid = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
    localStorage.setItem(SESSION_KEY, sid);
  }
  return sid;
}

/**
 * Bulletproof helper to safely parse JSON only when response Content-Type is application/json.
 * Prevents "SyntaxError: Unexpected token '<'" if proxy or HTML fallback is returned.
 */
async function parseJsonSafely(res) {
  if (!res || !res.ok) return null;
  const contentType = (res.headers && res.headers.get('content-type')) || '';
  if (!contentType.includes('application/json')) {
    return null;
  }
  try {
    return await res.json();
  } catch (_) {
    return null;
  }
}

// Cache for reverse geocoding to prevent rapid hammering during continuous location changes
const geocodeCache = new Map();

/**
 * Perform reverse geocoding on GPS coordinates (Lat/Lon) to obtain exact real location.
 * Cached by rounded coordinates (~1km radius) with strict 2.5s abort timeout.
 */
export async function reverseGeocodeCoordinates(latitude, longitude) {
  if (!latitude || !longitude) return null;

  const cacheKey = `${Number(latitude).toFixed(2)},${Number(longitude).toFixed(2)}`;
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  // 1. Primary fast reverse geocoder (BigDataCloud) with 2.5s timeout
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);

    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
      { signal: controller.signal }
    );
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      const city = data.city || data.locality || data.principalSubdivision || '';
      const state = data.principalSubdivision || '';
      const country = data.countryName || '';
      const parts = [city, state, country].filter(Boolean);
      const label = parts.length > 0 ? parts.join(', ') : `${Number(latitude).toFixed(4)}°, ${Number(longitude).toFixed(4)}°`;

      const result = {
        latitude,
        longitude,
        city: city || 'Unavailable',
        state: state || 'Unavailable',
        country: country || 'Unavailable',
        locality: data.locality || '',
        postcode: data.postcode || '',
        location_label: label
      };
      geocodeCache.set(cacheKey, result);
      return result;
    }
  } catch (_) {}

  // 2. Secondary fallback (Nominatim) with 2.5s timeout
  try {
    const controller2 = new AbortController();
    const timer2 = setTimeout(() => controller2.abort(), 2500);

    const res2 = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
      { headers: { 'Accept': 'application/json' }, signal: controller2.signal }
    );
    clearTimeout(timer2);

    if (res2.ok) {
      const data2 = await res2.json();
      const addr = data2.address || {};
      const city = addr.city || addr.town || addr.village || addr.county || '';
      const state = addr.state || '';
      const country = addr.country || '';
      const parts = [city, state, country].filter(Boolean);

      const result = {
        latitude,
        longitude,
        city: city || 'Unavailable',
        state: state || 'Unavailable',
        country: country || 'Unavailable',
        locality: addr.suburb || addr.neighbourhood || '',
        postcode: addr.postcode || '',
        location_label: parts.length > 0 ? parts.join(', ') : (data2.display_name || `${Number(latitude).toFixed(4)}°, ${Number(longitude).toFixed(4)}°`)
      };
      geocodeCache.set(cacheKey, result);
      return result;
    }
  } catch (_) {}

  const fallback = {
    latitude,
    longitude,
    city: 'Unavailable',
    state: 'Unavailable',
    country: 'Unavailable',
    location_label: `${Number(latitude).toFixed(4)}°, ${Number(longitude).toFixed(4)}°`
  };
  geocodeCache.set(cacheKey, fallback);
  return fallback;
}

/**
 * Fast network/IP-based geolocation fallback.
 * Queries backend endpoint or public IP geolocation service.
 */
export async function fetchIpLocationFallback() {
  // Try backend endpoint first
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${API_BASE}/api/sessions/resolve-ip`, { signal: controller.signal });
    clearTimeout(timer);
    const data = await parseJsonSafely(res);
    if (data?.location) {
      return {
        ...data.location,
        is_gps: false,
        is_network_fallback: true
      };
    }
  } catch (_) {}

  // Direct client IP lookup fallback
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('https://ipapi.co/json/', { signal: controller.signal });
    clearTimeout(timer);
    const geo = await parseJsonSafely(res);
    if (geo) {
      const parts = [geo.city, geo.region, geo.country_name].filter(Boolean);
      return {
        latitude: geo.latitude || null,
        longitude: geo.longitude || null,
        city: geo.city || 'Unavailable',
        state: geo.region || 'Unavailable',
        country: geo.country_name || 'Unavailable',
        location_label: parts.length > 0 ? parts.join(', ') : 'Network Verified Location',
        is_gps: false,
        is_network_fallback: true,
        detected_at: new Date().toISOString()
      };
    }
  } catch (_) {}

  return null;
}

/**
 * Request real device GPS location with high accuracy.
 * When `strict = true` (enforced during login authentication):
 * - Requires genuine device GPS hardware coordinates (`navigator.geolocation`).
 * - Never returns IP/network fallback.
 * - Forces `maximumAge: 0` to prevent stale/cached positions.
 * - Immediately rejects and clears cache if permission is denied, dismissed, or blocked.
 */
export function requestDeviceGpsLocation(strict = false) {
  return new Promise(async (resolve, reject) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      if (!strict) {
        const ipFallback = await fetchIpLocationFallback();
        if (ipFallback) return resolve(ipFallback);
      }
      return reject(new Error('Geolocation is not supported by your browser.'));
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const accuracy = Math.round(pos.coords.accuracy || 0);

          const geocoded = await reverseGeocodeCoordinates(lat, lon);
          const fullResult = {
            ...geocoded,
            accuracy,
            is_gps: true,
            detected_at: new Date().toISOString()
          };

          try {
            sessionStorage.setItem(GPS_CACHE_KEY, JSON.stringify(fullResult));
          } catch (_) {}

          resolve(fullResult);
        } catch (err) {
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 0),
            location_label: `${pos.coords.latitude.toFixed(4)}°, ${pos.coords.longitude.toFixed(4)}°`,
            is_gps: true,
            detected_at: new Date().toISOString()
          });
        }
      },
      async (err) => {
        // If not strict and timeout or position unavailable, attempt IP fallback
        if (!strict && (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE)) {
          try {
            const ipFallback = await fetchIpLocationFallback();
            if (ipFallback) {
              return resolve(ipFallback);
            }
          } catch (_) {}
        }

        // On permission denied or strict GPS mode, wipe any stale cache immediately
        if (err.code === err.PERMISSION_DENIED || strict) {
          try {
            sessionStorage.removeItem(GPS_CACHE_KEY);
          } catch (_) {}
        }

        let msg = 'Unable to retrieve your location.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = 'Location permission was denied. You must allow device location access in your browser to sign in.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'Accurate device GPS coordinates are currently unavailable. Please verify location services are enabled on your device.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Location request timed out. Please allow location access and try again.';
        }
        const customErr = new Error(msg);
        customErr.code = err.code;
        reject(customErr);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  });
}

/**
 * Watch live device GPS location continuously without freezing or locking the caller.
 * Invokes callback whenever position changes. Returns a cleanup function.
 */
export function watchDeviceGpsLocation(onLocation, onError) {
  if (typeof window === 'undefined' || !navigator.geolocation || !navigator.geolocation.watchPosition) {
    return () => {};
  }

  let lastLat = null;
  let lastLon = null;
  let isResolving = false;

  const watchId = navigator.geolocation.watchPosition(
    async (pos) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const accuracy = Math.round(pos.coords.accuracy || 0);

      // Skip micro-fluctuations (less than ~0.0001 deg ≈ 11 meters)
      if (lastLat !== null && lastLon !== null) {
        const deltaLat = Math.abs(lat - lastLat);
        const deltaLon = Math.abs(lon - lastLon);
        if (deltaLat < 0.0001 && deltaLon < 0.0001) return;
      }

      lastLat = lat;
      lastLon = lon;

      if (isResolving) return;
      isResolving = true;

      try {
        const geocoded = await reverseGeocodeCoordinates(lat, lon);
        const fullResult = {
          ...geocoded,
          accuracy,
          is_gps: true,
          detected_at: new Date().toISOString()
        };
        try {
          sessionStorage.setItem(GPS_CACHE_KEY, JSON.stringify(fullResult));
        } catch (_) {}

        if (typeof onLocation === 'function') {
          onLocation(fullResult);
        }
      } catch (err) {
        if (typeof onLocation === 'function') {
          onLocation({
            latitude: lat,
            longitude: lon,
            accuracy,
            location_label: `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`,
            is_gps: true
          });
        }
      } finally {
        isResolving = false;
      }
    },
    (err) => {
      if (typeof onError === 'function') onError(err);
    },
    {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 10000
    }
  );

  return () => {
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch (_) {}
  };
}

/**
 * Comprehensive client-side device detector.
 * Detects real device type (Mobile, Tablet, Desktop), OS, Browser, and Model directly on user's device.
 */
export function detectClientDevice() {
  if (typeof window === 'undefined') {
    return {
      device_type: 'Desktop',
      device_name: 'Computer',
      device_model: 'Unavailable',
      device_icon: '💻',
      os: 'Unknown OS',
      os_version: '',
      browser: 'Web Browser',
      browser_version: ''
    };
  }

  const ua = navigator.userAgent || '';
  const uad = navigator.userAgentData;
  const isTouch = (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const screenW = window.screen?.width || window.innerWidth || 1024;
  const screenH = window.screen?.height || window.innerHeight || 768;
  const minDim = Math.min(screenW, screenH);

  let browser = 'Web Browser';
  let browser_version = '';
  let os = 'Unknown OS';
  let os_version = '';
  let device_type = 'Desktop / Laptop';
  let device_name = 'Computer';
  let device_model = 'Unavailable';
  let device_icon = '💻';

  // 1. Browser Detection
  if (uad && Array.isArray(uad.brands) && uad.brands.length > 0) {
    const brandNames = uad.brands.map(b => b.brand);
    const chromeBrand = uad.brands.find(b => b.brand === 'Google Chrome' || b.brand === 'Chrome');
    const edgeBrand = uad.brands.find(b => b.brand.includes('Edge') || b.brand === 'Microsoft Edge');
    const operaBrand = uad.brands.find(b => b.brand.includes('Opera') || b.brand === 'OPR');
    const braveBrand = uad.brands.find(b => b.brand.includes('Brave'));
    const chromiumBrand = uad.brands.find(b => b.brand === 'Chromium');

    if (edgeBrand) {
      browser = 'Microsoft Edge';
      browser_version = edgeBrand.version;
    } else if (operaBrand) {
      browser = 'Opera';
      browser_version = operaBrand.version;
    } else if (braveBrand) {
      browser = 'Brave';
      browser_version = braveBrand.version;
    } else if (chromeBrand) {
      browser = 'Google Chrome';
      browser_version = chromeBrand.version;
    } else if (chromiumBrand) {
      // In standard Chrome on macOS/Windows, Chromium brand is present alongside Google Chrome or as default engine
      browser = 'Google Chrome';
      browser_version = chromiumBrand.version;
    } else {
      const validBrand = uad.brands.find(b => !b.brand.includes('Brand') && !b.brand.includes('Not')) || uad.brands[0];
      if (validBrand) {
        browser = validBrand.brand.replace('Google ', '');
        browser_version = validBrand.version;
      }
    }
  } else if (/Edg\/([\d\.]+)/.test(ua)) {
    browser = 'Microsoft Edge';
    browser_version = ua.match(/Edg\/([\d\.]+)/)[1].split('.')[0];
  } else if (/OPR\/([\d\.]+)|Opera\/([\d\.]+)/.test(ua)) {
    browser = 'Opera';
    const om = ua.match(/(?:Opera|OPR)\/([\d\.]+)/);
    if (om) browser_version = (om[1] || om[2]).split('.')[0];
  } else if (/Vivaldi\/([\d\.]+)/.test(ua)) {
    browser = 'Vivaldi';
    browser_version = ua.match(/Vivaldi\/([\d\.]+)/)[1].split('.')[0];
  } else if (/Firefox\/([\d\.]+)/.test(ua)) {
    browser = 'Firefox';
    browser_version = ua.match(/Firefox\/([\d\.]+)/)[1].split('.')[0];
  } else if (/Chrome\/([\d\.]+)/.test(ua)) {
    browser = 'Google Chrome';
    browser_version = ua.match(/Chrome\/([\d\.]+)/)[1].split('.')[0];
  } else if (/Safari\/([\d\.]+)/.test(ua) && !/Chrome/.test(ua)) {
    browser = 'Safari';
    const vm = ua.match(/Version\/([\d\.]+)/);
    if (vm) browser_version = vm[1].split('.')[0];
  }

  // 2. Client Hints Platform Check
  const platformHint = (uad?.platform || '').toLowerCase();
  const isMobileHint = Boolean(uad?.mobile);

  // 3. Mobile / Tablet / Desktop & OS Detection
  if (/Android/i.test(ua) || platformHint.includes('android')) {
    os = 'Android';
    const am = ua.match(/Android\s*([\d\.]+)/i);
    if (am) os_version = am[1].split('.')[0];

    // Distinguish Tablet vs Phone:
    const isTablet = !/Mobile/i.test(ua) || (isTouch && minDim >= 600 && minDim <= 1024 && screenW >= 768);
    if (isTablet) {
      device_type = 'Tablet';
      device_name = 'Android Tablet';
      device_icon = '📱';
    } else {
      device_type = 'Mobile';
      device_name = 'Android Phone';
      device_icon = '📱';
    }

    // Extract device model if provided (e.g. "SM-G998B", "Pixel 7")
    const modelMatch = ua.match(/;\s*([^;]+?)\s*Build\//i);
    if (modelMatch && modelMatch[1]) {
      const rawModel = modelMatch[1].trim();
      if (!rawModel.includes('Android') && rawModel.length < 35) {
        device_model = rawModel;
      }
    }
  } else if (/iPhone/i.test(ua)) {
    os = 'iOS';
    device_type = 'Mobile';
    device_name = 'iPhone';
    device_icon = '📱';
    const im = ua.match(/OS ([\d_]+)/);
    if (im) os_version = im[1].replace(/_/g, '.').split('.')[0];
  } else if (/iPad/i.test(ua) || (ua.includes('Macintosh') && isTouch && navigator.maxTouchPoints > 1)) {
    // iPadOS sends Macintosh UA in desktop mode, but has touch points!
    os = 'iPadOS';
    device_type = 'Tablet';
    device_name = 'iPad';
    device_icon = '📱';
    const ipm = ua.match(/OS ([\d_]+)/);
    if (ipm) os_version = ipm[1].replace(/_/g, '.').split('.')[0];
  } else if (/Windows NT/i.test(ua) || platformHint.includes('windows')) {
    os = 'Windows';
    device_type = 'Desktop / Laptop';
    device_name = 'Windows PC';
    device_icon = '💻';
    if (ua.includes('Windows NT 10.0')) os_version = '10/11';
    else if (ua.includes('Windows NT 6.3')) os_version = '8.1';
    else if (ua.includes('Windows NT 6.1')) os_version = '7';
  } else if (/Macintosh|Mac OS X/i.test(ua) || platformHint.includes('mac')) {
    os = 'macOS';
    device_type = 'Desktop / Laptop';
    device_name = 'Mac device';
    device_icon = '💻';
    const mm = ua.match(/Mac OS X ([\d_]+)/);
    if (mm) os_version = mm[1].replace(/_/g, '.').split('.').slice(0, 2).join('.');
  } else if (/Linux/i.test(ua) || platformHint.includes('linux')) {
    os = 'Linux';
    device_type = 'Desktop / Laptop';
    device_name = 'Linux PC';
    device_icon = '💻';
  }

  if (isMobileHint && device_type === 'Desktop / Laptop') {
    device_type = 'Mobile';
    device_icon = '📱';
    if (device_name === 'Computer' || device_name === 'Mac device') {
      device_name = 'Mobile Phone';
    }
  }

  return {
    device_type,
    device_name,
    device_model,
    device_icon,
    os,
    os_version,
    browser,
    browser_version
  };
}

/**
 * Gather real client browser, screen, and high-entropy device signals without spoofing.
 */
export async function collectClientTelemetry() {
  if (typeof window === 'undefined') return {};

  const detected = detectClientDevice();

  let clientHints = null;
  if (navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === 'function') {
    try {
      clientHints = await navigator.userAgentData.getHighEntropyValues([
        'model',
        'platform',
        'platformVersion',
        'formFactors',
        'brands',
        'mobile'
      ]);
      if (clientHints?.model && clientHints.model !== 'Unavailable') {
        detected.device_model = clientHints.model;
      }
    } catch {
      // User-Agent Client Hints not permitted or unavailable
    }
  }

  // Check if GPS was captured in session
  let cachedGps = null;
  try {
    const raw = sessionStorage.getItem(GPS_CACHE_KEY);
    if (raw) cachedGps = JSON.parse(raw);
  } catch (_) {}

  return {
    ...detected,
    detected_device: detected,
    userAgent: navigator.userAgent,
    screenWidth: window.screen?.width || null,
    screenHeight: window.screen?.height || null,
    viewportWidth: window.innerWidth || null,
    viewportHeight: window.innerHeight || null,
    devicePixelRatio: window.devicePixelRatio || 1,
    language: navigator.language || (navigator.languages && navigator.languages[0]) || 'en-IN',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
    clientHints: clientHints || null,
    gpsLocation: cachedGps || null
  };
}

/**
 * Generates a brand new session ID upon a fresh user login.
 */
export function createNewSessionId() {
  if (typeof window === 'undefined') return '';
  let sid;
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    sid = `sess_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  } else {
    sid = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
  localStorage.setItem(SESSION_KEY, sid);
  return sid;
}

/**
 * Record session login / heartbeat telemetry with backend.
 */
export async function recordSessionTelemetry(userId, customLocation = null, isNewLogin = false) {
  if (!userId) return null;
  const sid = isNewLogin ? createNewSessionId() : getOrCreateSessionId();
  const clientInfo = await collectClientTelemetry();

  let gps = customLocation || clientInfo.gpsLocation;
  if (!gps) {
    try {
      const raw = sessionStorage.getItem(GPS_CACHE_KEY);
      if (raw) gps = JSON.parse(raw);
    } catch (_) {}
  }

  const payload = {
    userId,
    sessionId: sid,
    isNewLogin: Boolean(isNewLogin),
    ...clientInfo,
    latitude: gps?.latitude || null,
    longitude: gps?.longitude || null,
    accuracy: gps?.accuracy || null,
    city: gps?.city || null,
    state: gps?.state || null,
    country: gps?.country || null,
    location_label: gps?.location_label || null
  };

  try {
    const res = await fetch(`${API_BASE}/api/sessions/record`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-session-id': sid
      },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      const data = await res.json();
      return data.session;
    } else {
      console.warn('[SessionTelemetry] Record failed with status:', res.status);
    }
  } catch (err) {
    console.warn('[SessionTelemetry] Failed to record session:', err);
  }
  return null;
}

/**
 * Fetch all active sessions & login history for the authenticated user.
 */
export async function fetchUserSessions(userId) {
  if (!userId) return { sessions: [], history: [] };
  const sid = getOrCreateSessionId();

  try {
    const res = await fetch(`${API_BASE}/api/sessions/${userId}?currentSessionId=${encodeURIComponent(sid)}`, {
      headers: {
        'x-session-id': sid
      }
    });
    const data = await parseJsonSafely(res);
    if (data) {
      return {
        sessions: Array.isArray(data.sessions) ? data.sessions : [],
        history: Array.isArray(data.history) ? data.history : []
      };
    }
  } catch (err) {
    console.warn('[SessionTelemetry] Failed to fetch sessions:', err);
  }
  return { sessions: [], history: [] };
}

/**
 * Revoke a specific session on backend.
 */
export async function revokeUserSession(userId, sessionId) {
  if (!userId || !sessionId) return false;
  try {
    const res = await fetch(`${API_BASE}/api/sessions/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, sessionId })
    });
    return res.ok;
  } catch (err) {
    console.warn('[SessionTelemetry] Failed to revoke session:', err);
    return false;
  }
}

/**
 * Revoke all other active sessions except current browser session.
 */
export async function revokeAllOtherUserSessions(userId) {
  if (!userId) return false;
  const currentSessionId = getOrCreateSessionId();
  try {
    const res = await fetch(`${API_BASE}/api/sessions/revoke-all-others`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, currentSessionId })
    });
    return res.ok;
  } catch (err) {
    console.warn('[SessionTelemetry] Failed to revoke other sessions:', err);
    return false;
  }
}

/**
 * Check if the current browser session is still valid and not revoked by another device.
 */
export async function validateUserSession(userId) {
  if (!userId) return { valid: true };
  const currentSessionId = getOrCreateSessionId();
  try {
    const res = await fetch(`${API_BASE}/api/sessions/validate/${userId}?sessionId=${encodeURIComponent(currentSessionId)}`, {
      headers: { 'x-session-id': currentSessionId }
    });
    const data = await parseJsonSafely(res);
    if (data) {
      return data;
    }
  } catch (err) {
    console.warn('[SessionTelemetry] Failed to validate session:', err);
  }
  return { valid: true };
}
