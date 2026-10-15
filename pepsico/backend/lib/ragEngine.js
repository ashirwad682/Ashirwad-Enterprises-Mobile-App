import { COMPANY_PROFILE, WEBSITE_PAGES, SETTINGS_SECTIONS, POLICIES, FAQS } from './knowledgeBase.js';

// Helper: Normalize & tokenize search strings
export function tokenize(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 1);
}

// Prepare indexed knowledge chunks
const KNOWLEDGE_DOCS = [];

// 1. Company Profile Doc
KNOWLEDGE_DOCS.push({
  id: 'company_profile',
  title: 'Ashirwad Enterprises — Company Profile & Hub',
  category: 'Company',
  section: 'General',
  url: '/dashboard/home',
  text: `${COMPANY_PROFILE.name} (${COMPANY_PROFILE.tagline}). ${COMPANY_PROFILE.headquarters}. Experience: ${COMPANY_PROFILE.experience}. Phone Helpline: ${COMPANY_PROFILE.helplinePhone}, ${COMPANY_PROFILE.secondaryPhone}. Email: ${COMPANY_PROFILE.supportEmail}. Working Hours: ${COMPANY_PROFILE.workingHours}. Service Window: ${COMPANY_PROFILE.serviceWindow}. Delivery Coverage: ${COMPANY_PROFILE.deliveryCoverage}. Key Brands: ${COMPANY_PROFILE.keyBrands.join(', ')}. ${COMPANY_PROFILE.operationalModel}`,
  keywords: ['ashirwad', 'company', 'office', 'patna', 'warehouse', 'headquarters', 'phone', 'helpline', 'contact', 'hours', 'brands', 'distributor']
});

// 2. Website Pages Docs
WEBSITE_PAGES.forEach(page => {
  KNOWLEDGE_DOCS.push({
    id: `page_${page.id}`,
    title: page.title,
    category: 'Website',
    section: page.category,
    url: page.path,
    text: `${page.title} (${page.path}): ${page.description}. Category: ${page.category}.`,
    keywords: [...page.keywords, page.title.toLowerCase(), page.path.toLowerCase()]
  });
});

// 3. Settings Sections Docs (Complete 16 Sections)
SETTINGS_SECTIONS.forEach(sec => {
  KNOWLEDGE_DOCS.push({
    id: `settings_${sec.id}`,
    title: `Settings: ${sec.label}`,
    category: 'Settings',
    section: sec.group,
    tabHash: sec.tabHash,
    settingId: sec.id,
    url: sec.url,
    text: `Settings Section: ${sec.label} (Group: ${sec.group}, URL: ${sec.url}). ${sec.summary} Features: ${sec.features.join(' ')} Step-by-Step Instructions: ${sec.stepByStepInstructions.join('\n')}`,
    keywords: tokenize(sec.searchKeywords).concat([sec.id, sec.label.toLowerCase(), sec.group.toLowerCase(), 'settings'])
  });
});

// 4. Policies Docs
Object.entries(POLICIES).forEach(([key, pol]) => {
  KNOWLEDGE_DOCS.push({
    id: `policy_${key}`,
    title: pol.title,
    category: 'Policies',
    section: 'Legal',
    url: pol.url,
    text: `${pol.title} (${pol.url}): ${pol.highlights.join(' ')}`,
    keywords: tokenize(pol.title).concat(tokenize(pol.highlights.join(' ')))
  });
});

// 5. FAQ Docs
FAQS.forEach((faq, idx) => {
  KNOWLEDGE_DOCS.push({
    id: `faq_${idx}`,
    title: `FAQ: ${faq.q}`,
    category: 'FAQ',
    section: faq.category,
    url: '/dashboard/home',
    text: `Question: ${faq.q} Answer: ${faq.a}`,
    keywords: tokenize(faq.q).concat(tokenize(faq.a))
  });
});

/**
 * Multi-Intent Detector
 * Identifies all intents present in complex user questions
 */
export function detectIntents(queryText) {
  const lower = String(queryText || '').toLowerCase().trim();
  const intents = new Set();

  // Settings Intent
  const isSettings = /setting|settings|preference|preferences|profile\b|password|2fa|two\s*factor|passkey|active\s*session|sessions|device|logout\s*from|log\s*out|revoke|privacy|export\s*data|download\s*data|delete\s*account|deactivate|theme|dark\s*mode|light\s*mode|language|hindi|whatsapp\s*notification|sms\s*alert|api\s*key|webhook|developer\s*access|kyc|aadhaar|gst\s*certificate|trade\s*license|delivery\s*address|add\s*address|save\s*address|godown/i.test(lower);
  if (isSettings) intents.add('settings_navigation');

  // Company Information Intent
  const isCompany = /company|office|address|headquarters|contact|helpline|phone\s*number|email\s*support|who\s*are\s*you|about\s*ashirwad|working\s*hours|timing/i.test(lower) && !lower.includes('delivery partner') && !lower.includes('driver');
  if (isCompany) intents.add('company_info');

  // Order Tracking Intent
  const isOrder = /(?:order\s*(?:id|#|no\.?)?\s*[:\-]?\s*)?([0-9a-f]{8}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?|sd-[a-z0-9-]+|pd-[a-z0-9-]+|ex-[a-z0-9-]+|ord-[a-z0-9-]+|[#$]+[a-z0-9-]+)/i.test(lower) || /where\s*is\s*my\s*order|track\s*order|order\s*status|latest\s*order|last\s*order|driver|delivery\s*partner|rider|who\s*is\s*delivering|who\s*is\s*assigned/i.test(lower);
  if (isOrder) intents.add('order_tracking');

  // Purchase Report / All Orders Intent
  const isReport = /purchase\s*report|monthly\s*buy|total\s*bought|how\s*much\s*i\s*spent|lifetime\s*spend|all\s*my\s*orders|order\s*history|past\s*orders/i.test(lower);
  if (isReport) intents.add('purchase_report');

  // Product / Catalog Intent
  const isCatalog = /catalog|products|available\s*items|drinks|beverages|chips|snacks|stock|mrp|pepsi|sting|mountain\s*dew|7up|mirinda|lays|kurkure|doritos|sleepy\s*owl|owl\s*coffee|coming\s*soon|upcoming/i.test(lower);
  if (isCatalog) intents.add('catalog');

  // Volume Slab / Offers Intent
  const isOffers = /offer|offers|discount|discounts|slab|slabs|volume\s*offer|deal|deals|bulk\s*saving/i.test(lower);
  if (isOffers) intents.add('pricing_slabs');

  // Wholesale Wallet Intent
  const isWallet = /wallet|balance|recharge|topup|add\s*money|ledger|cashback/i.test(lower) && !intents.has('settings_navigation');
  if (isWallet) intents.add('wallet');

  // Invoices & Billing Intent
  const isInvoice = /invoice|incoive|tax\s*invoice|bill|receipt|download\s*invoice|show\s*invoice|order\s*bill|gst\s*bill/i.test(lower);
  if (isInvoice) intents.add('invoice');

  // Premium / VIP Membership Intent
  const isVIP = /premium|primum|primium|vip|membership|upgrade|free\s*express|qr\s*certificate|vip\s*pass/i.test(lower);
  if (isVIP) intents.add('vip_membership');

  // Cancellation / Refund Intent
  const isCancel = /cancel\s*order|cancle\s*order|cancellation|refund|damaged|leakage|broken|shortage|raise\s*ticket|return/i.test(lower);
  if (isCancel) intents.add('cancellation');

  // Support / Helpdesk Intent
  const isSupport = /support|helpdesk|customer\s*care|complain|dispute|raise\s*query|help\s*desk/i.test(lower) && !isCancel;
  if (isSupport) intents.add('support');

  if (intents.size === 0) intents.add('general');
  return Array.from(intents);
}

/**
 * Precise Settings Section Matcher
 * Finds exact matching settings section (1 of 16) from user query
 */
export function matchSettingsSection(queryText) {
  const lower = String(queryText || '').toLowerCase();
  const tokens = tokenize(queryText);

  // Exact Keyword Heuristic Map for High Accuracy
  const SECTION_MAP = [
    { id: 'security', patterns: [/password/i, /change\s*password/i, /reset\s*password/i, /update\s*password/i, /2fa/i, /two\s*factor/i, /mfa/i, /passkey/i, /security\s*score/i] },
    { id: 'sessions', patterns: [/active\s*session/i, /devices/i, /logged\s*in\s*devices/i, /remote\s*logout/i, /terminate\s*session/i, /revoke\s*session/i, /macbook/i, /who\s*is\s*logged/i] },
    { id: 'addresses', patterns: [/address/i, /delivery\s*address/i, /add\s*address/i, /warehouse\s*location/i, /shipping\s*address/i, /pincode/i, /godown\s*address/i, /default\s*address/i] },
    { id: 'documents', patterns: [/kyc/i, /aadhaar/i, /pan\s*card/i, /gst\s*certificate/i, /trade\s*license/i, /fssai/i, /upload\s*document/i, /verify\s*document/i, /compliance\s*doc/i] },
    { id: 'privacy', patterns: [/export\s*data/i, /download\s*my\s*data/i, /download\s*data/i, /privacy\s*setting/i, /consent/i, /telemetry/i, /gdpr/i, /dpdpa/i, /purge\s*data/i] },
    { id: 'app_prefs', patterns: [/dark\s*mode/i, /light\s*mode/i, /theme/i, /switch\s*theme/i, /change\s*language/i, /hindi/i, /english/i, /density/i, /app\s*preference/i, /appearance/i] },
    { id: 'notifications', patterns: [/notification\s*channel/i, /push\s*notification/i, /order\s*alert/i, /disable\s*notification/i, /notification\s*preference/i, /turn\s*off\s*notification/i] },
    { id: 'email', patterns: [/email\s*preference/i, /unsubscribe/i, /stop\s*marketing\s*email/i, /promotional\s*email/i, /invoice\s*email/i, /newsletter/i] },
    { id: 'sms_whatsapp', patterns: [/whatsapp/i, /whatsapp\s*gateway/i, /whatsapp\s*alert/i, /sms\s*alert/i, /mobile\s*binding/i, /driver\s*arrival\s*alert/i] },
    { id: 'payments', patterns: [/saved\s*payment/i, /upi\s*id/i, /saved\s*card/i, /default\s*payment/i, /gstin\s*billing/i, /payment\s*preference/i] },
    { id: 'wallet', patterns: [/wallet\s*setting/i, /top-up\s*wallet/i, /recharge\s*wallet/i, /download\s*statement/i, /ledger\s*statement/i] },
    { id: 'connected_accounts', patterns: [/connected\s*account/i, /google\s*login/i, /microsoft\s*login/i, /apple\s*login/i, /sso/i, /link\s*account/i, /unlink\s*account/i] },
    { id: 'api_developer', patterns: [/api\s*key/i, /developer\s*access/i, /generate\s*key/i, /webhook/i, /erp\s*integration/i, /api\s*token/i, /scopes/i] },
    { id: 'support', patterns: [/support\s*system/i, /diagnostics/i, /network\s*test/i, /latency\s*test/i, /system\s*health/i, /report\s*issue/i] },
    { id: 'danger_zone', patterns: [/delete\s*account/i, /deactivate\s*account/i, /danger\s*zone/i, /close\s*account/i, /terminate\s*account/i, /permanent\s*deletion/i] },
    { id: 'profile', patterns: [/profile/i, /edit\s*name/i, /business\s*name/i, /store\s*name/i, /change\s*phone/i, /gstin/i, /pan\s*number/i, /account\s*uid/i, /avatar/i] }
  ];

  for (const item of SECTION_MAP) {
    if (item.patterns.some(p => p.test(lower))) {
      return SETTINGS_SECTIONS.find(s => s.id === item.id) || null;
    }
  }

  // Fallback: Token overlap scoring ONLY if query indicates settings/configuration intent
  const hasSettingsIntent = /setting|settings|preference|configure|configuration|how\s*to\s*(?:change|update|edit|set|enable|disable|toggle)|manage/i.test(lower);
  if (!hasSettingsIntent) {
    return null;
  }

  let bestSec = null;
  let bestScore = 0;
  for (const sec of SETTINGS_SECTIONS) {
    const secTokens = tokenize(sec.searchKeywords);
    let matchCount = 0;
    for (const t of tokens) {
      if (secTokens.includes(t)) matchCount++;
    }
    if (matchCount > bestScore) {
      bestScore = matchCount;
      bestSec = sec;
    }
  }

  return bestScore >= 3 ? bestSec : null;
}

/**
 * RAG Query-Time Retrieval Engine
 * Retrieves the top relevant knowledge documents and constructs structured context
 */
export function retrieveKnowledge(queryText, limit = 4) {
  const tokens = tokenize(queryText);
  if (tokens.length === 0) {
    return [];
  }

  const scored = KNOWLEDGE_DOCS.map(doc => {
    let score = 0;
    const docTokens = tokenize(doc.text).concat(doc.keywords);
    const docTitleTokens = tokenize(doc.title);

    for (const t of tokens) {
      // Exact title match weight
      if (docTitleTokens.includes(t)) score += 5;
      // Keyword match weight
      if (doc.keywords.includes(t)) score += 3;
      // Body content match weight
      if (docTokens.includes(t)) score += 1;
    }

    return { ...doc, score };
  });

  return scored
    .filter(d => d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Compute Grounded Confidence Score
 * Returns a score between 0.70 and 0.99
 */
export function computeConfidenceScore({ topRetrievedDocs, matchedSetting, isDbMatch, queryText }) {
  let score = 0.80;

  if (matchedSetting) {
    score += 0.12; // Very high confidence for exact settings match
  } else if (topRetrievedDocs.length > 0 && topRetrievedDocs[0].score >= 6) {
    score += 0.10;
  } else if (topRetrievedDocs.length > 0) {
    score += 0.05;
  }

  if (isDbMatch) {
    score += 0.08; // Real database record found and grounded
  }

  const length = String(queryText || '').trim().length;
  if (length < 3) score -= 0.15;

  return Math.min(0.99, Math.max(0.70, Number(score.toFixed(2))));
}

/**
 * Contextual Dynamic Smart Follow-Up Generator
 * Dynamically generates 2-3 suggested follow-up questions tailored to:
 * - User's current question (queryText)
 * - Chatbot's previous/current answer (aiReply)
 * - Detected intents & matched entities (matchedSetting, matchedOrder, matchedProduct)
 * - Conversation context & previous questions (prevents repetitions)
 */
export function generateSmartFollowUps({
  queryText = '',
  aiReply = '',
  intents = [],
  matchedSetting = null,
  matchedOrder = null,
  matchedProduct = null,
  history = [],
  isUserPremium = false
}) {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\w\s]/g, '').trim();

  // Track all questions previously asked by user in this session to guarantee zero repetition
  const askedQuestions = new Set();
  if (queryText) askedQuestions.add(norm(queryText));
  if (Array.isArray(history)) {
    for (const h of history) {
      if (h.role === 'user' || h.type === 'user') {
        askedQuestions.add(norm(h.content || h.text || ''));
      }
    }
  }

  const lowerQ = String(queryText || '').toLowerCase().trim();
  const lowerA = String(aiReply || '').toLowerCase().trim();
  const intentsList = Array.isArray(intents) ? intents : [];

  const candidates = [];

  // Identify specific product name if referenced
  let productName = null;
  if (matchedProduct && matchedProduct.name) {
    productName = matchedProduct.name;
  } else {
    const prodMatch = (lowerQ + ' ' + lowerA).match(/\b(pepsi\s*500ml|pepsi|mountain\s*dew|dew|sting|7up|seven\s*up|mirinda|aquafina|lays|lay's|kurkure|doritos)\b/i);
    if (prodMatch) {
      const raw = prodMatch[1].trim();
      productName = raw.charAt(0).toUpperCase() + raw.slice(1);
    }
  }

  // 1. SLAB DISCOUNTS / VOLUME OFFERS CONTEXT
  const isSlabContext = intentsList.includes('pricing_slabs') ||
    /\b(slab|slabs|volume\s*discount|discount\s*tier|bulk\s*offer|bulk\s*discount|tier|threshold|offers?|discounts?)\b/i.test(lowerQ) ||
    /\b(slab|bulk\s*slab|tier\s*\d|volume\s*discount|active\s*bulk\s*slab)\b/i.test(lowerA);

  if (isSlabContext) {
    if (productName) {
      candidates.push(`What slab discounts are available for ${productName}?`);
    } else {
      candidates.push('What slab discounts are available for this product?');
    }
    candidates.push('How many units do I need for the next discount?');
    candidates.push('What will be the final price after the discount?');
    candidates.push('Show all products with active volume slab discounts');
    candidates.push('What is the minimum order quantity for bulk rates?');
  }

  // 2. ORDER / DELIVERY / SHIPMENT TRACKING CONTEXT
  const isOrderContext = intentsList.includes('order_tracking') ||
    Boolean(matchedOrder) ||
    /\b(order|orders|track|tracking|status|delivery|deliver|driver|rider|shipment|where\s*is\s*my)\b/i.test(lowerQ) ||
    /\b(order\s*#|tracking|assigned|dispatched|in\s*transit|delivered|delivery\s*status)\b/i.test(lowerA);

  if (isOrderContext && candidates.length < 3) {
    candidates.push('What is my order status?');
    candidates.push('When will my order be delivered?');
    candidates.push('Can I view my order details?');
    candidates.push('Who is my assigned delivery driver?');
    candidates.push('How do I download the GST invoice for my order?');
  }

  // 3. SETTINGS & PREFERENCES CONTEXT
  const isSettingsContext = Boolean(matchedSetting) ||
    intentsList.includes('settings_navigation') ||
    /\b(setting|settings|preference|preferences|2fa|password|sessions|dark\s*mode|theme|language|notification|godown|warehouse|bank\s*account)\b/i.test(lowerQ) ||
    /\b(setting|identified\s*setting|step-by-step\s*navigation)\b/i.test(lowerA);

  if (isSettingsContext && candidates.length < 3) {
    candidates.push('How do I change this setting?');
    candidates.push('Where can I find this setting?');
    candidates.push('What does this setting do?');
    if (matchedSetting) {
      candidates.push(`How do I save changes in ${matchedSetting.label}?`);
    } else {
      candidates.push('Tell me about all Settings sections');
    }
    candidates.push('What other settings can I configure?');
  }

  // 4. CANCELLATION & REFUNDS CONTEXT
  const isCancelContext = /\b(cancel|cancellation|refund|refunds|return)\b/i.test(lowerQ) ||
    /\b(cancel|cancellation|non-refundable|refund\s*processed)\b/i.test(lowerA);

  if (isCancelContext && candidates.length < 3) {
    candidates.push('Can I cancel an order that is currently in progress?');
    candidates.push('How long does an instant refund take to credit?');
    candidates.push('How do I raise a support ticket for cancellation?');
    candidates.push('Can I cancel my VIP membership?');
  }

  // 5. WHOLESALE WALLET & RECHARGES CONTEXT
  const isWalletContext = /\b(wallet|balance|top\s*up|recharge|credit)\b/i.test(lowerQ) ||
    /\b(wallet\s*balance|wholesale\s*wallet)\b/i.test(lowerA);

  if (isWalletContext && candidates.length < 3) {
    candidates.push('What is my current wallet balance?');
    candidates.push('How do I add money to my Wholesale Wallet?');
    candidates.push('Can I use wallet balance at checkout?');
    candidates.push('How do instant refunds credit to my wallet?');
  }

  // 6. VIP MEMBERSHIP / PREMIUM CONTEXT
  const isVipContext = intentsList.includes('vip_membership') ||
    /\b(vip|premium|express\s*delivery|free\s*deliver|membership)\b/i.test(lowerQ) ||
    /\b(vip\s*partner|annual\s*vip|express\s*deliveries)\b/i.test(lowerA);

  if (isVipContext && candidates.length < 3) {
    if (isUserPremium) {
      candidates.push('How many free express deliveries do I have left?');
      candidates.push('When is my VIP membership renewal date?');
      candidates.push('Show my VIP verification QR pass');
    } else {
      candidates.push('What are the benefits of B2B VIP Partner?');
      candidates.push('How much can I save with free express deliveries?');
      candidates.push('How do I upgrade to VIP Partner?');
    }
  }

  // 7. PRODUCT CATALOG & STOCK CONTEXT
  const isProductContext = /\b(product|products|catalog|stock|items|price|beverage|snack|chips|drinks|kurkure|lays|dew|7up|sting|pepsi)\b/i.test(lowerQ) ||
    /\b(wholesale\s*catalog|available\s*stock|mrp)\b/i.test(lowerA);

  if (isProductContext && candidates.length < 3) {
    candidates.push('Which products are currently in stock?');
    candidates.push('What are the bestselling items today?');
    candidates.push('What slab discounts are available today?');
    candidates.push('How do I add items to my wholesale cart?');
  }

  // 8. CUSTOMER SUPPORT CONTEXT
  const isSupportContext = /\b(support|help|helpline|ticket|contact|customer\s*care|agent|call)\b/i.test(lowerQ) ||
    /\b(support\s*ticket|live\s*support|helpline)\b/i.test(lowerA);

  if (isSupportContext && candidates.length < 3) {
    candidates.push('How do I raise a support ticket?');
    candidates.push('What are the helpline phone numbers?');
    candidates.push('What are the Patna distribution hub hours?');
  }

  // GENERAL BACKUP POOL (strictly contextual fallbacks)
  const generalPool = [
    'What slab discounts are available for this product?',
    'What is my order status?',
    'Where can I find this setting?',
    'What is my current wallet balance?',
    'Which products are currently in stock?',
    'How do I contact customer support?'
  ];

  // Filter out any questions already asked in this conversation or identical to current query
  const filtered = [];
  const seenNorm = new Set();

  const isTooSimilar = (cand) => {
    const n = norm(cand);
    if (seenNorm.has(n)) return true;
    if (askedQuestions.has(n)) return true;
    const qNorm = norm(queryText);
    if (qNorm && (n === qNorm || (n.length > 10 && qNorm.includes(n)) || (qNorm.length > 10 && n.includes(qNorm)))) {
      return true;
    }
    return false;
  };

  for (const cand of candidates) {
    if (!isTooSimilar(cand)) {
      seenNorm.add(norm(cand));
      filtered.push(cand);
      if (filtered.length === 3) break;
    }
  }

  // If fewer than 2 distinct suggestions remain after filtering, top up with generalPool
  if (filtered.length < 2) {
    for (const cand of generalPool) {
      if (!isTooSimilar(cand)) {
        seenNorm.add(norm(cand));
        filtered.push(cand);
        if (filtered.length >= 2) break;
      }
    }
  }

  // Strictly return 2-3 suggestions
  return filtered.slice(0, 3);
}
