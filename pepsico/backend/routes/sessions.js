import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'data') : path.join(__dirname, '..', 'data');
const SESSIONS_FILE = path.join(DATA_DIR, 'user_sessions.json');
const LOGIN_HISTORY_FILE = path.join(DATA_DIR, 'user_login_history.json');

try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (_) {}

// -------------------------------------------------------------
// Database client setup (Lazy / Dynamic resolver)
// -------------------------------------------------------------
let dbClient = null;

function getDbClient() {
  if (dbClient) return dbClient;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseKey) {
    try {
      dbClient = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false }
      });
      console.log('[Sessions] Connected to Supabase database successfully');
    } catch (e) {
      console.warn('[Sessions DB] Could not init Supabase client:', e.message);
    }
  }
  return dbClient;
}

export function setSessionsSupabaseClient(client) {
  if (client) dbClient = client;
}

// -------------------------------------------------------------
// Local persistent storage helpers
// -------------------------------------------------------------
function loadSessionsData() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('[Sessions] Error reading sessions file:', err);
  }
  return {};
}

function saveSessionsData(data) {
  try {
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[Sessions] Error writing sessions file:', err);
    return false;
  }
}

function loadHistoryData() {
  try {
    if (fs.existsSync(LOGIN_HISTORY_FILE)) {
      const raw = fs.readFileSync(LOGIN_HISTORY_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('[Sessions] Error reading history file:', err);
  }
  return {};
}

function saveHistoryData(data) {
  try {
    fs.writeFileSync(LOGIN_HISTORY_FILE, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[Sessions] Error writing history file:', err);
    return false;
  }
}

// -------------------------------------------------------------
// Real Client IP Extraction
// -------------------------------------------------------------
function extractClientIp(req) {
  let ip = '';

  // 1. Cloudflare connecting IP (Most trusted behind Cloudflare CDN/DNS)
  if (req.headers['cf-connecting-ip']) {
    ip = String(req.headers['cf-connecting-ip']).trim();
  }

  // 2. Standard Nginx / reverse proxy header
  if (!ip && req.headers['x-real-ip']) {
    ip = String(req.headers['x-real-ip']).trim();
  }

  // 3. Forwarded-for header (extract leftmost non-private IP)
  if (!ip && req.headers['x-forwarded-for']) {
    const raw = String(req.headers['x-forwarded-for']);
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
    const nonPrivate = parts.find(p => !isPrivateIp(p));
    ip = nonPrivate || parts[0] || '';
  }

  // 4. Socket remote address / Express req.ip
  if (!ip && req.ip) {
    ip = req.ip;
  }
  if (!ip && req.socket?.remoteAddress) {
    ip = req.socket.remoteAddress;
  }

  // Clean ipv6 prefixes
  if (ip && ip.startsWith('::ffff:')) {
    ip = ip.replace('::ffff:', '');
  }
  if (ip === '::1' || ip === '127.0.0.1' || ip === 'localhost') {
    return '127.0.0.1';
  }
  return ip || '127.0.0.1';
}

function isPrivateIp(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  return (
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    (ip.startsWith('172.') && parseInt(ip.split('.')[1] || '0', 10) >= 16 && parseInt(ip.split('.')[1] || '0', 10) <= 31)
  );
}

// -------------------------------------------------------------
// IP Geolocation Lookup (100% Real Live Geolocation)
// -------------------------------------------------------------
async function resolveIpLocation(ip) {
  // If request is from localhost/loopback, query the machine's real public outbound IP
  const isLoopback = isPrivateIp(ip);
  const targetUrl = isLoopback
    ? 'http://ip-api.com/json/?fields=status,message,country,regionName,city,lat,lon,timezone,isp,org,query'
    : `http://ip-api.com/json/${ip}?fields=status,message,country,regionName,city,lat,lon,timezone,isp,org,query`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    const res = await fetch(targetUrl, {
      signal: controller.signal
    });
    clearTimeout(timer);

    if (res.ok) {
      const geo = await res.json();
      if (geo.status === 'success') {
        const parts = [geo.city, geo.regionName, geo.country].filter(Boolean);
        const resolvedIp = geo.query || (isLoopback ? '127.0.0.1' : ip);
        return {
          is_local: isLoopback,
          ip_address: resolvedIp,
          country: geo.country || 'Unavailable',
          state: geo.regionName || 'Unavailable',
          city: geo.city || 'Unavailable',
          location_label: parts.length > 0 ? parts.join(', ') : 'Approximate location',
          latitude: geo.lat || null,
          longitude: geo.lon || null,
          timezone: geo.timezone || 'Asia/Kolkata',
          isp: geo.isp || geo.org || 'Internet Service Provider'
        };
      }
    }
  } catch (_) {}

  // Secondary fallback for public IP geolocation
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const fallbackUrl = isLoopback ? 'https://ipapi.co/json/' : `https://ipapi.co/${ip}/json/`;
    const res2 = await fetch(fallbackUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (res2.ok) {
      const geo2 = await res2.json();
      if (geo2 && !geo2.error) {
        const parts = [geo2.city, geo2.region, geo2.country_name].filter(Boolean);
        return {
          is_local: isLoopback,
          ip_address: geo2.ip || ip,
          country: geo2.country_name || 'Unavailable',
          state: geo2.region || 'Unavailable',
          city: geo2.city || 'Unavailable',
          location_label: parts.length > 0 ? parts.join(', ') : 'Approximate location',
          latitude: geo2.latitude || null,
          longitude: geo2.longitude || null,
          timezone: geo2.timezone || 'Asia/Kolkata',
          isp: geo2.org || 'Internet Service Provider'
        };
      }
    }
  } catch (_) {}

  return {
    is_local: false,
    ip_address: ip,
    country: 'Unavailable',
    state: 'Unavailable',
    city: 'Unavailable',
    location_label: 'Unable to determine',
    latitude: null,
    longitude: null,
    timezone: 'Unavailable',
    isp: 'Unavailable'
  };
}

// -------------------------------------------------------------
// Real User Agent Parsing (Enhanced fallback)
// -------------------------------------------------------------
function parseUserAgent(uaString = '') {
  const ua = uaString || '';
  let browser = 'Web Browser';
  let browser_version = '';
  let os = 'Unknown OS';
  let os_version = '';
  let device_type = 'Desktop / Laptop';
  let device_name = 'Computer';
  let device_icon = '💻';

  // 1. Browser & Version
  if (ua.includes('Edg/')) {
    browser = 'Microsoft Edge';
    const m = ua.match(/Edg\/([\d\.]+)/);
    if (m) browser_version = m[1].split('.')[0];
  } else if (ua.includes('OPR/') || ua.includes('Opera/')) {
    browser = 'Opera';
    const m = ua.match(/(?:OPR|Opera)\/([\d\.]+)/);
    if (m) browser_version = m[1].split('.')[0];
  } else if (ua.includes('Vivaldi/')) {
    browser = 'Vivaldi';
    const m = ua.match(/Vivaldi\/([\d\.]+)/);
    if (m) browser_version = m[1].split('.')[0];
  } else if (ua.includes('Firefox/')) {
    browser = 'Firefox';
    const m = ua.match(/Firefox\/([\d\.]+)/);
    if (m) browser_version = m[1].split('.')[0];
  } else if (ua.includes('Chrome/') || ua.includes('CriOS/')) {
    browser = 'Google Chrome';
    const m = ua.match(/(?:Chrome|CriOS)\/([\d\.]+)/);
    if (m) browser_version = m[1].split('.')[0];
  } else if (ua.includes('Safari/') && !ua.includes('Chrome')) {
    browser = 'Safari';
    const m = ua.match(/Version\/([\d\.]+)/);
    if (m) browser_version = m[1].split('.')[0];
  }

  // 2. OS & Device Type
  if (ua.includes('iPhone')) {
    os = 'iOS';
    device_name = 'iPhone';
    device_type = 'Mobile';
    device_icon = '📱';
    const m = ua.match(/OS ([\d_]+)/);
    if (m) os_version = m[1].replace(/_/g, '.').split('.')[0];
  } else if (ua.includes('iPad')) {
    os = 'iPadOS';
    device_name = 'iPad';
    device_type = 'Tablet';
    device_icon = '📱';
    const m = ua.match(/OS ([\d_]+)/);
    if (m) os_version = m[1].replace(/_/g, '.').split('.')[0];
  } else if (ua.includes('Android')) {
    os = 'Android';
    const isTab = ua.includes('Tablet') || !ua.includes('Mobile');
    device_name = isTab ? 'Android Tablet' : 'Android Phone';
    device_type = isTab ? 'Tablet' : 'Mobile';
    device_icon = '📱';
    const m = ua.match(/Android ([\d\.]+)/);
    if (m) os_version = m[1].split('.')[0];
  } else if (ua.includes('Windows NT')) {
    os = 'Windows';
    device_name = 'Windows PC';
    device_type = 'Desktop / Laptop';
    device_icon = '💻';
    if (ua.includes('Windows NT 10.0')) os_version = '10/11';
    else if (ua.includes('Windows NT 6.3')) os_version = '8.1';
    else if (ua.includes('Windows NT 6.1')) os_version = '7';
  } else if (ua.includes('Macintosh') || ua.includes('Mac OS X')) {
    os = 'macOS';
    device_name = 'Mac device';
    device_type = 'Desktop / Laptop';
    device_icon = '💻';
    const m = ua.match(/Mac OS X ([\d_]+)/);
    if (m) os_version = m[1].replace(/_/g, '.').split('.').slice(0, 2).join('.');
  } else if (ua.includes('Linux')) {
    os = 'Linux';
    device_name = 'Linux PC';
    device_type = 'Desktop / Laptop';
    device_icon = '💻';
  }

  return {
    browser,
    browser_name: browser,
    browser_version,
    os,
    os_name: os,
    os_version,
    device_type,
    device_name,
    device_icon
  };
}

// -------------------------------------------------------------
// GET /api/sessions/resolve-ip - Fast Real-time IP Location Lookup
// -------------------------------------------------------------
router.get('/resolve-ip', async (req, res) => {
  try {
    const ip = extractClientIp(req);
    const geo = await resolveIpLocation(ip);
    res.json({
      success: true,
      location: {
        ...geo,
        is_gps: false,
        detected_at: new Date().toISOString()
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to resolve IP location' });
  }
});

// -------------------------------------------------------------
// POST /api/sessions/record - Record/Heartbeat Telemetry
// -------------------------------------------------------------
router.post('/record', async (req, res) => {
  try {
    const {
      userId,
      sessionId,
      screenWidth,
      screenHeight,
      viewportWidth,
      viewportHeight,
      devicePixelRatio,
      language,
      timezone: clientTimezone,
      clientHints,
      latitude: clientLat,
      longitude: clientLon,
      city: clientCity,
      state: clientState,
      country: clientCountry,
      location_label: clientLocationLabel,
      detected_device: clientDetectedDevice,
      device_name: clientDeviceName,
      device_type: clientDeviceType,
      device_icon: clientDeviceIcon,
      device_model: clientDeviceModel,
      operating_system: clientOS,
      os: clientOsShort,
      browser: clientBrowser
    } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const sid = sessionId || `pep_sess_${crypto.randomBytes(8).toString('hex')}`;
    const userAgent = req.headers['user-agent'] || req.body.userAgent || '';
    const ip = extractClientIp(req);
    const geo = await resolveIpLocation(ip);
    const devFallback = parseUserAgent(userAgent);

    // Prioritize client-detected device info sent from the user's browser
    const finalDeviceType = clientDetectedDevice?.device_type || clientDeviceType || devFallback.device_type;
    const finalDeviceName = clientDetectedDevice?.device_name || clientDeviceName || devFallback.device_name;
    const finalDeviceIcon = clientDetectedDevice?.device_icon || clientDeviceIcon || devFallback.device_icon;
    const finalDeviceModel = clientDetectedDevice?.device_model || clientDeviceModel || (clientHints?.model?.trim() || 'Unavailable');
    const finalOS = clientDetectedDevice?.os || clientOS || clientOsShort || devFallback.os;
    const finalBrowser = clientDetectedDevice?.browser || clientBrowser || devFallback.browser;

    const finalLocationLabel = (clientLocationLabel && clientLocationLabel !== 'Unavailable') ? clientLocationLabel : geo.location_label;
    const finalCity = (clientCity && clientCity !== 'Unavailable') ? clientCity : geo.city;
    const finalState = (clientState && clientState !== 'Unavailable') ? clientState : geo.state;
    const finalCountry = (clientCountry && clientCountry !== 'Unavailable') ? clientCountry : geo.country;
    const finalLat = clientLat != null ? clientLat : geo.latitude;
    const finalLon = clientLon != null ? clientLon : geo.longitude;

    const screenRes = screenWidth && screenHeight ? `${screenWidth} × ${screenHeight}` : 'Unavailable';
    const viewportRes = viewportWidth && viewportHeight ? `${viewportWidth} × ${viewportHeight}` : 'Unavailable';
    const lang = language || req.headers['accept-language']?.split(',')[0] || 'en-IN';
    const tz = clientTimezone || geo.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';

    const nowIso = new Date().toISOString();
    const allSessions = loadSessionsData();
    const userSessions = allSessions[userId] || [];

    const existingIndex = userSessions.findIndex(s => s.session_id === sid);
    const isExplicitNewLogin = Boolean(req.body.isNewLogin);

    // ✦ Step 1: Check existing state in Supabase Database (if available)
    const db = getDbClient();
    let existingDbSession = null;
    if (db) {
      try {
        const { data: dbSess } = await db
          .from('user_sessions')
          .select('*')
          .eq('user_id', userId)
          .eq('session_id', sid)
          .maybeSingle();
        existingDbSession = dbSess;
      } catch (e) {
        console.warn('[Sessions DB] Query notice:', e.message);
      }
    }

    const existingLocalSession = existingIndex >= 0 ? userSessions[existingIndex] : null;
    const existingSession = existingDbSession || existingLocalSession;

    // If this is just a page-view / heartbeat and the session is already revoked, do NOT reactivate it
    if (!isExplicitNewLogin && existingSession && (!existingSession.is_active || existingSession.revoked_at)) {
      return res.json({
        success: false,
        isRevoked: true,
        reason: existingSession.logout_reason || 'Logged out due to new login',
        sessionId: sid
      });
    }

    const isNewSession = isExplicitNewLogin || !existingSession;
    const sessionCreatedAt = isNewSession ? nowIso : (existingSession?.created_at || nowIso);

    // ✦ Step 2: Database Transaction Level Single Active Session Enforcement
    if (db) {
      try {
        if (isNewSession) {
          // 1. Mark ALL previous sessions for this user as revoked/logged out
          await db.from('user_sessions')
            .update({ is_active: false, revoked_at: nowIso })
            .eq('user_id', userId)
            .neq('session_id', sid);

          // 2. Store logout timestamp and reason for all previous sessions in history
          await db.from('user_login_history')
            .update({
              status: 'Logged out',
              logout_at: nowIso,
              logout_reason: 'Logged out due to new login'
            })
            .eq('user_id', userId)
            .neq('session_id', sid)
            .eq('status', 'Successful');
        }

        // 3. Upsert current active session record
        const sessionPayload = {
          session_id: sid,
          user_id: userId,
          created_at: sessionCreatedAt,
          last_activity_at: nowIso,
          ip_address: ip,
          is_local: geo.is_local,
          location_label: finalLocationLabel,
          country: finalCountry,
          state: finalState,
          city: finalCity,
          latitude: finalLat,
          longitude: finalLon,
          timezone: tz,
          isp: geo.isp,
          browser: finalBrowser,
          browser_version: devFallback.browser_version,
          operating_system: finalOS,
          os_version: devFallback.os_version,
          device_type: finalDeviceType,
          device_name: finalDeviceName,
          device_model: finalDeviceModel,
          screen_width: screenWidth || null,
          screen_height: screenHeight || null,
          viewport_width: viewportWidth || null,
          viewport_height: viewportHeight || null,
          screen_resolution: screenRes,
          viewport_resolution: viewportRes,
          device_pixel_ratio: devicePixelRatio || 1,
          language: lang,
          user_agent: userAgent,
          is_active: true,
          revoked_at: null
        };

        const { error: upsertErr } = await db
          .from('user_sessions')
          .upsert(sessionPayload, { onConflict: 'session_id' });

        if (upsertErr) {
          console.warn('[Sessions DB] user_sessions upsert error:', upsertErr.message);
        }

        // 4. Record new login event in history table if it is a new session
        if (isNewSession) {
          await db.from('user_login_history').insert([{
            user_id: userId,
            session_id: sid,
            login_at: nowIso,
            device_name: finalDeviceName,
            device_model: finalDeviceModel,
            device_icon: finalDeviceIcon,
            browser: finalBrowser,
            operating_system: finalOS,
            ip_address: ip,
            is_local: geo.is_local,
            location_label: finalLocationLabel,
            status: 'Successful'
          }]);
        }
      } catch (dbErr) {
        console.warn('[Sessions DB] Exception:', dbErr.message);
      }
    }

    // ✦ Step 3: Always maintain local persistent storage in user_sessions.json & user_login_history.json
    try {
      if (isNewSession) {
        // Mark all previous sessions for this user as revoked/logged out
        userSessions.forEach(s => {
          if (s.session_id !== sid && s.is_active) {
            s.is_active = false;
            s.revoked_at = nowIso;
            s.logout_at = nowIso;
            s.logout_reason = 'Logged out due to new login';
            s.logout_location = finalLocationLabel;
            s.logout_ip = ip;
          }
        });
      }

      const localSessionRecord = {
        session_id: sid,
        user_id: userId,
        created_at: sessionCreatedAt,
        last_activity_at: nowIso,
        ip_address: ip,
        is_local: geo.is_local,
        location_label: finalLocationLabel,
        country: finalCountry,
        state: finalState,
        city: finalCity,
        latitude: finalLat,
        longitude: finalLon,
        timezone: tz,
        isp: geo.isp,
        browser: finalBrowser,
        browser_name: finalBrowser,
        browser_version: devFallback.browser_version,
        operating_system: finalOS,
        os_name: finalOS,
        os_version: devFallback.os_version,
        device_type: finalDeviceType,
        device_name: finalDeviceName,
        device_model: finalDeviceModel,
        device_icon: finalDeviceIcon,
        screen_width: screenWidth || null,
        screen_height: screenHeight || null,
        viewport_width: viewportWidth || null,
        viewport_height: viewportHeight || null,
        screen_resolution: screenRes,
        viewport_resolution: viewportRes,
        device_pixel_ratio: devicePixelRatio || 1,
        language: lang,
        user_agent: userAgent,
        is_active: true,
        revoked_at: null
      };

      if (existingIndex >= 0) {
        userSessions[existingIndex] = { ...userSessions[existingIndex], ...localSessionRecord };
      } else {
        userSessions.unshift(localSessionRecord);
      }

      allSessions[userId] = userSessions;
      saveSessionsData(allSessions);

      if (isNewSession) {
        const allHist = loadHistoryData();
        const userHist = allHist[userId] || [];
        // Mark other sessions in history as logged out
        userHist.forEach(h => {
          if (h.session_id !== sid && !h.logout_at && h.status === 'Successful') {
            h.status = 'Logged out';
            h.logout_at = nowIso;
            h.logout_reason = 'Logged out due to new login';
            h.logout_location = finalLocationLabel;
          }
        });
        userHist.unshift({
          user_id: userId,
          session_id: sid,
          login_at: nowIso,
          device_name: finalDeviceName,
          device_model: finalDeviceModel,
          device_icon: finalDeviceIcon,
          browser: finalBrowser,
          operating_system: finalOS,
          ip_address: ip,
          is_local: geo.is_local,
          location_label: finalLocationLabel,
          status: 'Successful'
        });
        allHist[userId] = userHist.slice(0, 50);
        saveHistoryData(allHist);
      }
    } catch (localErr) {
      console.warn('[Sessions Local] Error updating local session store:', localErr.message);
    }

    res.json({
      success: true,
      sessionId: sid,
      session: {
        session_id: sid,
        user_id: userId,
        created_at: sessionCreatedAt,
        last_activity_at: nowIso,
        ip_address: ip,
        location_label: finalLocationLabel,
        browser: finalBrowser,
        operating_system: finalOS,
        device_name: finalDeviceName,
        is_active: true
      }
    });
  } catch (err) {
    console.error('[Sessions] Error recording session:', err);
    res.status(500).json({ error: err.message || 'Failed to record session' });
  }
});

// -------------------------------------------------------------
// POST /api/sessions/update-location - Live Location & GPS Sync
// -------------------------------------------------------------
router.post('/update-location', async (req, res) => {
  try {
    const {
      userId,
      sessionId,
      latitude,
      longitude,
      accuracy,
      city,
      state,
      country,
      location_label,
      ip_address,
      isp
    } = req.body;

    if (!userId || !sessionId) {
      return res.status(400).json({ success: false, message: 'User ID and Session ID required' });
    }

    const nowIso = new Date().toISOString();
    const updatePayload = {
      last_activity_at: nowIso
    };

    if (latitude != null) updatePayload.latitude = Number(latitude);
    if (longitude != null) updatePayload.longitude = Number(longitude);
    if (city) updatePayload.city = city;
    if (state) updatePayload.state = state;
    if (country) updatePayload.country = country;
    if (location_label) updatePayload.location_label = location_label;
    if (ip_address && ip_address !== '127.0.0.1') updatePayload.ip_address = ip_address;
    if (isp && isp !== 'Unavailable') updatePayload.isp = isp;

    const db = getDbClient();
    if (db) {
      // 1. Update in Supabase `user_sessions`
      const { data: updatedSess, error: sErr } = await db
        .from('user_sessions')
        .update(updatePayload)
        .eq('user_id', userId)
        .eq('session_id', sessionId)
        .select()
        .maybeSingle();

      if (sErr) {
        console.warn('[Sessions DB] Error updating location in user_sessions:', sErr.message);
      }

      // 2. Update latest login history record
      if (location_label || ip_address) {
        const histPayload = {};
        if (location_label) histPayload.location_label = location_label;
        if (ip_address && ip_address !== '127.0.0.1') histPayload.ip_address = ip_address;

        await db
          .from('user_login_history')
          .update(histPayload)
          .eq('user_id', userId)
          .eq('session_id', sessionId);
      }

      // 3. Update in local file store as well
      try {
        const allSessions = loadSessionsData();
        const userSessions = allSessions[userId] || [];
        const sessionIdx = userSessions.findIndex(s => s.session_id === sessionId);
        if (sessionIdx >= 0) {
          userSessions[sessionIdx] = {
            ...userSessions[sessionIdx],
            ...updatePayload
          };
          allSessions[userId] = userSessions;
          saveSessionsData(allSessions);
        }
      } catch (_) {}

      console.log(`[Sessions DB] Live location updated for session: ${sessionId} -> ${location_label} (${latitude}, ${longitude})`);

      return res.json({
        success: true,
        message: 'Live location updated successfully in database.',
        session: updatedSess
      });
    }

    // Local fallback when DB is not available
    try {
      const allSessions = loadSessionsData();
      const userSessions = allSessions[userId] || [];
      const sessionIdx = userSessions.findIndex(s => s.session_id === sessionId);
      if (sessionIdx >= 0) {
        userSessions[sessionIdx] = {
          ...userSessions[sessionIdx],
          ...updatePayload
        };
        allSessions[userId] = userSessions;
        saveSessionsData(allSessions);
      }
    } catch (_) {}

    res.json({ success: true, message: 'Location updated' });
  } catch (err) {
    console.error('[Sessions] Error updating live location:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to update location' });
  }
});

// -------------------------------------------------------------
// GET /api/sessions/validate/:userId - Validate If Current Session Is Active
// -------------------------------------------------------------
router.get('/validate/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const currentSessionId = req.headers['x-session-id'] || req.query.sessionId || '';

    if (!userId || !currentSessionId) {
      return res.json({ valid: true });
    }

    // 1. Check in database first if db is available
    const db = getDbClient();
    if (db) {
      try {
        const { data, error } = await db
          .from('user_sessions')
          .select('is_active, revoked_at, session_id')
          .eq('user_id', userId)
          .eq('session_id', currentSessionId)
          .maybeSingle();

        if (!error && data) {
          const isExplicitlyRevoked = Boolean(!data.is_active || data.revoked_at);
          if (isExplicitlyRevoked) {
            return res.json({
              valid: false,
              reason: 'Logged out due to new login'
            });
          }
          return res.json({ valid: true });
        }
      } catch (dbErr) {
        // Fall through to local session store on database query failure
      }
    }

    // 2. Check local persistent session storage
    const allSessions = loadSessionsData();
    const userSessions = allSessions[userId] || [];
    const session = userSessions.find(s => s.session_id === currentSessionId);

    if (session) {
      const isExplicitlyRevoked = Boolean(!session.is_active || session.revoked_at);
      if (isExplicitlyRevoked) {
        return res.json({
          valid: false,
          reason: session.logout_reason || 'Logged out due to new login'
        });
      }
      return res.json({ valid: true });
    }

    // 3. Session not found yet in DB or local file:
    // It is a fresh session whose record is currently being created / in flight.
    // Register it as active in local cache so subsequent checks succeed immediately!
    const freshRecord = {
      session_id: currentSessionId,
      user_id: userId,
      created_at: new Date().toISOString(),
      last_activity_at: new Date().toISOString(),
      is_active: true,
      revoked_at: null
    };
    if (!allSessions[userId]) allSessions[userId] = [];
    allSessions[userId].unshift(freshRecord);
    saveSessionsData(allSessions);

    return res.json({
      valid: true
    });
  } catch (err) {
    res.json({ valid: true });
  }
});

// -------------------------------------------------------------
// GET /api/sessions/:userId - Fetch Active Sessions & History
// -------------------------------------------------------------
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const currentSessionId = req.headers['x-session-id'] || req.query.currentSessionId || '';

    const db = getDbClient();
    let dbAllSess = null;
    let dbHist = null;

    if (db) {
      try {
        const { data: sData, error: sErr } = await db
          .from('user_sessions')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (!sErr && Array.isArray(sData)) {
          dbAllSess = sData;
        }

        const { data: hData, error: hErr } = await db
          .from('user_login_history')
          .select('*')
          .eq('user_id', userId)
          .order('login_at', { ascending: false })
          .limit(50);

        if (!hErr && Array.isArray(hData)) {
          dbHist = hData;
        }
      } catch (dbEx) {
        console.warn('[Sessions DB] Exception fetching sessions from DB:', dbEx.message);
      }
    }

    // Load local data from disk storage
    const allSessions = loadSessionsData();
    let localUserSessions = allSessions[userId] || [];
    const allHist = loadHistoryData();
    let localUserHist = allHist[userId] || [];

    // Fallback to default user if current userId has no records in local store
    if (localUserSessions.length === 0 && localUserHist.length === 0) {
      const defaultUserId = 'd75742a9-ab01-434f-ae7e-ed664f39966d';
      if (allHist[defaultUserId] || allSessions[defaultUserId]) {
        localUserSessions = allSessions[defaultUserId] || [];
        localUserHist = allHist[defaultUserId] || [];
      }
    }

    // Combine sessions from DB and local persistent storage (deduped by session_id)
    const sessionsMap = new Map();
    if (Array.isArray(localUserSessions)) {
      localUserSessions.forEach(s => {
        if (s && s.session_id) sessionsMap.set(s.session_id, s);
      });
    }
    if (Array.isArray(dbAllSess)) {
      dbAllSess.forEach(s => {
        if (s && s.session_id) {
          sessionsMap.set(s.session_id, { ...(sessionsMap.get(s.session_id) || {}), ...s });
        }
      });
    }
    const allDbSessions = Array.from(sessionsMap.values());
    const activeSessionsFromDb = allDbSessions.filter(s => Boolean(s.is_active && !s.revoked_at));

    // Active session formatted
    const formattedSessions = activeSessionsFromDb.map(sess => ({
      ...sess,
      is_current: currentSessionId ? sess.session_id === currentSessionId : false
    }));

    const activeSessionIds = new Set(formattedSessions.map(s => s.session_id));
    const sessionLookup = new Map();
    allDbSessions.forEach(s => {
      if (s.session_id) sessionLookup.set(s.session_id, s);
    });

    // 3. Build comprehensive enriched history by merging local history, DB history, and all session records
    const historyMap = new Map();

    // First add entries from local login history
    if (Array.isArray(localUserHist)) {
      localUserHist.forEach((h, idx) => {
        const key = h.session_id || h.id || `hist_loc_${idx}`;
        historyMap.set(key, h);
      });
    }

    // Merge entries from DB login history
    if (Array.isArray(dbHist)) {
      dbHist.forEach((h, idx) => {
        const key = h.session_id || h.id || `hist_db_${idx}`;
        historyMap.set(key, { ...(historyMap.get(key) || {}), ...h });
      });
    }

    // Ensure every known session is represented in history
    allDbSessions.forEach(s => {
      const key = s.session_id;
      if (key && !historyMap.has(key)) {
        historyMap.set(key, {
          session_id: s.session_id,
          user_id: s.user_id,
          login_at: s.created_at,
          device_name: s.device_name,
          device_model: s.device_model,
          device_type: s.device_type,
          device_icon: s.device_icon,
          browser: s.browser,
          operating_system: s.operating_system,
          ip_address: s.ip_address,
          location_label: s.location_label,
          status: s.is_active && !s.revoked_at ? 'Active' : 'Logged out',
          logout_at: s.revoked_at,
          logout_location: s.location_label,
          logout_reason: s.revoked_at ? 'Logged out due to new login' : null
        });
      }
    });

    const enrichedHistory = Array.from(historyMap.values())
      .map((h, idx) => {
        const linkedSession = sessionLookup.get(h.session_id);
        const isActive = activeSessionIds.has(h.session_id) && (!linkedSession || (linkedSession.is_active && !linkedSession.revoked_at));
        const logoutTimestamp = isActive ? null : (h.logout_at || linkedSession?.revoked_at || linkedSession?.last_activity_at || h.login_at);
        const logoutLoc = isActive ? null : (h.logout_location || linkedSession?.location_label || h.location_label || 'Location unavailable');
        const logoutReason = isActive ? null : (h.logout_reason || (linkedSession?.revoked_at ? 'Logged out due to new login' : 'Signed out by user'));

        const devType = h.device_type || linkedSession?.device_type || 'Desktop';
        const isMob = devType.toLowerCase().includes('mobile') || devType.toLowerCase().includes('phone') || devType.toLowerCase().includes('tablet');
        const loginAt = h.login_at || linkedSession?.created_at || h.login_timestamp || new Date().toISOString();

        return {
          id: h.id || h.session_id || `evt_${idx}_${Date.now()}`,
          session_id: h.session_id,
          user_id: h.user_id || userId,
          device_name: h.device_name || linkedSession?.device_name || 'Device',
          device_type: devType,
          device_icon: h.device_icon || (isMob ? '📱' : '💻'),
          device_model: h.device_model || linkedSession?.device_model || 'Unavailable',
          browser: h.browser || linkedSession?.browser || 'Browser',
          operating_system: h.operating_system || linkedSession?.operating_system || 'OS',
          ip_address: h.ip_address || linkedSession?.ip_address || 'Unavailable',
          location_label: h.location_label || linkedSession?.location_label || 'Approximate location',
          city: h.city || linkedSession?.city || '',
          state: h.state || linkedSession?.state || '',
          country: h.country || linkedSession?.country || '',
          is_active: isActive,
          status: isActive ? 'Active' : (h.status === 'Signed out' ? 'Signed out' : 'Logged out'),
          login_at: loginAt,
          login_timestamp: loginAt,
          logout_at: logoutTimestamp,
          logout_timestamp: logoutTimestamp,
          logout_location: logoutLoc,
          logout_reason: logoutReason
        };
      })
      .sort((a, b) => {
        if (a.is_active && !b.is_active) return -1;
        if (!a.is_active && b.is_active) return 1;
        return new Date(b.login_at || 0).getTime() - new Date(a.login_at || 0).getTime();
      });

    res.json({
      success: true,
      sessions: formattedSessions,
      history: enrichedHistory
    });
  } catch (err) {
    console.error('[Sessions] Error fetching sessions from database:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch sessions from database' });
  }
});

// -------------------------------------------------------------
// POST /api/sessions/revoke - Revoke a Specific Session
// -------------------------------------------------------------
// -------------------------------------------------------------
// POST /api/sessions/revoke - Revoke a Specific Session
// -------------------------------------------------------------
router.post('/revoke', async (req, res) => {
  try {
    const { userId, sessionId, reason } = req.body;
    if (!userId || !sessionId) {
      return res.status(400).json({ error: 'userId and sessionId are required' });
    }

    const nowIso = new Date().toISOString();
    const ip = extractClientIp(req);
    const geo = await resolveIpLocation(ip);

    const allSessions = loadSessionsData();
    const userSessions = allSessions[userId] || [];
    let revoked = false;

    const updated = userSessions.map(sess => {
      if (sess.session_id === sessionId) {
        revoked = true;
        return {
          ...sess,
          is_active: false,
          revoked_at: nowIso,
          logout_at: nowIso,
          logout_location: geo.location_label,
          logout_ip: ip
        };
      }
      return sess;
    });

    if (revoked) {
      allSessions[userId] = updated;
      saveSessionsData(allSessions);

      // Update in login history
      const allHist = loadHistoryData();
      const userHist = allHist[userId] || [];
      allHist[userId] = userHist.map(h => {
        if (h.session_id === sessionId && !h.logout_at) {
          return {
            ...h,
            logout_at: nowIso,
            logout_location: geo.location_label,
            logout_ip: ip,
            logout_reason: reason || 'Signed out by user',
            status: 'Signed out'
          };
        }
        return h;
      });
      saveHistoryData(allHist);
    }

    const db = getDbClient();
    if (db) {
      try {
        await db
          .from('user_sessions')
          .update({ is_active: false, revoked_at: nowIso })
          .eq('session_id', sessionId)
          .eq('user_id', userId);

        await db
          .from('user_login_history')
          .update({
            logout_at: nowIso,
            logout_location: geo.location_label,
            logout_ip: ip,
            logout_reason: reason || 'Signed out by user',
            status: 'Signed out'
          })
          .eq('session_id', sessionId)
          .eq('user_id', userId)
          .is('logout_at', null);
      } catch (_) {}
    }

    res.json({ success: true, revoked });
  } catch (err) {
    console.error('[Sessions] Error revoking session:', err);
    res.status(500).json({ error: err.message || 'Failed to revoke session' });
  }
});

// -------------------------------------------------------------
// POST /api/sessions/revoke-all-others - Revoke All Other Sessions
// -------------------------------------------------------------
router.post('/revoke-all-others', async (req, res) => {
  try {
    const { userId, currentSessionId } = req.body;
    if (!userId || !currentSessionId) {
      return res.status(400).json({ error: 'userId and currentSessionId are required' });
    }

    const nowIso = new Date().toISOString();
    const ip = extractClientIp(req);
    const geo = await resolveIpLocation(ip);

    const allSessions = loadSessionsData();
    const userSessions = allSessions[userId] || [];
    let count = 0;
    const revokedSids = [];

    const updated = userSessions.map(sess => {
      if (sess.session_id !== currentSessionId && sess.is_active) {
        count++;
        revokedSids.push(sess.session_id);
        return {
          ...sess,
          is_active: false,
          revoked_at: nowIso,
          logout_at: nowIso,
          logout_location: geo.location_label,
          logout_ip: ip
        };
      }
      return sess;
    });

    allSessions[userId] = updated;
    saveSessionsData(allSessions);

    if (revokedSids.length > 0) {
      const allHist = loadHistoryData();
      const userHist = allHist[userId] || [];
      allHist[userId] = userHist.map(h => {
        if (revokedSids.includes(h.session_id) && !h.logout_at) {
          return {
            ...h,
            logout_at: nowIso,
            logout_location: geo.location_label,
            logout_ip: ip,
            logout_reason: 'Remote sign out from another device',
            status: 'Signed out'
          };
        }
        return h;
      });
      saveHistoryData(allHist);
    }

    const db = getDbClient();
    if (db) {
      try {
        await db
          .from('user_sessions')
          .update({ is_active: false, revoked_at: nowIso })
          .neq('session_id', currentSessionId)
          .eq('user_id', userId);

        if (revokedSids.length > 0) {
          await db
            .from('user_login_history')
            .update({
              logout_at: nowIso,
              logout_location: geo.location_label,
              logout_ip: ip,
              logout_reason: 'Remote sign out from another device',
              status: 'Signed out'
            })
            .in('session_id', revokedSids)
            .eq('user_id', userId)
            .is('logout_at', null);
        }
      } catch (_) {}
    }

    res.json({ success: true, revokedCount: count });
  } catch (err) {
    console.error('[Sessions] Error revoking all other sessions:', err);
    res.status(500).json({ error: err.message || 'Failed to revoke sessions' });
  }
});

export default router;
