import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { COMPANY_PROFILE, WEBSITE_PAGES, SETTINGS_SECTIONS, POLICIES, FAQS } from '../lib/knowledgeBase.js';
import { detectIntents, matchSettingsSection, retrieveKnowledge, computeConfidenceScore, generateSmartFollowUps, tokenize } from '../lib/ragEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const historyFilePath = path.join(__dirname, '../data/premium_history.json');
const queriesLogFilePath = path.join(__dirname, '../data/chatbot_queries.json');
const feedbackLogFilePath = path.join(__dirname, '../data/user_feedback.json');
const conversationsFilePath = path.join(__dirname, '../data/chatbot_conversations.json');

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
    .replace(/Authorized\s+PepsiCo\s+Central\s+Distributor/gi, cleanTitle)
    .replace(/Authorized\s+PepsiCo\s+Distributor/gi, cleanTitle)
    .replace(/Authorized\s+PepsiCo\s+Wholesaler/gi, cleanTitle)
    .replace(/Authorized\s+PepsiCo/gi, cleanTitle)
    .replace(/Official\s+PepsiCo/gi, `Official ${cleanTitle}`)
    .replace(/PepsiCo\s+Partner/gi, `${cleanTitle} Partner`)
    .replace(/PepsiCo\s+Central\s+Distributor/gi, cleanTitle)
    .replace(/PepsiCo\s+Priority\s+Express/gi, `Priority Express`)
    .replace(/PepsiCo\s+Item/gi, `${cleanTitle} Item`)
    .replace(/\bPepsiCo\b/gi, cleanTitle)
    .replace(/\bpepsico\b/gi, cleanTitle)
    .replace(/\bpepeici\b/gi, cleanTitle);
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
      pack: parsedMeta.sku || p.unit || (p.name.match(/\b\d+\s*(?:ml|l|g|kg|pcs|pkts)\b/i)?.[0]) || 'Standard Pack',
      description: typeof parsedMeta.description === 'string' ? parsedMeta.description : (p.description || ''),
      slabs: productActiveSlabs,
      status: isComingSoon ? 'coming_soon' : (Number(p.stock || 0) <= 0 ? 'out_of_stock' : 'available'),
      is_coming_soon: isComingSoon,
      expected_launch_date: parsedMeta.expected_launch_date || null,
      early_access: Boolean(parsedMeta.early_access || isComingSoon),
      metadata: parsedMeta
    };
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

  // 3. Chatbot Core Message Engine (Enhanced with Levels 1, 2, and 3 AI Engine)
  router.post('/message', async (req, res) => {
    try {
      const {
        message = '',
        history = [],
        user = {},
        cart = {},
        userId: directUserId,
        distributorTitle: passedDistributorTitle
      } = req.body;

      const userText = String(message || '').trim();
      const rawUserId = user.id || directUserId || req.body.userId || user.user_id || null;
      const userEmail = user.email || null;
      const userRole = String(user.role || 'user').toLowerCase();
      const clientPassedWallet = (user.wallet_balance !== undefined && user.wallet_balance !== null && !isNaN(Number(user.wallet_balance))) ? Number(user.wallet_balance) : null;
      const userName = user.full_name || user.name || (userEmail ? userEmail.split('@')[0] : 'Valued Wholesale Partner');

      if (!userText) {
        return res.status(400).json({ error: 'Message cannot be empty' });
      }

      // 1. LEVEL 2 & 3: Multi-Intent Detection & RAG Retrieval
      const detectedIntentsList = detectIntents(userText);
      const primaryIntent = detectedIntentsList[0] || 'general';
      const retrievedDocs = retrieveKnowledge(userText, 5);
      const matchedSetting = matchSettingsSection(userText);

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

      // Fetch live catalog, volume slabs, offers, and branding from database
      const [productsRes, slabsRes, offersRes, brandingRes] = await Promise.all([
        db.from('products').select('*').eq('is_active', true),
        db.from('product_slabs').select('*'),
        db.from('offers').select('*').eq('is_active', true),
        db.from('app_settings').select('key, value').in('key', ['admin_profile', 'distributor_title'])
      ]);

      let resolvedDistributorTitle = passedDistributorTitle || '';
      if (!resolvedDistributorTitle && brandingRes?.data) {
        const titleRow = brandingRes.data.find(r => r.key === 'distributor_title');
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

      const rawProducts = productsRes.data || [];
      const now = new Date();
      const allSlabs = (slabsRes.data || []).filter(s => {
        const hasStarted = !s.start_date || new Date(s.start_date) <= now;
        const hasNotExpired = !s.end_date || new Date(s.end_date) >= now;
        return hasStarted && hasNotExpired;
      }).sort((a, b) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0));

      const activeOffers = (offersRes.data || []).map(o => ({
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
      const isOptOutQuery = /dont\s*want|don't\s*want|no\s*(?:premium|primum|primium|upgrade|vip)|not\s*(?:upgrading|interested|want)|cancel\s*upgrade|stay\s*standard|dont\s*what\s*to/i.test(lower);
      const isPremiumQuery = !isOptOutQuery && !isPremiumCancellationQuery && !isExplainCancelPolicyQuery && /premium|primum|primium|vip|membership|member\s*ship|upgrade|upgare|upgrad|subscribe.*premium|become.*vip|vip.*pass|vip.*qr|premium.*qr|certificate.*qr|vip.*certificate/i.test(lower);
      const isProfileQuery = !isPremiumQuery && !isPremiumCancellationQuery && !isExplainCancelPolicyQuery && /my\s*profile|profile\s*detil|profile\s*detail|account\s*detil|account\s*detail|account\s*status|accout\s*staus|account\s*staus|accout\s*status|my\s*account|who\s*am\s*i|my\s*details|user\s*profile|account\s*standing/i.test(lower) && !matchedSetting;
      const isWalletQuery = !isProfileQuery && !isPremiumQuery && !isPremiumCancellationQuery && /wallet|balance|paisa|rupee|my\s*balance|wallet\s*balance|add\s*money|wallet\s*amount/i.test(lower) && !matchedSetting;
      const isSupportQuery = /support|helpdesk|customer\s*care|complain|raise\s*ticket|chat\s*assist|service\s*window|email\s*support|helpline/i.test(lower) && !matchedSetting;
      const isInvoiceQuery = !isRefundPolicyQuery && !isCancellationQuery && !isGeneralPolicyQuery && !isPremiumQuery && !isPremiumCancellationQuery && /invoice|incoive|tax\s*invoice|bill|receipt|download\s*invoice|show\s*invoice|order\s*bill|get\s*invoice/i.test(lower);
      const isPremiumFeaturesOnlyQuery = /^(?:show\s*)?(?:primum|premium|primium|vip)\s*feature[s]?$|features?\s*of\s*(?:premium|primum|primium|vip)|what\s*are\s*(?:the\s*)?(?:features|benefits)\s*of\s*(?:premium|primum|primium|vip)|benefits\s*of\s*(?:premium|primum|primium|vip)/i.test(lower.trim());

      const orderTokenMatch = lower.match(/(?:order\s*(?:id|#|no\.?)?\s*[:\-]?\s*)?([0-9a-f]{8}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?|sd-[a-z0-9-]+|pd-[a-z0-9-]+|ex-[a-z0-9-]+|ord-[a-z0-9-]+|[#$]+[a-z0-9-]+)/i);
      const isExplicitOrderQuery = Boolean(orderTokenMatch) || /order\s*detail|order\s*detil|my\s*order|track\s*order|track\s*my|where\s*is\s*my\s*order|delivery\s*status|order\s*status|latest\s*order|last\s*order|past\s*order/i.test(lower);
      const isOrderQuery = !isNewOrderQuery && !isContactOrOfficeQuery && !isProfileQuery && !isGeneralPolicyQuery && !isInvoiceQuery && !isPremiumQuery && !isPremiumCancellationQuery && (isPurchaseReportQuery || isAllOrdersQuery || isCancellationQuery || isDeliveryPartnerQuery || isExplicitOrderQuery);

      // 2. LEVEL 2: Fetch Live Real-Time Database Information (Strict Role-Based User Scoping)
      let userId = rawUserId;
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

      try {
        if (userId && String(userId).startsWith('PEP-USR-')) {
          const hexPrefix = String(userId).replace(/^PEP-USR-/i, '').toLowerCase();
          const { data: uMatch } = await db.from('users').select('*').ilike('id', `${hexPrefix}%`).maybeSingle();
          if (uMatch) {
            userId = uMatch.id;
            userProfile = uMatch;
          }
        }
        if (!userProfile && userId) {
          const { data: uMatch } = await db.from('users').select('*').eq('id', userId).maybeSingle();
          if (uMatch) {
            userProfile = uMatch;
            userId = userProfile.id;
          }
        }
        if (!userProfile && userEmail) {
          const { data: uMatch } = await db.from('users').select('*').eq('email', userEmail).maybeSingle();
          if (uMatch) {
            userProfile = uMatch;
            userId = userProfile.id;
          }
        }

        let orderQueryBuilder = db.from('orders').select('*').order('created_at', { ascending: false }).limit(50);
        if (userId) {
          orderQueryBuilder = orderQueryBuilder.eq('user_id', userId);
        }

        const [ordersRes, partnersRes, docsRes, addrsRes, walletRes, walletTxRes, notifsRes, ticketsRes] = await Promise.all([
          orderQueryBuilder,
          db.from('delivery_partners').select('id, delivery_partner_id, name, mobile_number, vehicle_type, vehicle_number, assigned_area, status'),
          userId ? db.from('user_verification_documents').select('*').eq('user_id', userId) : Promise.resolve({ data: [] }),
          userId ? db.from('addresses').select('*').eq('user_id', userId).order('is_default', { ascending: false }) : Promise.resolve({ data: [] }),
          userId ? db.from('wallets').select('*').eq('user_id', userId).maybeSingle() : Promise.resolve({ data: null }),
          userId ? db.from('wallet_transactions').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(5) : Promise.resolve({ data: [] }),
          userId ? db.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(5) : Promise.resolve({ data: [] }),
          userId ? db.from('support_tickets').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(5) : Promise.resolve({ data: [] })
        ]);

        if (docsRes && Array.isArray(docsRes.data)) userDocs = docsRes.data;
        if (addrsRes && Array.isArray(addrsRes.data)) userAddresses = addrsRes.data;
        userWallet = walletRes?.data || null;
        walletTransactions = Array.isArray(walletTxRes?.data) ? walletTxRes.data : [];
        userNotifications = Array.isArray(notifsRes?.data) ? notifsRes.data : [];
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
              .select('*')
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
        { key: 'mountain dew', match: (n) => n.includes('mountain dew') || n.includes('dew') },
        { key: 'dew', match: (n) => n.includes('mountain dew') || n.includes('dew') },
        { key: 'magic masala', match: (n) => n.includes('magic masala') },
        { key: 'tomato tango', match: (n) => n.includes('tomato tango') },
        { key: 'cream & onion', match: (n) => n.includes('cream') && n.includes('onion') },
        { key: 'kurkure', match: (n) => n.includes('kurkure') },
        { key: 'cheetos', match: (n) => n.includes('cheeto') },
        { key: 'uncle chipps', match: (n) => n.includes('uncle') || n.includes('chipp') },
        { key: 'aquafina', match: (n) => n.includes('aquafina') },
        { key: '7up', match: (n) => n.includes('7up') || n.includes('7 up') },
        { key: 'sting', match: (n) => n.includes('sting') },
        { key: 'mirinda', match: (n) => n.includes('mirinda') },
        { key: 'pepsi black', match: (n) => n.includes('pepsi black') },
        { key: 'pepsi', match: (n) => n.includes('pepsi') },
        { key: 'lays', match: (n) => n.includes('lay') },
        { key: 'doritos', match: (n) => n.includes('dorito') },
        { key: 'gatorade', match: (n) => n.includes('gatorade') },
        { key: 'tropicana', match: (n) => n.includes('tropicana') },
        { key: 'nimbooz', match: (n) => n.includes('nimbooz') },
        { key: 'slice', match: (n) => n.includes('slice') },
        { key: 'quaker', match: (n) => n.includes('quaker') }
      ];

      const matchedBrands = specificBrands.filter(b => new RegExp(`\\b${b.key}\\b`, 'i').test(cleanUserQuery));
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

      const isInformationalOrOrderLookup = Boolean(matchedSetting) || isOrderQuery || isAllOrdersQuery || isPurchaseReportQuery || isCancellationQuery || isDeliveryPartnerQuery || isExplicitOrderQuery || isContactOrOfficeQuery || isProfileQuery || isGeneralPolicyQuery || isInvoiceQuery || isPremiumQuery;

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

      const cleanUserName = (userProfile?.full_name || userName || 'Ashirwad Kumar').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim();
      const rawUid = userId || userProfile?.id || '';
      const accountUid = 'PEP-USR-' + (rawUid ? String(rawUid).replace(/-/g, '').substring(0, 8).toUpperCase() : '57831B37');
      const activeSub = rawUid ? getActiveSubscription(rawUid) : null;

      const membershipId = activeSub?.membershipId || ('MEM-' + Math.abs(
        [...((userId || 'usr') + 'membership')].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0)
      ).toString(16).toUpperCase().slice(0, 6));

      const invoiceNum = activeSub?.invoiceNo || ('PEP-INV-' + String(userId || 'inv').replace(/-/g, '').substring(0, 6).toUpperCase());
      const verifyUrl = `https://pepsico-frontend.vercel.app/verify/membership?id=${membershipId}&invoice=${invoiceNum}&name=${encodeURIComponent(cleanUserName)}&uid=${encodeURIComponent(userId || '')}`;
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

          const systemPrompt = `You are the official Enterprise AI Assistant for Ashirwad Enterprises (${resolvedDistributorTitle}) in Patna, Bihar.
Customer: ${cleanUserName} (Role: ${userRole.toUpperCase()}, Tier: ${isUserPremium ? 'VIP Partner' : 'Standard Wholesale Account'})
Today's Date: ${todayDateStr} | Current Time: ${currentTimeStr}

CRITICAL OPERATIONAL RULES:
1. BRANDING: NEVER output "PepsiCo" or "pepsico". Always refer to our company and distribution hub as "Ashirwad Enterprises" or "${resolvedDistributorTitle}".
2. GROUND TRUTH DATABASE:
   - Wallet Balance: ₹${liveWalletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
   - Total Orders: ${totalLifetimeOrdersCount} (${inProgressOrdersCount} In Progress, ${deliveredOrdersCount} Delivered, ${cancelledOrdersCount} Cancelled)
   - Lifetime Spend: ₹${totalLifetimeSpent.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
   - KYC Status: ${kycStatusStr}
   - VIP Status: ${isUserPremium ? 'ACTIVE VIP PARTNER' : 'STANDARD ACCOUNT (NOT VIP)'}
   - NEVER invent or hard-code order numbers, dates, prices, or balances. If unavailable, clearly state so.
3. SETTINGS PAGE KNOWLEDGE:
   - When the user asks about settings or any profile/security/notification/billing preference:
   - Identify the exact section in Settings (1 of 16 sections).
   - Provide accurate, step-by-step navigation instructions using existing website functionality (/dashboard/settings#<tab_id>).
   - Do not provide incorrect steps or suggest features that are not available.
4. ROLE & DATA SECURITY:
   - Respect user roles and permissions.
   - Never expose admin, manager, financial, or another user's private data.
5. LIVE BULK SLAB OFFERS & VOLUME DISCOUNTS:
   - When the user asks about slab discounts or available offers, provide an answer relevant to their exact question.
   - Fetch and display ONLY the currently active, live slab discount details from the ground truth database below. Never show hard-coded, outdated, inactive, or unavailable slab offers.
   - If the user asks about a SPECIFIC product:
      - If it has active slabs in the ground truth below: display ONLY that product's live slab details, tiers, wholesale price, MRP, stock availability, quantity threshold, and discount percentage. Do NOT list other products.
      - If it has NO active slabs: clearly state that there are currently no active volume slab discounts configured for that product, and clearly display its current standard wholesale price and stock availability. Do NOT invent discounts or show unrelated items.
    - If the user asks for ALL available slab offers: display all currently active live slab offers from the ground truth below.
    - If a product is out of stock (stock <= 0), clearly display its OUT-OF-STOCK status.
    - Show all active tiers exactly according to the live product data. Do not invent or modify prices, stock quantities, discount percentages, or slab conditions.
6. CLEAN PROFESSIONAL PAGE NAVIGATION LINKS:
    - NEVER output raw internal URL paths enclosed in parentheses like "(/support/chat)", "(/dashboard/track)", "(/dashboard/profile)".
    - When suggesting website pages, always format them as markdown action links with clear descriptive text: e.g. [Track Order](/dashboard/track), [Support Chat](/support/chat), [My Profile](/dashboard/profile), [Products Catalog](/dashboard/products), [Wholesale Orders](/dashboard/orders), [Wholesale Wallet](/dashboard/wallet), [Account Settings](/dashboard/settings).
    - Never chain raw URLs together like "(/support/chat).(/dashboard/track)(/dashboard/profile)".
7. MOBILE APP NAVIGATION & FEATURES (ASHIRWAD MOBILE APP):
    - When the user asks how to do things in the mobile app, give precise instructions tailored to the mobile app layout:
    - INVOICE: In the mobile app, go to the "Orders" tab at the bottom, and tap the "📄 Invoice" button on any active or completed order card to view, download PDF, or share the official GST Tax Invoice. You can also tap the "📄 Invoice" button on the order card displayed directly here in the chatbot!
    - TRACK ORDER & DRIVER: Tap "🚚 Track Live" on your order card or open "Track Order" to see the live vehicle GPS route, assigned driver name & call button, and your 4-digit doorstep delivery OTP.
    - WHOLESALE WALLET: Tap the "Wallet" tab at the bottom to check your available pre-funded balance, top up via UPI / Razorpay, view credits/debits, or download your ledger statement PDF.
    - WHOLESALE CATALOG & SLABS: Tap the "Products" tab at the bottom to view our 33+ beverages & snacks with live stock count and automatic volume discounts (Tier 1: 5-9 units 5% OFF, Tier 2: 10-24 units 10% OFF, Tier 3: 25+ units 15% OFF).
    - CHECKOUT: In your "Cart", tap "Proceed to Checkout" to select your delivery warehouse address, pick Standard (Free) or Priority Express delivery, and pay via Wholesale Wallet, COD, or UPI.
    - SETTINGS & KYC: Tap "Settings" (or gear icon in Profile) to manage Profile, Delivery Addresses, KYC Documents (Aadhaar, PAN, GST, Trade license), Change Password, or toggle Light/Dark Mode.
    - SUPPORT & COMPLAINTS: Tap "Support Ticket" to report crate damages or bottle leakages with photo proof, or use "Chat Assistance" for live support from our Patna depot manager.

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

            const candidateModels = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.5-pro'];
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
        } else if (matchedOrder && isDeliveryPartnerQuery) {
          const p = matchedOrder.delivery_partner;
          if (p) {
            aiText = `🚚 **Assigned Delivery Partner Details for Order #${formatDisplayOrderId(matchedOrder)}**\n\n• **Driver / Partner Name:** ${p.name || `Verified ${resolvedDistributorTitle} Partner`}\n• **Contact Number:** 📞 **+91 ${p.mobile_number || '6203984567'}**\n• **Vehicle Details:** 🛵 ${p.vehicle_type === 'three_wheeler' ? 'Three-Wheeler' : (p.vehicle_type || 'Commercial Van')} (${p.vehicle_number || 'BR-01-AQ-0501'})\n• **Assigned Area / Route:** ${p.assigned_area || 'Patna Central Distribution Route'}\n• **Fulfillment Status:** 🟢 **${matchedOrder.delivery_status ? String(matchedOrder.delivery_status).toUpperCase() : 'ASSIGNED & ACTIVE'}**\n\n💡 *In the Mobile App, tap the **🚚 Track Live** button below or visit [Track Orders](/dashboard/track) to view the live GPS route, call your driver, and get your 4-digit doorstep delivery OTP.*`;
          } else {
            aiText = `📦 **Delivery Status for Order #${formatDisplayOrderId(matchedOrder)}**\n\n- **Status:** ${matchedOrder.status || 'Approved'}\n- **Delivery Progress:** Your order is currently being prepared at our Patna distribution hub. A dedicated delivery partner will be assigned upon dispatch.\n\n💡 *You can track real-time milestones and view your 4-digit handover OTP from the [Track Orders](/dashboard/track) screen.*`;
          }
        } else if (matchedOrder && isCancellationQuery) {
          const displayId = formatDisplayOrderId(matchedOrder);
          aiText = `### 📦 Live Order Status Check: #${displayId}\n- **Order Date:** ${new Date(matchedOrder.created_at).toLocaleDateString('en-IN')}\n- **Total Amount:** ₹${Number(matchedOrder.total_amount || 0).toLocaleString('en-IN')}\n- **Current Status:** ${matchedOrder.status || 'Pending'}\n\nTo cancel this order or raise a query, please click the **Raise Support Ticket** button below.`;
        } else if (isContactOrOfficeQuery) {
          aiText = `🏢 **Ashirwad Enterprises — Central Office & Distribution Hub Details**\n\n• **Authorized Partner:** Official ${resolvedDistributorTitle}\n• **Central Office & Warehouse:** ${COMPANY_PROFILE.headquarters}\n• **📞 Contact Phone & Helpline:** ${COMPANY_PROFILE.helplinePhone} / ${COMPANY_PROFILE.secondaryPhone}\n• **✉️ Official Support Email:** ${COMPANY_PROFILE.supportEmail}\n• **⏰ Working Hours:** ${COMPANY_PROFILE.workingHours}\n• **💬 Live Support Desk:** [Chat Assistance](/support/chat)`;
        } else if (isWalletQuery) {
          aiText = `🪙 **Wholesale Wallet Details (${cleanUserName})**\n\n• **Current Available Balance:** 💰 **₹${liveWalletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}**\n• **Wallet Status:** 🟢 **Active & Pre-Funded**\n• **Usage Scope:** Strictly used for purchasing wholesale products during checkout in [Cart & Checkout](/dashboard/checkout) (cannot be used for VIP upgrades).\n• **Features:** Instant 1-click checkout, 0-second refund credits, zero surcharge.\n\n💡 *In the Mobile App, tap the **Wallet** tab at the bottom to top up via UPI / Razorpay or download your ledger statement PDF.*`;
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
          if (matchedOrder) {
            aiText = `📄 **GST Tax Invoice for Order #${formatDisplayOrderId(matchedOrder)}**\n\n• **Invoice Status:** ✅ Generated & Ready\n• **Order Status:** ${matchedOrder.status || 'Approved'}\n• **Total Amount:** ₹${Number(matchedOrder.total_amount || 0).toLocaleString('en-IN')}\n\n💡 **In the Mobile App:**\nTap the **📄 Invoice** button right below on the order card, or tap the **[Orders](/dashboard/orders)** tab at the bottom to view, download PDF, or share your official GST Tax Invoice.`;
          } else {
            aiText = `**${userName}**, to view or download your official GST Tax Invoices in the mobile app:\n\n1. Tap the **[Orders](/dashboard/orders)** tab at the bottom of the screen.\n2. On your order card, tap the **📄 Invoice** button.\n3. The full GST Tax Invoice will open with view, PDF download, and share options.\n\n*(You can also ask me for a specific order by ID like \`#59A3D911\` to pull up its invoice immediately!)*`;
          }
        } else if (matchedOrder) {
          aiText = `📦 **Live Order Tracking for #${formatDisplayOrderId(matchedOrder)}**\n\n- **Status:** ${matchedOrder.status || 'Processing'}\n- **Total Amount:** ₹${Number(matchedOrder.total_amount || 0).toLocaleString('en-IN')}\n- **Payment Method:** ${matchedOrder.payment_method || 'Prepaid'}\n- **Order Date:** ${new Date(matchedOrder.created_at).toLocaleDateString('en-IN')}\n\n💡 *In the Mobile App, tap the **🚚 Track Live** button below or open [Track Orders](/dashboard/track) for live vehicle route tracking and your 4-digit delivery OTP.*`;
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
        } else if (lower === 'hi' || lower === 'hello' || lower === 'hey') {
          aiText = `Hello **${cleanUserName}**! 👋 Welcome to **Ashirwad Enterprises** (${resolvedDistributorTitle}, Patna).\n\nHow can I help you today? You can ask me about:\n• ⚙️ **Settings & Step-by-Step Navigation** (Security, Addresses, KYC, Sessions)\n• 📦 **Recent Order Status & Delivery Tracking**\n• 💰 **Live Wholesale Catalog & Volume Slab Discounts**\n• 🪙 **Wholesale Wallet Balance & Invoices**`;
        } else {
          aiText = `Hello ${cleanUserName}! I'm your Ashirwad Enterprises Assistant. You can ask me about live warehouse inventory, volume slab discounts, order tracking, settings navigation, support tickets, or payment methods. How may I help you today?`;
        }
      }

      const finalCleanReply = replaceBrandWithTitle(aiText, resolvedDistributorTitle);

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
        products: isNewOrderQuery && finalProducts.length === 0 ? products : finalProducts,
        orders: matchedOrder ? [matchedOrder] : (isOrderQuery ? userOrders.slice(0, 2) : []),
        matchedOrder: matchedOrder,
        matchedSetting: matchedSetting ? {
          id: matchedSetting.id,
          label: matchedSetting.label,
          group: matchedSetting.group,
          icon: matchedSetting.icon,
          tabHash: matchedSetting.tabHash,
          url: matchedSetting.url
        } : null,
        confidence: confidence,
        sources: sources,
        intents: detectedIntentsList,
        followUps: followUps,
        isCancellationQuery: isCancellationQuery,
        isContactQuery: isContactOrOfficeQuery,
        isProfileQuery: isProfileQuery,
        isInvoiceQuery: isInvoiceQuery,
        isPremiumQuery: isPremiumQuery,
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
