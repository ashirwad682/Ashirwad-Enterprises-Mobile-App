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
const TEMPLATES_FILE = path.join(DATA_DIR, 'promotional_templates.json');
const AUDIT_LOGS_FILE = path.join(DATA_DIR, 'promotional_audit_logs.json');

try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (_) {}

// In-memory / JSON file fallback helpers
function readLocalTemplates() {
  try {
    if (fs.existsSync(TEMPLATES_FILE)) {
      const content = fs.readFileSync(TEMPLATES_FILE, 'utf8');
      return JSON.parse(content) || [];
    }
  } catch (err) {
    console.warn('[Promotions] Error reading local templates file:', err.message);
  }
  return [];
}

function writeLocalTemplates(templates) {
  try {
    fs.writeFileSync(TEMPLATES_FILE, JSON.stringify(templates, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Promotions] Error writing local templates file:', err.message);
  }
}

function readLocalAuditLogs() {
  try {
    if (fs.existsSync(AUDIT_LOGS_FILE)) {
      const content = fs.readFileSync(AUDIT_LOGS_FILE, 'utf8');
      return JSON.parse(content) || [];
    }
  } catch (err) {
    console.warn('[Promotions] Error reading local audit logs file:', err.message);
  }
  return [];
}

function writeLocalAuditLogs(logs) {
  try {
    fs.writeFileSync(AUDIT_LOGS_FILE, JSON.stringify(logs, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Promotions] Error writing local audit logs file:', err.message);
  }
}

// Supabase client initialization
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
      console.warn('[Promotions DB] Could not init Supabase client:', e.message);
    }
  }
  return dbClient;
}

// Helper to generate professional, URL-safe slug e.g. "diwali-festive-offer-8F42K"
function generateSlug(text = 'offer', customSuffix = null) {
  const base = String(text)
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 45);

  const suffix = customSuffix || crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${base || 'promo'}-${suffix}`;
}

// Helper to log audit event
async function recordAuditLog(promotionId, action, details = {}, adminId = 'admin') {
  const logEntry = {
    id: crypto.randomUUID(),
    admin_id: adminId,
    promotion_id: promotionId,
    action: String(action).toUpperCase(),
    details,
    created_at: new Date().toISOString()
  };

  const client = getDbClient();
  if (client) {
    try {
      await client.from('promotional_audit_logs').insert([logEntry]);
    } catch (_) {}
  }

  const logs = readLocalAuditLogs();
  logs.unshift(logEntry);
  if (logs.length > 500) logs.length = 500;
  writeLocalAuditLogs(logs);
}

// Seed default starter template if empty
function ensureStarterTemplate() {
  const local = readLocalTemplates();
  if (local.length === 0) {
    const defaultTemplate = {
      id: crypto.randomUUID(),
      template_name: 'Diwali Festive Dhamaka 2026',
      slug: 'diwali-festive-dhamaka-2026-FEST9',
      title: 'Grand Diwali Celebration Offers',
      description: 'Exclusive bulk ordering festive slabs, festive bonuses, and expedited wholesale dispatch across Bihar corridors.',
      html_content: `<div class="festive-hero">
  <div class="glow-orb"></div>
  <div class="festive-badge">✨ Authorized PepsiCo Bihar Festive Campaign</div>
  <h1 class="festive-title">Diwali Bulk Dispatch Bonanza</h1>
  <p class="festive-subtitle">Empowering regional distributors with 12% additional festive credit slabs, zero-spill guaranteed delivery, and bonus reward tokens on orders above ₹25,000.</p>
  
  <div class="timer-card">
    <div class="timer-label">Campaign Live Closes In:</div>
    <div class="countdown-display" id="festive-timer">Loading countdown...</div>
  </div>

  <div class="offers-grid">
    <div class="offer-card">
      <div class="offer-icon">📦</div>
      <h3>Pepsi 250ml Wholesale Slabs</h3>
      <p>Instant ₹45 slab cashback per crate on all wholesale consignments booked today.</p>
      <div class="tag">High Velocity</div>
    </div>
    <div class="offer-card popular">
      <div class="offer-icon">⚡</div>
      <h3>7UP & Mirinda Festive Crates</h3>
      <p>Priority express truck corridor dispatch guaranteed under 4 hours within Patna & Muzaffarpur.</p>
      <div class="tag highlight">Express Hub</div>
    </div>
    <div class="offer-card">
      <div class="offer-icon">🎁</div>
      <h3>Sting Energy Multipacks</h3>
      <p>Additional 5% bonus wallet refund directly credited upon QR delivery confirmation.</p>
      <div class="tag">Top Earner</div>
    </div>
  </div>

  <div class="cta-banner">
    <div class="cta-text">
      <h2>Ready to lock your festive consignment?</h2>
      <p>Direct live order sync to your Ashirwad Enterprises distributor portal.</p>
    </div>
    <a href="/dashboard/products" class="festive-btn">Place Order in Dashboard →</a>
  </div>
</div>`,
      css_content: `* { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
body { background: #070e20; color: #ffffff; min-height: 100vh; overflow-x: hidden; }
.festive-hero { max-width: 1080px; margin: 0 auto; padding: 48px 24px; position: relative; text-align: center; }
.glow-orb { position: absolute; top: -100px; left: 50%; transform: translateX(-50%); width: 450px; height: 450px; background: radial-gradient(circle, rgba(255, 103, 31, 0.35) 0%, rgba(0, 75, 147, 0.15) 70%, transparent 100%); filter: blur(50px); pointer-events: none; }
.festive-badge { display: inline-flex; align-items: center; gap: 8px; padding: 8px 18px; border-radius: 999px; background: rgba(255, 103, 31, 0.15); border: 1px solid rgba(255, 103, 31, 0.4); color: #ff9b57; font-size: 13px; font-weight: 700; margin-bottom: 24px; }
.festive-title { font-size: clamp(32px, 5vw, 56px); font-weight: 900; letter-spacing: -0.02em; background: linear-gradient(135deg, #ffffff 0%, #ffbe88 60%, #ff671f 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 16px; line-height: 1.15; }
.festive-subtitle { max-width: 720px; margin: 0 auto 36px; font-size: 16px; line-height: 1.6; color: #94a3b8; }
.timer-card { display: inline-block; background: rgba(15, 23, 42, 0.7); backdrop-filter: blur(20px); border: 1.5px solid rgba(255, 255, 255, 0.12); padding: 14px 28px; border-radius: 18px; margin-bottom: 44px; box-shadow: 0 20px 40px rgba(0,0,0,0.3); }
.timer-label { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: #ff9b57; margin-bottom: 4px; }
.countdown-display { font-size: 24px; font-weight: 900; font-family: monospace; color: #ffffff; letter-spacing: 1px; }
.offers-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; margin-bottom: 48px; text-align: left; }
.offer-card { background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(24px); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 20px; padding: 28px; transition: transform 0.2s ease, border-color 0.2s ease; position: relative; }
.offer-card:hover { transform: translateY(-4px); border-color: rgba(255, 103, 31, 0.5); }
.offer-card.popular { border-color: rgba(255, 103, 31, 0.6); background: linear-gradient(180deg, rgba(255, 103, 31, 0.1) 0%, rgba(15, 23, 42, 0.8) 100%); }
.offer-icon { font-size: 32px; margin-bottom: 16px; }
.offer-card h3 { font-size: 19px; font-weight: 800; margin-bottom: 8px; color: #ffffff; }
.offer-card p { font-size: 14px; line-height: 1.5; color: #94a3b8; margin-bottom: 16px; }
.tag { display: inline-block; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 8px; background: rgba(255, 255, 255, 0.08); color: #cbd5e1; }
.tag.highlight { background: #ff671f; color: #ffffff; }
.cta-banner { background: linear-gradient(135deg, #0a1d53 0%, #004b93 60%, #ff671f 100%); border-radius: 24px; padding: 36px 32px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 20px; text-align: left; box-shadow: 0 25px 50px -12px rgba(0, 75, 147, 0.4); }
.cta-text h2 { font-size: 22px; font-weight: 900; margin-bottom: 6px; }
.cta-text p { font-size: 14px; color: rgba(255, 255, 255, 0.85); }
.festive-btn { display: inline-flex; align-items: center; padding: 14px 28px; background: #ffffff; color: #0a1d53; font-weight: 800; font-size: 15px; border-radius: 14px; text-decoration: none; transition: transform 0.15s ease, box-shadow 0.15s ease; flex-shrink: 0; }
.festive-btn:hover { transform: scale(1.03); box-shadow: 0 10px 25px rgba(255, 255, 255, 0.3); }`,
      javascript_content: `// Live campaign timer countdown
(function() {
  const display = document.getElementById('festive-timer');
  if (!display) return;

  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + 7);

  function update() {
    const now = new Date().getTime();
    const diff = targetDate.getTime() - now;
    if (diff <= 0) {
      display.innerText = 'OFFER ENDED';
      return;
    }
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((diff % (1000 * 60)) / 1000);
    display.innerText = \`\${days}d : \${hours.toString().padStart(2, '0')}h : \${mins.toString().padStart(2, '0')}m : \${secs.toString().padStart(2, '0')}s\`;
  }
  update();
  setInterval(update, 1000);
})();`,
      status: 'PUBLISHED',
      published: true,
      created_by: 'admin',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      published_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      version: 1
    };
    writeLocalTemplates([defaultTemplate]);
  }
}
ensureStarterTemplate();

// ==========================================
// 1. GET /api/admin/promotions
// List all templates with filtering & search
// ==========================================
router.get('/', async (req, res) => {
  try {
    const { status = 'ALL', search = '' } = req.query;
    let templates = [];
    const client = getDbClient();

    if (client) {
      try {
        const queryPromise = client
          .from('promotional_templates')
          .select('*')
          .order('updated_at', { ascending: false });
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('DB Timeout')), 1500));
        const { data, error } = await Promise.race([queryPromise, timeoutPromise]);

        if (!error && Array.isArray(data) && data.length > 0) {
          templates = data;
        }
      } catch (_) {}
    }

    if (templates.length === 0) {
      templates = readLocalTemplates();
    }

    // Dynamic expiration check
    const now = new Date();
    templates = templates.map(tpl => {
      if (tpl.expires_at && new Date(tpl.expires_at) < now && tpl.status === 'PUBLISHED') {
        return { ...tpl, status: 'EXPIRED' };
      }
      return tpl;
    });

    // Filter by status
    if (status && status !== 'ALL') {
      templates = templates.filter(tpl => String(tpl.status).toUpperCase() === String(status).toUpperCase());
    }

    // Filter by search query
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      templates = templates.filter(tpl => 
        (tpl.template_name && tpl.template_name.toLowerCase().includes(q)) ||
        (tpl.title && tpl.title.toLowerCase().includes(q)) ||
        (tpl.slug && tpl.slug.toLowerCase().includes(q)) ||
        (tpl.description && tpl.description.toLowerCase().includes(q))
      );
    }

    return res.json({ success: true, data: templates, total: templates.length });
  } catch (err) {
    console.error('[Promotions] List error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 2. GET /api/admin/promotions/published
// Lightweight list of published templates for Notification CTA dropdown
// ==========================================
router.get('/published', async (req, res) => {
  try {
    let templates = [];
    const client = getDbClient();

    if (client) {
      try {
        const { data, error } = await client
          .from('promotional_templates')
          .select('id, template_name, title, slug, published_at, expires_at, status')
          .eq('status', 'PUBLISHED')
          .order('published_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          templates = data;
        }
      } catch (_) {}
    }

    if (templates.length === 0) {
      templates = readLocalTemplates().filter(t => t.status === 'PUBLISHED');
    }

    const now = new Date();
    const activePublished = templates.filter(t => !t.expires_at || new Date(t.expires_at) > now).map(t => ({
      id: t.id,
      template_name: t.template_name,
      title: t.title,
      slug: t.slug,
      expires_at: t.expires_at,
      public_url: `/promotions/${t.slug}`
    }));

    return res.json({ success: true, data: activePublished });
  } catch (err) {
    console.error('[Promotions] Published list error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 2.5 POST /api/admin/promotions/ai-generate
// AI Promotional Template Generator
// Accepts a user prompt and generates HTML, CSS, JS, title & description
// ==========================================
router.post('/ai-generate', async (req, res) => {
  try {
    const { prompt = '', existingTemplate = null } = req.body;
    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ success: false, error: 'A prompt describing the promotional offer is required.' });
    }

    const trimmedPrompt = prompt.trim();
    const geminiApiKey = process.env.GEMINI_API_KEY;
    let generated = null;

    // 1. Try Google Gemini AI if API key is available
    if (geminiApiKey) {
      const systemInstruction = `You are an elite Creative Front-End Web Designer and Copywriter for Ashirwad Enterprises, the premier authorized PepsiCo B2B beverage distributor in Bihar, India.
Your job is to generate a breathtaking, high-converting, fully-responsive promotional web template based on the user's prompt.

You MUST reply ONLY with a valid JSON object matching this schema without any introductory text or markdown formatting:
{
  "template_name": "Short campaign name (e.g., Diwali Festive Dhamaka 2026)",
  "title": "Inspiring hero title with emoji (e.g., Grand Diwali Wholesale Bonanza 🪔)",
  "description": "Engaging 1-2 sentence distributor summary highlighting discounts, bonus slabs, and fast dispatch across Bihar.",
  "html_content": "<div class=\\"promo-hero\\">...</div> (Must include: hero banner with glowing badge, festive title, subtitle, countdown timer with id='promo-timer', interactive offers grid with cards for PepsiCo brands like Pepsi, 7UP, Mountain Dew, Mirinda, or Sting, and a high-converting CTA section with a claim button id='claim-btn')",
  "css_content": "/* Modern CSS: sleek dark or vibrant festive gradient background, glassmorphism cards (backdrop-filter: blur), glowing neon accents, clean typography (Outfit / Plus Jakarta Sans), interactive card hover states, and mobile responsive media queries @media (max-width: 768px) */",
  "javascript_content": "/* Safe JavaScript: functional countdown timer for #promo-timer, interactive ripple or click effect, and modal/alert handler for #claim-btn. Must not contain window.top or window.parent access. */"
}

Critical requirements:
1. Grounded in wholesale/distributor context: crates, bulk discounts, Bihar regional delivery corridors (Patna, Muzaffarpur, Gaya, Bhagalpur), authorized PepsiCo brands (Pepsi, Mountain Dew, 7UP, Mirinda, Sting, Tropicana, Aquafina).
2. Clean HTML with no external script dependencies.
3. Completely self-contained CSS with responsive flexbox/grid.
4. Output STRICT JSON ONLY.`;

      const candidateModels = ['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-1.5-pro', 'gemini-1.5-flash-8b'];
      for (const model of candidateModels) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
          const response = await fetch(url, {
            method: 'POST',
            signal: AbortSignal.timeout(15000),
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Generate a complete promotional campaign template based on this request:\n"${trimmedPrompt}"\n${existingTemplate ? `Refine/build upon existing template: ${existingTemplate.name || existingTemplate.template_name}` : ''}`
                    }
                  ]
                }
              ],
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 8192,
                responseMimeType: 'application/json'
              }
            })
          });

          if (response.ok) {
            const data = await response.json();
            const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (rawText && typeof rawText === 'string') {
              let cleanJson = rawText.trim();
              if (cleanJson.startsWith('```')) {
                cleanJson = cleanJson.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '').trim();
              }
              const parsed = JSON.parse(cleanJson);
              if (parsed.html_content && parsed.css_content) {
                generated = {
                  template_name: parsed.template_name || 'Festive Promotional Campaign',
                  title: parsed.title || 'Special Festive Wholesale Offer',
                  description: parsed.description || 'Exclusive wholesale discounts and bonuses from Ashirwad Enterprises.',
                  html_content: parsed.html_content,
                  css_content: parsed.css_content,
                  javascript_content: parsed.javascript_content || ''
                };
                break;
              }
            }
          }
        } catch (mErr) {
          console.warn(`[AI Promotions] Model ${model} skipped:`, mErr.message);
        }
      }
    }

    // 2. Intelligent procedural generator fallback if Gemini is offline or rate-limited
    if (!generated) {
      console.log('[AI Promotions] Using intelligent procedural synthesis for prompt:', trimmedPrompt);
      const lower = trimmedPrompt.toLowerCase();

      // Theme detection
      let theme = 'festive';
      let themeTitle = 'Festive Wholesale Dhamaka';
      let themeBadge = '✨ Authorized PepsiCo Bihar Festive Campaign';
      let primaryColor = '#f59e0b';
      let secondaryColor = '#ef4444';
      let bgGradient = 'linear-gradient(135deg, #0b0f19 0%, #1e1335 50%, #2e1026 100%)';
      let cardBg = 'rgba(255, 255, 255, 0.05)';
      let cardBorder = 'rgba(245, 158, 11, 0.25)';

      if (lower.includes('diwali') || lower.includes('deepavali')) {
        theme = 'diwali';
        themeTitle = 'Diwali Mega Dhamaka Bonanza 🪔';
        themeBadge = '🪔 Grand Diwali Wholesale Celebration • Ashirwad Enterprises';
        primaryColor = '#f59e0b';
        secondaryColor = '#f97316';
        bgGradient = 'linear-gradient(135deg, #0b071a 0%, #291206 50%, #120320 100%)';
        cardBorder = 'rgba(251, 191, 36, 0.35)';
      } else if (lower.includes('chhath') || lower.includes('puja') || lower.includes('surya') || lower.includes('arghya')) {
        theme = 'chhath';
        themeTitle = 'Chhath Puja Maha Utsav Bulk Bonanza ☀️';
        themeBadge = '☀️ Pavittra Chhath Puja Wholesale Festive Corridor • Bihar';
        primaryColor = '#f97316';
        secondaryColor = '#eab308';
        bgGradient = 'linear-gradient(135deg, #180800 0%, #3e1602 50%, #140401 100%)';
        cardBorder = 'rgba(249, 115, 22, 0.45)';
      } else if (lower.includes('holi') || lower.includes('color') || lower.includes('colour')) {
        theme = 'holi';
        themeTitle = 'Holi Color Blast Wholesale Carnival 🎨';
        themeBadge = '🎨 Vibrant Holi Beverage Bonanza • Ashirwad Enterprises';
        primaryColor = '#ec4899';
        secondaryColor = '#8b5cf6';
        bgGradient = 'linear-gradient(135deg, #11052c 0%, #3b0764 40%, #064e3b 100%)';
        cardBorder = 'rgba(236, 72, 153, 0.35)';
      } else if (lower.includes('summer') || lower.includes('chill') || lower.includes('ice') || lower.includes('cool')) {
        theme = 'summer';
        themeTitle = 'Summer Chill Wholesale Wave ❄️';
        themeBadge = '❄️ Summer Wave Refreshment Campaign • Patna Central Hub';
        primaryColor = '#06b6d4';
        secondaryColor = '#0284c7';
        bgGradient = 'linear-gradient(135deg, #021428 0%, #032b4d 50%, #044b70 100%)';
        cardBorder = 'rgba(56, 189, 248, 0.35)';
      } else if (lower.includes('monsoon') || lower.includes('rain')) {
        theme = 'monsoon';
        themeTitle = 'Monsoon Rush Refreshment Slabs 🌧️';
        themeBadge = '🌧️ Monsoon Wholesale Surge • Ashirwad Enterprises';
        primaryColor = '#10b981';
        secondaryColor = '#059669';
        bgGradient = 'linear-gradient(135deg, #022019 0%, #064e3b 50%, #022c22 100%)';
        cardBorder = 'rgba(16, 185, 129, 0.35)';
      } else if (lower.includes('flash') || lower.includes('24h') || lower.includes('urgent') || lower.includes('today')) {
        theme = 'flash';
        themeTitle = '24-Hour Flash Wholesale Clearance ⚡';
        themeBadge = '⚡ Limited-Time 24H Price Drop • Live from Warehouse';
        primaryColor = '#eab308';
        secondaryColor = '#dc2626';
        bgGradient = 'linear-gradient(135deg, #180303 0%, #3f0909 50%, #1f0707 100%)';
        cardBorder = 'rgba(234, 179, 8, 0.35)';
      } else if (lower.includes('new') || lower.includes('launch')) {
        theme = 'launch';
        themeTitle = 'Exclusive New Product Launch 🚀';
        themeBadge = '🚀 Official Brand Launch • Exclusive Wholesale Access';
        primaryColor = '#a855f7';
        secondaryColor = '#6366f1';
        bgGradient = 'linear-gradient(135deg, #09031c 0%, #1e1b4b 50%, #311042 100%)';
        cardBorder = 'rgba(168, 85, 247, 0.35)';
      }

      // Discount extraction or sensible default
      let discountText = 'Up to 35% Additional Slabs';
      const discMatch = trimmedPrompt.match(/(\d+%\s*(?:off|discount|cashback)?)/i);
      if (discMatch) {
        discountText = `Flat ${discMatch[1].toUpperCase()}`;
      } else if (lower.includes('bogo') || lower.includes('buy 1 get 1') || lower.includes('buy 2 get 1')) {
        discountText = 'Buy More, Earn Free Crate Bonuses';
      }

      const templateName = `${theme.charAt(0).toUpperCase() + theme.slice(1)} Special: ${discountText}`;
      const title = themeTitle;
      const description = `Exclusive wholesale campaign for Bihar retail and distributor partners. Enjoy ${discountText} on bulk beverage consignments with rapid corridor dispatch.`;

      const htmlContent = `<div class="campaign-wrapper">
  <!-- Glowing Background Orbs -->
  <div class="glow-orb orb-1"></div>
  <div class="glow-orb orb-2"></div>

  <!-- Hero Header Section -->
  <header class="campaign-header">
    <div class="campaign-badge">
      <span class="pulse-dot"></span>
      <span>${themeBadge}</span>
    </div>
    <h1 class="campaign-title">${themeTitle}</h1>
    <p class="campaign-subtitle">
      Special consignment discounts for verified retailers across Patna, Muzaffarpur, Gaya, and all Bihar delivery corridors. Secure your crates before inventory runs out.
    </p>

    <!-- Interactive Countdown Timer -->
    <div class="timer-container">
      <div class="timer-tag">🔥 Consignment Offer Ends In:</div>
      <div class="countdown-digits" id="promo-timer">
        <div class="digit-box"><span id="days">04</span><small>Days</small></div>
        <div class="colon">:</div>
        <div class="digit-box"><span id="hours">18</span><small>Hours</small></div>
        <div class="colon">:</div>
        <div class="digit-box"><span id="mins">32</span><small>Mins</small></div>
        <div class="colon">:</div>
        <div class="digit-box"><span id="secs">45</span><small>Secs</small></div>
      </div>
    </div>
  </header>

  <!-- Highlight Cards Grid -->
  <section class="cards-grid">
    <div class="promo-card highlight-card">
      <div class="card-icon">🥤</div>
      <div class="card-tag">Bestseller Crate</div>
      <h3 class="card-title">Pepsi 250ml Wholesale Slabs</h3>
      <p class="card-desc">Instant ₹45 flat discount per crate on bulk bookings above 15 units. Guaranteed sealed cold chain dispatch.</p>
      <div class="card-footer">
        <span class="price-strike">₹390</span>
        <span class="price-current">₹345 / Crate</span>
      </div>
    </div>

    <div class="promo-card">
      <div class="card-icon">⚡</div>
      <div class="card-tag">High Velocity</div>
      <h3 class="card-title">Sting Energy 250ml Can Cases</h3>
      <p class="card-desc">Special monsoon slab bonus: 1 free carton on every purchase of 10 cartons. Direct wholesale allocation.</p>
      <div class="card-footer">
        <span class="price-strike">₹720</span>
        <span class="price-current">₹650 / Case</span>
      </div>
    </div>

    <div class="promo-card">
      <div class="card-icon">🍋</div>
      <div class="card-tag">Seasonal Favorite</div>
      <h3 class="card-title">7UP & Mirinda Orange Slabs</h3>
      <p class="card-desc">Exclusive 8% rebate credited directly to your Ashirwad wholesale wallet upon digital delivery confirmation.</p>
      <div class="card-footer">
        <span class="price-strike">₹380</span>
        <span class="price-current">₹350 / Crate</span>
      </div>
    </div>
  </section>

  <!-- Interactive Call-To-Action Banner -->
  <div class="action-banner">
    <div class="banner-content">
      <h2>Unlock Your Distributor Discount Code</h2>
      <p>Click below to reveal today's exclusive wholesale voucher token for instant checkout redemption.</p>
    </div>
    <div class="banner-cta">
      <button class="claim-btn" id="claim-btn">
        <span>🎁 Claim Discount Token</span>
      </button>
    </div>
  </div>

  <!-- Interactive Token Reveal Modal -->
  <div class="claim-modal" id="claim-modal">
    <div class="modal-card">
      <button class="modal-close" id="modal-close">✕</button>
      <div class="modal-emoji">🎉</div>
      <h3 class="modal-title">Your Exclusive Coupon Code</h3>
      <p class="modal-desc">Apply this token during checkout on your Ashirwad Enterprises wholesale portal:</p>
      <div class="voucher-box">
        <span class="voucher-code" id="voucher-code">PEPSI-FESTIVE-2026</span>
        <button class="copy-btn" id="copy-voucher-btn">Copy Code</button>
      </div>
      <div class="voucher-alert" id="voucher-alert">✓ Copied to clipboard! Ready for checkout.</div>
    </div>
  </div>
</div>`;

      const cssContent = `/* Campaign Theme: ${theme.toUpperCase()} */
@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@500;700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  background: ${bgGradient};
  color: #f8fafc;
  font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
  min-height: 100vh;
  overflow-x: hidden;
  padding: 32px 20px 80px;
}

.campaign-wrapper {
  max-width: 1100px;
  margin: 0 auto;
  position: relative;
  z-index: 1;
}

/* Background Glowing Orbs */
.glow-orb {
  position: absolute;
  width: 380px;
  height: 380px;
  border-radius: 50%;
  filter: blur(120px);
  opacity: 0.35;
  pointer-events: none;
  z-index: 0;
}
.orb-1 {
  background: ${primaryColor};
  top: -60px;
  left: -80px;
}
.orb-2 {
  background: ${secondaryColor};
  top: 250px;
  right: -80px;
}

/* Header & Hero */
.campaign-header {
  text-align: center;
  position: relative;
  z-index: 2;
  margin-bottom: 48px;
}

.campaign-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 18px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid ${cardBorder};
  backdrop-filter: blur(16px);
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
  color: ${primaryColor};
  letter-spacing: 0.5px;
  margin-bottom: 20px;
}

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${primaryColor};
  box-shadow: 0 0 10px ${primaryColor};
  animation: pulse 1.8s infinite;
}

@keyframes pulse {
  0% { transform: scale(0.9); opacity: 0.7; }
  50% { transform: scale(1.3); opacity: 1; }
  100% { transform: scale(0.9); opacity: 0.7; }
}

.campaign-title {
  font-family: 'Outfit', sans-serif;
  font-size: clamp(28px, 5vw, 54px);
  font-weight: 900;
  line-height: 1.15;
  margin-bottom: 16px;
  background: linear-gradient(135deg, #ffffff 30%, ${primaryColor} 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  text-shadow: 0 4px 30px rgba(0, 0, 0, 0.4);
}

.campaign-subtitle {
  font-size: clamp(14px, 2vw, 17px);
  color: #cbd5e1;
  max-width: 720px;
  margin: 0 auto 36px;
  line-height: 1.6;
}

/* Countdown Timer */
.timer-container {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 16px 28px;
  background: rgba(15, 23, 42, 0.75);
  backdrop-filter: blur(20px);
  border: 1px solid ${cardBorder};
  border-radius: 20px;
  box-shadow: 0 12px 35px rgba(0, 0, 0, 0.4);
}

.timer-tag {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: ${primaryColor};
}

.countdown-digits {
  display: flex;
  align-items: center;
  gap: 12px;
}

.digit-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 52px;
}

.digit-box span {
  font-family: 'Outfit', sans-serif;
  font-size: 26px;
  font-weight: 800;
  color: #fff;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.12);
  padding: 6px 10px;
  border-radius: 10px;
  min-width: 48px;
  display: block;
}

.digit-box small {
  font-size: 10px;
  text-transform: uppercase;
  color: #94a3b8;
  margin-top: 4px;
  font-weight: 600;
}

.colon {
  font-size: 24px;
  font-weight: 800;
  color: ${primaryColor};
  margin-top: -16px;
}

/* Cards Grid */
.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
  gap: 24px;
  margin-bottom: 48px;
  position: relative;
  z-index: 2;
}

.promo-card {
  background: ${cardBg};
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 22px;
  padding: 28px;
  display: flex;
  flex-direction: column;
  transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s ease, border-color 0.3s ease;
  position: relative;
  overflow: hidden;
}

.promo-card:hover {
  transform: translateY(-6px);
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.5);
  border-color: ${primaryColor};
}

.highlight-card {
  border-color: ${cardBorder};
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.09) 0%, rgba(255, 255, 255, 0.03) 100%);
}

.card-icon {
  font-size: 36px;
  margin-bottom: 12px;
}

.card-tag {
  align-self: flex-start;
  padding: 4px 10px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.1);
  color: ${primaryColor};
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 14px;
}

.card-title {
  font-family: 'Outfit', sans-serif;
  font-size: 20px;
  font-weight: 700;
  color: #fff;
  margin-bottom: 10px;
}

.card-desc {
  font-size: 13.5px;
  color: #94a3b8;
  line-height: 1.55;
  margin-bottom: 24px;
  flex: 1;
}

.card-footer {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.price-strike {
  font-size: 14px;
  color: #64748b;
  text-decoration: line-through;
}

.price-current {
  font-family: 'Outfit', sans-serif;
  font-size: 20px;
  font-weight: 800;
  color: #38bdf8;
}

/* Action Banner */
.action-banner {
  background: linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(30, 41, 59, 0.9));
  border: 1.5px solid ${cardBorder};
  border-radius: 24px;
  padding: 36px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  backdrop-filter: blur(20px);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.4);
  position: relative;
  z-index: 2;
  flex-wrap: wrap;
}

.banner-content h2 {
  font-family: 'Outfit', sans-serif;
  font-size: 24px;
  font-weight: 800;
  color: #fff;
  margin-bottom: 6px;
}

.banner-content p {
  font-size: 14px;
  color: #94a3b8;
}

.claim-btn {
  background: linear-gradient(135deg, ${primaryColor}, ${secondaryColor});
  color: #fff;
  border: none;
  border-radius: 14px;
  padding: 14px 28px;
  font-size: 15px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(245, 158, 11, 0.4);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  white-space: nowrap;
}

.claim-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 30px rgba(245, 158, 11, 0.6);
}

/* Claim Modal */
.claim-modal {
  display: none;
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(8px);
  z-index: 9999;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.claim-modal.show {
  display: flex;
}

.modal-card {
  background: #0f172a;
  border: 1.5px solid ${cardBorder};
  border-radius: 24px;
  max-width: 440px;
  width: 100%;
  padding: 32px 28px;
  text-align: center;
  position: relative;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.8);
  animation: modalScale 0.25s ease-out;
}

@keyframes modalScale {
  from { transform: scale(0.9); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}

.modal-close {
  position: absolute;
  top: 16px;
  right: 16px;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  color: #94a3b8;
  font-size: 16px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  cursor: pointer;
}

.modal-emoji {
  font-size: 48px;
  margin-bottom: 12px;
}

.modal-title {
  font-family: 'Outfit', sans-serif;
  font-size: 22px;
  font-weight: 800;
  color: #fff;
  margin-bottom: 8px;
}

.modal-desc {
  font-size: 13.5px;
  color: #94a3b8;
  margin-bottom: 20px;
}

.voucher-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: rgba(255, 255, 255, 0.06);
  border: 1.5px dashed ${primaryColor};
  border-radius: 12px;
  padding: 10px 14px;
  margin-bottom: 14px;
}

.voucher-code {
  font-family: monospace;
  font-size: 17px;
  font-weight: 700;
  color: #fff;
  letter-spacing: 1px;
}

.copy-btn {
  background: ${primaryColor};
  color: #000;
  font-weight: 800;
  font-size: 12px;
  border: none;
  padding: 6px 12px;
  border-radius: 8px;
  cursor: pointer;
}

.voucher-alert {
  display: none;
  font-size: 12.5px;
  color: #10b981;
  font-weight: 600;
}

.voucher-alert.show {
  display: block;
}

@media (max-width: 768px) {
  .campaign-title { font-size: 32px; }
  .action-banner { text-align: center; justify-content: center; }
  .countdown-digits { gap: 6px; }
  .digit-box { min-width: 44px; }
  .digit-box span { font-size: 20px; min-width: 40px; }
}`;

      const jsContent = `// Interactive Script for ${themeTitle}
(function() {
  // 1. Live Countdown Timer
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + 5);

  function updateTimer() {
    const now = new Date().getTime();
    const diff = targetDate.getTime() - now;

    const daysEl = document.getElementById('days');
    const hoursEl = document.getElementById('hours');
    const minsEl = document.getElementById('mins');
    const secsEl = document.getElementById('secs');

    if (!daysEl) return;

    if (diff <= 0) {
      daysEl.innerText = '00';
      hoursEl.innerText = '00';
      minsEl.innerText = '00';
      secsEl.innerText = '00';
      return;
    }

    const d = Math.floor(diff / (1000 * 60 * 60 * 24));
    const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diff % (1000 * 60)) / 1000);

    daysEl.innerText = d.toString().padStart(2, '0');
    hoursEl.innerText = h.toString().padStart(2, '0');
    minsEl.innerText = m.toString().padStart(2, '0');
    secsEl.innerText = s.toString().padStart(2, '0');
  }

  updateTimer();
  setInterval(updateTimer, 1000);

  // 2. Voucher Modal Handler
  const claimBtn = document.getElementById('claim-btn');
  const modal = document.getElementById('claim-modal');
  const closeBtn = document.getElementById('modal-close');
  const copyBtn = document.getElementById('copy-voucher-btn');
  const voucherCode = document.getElementById('voucher-code');
  const alertEl = document.getElementById('voucher-alert');

  if (claimBtn && modal) {
    claimBtn.addEventListener('click', function() {
      modal.classList.add('show');
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', function() {
      modal.classList.remove('show');
      if (alertEl) alertEl.classList.remove('show');
    });
  }

  if (copyBtn && voucherCode) {
    copyBtn.addEventListener('click', function() {
      const code = voucherCode.innerText;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(code).then(() => {
          if (alertEl) alertEl.classList.add('show');
          copyBtn.innerText = 'Copied!';
          setTimeout(() => { copyBtn.innerText = 'Copy Code'; }, 2500);
        });
      } else {
        if (alertEl) alertEl.classList.add('show');
      }
    });
  }
})();`;

      generated = {
        template_name: templateName,
        title: title,
        description: description,
        html_content: htmlContent,
        css_content: cssContent,
        javascript_content: jsContent
      };
    }

    return res.json({
      success: true,
      template: generated
    });
  } catch (err) {
    console.error('[Promotions] AI generate error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 3. GET /api/admin/promotions/:id
// Get single template with version history and audit trail
// ==========================================
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let template = null;
    let versions = [];
    let auditLogs = [];

    const client = getDbClient();
    if (client) {
      try {
        const { data } = await client.from('promotional_templates').select('*').eq('id', id).maybeSingle();
        if (data) template = data;

        if (template) {
          const parentId = template.parent_template_id || template.id;
          const { data: vData } = await client
            .from('promotional_templates')
            .select('id, template_name, version, status, updated_at, published_at')
            .or(`id.eq.${parentId},parent_template_id.eq.${parentId}`)
            .order('version', { ascending: false });
          if (Array.isArray(vData)) versions = vData;

          const { data: aData } = await client
            .from('promotional_audit_logs')
            .select('*')
            .eq('promotion_id', id)
            .order('created_at', { ascending: false })
            .limit(20);
          if (Array.isArray(aData)) auditLogs = aData;
        }
      } catch (_) {}
    }

    if (!template) {
      const local = readLocalTemplates();
      template = local.find(t => t.id === id);
      if (template) {
        const parentId = template.parent_template_id || template.id;
        versions = local.filter(t => t.id === parentId || t.parent_template_id === parentId);
        auditLogs = readLocalAuditLogs().filter(l => l.promotion_id === id).slice(0, 20);
      }
    }

    if (!template) {
      return res.status(404).json({ success: false, error: 'Promotional template not found' });
    }

    return res.json({
      success: true,
      data: template,
      versions: versions.length > 0 ? versions : [{ id: template.id, version: template.version || 1, status: template.status }],
      auditLogs
    });
  } catch (err) {
    console.error('[Promotions] Get error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 4. POST /api/admin/promotions
// Create new template draft
// ==========================================
router.post('/', async (req, res) => {
  try {
    const {
      template_name,
      title,
      description = '',
      html_content = '',
      css_content = '',
      javascript_content = '',
      expires_at = null,
      status = 'DRAFT'
    } = req.body;

    if (!template_name || !template_name.trim()) {
      return res.status(400).json({ success: false, error: 'Template name is required' });
    }

    const id = crypto.randomUUID();
    const slug = generateSlug(template_name);
    const newTemplate = {
      id,
      template_name: template_name.trim(),
      slug,
      title: (title || template_name).trim(),
      description: (description || '').trim(),
      html_content: html_content || '<!-- Enter promotional HTML here -->',
      css_content: css_content || '/* Enter promotional CSS here */',
      javascript_content: javascript_content || '// Enter promotional JavaScript here',
      status: status.toUpperCase() === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT',
      published: status.toUpperCase() === 'PUBLISHED',
      created_by: 'admin',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      published_at: status.toUpperCase() === 'PUBLISHED' ? new Date().toISOString() : null,
      expires_at: expires_at ? new Date(expires_at).toISOString() : null,
      version: 1,
      parent_template_id: null
    };

    // Write locally first for zero-latency instant response
    const local = readLocalTemplates();
    local.unshift(newTemplate);
    writeLocalTemplates(local);

    const client = getDbClient();
    if (client) {
      try {
        const insertPromise = client.from('promotional_templates').insert([newTemplate]);
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('DB Timeout')), 1500));
        await Promise.race([insertPromise, timeoutPromise]);
      } catch (_) {}
    }

    await recordAuditLog(id, 'CREATED', { template_name: newTemplate.template_name, slug });

    return res.json({
      success: true,
      message: 'Promotional template created successfully',
      data: newTemplate,
      public_url: `/promotions/${slug}`
    });
  } catch (err) {
    console.error('[Promotions] Create error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 5. PUT /api/admin/promotions/:id
// Update template (implements versioning preservation for published records)
// ==========================================
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      template_name,
      title,
      description,
      html_content,
      css_content,
      javascript_content,
      expires_at,
      status,
      createNewVersion = false
    } = req.body;

    let templates = readLocalTemplates();
    let existingIndex = templates.findIndex(t => t.id === id);
    let current = existingIndex !== -1 ? templates[existingIndex] : null;

    const client = getDbClient();
    if (client) {
      try {
        const { data } = await client.from('promotional_templates').select('*').eq('id', id).maybeSingle();
        if (data) current = data;
      } catch (_) {}
    }

    if (!current) {
      return res.status(404).json({ success: false, error: 'Promotional template not found' });
    }

    // Versioning rule: If the template is currently PUBLISHED and admin is saving edits as draft
    if (current.status === 'PUBLISHED' && createNewVersion) {
      const newVersionNum = (current.version || 1) + 1;
      const newId = crypto.randomUUID();
      const draftRecord = {
        ...current,
        id: newId,
        template_name: template_name ? template_name.trim() : current.template_name,
        title: title ? title.trim() : current.title,
        description: description !== undefined ? description.trim() : current.description,
        html_content: html_content !== undefined ? html_content : current.html_content,
        css_content: css_content !== undefined ? css_content : current.css_content,
        javascript_content: javascript_content !== undefined ? javascript_content : current.javascript_content,
        expires_at: expires_at !== undefined ? (expires_at ? new Date(expires_at).toISOString() : null) : current.expires_at,
        status: 'DRAFT',
        published: false,
        published_at: null,
        version: newVersionNum,
        parent_template_id: current.parent_template_id || current.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      templates.unshift(draftRecord);
      writeLocalTemplates(templates);

      if (client) {
        try {
          const insertPromise = client.from('promotional_templates').insert([draftRecord]);
          const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('DB Timeout')), 1500));
          await Promise.race([insertPromise, timeoutPromise]);
        } catch (_) {}
      }

      await recordAuditLog(newId, 'CREATED_VERSION', {
        version: newVersionNum,
        parent_id: current.id,
        template_name: draftRecord.template_name
      });

      return res.json({
        success: true,
        message: `Version ${newVersionNum} draft created successfully`,
        data: draftRecord
      });
    }

    // Otherwise standard update in-place
    const updated = {
      ...current,
      template_name: template_name !== undefined ? template_name.trim() : current.template_name,
      title: title !== undefined ? title.trim() : current.title,
      description: description !== undefined ? description.trim() : current.description,
      html_content: html_content !== undefined ? html_content : current.html_content,
      css_content: css_content !== undefined ? css_content : current.css_content,
      javascript_content: javascript_content !== undefined ? javascript_content : current.javascript_content,
      expires_at: expires_at !== undefined ? (expires_at ? new Date(expires_at).toISOString() : null) : current.expires_at,
      status: status !== undefined ? status.toUpperCase() : current.status,
      published: status !== undefined ? status.toUpperCase() === 'PUBLISHED' : current.published,
      updated_at: new Date().toISOString()
    };

    if (existingIndex !== -1) {
      templates[existingIndex] = updated;
    } else {
      templates.push(updated);
    }
    writeLocalTemplates(templates);

    if (client) {
      try {
        const updatePromise = client.from('promotional_templates').update(updated).eq('id', id);
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('DB Timeout')), 1500));
        await Promise.race([updatePromise, timeoutPromise]);
      } catch (_) {}
    }

    await recordAuditLog(id, 'UPDATED', { template_name: updated.template_name });

    return res.json({
      success: true,
      message: 'Promotional template updated successfully',
      data: updated
    });
  } catch (err) {
    console.error('[Promotions] Update error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 6. POST /api/admin/promotions/:id/publish
// Validate and publish promotion
// ==========================================
router.post('/:id/publish', async (req, res) => {
  try {
    const { id } = req.params;
    let templates = readLocalTemplates();
    let existing = templates.find(t => t.id === id);

    const client = getDbClient();
    if (client) {
      try {
        const { data } = await client.from('promotional_templates').select('*').eq('id', id).maybeSingle();
        if (data) existing = data;
      } catch (_) {}
    }

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Promotional template not found' });
    }

    // Required validation
    if (!existing.template_name || !existing.template_name.trim()) {
      return res.status(400).json({ success: false, error: 'Template name is required before publishing' });
    }
    if (!existing.html_content || !existing.html_content.trim() || existing.html_content.includes('<!-- Enter promotional HTML here -->')) {
      return res.status(400).json({ success: false, error: 'HTML content cannot be empty' });
    }

    // Ensure clean unique slug
    const slug = existing.slug || generateSlug(existing.template_name);

    const publishedAt = new Date().toISOString();
    const publishedRecord = {
      ...existing,
      slug,
      status: 'PUBLISHED',
      published: true,
      published_at: publishedAt,
      updated_at: publishedAt
    };

    const idx = templates.findIndex(t => t.id === id);
    if (idx !== -1) templates[idx] = publishedRecord;
    else templates.unshift(publishedRecord);
    writeLocalTemplates(templates);

    if (client) {
      try {
        const updatePromise = client.from('promotional_templates').update(publishedRecord).eq('id', id);
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('DB Timeout')), 1500));
        await Promise.race([updatePromise, timeoutPromise]);
      } catch (_) {}
    }

    await recordAuditLog(id, 'PUBLISHED', {
      template_name: publishedRecord.template_name,
      slug,
      version: publishedRecord.version
    });

    const publicUrl = `/promotions/${slug}`;

    return res.json({
      success: true,
      message: 'Promotion published successfully',
      data: publishedRecord,
      public_url: publicUrl
    });
  } catch (err) {
    console.error('[Promotions] Publish error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 7. POST /api/admin/promotions/:id/unpublish
// Deactivate / unpublish promotion
// ==========================================
router.post('/:id/unpublish', async (req, res) => {
  try {
    const { id } = req.params;
    let templates = readLocalTemplates();
    let existing = templates.find(t => t.id === id);

    const client = getDbClient();
    if (client) {
      try {
        const { data } = await client.from('promotional_templates').select('*').eq('id', id).maybeSingle();
        if (data) existing = data;
      } catch (_) {}
    }

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Promotional template not found' });
    }

    const unpublishedRecord = {
      ...existing,
      status: 'UNPUBLISHED',
      published: false,
      updated_at: new Date().toISOString()
    };

    if (client) {
      try {
        await client.from('promotional_templates').update(unpublishedRecord).eq('id', id);
      } catch (_) {}
    }

    const idx = templates.findIndex(t => t.id === id);
    if (idx !== -1) templates[idx] = unpublishedRecord;
    writeLocalTemplates(templates);

    await recordAuditLog(id, 'UNPUBLISHED', { template_name: unpublishedRecord.template_name });

    return res.json({
      success: true,
      message: 'Promotion unpublished successfully',
      data: unpublishedRecord
    });
  } catch (err) {
    console.error('[Promotions] Unpublish error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 8. POST /api/admin/promotions/:id/duplicate
// Duplicate template as a new Draft
// ==========================================
router.post('/:id/duplicate', async (req, res) => {
  try {
    const { id } = req.params;
    let templates = readLocalTemplates();
    let existing = templates.find(t => t.id === id);

    const client = getDbClient();
    if (client) {
      try {
        const { data } = await client.from('promotional_templates').select('*').eq('id', id).maybeSingle();
        if (data) existing = data;
      } catch (_) {}
    }

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Promotional template not found' });
    }

    const newId = crypto.randomUUID();
    const duplicateName = `${existing.template_name} (Copy)`;
    const newSlug = generateSlug(duplicateName);

    const duplicatedRecord = {
      ...existing,
      id: newId,
      template_name: duplicateName,
      title: `${existing.title} (Copy)`,
      slug: newSlug,
      status: 'DRAFT',
      published: false,
      published_at: null,
      version: 1,
      parent_template_id: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (client) {
      try {
        await client.from('promotional_templates').insert([duplicatedRecord]);
      } catch (_) {}
    }

    templates.unshift(duplicatedRecord);
    writeLocalTemplates(templates);

    await recordAuditLog(newId, 'DUPLICATED', {
      original_id: id,
      template_name: duplicateName
    });

    return res.json({
      success: true,
      message: 'Promotion duplicated successfully',
      data: duplicatedRecord
    });
  } catch (err) {
    console.error('[Promotions] Duplicate error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 9. POST /api/admin/promotions/:id/archive
// Archive template
// ==========================================
router.post('/:id/archive', async (req, res) => {
  try {
    const { id } = req.params;
    let templates = readLocalTemplates();
    let existing = templates.find(t => t.id === id);

    const client = getDbClient();
    if (client) {
      try {
        const { data } = await client.from('promotional_templates').select('*').eq('id', id).maybeSingle();
        if (data) existing = data;
      } catch (_) {}
    }

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Promotional template not found' });
    }

    const archivedRecord = {
      ...existing,
      status: 'ARCHIVED',
      published: false,
      updated_at: new Date().toISOString()
    };

    if (client) {
      try {
        await client.from('promotional_templates').update(archivedRecord).eq('id', id);
      } catch (_) {}
    }

    const idx = templates.findIndex(t => t.id === id);
    if (idx !== -1) templates[idx] = archivedRecord;
    writeLocalTemplates(templates);

    await recordAuditLog(id, 'ARCHIVED', { template_name: archivedRecord.template_name });

    return res.json({
      success: true,
      message: 'Promotion archived successfully',
      data: archivedRecord
    });
  } catch (err) {
    console.error('[Promotions] Archive error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 10. POST /api/admin/promotions/:id/audit
// Log an explicit admin audit action (e.g. PREVIEWED, COPIED_LINK)
// ==========================================
router.post('/:id/audit', async (req, res) => {
  try {
    const { id } = req.params;
    const { action = 'ACTION', details = {} } = req.body;
    await recordAuditLog(id, action, details);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 11. GET /api/public/promotions/:slug
// Public endpoint for customer-facing promotional page
// ==========================================
router.get('/public/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    let template = null;

    const client = getDbClient();
    if (client) {
      try {
        const { data } = await client
          .from('promotional_templates')
          .select('*')
          .eq('slug', slug)
          .maybeSingle();
        if (data) template = data;
      } catch (_) {}
    }

    if (!template) {
      const local = readLocalTemplates();
      template = local.find(t => t.slug === slug);
    }

    if (!template) {
      return res.status(404).json({
        success: false,
        error: 'Promotion not found',
        not_found: true
      });
    }

    // Expiration check
    const now = new Date();
    const isExpired = (template.expires_at && new Date(template.expires_at) < now) || template.status === 'EXPIRED';

    if (isExpired) {
      return res.json({
        success: true,
        expired: true,
        title: template.title,
        template_name: template.template_name,
        message: 'This promotion has ended. Please check our latest offers and announcements.'
      });
    }

    // Check if published
    if (template.status !== 'PUBLISHED') {
      return res.status(403).json({
        success: false,
        error: 'This promotion is not currently active.',
        inactive: true
      });
    }

    return res.json({
      success: true,
      expired: false,
      data: {
        id: template.id,
        template_name: template.template_name,
        title: template.title,
        description: template.description,
        html_content: template.html_content,
        css_content: template.css_content,
        javascript_content: template.javascript_content,
        published_at: template.published_at,
        expires_at: template.expires_at,
        slug: template.slug,
        version: template.version
      }
    });
  } catch (err) {
    console.error('[Promotions] Public fetch error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
