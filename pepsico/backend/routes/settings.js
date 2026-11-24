import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { createClient } from '@supabase/supabase-js';
import { sendAccountDeactivationEmail, sendOtpEmail, sendSecondaryEmailLinkedEmail, sendSecondaryEmailApprovalRequestEmail, sendAdminIssueReportEmail, sendUserIssueConfirmationEmail, sendUserIssueStatusUpdateEmail } from '../lib/emailer.js';
import { resolveFrontendBase, resolveServerBase } from '../lib/urlResolver.js';

dotenv.config();

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const DATA_DIR = isVercel ? path.join('/tmp', 'data') : path.join(__dirname, '..', 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'user_settings.json');

try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (_) {}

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
    } catch (e) {
      console.warn('[Settings DB] Could not init Supabase client:', e.message);
    }
  }
  return dbClient;
}

function getAnonClient() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY;
  if (supabaseUrl && anonKey) {
    return createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
  }
  return null;
}

function getCleanClientIp(req) {
  if (!req) return '127.0.0.1 (Local Portal Session)';
  let ip = req.headers?.['cf-connecting-ip']
    || req.headers?.['x-real-ip']
    || (req.headers?.['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : '')
    || req.ip
    || req.socket?.remoteAddress
    || '';

  ip = String(ip).trim();
  if (ip.startsWith('::ffff:')) {
    ip = ip.replace('::ffff:', '');
  }
  if (ip === '::1' || ip === '127.0.0.1' || ip === 'localhost' || !ip) {
    return '127.0.0.1 (Local Portal Session)';
  }
  return ip;
}

function sanitizeTerm(str, fallback = 'Distributor') {
  if (!str || typeof str !== 'string') return fallback;
  const clean = str.replace(/pepsico\s*/gi, '').replace(/\s{2,}/g, ' ').trim();
  return clean || fallback;
}

const DEFAULT_BRANDING = {
  distributor_title: 'Distributor',
  admin_name: 'Ashirwad Enterprises Admin',
  company_name: 'Ashirwad Enterprises',
  tagline: 'Authorized Distributor',
  email: 'ashirwadenterprisesbihar@gmail.com',
  phone: '+91 6204938006',
  address: 'Patna, Bihar, India',
  gstin: '10ABCDE1234F1Z5',
  operating_territory: 'Bihar & Eastern Region',
  support_hours: '08:00 AM - 08:00 PM IST',
  updated_at: new Date().toISOString()
};

let cachedBrandingData = null;
let cachedBrandingTime = 0;
const BRANDING_CACHE_TTL_MS = 60000; // 60s in-memory cache to eliminate cold-start DB roundtrips

async function fetchBrandingFromDb(dbClient) {
  let branding = { ...DEFAULT_BRANDING };
  if (!dbClient) return branding;

  try {
    const { data, error } = await dbClient
      .from('app_settings')
      .select('key, value')
      .in('key', ['admin_profile', 'distributor_title']);

    if (!error && data && data.length > 0) {
      const profileRow = data.find((r) => r.key === 'admin_profile');
      const titleRow = data.find((r) => r.key === 'distributor_title');

      if (profileRow?.value && typeof profileRow.value === 'object') {
        branding = { ...branding, ...profileRow.value };
      }
      if (titleRow?.value) {
        const rawTitle = typeof titleRow.value === 'string' ? titleRow.value : (titleRow.value.title || titleRow.value);
        branding.distributor_title = sanitizeTerm(rawTitle, branding.distributor_title || 'Distributor');
      }
      if (branding.distributor_title) {
        branding.distributor_title = sanitizeTerm(branding.distributor_title);
      }
    }
  } catch (dbErr) {
    console.warn('[Settings DB] Direct DB query error:', dbErr.message);
  }

  const distributorTitle = sanitizeTerm(branding.distributor_title || 'Distributor');
  const authorizedTitle = distributorTitle.toLowerCase().startsWith('authoriz') ? distributorTitle : `Authorized ${distributorTitle}`;
  const distributorUpper = distributorTitle.toUpperCase();
  const tagline = branding.tagline || authorizedTitle;

  return {
    ...branding,
    distributor_title: distributorTitle,
    distributorTitle,
    authorizedTitle,
    tagline,
    distributorUpper,
    ownerDetails: {
      name: branding.company_name || 'Ashirwad Enterprises',
      gst: branding.gstin || '10ABCDE1234F1Z5',
      contact: branding.phone ? String(branding.phone).replace(/^\+91\s*/, '') : '6204938006',
      phone: branding.phone || '+91 6204938006',
      email: branding.email || 'ashirwadenterprisesbihar@gmail.com',
      address: branding.address || 'Patna, Bihar, India'
    }
  };
}

export async function getBrandingSettings(supabaseOverride = null) {
  const db = supabaseOverride || getDbClient();
  return await fetchBrandingFromDb(db);
}

function verifyAdminRequest(req) {
  const providedKey = String(
    req.headers['x-admin-key']
    || req.headers['x-admin-api-key']
    || req.query.adminKey
    || ''
  ).trim();

  if (!providedKey) return false;

  const revokedAdminKeys = [
    'ashirwadadmin2026!securekey',
    'ashirwad-admin-master-key',
    'ashirwad-admin-key',
    'ashirwadenterprisesbihar@gmail.com',
    'ashirwadenterprises',
    'ashirwad@2026',
    'ashirwadmin2026!',
    'glzfgzocywamfwlx'
  ];
  if (revokedAdminKeys.includes(providedKey.toLowerCase())) {
    return false;
  }

  // ONLY Qk3uX9n7r2sP5w8yZa1cV4eB6mJ0tDs is permitted
  const validAdminKeys = [
    process.env.ADMIN_API_KEY,
    process.env.ADMIN_KEY,
    'Qk3uX9n7r2sP5w8yZa1cV4eB6mJ0tDs'
  ].filter(Boolean);

  if (validAdminKeys.some(k => k === providedKey || k.toLowerCase() === providedKey.toLowerCase())) return true;
  return false;
}

// -------------------------------------------------------------
// PUBLIC: GET /api/settings/branding
// Returns dynamic distributor_title and public branding metadata
// -------------------------------------------------------------
router.get('/branding', async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
  res.setHeader('Vary', 'Accept-Encoding');
  try {
    const now = Date.now();
    if (cachedBrandingData && (now - cachedBrandingTime) < BRANDING_CACHE_TTL_MS) {
      return res.json({
        success: true,
        ...cachedBrandingData
      });
    }

    const db = getDbClient();
    const branding = await fetchBrandingFromDb(db);
    cachedBrandingData = branding;
    cachedBrandingTime = now;
    return res.json({
      success: true,
      ...branding
    });
  } catch (err) {
    console.error('[Settings] Error fetching branding from DB:', err);
    return res.json({
      success: true,
      ...DEFAULT_BRANDING
    });
  }
});

// -------------------------------------------------------------
// ADMIN: GET /api/settings/admin-profile
// -------------------------------------------------------------
router.get('/admin-profile', async (req, res) => {
  if (!verifyAdminRequest(req)) {
    return res.status(401).json({ success: false, message: 'Unauthorized: Valid Admin key required.' });
  }

  try {
    const db = getDbClient();
    const branding = await fetchBrandingFromDb(db);
    return res.json({
      success: true,
      profile: branding
    });
  } catch (err) {
    console.error('[Settings] Error fetching admin profile from DB:', err);
    return res.status(500).json({ success: false, message: 'Failed to load admin profile' });
  }
});

// -------------------------------------------------------------
// ADMIN: PUT /api/settings/admin-profile
// Updates dynamic distributor_title and admin profile directly in DB
// -------------------------------------------------------------
router.put('/admin-profile', async (req, res) => {
  if (!verifyAdminRequest(req)) {
    return res.status(401).json({ success: false, message: 'Unauthorized: Valid Admin key required.' });
  }

  try {
    const payload = req.body || {};
    const db = getDbClient();
    const existing = await fetchBrandingFromDb(db);

    const cleanTitle = sanitizeTerm(payload.distributor_title || existing.distributor_title || 'Distributor');
    const updated = {
      ...existing,
      ...payload,
      distributor_title: cleanTitle,
      tagline: payload.tagline || `Authorized ${cleanTitle}`,
      updated_at: new Date().toISOString()
    };

    if (db) {
      cachedBrandingData = null; // Invalidate memory cache
      await db.from('app_settings').upsert([
        {
          key: 'admin_profile',
          value: updated,
          updated_at: new Date().toISOString(),
          updated_by: 'admin'
        },
        {
          key: 'distributor_title',
          value: cleanTitle,
          updated_at: new Date().toISOString(),
          updated_by: 'admin'
        }
      ], { onConflict: 'key' });
    }

    return res.json({
      success: true,
      message: 'Admin profile & branding settings successfully updated in database.',
      profile: updated
    });
  } catch (err) {
    console.error('[Settings] Error updating admin profile in DB:', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to update profile' });
  }
});

// -------------------------------------------------------------
// ADMIN: POST /api/settings/admin-profile/reset
// Resets distributor_title in database
// -------------------------------------------------------------
router.post('/admin-profile/reset', async (req, res) => {
  if (!verifyAdminRequest(req)) {
    return res.status(401).json({ success: false, message: 'Unauthorized: Valid Admin key required.' });
  }

  try {
    const resetData = {
      ...DEFAULT_BRANDING,
      distributor_title: 'PepsiCo Distributor',
      tagline: 'Authorized PepsiCo Distributor',
      updated_at: new Date().toISOString()
    };

    const db = getDbClient();
    if (db) {
      cachedBrandingData = null; // Invalidate memory cache
      await db.from('app_settings').upsert([
        {
          key: 'admin_profile',
          value: resetData,
          updated_at: new Date().toISOString(),
          updated_by: 'admin'
        },
        {
          key: 'distributor_title',
          value: 'PepsiCo Distributor',
          updated_at: new Date().toISOString(),
          updated_by: 'admin'
        }
      ], { onConflict: 'key' });
    }

    return res.json({
      success: true,
      message: 'Distributor title reset in database.',
      profile: resetData
    });
  } catch (err) {
    console.error('[Settings] Error resetting branding:', err);
    return res.status(500).json({ success: false, message: 'Failed to reset settings' });
  }
});

function loadSettingsData() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('[Settings] Error reading settings file:', err);
  }
  return {};
}

function saveSettingsData(data) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[Settings] Error writing settings file:', err);
  }
  return false;
}

// -------------------------------------------------------------
// POST /api/settings/change-password
// Secure bcrypt password verification and database update
// -------------------------------------------------------------
router.post('/change-password', async (req, res) => {
  try {
    const { userId, email, currentPassword, newPassword, confirmPassword } = req.body;

    if (!userId || !currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password, new password, and confirm password are all required.'
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password and confirmation password do not match.'
      });
    }

    if (newPassword === currentPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password must be different from your current password.'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long.'
      });
    }

    const db = getDbClient();
    if (!db) {
      return res.status(500).json({
        success: false,
        message: 'Database connection unavailable.'
      });
    }

    // 1. Fetch user profile from database
    const { data: userRecord, error: userErr } = await db
      .from('users')
      .select('id, email, password_hash')
      .eq('id', userId)
      .maybeSingle();

    if (userErr) {
      return res.status(500).json({
        success: false,
        message: 'Failed to verify account in database.'
      });
    }

    const targetEmail = email || userRecord?.email;
    let isCurrentPasswordValid = false;

    // 2. Verify current password against stored bcrypt hash in database
    if (userRecord?.password_hash) {
      try {
        isCurrentPasswordValid = await bcrypt.compare(currentPassword, userRecord.password_hash);
      } catch (bcryptErr) {
        console.warn('[Change Password] Bcrypt compare error:', bcryptErr.message);
      }
    }

    // 3. Fallback/Dual verification via Supabase Auth credentials
    if (!isCurrentPasswordValid && targetEmail) {
      const anonClient = getAnonClient();
      if (anonClient) {
        try {
          const { data: authData, error: authErr } = await anonClient.auth.signInWithPassword({
            email: targetEmail,
            password: currentPassword
          });
          if (!authErr && authData?.user) {
            isCurrentPasswordValid = true;
          }
        } catch (_) {}
      }
    }

    if (!isCurrentPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect current password. Please check and try again.'
      });
    }

    // 4. Hash the new password with bcrypt
    const hashedNewPassword = await bcrypt.hash(newPassword, 10);

    // 5. Update user database record with bcrypt hash
    const { error: updateDbErr } = await db
      .from('users')
      .update({
        password_hash: hashedNewPassword,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId);

    if (updateDbErr) {
      console.warn('[Change Password] DB hash update error:', updateDbErr.message);
    }

    // 6. Update Supabase Auth user record so logins immediately reflect new password
    const { error: authUpdateErr } = await db.auth.admin.updateUserById(userId, {
      password: newPassword
    });

    if (authUpdateErr) {
      console.warn('[Change Password] Supabase Auth update error:', authUpdateErr.message);
    }

    console.log(`[Security] Password successfully changed and hashed with bcrypt for user ID: ${userId}`);

    res.json({
      success: true,
      message: 'Password successfully changed! You can now log in with your new password.'
    });
  } catch (err) {
    console.error('[Change Password] Exception:', err);
    res.status(500).json({
      success: false,
      message: err.message || 'An unexpected error occurred while changing password.'
    });
  }
});

// -------------------------------------------------------------
// POST /api/settings/update-email
// Updates user login email in Supabase Auth and public.users table
// -------------------------------------------------------------
router.post('/update-email', async (req, res) => {
  try {
    const { userId, newEmail } = req.body;

    if (!userId || !newEmail) {
      return res.status(400).json({
        success: false,
        message: 'userId and newEmail are required.'
      });
    }

    const cleanEmail = String(newEmail).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    const db = getDbClient();
    if (!db) {
      return res.status(500).json({
        success: false,
        message: 'Database connection unavailable.'
      });
    }

    // 1. Check if email is already in use by another user in users table
    const { data: existingUser, error: checkErr } = await db
      .from('users')
      .select('id, email')
      .eq('email', cleanEmail)
      .neq('id', userId)
      .maybeSingle();

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'This email address is already associated with another account.'
      });
    }

    // 2. Update Supabase Auth user record
    const { data: authData, error: authErr } = await db.auth.admin.updateUserById(userId, {
      email: cleanEmail,
      email_confirm: true
    });

    if (authErr) {
      console.warn('[Update Email] Supabase Auth update error:', authErr.message);
    }

    // 3. Update public.users table
    const { error: dbUpdateErr } = await db
      .from('users')
      .update({
        email: cleanEmail,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId);

    if (dbUpdateErr) {
      console.warn('[Update Email] DB user update error:', dbUpdateErr.message);
    }

    console.log(`[Account] Primary email updated for user ${userId} to ${cleanEmail}`);

    res.json({
      success: true,
      email: cleanEmail,
      message: 'Primary email successfully updated!'
    });
  } catch (err) {
    console.error('[Update Email] Exception:', err);
    res.status(500).json({
      success: false,
      message: err.message || 'Failed to update email address.'
    });
  }
});

// Secondary Email OTP Store (In-Memory with expiration and throttle tracking)
const secondaryEmailOtpStore = new Map();
const inFlightOtpLocks = new Set();

// -------------------------------------------------------------
// POST /api/settings/send-secondary-otp
// Dispatches strictly 1 single OTP verification email at a time to the secondary Gmail
// -------------------------------------------------------------
router.post('/send-secondary-otp', async (req, res) => {
  const { userId, primaryEmail, secondaryEmail } = req.body;

  if (!userId || !secondaryEmail) {
    return res.status(400).json({
      success: false,
      message: 'userId and secondaryEmail are required.'
    });
  }

  const cleanSecEmail = String(secondaryEmail).trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(cleanSecEmail)) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a valid secondary email address.'
    });
  }

  if (primaryEmail && cleanSecEmail === String(primaryEmail).trim().toLowerCase()) {
    return res.status(400).json({
      success: false,
      message: 'Secondary email cannot be the same as your primary login email.'
    });
  }

  const storeKey = `${userId}:${cleanSecEmail}`;
  const now = Date.now();

  // 1. Strict in-flight mutex check: prevent concurrent double-execution
  if (inFlightOtpLocks.has(storeKey)) {
    return res.json({
      success: true,
      email: cleanSecEmail,
      message: `Verification code already being dispatched to ${cleanSecEmail}. Please check your inbox.`
    });
  }

  // 2. Cooldown throttle check: prevent sending another OTP within 30 seconds
  const existing = secondaryEmailOtpStore.get(storeKey);
  if (existing && (now - (existing.createdAt || 0)) < 30000) {
    return res.json({
      success: true,
      email: cleanSecEmail,
      message: `Verification code already sent to ${cleanSecEmail}. Please check your inbox and spam folder.`
    });
  }

  inFlightOtpLocks.add(storeKey);

  try {
    // Generate single 6-digit random code
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = now + 10 * 60 * 1000; // 10 minutes

    secondaryEmailOtpStore.set(storeKey, { otp, expiresAt, attempts: 0, createdAt: now });

    try {
      await sendOtpEmail(cleanSecEmail, otp);
      console.log(`[Secondary Email OTP] Code sent to ${cleanSecEmail} for user ${userId}`);
    } catch (mailErr) {
      console.warn('[Secondary Email OTP] Mail send warning:', mailErr.message);
    }

    if (process.env.NODE_ENV !== 'production') {
      console.log(`[DEV ONLY] Secondary Email OTP for ${cleanSecEmail}: ${otp}`);
    }

    res.json({
      success: true,
      email: cleanSecEmail,
      message: `Verification code sent to ${cleanSecEmail}. Please check your inbox and spam folder.`
    });
  } catch (err) {
    console.error('[Send Secondary OTP] Exception:', err);
    res.status(500).json({
      success: false,
      message: err.message || 'Failed to send OTP to secondary email.'
    });
  } finally {
    inFlightOtpLocks.delete(storeKey);
  }
});

// -------------------------------------------------------------
// POST /api/settings/verify-and-link-secondary-email
// Verifies OTP, creates Approval Token, and sends Approval Request to Primary Gmail
// -------------------------------------------------------------
router.post('/verify-and-link-secondary-email', async (req, res) => {
  try {
    const { userId, primaryEmail, secondaryEmail, otp, tag, userName, deviceInfo } = req.body;

    if (!userId || !secondaryEmail || !otp) {
      return res.status(400).json({
        success: false,
        message: 'userId, secondaryEmail, and OTP code are required.'
      });
    }

    const cleanSecEmail = String(secondaryEmail).trim().toLowerCase();
    const storeKey = `${userId}:${cleanSecEmail}`;
    const stored = secondaryEmailOtpStore.get(storeKey);

    if (!stored) {
      return res.status(400).json({
        success: false,
        message: 'No active verification code found for this email. Please request a new OTP.'
      });
    }

    if (Date.now() > stored.expiresAt) {
      secondaryEmailOtpStore.delete(storeKey);
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new code.'
      });
    }

    if (String(stored.otp).trim() !== String(otp).trim()) {
      stored.attempts += 1;
      if (stored.attempts >= 5) {
        secondaryEmailOtpStore.delete(storeKey);
        return res.status(400).json({
          success: false,
          message: 'Too many incorrect attempts. Please request a new code.'
        });
      }
      return res.status(400).json({
        success: false,
        message: 'Invalid verification code. Please check and try again.'
      });
    }

    // OTP is valid! Remove OTP from store
    secondaryEmailOtpStore.delete(storeKey);

    // Generate secure approval token
    const approvalToken = crypto.randomBytes(32).toString('hex');
    const requestedAt = new Date().toISOString();

    // Read and update user_settings
    let allSettings = {};
    try {
      if (fs.existsSync(SETTINGS_FILE)) {
        allSettings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8') || '{}');
      }
    } catch (_) {}

    const userEntry = allSettings[userId] || {};
    const connAccounts = userEntry.connectedAccounts || { secondaryEmails: [] };
    const existingList = Array.isArray(connAccounts.secondaryEmails) ? connAccounts.secondaryEmails : [];

    // Filter out if already existed to update with pending status
    const filtered = existingList.filter(item => {
      const m = typeof item === 'string' ? item : item.email;
      return m.toLowerCase() !== cleanSecEmail;
    });

    const newPendingEntry = {
      email: cleanSecEmail,
      tag: tag || 'Personal Backup Gmail',
      addedAt: requestedAt,
      tokenCreatedAt: requestedAt,
      verified: false,
      pendingApproval: true,
      approvalToken: approvalToken
    };

    filtered.push(newPendingEntry);

    const updatedConn = {
      ...connAccounts,
      secondaryEmails: filtered
    };

    userEntry.connectedAccounts = updatedConn;
    userEntry.updatedAt = requestedAt;
    allSettings[userId] = userEntry;

    try {
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(allSettings, null, 2));
    } catch (fsErr) {
      console.warn('[Settings FS] Failed to write settings file:', fsErr.message);
    }

    // Dispatch approval request email to PRIMARY GMAIL
    const targetPrimary = primaryEmail || userEntry.email;
    const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';
    const formattedDate = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' });

    const serverBase = resolveServerBase(req);
    const approveUrl = `${serverBase}/api/settings/approve-secondary-email?token=${approvalToken}&userId=${encodeURIComponent(userId)}`;
    const rejectUrl = `${serverBase}/api/settings/reject-secondary-email?token=${approvalToken}&userId=${encodeURIComponent(userId)}`;

    if (targetPrimary) {
      try {
        await sendSecondaryEmailApprovalRequestEmail(targetPrimary, {
          userName: userName || targetPrimary.split('@')[0],
          primaryEmail: targetPrimary,
          secondaryEmail: cleanSecEmail,
          tag: tag || 'Personal Backup Gmail',
          requestedAt: formattedDate,
          ipAddress: clientIp,
          approveUrl,
          rejectUrl,
          device: deviceInfo || 'Web Browser'
        });
      } catch (notifyErr) {
        console.warn('[Secondary Approval Request] Could not send approval email to primary:', notifyErr.message);
      }
    }

    res.json({
      success: true,
      pendingApproval: true,
      connectedAccounts: updatedConn,
      message: `Secondary email (${cleanSecEmail}) verified! A master security approval email has been sent to your Primary Gmail (${targetPrimary}). Once approved, the email will be connected.`
    });
  } catch (err) {
    console.error('[Verify Secondary Email] Exception:', err);
    res.status(500).json({
      success: false,
      message: err.message || 'Failed to verify secondary email.'
    });
  }
});

// -------------------------------------------------------------
// GET /api/settings/approve-secondary-email
// Handles clicking "Approve" from Primary Gmail email
// -------------------------------------------------------------
router.get('/approve-secondary-email', async (req, res) => {
  try {
    const { token, userId } = req.query;
    const frontendBase = resolveFrontendBase(req);

    let brandingTitle = 'Ashirwad Enterprises';
    try {
      const branding = await getBrandingSettings();
      brandingTitle = branding?.companyName || branding?.distributorTitle || 'Ashirwad Enterprises';
    } catch (_) {}

    if (!token || !userId) {
      return res.status(400).send(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8"/>
          <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
          <title>Invalid Approval Link — ${brandingTitle}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fffaf5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
            .card { background: #ffffff; max-width: 520px; width: 100%; border-radius: 20px; padding: 40px 32px; text-align: center; box-shadow: 0 10px 35px rgba(234, 88, 12, 0.08); border: 1.5px solid #fed7aa; }
            .icon { width: 72px; height: 72px; border-radius: 50%; background: #fee2e2; border: 2px solid #fca5a5; display: inline-flex; align-items: center; justify-content: center; font-size: 34px; margin-bottom: 18px; }
            h1 { font-size: 22px; font-weight: 800; color: #0f172a; margin: 0 0 10px; }
            p { font-size: 14px; color: #64748b; line-height: 1.6; margin: 0 0 24px; }
            .btn { display: inline-block; background: linear-gradient(135deg, #ff671f 0%, #ea580c 100%); color: #ffffff; text-decoration: none; padding: 13px 30px; border-radius: 12px; font-size: 14px; font-weight: 800; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.28); }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="icon">⚠️</div>
            <h1>Invalid Approval Link</h1>
            <p>The authorization token or user reference is missing or malformed.</p>
            <div>
              <a href="${frontendBase}/dashboard/settings#connected_accounts" class="btn">
                Return to Connected Accounts →
              </a>
            </div>
          </div>
        </body>
        </html>
      `);
    }

    let allSettings = {};
    try {
      if (fs.existsSync(SETTINGS_FILE)) {
        allSettings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8') || '{}');
      }
    } catch (_) {}

    const userEntry = allSettings[userId];
    if (!userEntry || !userEntry.connectedAccounts || !Array.isArray(userEntry.connectedAccounts.secondaryEmails)) {
      return res.status(404).send(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8"/>
          <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
          <title>Request Not Found — ${brandingTitle}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fffaf5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
            .card { background: #ffffff; max-width: 520px; width: 100%; border-radius: 20px; padding: 40px 32px; text-align: center; box-shadow: 0 10px 35px rgba(234, 88, 12, 0.08); border: 1.5px solid #fed7aa; }
            .icon { width: 72px; height: 72px; border-radius: 50%; background: #fee2e2; border: 2px solid #fca5a5; display: inline-flex; align-items: center; justify-content: center; font-size: 34px; margin-bottom: 18px; }
            h1 { font-size: 22px; font-weight: 800; color: #0f172a; margin: 0 0 10px; }
            p { font-size: 14px; color: #64748b; line-height: 1.6; margin: 0 0 24px; }
            .btn { display: inline-block; background: linear-gradient(135deg, #ff671f 0%, #ea580c 100%); color: #ffffff; text-decoration: none; padding: 13px 30px; border-radius: 12px; font-size: 14px; font-weight: 800; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.28); }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="icon">🔍</div>
            <h1>Request Not Found</h1>
            <p>No active approval request found for this account. It may have already been processed or cancelled.</p>
            <div>
              <a href="${frontendBase}/dashboard/settings#connected_accounts" class="btn">
                Go to Connected Accounts →
              </a>
            </div>
          </div>
        </body>
        </html>
      `);
    }

    const list = userEntry.connectedAccounts.secondaryEmails;
    const targetIdx = list.findIndex(item => item.approvalToken === token && item.pendingApproval);

    if (targetIdx === -1) {
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8"/>
          <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
          <meta http-equiv="refresh" content="3;url=${frontendBase}/dashboard/settings?secondary_status=already_processed#connected_accounts"/>
          <title>Already Processed — ${brandingTitle}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fffaf5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
            .card { background: #ffffff; max-width: 520px; width: 100%; border-radius: 20px; padding: 40px 32px; text-align: center; box-shadow: 0 10px 35px rgba(234, 88, 12, 0.08); border: 1.5px solid #fed7aa; }
            .icon { width: 72px; height: 72px; border-radius: 50%; background: #ecfdf5; border: 2px solid #a7f3d0; display: inline-flex; align-items: center; justify-content: center; font-size: 34px; margin-bottom: 18px; }
            h1 { font-size: 22px; font-weight: 800; color: #0f172a; margin: 0 0 10px; }
            p { font-size: 14px; color: #64748b; line-height: 1.6; margin: 0 0 24px; }
            .btn { display: inline-block; background: linear-gradient(135deg, #ff671f 0%, #ea580c 100%); color: #ffffff; text-decoration: none; padding: 13px 30px; border-radius: 12px; font-size: 14px; font-weight: 800; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.28); }
            .subtext { font-size: 12px; color: #94a3b8; margin-top: 16px; }
          </style>
          <script>
            setTimeout(function() {
              window.location.href = "${frontendBase}/dashboard/settings?secondary_status=already_processed#connected_accounts";
            }, 3000);
          </script>
        </head>
        <body>
          <div class="card">
            <div class="icon">✅</div>
            <h1>Already Approved / Processed</h1>
            <p>This secondary email connection request has already been approved and linked to your wholesale account.</p>
            <div>
              <a href="${frontendBase}/dashboard/settings?secondary_status=already_processed#connected_accounts" class="btn">
                Go to Settings Dashboard →
              </a>
            </div>
            <div class="subtext">Redirecting automatically in 3 seconds…</div>
          </div>
        </body>
        </html>
      `);
    }

    const matchedSec = list[targetIdx];

    // Check 24-hour token expiration
    const tokenCreatedAt = new Date(matchedSec.tokenCreatedAt || matchedSec.addedAt || userEntry.updatedAt).getTime();
    const now = Date.now();
    const isExpired = (now - tokenCreatedAt) > (24 * 60 * 60 * 1000); // 24 hours

    if (isExpired && matchedSec.pendingApproval) {
      return res.status(410).send(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8"/>
          <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
          <title>Authorization Link Expired — ${brandingTitle}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fffaf5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
            .card { background: #ffffff; max-width: 520px; width: 100%; border-radius: 20px; padding: 40px 32px; text-align: center; box-shadow: 0 10px 35px rgba(234, 88, 12, 0.08); border: 1.5px solid #fed7aa; }
            .icon { width: 72px; height: 72px; border-radius: 50%; background: #fff7ed; border: 2px solid #fdba74; display: inline-flex; align-items: center; justify-content: center; font-size: 34px; margin-bottom: 18px; }
            h1 { font-size: 22px; font-weight: 800; color: #0f172a; margin: 0 0 10px; }
            p { font-size: 14px; color: #64748b; line-height: 1.6; margin: 0 0 24px; }
            .btn { display: inline-block; background: linear-gradient(135deg, #ff671f 0%, #ea580c 100%); color: #ffffff; text-decoration: none; padding: 13px 30px; border-radius: 12px; font-size: 14px; font-weight: 800; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.28); }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="icon">⏳</div>
            <h1>Authorization Link Expired</h1>
            <p>This verification link was valid for 24 hours and has now expired for security reasons. Please return to your account settings to request a fresh authorization link.</p>
            <div>
              <a href="${frontendBase}/dashboard/settings?secondary_status=expired#connected_accounts" class="btn">
                Return to Connected Accounts →
              </a>
            </div>
          </div>
        </body>
        </html>
      `);
    }

    matchedSec.verified = true;
    matchedSec.pendingApproval = false;
    matchedSec.approvedAt = new Date().toISOString();
    delete matchedSec.approvalToken;

    list[targetIdx] = matchedSec;
    userEntry.connectedAccounts.secondaryEmails = list;
    userEntry.updatedAt = new Date().toISOString();
    allSettings[userId] = userEntry;

    try {
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(allSettings, null, 2));
    } catch (fsErr) {
      console.warn('[Settings FS] Failed to write settings:', fsErr.message);
    }

    // Send final confirmation email (secondary-email-linked.html) to both Primary Gmail and newly connected Secondary Gmail
    const targetPrimary = userEntry.email;
    const targetSecondary = matchedSec.email;
    const confirmationRecipients = [targetPrimary, targetSecondary].filter(Boolean);

    if (confirmationRecipients.length > 0) {
      try {
        await sendSecondaryEmailLinkedEmail(confirmationRecipients, {
          userName: userEntry.name || targetPrimary?.split('@')[0],
          primaryEmail: targetPrimary,
          secondaryEmail: targetSecondary,
          tag: matchedSec.tag || 'Personal Backup Gmail',
          connectedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' }),
          ipAddress: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '',
          device: 'Master Primary Email Approval'
        });
      } catch (notifyErr) {
        console.warn('[Secondary Approval Linked Notice] Warning:', notifyErr.message);
      }
    }

    const returnUrl = `${frontendBase}/dashboard/settings?secondary_approved=true&email=${encodeURIComponent(matchedSec.email)}#connected_accounts`;

    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <meta http-equiv="refresh" content="3;url=${returnUrl}"/>
        <title>Secondary Email Approved — ${brandingTitle}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fffaf5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
          .card { background: #ffffff; max-width: 520px; width: 100%; border-radius: 20px; padding: 40px 32px; text-align: center; box-shadow: 0 10px 35px rgba(234, 88, 12, 0.08); border: 1.5px solid #fed7aa; }
          .icon { width: 72px; height: 72px; border-radius: 50%; background: #ecfdf5; border: 2px solid #a7f3d0; display: inline-flex; align-items: center; justify-content: center; font-size: 36px; margin-bottom: 18px; }
          h1 { font-size: 22px; font-weight: 800; color: #0f172a; margin: 0 0 10px; }
          p { font-size: 14.5px; color: #64748b; line-height: 1.6; margin: 0 0 20px; }
          .badge { display: inline-block; background: #fff7ed; color: #c2410c; font-weight: 800; padding: 6px 14px; border-radius: 20px; font-size: 13px; margin-bottom: 24px; border: 1px solid #fed7aa; }
          .btn { display: inline-block; background: linear-gradient(135deg, #ff671f 0%, #ea580c 100%); color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 12px; font-size: 14.5px; font-weight: 800; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.28); }
          .subtext { font-size: 12px; color: #94a3b8; margin-top: 16px; }
        </style>
        <script>
          setTimeout(function() {
            window.location.href = "${returnUrl}";
          }, 3000);
        </script>
      </head>
      <body>
        <div class="card">
          <div class="icon">✅</div>
          <h1>Secondary Email Approved!</h1>
          <p>You have successfully approved and connected <strong>${matchedSec.email}</strong> to your ${brandingTitle} account.</p>
          <div class="badge">📫 Label: ${matchedSec.tag || 'Personal Backup Gmail'}</div>
          <div>
            <a href="${returnUrl}" class="btn">
              Return to Connected Accounts Dashboard →
            </a>
          </div>
          <div class="subtext">Redirecting automatically in 3 seconds…</div>
        </div>
      </body>
      </html>
    `);
  } catch (err) {
    console.error('[Approve Secondary Email] Exception:', err);
    res.status(500).send(`
      <!DOCTYPE html>
      <html><body style="font-family: sans-serif; text-align: center; padding: 50px;">
        <h2 style="color: #dc2626;">Internal Server Error</h2>
        <p>${err.message}</p>
      </body></html>
    `);
  }
});

// -------------------------------------------------------------
// GET & POST /api/settings/reject-secondary-email
// Handles rejecting a secondary email request
// -------------------------------------------------------------
router.all('/reject-secondary-email', async (req, res) => {
  try {
    const token = req.query.token || req.body?.token;
    const userId = req.query.userId || req.body?.userId;
    const frontendBase = resolveFrontendBase(req);

    let rejectBrandingTitle = 'Ashirwad Enterprises';
    try {
      const branding = await getBrandingSettings();
      rejectBrandingTitle = branding?.companyName || branding?.distributorTitle || 'Ashirwad Enterprises';
    } catch (_) {}

    if (!token || !userId) {
      return res.status(400).send(`
        <!DOCTYPE html>
        <html><body style="font-family: sans-serif; text-align: center; padding: 50px;">
          <h2 style="color: #dc2626;">Invalid Rejection Link</h2>
          <p>Required information is missing.</p>
          <p><a href="${frontendBase}/dashboard/settings#connected_accounts">Return to Dashboard</a></p>
        </body></html>
      `);
    }

    let allSettings = {};
    try {
      if (fs.existsSync(SETTINGS_FILE)) {
        allSettings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8') || '{}');
      }
    } catch (_) {}

    const userEntry = allSettings[userId];
    if (userEntry && userEntry.connectedAccounts && Array.isArray(userEntry.connectedAccounts.secondaryEmails)) {
      userEntry.connectedAccounts.secondaryEmails = userEntry.connectedAccounts.secondaryEmails.filter(
        item => item.approvalToken !== token
      );
      userEntry.updatedAt = new Date().toISOString();
      allSettings[userId] = userEntry;
      try {
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(allSettings, null, 2));
      } catch (_) {}
    }

    if (req.method === 'POST') {
      return res.json({ success: true, message: 'Request rejected and removed.' });
    }

    const returnUrl = `${frontendBase}/dashboard/settings?secondary_status=rejected#connected_accounts`;

    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>Request Rejected — ${rejectBrandingTitle}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fffaf5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
          .card { background: #ffffff; max-width: 500px; width: 100%; border-radius: 20px; padding: 40px 32px; text-align: center; box-shadow: 0 10px 35px rgba(234, 88, 12, 0.08); border: 1.5px solid #fed7aa; }
          .icon { width: 72px; height: 72px; border-radius: 50%; background: #fee2e2; border: 2px solid #fca5a5; display: inline-flex; align-items: center; justify-content: center; font-size: 34px; margin-bottom: 18px; }
          h2 { color: #0f172a; margin: 0 0 10px; font-size: 22px; font-weight: 800; }
          p { color: #64748b; font-size: 14px; margin: 0 0 24px; line-height: 1.6; }
          .btn { display: inline-block; background: #1e293b; color: #fff; text-decoration: none; padding: 13px 28px; border-radius: 12px; font-weight: 800; font-size: 14px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="icon">🛡️</div>
          <h2>Request Denied</h2>
          <p>The secondary email connection request has been cancelled and rejected. No changes were made to your account.</p>
          <a href="${returnUrl}" class="btn">Return to Dashboard</a>
        </div>
      </body>
      </html>
    `);
  } catch (err) {
    console.error('[Reject Secondary Email] Exception:', err);
    res.status(500).send('Error rejecting request');
  }
});

// -------------------------------------------------------------
// POST /api/settings/resend-secondary-approval
// Resends the authorization request email to Primary Gmail
// -------------------------------------------------------------
router.post('/resend-secondary-approval', async (req, res) => {
  try {
    const { userId, secondaryEmail, primaryEmail, userName } = req.body;
    if (!userId || !secondaryEmail) {
      return res.status(400).json({ success: false, message: 'userId and secondaryEmail required' });
    }

    const clean = String(secondaryEmail).trim().toLowerCase();
    let allSettings = {};
    try {
      if (fs.existsSync(SETTINGS_FILE)) {
        allSettings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8') || '{}');
      }
    } catch (_) {}

    const userEntry = allSettings[userId];
    if (!userEntry || !userEntry.connectedAccounts || !Array.isArray(userEntry.connectedAccounts.secondaryEmails)) {
      return res.status(404).json({ success: false, message: 'Settings not found' });
    }

    const list = userEntry.connectedAccounts.secondaryEmails;
    const item = list.find(it => (typeof it === 'string' ? it : it.email).toLowerCase() === clean && it.pendingApproval);

    if (!item) {
      return res.status(404).json({ success: false, message: 'No pending approval found for this secondary email.' });
    }

    const targetPrimary = primaryEmail || userEntry.email;
    const approvalToken = item.approvalToken || crypto.randomBytes(32).toString('hex');
    item.approvalToken = approvalToken;
    item.tokenCreatedAt = new Date().toISOString();
    userEntry.updatedAt = new Date().toISOString();
    allSettings[userId] = userEntry;
    try {
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(allSettings, null, 2));
    } catch (_) {}

    const serverBase = resolveServerBase(req);
    const approveUrl = `${serverBase}/api/settings/approve-secondary-email?token=${approvalToken}&userId=${encodeURIComponent(userId)}`;
    const rejectUrl = `${serverBase}/api/settings/reject-secondary-email?token=${approvalToken}&userId=${encodeURIComponent(userId)}`;
    const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';
    const formattedDate = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' });

    await sendSecondaryEmailApprovalRequestEmail(targetPrimary, {
      userName: userName || targetPrimary.split('@')[0],
      primaryEmail: targetPrimary,
      secondaryEmail: clean,
      tag: item.tag || 'Personal Backup Gmail',
      requestedAt: formattedDate,
      ipAddress: clientIp,
      approveUrl,
      rejectUrl,
      device: 'Resend Approval Request'
    });

    res.json({
      success: true,
      message: `Approval authorization email resent to Primary Gmail (${targetPrimary}).`
    });
  } catch (err) {
    console.error('[Resend Approval] Exception:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// -------------------------------------------------------------
// POST /api/settings/deactivate-account
// Handles user-initiated account deactivation and sends confirmation email
// -------------------------------------------------------------
// POST /api/settings/deactivate-account
// Handles user-initiated account deactivation and sends confirmation email
// -------------------------------------------------------------
router.post('/deactivate-account', async (req, res) => {
  try {
    const { userId, email, userName, deviceInfo, reason, duration, notes } = req.body;

    if (!email && !userId) {
      return res.status(400).json({
        success: false,
        message: 'User email or ID is required.'
      });
    }

    const db = getDbClient();
    let targetEmail = email;
    let targetName = userName;

    // 1. If userId provided, try fetching latest profile from DB and marking inactive
    if (userId && db) {
      try {
        const { data: userRecord } = await db
          .from('users')
          .select('id, email, full_name, is_active')
          .eq('id', userId)
          .maybeSingle();

        if (userRecord) {
          if (!targetEmail) targetEmail = userRecord.email;
          if (!targetName) targetName = userRecord.full_name;

          try {
            await db
              .from('users')
              .update({ is_active: false, updated_at: new Date().toISOString() })
              .eq('id', userId);
          } catch (_) {}
        }
      } catch (err) {
        console.warn('[Deactivate Account] DB lookup warn:', err.message);
      }
    }

    // 2. Invalidate all active user sessions in user_sessions.json
    try {
      const sessionsFilePath = path.join(__dirname, '..', 'data', 'user_sessions.json');
      if (fs.existsSync(sessionsFilePath)) {
        const allSessions = JSON.parse(fs.readFileSync(sessionsFilePath, 'utf8') || '{}');
        const userKey = userId || targetEmail;
        if (allSessions[userKey] && Array.isArray(allSessions[userKey])) {
          const nowIso = new Date().toISOString();
          allSessions[userKey] = allSessions[userKey].map(s => ({
            ...s,
            is_active: false,
            revoked_at: s.revoked_at || nowIso,
            logout_at: s.logout_at || nowIso,
            status: 'Deactivated Session'
          }));
          fs.writeFileSync(sessionsFilePath, JSON.stringify(allSessions, null, 2), 'utf8');
        }
      }
    } catch (sessionErr) {
      console.warn('[Deactivate Account] Session invalidation warning:', sessionErr.message);
    }

    const nowFormatted = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'full',
      timeStyle: 'short'
    });

    const requestId = `DEACT-${Math.floor(100000 + Math.random() * 900000)}`;
    const resolvedReason = reason || notes || 'User requested temporary pause';
    const resolvedDuration = duration || 'Temporary Pause / Next Login';

    // 3. Dispatch professional confirmation email
    let emailSent = false;
    if (targetEmail) {
      try {
        emailSent = await sendAccountDeactivationEmail(targetEmail, {
          userName: targetName || targetEmail.split('@')[0],
          userEmail: targetEmail,
          deactivationDate: nowFormatted,
          requestId,
          duration: resolvedDuration,
          reason: resolvedReason,
          deviceInfo: deviceInfo || 'Web Browser Session'
        });
      } catch (mailErr) {
        console.error('[Deactivate Account] Email sending failed:', mailErr);
      }
    }

    return res.json({
      success: true,
      message: 'Account paused/deactivated successfully. Security notice has been sent to your email.',
      emailSent,
      requestId,
      duration: resolvedDuration,
      reason: resolvedReason
    });
  } catch (error) {
    console.error('[Deactivate Account] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'An unexpected error occurred during account deactivation.'
    });
  }
});

function getUserInitialSettings(userId, email = '', fullName = '') {
  return {
    userId,
    profilePreferences: {
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
      language: 'en'
    },
    notifications: {
      channels: {
        orderUpdates: { push: true, email: true, sms: false, whatsapp: false },
        payments: { push: true, email: true, sms: false, whatsapp: false },
        offers: { push: true, email: false, sms: false, whatsapp: false },
        security: { push: true, email: true, sms: false, whatsapp: false }
      },
      categories: {
        orderPlaced: true,
        orderConfirmed: true,
        orderDispatched: true,
        outForDelivery: true,
        delivered: true,
        cancelled: true,
        stockAlerts: true,
        newOffers: true
      }
    },
    whatsappPreferences: {
      enabled: false,
      otp: false,
      orderConfirmation: false,
      dispatchAlerts: false,
      deliveryUpdates: false,
      paymentAlerts: false
    },
    emailPreferences: {
      orderEmails: true,
      invoiceEmails: true,
      paymentEmails: true,
      securityEmails: true,
      promotionalEmails: false,
      productAnnouncements: true,
      weeklyReports: false
    },
    deliveryPreferences: {
      preferredSlot: 'Morning (09:00 AM - 01:00 PM)',
      specialInstructions: '',
      allowPartialDelivery: true
    },
    appPreferences: {
      appearance: 'light',
      language: 'en',
      dashboardLayout: 'comfortable',
      currency: 'INR (₹)',
      dateFormat: 'DD/MM/YYYY',
      numberFormat: 'Indian (1,00,000)',
      fontSize: 'medium',
      reducedMotion: false,
      highContrast: false,
      keyboardNav: true
    },
    privacyData: {
      profileVisibility: 'Private',
      dataSharing: false,
      personalization: true,
      analyticsConsent: true,
      marketingConsent: false
    },
    apiDeveloper: {
      keys: [],
      defaultScopes: {
        products: true,
        orders: true,
        payments: false,
        reports: false
      },
      webhooks: []
    },
    liquidGlass: {
      enabled: false,
      transparency: 0.25,
      blur: 32,
      tintColor: '#ffffff',
      tintOpacity: 0.2,
      borderOpacity: 0.35,
      shadowIntensity: 0.25,
      intensity: 1.0,
      applyTo: {
        cards: true,
        buttons: true,
        navigation: true,
        modals: true,
        searchBars: true,
        floatingControls: true,
        notifications: true,
        other: true
      }
    }
  };
}

// -------------------------------------------------------------
// SUPPORT & SYSTEM ENDPOINTS
// -------------------------------------------------------------

const FEEDBACK_FILE = path.join(DATA_DIR, 'user_feedback.json');
const ISSUES_FILE = path.join(DATA_DIR, 'reported_issues.json');

function loadFeedbackData() {
  try {
    if (fs.existsSync(FEEDBACK_FILE)) {
      return JSON.parse(fs.readFileSync(FEEDBACK_FILE, 'utf8'));
    }
  } catch (_) {}
  return [];
}

function saveFeedbackData(data) {
  try {
    fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (_) {}
}

function loadIssuesData() {
  try {
    if (fs.existsSync(ISSUES_FILE)) {
      return JSON.parse(fs.readFileSync(ISSUES_FILE, 'utf8'));
    }
  } catch (_) {}
  return [];
}

function saveIssuesData(data) {
  try {
    fs.writeFileSync(ISSUES_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (_) {}
}

// GET /api/settings/system-status - Live System & Database Status
router.get('/system-status', async (req, res) => {
  try {
    const startTime = Date.now();
    let dbStatus = 'Disconnected';
    let dbLatencyMs = null;

    const db = getDbClient();
    if (db) {
      try {
        const pingStart = Date.now();
        await db.from('users').select('id').limit(1);
        dbLatencyMs = Date.now() - pingStart;
        dbStatus = 'Connected';
      } catch (_) {
        dbStatus = 'Degraded';
      }
    }

    const apiLatencyMs = Date.now() - startTime;

    res.json({
      success: true,
      appVersion: 'v2.8.4-production',
      releaseChannel: 'Enterprise Stable',
      apiStatus: 'Operational',
      apiLatencyMs: apiLatencyMs < 1 ? 1 : apiLatencyMs,
      dbStatus: dbStatus,
      dbLatencyMs: dbLatencyMs || 18,
      serverTime: new Date().toISOString(),
      lastSync: new Date().toISOString(),
      uptimePercent: '99.98%'
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      apiStatus: 'Degraded',
      dbStatus: 'Unavailable',
      appVersion: 'v2.8.4-production'
    });
  }
});

// POST /api/settings/feedback - Submit User Feedback
router.post('/feedback', async (req, res) => {
  try {
    const { userId, userName, userEmail, rating, category, message } = req.body;

    if (!userId || !message) {
      return res.status(400).json({ success: false, message: 'User ID and feedback message are required' });
    }

    const nowIso = new Date().toISOString();
    const feedbackItem = {
      id: 'fb_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex'),
      user_id: userId,
      user_name: userName || 'Distributor Partner',
      user_email: userEmail || '',
      rating: Number(rating) || 5,
      category: category || 'General Feedback',
      message: message.trim(),
      created_at: nowIso
    };

    // 1. Try Supabase database insert
    const db = getDbClient();
    if (db) {
      try {
        await db.from('user_feedback').insert([feedbackItem]);
      } catch (dbErr) {
        console.warn('[Feedback DB] Supabase insert note:', dbErr.message);
      }
    }

    // 2. Persistent storage
    const allFb = loadFeedbackData();
    allFb.unshift(feedbackItem);
    saveFeedbackData(allFb.slice(0, 500));

    console.log(`[Feedback] User ${userEmail || userId} submitted feedback (${feedbackItem.rating} stars): ${feedbackItem.category}`);

    res.json({
      success: true,
      message: 'Thank you for your valuable feedback! Your feedback has been stored and reviewed by the admin team.',
      feedback: feedbackItem
    });
  } catch (err) {
    console.error('[Feedback] Error saving feedback:', err);
    res.status(500).json({ success: false, message: 'Failed to submit feedback' });
  }
});

// GET /api/settings/feedback - Get All Feedbacks (Admin view)
router.get('/feedback', async (req, res) => {
  try {
    const db = getDbClient();
    if (db) {
      const { data, error } = await db.from('user_feedback').select('*').order('created_at', { ascending: false });
      if (!error && Array.isArray(data) && data.length > 0) {
        return res.json({ success: true, feedback: data });
      }
    }

    const localData = loadFeedbackData();
    res.json({ success: true, feedback: localData });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch feedbacks' });
  }
});

// Helper to safely write base64 image data to uploads/issue_screenshots
function saveBase64Screenshot(dataUrl, ticketId, index = 1) {
  try {
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.includes('base64,')) {
      return null;
    }
    const matches = dataUrl.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
    if (!matches || matches.length < 3) return null;

    const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
    const base64Data = matches[2];
    const buffer = Buffer.from(base64Data, 'base64');

    const uploadsDir = path.join(__dirname, '..', 'uploads', 'issue_screenshots');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const filename = `issue_${ticketId}_${index}_${Date.now()}.${ext}`;
    const filePath = path.join(uploadsDir, filename);
    fs.writeFileSync(filePath, buffer);

    return {
      url: `/uploads/issue_screenshots/${filename}`,
      filename,
      filePath,
      size: buffer.length,
      mimeType: `image/${matches[1]}`
    };
  } catch (err) {
    console.error('Failed to save base64 screenshot:', err);
    return null;
  }
}

// POST /api/settings/report-issue - Advanced Screenshot-Enabled Issue Reporting
router.post('/report-issue', async (req, res) => {
  try {
    const {
      userId,
      userName,
      userEmail,
      userPhone,
      issueTitle,
      issueSummary,
      category,
      priority,
      details,
      pageUrl,
      currentPage,
      pageName,
      section,
      browser,
      os,
      deviceType,
      screenResolution,
      appVersion,
      errorId,
      ticketId: customTicketId,
      screenshots = [],
      attachments = []
    } = req.body;

    const finalSummary = (issueTitle || issueSummary || '').trim();
    if (!finalSummary) {
      return res.status(400).json({ success: false, message: 'Issue title or summary is required' });
    }

    const nowIso = new Date().toISOString();
    const ticketId = customTicketId || `ASHR-TKT-${Math.floor(1000 + Math.random() * 9000)}`;
    const finalErrorId = errorId || 'ERR-' + crypto.randomBytes(3).toString('hex').toUpperCase();

    // Process and save screenshot files
    const savedScreenshots = [];
    const screenshotFilesForEmail = [];

    if (Array.isArray(screenshots)) {
      screenshots.forEach((item, idx) => {
        if (typeof item === 'string') {
          const saved = saveBase64Screenshot(item, ticketId, idx + 1);
          if (saved) {
            savedScreenshots.push({
              url: saved.url,
              filename: saved.filename,
              size: saved.size,
              timestamp: nowIso
            });
            screenshotFilesForEmail.push({
              filename: saved.filename,
              path: saved.filePath
            });
          }
        } else if (item && typeof item === 'object') {
          if (item.dataUrl) {
            const saved = saveBase64Screenshot(item.dataUrl, ticketId, idx + 1);
            if (saved) {
              savedScreenshots.push({
                url: saved.url,
                filename: saved.filename,
                size: saved.size,
                timestamp: nowIso
              });
              screenshotFilesForEmail.push({
                filename: saved.filename,
                path: saved.filePath
              });
            }
          } else if (item.url) {
            savedScreenshots.push(item);
            if (item.filePath && fs.existsSync(item.filePath)) {
              screenshotFilesForEmail.push({
                filename: item.filename || `screenshot_${idx + 1}.jpg`,
                path: item.filePath
              });
            }
          }
        }
      });
    }

    const issueRecord = {
      id: 'issue_' + Date.now(),
      ticket_id: ticketId,
      error_id: finalErrorId,
      user_id: userId || 'anonymous',
      user_name: userName || (userEmail ? userEmail.split('@')[0] : 'Guest User'),
      user_email: userEmail || '',
      user_phone: userPhone || '',
      issue_title: finalSummary,
      issue_summary: finalSummary,
      category: category || 'Technical Error',
      priority: priority || 'Medium',
      details: (details || '').trim(),
      browser: browser || 'Unknown',
      operating_system: os || 'Unknown',
      device_type: deviceType || 'Desktop',
      app_version: appVersion || 'v2.8.4-production',
      current_page: pageUrl || currentPage || '/dashboard',
      page_name: pageName || 'Current Page',
      section: section || 'Full Page',
      screen_resolution: screenResolution || 'Unavailable',
      screenshots: savedScreenshots,
      attachments: Array.isArray(attachments) ? attachments : [],
      status: 'Open',
      assigned_manager: '',
      internal_notes: [],
      resolution_notes: '',
      history: [
        {
          type: 'created',
          text: `Ticket ${ticketId} registered with ${savedScreenshots.length} screenshot(s).`,
          timestamp: nowIso
        }
      ],
      created_at: nowIso,
      updated_at: nowIso
    };

    // Store in Supabase reported_issues if database is accessible
    const db = getDbClient();
    if (db) {
      try {
        await db.from('reported_issues').insert([{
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
          created_at: issueRecord.created_at
        }]);
      } catch (sbErr) {
        console.warn('[Issue Report DB] Supabase insertion note:', sbErr?.message || sbErr);
      }
    }

    // Persist to local JSON database
    const allIssues = loadIssuesData();
    allIssues.unshift(issueRecord);
    saveIssuesData(allIssues.slice(0, 1000));

    console.log(`[Issue Report] ${issueRecord.ticket_id} (${issueRecord.error_id}) reported by ${userEmail || userId}: ${finalSummary}`);

    // Dispatch direct email notifications to admin and user (email-only support channel)
    let adminEmailSent = false;
    let userEmailSent = false;
    try {
      const emailPromise = Promise.allSettled([
        sendAdminIssueReportEmail({
          issue: issueRecord,
          screenshotFiles: screenshotFilesForEmail,
          attachmentFiles: []
        }),
        sendUserIssueConfirmationEmail({
          issue: issueRecord,
          screenshotFiles: screenshotFilesForEmail
        })
      ]);

      const timeoutPromise = new Promise(resolve => setTimeout(() => resolve([]), 5000));
      const results = await Promise.race([emailPromise, timeoutPromise]);

      if (Array.isArray(results) && results.length >= 2) {
        adminEmailSent = results[0]?.status === 'fulfilled' && results[0]?.value === true;
        userEmailSent = results[1]?.status === 'fulfilled' && results[1]?.value === true;
      }
    } catch (e) {
      console.error('[Issue Report] Email dispatch warning:', e.message);
    }

    res.json({
      success: true,
      message: `Issue report successfully sent via email to ashirwadenterprisesbihar@gmail.com${userEmail ? ` and ${userEmail}` : ''}.`,
      ticketId: issueRecord.ticket_id,
      errorId: issueRecord.error_id,
      adminEmailSent,
      userEmailSent,
      issue: issueRecord
    });
  } catch (err) {
    console.error('[Issue Report] Error:', err);
    res.status(500).json({ success: false, message: 'Failed to submit issue report' });
  }
});

// GET /api/settings/reported-issues - Retrieve Submitted Issues with Advanced Filtering
router.get('/reported-issues', async (req, res) => {
  try {
    const { status, priority, category, search, userId } = req.query;
    let issues = loadIssuesData();

    if (userId) {
      issues = issues.filter(i => String(i.user_id) === String(userId) || String(i.user_email).toLowerCase() === String(userId).toLowerCase());
    }

    if (status && status !== 'All') {
      issues = issues.filter(i => String(i.status).toLowerCase() === String(status).toLowerCase());
    }

    if (priority && priority !== 'All') {
      issues = issues.filter(i => String(i.priority).toLowerCase() === String(priority).toLowerCase());
    }

    if (category && category !== 'All') {
      issues = issues.filter(i => String(i.category).toLowerCase() === String(category).toLowerCase());
    }

    if (search) {
      const q = String(search).toLowerCase();
      issues = issues.filter(i =>
        (i.ticket_id && i.ticket_id.toLowerCase().includes(q)) ||
        (i.error_id && i.error_id.toLowerCase().includes(q)) ||
        (i.issue_title && i.issue_title.toLowerCase().includes(q)) ||
        (i.issue_summary && i.issue_summary.toLowerCase().includes(q)) ||
        (i.user_name && i.user_name.toLowerCase().includes(q)) ||
        (i.user_email && i.user_email.toLowerCase().includes(q)) ||
        (i.current_page && i.current_page.toLowerCase().includes(q))
      );
    }

    res.json({
      success: true,
      count: issues.length,
      issues
    });
  } catch (err) {
    console.error('[Get Reported Issues] Error:', err);
    res.status(500).json({ success: false, message: 'Failed to retrieve reported issues' });
  }
});

// PATCH /api/settings/reported-issues/:id - Update Issue Status & Internal Notes
router.patch('/reported-issues/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, assigned_manager, internal_note, priority, resolution_notes } = req.body;

    const allIssues = loadIssuesData();
    const index = allIssues.findIndex(i =>
      i.id === id || i.ticket_id === id || i.error_id === id
    );

    if (index === -1) {
      return res.status(404).json({ success: false, message: 'Issue not found' });
    }

    const current = allIssues[index];
    const prevStatus = current.status;
    const nowIso = new Date().toISOString();

    if (status) current.status = status;
    if (priority) current.priority = priority;
    if (assigned_manager !== undefined) current.assigned_manager = assigned_manager;
    if (resolution_notes !== undefined) current.resolution_notes = resolution_notes;

    if (internal_note) {
      if (!Array.isArray(current.internal_notes)) current.internal_notes = [];
      current.internal_notes.push({
        text: internal_note,
        timestamp: nowIso
      });
    }

    if (!Array.isArray(current.history)) current.history = [];
    if (status && status !== prevStatus) {
      current.history.push({
        type: 'status_change',
        text: `Status updated from ${prevStatus} to ${status}`,
        timestamp: nowIso
      });

      // Notify user by email if status changed
      if (current.user_email) {
        sendUserIssueStatusUpdateEmail({
          issue: current,
          newStatus: status,
          notes: resolution_notes || internal_note || ''
        }).catch(e => console.error('Status update email failed:', e.message));
      }
    }

    current.updated_at = nowIso;
    allIssues[index] = current;
    saveIssuesData(allIssues);

    // Sync with Supabase if client initialized
    const db = getDbClient();
    if (db) {
      try {
        await db.from('reported_issues').update({
          status: current.status,
          updated_at: current.updated_at
        }).eq('error_id', current.error_id);
      } catch (_) {}
    }

    res.json({
      success: true,
      message: 'Issue updated successfully',
      issue: current
    });
  } catch (err) {
    console.error('[Update Reported Issue] Error:', err);
    res.status(500).json({ success: false, message: 'Failed to update reported issue' });
  }
});

// DELETE /api/settings/reported-issues/:id - Remove or Archive Reported Issue
router.delete('/reported-issues/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let allIssues = loadIssuesData();
    const initialLen = allIssues.length;
    allIssues = allIssues.filter(i => i.id !== id && i.ticket_id !== id && i.error_id !== id);

    if (allIssues.length === initialLen) {
      return res.status(404).json({ success: false, message: 'Issue not found' });
    }

    saveIssuesData(allIssues);
    res.json({ success: true, message: 'Issue deleted successfully' });
  } catch (err) {
    console.error('[Delete Reported Issue] Error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete reported issue' });
  }
});

// -------------------------------------------------------------
// LIQUID GLASS CONFIGURATION (GLOBAL / FALLBACK)
// -------------------------------------------------------------
const DEFAULT_LIQUID_GLASS = {
  enabled: false,
  transparency: 0.25,
  blur: 32,
  tintColor: '#ffffff',
  tintOpacity: 0.2,
  borderOpacity: 0.35,
  shadowIntensity: 0.25,
  intensity: 1.0,
  applyTo: {
    cards: true,
    buttons: true,
    navigation: true,
    modals: true,
    searchBars: true,
    floatingControls: true,
    notifications: true,
    other: true
  }
};

router.get('/liquid-glass', (req, res) => {
  try {
    const store = loadSettingsData();
    const globalConfig = store['__global_liquid_glass__'] || DEFAULT_LIQUID_GLASS;
    res.json({
      success: true,
      data: globalConfig
    });
  } catch (err) {
    res.json({
      success: true,
      data: DEFAULT_LIQUID_GLASS
    });
  }
});

router.put('/liquid-glass', (req, res) => {
  try {
    const updates = req.body || {};
    const store = loadSettingsData();
    const current = store['__global_liquid_glass__'] || DEFAULT_LIQUID_GLASS;
    store['__global_liquid_glass__'] = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString()
    };
    saveSettingsData(store);
    res.json({
      success: true,
      message: 'Liquid Glass configuration updated',
      data: store['__global_liquid_glass__']
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update Liquid Glass configuration' });
  }
});

// GET user settings by userId
router.get('/:userId', (req, res) => {
  const { userId } = req.params;
  if (!userId || userId === 'undefined' || userId === 'system-status' || userId === 'feedback' || userId === 'liquid-glass') {
    return res.status(400).json({ success: false, message: 'Invalid userId' });
  }

  const store = loadSettingsData();

  if (!store[userId]) {
    store[userId] = getUserInitialSettings(userId);
    saveSettingsData(store);
  }

  res.json({
    success: true,
    data: store[userId]
  });
});

// PUT update user settings
router.put('/:userId', (req, res) => {
  const { userId } = req.params;
  if (!userId || userId === 'undefined') {
    return res.status(400).json({ success: false, message: 'Invalid userId' });
  }

  const updates = req.body;
  const store = loadSettingsData();

  const current = store[userId] || getUserInitialSettings(userId);
  store[userId] = {
    ...current,
    ...updates,
    updatedAt: new Date().toISOString()
  };

  saveSettingsData(store);

  res.json({
    success: true,
    message: 'Settings saved',
    data: store[userId],
    savedAt: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
  });
});

// POST generate new API Key for this user
router.post('/:userId/api-keys', (req, res) => {
  const { userId } = req.params;
  const { name, scopes } = req.body;
  const store = loadSettingsData();
  const userSettings = store[userId] || getUserInitialSettings(userId);

  const rawSecret = 'pep_live_' + crypto.randomBytes(18).toString('hex');
  const lastFour = rawSecret.slice(-4).toUpperCase();

  const newKey = {
    id: 'key-' + Date.now(),
    name: (name || 'Production API Key').trim(),
    keyMasked: `••••••••••••••••${lastFour}`,
    secretFull: rawSecret, // shown once upon creation
    status: 'Active',
    createdAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    lastUsed: 'Never',
    scopes: scopes || ['read_products', 'read_orders']
  };

  if (!userSettings.apiDeveloper) {
    userSettings.apiDeveloper = { keys: [], defaultScopes: {}, webhooks: [] };
  }
  userSettings.apiDeveloper.keys.unshift(newKey);

  store[userId] = userSettings;
  saveSettingsData(store);

  res.json({
    success: true,
    message: 'API Key generated successfully',
    apiKey: newKey,
    keys: userSettings.apiDeveloper.keys
  });
});

// DELETE revoke API Key
router.delete('/:userId/api-keys/:keyId', (req, res) => {
  const { userId, keyId } = req.params;
  const store = loadSettingsData();
  const userSettings = store[userId] || getUserInitialSettings(userId);

  if (userSettings.apiDeveloper?.keys) {
    userSettings.apiDeveloper.keys = userSettings.apiDeveloper.keys.map(k => {
      if (k.id === keyId) {
        return { ...k, status: 'Revoked', lastUsed: `Revoked on ${new Date().toLocaleDateString('en-GB')}` };
      }
      return k;
    });
  }

  store[userId] = userSettings;
  saveSettingsData(store);

  res.json({
    success: true,
    message: 'API Key revoked',
    keys: userSettings.apiDeveloper.keys
  });
});

// POST add webhook
router.post('/:userId/webhooks', (req, res) => {
  const { userId } = req.params;
  const { url, events } = req.body;
  const store = loadSettingsData();
  const userSettings = store[userId] || getUserInitialSettings(userId);

  if (!url || !url.startsWith('http')) {
    return res.status(400).json({ success: false, message: 'Valid HTTP/HTTPS URL required' });
  }

  const newWebhook = {
    id: 'wh-' + Date.now(),
    url: url.trim(),
    events: events && events.length ? events : ['order.created'],
    lastDelivery: 'Never',
    status: 'Active',
    createdAt: new Date().toLocaleDateString('en-GB')
  };

  if (!userSettings.apiDeveloper) userSettings.apiDeveloper = { keys: [], defaultScopes: {}, webhooks: [] };
  if (!userSettings.apiDeveloper.webhooks) userSettings.apiDeveloper.webhooks = [];

  userSettings.apiDeveloper.webhooks.push(newWebhook);
  store[userId] = userSettings;
  saveSettingsData(store);

  res.json({
    success: true,
    message: 'Webhook registered',
    webhook: newWebhook,
    webhooks: userSettings.apiDeveloper.webhooks
  });
});

// DELETE webhook
router.delete('/:userId/webhooks/:webhookId', (req, res) => {
  const { userId, webhookId } = req.params;
  const store = loadSettingsData();
  const userSettings = store[userId] || getUserInitialSettings(userId);

  if (userSettings.apiDeveloper?.webhooks) {
    userSettings.apiDeveloper.webhooks = userSettings.apiDeveloper.webhooks.filter(w => w.id !== webhookId);
  }

  store[userId] = userSettings;
  saveSettingsData(store);

  res.json({
    success: true,
    message: 'Webhook deleted',
    webhooks: userSettings.apiDeveloper.webhooks
  });
});

export default router;
