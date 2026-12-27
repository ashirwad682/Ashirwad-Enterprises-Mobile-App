import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  sendAccountDeletionOtpEmail,
  sendAccountDeletionConfirmedEmail,
  normalizeDisplayIp,
} from '../lib/emailer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_OTP_ATTEMPTS = 5;
const attemptTracker = new Map();

function getHmacSecret() {
  return (
    process.env.ACCOUNT_DELETE_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.JWT_SECRET ||
    'ashirwad_account_delete_hmac_v1_secret'
  );
}

function hashOtp(otp, nonce) {
  return crypto
    .createHmac('sha256', getHmacSecret())
    .update(`${String(otp).trim()}:${nonce}`)
    .digest('hex');
}

function createChallengeToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getHmacSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyChallengeToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return null;
  }
  const [encoded, providedSig] = token.split('.');
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getHmacSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch (_) {
    return null;
  }
}

function maskEmailAddress(email = '') {
  const [local, domain] = String(email).split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(6, local.length - 2))}@${domain}`;
}

function isPrivateIp(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  return (
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    (ip.startsWith('172.') && parseInt(ip.split('.')[1] || '0', 10) >= 16 && parseInt(ip.split('.')[1] || '0', 10) <= 31)
  );
}

function extractClientIp(req) {
  let ip = '';
  if (req.headers['cf-connecting-ip']) {
    ip = String(req.headers['cf-connecting-ip']).trim();
  }
  if (!ip && req.headers['x-real-ip']) {
    ip = String(req.headers['x-real-ip']).trim();
  }
  if (!ip && req.headers['x-forwarded-for']) {
    const parts = String(req.headers['x-forwarded-for'])
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    ip = parts.find((p) => !isPrivateIp(p)) || parts[0] || '';
  }
  if (!ip && req.ip) ip = req.ip;
  if (!ip && req.socket?.remoteAddress) ip = req.socket.remoteAddress;
  if (ip && ip.startsWith('::ffff:')) ip = ip.replace('::ffff:', '');
  if (ip === '::1' || ip === 'localhost') ip = '127.0.0.1';
  return ip || '127.0.0.1';
}

async function resolveIpGeo(ip) {
  try {
    const targetUrl = isPrivateIp(ip)
      ? 'http://ip-api.com/json/?fields=status,country,regionName,city,lat,lon,timezone,isp,query'
      : `http://ip-api.com/json/${ip}?fields=status,country,regionName,city,lat,lon,timezone,isp,query`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(targetUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.status === 'success') return data;
  } catch (_) {}
  return null;
}

function formatSafeDateTime(timeZone = 'Asia/Kolkata') {
  const now = new Date();
  try {
    return now.toLocaleString('en-IN', {
      timeZone: timeZone || 'Asia/Kolkata',
      dateStyle: 'full',
      timeStyle: 'medium',
      hour12: true,
    });
  } catch (_) {
    // Mathematical IST (UTC+5:30) fallback
    const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
    return `${ist.toISOString().replace('T', ' ').slice(0, 19)} IST`;
  }
}

function formatDeviceDetails(req, deviceInfo = {}) {
  if (typeof deviceInfo === 'string' && deviceInfo.trim()) {
    return deviceInfo.trim();
  }
  const parts = [];
  const name = deviceInfo.deviceName || deviceInfo.device_name;
  const model = deviceInfo.deviceModel || deviceInfo.device_model;
  const os = deviceInfo.os || deviceInfo.operating_system;
  const osVer = deviceInfo.osVersion || deviceInfo.os_version;
  const appVer = deviceInfo.appVersion || deviceInfo.app_version;

  if (name && model && name !== model) {
    parts.push(`${name} (${model})`);
  } else if (name || model) {
    parts.push(name || model);
  }
  if (os) {
    parts.push(osVer ? `${os} ${osVer}` : os);
  }
  if (appVer) {
    parts.push(`Ashirwad Connect v${appVer}`);
  }
  if (parts.length > 0) return parts.join(' • ');
  return String(req.headers['user-agent'] || 'Ashirwad Connect Mobile App').slice(0, 120);
}

async function resolveAuthenticatedTargetUser(req, supabase, supabaseAdmin) {
  const authorization = String(req.headers.authorization || '');
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const bodyUserId = req.body?.userId ? String(req.body.userId).trim() : '';
  const bodyEmail = req.body?.email ? String(req.body.email).trim().toLowerCase() : '';

  let authUser = null;
  if (token && !token.startsWith('local_dev_token_') && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (!error && data?.user) authUser = data.user;
    } catch (_) {}
  }

  let dbUser = null;
  const lookupId = authUser?.id || (bodyUserId && !bodyUserId.startsWith('dev-') ? bodyUserId : '');
  const lookupEmail = (authUser?.email || bodyEmail || '').toLowerCase();

  if (supabase && lookupId) {
    const { data } = await supabase.from('users').select('*').eq('id', lookupId).maybeSingle();
    if (data) dbUser = data;
  }
  if (supabase && !dbUser && lookupEmail) {
    const { data } = await supabase.from('users').select('*').eq('email', lookupEmail).maybeSingle();
    if (data) dbUser = data;
  }

  // Fallback lookup in Supabase Auth Admin if DB row missing
  if (!authUser && supabaseAdmin && lookupId) {
    try {
      const { data } = await supabaseAdmin.auth.admin.getUserById(lookupId);
      if (data?.user) authUser = data.user;
    } catch (_) {}
  }

  const resolvedId = dbUser?.id || authUser?.id || bodyUserId;
  const resolvedEmail = (dbUser?.email || authUser?.email || lookupEmail || '').trim().toLowerCase();
  const rawName = dbUser?.full_name || authUser?.user_metadata?.full_name || resolvedEmail.split('@')[0] || 'Valued Partner';
  const cleanName = String(rawName).replace(/\[\s*PREMIUM(:\d+)?\s*\]/gi, '').trim() || 'Valued Partner';

  return {
    userId: resolvedId,
    email: resolvedEmail,
    userName: cleanName,
    profilePhotoPath: dbUser?.profile_photo_path || null,
    isDevAccount: String(resolvedId || '').startsWith('dev-') || resolvedEmail.endsWith('@ashirwad.local'),
    found: Boolean(dbUser || authUser || (String(resolvedId || '').startsWith('dev-') && resolvedEmail)),
  };
}

export default function createAccountDeletionRouter({ supabase, supabaseAdmin }) {
  const router = express.Router();

  // -------------------------------------------------------------
  // POST /api/user/account/delete/request-otp
  // Sends a 6-digit single-use OTP to the user's registered email
  // -------------------------------------------------------------
  router.post('/delete/request-otp', async (req, res) => {
    try {
      const target = await resolveAuthenticatedTargetUser(req, supabase, supabaseAdmin);
      if (!target.found || !target.email) {
        return res.status(404).json({
          success: false,
          error: 'Could not locate a registered email for this account.',
        });
      }

      const { deviceInfo, locationInfo, timezoneInfo } = req.body || {};
      const rawIp = extractClientIp(req);
      const clientIpInput = locationInfo?.ip_address || locationInfo?.ip;
      const effectiveIp = clientIpInput && !isPrivateIp(clientIpInput) ? clientIpInput : rawIp;
      const ipGeo = await resolveIpGeo(effectiveIp);

      const finalIp = normalizeDisplayIp(ipGeo?.query || effectiveIp);
      const timeRegion =
        timezoneInfo?.label ||
        timezoneInfo?.timezone ||
        ipGeo?.timezone ||
        'Asia/Kolkata (IST, UTC+5:30)';

      const locParts = [
        locationInfo?.city || ipGeo?.city,
        locationInfo?.state || ipGeo?.regionName,
        locationInfo?.country || ipGeo?.country,
      ].filter(Boolean);
      const locationDetails =
        locationInfo?.location_label ||
        (locParts.length > 0 ? locParts.join(', ') : 'India');

      const otp = String(crypto.randomInt(100000, 1000000));
      const nonce = crypto.randomBytes(12).toString('hex');
      const expiresAt = Date.now() + OTP_TTL_MS;

      const challengeToken = createChallengeToken({
        userId: target.userId,
        email: target.email,
        userName: target.userName,
        nonce,
        otpHash: hashOtp(otp, nonce),
        expiresAt,
      });

      const emailSent = await sendAccountDeletionOtpEmail(target.email, {
        otp,
        userName: target.userName,
        userEmail: target.email,
        expiresMinutes: 10,
        deviceDetails: formatDeviceDetails(req, deviceInfo),
        ipAddress: finalIp,
        locationDetails,
        timeRegion,
      });

      if (!emailSent) {
        return res.status(500).json({
          success: false,
          error: 'Unable to dispatch OTP email right now. Please try again in a moment.',
        });
      }

      const maskedEmail = maskEmailAddress(target.email);
      return res.json({
        success: true,
        message: `A 6-digit verification code has been sent to ${maskedEmail}.`,
        maskedEmail,
        expiresAt,
        challengeToken,
      });
    } catch (err) {
      console.error('[AccountDelete Request OTP] Error:', err);
      return res.status(500).json({
        success: false,
        error: err?.message || 'Failed to dispatch account deletion OTP.',
      });
    }
  });

  // -------------------------------------------------------------
  // POST /api/user/account/delete/confirm
  // Verifies OTP, permanently deletes account + auth credentials,
  // and dispatches final confirmation email with device, time, region, IP & location
  // -------------------------------------------------------------
  router.post('/delete/confirm', async (req, res) => {
    try {
      const { otp, challengeToken, deviceInfo, locationInfo, timezoneInfo } = req.body || {};
      const cleanOtp = String(otp || '').trim();

      if (!/^\d{6}$/.test(cleanOtp)) {
        return res.status(400).json({
          success: false,
          error: 'Please enter the 6-digit verification code sent to your email.',
        });
      }

      const challenge = verifyChallengeToken(challengeToken);
      if (!challenge) {
        return res.status(400).json({
          success: false,
          error: 'Invalid or tampered verification session. Please request a new OTP.',
        });
      }

      if (Date.now() > Number(challenge.expiresAt || 0)) {
        attemptTracker.delete(challenge.nonce);
        return res.status(400).json({
          success: false,
          error: 'Verification OTP has expired. Please request a new code.',
        });
      }

      const currentAttempts = attemptTracker.get(challenge.nonce) || 0;
      if (currentAttempts >= MAX_OTP_ATTEMPTS) {
        return res.status(429).json({
          success: false,
          error: 'Too many incorrect OTP attempts. Please request a new verification code.',
        });
      }

      const candidateHash = Buffer.from(hashOtp(cleanOtp, challenge.nonce), 'utf8');
      const expectedHash = Buffer.from(String(challenge.otpHash || ''), 'utf8');
      if (candidateHash.length !== expectedHash.length || !crypto.timingSafeEqual(candidateHash, expectedHash)) {
        const nextAttempts = currentAttempts + 1;
        attemptTracker.set(challenge.nonce, nextAttempts);
        const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
        return res.status(400).json({
          success: false,
          error:
            remaining > 0
              ? `Incorrect OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
              : 'Maximum incorrect attempts reached. Please request a new OTP.',
        });
      }

      attemptTracker.delete(challenge.nonce);

      const target = await resolveAuthenticatedTargetUser(req, supabase, supabaseAdmin);
      const userId = challenge.userId || target.userId;
      const userEmail = (challenge.email || target.email || '').trim().toLowerCase();
      const userName = challenge.userName || target.userName || 'Valued Partner';
      const isDevAccount =
        target.isDevAccount || String(userId || '').startsWith('dev-') || userEmail.endsWith('@ashirwad.local');

      // 1. Collect complete audit telemetry BEFORE deleting records
      const rawIp = extractClientIp(req);
      const clientIpInput = locationInfo?.ip_address || locationInfo?.ip;
      const effectiveIp = clientIpInput && !isPrivateIp(clientIpInput) ? clientIpInput : rawIp;
      const ipGeo = await resolveIpGeo(effectiveIp);

      const resolvedIp = normalizeDisplayIp(ipGeo?.query || effectiveIp);
      const tzName = timezoneInfo?.timezone || ipGeo?.timezone || 'Asia/Kolkata';
      const timeRegion =
        timezoneInfo?.label ||
        (tzName === 'Asia/Kolkata' ? 'Asia/Kolkata (IST, UTC+5:30)' : tzName);
      const deletionDateTime = formatSafeDateTime(tzName);
      const deviceDetails = formatDeviceDetails(req, deviceInfo);

      const locParts = [
        locationInfo?.city || ipGeo?.city,
        locationInfo?.state || ipGeo?.regionName,
        locationInfo?.country || ipGeo?.country,
      ].filter(Boolean);
      const coordLat = locationInfo?.latitude ?? ipGeo?.lat;
      const coordLon = locationInfo?.longitude ?? ipGeo?.lon;
      const baseLocation =
        locationInfo?.location_label ||
        (locParts.length > 0 ? locParts.join(', ') : 'India');
      const locationDetails =
        coordLat != null && coordLon != null
          ? `${baseLocation} (${Number(coordLat).toFixed(4)}°, ${Number(coordLon).toFixed(4)}°)`
          : baseLocation;

      // 2. Permanent Database + Storage + Auth Credential Deletion
      if (!isDevAccount && supabase && userId) {
        // 2a. Remove uploaded verification docs & profile photo from Storage
        try {
          if (target.profilePhotoPath) {
            await supabase.storage.from('user-profile-photos').remove([target.profilePhotoPath]);
          }
          const { data: docRows } = await supabase
            .from('user_verification_documents')
            .select('storage_path, file_path')
            .eq('user_id', userId);
          const docPaths = [...new Set((docRows || []).flatMap((r) => [r?.storage_path, r?.file_path]).filter(Boolean))];
          if (docPaths.length > 0) {
            await supabase.storage.from('user-verification-documents').remove(docPaths);
          }
        } catch (storageErr) {
          console.warn('[AccountDelete] Storage cleanup warn:', storageErr?.message || storageErr);
        }

        // 2b. Clean up dependent user tables so no orphaned data or FK constraint blocks deletion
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
            await supabase.from(table).delete().eq('user_id', userId);
          } catch (_) {}
        }

        // 2c. Delete user row from public.users
        let { error: userDelErr } = await supabase.from('users').delete().eq('id', userId);
        if (userDelErr && userDelErr.code === '23503') {
          // Detach historical financial/order references if FK prevents deleting users row
          for (const fkTable of ['orders', 'payment_refunds', 'refunds']) {
            try {
              await supabase.from(fkTable).update({ user_id: null }).eq('user_id', userId);
            } catch (_) {}
          }
          const retry = await supabase.from('users').delete().eq('id', userId);
          userDelErr = retry.error;
        }
        if (userDelErr) {
          console.warn('[AccountDelete] public.users delete warn:', userDelErr.message);
        }

        if (userEmail) {
          try {
            await supabase.from('users').delete().eq('email', userEmail);
          } catch (_) {}
        }

        // 2d. Delete Auth user in Supabase Auth (permanently invalidates login credentials)
        if (supabaseAdmin) {
          try {
            const { error: authDelErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
            if (authDelErr) {
              console.warn('[AccountDelete] auth.admin.deleteUser by ID warn:', authDelErr.message);
            }
          } catch (authErr) {
            console.warn('[AccountDelete] auth delete exception:', authErr?.message || authErr);
          }

          // Ensure no matching email remains in auth.users either
          if (userEmail) {
            try {
              const listResp = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
              const matchingAuthUsers = (listResp?.data?.users || []).filter(
                (u) => String(u.email || '').trim().toLowerCase() === userEmail
              );
              for (const authRow of matchingAuthUsers) {
                await supabaseAdmin.auth.admin.deleteUser(authRow.id).catch(() => {});
              }
            } catch (_) {}
          }
        }
      }

      // 3. Clean up local session/history JSON stores if present
      try {
        const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
        const dataDir = isVercel ? path.join('/tmp', 'data') : path.join(__dirname, '..', 'data');
        for (const fname of ['user_sessions.json', 'user_login_history.json', 'user_settings.json']) {
          const fpath = path.join(dataDir, fname);
          if (fs.existsSync(fpath)) {
            const parsed = JSON.parse(fs.readFileSync(fpath, 'utf8') || '{}');
            let changed = false;
            if (parsed[userId]) {
              delete parsed[userId];
              changed = true;
            }
            if (userEmail && parsed[userEmail]) {
              delete parsed[userEmail];
              changed = true;
            }
            if (changed) {
              fs.writeFileSync(fpath, JSON.stringify(parsed, null, 2), 'utf8');
            }
          }
        }
      } catch (_) {}

      const deletionId = `DEL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const accountUid = userId
        ? `PEP-USR-${String(userId).replace(/-/g, '').slice(0, 8).toUpperCase()}`
        : 'N/A';

      // 4. Send Final Account Deletion Confirmation Email with thankful message & telemetry
      const emailSent = await sendAccountDeletionConfirmedEmail(userEmail, {
        userName,
        userEmail,
        accountUid,
        deletionId,
        deletionDateTime,
        timeRegion,
        deviceDetails,
        ipAddress: resolvedIp,
        locationDetails,
      });

      return res.json({
        success: true,
        message: 'Your account and login credentials have been permanently deleted.',
        deletionId,
        emailSent,
        audit: {
          userName,
          userEmail,
          accountUid,
          deletionId,
          deletionDateTime,
          timeRegion,
          deviceDetails,
          ipAddress: resolvedIp,
          locationDetails,
        },
      });
    } catch (err) {
      console.error('[AccountDelete Confirm] Error:', err);
      return res.status(500).json({
        success: false,
        error: err?.message || 'Failed to delete account permanently.',
      });
    }
  });

  return router;
}
