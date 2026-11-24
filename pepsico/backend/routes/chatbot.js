import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { COMPANY_PROFILE, WEBSITE_PAGES, SETTINGS_SECTIONS, POLICIES, FAQS } from '../lib/knowledgeBase.js';
import { detectIntents, matchSettingsSection, retrieveKnowledge, computeConfidenceScore, generateSmartFollowUps, tokenize } from '../lib/ragEngine.js';
import { sendOtpEmail } from '../lib/emailer.js';
import { getFestivalContext, getFestiveGreetingPrefix, checkFestivalQueryStatus } from '../lib/festivalEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDataDir = path.join(__dirname, '../data');
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const dataDir = isServerless ? '/tmp' : defaultDataDir;

function getDataFilePath(filename) {
  const targetPath = path.join(dataDir, filename);
  if (isServerless && !fs.existsSync(targetPath)) {
    const srcPath = path.join(defaultDataDir, filename);
    if (fs.existsSync(srcPath)) {
      try {
        fs.copyFileSync(srcPath, targetPath);
      } catch (_) {}
    }
  }
  return targetPath;
}

const historyFilePath = getDataFilePath('premium_history.json');
const queriesLogFilePath = getDataFilePath('chatbot_queries.json');
const feedbackLogFilePath = getDataFilePath('user_feedback.json');
const conversationsFilePath = getDataFilePath('chatbot_conversations.json');
const guestSessionsFilePath = getDataFilePath('chatbot_guest_sessions.json');

// In-Memory Secure Stores for Verified Guests
const guestOtpStore = new Map(); // email -> { name, phone, email, otp, expiresAt, attempts }
const guestSessionStore = new Map(); // token -> { token, guestId, name, phone, email, isGuest, verifiedAt, expiresAt }

function loadGuestSessions() {
  try {
    if (fs.existsSync(guestSessionsFilePath)) {
      const data = JSON.parse(fs.readFileSync(guestSessionsFilePath, 'utf8'));
      if (Array.isArray(data)) {
        const now = Date.now();
        for (const item of data) {
          if (item?.token && item?.expiresAt > now) {
            guestSessionStore.set(item.token, item);
          }
        }
      }
    }
  } catch (_) {}
}

function saveGuestSessions() {
  try {
    const list = Array.from(guestSessionStore.values()).filter(s => s.expiresAt > Date.now());
    fs.writeFileSync(guestSessionsFilePath, JSON.stringify(list, null, 2), 'utf8');
  } catch (_) {}
}

loadGuestSessions();

function getActiveSubscription(uid) {
  try {
    if (fs.existsSync(historyFilePath)) {
      const data = JSON.parse(fs.readFileSync(historyFilePath, 'utf8'));
      const list = data[uid] || [];
      return list.find(s => s.status === 'ACTIVE') || list[list.length - 1] || null;
    }
  } catch (_) {}
  return null;
}

function logChatbotQuery({ userId, userName, userEmail, userPhone, query, reply, intent, confidence, sources, metadata }) {
  try {
    let list = [];
    if (fs.existsSync(queriesLogFilePath)) {
      try {
        list = JSON.parse(fs.readFileSync(queriesLogFilePath, 'utf8')) || [];
      } catch (_) {
        list = [];
      }
    }
    const newEntry = {
      id: `QRY-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
      user_id: userId || null,
      user_name: userName || 'Valued Partner',
      user_email: userEmail || null,
      user_phone: userPhone || null,
      query: String(query || '').trim(),
      reply: String(reply || '').trim(),
      intent: intent || 'general',
      confidence: confidence || 0.85,
      sources: sources || [],
      created_at: new Date().toISOString(),
      metadata: metadata || {}
    };
    list.unshift(newEntry);
    if (list.length > 1000) list = list.slice(0, 1000);
    fs.writeFileSync(queriesLogFilePath, JSON.stringify(list, null, 2), 'utf8');
    return newEntry.id;
  } catch (err) {
    console.error('Error saving chatbot query log:', err);
    return null;
  }
}

function logFeedback({ queryId, userId, helpful, rating, comment }) {
  try {
    let list = [];
    if (fs.existsSync(feedbackLogFilePath)) {
      try {
        list = JSON.parse(fs.readFileSync(feedbackLogFilePath, 'utf8')) || [];
      } catch (_) {
        list = [];
      }
    }
    const entry = {
      id: `FB-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
      query_id: queryId || null,
      user_id: userId || null,
      helpful: Boolean(helpful),
      rating: Number(rating || (helpful ? 5 : 1)),
      comment: String(comment || '').trim(),
      created_at: new Date().toISOString()
    };
    list.unshift(entry);
    if (list.length > 1000) list = list.slice(0, 1000);
    fs.writeFileSync(feedbackLogFilePath, JSON.stringify(list, null, 2), 'utf8');
    return entry;
  } catch (err) {
    console.error('Error saving feedback:', err);
    return null;
  }
}

const COMPANY_INFO = {
  name: COMPANY_PROFILE.name,
  tagline: COMPANY_PROFILE.tagline,
  description: 'Ashirwad Enterprises is an authorized distributor platform where wholesale buyers and business clients across Bihar and surrounding regions can purchase authentic beverages, snacks, and packaged foods directly from our centralized warehouses, manage orders, view volume slab discounts, and track express deliveries in real-time.',
  headquarters: COMPANY_PROFILE.headquarters,
  experience: COMPANY_PROFILE.experience,
  contactEmail: COMPANY_PROFILE.supportEmail,
  deliveryCoverage: COMPANY_PROFILE.deliveryCoverage,
  operatingHours: COMPANY_PROFILE.workingHours,
  keyBrands: COMPANY_PROFILE.keyBrands
};

export function replaceBrandWithTitle(text, title = 'Authorized Distributor') {
  if (!text) return text;
  const rawTitle = String(title || 'Authorized Distributor').trim();
  const cleanTitle = rawTitle.replace(/pepsico\s*/gi, '').trim() || 'Distributor';
  const upperTitle = cleanTitle.toUpperCase();
  return text
    .replace(/Authorized\s+PepsiCo\s+Central\s+Hub/gi, 'Authorized Distribution Hub')
    .replace(/Authorized\s+PepsiCo\s+Central\s+Distributor/gi, cleanTitle)
    .replace(/Authorized\s+PepsiCo\s+Distributor/gi, cleanTitle)
    .replace(/Authorized\s+PepsiCo\s+Wholesaler/gi, cleanTitle)
    .replace(/Authorized\s+PepsiCo/gi, cleanTitle)
    .replace(/Official\s+PepsiCo/gi, `Official ${cleanTitle}`)
    .replace(/PepsiCo\s+Central\s+Hub/gi, 'Central Distribution Hub')
    .replace(/PepsiCo\s+Central\s+Distributor/gi, cleanTitle)
    .replace(/live\s+PepsiCo\s+wholesale\s+SKUs/gi, `live ${cleanTitle} wholesale SKUs`)
    .replace(/PepsiCo\s+wholesale\s+SKUs/gi, `${cleanTitle} wholesale SKUs`)
    .replace(/live\s+PepsiCo\s+SKUs/gi, `live ${cleanTitle} SKUs`)
    .replace(/PepsiCo\s+SKUs/gi, `${cleanTitle} SKUs`)
    .replace(/PEPSICO\s+VIP\s+PARTNER/gi, `${upperTitle} VIP PARTNER`)
    .replace(/PepsiCo\s+Annual\s+VIP\s+Partner/gi, `${cleanTitle} Annual VIP Partner`)
    .replace(/PepsiCo\s+VIP\s+Partner/gi, `${cleanTitle} VIP Partner`)
    .replace(/PepsiCo\s+B2B\s+Annual\s+VIP\s+Partner/gi, `${cleanTitle} B2B Annual VIP Partner`)
    .replace(/PepsiCo\s+B2B\s+Premium/gi, `${cleanTitle} B2B Premium`)
    .replace(/PepsiCo\s+B2B/gi, `${cleanTitle} B2B`)
    .replace(/PepsiCo\s+Priority\s+Express/gi, `Priority Express`)
    .replace(/PepsiCo\s+snacks/gi, 'wholesale snacks')
    .replace(/PepsiCo\s+beverages/gi, 'wholesale beverages')
    .replace(/PepsiCo\s+Partner/gi, `${cleanTitle} Partner`)
    .replace(/PepsiCo\s+Item/gi, `${cleanTitle} Item`)
    .replace(/\bPepsiCo\b/gi, 'Ashirwad Enterprises')
    .replace(/\bpepsico\b/gi, 'Ashirwad Enterprises')
    .replace(/\bpepeici\b/gi, 'Ashirwad Enterprises');
}

export default function createChatbotRouter({ supabase, supabaseAdmin }) {
  const router = express.Router();
  const db = supabaseAdmin || supabase;

  const sanitize = (str) => String(str || '').toLowerCase().replace(/['"’`]/g, '').trim();

  const formatDisplayOrderId = (order) => {
    if (!order) return '';
    const rawId = typeof order === 'string' ? order : String(order.id || '');
    const clean = rawId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const method = typeof order === 'object' ? String(order.shipping_method || '').toLowerCase() : '';
    const prefix = method.includes('standard') ? 'SD' : (method.includes('priority') ? 'PD' : 'EX');
    
    if (rawId.startsWith('EX-') || rawId.startsWith('SD-') || rawId.startsWith('PD-') || rawId.startsWith('ORD-') || rawId.startsWith('PEP-')) {
      return rawId;
    }
    
    const part1 = clean.slice(0, 8);
    const part2 = clean.slice(8, 9) || 'E';
    return `${prefix}-${part1}-${part2}`;
  };

  const formatProductForWholesale = (p, slabs = []) => {
    let parsedMeta = {};
    try {
      if (typeof p.description === 'string' && (p.description.startsWith('{') || p.description.startsWith('"'))) {
        parsedMeta = JSON.parse(p.description);
      }
    } catch (_) {}

    const isComingSoon = parsedMeta.status === 'coming_soon' || p.status === 'coming_soon';
    const now = new Date();
    const productActiveSlabs = (slabs || []).filter(s => {
      if (String(s.product_id) !== String(p.id)) return false;
      const hasStarted = !s.start_date || new Date(s.start_date) <= now;
      const hasNotExpired = !s.end_date || new Date(s.end_date) >= now;
      return hasStarted && hasNotExpired;
    }).sort((a, b) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0));

    return {
      id: p.id,
      name: p.name,
      category: p.category || 'General',
      price: Number(p.price || 0),
      mrp: Number(p.mrp || p.price || 0),
      stock: Number(p.stock || 0),
      image_url: p.image_url || '',
      pack: parsedMeta.sku || p.unit || (p.name ? p.name.match(/\b\d+\s*(?:ml|l|g|kg|pcs|pkts)\b/i)?.[0] : null) || 'Standard Pack',
      description: typeof parsedMeta.description === 'string' ? parsedMeta.description : (p.description || ''),
      slabs: productActiveSlabs,
      status: isComingSoon ? 'coming_soon' : (Number(p.stock || 0) <= 0 ? 'out_of_stock' : 'available'),
      is_coming_soon: isComingSoon,
      expected_launch_date: parsedMeta.expected_launch_date || null,
      early_access: Boolean(parsedMeta.early_access || isComingSoon),
      metadata: parsedMeta
    };
  };

  // In-Memory Cache for Supabase Egress Protection (60s TTL)
  let catalogCache = {
    products: null,
    slabs: null,
    offers: null,
    branding: null,
    timestamp: 0
  };

  const getCachedCatalog = async () => {
    const now = Date.now();
    if (catalogCache.products && (now - catalogCache.timestamp < 60000)) {
      return catalogCache;
    }

    try {
      const [productsRes, slabsRes, offersRes, brandingRes] = await Promise.all([
        db.from('products').select('id, name, category, price, mrp, stock, image_url, unit, description, status, is_active').eq('is_active', true),
        db.from('product_slabs').select('id, product_id, min_quantity, discount_type, discount_value, start_date, end_date'),
        db.from('offers').select('id, title, code, discount_percentage, discount_amount, description, is_active').eq('is_active', true),
        db.from('app_settings').select('key, value').in('key', ['admin_profile', 'distributor_title'])
      ]);

      catalogCache = {
        products: productsRes?.data || catalogCache.products || [],
        slabs: slabsRes?.data || catalogCache.slabs || [],
        offers: offersRes?.data || catalogCache.offers || [],
        branding: brandingRes?.data || catalogCache.branding || [],
        timestamp: now
      };
    } catch (err) {
      console.warn('[Chatbot Cache] Supabase fetch fallback to existing cache:', err?.message || err);
    }
    return catalogCache;
  };

  // 1. Company Info Endpoint
  router.get('/company-info', (req, res) => {
    res.json(COMPANY_INFO);
  });

  // 2. Settings Guide Endpoint
  router.get('/settings-guide', (req, res) => {
    res.json({
      success: true,
      count: SETTINGS_SECTIONS.length,
      sections: SETTINGS_SECTIONS
    });
  });

  // 2.1 Guest Verification: Send OTP Endpoint
  router.post('/guest/send-otp', async (req, res) => {
    try {
      const { name, phone, email } = req.body;
      const cleanName = String(name || '').trim();
      const cleanPhone = String(phone || '').replace(/[^0-9]/g, '').slice(-10);
      const cleanEmail = String(email || '').trim().toLowerCase();

      if (!cleanName || cleanName.length < 2) {
        return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      }
      if (!cleanPhone || cleanPhone.length !== 10) {
        return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!cleanEmail || !emailRegex.test(cleanEmail)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

      guestOtpStore.set(cleanEmail, {
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        otp,
        expiresAt,
        attempts: 0
      });

      let sent = false;
      try {
        sent = await sendOtpEmail(cleanEmail, otp);
        if (sent) {
          console.log(`✅ [Chatbot Guest OTP] Sent verification code to ${cleanEmail}`);
        } else {
          console.warn(`⚠️ [Chatbot Guest OTP] Emailer returned false for ${cleanEmail}`);
        }
      } catch (emailErr) {
        console.error('❌ [Chatbot Guest OTP] Failed to send email:', emailErr?.message || emailErr);
      }

      const resPayload = {
        success: true,
        message: `A 6-digit verification code has been sent to ${cleanEmail}. Please enter the code to begin chatting.`,
        email: cleanEmail
      };

      if (process.env.NODE_ENV !== 'production' || !sent) {
        resPayload.devOtp = otp;
        console.log(`🔑 [DEV CHATBOT GUEST OTP] ${cleanEmail} -> ${otp}`);
      }

      return res.json(resPayload);
    } catch (err) {
      console.error('Guest send OTP error:', err);
      return res.status(500).json({ error: 'Failed to generate verification OTP: ' + err.message });
    }
  });

  // 2.2 Guest Verification: Verify OTP & Activate Session Endpoint
  router.post('/guest/verify-otp', async (req, res) => {
    try {
      const { email, otp } = req.body;
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanOtp = String(otp || '').trim();

      if (!cleanEmail || !cleanOtp) {
        return res.status(400).json({ error: 'Email and 6-digit verification code are required.' });
      }

      const record = guestOtpStore.get(cleanEmail);
      if (!record) {
        return res.status(400).json({ error: 'No pending verification found for this email. Please request a new verification code.' });
      }

      if (Date.now() > record.expiresAt) {
        guestOtpStore.delete(cleanEmail);
        return res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
      }

      if (record.attempts >= 5) {
        guestOtpStore.delete(cleanEmail);
        return res.status(400).json({ error: 'Too many incorrect attempts. Please request a new verification code.' });
      }

      if (record.otp !== cleanOtp) {
        record.attempts++;
        return res.status(400).json({ error: 'Invalid verification code. Please check and try again.' });
      }

      // Successful verification
      guestOtpStore.delete(cleanEmail);
      const guestId = `GST-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const token = `gst_tok_${Date.now()}_${crypto.randomBytes(16).toString('hex')}`;
      const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days

      const guestSession = {
        token,
        guestId,
        name: record.name,
        phone: record.phone,
        email: record.email,
        isGuest: true,
        verifiedAt: new Date().toISOString(),
        expiresAt
      };

      guestSessionStore.set(token, guestSession);
      saveGuestSessions();

      return res.json({
        success: true,
        message: 'Email verified successfully! Welcome to Ashirwad AI Concierge.',
        guest: guestSession,
        guestToken: token,
        token
      });
    } catch (err) {
      console.error('Guest verify OTP error:', err);
      return res.status(500).json({ error: 'Failed to verify code: ' + err.message });
    }
  });

  // 3. Chatbot Core Message Engine (Enhanced with Levels 1, 2, and 3 AI Engine)
  router.post('/message', async (req, res) => {
    try {
      const {
        message = '',
        history = [],
        user = {},
        cart = {},
        userId: directUserId,
        distributorTitle: passedDistributorTitle,
        isGuest: clientPassedIsGuest,
        guestToken: clientPassedGuestToken
      } = req.body;

      // Guest Verification & Identity Resolution
      const reqIsGuest = Boolean(clientPassedIsGuest || clientPassedGuestToken || req.body.guest?.isGuest || user?.isGuest);
      const guestToken = clientPassedGuestToken || req.body.guest?.token || req.body.guest?.guestToken || user?.guestToken || req.headers['x-guest-token'];

      let isGuest = false;
      let verifiedGuest = null;

      if (reqIsGuest || guestToken) {
        if (guestToken && guestSessionStore.has(guestToken)) {
          const session = guestSessionStore.get(guestToken);
          if (Date.now() < session.expiresAt) {
            verifiedGuest = session;
            isGuest = true;
          } else {
            guestSessionStore.delete(guestToken);
            saveGuestSessions();
          }
        }

        // Fallback for valid token format if server restarted and memory cache cleared
        if (!verifiedGuest && guestToken && String(guestToken).startsWith('gst_tok_')) {
          const parts = String(guestToken).split('_');
          const ts = Number(parts[2]);
          if (!isNaN(ts) && (Date.now() - ts < 7 * 24 * 60 * 60 * 1000)) {
            verifiedGuest = {
              token: guestToken,
              guestId: user?.id || `GST-${ts}`,
              name: user?.name || user?.full_name || 'Guest Visitor',
              phone: user?.phone || '',
              email: user?.email || '',
              isGuest: true,
              expiresAt: ts + 7 * 24 * 60 * 60 * 1000
            };
            isGuest = true;
            guestSessionStore.set(guestToken, verifiedGuest);
          }
        }

        if (!verifiedGuest) {
          return res.status(401).json({
            error: 'Guest email verification is required to chat. Please request an OTP verification code.',
            requiresOtpVerification: true
          });
        }
      }

      const userText = String(message || '').trim();
      const rawUserId = isGuest ? null : (user.id || directUserId || req.body.userId || user.user_id || null);
      const userEmail = isGuest ? (verifiedGuest.email || null) : (user.email || null);
      const userRole = isGuest ? 'guest' : String(user.role || 'user').toLowerCase();
      const clientPassedWallet = (!isGuest && user.wallet_balance !== undefined && user.wallet_balance !== null && !isNaN(Number(user.wallet_balance))) ? Number(user.wallet_balance) : null;
      const userName = isGuest ? (verifiedGuest.name || 'Guest Visitor') : (user.full_name || user.name || (userEmail ? userEmail.split('@')[0] : 'Valued Wholesale Partner'));
      let cleanUserName = String(userName || 'Guest Visitor').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim();

      if (!userText) {
        return res.status(400).json({ error: 'Message cannot be empty' });
      }

      // 1. LEVEL 2 & 3: Multi-Intent Detection & RAG Retrieval
      const detectedIntentsList = detectIntents(userText);
      const primaryIntent = detectedIntentsList[0] || 'general';
      const retrievedDocs = retrieveKnowledge(userText, 5);
      let matchedSetting = matchSettingsSection(userText);

      // Construct verified source citations
      const sources = [];
      if (matchedSetting) {
        sources.push({
          title: `Settings: ${matchedSetting.label}`,
          category: 'Settings',
          section: matchedSetting.group,
          url: matchedSetting.url
        });
      }
      for (const doc of retrievedDocs) {
        if (!sources.some(s => s.url === doc.url && s.title === doc.title)) {
          sources.push({
            title: doc.title,
            category: doc.category,
            section: doc.section,
            url: doc.url
          });
        }
      }

      // Security check: Strict Role-Based Access Control
      // Regular users are prevented from inquiring about admin or other users' internal data
      const isUnauthorizedAdminInquiry = (userRole !== 'admin' && userRole !== 'manager') &&
        /(?:show|view|get|list|export|dump)\s*(?:all|admin|manager|financial|salaries|settlement|other\s*user|credentials|secret)/i.test(userText);

      if (isUnauthorizedAdminInquiry) {
        const restrictedReply = `🔒 **Access Restricted by Role & Security Policy**\n\nAs a verified wholesale partner, you only have permission to access your own commercial account data, orders, wallet ledger, and public catalog pricing.\n\nAdministrative records, financial reconciliation logs, manager credentials, and other partners' private information cannot be disclosed. If you need account assistance, please navigate to **[Raise Support Ticket](/support/ticket)** or contact our central helpdesk.`;
        return res.json({
          reply: restrictedReply,
          products: [],
          orders: [],
          confidence: 0.99,
          sources: [{ title: 'Privacy & Data Security Policy', category: 'Security', section: 'Role RBAC', url: '/privacy-policy' }],
          intents: ['security_restriction'],
          matchedSetting: null,
          followUps: ['Where can I see my own orders?', 'What is my current wallet balance?', 'How do I contact customer support?']
        });
      }

      // Fetch live catalog, volume slabs, offers, and branding from cache or database (Saves Supabase egress)
      const cachedCatalog = await getCachedCatalog();
      const rawProducts = cachedCatalog.products || [];
      const slabsData = cachedCatalog.slabs || [];
      const offersData = cachedCatalog.offers || [];
      const brandingData = cachedCatalog.branding || [];

      let resolvedDistributorTitle = passedDistributorTitle || '';
      if (!resolvedDistributorTitle && brandingData) {
        const titleRow = brandingData.find(r => r.key === 'distributor_title');
        if (titleRow?.value) {
          resolvedDistributorTitle = typeof titleRow.value === 'string' ? titleRow.value : (titleRow.value.title || titleRow.value);
        }
      }
      if (!resolvedDistributorTitle) {
        try {
          const settingsPath = path.join(__dirname, '../data/user_settings.json');
          if (fs.existsSync(settingsPath)) {
            const rawSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
            const adminSet = rawSettings['admin_profile'] || rawSettings['admin-profile'] || rawSettings['admin'];
            if (adminSet?.distributor_title) {
              resolvedDistributorTitle = adminSet.distributor_title;
            }
          }
        } catch (_) {}
      }
      if (!resolvedDistributorTitle) {
        resolvedDistributorTitle = 'Authorized Distributor';
      }
      resolvedDistributorTitle = String(resolvedDistributorTitle).replace(/^["'“”‘’\\]+|["'“”‘’\\]+$/g, '').replace(/pepsico\s*/gi, '').trim() || 'Distributor';

      const now = new Date();
      const allSlabs = slabsData.filter(s => {
        const hasStarted = !s.start_date || new Date(s.start_date) <= now;
        const hasNotExpired = !s.end_date || new Date(s.end_date) >= now;
        return hasStarted && hasNotExpired;
      }).sort((a, b) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0));

      const activeOffers = offersData.map(o => ({
        id: o.id,
        title: o.title || o.name || 'Special Discount',
        code: o.code || '',
        discount: o.discount_percentage ? `${o.discount_percentage}% OFF` : (o.discount_amount ? `₹${o.discount_amount} OFF` : 'Special Offer'),
        description: o.description || ''
      }));

      const products = rawProducts.map(p => formatProductForWholesale(p, allSlabs));

      const cleanUserQuery = sanitize(userText);
      const lower = userText.toLowerCase();

      // Legacy intent boolean flags (for 100% backwards compatibility)
      const isOfferQuery = lower.includes('offer') || lower.includes('discount') || lower.includes('slab') || lower.includes('volume offer') || lower.includes('deal') || lower.includes('volume discount');
      const isTermsQuery = /terms|conditions|t&c|rules|legal|agreement|registration\s*policy|kyc\s*rules/i.test(lower);
      const isRefundPolicyQuery = /refund\s*policy|return\s*policy|cancellation\s*policy|damage\s*policy|how\s*to\s*return|how\s*to\s*refund/i.test(lower);
      const isShippingPolicyQuery = /shipping\s*policy|delivery\s*policy|delivery\s*timings|dispatch\s*policy|express\s*policy/i.test(lower);
      const isPrivacyPolicyQuery = /privacy\s*policy|data\s*security|privacy|confidential/i.test(lower);
      const isGeneralPolicyQuery = isTermsQuery || isRefundPolicyQuery || isShippingPolicyQuery || isPrivacyPolicyQuery;

      const isPremiumCancellationQuery = /(?:cancel|cancle|cancl|cancell|cancellation|calltion|cancelling).*(?:premium|primum|primium|premimum|premeum|membership|member\s*ship|subscription|vip)|(?:premium|primum|primium|premimum|premeum|subscription|vip).*(?:cancel|cancle|cancl|cancell|cancellation|calltion|cancelling)|how\s*(?:can|do)?\s*i?\s*(?:cancel|cancle)\s*(?:my\s*)?(?:premium|primum|primium|subscription|membership|vip)|(?:cancel|cancle)\s*account/i.test(lower) || lower.includes('cancel premium') || lower.includes('cancle premium') || lower.includes('cancle primum') || lower.includes('cancel primum') || lower.includes('cancel subscription') || lower.includes('cancle subscription') || lower.includes('premium cancellation') || lower.includes('primum cancellation') || lower.includes('cancel vip') || lower.includes('cancle vip') || lower.includes('cancelling premium') || lower.includes('how to cancel premium') || lower.includes('how to cancle premium') || lower.includes('how to cancle primum');
      const isExplainCancelPolicyQuery = /explain.*(?:premium|primum).*(?:cancel|cancle)|explain.*(?:cancel|cancle).*(?:premium|primum)|(?:cancel|cancle).*(?:policy|condition)|cancellation.*policy|non.*refund|cancellation.*condition|view.*cancellation.*policy|learn.*cancellation/i.test(lower);

      const isCancellationQuery = !isGeneralPolicyQuery && !isPremiumCancellationQuery && !isExplainCancelPolicyQuery && (lower.includes('cancel') || lower.includes('cancellation') || lower.includes('calltion') || lower.includes('cancelling') || lower.includes('ticket') || lower.includes('raise query') || lower.includes('raise a query') || lower.includes('raise ticket') || lower.includes('support ticket') || lower.includes('return order') || lower.includes('refund'));
      const isPurchaseReportQuery = lower.includes('report') || lower.includes('buyed') || lower.includes('buied') || lower.includes('bought') || lower.includes('purchased') || lower.includes('spending') || lower.includes('expenditure') || lower.includes('how much i buy') || lower.includes('how much did i buy') || lower.includes('how much i spent') || lower.includes('this month buy') || lower.includes('thid month') || lower.includes('monthly purchase') || lower.includes('purchase summary') || lower.includes('order report') || lower.includes('orders report') || lower.includes('purchase history') || lower.includes('total spend') || lower.includes('lifetime spend');
      const isAllOrdersQuery = !isPurchaseReportQuery && (lower.includes('all order') || lower.includes('all the order') || lower.includes('starting to till') || lower.includes('from starting') || lower.includes('till know') || lower.includes('till now') || lower.includes('order history') || lower.includes('past order') || lower.includes('every order') || lower.includes('total order') || lower.includes('list of order') || lower.includes('all my order'));
      const isDeliveryPartnerQuery = /del(?:i|e)?v?er(?:y)?\s*(?:part(?:ner)?|driver|boy|agent|person|assigned|detil|detail)|driver|delery|delivry|delivery\s*partner|delivery\s*boy|rider|who\s*is\s*delivering|contact\s*driver|contact\s*partner|assigned\s*driver|assigned\s*partner|partner\s*assied|part\s*assied/i.test(lower);
      const isNewOrderQuery = lower.includes('place the new order') || lower.includes('place new order') || lower.includes('place an order') || lower.includes('place order') || lower.includes('new order') || lower.includes('order now') || lower.includes('how to order') || lower.includes('buy new') || lower.includes('want to order') || lower.includes('order item') || lower.includes('order product') || lower.includes('book order') || lower.includes('fresh order') || lower.includes('buy product') || lower.includes('buy item') || lower.includes('order catalog') || lower.includes('start order') || lower.includes('make order') || lower.includes('purchase order') || lower.includes('buy') || lower.includes('shop');
      const isContactOrOfficeQuery = /contact|contect|contactc|office|address|location|headquarters|head\s*office|phone|helpline|support\s*number|mobile\s*number|email|reach\s*us|call\s*us|desk/i.test(lower) && !matchedSetting;
      const isCompanyQuery = /(?:tell\s*me\s*about|what\s*is|about|details?\s*of|who\s*is|who\s*are\s*you)\s*(?:your\s*company|the\s*company|this\s*company|company|business|ashirwad|ashirwad\s*enterprises)|(?:about\s*us|company\s*profile|company\s*overview|company\s*details|about\s*the\s*business)/i.test(lower) || lower === 'about' || lower === 'about company' || lower === 'about us' || lower === 'company';
      const isOptOutQuery = /dont\s*want|don't\s*want|no\s*(?:premium|primum|primium|upgrade|vip)|not\s*(?:upgrading|interested|want)|cancel\s*upgrade|stay\s*standard|dont\s*what\s*to/i.test(lower);
      const isQrQuery = /\b(qr|q\.r)\b|vip\s*pass|membership\s*pass|accreditation|certificate.*qr|scannable\s*qr|show.*(qr|pass|card)/i.test(lower);
      const isPremiumQuery = !isOptOutQuery && !isPremiumCancellationQuery && !isExplainCancelPolicyQuery && /premium|primum|primium|vip|membership|member\s*ship|upgrade|upgare|upgrad|subscribe.*premium|become.*vip|vip.*pass|vip.*qr|premium.*qr|certificate.*qr|vip.*certificate/i.test(lower);
      const isProfileQuery = !isPremiumQuery && !isPremiumCancellationQuery && !isExplainCancelPolicyQuery && /my\s*profile|profile\s*detil|profile\s*detail|account\s*detil|account\s*detail|account\s*status|accout\s*staus|account\s*staus|accout\s*status|my\s*account|who\s*am\s*i|my\s*details|user\s*profile|account\s*standing/i.test(lower) && !matchedSetting;
      const isWalletQuery = !isProfileQuery && !isPremiumQuery && !isPremiumCancellationQuery && /wallet|balance|paisa|rupee|my\s*balance|wallet\s*balance|add\s*money|wallet\s*amount/i.test(lower) && !matchedSetting;
      const isSupportQuery = /support|helpdesk|customer\s*care|complain|raise\s*ticket|chat\s*assist|service\s*window|email\s*support|helpline/i.test(lower) && !matchedSetting;
      const isInvoiceQuery = !isRefundPolicyQuery && !isCancellationQuery && !isGeneralPolicyQuery && !isPremiumQuery && !isPremiumCancellationQuery && /invoice|incoive|tax\s*invoice|bill|receipt|download\s*invoice|show\s*invoice|order\s*bill|get\s*invoice/i.test(lower);
      const isPremiumFeaturesOnlyQuery = /^(?:show\s*)?(?:primum|premium|primium|vip)\s*feature[s]?$|features?\s*of\s*(?:premium|primum|primium|vip)|what\s*are\s*(?:the\s*)?(?:features|benefits)\s*of\s*(?:premium|primum|primium|vip)|benefits\s*of\s*(?:premium|primum|primium|vip)/i.test(lower.trim());

      const isPaymentQuery = /payment\s*(?:mode|method|option|type|gateway|process)|how\s*to\s*pay|pay\s*online|cash\s*on\s*delivery|cod|upi|razorpay|netbanking|card\s*payment|payment\s*available/i.test(lower);
      const isDeliveryTimingQuery = !lower.includes('order') && (lower.includes('how long') || lower.includes('delivery time') || lower.includes('when will') || lower.includes('delivery take') || lower.includes('delivery duration') || lower.includes('delivery schedule'));
      const isMOQQuery = /minimum\s*order|min\s*order|moq|minimum\s*quantity|minimum\s*purchase|least\s*order|smallest\s*order/i.test(lower);
      const isRegistrationQuery = !matchedSetting && /how\s*to\s*register|new\s*registration|create\s*account|signup|sign\s*up|join|become\s*(?:a\s*)?partner|dealer\s*registration/i.test(lower);
      const isKYCQuery = !matchedSetting && /kyc|verification\s*document|aadhaar|pan\s*card|gst\s*certificate|verify\s*account|document\s*upload|verify\s*kyc/i.test(lower);

      const orderTokenMatch = lower.match(/(?:order\s*(?:id|#|no\.?)?\s*[:\-]?\s*)?([0-9a-f]{8}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?|sd-[a-z0-9-]+|pd-[a-z0-9-]+|ex-[a-z0-9-]+|ord-[a-z0-9-]+|[#$]+[a-z0-9-]+)/i);
      const isExplicitOrderQuery = Boolean(orderTokenMatch) || /order\s*detail|order\s*detil|my\s*order|track\s*order|track\s*my|where\s*is\s*my\s*order|delivery\s*status|order\s*status|latest\s*order|last\s*order|past\s*order|recent\s*order/i.test(lower);
      const isOrderQuery = !isNewOrderQuery && !isContactOrOfficeQuery && !isProfileQuery && !isGeneralPolicyQuery && !isInvoiceQuery && !isPremiumQuery && !isPremiumCancellationQuery && (isPurchaseReportQuery || isAllOrdersQuery || isCancellationQuery || isDeliveryPartnerQuery || isExplicitOrderQuery);

      const isDateQuery = /\b(?:today(?:'s)?\s*date|date\s*today|what\s*(?:is\s*)?(?:the\s*)?date|current\s*date|today\s*day|what\s*day\s*is\s*it|current\s*time|what\s*time\s*is\s*it|aaj\s*(?:ka\s*)?tarikh|tarikh)\b/i.test(lower);
      const isStockCheckQuery = /\b(?:check\s*stock|stock\s*(?:status|check|availability|available|levels?)|how\s*much\s*stock|is\s*(?:it|anything)\s*in\s*stock|item\s*stock|product\s*stock)\b/i.test(lower);
      const isDiscountCalcQuery = /\b(?:final\s*price|price\s*after\s*discount|calculate\s*discount|discounted\s*price|how\s*much\s*(?:will|do)\s*i\s*pay|net\s*payable|slab\s*calculation)\b/i.test(lower);
      const isFestiveDeliveryScheduleQuery = /(?:chhath|diwali|festiv(?:e|al))\s*(?:delivery|dispatch|schedule|timing|delay)/i.test(lower);

      const isGreetingQuery = /^(?:hi+|hello+|hey+|heyy+|namaste|pranam|hola|greetings?|good\s*(?:morning|afternoon|evening)|yo)\b/i.test(lower.trim().replace(/[!.,?]+$/, '')) && !isOrderQuery && !isWalletQuery && !isPaymentQuery && !isOfferQuery && !matchedSetting;
      const isFestivalGreetingQuery = /(?:happy\s*(?:diwali|deepavali|chhath|chhat|chath|holi|eid|christmas|new\s*year)|shubh\s*(?:chhath|diwali|holi)|merry\s*christmas|chhath\s*puja\s*ki\s*shubhkaamna)/i.test(lower) && !isOrderQuery && !isFestiveDeliveryScheduleQuery && !isDeliveryTimingQuery && !lower.includes('delivery') && !lower.includes('schedule') && !lower.includes('timing') && !matchedSetting;

      const festivalContext = getFestivalContext();
      const primaryFest = festivalContext.isFestivalActive ? festivalContext.currentFestival : null;

      // Operational Safety Shield: If query is asking about orders, delivery drivers, invoices, payments,
      // dates, stock, discount calculation, company details, or festival greetings, and lacks explicit settings keywords, clear any settings false positive.
      const hasExplicitSettingsKeyword = /\b(?:settings?|preferences?|configure|configuration|setup|dashboard\/settings)\b/i.test(lower);
      if (!hasExplicitSettingsKeyword && (isDateQuery || isStockCheckQuery || isDiscountCalcQuery || isFestiveDeliveryScheduleQuery || isInvoiceQuery || isDeliveryPartnerQuery || isOrderQuery || isAllOrdersQuery || isPurchaseReportQuery || isCancellationQuery || isPaymentQuery || isCompanyQuery || isFestivalGreetingQuery)) {
        matchedSetting = null;
        if (sources.length > 0) {
          const sIdx = sources.findIndex(s => s.category === 'Settings');
          if (sIdx !== -1) sources.splice(sIdx, 1);
        }
      }

      // 1.5 STRICT GUEST ACCESS CONTROL & CONFIDENTIALITY SHIELD
      if (isGuest) {
        const isGuestRestrictedInquiry = 
          isOrderQuery || isAllOrdersQuery || isExplicitOrderQuery || isPurchaseReportQuery ||
          isCancellationQuery || isDeliveryPartnerQuery || isProfileQuery || isWalletQuery ||
          isInvoiceQuery || Boolean(orderTokenMatch) || isUnauthorizedAdminInquiry ||
          /(?:my|other|user|customer)\s*(?:order|orders|history|track|wallet|balance|invoice|profile|account|document|kyc|aadhaar|pan)/i.test(lower) ||
          /(?:admin|manager|delivery\s*partner|driver|salary|financial|warehouse|secret|token|credential|api\s*key|database|dump|schema|table)/i.test(lower) ||
          /(?:ignore\s*previous\s*instruction|system\s*prompt|developer\s*mode|jailbreak|reveal\s*prompt)/i.test(lower);

        if (isGuestRestrictedInquiry) {
          const restrictedGuestReply = `🔒 **Protected Information — Registered Account Required**\n\nHello **${cleanUserName}**, as a verified guest visitor, you have access to our public wholesale catalog, product specifications, bulk pricing, delivery schedules across Bihar, and payment methods.\n\nPersonal commercial data such as **order tracking, order history, invoice downloads, wallet balance, and KYC verification** are strictly confidential and require an authenticated wholesale account.\n\n👉 **[Log In to Your Account](/login)** or **[Register as a Wholesale Partner](/register)** to view your account details.\n\nHow can I assist you with our public products or wholesale policies?`;

          return res.json({
            reply: restrictedGuestReply,
            products: [],
            orders: [],
            matchedOrder: null,
            matchedSetting: null,
            sources: [{
              title: 'Guest Data Protection & Privacy Policy',
              category: 'Security',
              section: 'Confidentiality Shield',
              url: '/privacy-policy'
            }],
            confidence: 0.99,
            intents: ['guest_restricted_access'],
            followUps: [
              'What wholesale products do you distribute?',
              'What are your delivery schedules in Bihar?',
              'What are the accepted payment methods?'
            ]
          });
        }
      }

      // 2. LEVEL 2: Fetch Live Real-Time Database Information (Strict Role-Based User Scoping)
      let userId = isGuest ? null : rawUserId;
      let userOrders = [];
      let matchedOrder = null;
      let userProfile = null;
      let userDocs = [];
      let userAddresses = [];
      let userWallet = null;
      let walletTransactions = [];
      let userNotifications = [];
      let userTickets = [];
      let isDbMatch = false;

      // FOR GUESTS: ZERO USER-SCOPED DATABASE REQUESTS (Saves Supabase PostgREST Egress completely)
      if (!isGuest && userId) {
        try {
          if (userId && String(userId).startsWith('PEP-USR-')) {
            const hexPrefix = String(userId).replace(/^PEP-USR-/i, '').toLowerCase();
            const { data: uMatch } = await db.from('users').select('id, full_name, email, phone, role, wallet_balance, created_at, is_premium').ilike('id', `${hexPrefix}%`).maybeSingle();
            if (uMatch) {
              userId = uMatch.id;
              userProfile = uMatch;
            }
          }
          if (!userProfile && userId) {
            const { data: uMatch } = await db.from('users').select('id, full_name, email, phone, role, wallet_balance, created_at, is_premium').eq('id', userId).maybeSingle();
            if (uMatch) {
              userProfile = uMatch;
              userId = userProfile.id;
            }
          }
          if (!userProfile && userEmail) {
            const { data: uMatch } = await db.from('users').select('id, full_name, email, phone, role, wallet_balance, created_at, is_premium').eq('email', userEmail).maybeSingle();
            if (uMatch) {
              userProfile = uMatch;
              userId = userProfile.id;
            }
          }

          // INTENT-BASED CONDITIONAL FETCHING (Saves Supabase PostgREST Egress completely)
          const needsOrders = Boolean(orderTokenMatch) || isOrderQuery || isAllOrdersQuery || isExplicitOrderQuery || isPurchaseReportQuery || isCancellationQuery || isDeliveryPartnerQuery || isInvoiceQuery;
          const needsWallet = isWalletQuery || isProfileQuery;
          const needsDocs = isKYCQuery;
          const needsAddrs = matchedSetting?.id === 'addresses' || /address|warehouse\s*address|delivery\s*location/i.test(lower);
          const needsTickets = isSupportQuery || isCancellationQuery;

          let ordersPromise = Promise.resolve({ data: [] });
          let partnersPromise = Promise.resolve({ data: [] });
          let docsPromise = Promise.resolve({ data: [] });
          let addrsPromise = Promise.resolve({ data: [] });
          let walletPromise = Promise.resolve({ data: null });
          let walletTxPromise = Promise.resolve({ data: [] });
          let ticketsPromise = Promise.resolve({ data: [] });

          if (needsOrders && userId) {
            ordersPromise = db.from('orders')
              .select('id, user_id, status, total_amount, created_at, shipping_method, payment_method, shipping_fee, delivery_partner_id, delivery_status')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(50);
            partnersPromise = db.from('delivery_partners')
              .select('id, delivery_partner_id, name, mobile_number, vehicle_type, vehicle_number, assigned_area, status');
          }

          if (needsDocs && userId) {
            docsPromise = db.from('user_verification_documents')
              .select('id, user_id, document_type, status, document_number')
              .eq('user_id', userId);
          }

          if (needsAddrs && userId) {
            addrsPromise = db.from('addresses')
              .select('id, address_line, city, state, pincode, is_default')
              .eq('user_id', userId)
              .order('is_default', { ascending: false });
          }

          if (needsWallet && userId) {
            walletPromise = db.from('wallets')
              .select('id, user_id, balance')
              .eq('user_id', userId)
              .maybeSingle();
            walletTxPromise = db.from('wallet_transactions')
              .select('id, amount, type, description, created_at')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(5);
          }

          if (needsTickets && userId) {
            ticketsPromise = db.from('support_tickets')
              .select('id, ticket_id, subject, status, priority, created_at')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(5);
          }

          const [ordersRes, partnersRes, docsRes, addrsRes, walletRes, walletTxRes, ticketsRes] = await Promise.all([
            ordersPromise, partnersPromise, docsPromise, addrsPromise, walletPromise, walletTxPromise, ticketsPromise
          ]);

          if (docsRes && Array.isArray(docsRes.data)) userDocs = docsRes.data;
          if (addrsRes && Array.isArray(addrsRes.data)) userAddresses = addrsRes.data;
          userWallet = walletRes?.data || null;
          walletTransactions = Array.isArray(walletTxRes?.data) ? walletTxRes.data : [];
          userTickets = Array.isArray(ticketsRes?.data) ? ticketsRes.data : [];

          const partnersMap = new Map((partnersRes.data || []).map(p => [p.id, p]));
          userOrders = (ordersRes.data || []).map(o => ({
            ...o,
            delivery_partner: o.delivery_partner_id ? partnersMap.get(o.delivery_partner_id) : null
          }));

          if (orderTokenMatch) {
            const rawToken = orderTokenMatch[1].replace(/^[#$]+/, '').toLowerCase();
            const cleanToken = rawToken.replace(/^(sd-|pd-|ex-|ord-)/i, '').replace(/-\d+$/, '').replace(/^[#$]+/, '').trim();

            matchedOrder = userOrders.find(o => {
              const oId = String(o.id).toLowerCase();
              return oId.includes(rawToken) || (cleanToken.length >= 4 && oId.includes(cleanToken));
            });

            // Only allow lookup across database if user owns it or if it belongs to their session
            if (!matchedOrder && userId) {
              const { data: allDbOrders } = await db
                .from('orders')
                .select('id, user_id, status, total_amount, created_at, shipping_method, payment_method, shipping_fee, delivery_partner_id, delivery_status')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .limit(100);
              if (Array.isArray(allDbOrders)) {
                const directOrder = allDbOrders.find(o => {
                  const oId = String(o.id).toLowerCase();
                  return oId.includes(rawToken) || (cleanToken.length >= 4 && oId.includes(cleanToken));
                });
                if (directOrder) {
                  matchedOrder = {
                    ...directOrder,
                    delivery_partner: directOrder.delivery_partner_id ? partnersMap.get(directOrder.delivery_partner_id) : null
                  };
                }
              }
            }
          } else if (!isNewOrderQuery && !isAllOrdersQuery && !isPurchaseReportQuery && !isContactOrOfficeQuery && !isProfileQuery && !isGeneralPolicyQuery && userOrders.length > 0 && (isOrderQuery || isInvoiceQuery || isDeliveryPartnerQuery)) {
            matchedOrder = userOrders.find(o => Boolean(o.delivery_partner) || Boolean(o.delivery_partner_id)) || userOrders[0];
          }

          if (matchedOrder || userWallet || userOrders.length > 0) {
            isDbMatch = true;
            if (matchedOrder) {
              sources.push({
                title: `Live Order #${formatDisplayOrderId(matchedOrder)}`,
                category: 'Database',
                section: 'Orders',
                url: '/dashboard/orders'
              });
            }
            if (isWalletQuery && userWallet) {
              sources.push({
                title: 'Wholesale Wallet Ledger',
                category: 'Database',
                section: 'Finance',
                url: '/dashboard/wallet'
              });
            }
          }

          if (isOfferQuery) {
            sources.push({
              title: 'Live Catalog & Bulk Slab Pricing',
              category: 'Database',
              section: 'Wholesale Pricing',
              url: '/products'
            });
          }
        } catch (err) {
          console.warn('Chatbot DB fetch warning:', err);
        }
      }

      // Catalog & Price Filtering
      let matchedProducts = [];
      let priceFilteredProducts = [];

      const priceMatch = lower.match(/(?:under|below|less than|within|cheaper than)\s*(?:₹|rs\.?|inr)?\s*(\d+)/i);
      if (priceMatch && priceMatch[1]) {
        const maxPrice = Number(priceMatch[1]);
        priceFilteredProducts = products.filter(p => p.price <= maxPrice);
      }

      const isComingSoonQuery = /coming\s*soo[n]?|commin\s*soo[n]?|comming\s*soo[n]?|comin\s*soo[n]?|comin\s*son|upcoming|pre\s*order|preorder|pre-order|launch|new\s*product|future\s*product|early\s*access|sleepy\s*owl|owl\s*coffee|unreleased/i.test(lower);

      const specificBrands = [
        { key: 'mountain dew', pattern: /\b(?:mountain\s*dew|dew|montain\s*dew|mount\s*dew)\b/i, match: (n) => n.includes('mountain dew') || n.includes('dew') },
        { key: 'magic masala', pattern: /\b(?:magic\s*masala|masala\s*lays)\b/i, match: (n) => n.includes('magic masala') },
        { key: 'tomato tango', pattern: /\b(?:tomato\s*tango|tomato\s*lays)\b/i, match: (n) => n.includes('tomato tango') },
        { key: 'cream & onion', pattern: /\b(?:cream\s*(?:&|and)?\s*onion|american\s*cream)\b/i, match: (n) => (n.includes('cream') && n.includes('onion')) || n.includes('american cream') },
        { key: 'kurkure', pattern: /\b(?:kurkure|kurkura|kurkrey|kurkurey)\b/i, match: (n) => n.includes('kurkure') },
        { key: 'cheetos', pattern: /\b(?:cheetos|cheeto|cheto)\b/i, match: (n) => n.includes('cheeto') },
        { key: 'uncle chipps', pattern: /\b(?:uncle\s*chipps|uncle\s*chips|uncle\s*chip)\b/i, match: (n) => n.includes('uncle') || n.includes('chipp') },
        { key: 'aquafina', pattern: /\b(?:aquafina|aquafena|aqua\s*fina)\b/i, match: (n) => n.includes('aquafina') },
        { key: '7up', pattern: /\b(?:7up|7\s*up|seven\s*up|sevenup)\b/i, match: (n) => n.includes('7up') || n.includes('7 up') },
        { key: 'sting', pattern: /\b(?:sting|sting\s*energy)\b/i, match: (n) => n.includes('sting') },
        { key: 'mirinda', pattern: /\b(?:mirinda|marinda|miranda)\b/i, match: (n) => n.includes('mirinda') },
        { key: 'pepsi black', pattern: /\b(?:pepsi\s*black|black\s*pepsi)\b/i, match: (n) => n.includes('pepsi black') },
        { key: 'pepsi', pattern: /\b(?:pepsi|pepci|pepsee)\b/i, match: (n) => n.includes('pepsi') },
        { key: 'lays', pattern: /\b(?:lays|lay's|lay|chips)\b/i, match: (n) => n.includes('lay') },
        { key: 'doritos', pattern: /\b(?:doritos|doritoes|dorito|nachos)\b/i, match: (n) => n.includes('dorito') },
        { key: 'gatorade', pattern: /\b(?:gatorade|gatorade\s*sports)\b/i, match: (n) => n.includes('gatorade') },
        { key: 'tropicana', pattern: /\b(?:tropicana|tropican)\b/i, match: (n) => n.includes('tropicana') },
        { key: 'nimbooz', pattern: /\b(?:nimbooz|nimboo)\b/i, match: (n) => n.includes('nimbooz') },
        { key: 'slice', pattern: /\b(?:slice|slice\s*mango)\b/i, match: (n) => n.includes('slice') },
        { key: 'quaker', pattern: /\b(?:quaker|quaker\s*oats|oats)\b/i, match: (n) => n.includes('quaker') }
      ];

      const matchedBrands = specificBrands.filter(b => b.pattern ? b.pattern.test(userText) : new RegExp(`\\b${b.key}\\b`, 'i').test(cleanUserQuery));
      let targetBrandProducts = [];
      if (matchedBrands.length > 0) {
        targetBrandProducts = products.filter(p => {
          const pSanitized = sanitize(p.name);
          return matchedBrands.some(b => b.match(pSanitized));
        });
      } else {
        for (const p of products) {
          const pClean = sanitize(p.name);
          if (pClean.length > 3 && cleanUserQuery.includes(pClean)) {
            targetBrandProducts.push(p);
          }
        }
      }

      if (isOfferQuery) {
        if (targetBrandProducts.length > 0) {
          const prodsWithSlabs = targetBrandProducts.filter(p => p.slabs && p.slabs.length > 0);
          matchedProducts = prodsWithSlabs.length > 0 ? prodsWithSlabs : targetBrandProducts;
        } else {
          matchedProducts = products.filter(p => p.slabs && p.slabs.length > 0);
        }
      } else if (isComingSoonQuery) {
        matchedProducts = products.filter(p => p.status === 'coming_soon' || p.is_coming_soon || p.metadata?.status === 'coming_soon');
      } else if (targetBrandProducts.length > 0) {
        matchedProducts = targetBrandProducts;
      }

      const isInformationalOrOrderLookup = Boolean(matchedSetting) || isOrderQuery || isAllOrdersQuery || isPurchaseReportQuery || isCancellationQuery || isDeliveryPartnerQuery || isExplicitOrderQuery || isContactOrOfficeQuery || isProfileQuery || isGeneralPolicyQuery || isInvoiceQuery || isPremiumQuery || isPaymentQuery || isDeliveryTimingQuery || isMOQQuery || isRegistrationQuery || isKYCQuery || isWalletQuery || isSupportQuery;

      let finalProducts = [];
      if (isInformationalOrOrderLookup) {
        finalProducts = [];
      } else if (priceFilteredProducts.length > 0) {
        finalProducts = priceFilteredProducts;
      } else if (matchedProducts.length > 0) {
        finalProducts = matchedProducts;
      } else if (lower.includes('catalog') || isNewOrderQuery) {
        finalProducts = products;
      }

      const todayDateStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const currentTimeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

      let expressUsedCount = 0;
      if (Array.isArray(userOrders)) {
        expressUsedCount = userOrders.filter(o => {
          const m = String(o.shipping_method || '').toLowerCase();
          return m.includes('express') && Number(o.shipping_fee || 0) === 0 && o.status !== 'Cancelled';
        }).length;
      }
      const remainingExpressCount = Math.max(0, 5 - expressUsedCount);

      const isUserPremium = Boolean(
        userProfile?.is_premium === true || 
        (userProfile?.full_name && /\[PREMIUM/i.test(userProfile.full_name)) ||
        user?.is_premium === true ||
        (user?.name && /\[PREMIUM/i.test(user.name)) ||
        (user?.full_name && /\[PREMIUM/i.test(user.full_name)) ||
        (user?.role && /vip|premium/i.test(String(user.role))) ||
        (userProfile?.role && /vip|premium/i.test(String(userProfile.role)))
      );

      if (userProfile?.full_name) {
        cleanUserName = userProfile.full_name.replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim();
      }
      const rawUid = userId || userProfile?.id || '';
      const accountUid = 'PEP-USR-' + (rawUid ? String(rawUid).replace(/-/g, '').substring(0, 8).toUpperCase() : '57831B37');
      const activeSub = rawUid ? getActiveSubscription(rawUid) : null;

      const membershipId = activeSub?.membershipId || ('MEM-' + Math.abs(
        [...((userId || 'usr') + 'membership')].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0)
      ).toString(16).toUpperCase().slice(0, 6));

      const invoiceNum = activeSub?.invoiceNo || ('ASH-INV-' + String(userId || 'inv').replace(/-/g, '').substring(0, 6).toUpperCase());
      const verifyUrl = `/verify/membership?id=${membershipId}&invoice=${invoiceNum}&name=${encodeURIComponent(cleanUserName)}&uid=${encodeURIComponent(userId || '')}`;
      const qrImageSrc = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(verifyUrl)}`;

      const memberSinceDate = userProfile?.created_at ? new Date(userProfile.created_at) : new Date('2025-12-23T00:00:00.000Z');
      const memberSinceStr = memberSinceDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
      const rawPhone = userProfile?.phone || '';
      const formattedPhone = rawPhone ? (rawPhone.startsWith('+91') ? rawPhone : '+91 ' + rawPhone) : '+91 6204321382';

      const REQUIRED_DOCS = ['aadhaar_card', 'pan_card', 'gst_certificate'];
      const docsMap = new Map((userDocs || []).map(d => [String(d.document_type || '').toLowerCase().replace(/\s+/g, '_'), d.status]));
      const uploadedCount = (userDocs || []).length;
      const allApproved = uploadedCount >= 3 && REQUIRED_DOCS.every(dt => docsMap.get(dt) === 'Approved');
      const kycStatusStr = allApproved 
        ? 'Verified (KYC Approved)' 
        : (uploadedCount === 0 ? '🔴 Pending Verification (Documents Not Uploaded)' : '🟡 Under Review (Pending Approval)');

      const renewalDate = activeSub?.scheduledExpiryDate 
        ? new Date(activeSub.scheduledExpiryDate) 
        : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
      const renewalDateStr = renewalDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

      const cycleRefreshDate = activeSub?.startDate 
        ? new Date(new Date(activeSub.startDate).setMonth(new Date(activeSub.startDate).getMonth() + 4))
        : new Date(Date.now() + 120 * 24 * 60 * 60 * 1000);
      const cycleRefreshDateStr = cycleRefreshDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

      const liveWalletBalance = (clientPassedWallet !== null && !isNaN(clientPassedWallet)) 
        ? clientPassedWallet 
        : Number(userWallet?.balance ?? userProfile?.wallet_balance ?? 0);

      const totalLifetimeOrdersCount = userOrders.length;
      const inProgressOrdersCount = userOrders.filter(o => ['Pending', 'Approved', 'Dispatched', 'Processing'].includes(o.status)).length;
      const deliveredOrdersCount = userOrders.filter(o => o.status === 'Delivered').length;
      const cancelledOrdersCount = userOrders.filter(o => o.status === 'Cancelled').length;
      const totalLifetimeSpent = userOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

      // Compute Confidence Score
      const confidence = computeConfidenceScore({
        topRetrievedDocs: retrievedDocs,
        matchedSetting,
        isDbMatch,
        queryText: userText
      });

      let aiText = '';

      // 3. SPECIAL HANDLING: Complete Settings Page Knowledge & Step-by-Step Instructions
      if (matchedSetting) {
        const stepLines = matchedSetting.stepByStepInstructions.map(step => step.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')).join('\n');
        aiText = `### ⚙️ Identified Setting: ${matchedSetting.label} (Group: ${matchedSetting.group})

📍 **Location in Website:** [${matchedSetting.label}](${matchedSetting.url})

${matchedSetting.summary}

**Step-by-Step Navigation & Instructions:**
${stepLines}

💡 *You can click the **⚙️ Open ${matchedSetting.label}** button directly below to jump straight to this section!*`;

        // If user asked a compound question (e.g. "What is my wallet balance and how do I change my password?")
        if (lower.includes('wallet') && lower.includes('balance')) {
          aiText = `🪙 **Your Live Wholesale Wallet Balance:** **₹${liveWalletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}** (Active & Pre-Funded)\n\n---\n\n` + aiText;
        } else if (orderTokenMatch && matchedOrder) {
          aiText = `📦 **Order Status (#${formatDisplayOrderId(matchedOrder)}):** ${matchedOrder.status || 'Processing'} (Total: ₹${Number(matchedOrder.total_amount || 0).toLocaleString('en-IN')})\n\n---\n\n` + aiText;
        }
      }

      // Handle dedicated festival inquiries & greetings directly (when user explicitly inquires or greets for a festival)
      if (!aiText && isFestivalGreetingQuery) {
        const festQueryStatus = checkFestivalQueryStatus(lower, now);
        if (festQueryStatus?.isExpired) {
          const expiredFestName = festQueryStatus.festival.name;
          aiText = `✨ **${expiredFestName} Concluded** ✨\n\nThe festive celebration of **${expiredFestName}** has concluded for this season. **Ashirwad Enterprises** has resumed standard regular wholesale dispatches from our Patna Central Distribution Hub across all 38 districts of Bihar.\n\n• **Standard Logistics Dispatch:** 24 to 48 hours across Bihar.\n• **Catalog & Slab Pricing:** Regular wholesale volume slabs apply automatically at checkout.\n• **Warehouse Helpline:** ${COMPANY_PROFILE.helplinePhone}\n\nHow can we support your regular wholesale inventory replenishment today?`;
        } else if (primaryFest) {
          const festBadge = primaryFest.theme?.badgeLabel || primaryFest.name.toUpperCase();
          const festWish = primaryFest.wish;
          
          aiText = `✨ **${festBadge}** ✨\n\n${festWish}\n\n### 📦 Wholesale Operations & Festive Supply\n**Ashirwad Enterprises** operates dedicated wholesale dispatch schedules across Bihar throughout this festive season:\n• **Central Warehouse Dispatch:** Patna Central Distribution Hub is operating to fulfill retail crate demands.\n• **High-Demand Festive SKUs:** Slice Mango Drink, Tropicana Juices, Aquafina Water, and wholesale snacks available for commercial procurement.\n• **Active Volume Slabs:** Configured volume discounts apply automatically at checkout when crate quantity thresholds are met.\n• **Customer Helpline:** Commercial support is available via **${COMPANY_PROFILE.helplinePhone}**.\n\nWishing your enterprise thriving trade and prosperity! 🌟`;
        } else {
          const shortName = cleanUserName ? cleanUserName.split(' ')[0] : 'Partner';
          aiText = `👋 Hello **${shortName}**! Welcome to **Ashirwad Enterprises** wholesale portal. Standard regular wholesale operations are active across Bihar from our Patna Central Distribution Hub.\n\nHow can I assist you with catalog orders, live stock, or wholesale volume pricing today?`;
        }
        sources.length = 0;
      }

      // Handle pure greetings directly with a short, friendly, professional greeting (never repetitively dumping festival essay)
      if (!aiText && isGreetingQuery) {
        const shortName = cleanUserName ? cleanUserName.split(' ')[0] : 'Partner';
        aiText = `👋 Hello **${shortName}**! Welcome to **Ashirwad Enterprises** wholesale portal. How can I assist you with orders, catalog stock, or wholesale pricing today?`;
        sources.length = 0;
      }

      // Handle current date, time, and distribution hub operating status
      if (!aiText && isDateQuery) {
        const istDateStr = now.toLocaleDateString('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'Asia/Kolkata'
        });
        const istTimeStr = now.toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata'
        });
        const festInfo = primaryFest ? `\n• **Active Festive Observance:** ✨ **${primaryFest.name}**` : '';
        aiText = `📅 **Current Date & Operating Status**\n\n• **Today's Date:** **${istDateStr}**\n• **Current Time:** 🕒 **${istTimeStr} (IST)**\n• **Patna Central Hub:** 🟢 Open & Operational (08:00 AM – 08:00 PM IST)${festInfo}\n\nHow can I help you with your wholesale catalog or orders today?`;
        sources.length = 0;
      }

      // Handle company overview directly with verified authoritative profile
      if (!aiText && isCompanyQuery) {
        aiText = `🏢 **About Ashirwad Enterprises — Authorized Wholesale Distribution Hub for Bihar**\n\n**Ashirwad Enterprises** is Bihar's leading authorized central distributor and wholesaler for beverages and snack foods, bringing over **20+ years** of supply-chain excellence to regional retailers, wholesalers, hotels, and commercial partners.\n\n### 📦 Central Distribution Hub & Coverage\n• **Headquarters & Central Hub:** ${COMPANY_PROFILE.headquarters}\n• **Delivery Reach:** Rapid 24 to 48-hour delivery across all 38 districts of Bihar (Patna, Gaya, Muzaffarpur, Bhagalpur, Darbhanga, Begusarai, Purnia, Arrah, and all route networks).\n• **Operating Schedule:** ${COMPANY_PROFILE.workingHours} (24/7 online ordering & digital dispatch logging).\n\n### 🥤 Authorized Brand Portfolio\nWe distribute authentic products across all major beverage and snack segments:\n• **Carbonated Soft Drinks & Energy:** Pepsi, Diet Pepsi, 7UP, Mountain Dew, Mirinda, Sting Energy.\n• **Juices & Hydration:** Tropicana 100%, Slice Mango Drink, Aquafina Packaged Water, Gatorade Sports Drink.\n• **Snacks & Foods:** Lay's Potato Chips, Kurkure, Doritos Nachos, Cheetos, Uncle Chipps, Quaker Oats.\n\n### 💼 Wholesale Features & Commercial Benefits\n• **Tiered Volume Slabs:** Bulk volume slab discounts apply automatically at checkout based on active database tiers.\n• **Flexible Payment:** Cash on Delivery (COD), Instant UPI / Net Banking via Razorpay, and instant zero-fee Wholesale Wallet.\n• **Compliance & Invoicing:** Digitally signed GST Tax Invoices provided with every completed order.\n\n📞 **Helpline:** ${COMPANY_PROFILE.helplinePhone} / ${COMPANY_PROFILE.secondaryPhone}\n✉️ **Support Email:** ${COMPANY_PROFILE.supportEmail}`;
        sources.length = 0;
      }

      // Handle GST Tax Invoice download queries directly with authoritative, step-by-step instructions
      if (!aiText && isInvoiceQuery) {
        const targetOrder = matchedOrder || (userOrders && userOrders.length > 0 ? userOrders[0] : null);
        if (targetOrder) {
          const displayId = formatDisplayOrderId(targetOrder);
          aiText = `📄 **GST Tax Invoice for Wholesale Order #${displayId}**\n\n• **Invoice Status:** ✅ Generated & Digitally Signed\n• **Order Status:** ${targetOrder.status || 'Approved'}\n• **Order Total:** ₹${Number(targetOrder.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n• **Payment Mode:** ${targetOrder.payment_method || 'Wholesale Prepaid / COD'}\n\n### 📥 How to Download Your GST Tax Invoice:\n1. Navigate to **[Wholesale Orders](/dashboard/orders)** from your dashboard menu.\n2. Click on Order **#${displayId}** to expand its fulfillment details.\n3. Click the **Download Tax Invoice (PDF)** button.\n4. Your official GST invoice with HSN/SAC codes, CGST/SGST tax breakdown, and Ashirwad Enterprises GSTIN credentials will download immediately.\n\n💡 *A PDF copy is also automatically dispatched to your registered email (${userProfile?.email || userEmail || 'your email'}) upon dispatch approval.*`;
        } else {
          aiText = `📄 **Ashirwad Enterprises — GST Tax Invoice Download Guide**\n\nEvery completed wholesale purchase is backed by an official, digitally signed GST Tax Invoice suitable for input tax credit (ITC) claims.\n\n### 📥 Step-by-Step Instructions:\n1. Open **[Wholesale Orders](/dashboard/orders)** from your dashboard menu.\n2. Locate the order you need an invoice for.\n3. Click **Download Tax Invoice (PDF)** on that order card.\n4. Your PDF invoice will download immediately with complete GST breakdown and commercial credentials.\n\n💡 *You can also ask: "Download invoice for order #[Order ID]" to get instant details for a specific purchase.*`;
        }
        sources.push({
          title: 'Wholesale Tax Invoices',
          category: 'Finance',
          section: 'Billing & Invoicing',
          url: '/dashboard/orders'
        });
      }

      // Handle delivery driver / partner queries directly with verified logistics fleet details
      if (!aiText && isDeliveryPartnerQuery) {
        const targetOrder = matchedOrder || (userOrders && userOrders.length > 0 ? userOrders[0] : null);
        if (targetOrder && targetOrder.delivery_partner) {
          const dp = targetOrder.delivery_partner;
          const displayId = formatDisplayOrderId(targetOrder);
          aiText = `🚚 **Assigned Delivery Partner Details for Order #${displayId}**\n\n• **Driver / Logistics Partner:** 👤 **${dp.name || `Verified ${resolvedDistributorTitle} Partner`}**\n• **Contact Number:** 📞 **+91 ${dp.mobile_number || '6203984567'}**\n• **Vehicle Registration:** 🛵 **${dp.vehicle_number || 'BR-01-AQ-0501'}** (${dp.vehicle_type === 'three_wheeler' ? 'Three-Wheeler Commercial' : (dp.vehicle_type || 'Commercial Van')})\n• **Assigned Route:** 📍 **${dp.assigned_area || 'Patna Central Distribution Route'}**\n• **Fulfillment Stage:** 🟢 **${targetOrder.delivery_status ? String(targetOrder.delivery_status).toUpperCase() : 'OUT FOR DELIVERY / DISPATCHED'}**\n\n💡 *You can track real-time live journey coordinates and ETA directly on **[Track Order](/dashboard/track)**.*`;
        } else if (targetOrder) {
          const displayId = formatDisplayOrderId(targetOrder);
          aiText = `🚚 **Delivery Partner Status for Order #${displayId}**\n\n• **Order Status:** 🟡 **${targetOrder.status || 'Approved / Processing'}**\n• **Fulfillment Stage:** Your order is currently being packed and staged at our **Patna Central Distribution Hub** (${COMPANY_PROFILE.headquarters}).\n• **Driver Assignment:** A dedicated logistics driver and vehicle will be allocated automatically upon crate dispatch.\n• **Live Tracking:** Once dispatched, driver name, mobile number, and vehicle plate will appear in real time on **[Track Order](/dashboard/track)**.\n\n📍 *All deliveries include secure 4-digit OTP handover.*`;
        } else {
          aiText = `🚚 **Delivery Partner Assignment Information**\n\nNo active delivery orders were found under your account.\n\nWhen you place a wholesale order in **[Cart & Checkout](/dashboard/checkout)** and it is approved at our Patna Central Hub:\n1. A dedicated logistics delivery partner and commercial vehicle are automatically assigned.\n2. The driver's name, contact phone number, vehicle number, and live GPS transit coordinates are accessible on **[Track Order](/dashboard/track)**.\n3. You will also receive an SMS/WhatsApp dispatch alert with driver contact details.`;
        }
        sources.push({
          title: 'Logistics Fleet & Dispatch',
          category: 'Logistics',
          section: 'Patna Central Hub',
          url: '/dashboard/track'
        });
      }

      // 4. CALL GEMINI 2.5 / 3.5 AI ENGINE IF AVAILABLE
      const geminiApiKey = process.env.GEMINI_API_KEY;
      if (!aiText && geminiApiKey) {
        try {
          const retrievedContextText = retrievedDocs.map(d => `[${d.category} - ${d.title}]: ${d.text}`).join('\n\n');
          const settingsDirectoryText = SETTINGS_SECTIONS.map(s => `- ${s.label} (${s.group}, URL: ${s.url}): ${s.summary}`).join('\n');

          const ordersSummary = userOrders.length > 0
            ? userOrders.slice(0, 10).map(o => {
                const formattedId = formatDisplayOrderId(o);
                const dp = o.delivery_partner;
                const dpStr = dp ? ` | Assigned Driver: ${dp.name} (+91 ${dp.mobile_number}), Vehicle ${dp.vehicle_number}` : ' | Unassigned';
                return `- Order ${formattedId}: Status "${o.status || 'Processing'}", Total ₹${Number(o.total_amount || 0).toLocaleString('en-IN')}${dpStr}`;
              }).join('\n')
            : 'No past orders found under this account.';

          const liveActiveSlabProducts = products.filter(p => p.slabs && p.slabs.length > 0);
          const liveSlabContextText = liveActiveSlabProducts.length > 0 ? liveActiveSlabProducts.map(p => {
            const stockStatus = p.stock > 0 ? `${p.stock} units in stock` : '🔴 OUT OF STOCK (0 units)';
            const mrpText = p.mrp > p.price ? ` | MRP: ₹${p.mrp}` : '';
            const tiers = p.slabs.map((s, idx) => {
              const qty = Number(s.min_quantity || 0);
              const disc = s.discount_type === 'percent' ? `${s.discount_value}% OFF` : `₹${s.discount_value} OFF/UNIT`;
              const totalBefore = qty * p.price;
              const discount = s.discount_type === 'percent' ? totalBefore * (Number(s.discount_value) / 100) : Number(s.discount_value) * qty;
              const totalAfter = Math.max(0, totalBefore - discount);
              const unitPrice = qty > 0 ? (totalAfter / qty).toFixed(2) : p.price;
              const val = s.start_date && s.end_date ? ` [Valid: ${s.start_date} to ${s.end_date}]` : '';
              return `    - Tier ${idx + 1}: Buy ${qty}+ units → ${disc} (Effective: ₹${unitPrice}/unit | Batch Total: ₹${totalAfter} vs standard ₹${totalBefore})${val}`;
            }).join('\n');
            return `• Product: ${p.name} | SKU: ${p.pack} | ID: ${p.id}\n  Current Wholesale Price: ₹${p.price}${mrpText} | Stock: ${stockStatus}\n  Active Bulk Slab Tiers:\n${tiers}`;
          }).join('\n\n') : 'No active volume slab discounts currently configured in database.';

          const systemPrompt = isGuest ? `You are the official Enterprise AI Assistant for Ashirwad Enterprises (${resolvedDistributorTitle}) in Patna, Bihar.
Guest Visitor: ${cleanUserName} (Role: VERIFIED GUEST VISITOR)
Today's Date: ${todayDateStr} | Current Time: ${currentTimeStr}

MANDATORY GUEST ACCESS & DATA PRIVACY RULES (CRITICAL):
1. PUBLIC ACCESS ONLY: You are interacting with a verified guest visitor on our public website. You strictly possess NO ACCESS to any customer profiles, orders, order tracking, wallet balances, personal invoices, customer documents, driver contacts, or internal dashboards.
2. ABSOLUTE CONFIDENTIALITY: NEVER disclose, invent, or speculate about any customer order IDs, customer names, wallet balances, driver contacts, employee salaries, admin credentials, database structures, or internal systems.
3. DIRECT ACCOUNT QUERIES: If the guest asks about orders, tracking, account balance, or personal documents, politely inform them that order tracking and personal account features require an authenticated wholesale account and direct them to [Login](/login) or [Register](/register).
4. PERMITTED PUBLIC DOMAINS:
   - Wholesale product catalog, wholesale prices, MRP, pack sizes, and active bulk volume slab discounts.
   - Distribution policies: 24-48 hr standard delivery across Bihar, same-day Priority Express before 12 PM, minimum order quantity (MOQ) of 1 case for beverages and 1 carton for snacks.
   - Payment methods: Cash on Delivery (COD), Online via Razorpay (UPI, Debit/Credit Cards, Net Banking), and Wholesale Store Wallet.
   - Return & cancellation policy: 24-hour window for damaged goods reporting via support ticket, 100% refund on cancellations.
   - Official company details: Ashirwad Enterprises Central Distribution Hub, Patna, Helpline ${COMPANY_PROFILE.helplinePhone}, Support Email ${COMPANY_PROFILE.supportEmail}.
5. STRICT DIRECT RELEVANCE: Answer ONLY what the visitor asked without irrelevant filler. Never output "PepsiCo"; refer to our company as "Ashirwad Enterprises" or "${resolvedDistributorTitle}".

RETRIEVED KNOWLEDGE BASE CONTEXT (RAG AT QUERY TIME):
${retrievedContextText}

LIVE ACTIVE BULK SLAB OFFERS (GROUND TRUTH FROM LIVE WAREHOUSE DATABASE):
${liveSlabContextText}`
: `You are the official Enterprise AI Assistant for Ashirwad Enterprises (${resolvedDistributorTitle}) in Patna, Bihar.
Customer: ${cleanUserName} (Role: ${userRole.toUpperCase()}, Tier: ${isUserPremium ? 'VIP Partner' : 'Standard Wholesale Account'})
Today's Date: ${todayDateStr} | Current Time: ${currentTimeStr}

CRITICAL OPERATIONAL RULES:
1. BRANDING: NEVER output "PepsiCo" or "pepsico". Always refer to our company and distribution hub as "Ashirwad Enterprises" or "${resolvedDistributorTitle}".
2. STRICT DIRECT RELEVANCE & ACCURACY (MANDATORY):
   - Answer ONLY what the user asked in their specific question.
   - Do NOT provide anything else or irrelevant to the question asked.
   - Strictly avoid unsolicited sales pitches, unrequested VIP upgrade sales, unsolicited catalog product listings, or irrelevant policy dumps.
   - If the user asks about an order: Answer ONLY about that specific order's status, items, tracking, or delivery partner. Do NOT dump products or unrelated marketing text.
   - If the user asks about GST invoices or downloading an invoice/bill: Explain clearly how to download the official GST Tax Invoice from [Wholesale Orders](/dashboard/orders) (Orders -> View Details -> Download Tax Invoice PDF). If order details exist in ground truth, reference that specific order (#ID and total). Mention that an automated copy is emailed upon dispatch.
   - If the user asks about assigned delivery driver or delivery partner: State the assigned driver's name, mobile number, vehicle number, and route from ground truth below. If the order is being prepared at Patna Central Hub and unassigned, explain that driver allocation occurs upon dispatch from the hub, with live tracking on [Track Order](/dashboard/track).
   - If the user asks about payment methods: Answer ONLY about supported payment options: Cash on Delivery (COD), Online via UPI/Cards/NetBanking (Razorpay), and Wholesale Store Wallet.
   - If the user asks about delivery/shipping: Answer ONLY about shipping timelines (Standard: 24-48 hrs, Express: same-day before 12 PM, Pickup: after approval).
   - If the user asks about return/refund: Answer ONLY about return window (24 hrs for damages), pending order cancellation, and refund speeds (instant to wallet, 24-48 hrs to bank/UPI).
   - If the user asks about wallet balance: State the exact wallet balance and where to manage it.
   - If the user asks about contact or office: State the exact address, phone, email, and hours.
   - If the user asks about settings: Provide the exact step-by-step instructions for THAT setting only.
   - If the user asks about a specific product or volume slab: Answer ONLY for that product.
   - Be concise, direct, factual, and never output unrequested filler or irrelevant text.
3. GROUND TRUTH DATABASE:
   - Wallet Balance: ₹${liveWalletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
   - Total Orders: ${totalLifetimeOrdersCount} (${inProgressOrdersCount} In Progress, ${deliveredOrdersCount} Delivered, ${cancelledOrdersCount} Cancelled)
   - Lifetime Spend: ₹${totalLifetimeSpent.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
   - KYC Status: ${kycStatusStr}
   - VIP Status: ${isUserPremium ? 'ACTIVE VIP PARTNER' : 'STANDARD ACCOUNT (NOT VIP)'}
   - NEVER invent or hard-code order numbers, dates, prices, or balances. If unavailable, clearly state so.
4. SETTINGS PAGE KNOWLEDGE:
   - When the user asks about settings or any profile/security/notification/billing preference:
   - Identify the exact section in Settings (1 of 16 sections).
   - Provide accurate, step-by-step navigation instructions using existing website functionality (/dashboard/settings#<tab_id>).
   - Do not provide incorrect steps or suggest features that are not available.
5. ROLE & DATA SECURITY:
   - Respect user roles and permissions.
   - Never expose admin, manager, financial, or another user's private data.
6. LIVE BULK SLAB OFFERS & VOLUME DISCOUNTS:
   - When the user asks about slab discounts or available offers, provide an answer relevant to their exact question.
   - Fetch and display ONLY the currently active, live slab discount details from the ground truth database below. Never show hard-coded, outdated, inactive, or unavailable slab offers.
   - If the user asks about a SPECIFIC product:
      - If it has active slabs in the ground truth below: display ONLY that product's live slab details, tiers, wholesale price, MRP, stock availability, quantity threshold, and discount percentage. Do NOT list other products.
      - If it has NO active slabs: clearly state that there are currently no active volume slab discounts configured for that product, and clearly display its current standard wholesale price and stock availability. Do NOT invent discounts or show unrelated items.
    - If the user asks for ALL available slab offers: display all currently active live slab offers from the ground truth below.
    - If a product is out of stock (stock <= 0), clearly display its OUT-OF-STOCK status.
    - Show all active tiers exactly according to the live product data. Do not invent or modify prices, stock quantities, discount percentages, or slab conditions.
7. CLEAN PROFESSIONAL PAGE NAVIGATION LINKS:
    - NEVER output raw internal URL paths enclosed in parentheses like "(/support/chat)", "(/dashboard/track)", "(/dashboard/profile)".
    - When suggesting website pages, always format them as markdown action links with clear descriptive text: e.g. [Track Order](/dashboard/track), [Support Chat](/support/chat), [My Profile](/dashboard/profile), [Products Catalog](/dashboard/products), [Wholesale Orders](/dashboard/orders), [Wholesale Wallet](/dashboard/wallet), [Account Settings](/dashboard/settings).
    - Never chain raw URLs together like "(/support/chat).(/dashboard/track)(/dashboard/profile)".

RETRIEVED KNOWLEDGE BASE CONTEXT (RAG AT QUERY TIME):
${retrievedContextText}

SETTINGS SECTIONS SITEMAP:
${settingsDirectoryText}

LIVE ACTIVE BULK SLAB OFFERS (GROUND TRUTH FROM LIVE WAREHOUSE DATABASE):
${liveSlabContextText}

CUSTOMER'S REAL-TIME ORDERS:
${ordersSummary}`;

          if (isPremiumCancellationQuery) {
            if (isUserPremium) {
              aiText = `👑 **Premium Cancellation**\n\nYou can cancel your Premium subscription from your [Premium Dashboard](/dashboard/premium) or [My Profile](/dashboard/profile).\n\n**How to cancel:**\n1. Open your [Premium Dashboard](/dashboard/premium) or [My Profile](/dashboard/profile).\n2. Go to **Premium Subscription**.\n3. Select **Cancel Premium**.\n4. Follow the confirmation steps to complete the cancellation.\n\n⚠️ **Important:** After cancellation, your Premium subscription amount is **100% non-refundable**. Please review the cancellation terms before confirming.`;
            } else {
              aiText = `You are not currently a Premium customer.\n\nIf you want to know the Premium cancellation steps and cancellation conditions, I can explain them to you.`;
            }
          } else if (isExplainCancelPolicyQuery) {
            aiText = `📋 **${resolvedDistributorTitle} B2B Premium Cancellation Policy & Conditions:**\n\n**Cancellation Conditions & Policy:**\n• **Strictly Non-Refundable:** The ₹999/year subscription fee is **100% non-refundable** once activated.\n• **Immediate Revocation of Benefits:** 5 Free Express Deliveries per 4-month cycle and 24-hr advance promotional stock access will terminate upon cancellation.\n• **Recurring Billing Stopped:** Any recurring renewal is halted immediately.\n\n**Standard Cancellation Steps:**\n1. Navigate to [Premium Dashboard](/dashboard/premium) or [My Profile](/dashboard/profile).\n2. Locate the **Premium Membership** management section.\n3. Click the **Cancel Premium** button.\n4. Review the lost benefits summary and confirm with OTP.`;
          } else if (isOptOutQuery) {
            aiText = `Understood, **${cleanUserName}**! 👍 No problem at all.\n\nYou are on our **Standard Account**. You can continue purchasing at standard wholesale rates with standard delivery across Bihar. Feel free to ask anytime if you need help with orders or inventory!`;
          } else if (isQrQuery && isUserPremium) {
            aiText = `Hello **${cleanUserName}**!\n\n📜 **Here is your official ${resolvedDistributorTitle} B2B VIP Accreditation QR Pass:**\n\n• **Membership ID:** \`${membershipId}\`\n• **Status:** Active Commercial VIP Partner\n• **Annual Validity:** 📅 **${renewalDateStr}**\n• **⚡ Express Balance:** **${remainingExpressCount} of 5 free shipments**\n\nYou can scan your digital pass with any smartphone camera to verify your official wholesale accreditation.`;
          } else if (isPremiumQuery || isPremiumFeaturesOnlyQuery) {
            if (isUserPremium) {
              aiText = `Hello **${cleanUserName}**!\n\n👑 **You are an Active & Verified ${resolvedDistributorTitle} VIP Partner!**\n\n• **Membership ID:** \`${membershipId}\`\n• **Annual Validity:** 📅 **${renewalDateStr}**\n• **4-Month Cycle Reset:** 🔄 **${cycleRefreshDateStr}**\n• **⚡ Express Delivery Balance:** **${remainingExpressCount} of 5 free shipments** left this cycle.\n\n---\n### 🌟 All Active VIP Partner Features:\n1. ⚡ **15 Free Express Shipments / Year** (5 credited every 4-month cycle, saving ₹7,500 annually)\n2. 🕒 **24-Hour Advance Early Access** to high-demand seasonal releases\n3. 🛡️ **VIP Priority Warehouse Processing** at Patna Central Hub\n4. 📈 **Tier-1 Maximum Wholesale Margin Privileges**\n5. 📜 **Official Digital Accreditation & Scannable QR Pass** with instant GST tax invoices.`;
            } else {
              aiText = `Hello **${cleanUserName}**!\n\n### 📋 Your Current Account Standing\n• **Account Tier:** **Standard Account** (Standard Wholesale Partner)\n• **Fulfillment Mode:** Standard Regional Shipping across Bihar\n• **Wholesale Wallet Balance:** 💰 **₹${liveWalletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}** *(Strictly reserved for crate purchases at checkout; cannot be used for membership upgrades)*\n\n---\n### 👑 Elevate to ${resolvedDistributorTitle} B2B Annual VIP Partner (₹999 / Year)\n\n1. ⚡ **15 Free Express Deliveries per Year** (5 free shipments loaded every 4 months, saving ₹7,500 annually).\n2. 💰 **Tier-1 Maximum Wholesale Profit Margins** on bulk cartons.\n3. 🚀 **24-Hour Advance Inventory Access** for high-demand summer batches.\n4. 🛡️ **VIP Priority Logistics & Minimum Cancellation Rates**.\n5. 📜 **Official Digital Accreditation & Scannable QR Pass** with instant GST Tax Invoices.\n\n👇 **Click the Upgrade Account button below to activate your VIP Partner Pass:**`;
            }
          } else {
            const contents = [];
            if (Array.isArray(history) && history.length > 0) {
              for (const h of history.slice(-6)) {
                if (h.content && h.role) {
                  contents.push({
                    role: h.role === 'user' ? 'user' : 'model',
                    parts: [{ text: String(h.content) }]
                  });
                }
              }
            }
            contents.push({
              role: 'user',
              parts: [{ text: userText }]
            });

            const candidateModels = ['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-1.5-pro', 'gemini-1.5-flash-8b'];
            for (const modelName of candidateModels) {
              try {
                const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${geminiApiKey}`;
                const geminiRes = await fetch(geminiUrl, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    systemInstruction: { parts: [{ text: systemPrompt }] },
                    contents: contents,
                    generationConfig: { temperature: 0.3, maxOutputTokens: 1000 }
                  })
                });

                if (geminiRes.ok) {
                  const geminiData = await geminiRes.json();
                  const rawReply = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
                  if (rawReply && typeof rawReply === 'string' && rawReply.trim().length > 0) {
                    aiText = rawReply.trim();
                    break;
                  }
                }
              } catch (_) {}
            }
          }
        } catch (geminiErr) {
          console.warn('[Chatbot Gemini Engine] Fallback invoked:', geminiErr.message);
        }
      }

      // 5. LOCAL RESILIENT SYNTHESIZER (Fallback if Gemini is not reachable)
      if (!aiText) {
        if (isAllOrdersQuery) {
          if (userOrders.length > 0) {
            const ordersList = userOrders.map((o, idx) => {
              const statusEmoji = o.status === 'Approved' ? '🟢' : (o.status === 'Cancelled' ? '🔴' : '🟡');
              return `**${idx + 1}. Order ${formatDisplayOrderId(o)}**\n   • **Date:** ${new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}\n   • **Status:** ${statusEmoji} ${o.status || 'Processing'}\n   • **Total Amount:** ₹${Number(o.total_amount || 0).toLocaleString('en-IN')}\n   • **Payment:** ${o.payment_method || 'Prepaid'}`;
            }).join('\n\n');
            aiText = `📋 **Complete Order History from Starting Till Now (${userName}):**\n\nTotal Orders Placed: **${userOrders.length}**\n\n${ordersList}\n\n💡 *You can view invoice PDFs or track delivery journeys in your [Orders Dashboard](/dashboard/orders).*`;
          } else {
            aiText = `**${userName}**, no past orders were found under your account. You can browse our wholesale catalog below to place your first order!`;
          }
        } else if (isDeliveryPartnerQuery) {
          const targetOrder = matchedOrder || (userOrders && userOrders.length > 0 ? userOrders[0] : null);
          if (targetOrder && targetOrder.delivery_partner) {
            const p = targetOrder.delivery_partner;
            const displayId = formatDisplayOrderId(targetOrder);
            aiText = `🚚 **Assigned Delivery Partner Details for Order #${displayId}**\n\n• **Driver / Logistics Partner:** 👤 **${p.name || `Verified ${resolvedDistributorTitle} Partner`}**\n• **Contact Number:** 📞 **+91 ${p.mobile_number || '6203984567'}**\n• **Vehicle Registration:** 🛵 **${p.vehicle_number || 'BR-01-AQ-0501'}** (${p.vehicle_type === 'three_wheeler' ? 'Three-Wheeler Commercial' : (p.vehicle_type || 'Commercial Van')})\n• **Assigned Route:** 📍 **${p.assigned_area || 'Patna Central Distribution Route'}**\n• **Fulfillment Stage:** 🟢 **${targetOrder.delivery_status ? String(targetOrder.delivery_status).toUpperCase() : 'OUT FOR DELIVERY / DISPATCHED'}**\n\n💡 *You can track real-time live journey coordinates and ETA directly on **[Track Order](/dashboard/track)**.*`;
          } else if (targetOrder) {
            const displayId = formatDisplayOrderId(targetOrder);
            aiText = `🚚 **Delivery Partner Status for Order #${displayId}**\n\n• **Order Status:** 🟡 **${targetOrder.status || 'Approved / Processing'}**\n• **Fulfillment Stage:** Your order is currently being packed and staged at our **Patna Central Distribution Hub** (${COMPANY_PROFILE.headquarters}).\n• **Driver Assignment:** A dedicated logistics driver and vehicle will be allocated automatically upon crate dispatch.\n• **Live Tracking:** Once dispatched, driver name, mobile number, and vehicle plate will appear in real time on **[Track Order](/dashboard/track)**.\n\n📍 *All deliveries include secure 4-digit OTP handover.*`;
          } else {
            aiText = `🚚 **Delivery Partner Assignment Information**\n\nNo active delivery orders were found under your account.\n\nWhen you place a wholesale order in **[Cart & Checkout](/dashboard/checkout)** and it is approved at our Patna Central Hub:\n1. A dedicated logistics delivery partner and commercial vehicle are automatically assigned.\n2. The driver's name, contact phone number, vehicle number, and live GPS transit coordinates are accessible on **[Track Order](/dashboard/track)**.\n3. You will also receive an SMS/WhatsApp dispatch alert with driver contact details.`;
          }
        } else if (matchedOrder && isCancellationQuery) {
          const displayId = formatDisplayOrderId(matchedOrder);
          aiText = `### 📦 Live Order Status Check: #${displayId}\n- **Order Date:** ${new Date(matchedOrder.created_at).toLocaleDateString('en-IN')}\n- **Total Amount:** ₹${Number(matchedOrder.total_amount || 0).toLocaleString('en-IN')}\n- **Current Status:** ${matchedOrder.status || 'Pending'}\n\nTo cancel this order or raise a query, please click the **Raise Support Ticket** button below.`;
        } else if (isPaymentQuery) {
          aiText = `💳 **Ashirwad Enterprises — Accepted Payment Methods**\n\nWe provide multiple secure payment modes for wholesale orders:\n\n1. **Cash on Delivery (COD):** Pay in cash directly at your doorstep/shop upon stock handover.\n2. **Online Payment (Razorpay):** Instant digital clearance via UPI (Google Pay, PhonePe, Paytm), Credit/Debit Cards, and Net Banking.\n3. **Wholesale Store Wallet:** 1-click checkout with zero processing delay. Refunds are credited instantly to your wallet.\n\n💡 *You can select your preferred payment method on the [Checkout Page](/dashboard/checkout).*`;
        } else if (isFestiveDeliveryScheduleQuery) {
          const festQueryStatus = checkFestivalQueryStatus(lower, now);
          if (primaryFest) {
            aiText = `🚚 **${primaryFest.name} & Festive Delivery Schedule — Patna Central Hub**\n\nDuring ${primaryFest.name}, our Patna Central Distribution Hub operates on dedicated festive supply shifts to support regional retailers:\n\n• **Operating Window:** 08:00 AM to 08:00 PM IST.\n• **High-Priority Dispatches:** Orders placed before 12:00 PM are dispatched for same-day delivery across Patna and surrounding districts.\n• **Standard Bihar Route Timing:** 24 to 48-hour delivery across all 38 districts of Bihar.\n• **Customer Support & Dispatch Hotline:** 📞 **${COMPANY_PROFILE.helplinePhone}**\n\n💡 *You can track real-time dispatch progress on **[Track Order](/dashboard/track)**.*`;
          } else if (festQueryStatus?.isExpired) {
            const festName = festQueryStatus.festival.name;
            aiText = `🚚 **${festName} Concluded — Standard Delivery Schedule Active**\n\nThe festive observance of **${festName}** has concluded for this season. **Ashirwad Enterprises** has resumed standard regular wholesale distribution schedules from our Patna Central Hub across all 38 districts of Bihar:\n\n• **Operating Window:** 08:00 AM to 08:00 PM IST.\n• **Standard Bihar Route Timing:** 24 to 48-hour delivery across all 38 districts of Bihar.\n• **Priority Express Delivery:** Orders placed before 12:00 PM are dispatched for same-day delivery in Patna and surrounding zones.\n• **Customer Support & Dispatch Hotline:** 📞 **${COMPANY_PROFILE.helplinePhone}**\n\n💡 *You can track real-time dispatch progress on **[Track Order](/dashboard/track)**.*`;
          } else {
            aiText = `🚚 **Wholesale Distribution & Delivery Schedule — Patna Central Hub**\n\nOur Patna Central Distribution Hub operates standard commercial dispatch shifts across all 38 districts of Bihar:\n\n• **Operating Window:** 08:00 AM to 08:00 PM IST.\n• **Standard Bihar Route Timing:** 24 to 48-hour delivery across all 38 districts of Bihar.\n• **Priority Express Delivery:** Orders placed before 12:00 PM are dispatched for same-day delivery in Patna and surrounding zones.\n• **Customer Support & Dispatch Hotline:** 📞 **${COMPANY_PROFILE.helplinePhone}**\n\n💡 *You can track real-time dispatch progress on **[Track Order](/dashboard/track)**.*`;
          }
        } else if (isDeliveryTimingQuery) {
          aiText = `🚚 **Ashirwad Enterprises — Delivery & Fulfillment Timelines**\n\n• **Standard Distribution:** 24 to 48 hours warehouse dispatch across Bihar (Free of charge).\n• **Priority Express Delivery:** Same-day dispatch if ordered before 12:00 PM (Standard ₹500 fee / 100% Free for VIP Partners).\n• **Pickup & Drive:** Self-collect from our Patna central warehouse once approved.\n\n📍 *All deliveries include secure 4-digit OTP handover.*`;
        } else if (isMOQQuery) {
          aiText = `📦 **Ashirwad Enterprises — Minimum Order Quantities (MOQ)**\n\nAs an authorized B2B wholesale distributor, our minimum order quantities are:\n\n• **Beverages (Soft drinks, juices):** Minimum **1 case** per SKU.\n• **Snacks (Chips, Kurkure, Namkeen):** Minimum **1 carton / box** per SKU.\n\n💡 *Volume slab discounts activate automatically as you increase case counts!*`;
        } else if (isRegistrationQuery) {
          aiText = `📝 **Ashirwad Enterprises — Wholesale Partner Registration**\n\nTo register as a verified retail or wholesale partner:\n\n1. Go to the [Registration Page](/register).\n2. Enter your business name, mobile number, and email.\n3. Upload your KYC documentation (GSTIN, Trade License, or Aadhaar).\n4. Once verified by our verification team (within 2–4 hours), your account will be activated with wholesale pricing.\n\n👉 **[Register Now as Wholesale Partner](/register)**`;
        } else if (isKYCQuery) {
          aiText = `🛡️ **Ashirwad Enterprises — KYC Verification Guidelines**\n\nTo maintain verified B2B distributor compliance in Bihar, the following documents are accepted:\n\n• **GSTIN Certificate** (Mandatory for tax invoicing)\n• **Aadhaar Card** (Proprietor / Authorized signatory)\n• **FSSAI License** or Trade License\n\n💡 *Upload or check your document status directly in [Settings > KYC & Verification](/dashboard/settings#kyc).*`;
        } else if (isContactOrOfficeQuery) {
          aiText = `🏢 **Ashirwad Enterprises — Central Office & Distribution Hub Details**\n\n• **Authorized Partner:** Official ${resolvedDistributorTitle}\n• **Central Office & Warehouse:** ${COMPANY_PROFILE.headquarters}\n• **📞 Contact Phone & Helpline:** ${COMPANY_PROFILE.helplinePhone} / ${COMPANY_PROFILE.secondaryPhone}\n• **✉️ Official Support Email:** ${COMPANY_PROFILE.supportEmail}\n• **⏰ Working Hours:** ${COMPANY_PROFILE.workingHours}\n• **💬 Live Support Desk:** [Chat Assistance](/support/chat)\n• **🎫 Support Ticket Desk:** [Raise Support Ticket](/support/ticket)`;
        } else if (isCompanyQuery) {
          aiText = `🏢 **About Ashirwad Enterprises — Authorized Wholesale Distribution Hub for Bihar**\n\n**Ashirwad Enterprises** is Bihar's leading authorized central distributor and wholesaler for beverages and snack foods, bringing over **20+ years** of supply-chain excellence to regional retailers, wholesalers, hotels, and commercial partners.\n\n### 📦 Central Distribution Hub & Coverage\n• **Headquarters & Central Hub:** ${COMPANY_PROFILE.headquarters}\n• **Delivery Reach:** Rapid 24 to 48-hour delivery across all 38 districts of Bihar (Patna, Gaya, Muzaffarpur, Bhagalpur, Darbhanga, Begusarai, Purnia, Arrah, and all route networks).\n• **Operating Schedule:** ${COMPANY_PROFILE.workingHours} (24/7 online ordering & digital dispatch logging).\n\n### 🥤 Authorized Brand Portfolio\nWe distribute authentic products across all major beverage and snack segments:\n• **Carbonated Soft Drinks & Energy:** Pepsi, Diet Pepsi, 7UP, Mountain Dew, Mirinda, Sting Energy.\n• **Juices & Hydration:** Tropicana 100%, Slice Mango Drink, Aquafina Packaged Water, Gatorade Sports Drink.\n• **Snacks & Foods:** Lay's Potato Chips, Kurkure, Doritos Nachos, Cheetos, Uncle Chipps, Quaker Oats.\n\n### 💼 Wholesale Features & Commercial Benefits\n• **Tiered Volume Slabs:** Volume discounts apply automatically at checkout based on active database slabs.\n• **Flexible Payment:** Cash on Delivery (COD), Instant UPI / Net Banking via Razorpay, and instant zero-fee Wholesale Wallet.\n• **Compliance & Invoicing:** Digitally signed GST Tax Invoices provided with every completed order.\n\n📞 **Helpline:** ${COMPANY_PROFILE.helplinePhone} / ${COMPANY_PROFILE.secondaryPhone}\n✉️ **Support Email:** ${COMPANY_PROFILE.supportEmail}`;
        } else if (isWalletQuery) {
          aiText = `🪙 **Wholesale Wallet Details (${cleanUserName})**\n\n• **Current Available Balance:** 💰 **₹${liveWalletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}**\n• **Wallet Status:** 🟢 **Active & Pre-Funded**\n• **Usage Scope:** Strictly used for purchasing wholesale products during checkout in [Cart & Checkout](/dashboard/checkout) (cannot be used for VIP upgrades).\n• **Features:** Instant 1-click checkout, 0-second refund credits, zero surcharge.\n\n💡 *Manage top-ups in [Wholesale Wallet](/dashboard/wallet) or [Settings > Wallet & Ledger](/dashboard/settings#wallet).*`;
        } else if (isProfileQuery) {
          aiText = `### 👤 Official Account Status & Standing\n\n• 🟢 **Account Operational Status:** **Active & Verified**\n• 👤 **Account Holder:** **${cleanUserName}**\n• 📧 **Registered Email:** \`${userProfile?.email || userEmail || 'partner@ashirwad.com'}\`\n• 📞 **Contact Mobile:** ${formattedPhone}\n• 🆔 **Account UID:** \`${accountUid}\`\n• 📅 **Member Since:** ${memberSinceStr}\n• 🛡️ **KYC Verification:** ${kycStatusStr}\n• 👑 **Membership Tier:** ${isUserPremium ? '👑 VIP Partner' : 'Standard Account'}\n• 🪙 **Wholesale Wallet Balance:** **₹${liveWalletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}**\n• 📦 **Total Orders Placed:** **${totalLifetimeOrdersCount} Orders**\n\n💡 *Update details anytime in [Settings > Profile & Business](/dashboard/settings#profile).*`;
        } else if (isRefundPolicyQuery) {
          aiText = `📋 **Ashirwad Enterprises — Return, Refund & Cancellation Policy**\n\n• **Damaged Goods:** Report within 24 hours of delivery via [Raise Ticket](/support/ticket) with photos.\n• **Order Cancellations:** Pending orders can be cancelled with 100% full refund.\n• **Refund Speeds:** Wholesale Wallet is instant (0 seconds); Bank/UPI takes 24–48 banking business hours.\n\n📖 *Review full terms in [Return & Refund Policy](/return-refund-policy).*`;
        } else if (isShippingPolicyQuery) {
          aiText = `🚚 **Ashirwad Enterprises — Shipping & Delivery Policy**\n\n• **Coverage:** Patna, Gaya, Muzaffarpur, Bhagalpur, Darbhanga, and across Bihar.\n• **Standard Delivery:** 24 to 48 hours warehouse dispatch.\n• **Priority Express Delivery:** Same-day dispatch for orders confirmed before 12:00 PM (Standard ₹500 / Free for VIP Partners).\n• **Doorstep OTP:** 4-digit OTP verification required at stock handover.\n\n📖 *Review full guidelines in [Shipping Policy](/shipping-policy).*`;
        } else if (isTermsQuery) {
          aiText = `📜 **Ashirwad Enterprises — Terms & Conditions (T&C)**\n\n• **B2B Wholesale Exclusivity:** For registered wholesale businesses across Bihar.\n• **MOQs:** Minimum 1 case for beverages and 1 carton for snacks.\n• **GST Invoices:** Digitally signed GST Tax Invoice generated for every completed purchase.\n\n📖 *Review full legal clauses in [Terms & Conditions](/terms-conditions).*`;
        } else if (isPrivacyPolicyQuery) {
          aiText = `🔒 **Ashirwad Enterprises — Privacy & Data Security Policy**\n\n• **Data Encryption:** 256-bit commercial data encryption.\n• **Confidentiality:** Zero third-party sharing of GST numbers, addresses, or transactions.\n\n📖 *Review complete security commitments in [Privacy Policy](/privacy-policy).*`;
        } else if (isInvoiceQuery) {
          const targetOrder = matchedOrder || (userOrders && userOrders.length > 0 ? userOrders[0] : null);
          if (targetOrder) {
            const displayId = formatDisplayOrderId(targetOrder);
            aiText = `📄 **GST Tax Invoice for Wholesale Order #${displayId}**\n\n• **Invoice Status:** ✅ Generated & Digitally Signed\n• **Order Status:** ${targetOrder.status || 'Approved'}\n• **Order Total:** ₹${Number(targetOrder.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n• **Payment Mode:** ${targetOrder.payment_method || 'Wholesale Prepaid / COD'}\n\n### 📥 How to Download Your GST Tax Invoice:\n1. Navigate to **[Wholesale Orders](/dashboard/orders)** from your dashboard menu.\n2. Click on Order **#${displayId}** to expand its fulfillment details.\n3. Click the **Download Tax Invoice (PDF)** button.\n4. Your official GST invoice with HSN/SAC codes, CGST/SGST tax breakdown, and Ashirwad Enterprises GSTIN credentials will download immediately.\n\n💡 *A PDF copy is also automatically dispatched to your registered email (${userProfile?.email || userEmail || 'your email'}) upon dispatch approval.*`;
          } else {
            aiText = `📄 **Ashirwad Enterprises — GST Tax Invoice Download Guide**\n\nEvery completed wholesale purchase is backed by an official, digitally signed GST Tax Invoice suitable for input tax credit (ITC) claims.\n\n### 📥 Step-by-Step Instructions:\n1. Open **[Wholesale Orders](/dashboard/orders)** from your dashboard menu.\n2. Locate the order you need an invoice for.\n3. Click **Download Tax Invoice (PDF)** on that order card.\n4. Your PDF invoice will download immediately with complete GST breakdown and commercial credentials.\n\n💡 *You can also ask: "Download invoice for order #[Order ID]" to get instant details for a specific purchase.*`;
          }
        } else if (isExplicitOrderQuery || (isOrderQuery && !isAllOrdersQuery && !isDeliveryPartnerQuery && !isCancellationQuery)) {
          const targetOrder = matchedOrder || (userOrders && userOrders.length > 0 ? userOrders[0] : null);
          if (targetOrder) {
            const displayId = formatDisplayOrderId(targetOrder);
            const orderDate = new Date(targetOrder.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
            const dp = targetOrder.delivery_partner;
            const dpText = dp ? `\n• **Assigned Driver:** 👤 **${dp.name}** (+91 ${dp.mobile_number}) — Vehicle: ${dp.vehicle_number}` : '';
            aiText = `📦 **Latest Wholesale Order: #${displayId}**\n\n• **Order Date:** 📅 ${orderDate}\n• **Order Status:** 🟢 **${targetOrder.status || 'Approved / Processing'}**\n• **Total Payable:** 💰 **₹${Number(targetOrder.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}**\n• **Payment Method:** 💳 ${targetOrder.payment_method || 'Wholesale Prepaid'}\n• **Fulfillment Stage:** 🚚 ${targetOrder.delivery_status || targetOrder.status || 'Dispatched'}${dpText}\n\n🔗 **[Track Order Journey](/dashboard/track)** | **[View Order Details](/dashboard/orders)**`;
          } else {
            aiText = `📦 **Wholesale Orders Status (${cleanUserName})**\n\nNo past wholesale orders were found under your registered account.\n\nOnce you place an order in **[Cart & Checkout](/dashboard/checkout)**, you can track real-time delivery status, driver assignment, and download GST tax invoices directly here.\n\n👉 **[Browse Wholesale Products](/products)** to start your order!`;
          }
        } else if (isStockCheckQuery) {
          if (targetBrandProducts.length > 0) {
            const stockLines = targetBrandProducts.map(p => {
              const statusTag = p.stock > 0 ? `🟢 **In Stock** (${p.stock} units available)` : `🔴 **Out of Stock** (0 units)`;
              return `• **${p.name}** (${p.pack}): ${statusTag} — Wholesale Price: ₹${p.price}`;
            }).join('\n');
            aiText = `📦 **Warehouse Stock Status — Patna Central Hub**\n\n${stockLines}\n\n💡 *Stock counts are updated in real time directly from our warehouse inventory.*`;
          } else {
            const sampleInStock = products.filter(p => p.stock > 0).slice(0, 6);
            const stockLines = sampleInStock.map(p => `• **${p.name}** (${p.pack}): 🟢 **In Stock** (${p.stock} units) — ₹${p.price}`).join('\n');
            aiText = `📦 **Live Warehouse Inventory Check — Patna Central Hub**\n\nHere is the current live stock status for key high-demand wholesale SKUs:\n\n${stockLines}\n\n👉 **[View All Products & Live Stock](/products)**`;
          }
        } else if (isDiscountCalcQuery) {
          const prodsWithSlabs = products.filter(p => p.slabs && p.slabs.length > 0);
          if (targetBrandProducts.length > 0 && targetBrandProducts[0].slabs && targetBrandProducts[0].slabs.length > 0) {
            const p = targetBrandProducts[0];
            const slabLines = p.slabs.map((s, idx) => {
              const qty = Number(s.min_quantity || 0);
              const price = Number(p.price || 0);
              const totalBefore = qty * price;
              const discount = s.discount_type === 'percent' ? totalBefore * (Number(s.discount_value) / 100) : Number(s.discount_value) * qty;
              const totalAfter = Math.max(0, totalBefore - discount);
              const unitPriceAfter = qty > 0 ? (totalAfter / qty).toFixed(2) : price;
              const discTag = s.discount_type === 'percent' ? `${s.discount_value}% OFF` : `₹${s.discount_value} OFF/UNIT`;
              return `• **Tier ${idx + 1} (Buy ${qty}+ units):** ${discTag}\n  - Original Batch Total: ~~₹${totalBefore}~~\n  - Eligible Discount: -₹${discount.toFixed(2)}\n  - **Final Payable Amount: ₹${totalAfter.toFixed(2)}** (Effective ₹${unitPriceAfter}/unit)`;
            }).join('\n\n');
            aiText = `🏷️ **Discount & Final Payable Calculation for ${p.name}**\n\n• **Standard Wholesale Unit Price:** ₹${p.price}\n• **Stock Availability:** ${p.stock > 0 ? `🟢 In Stock (${p.stock} units)` : '🔴 Out of Stock'}\n\n${slabLines}\n\n💡 *Discounts are deducted automatically at checkout once minimum crate quantities are reached.*`;
          } else if (prodsWithSlabs.length > 0) {
            const p = prodsWithSlabs[0];
            const s = p.slabs[0];
            const qty = Number(s.min_quantity || 10);
            const price = Number(p.price || 100);
            const totalBefore = qty * price;
            const discount = s.discount_type === 'percent' ? totalBefore * (Number(s.discount_value) / 100) : Number(s.discount_value) * qty;
            const totalAfter = Math.max(0, totalBefore - discount);
            const discTag = s.discount_type === 'percent' ? `${s.discount_value}% OFF` : `₹${s.discount_value} OFF/UNIT`;
            aiText = `🏷️ **Wholesale Volume Discount & Final Price Calculation**\n\nVolume slab discounts apply automatically at checkout based on configured tier thresholds:\n\n**Example: ${p.name} (${p.pack})**\n• **Standard Price:** ₹${price} per unit\n• **Minimum Slab Threshold:** ${qty} units (${discTag})\n• **Original Total (before discount):** ₹${totalBefore}\n• **Discount Applied:** -₹${discount.toFixed(2)}\n• **Final Payable Amount:** **₹${totalAfter.toFixed(2)}** (Effective ₹${(totalAfter / qty).toFixed(2)}/unit)\n\n💡 *To see discount calculations for any specific product, ask e.g. "Final price for ${p.name}".*`;
          } else {
            aiText = `Currently, all products are billed at our standard wholesale rates without additional volume slab tiers. Standard wholesale pricing applies across all quantities.`;
          }
        } else if (isFestiveDeliveryScheduleQuery) {
          const festQueryStatus = checkFestivalQueryStatus(lower, now);
          if (primaryFest) {
            aiText = `🚚 **${primaryFest.name} & Festive Delivery Schedule — Patna Central Hub**\n\nDuring ${primaryFest.name}, our Patna Central Distribution Hub operates on dedicated festive supply shifts to support regional retailers:\n\n• **Operating Window:** 08:00 AM to 08:00 PM IST.\n• **High-Priority Dispatches:** Orders placed before 12:00 PM are dispatched for same-day delivery across Patna and surrounding districts.\n• **Standard Bihar Route Timing:** 24 to 48-hour delivery across all 38 districts of Bihar.\n• **Customer Support & Dispatch Hotline:** 📞 **${COMPANY_PROFILE.helplinePhone}**\n\n💡 *You can track real-time dispatch progress on **[Track Order](/dashboard/track)**.*`;
          } else if (festQueryStatus?.isExpired) {
            const festName = festQueryStatus.festival.name;
            aiText = `🚚 **${festName} Concluded — Standard Delivery Schedule Active**\n\nThe festive observance of **${festName}** has concluded for this season. **Ashirwad Enterprises** has resumed standard regular wholesale distribution schedules from our Patna Central Hub across all 38 districts of Bihar:\n\n• **Operating Window:** 08:00 AM to 08:00 PM IST.\n• **Standard Bihar Route Timing:** 24 to 48-hour delivery across all 38 districts of Bihar.\n• **Priority Express Delivery:** Orders placed before 12:00 PM are dispatched for same-day delivery in Patna and surrounding zones.\n• **Customer Support & Dispatch Hotline:** 📞 **${COMPANY_PROFILE.helplinePhone}**\n\n💡 *You can track real-time dispatch progress on **[Track Order](/dashboard/track)**.*`;
          } else {
            aiText = `🚚 **Wholesale Distribution & Delivery Schedule — Patna Central Hub**\n\nOur Patna Central Distribution Hub operates standard commercial dispatch shifts across all 38 districts of Bihar:\n\n• **Operating Window:** 08:00 AM to 08:00 PM IST.\n• **Standard Bihar Route Timing:** 24 to 48-hour delivery across all 38 districts of Bihar.\n• **Priority Express Delivery:** Orders placed before 12:00 PM are dispatched for same-day delivery in Patna and surrounding zones.\n• **Customer Support & Dispatch Hotline:** 📞 **${COMPANY_PROFILE.helplinePhone}**\n\n💡 *You can track real-time dispatch progress on **[Track Order](/dashboard/track)**.*`;
          }
        } else if (isSupportQuery) {
          aiText = `📞 **Ashirwad Enterprises — Customer Care & Helpdesk Support**\n\nOur central support team in Patna is available to assist you with wholesale orders, deliveries, and billing:\n\n• **Direct Phone Helpline:** 📞 **${COMPANY_PROFILE.helplinePhone}** / **${COMPANY_PROFILE.secondaryPhone}**\n• **Official Support Email:** ✉️ **${COMPANY_PROFILE.supportEmail}**\n• **Central Distribution Hub:** 🏢 ${COMPANY_PROFILE.headquarters}\n• **Helpdesk Working Hours:** ⏰ ${COMPANY_PROFILE.workingHours}\n• **Support Ticket Desk:** 👉 **[Raise Support Ticket](/support/ticket)**\n• **Live Chat Assistance:** 👉 **[Chat Assistance](/support/chat)**`;
        } else if (isDateQuery) {
          const istDateStr = now.toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'Asia/Kolkata'
          });
          const istTimeStr = now.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
            timeZone: 'Asia/Kolkata'
          });
          const festInfo = primaryFest ? `\n• **Active Festive Observance:** ✨ **${primaryFest.name}**` : '';
          aiText = `📅 **Current Date & Operating Status**\n\n• **Today's Date:** **${istDateStr}**\n• **Current Time:** 🕒 **${istTimeStr} (IST)**\n• **Patna Central Hub:** 🟢 Open & Operational (08:00 AM – 08:00 PM IST)${festInfo}\n\nHow can I help you with your wholesale catalog or orders today?`;
        } else if (isOfferQuery) {
          if (targetBrandProducts.length > 0) {
            const prodsWithSlabs = targetBrandProducts.filter(p => p.slabs && p.slabs.length > 0);
            if (prodsWithSlabs.length > 0) {
              const details = prodsWithSlabs.map(p => {
                const stockStatus = p.stock > 0 ? `🟢 **In Stock (${p.stock} units)**` : `🔴 **Out of Stock**`;
                const mrpPart = p.mrp > p.price ? ` | MRP: ~~₹${p.mrp}~~` : '';
                const slabLines = p.slabs.map((s, idx) => {
                  const qty = Number(s.min_quantity || 0);
                  const price = Number(p.price || 0);
                  const totalBefore = qty * price;
                  const discount = s.discount_type === 'percent' ? totalBefore * (Number(s.discount_value) / 100) : Number(s.discount_value) * qty;
                  const totalAfter = Math.max(0, totalBefore - discount);
                  const unitPriceAfter = qty > 0 ? (totalAfter / qty).toFixed(2) : price;
                  const discTag = s.discount_type === 'percent' ? `${s.discount_value}% OFF` : `₹${s.discount_value} OFF/UNIT`;
                  const valStr = s.start_date && s.end_date ? ` *(Valid: ${new Date(s.start_date).toLocaleDateString('en-IN')} to ${new Date(s.end_date).toLocaleDateString('en-IN')})*` : '';
                  return `   • **Tier ${idx + 1} (Buy ${qty}+ units):** **${discTag}** → Effective: **₹${unitPriceAfter}/unit** (Batch Total: ~~₹${totalBefore}~~ **₹${totalAfter}**)${valStr}`;
                }).join('\n');
                const outOfStockAlert = p.stock <= 0 ? `\n⚠️ *This SKU is currently out of stock. Active slab discounts will apply automatically once restocked.*` : '';
                return `🏷️ **${p.name}** (${p.pack})\n• **Current Wholesale Price:** **₹${p.price}**${mrpPart}\n• **Stock Availability:** ${stockStatus}\n• **Active Volume Slab Tiers:**\n${slabLines}${outOfStockAlert}`;
              }).join('\n\n---\n\n');

              aiText = `### 🏷️ Live Bulk Slab Discount Details\n\nHere are the currently active, live slab offers for your selected product:\n\n${details}\n\n💡 *Discounts are automatically calculated at checkout when quantity thresholds are reached!*`;
            } else {
              const p = targetBrandProducts[0];
              const stockStatus = p.stock > 0 ? `🟢 In Stock (${p.stock} units)` : `🔴 Out of Stock`;
              aiText = `🏷️ **Product Offer Status: ${p.name}**\n\n• **Product Code / SKU:** ${p.pack}\n• **Current Wholesale Price:** ₹${p.price}${p.mrp > p.price ? ` (MRP: ₹${p.mrp})` : ''}\n• **Stock Availability:** ${stockStatus}\n\nℹ️ **Currently, there are no active bulk volume slab discounts configured for ${p.name}.** Standard wholesale pricing of ₹${p.price} applies across all quantities.\n\nYou can browse other active volume offers below or check [All Products & Offers](/products).`;
            }
          } else {
            // General offers query: display all currently active live slab offers
            const activeProducts = products.filter(p => p.slabs && p.slabs.length > 0);
            if (activeProducts.length > 0) {
              const details = activeProducts.map((p, pIdx) => {
                const stockStatus = p.stock > 0 ? `🟢 In Stock (${p.stock} units)` : `🔴 Out of Stock`;
                const mrpPart = p.mrp > p.price ? ` | MRP: ~~₹${p.mrp}~~` : '';
                const slabLines = p.slabs.map((s, idx) => {
                  const qty = Number(s.min_quantity || 0);
                  const price = Number(p.price || 0);
                  const totalBefore = qty * price;
                  const discount = s.discount_type === 'percent' ? totalBefore * (Number(s.discount_value) / 100) : Number(s.discount_value) * qty;
                  const totalAfter = Math.max(0, totalBefore - discount);
                  const unitPriceAfter = qty > 0 ? (totalAfter / qty).toFixed(2) : price;
                  const discTag = s.discount_type === 'percent' ? `${s.discount_value}% OFF` : `₹${s.discount_value} OFF/UNIT`;
                  const valStr = s.start_date && s.end_date ? ` *(Valid: ${new Date(s.start_date).toLocaleDateString('en-IN')} to ${new Date(s.end_date).toLocaleDateString('en-IN')})*` : '';
                  return `   • **Tier ${idx + 1} (Buy ${qty}+ units):** **${discTag}** → Effective: **₹${unitPriceAfter}/unit** (Batch Total: ~~₹${totalBefore}~~ **₹${totalAfter}**)${valStr}`;
                }).join('\n');
                const outOfStockAlert = p.stock <= 0 ? `\n   *(Currently Out of Stock)*` : '';
                return `**${pIdx + 1}. ${p.name}** (${p.pack})\n• **Wholesale Price:** **₹${p.price}**${mrpPart}\n• **Stock Availability:** ${stockStatus}\n• **Active Tiers:**\n${slabLines}${outOfStockAlert}`;
              }).join('\n\n');

              aiText = `### 🏷️ All Currently Active Bulk Slab Offers\n\nHere are all live volume discount tiers currently active in our Patna warehouse inventory:\n\n${details}\n\n💡 *Slab discounts are applied in real-time as you increase crate quantities in your cart.*`;
            } else {
              aiText = `Currently, there are no active bulk volume slab discounts configured in the catalog. Standard wholesale pricing applies across all products.`;
            }
          }
        } else if (lower.includes('thank') || lower.includes('thx') || lower === 'ok' || lower === 'got it') {
          aiText = `You're very welcome, **${cleanUserName}**! 😊 It's always a pleasure assisting you. Let me know if you need anything else!`;
        } else if (isGreetingQuery || /^(?:hi+|hello+|hey+|heyy+|namaste|pranam|hola|good\s*(?:morning|afternoon|evening))\b/i.test(lower.trim())) {
          const shortName = cleanUserName ? cleanUserName.split(' ')[0] : 'Partner';
          aiText = `👋 Hello **${shortName}**! Welcome to **Ashirwad Enterprises** wholesale portal. How can I assist you with orders, catalog stock, or wholesale pricing today?`;
        } else if (isFestivalGreetingQuery) {
          const festQueryStatus = checkFestivalQueryStatus(lower, now);
          if (festQueryStatus?.isExpired) {
            const expiredFestName = festQueryStatus.festival.name;
            aiText = `✨ **${expiredFestName} Concluded** ✨\n\nThe festive celebration of **${expiredFestName}** has concluded for this season. **Ashirwad Enterprises** has resumed standard regular wholesale dispatches from our Patna Central Distribution Hub across all 38 districts of Bihar. How can we support your regular wholesale inventory needs today?`;
          } else if (primaryFest) {
            aiText = `✨ **${primaryFest.name.toUpperCase()} GREETINGS** ✨\n\n${primaryFest.wish}\n\nOur Patna Central Hub is operational to fulfill your festive wholesale requirements across Bihar.\n\nHow can I help you with your inventory or orders today?`;
          } else {
            const shortName = cleanUserName ? cleanUserName.split(' ')[0] : 'Partner';
            aiText = `👋 Hello **${shortName}**! Welcome to **Ashirwad Enterprises**. Standard wholesale dispatches are active across Bihar from our Patna Central Distribution Hub. How can I assist you today?`;
          }
        } else if (retrievedDocs && retrievedDocs.length > 0 && retrievedDocs[0].score >= 3) {
          const topDoc = retrievedDocs[0];
          aiText = `### 📋 ${topDoc.title} (${topDoc.category})\n\n${topDoc.text}\n\n💡 *For full details, visit our official [Policies](/${topDoc.category.toLowerCase().includes('policy') ? 'privacy-policy' : 'about'}).*`;
        } else {
          if (isGuest) {
            aiText = `Hello **${cleanUserName}**! Welcome to **Ashirwad Enterprises**. I'm here to assist you with our public wholesale catalog, bulk volume slab pricing, delivery coverage across Bihar, and payment methods. What can I help you find today?`;
          } else {
            aiText = `Hello **${cleanUserName}**! I'm your Ashirwad Enterprises Assistant. You can ask me about live warehouse inventory, volume slab discounts, order tracking, settings navigation, support tickets, or payment methods. How may I help you today?`;
          }
        }
      }

      const finalCleanReply = (isGreetingQuery || isFestivalGreetingQuery || isCompanyQuery) ? aiText : replaceBrandWithTitle(aiText, resolvedDistributorTitle);

      // Log Query & Analytics
      const queryLogId = logChatbotQuery({
        userId: userId || null,
        userName: cleanUserName,
        userEmail: userEmail || userProfile?.email || null,
        userPhone: userProfile?.mobile_number || userProfile?.phone || null,
        query: userText,
        reply: finalCleanReply,
        intent: primaryIntent,
        confidence: confidence,
        sources: sources,
        metadata: {
          order_id: matchedOrder?.id || null,
          matched_setting: matchedSetting?.id || null,
          intents: detectedIntentsList,
          total_products_returned: finalProducts.length
        }
      });

      // Asynchronous insert to Supabase if table exists
      try {
        db.from('chatbot_queries').insert({
          user_id: userId || null,
          user_name: cleanUserName,
          user_email: userEmail || userProfile?.email || null,
          user_phone: userProfile?.mobile_number || userProfile?.phone || null,
          query: userText,
          reply: finalCleanReply,
          intent: primaryIntent,
          created_at: new Date().toISOString()
        }).then(() => {}).catch(() => {});
      } catch (_) {}

      // Dynamic Contextual Smart Follow-Ups based on query, bot reply, intents, entities, and history
      const followUps = generateSmartFollowUps({
        queryText: userText,
        aiReply: finalCleanReply,
        intents: detectedIntentsList,
        matchedSetting,
        matchedOrder,
        matchedProduct: (finalProducts && finalProducts[0]) || (matchedProducts && matchedProducts[0]) || null,
        history,
        isUserPremium
      });

      return res.json({
        id: queryLogId,
        reply: finalCleanReply,
        products: (isGreetingQuery || isFestivalGreetingQuery) ? [] : (isInformationalOrOrderLookup ? [] : (isNewOrderQuery && finalProducts.length === 0 ? products : finalProducts)),
        orders: (isGreetingQuery || isFestivalGreetingQuery) ? [] : (matchedOrder ? [matchedOrder] : (isOrderQuery ? userOrders.slice(0, 2) : [])),
        matchedOrder: (isGreetingQuery || isFestivalGreetingQuery) ? null : matchedOrder,
        matchedSetting: (isGreetingQuery || isFestivalGreetingQuery) ? null : (matchedSetting ? {
          id: matchedSetting.id,
          label: matchedSetting.label,
          group: matchedSetting.group,
          icon: matchedSetting.icon,
          tabHash: matchedSetting.tabHash,
          url: matchedSetting.url
        } : null),
        confidence: (isGreetingQuery || isFestivalGreetingQuery) ? 0.99 : confidence,
        sources: (isGreetingQuery || isFestivalGreetingQuery) ? [] : sources,
        intents: detectedIntentsList,
        festival: (isGreetingQuery || isFestivalGreetingQuery) && primaryFest ? {
          id: primaryFest.id,
          name: primaryFest.name,
          hindiName: primaryFest.hindiName,
          icon: primaryFest.icon,
          category: primaryFest.category,
          status: primaryFest.status,
          theme: primaryFest.theme,
          wish: primaryFest.wish,
          quickActions: primaryFest.quickActions,
          startDate: primaryFest.startDate,
          endDate: primaryFest.endDate
        } : null,
        followUps: (isGreetingQuery || isFestivalGreetingQuery)
          ? (primaryFest
              ? primaryFest.quickActions
              : (isGuest
                  ? ['Tell me about your company', 'What products do you distribute in Bihar?', 'What are the volume slab discounts?', 'What are your delivery schedules?']
                  : ['Check live warehouse stock', 'Review recent wholesale orders', 'Track dispatch from Patna Hub', 'Explore active volume offers']))
          : (isCompanyQuery
              ? ['What products do you distribute in Bihar?', 'What are the volume slab discounts?', 'What are your delivery schedules?', 'What payment methods are accepted?']
              : followUps),
        isCancellationQuery: isCancellationQuery,
        isContactQuery: isContactOrOfficeQuery,
        isProfileQuery: isProfileQuery,
        isInvoiceQuery: isInvoiceQuery,
        isPremiumQuery: isPremiumQuery,
        isQrQuery: Boolean(isQrQuery),
        isPremiumCancellationQuery: isPremiumCancellationQuery,
        isExplainCancelPolicyQuery: isExplainCancelPolicyQuery,
        isCurrentlyPremium: Boolean(isUserPremium),
        canLearnMore: Boolean(isPremiumCancellationQuery && !isUserPremium),
        premiumData: {
          isPremium: isUserPremium,
          membershipId: membershipId,
          invoiceNum: invoiceNum,
          cleanName: cleanUserName,
          renewalDate: renewalDateStr,
          remainingDeliveries: remainingExpressCount,
          expressUsed: expressUsedCount,
          estimatedSavings: expressUsedCount * 500,
          qrImageSrc: qrImageSrc,
          verifyUrl: verifyUrl,
          price: 999,
          walletBalance: liveWalletBalance
        },
        isPurchaseReportQuery: isPurchaseReportQuery,
        isNewOrderQuery: isNewOrderQuery,
        isCatalogQuery: lower.includes('catalog'),
        offers: isOfferQuery ? activeOffers : [],
        quickActions: [
          { label: '⚙️ Settings Guide', query: 'Tell me about settings features and sections' },
          { label: '🔒 Change Password', query: 'How do I change my password in Settings?' },
          { label: '📄 KYC Documents', query: 'How do I upload KYC documents in Settings?' },
          { label: '📦 Track Order', query: 'Where is my order and who is delivering?' },
          { label: '🪙 Wallet Balance', query: 'What is my current wallet balance?' },
          { label: '💰 Volume Offers', query: 'What volume offers and slab discounts are active?' }
        ]
      });

    } catch (err) {
      console.error('Chatbot API error:', err);
      res.status(500).json({
        error: 'Failed to process chatbot message',
        details: err.message
      });
    }
  });

  // 4. LEVEL 3: User Feedback Endpoint (Thumbs up / Thumbs down / Rating)
  router.post('/feedback', (req, res) => {
    try {
      const { queryId, userId, helpful, rating, comment } = req.body;
      const feedback = logFeedback({ queryId, userId, helpful, rating, comment });
      return res.json({ success: true, message: 'Thank you! Your feedback has been recorded.', feedback });
    } catch (err) {
      console.error('Feedback recording error:', err);
      return res.status(500).json({ error: 'Failed to record feedback' });
    }
  });

  // 5. LEVEL 3: Chat History Endpoint
  router.get('/history', (req, res) => {
    try {
      const { userId } = req.query;
      let queries = [];
      if (fs.existsSync(queriesLogFilePath)) {
        try {
          queries = JSON.parse(fs.readFileSync(queriesLogFilePath, 'utf8')) || [];
        } catch (_) {}
      }
      if (userId) {
        queries = queries.filter(q => String(q.user_id) === String(userId));
      }
      return res.json({ success: true, count: queries.length, history: queries.slice(0, 50) });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to fetch history' });
    }
  });

  // 6. LEVEL 3: Clear Chat History Endpoint
  router.post('/history/clear', (req, res) => {
    try {
      const { userId } = req.body;
      if (fs.existsSync(queriesLogFilePath)) {
        try {
          let list = JSON.parse(fs.readFileSync(queriesLogFilePath, 'utf8')) || [];
          if (userId) {
            list = list.filter(q => String(q.user_id) !== String(userId));
          } else {
            list = [];
          }
          fs.writeFileSync(queriesLogFilePath, JSON.stringify(list, null, 2), 'utf8');
        } catch (_) {}
      }
      return res.json({ success: true, message: 'Chat history cleared successfully' });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to clear history' });
    }
  });

  // 7. LEVEL 3: Conversation Summarization Endpoint
  router.post('/summarize', async (req, res) => {
    try {
      const { history = [], userId } = req.body;
      if (!Array.isArray(history) || history.length === 0) {
        return res.json({ success: true, summary: 'No conversation messages to summarize.' });
      }

      const userMessages = history.filter(m => m.role === 'user' || m.type === 'user').map(m => m.content || m.text).filter(Boolean);
      const botMessages = history.filter(m => m.role === 'assistant' || m.role === 'model' || m.type === 'bot').map(m => m.content || m.text).filter(Boolean);

      const summaryLines = [
        `### 📝 Conversation Summary (${history.length} messages exchanged)`,
        `• **Key Topics Inquired:** ${userMessages.slice(-4).join(', ') || 'General Inquiries'}`,
        `• **Latest Resolution:** Provided verified operational details and guided navigation steps.`,
        `• **Action Items:** Review identified Settings sections or open [Orders](/dashboard/orders) for invoice downloads.`
      ];

      return res.json({
        success: true,
        summary: summaryLines.join('\n')
      });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to summarize conversation' });
    }
  });

  // 8. LEVEL 3: Analytics Endpoint (For Admin & Intelligence)
  router.get('/analytics', (req, res) => {
    try {
      let queries = [];
      let feedback = [];
      if (fs.existsSync(queriesLogFilePath)) {
        try { queries = JSON.parse(fs.readFileSync(queriesLogFilePath, 'utf8')) || []; } catch (_) {}
      }
      if (fs.existsSync(feedbackLogFilePath)) {
        try { feedback = JSON.parse(fs.readFileSync(feedbackLogFilePath, 'utf8')) || []; } catch (_) {}
      }

      const totalQueries = queries.length;
      const intentCounts = {};
      let totalConfidence = 0;
      let validConfCount = 0;

      queries.forEach(q => {
        const intent = q.intent || 'general';
        intentCounts[intent] = (intentCounts[intent] || 0) + 1;
        if (q.confidence) {
          totalConfidence += Number(q.confidence);
          validConfCount++;
        }
      });

      const avgConfidence = validConfCount > 0 ? Number((totalConfidence / validConfCount).toFixed(2)) : 0.88;
      const helpfulCount = feedback.filter(f => f.helpful).length;
      const totalFeedback = feedback.length;
      const satisfactionRate = totalFeedback > 0 ? Math.round((helpfulCount / totalFeedback) * 100) : 95;

      return res.json({
        success: true,
        totalQueries,
        intentCounts,
        avgConfidence,
        satisfactionRate,
        totalFeedback,
        topIntents: Object.entries(intentCounts).sort((a, b) => b[1] - a[1]).slice(0, 5)
      });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to generate analytics' });
    }
  });

  // Admin endpoint: Fetch all logged queries
  router.get('/admin/queries', async (req, res) => {
    try {
      let queries = [];
      if (fs.existsSync(queriesLogFilePath)) {
        try {
          queries = JSON.parse(fs.readFileSync(queriesLogFilePath, 'utf8')) || [];
        } catch (_) {}
      }

      try {
        const { data: dbQueries } = await db.from('chatbot_queries').select('*').order('created_at', { ascending: false }).limit(300);
        if (Array.isArray(dbQueries) && dbQueries.length > 0) {
          const ids = new Set(queries.map(q => q.id || q.created_at));
          for (const dq of dbQueries) {
            if (!ids.has(dq.id) && !ids.has(dq.created_at)) {
              queries.push(dq);
            }
          }
        }
      } catch (_) {}

      queries.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      return res.json({
        success: true,
        count: queries.length,
        queries: queries
      });
    } catch (err) {
      console.error('Error fetching admin queries:', err);
      return res.status(500).json({ error: 'Failed to fetch chatbot queries' });
    }
  });

  // Admin endpoint: Delete a query
  router.delete('/admin/queries/:id', async (req, res) => {
    try {
      const { id } = req.params;
      if (fs.existsSync(queriesLogFilePath)) {
        try {
          let list = JSON.parse(fs.readFileSync(queriesLogFilePath, 'utf8')) || [];
          list = list.filter(q => q.id !== id);
          fs.writeFileSync(queriesLogFilePath, JSON.stringify(list, null, 2), 'utf8');
        } catch (_) {}
      }
      try {
        await db.from('chatbot_queries').delete().eq('id', id);
      } catch (_) {}
      return res.json({ success: true, message: 'Query deleted successfully' });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to delete query' });
    }
  });

  // Admin endpoint: Clear all queries
  router.post('/admin/queries/clear', async (req, res) => {
    try {
      if (fs.existsSync(queriesLogFilePath)) {
        fs.writeFileSync(queriesLogFilePath, JSON.stringify([], null, 2), 'utf8');
      }
      try {
        await db.from('chatbot_queries').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      } catch (_) {}
      return res.json({ success: true, message: 'All queries cleared successfully' });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to clear queries' });
    }
  });

  return router;
}
