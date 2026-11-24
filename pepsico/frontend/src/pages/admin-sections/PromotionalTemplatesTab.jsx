import React, { useEffect, useState, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Editor from '@monaco-editor/react';
import { toast } from 'react-hot-toast';
import { useAdminAuth } from '../../context/AdminAuthContext';

const API_BASE = import.meta.env.VITE_API_BASE
  ? import.meta.env.VITE_API_BASE.replace(/\/$/, '')
  : (import.meta.env.PROD ? '' : 'http://localhost:5001');

// Bulletproof helper to parse API JSON responses without throwing Unexpected token '<'
async function parseJsonResponse(res, defaultError = 'Request failed') {
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {
    if (!res.ok) {
      throw new Error(`Server returned HTTP ${res.status} (${res.statusText || 'Error'})`);
    }
    throw new Error('Server returned an invalid non-JSON response');
  }
  return json;
}

const STARTER_TEMPLATES = [
  {
    name: 'Diwali Festive Dhamaka',
    title: 'Grand Diwali Bulk Dispatch Bonanza',
    desc: 'Exclusive wholesale festive discount slabs, priority truck corridors, and bonus rewards for regional distributors.',
    html: `<div class="festive-hero">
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
    css: `* { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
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
    js: `// Live campaign timer countdown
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
    display.innerText = days + 'd : ' + String(hours).padStart(2, '0') + 'h : ' + String(mins).padStart(2, '0') + 'm : ' + String(secs).padStart(2, '0') + 's';
  }
  update();
  setInterval(update, 1000);
})();`
  },
  {
    name: 'Summer Monsoon Wave 2026',
    title: 'Monsoon Wholesale Cold Beverage Surge',
    desc: 'High-turnover monsoon beverage delivery rush offer with free crate handling and zero minimum truck dispatch threshold.',
    html: `<div class="monsoon-container">
  <div class="monsoon-badge">🌧️ Summer Surge Wholesale Portal</div>
  <h1>Chill & Refresh Monsoon Deals</h1>
  <p>Stock your retail counters with Aquafina, Slice Mango, and Tropicana wholesale crates with guaranteed same-day delivery across Bihar depots.</p>
  <div class="deal-row">
    <div class="deal-card"><h3>Slice 600ml (Pack of 24)</h3><p>Flat ₹60 off per case on orders of 10+ cases.</p></div>
    <div class="deal-card"><h3>Aquafina 1L Mineral (Pack of 12)</h3><p>1 Free Case for every 20 cases confirmed before 4 PM.</p></div>
  </div>
  <a href="/dashboard/products" class="order-btn">Book Wholesale Consignment Now</a>
</div>`,
    css: `* { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
body { background: #0c1c38; color: #ffffff; padding: 40px 20px; text-align: center; }
.monsoon-container { max-width: 800px; margin: 0 auto; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 24px; padding: 40px 24px; backdrop-filter: blur(20px); }
.monsoon-badge { display: inline-block; padding: 6px 16px; border-radius: 20px; background: rgba(2, 132, 199, 0.2); color: #38bdf8; font-weight: 700; font-size: 13px; margin-bottom: 20px; }
h1 { font-size: 36px; font-weight: 900; margin-bottom: 12px; color: #ffffff; }
p { font-size: 15px; color: #94a3b8; line-height: 1.6; margin-bottom: 30px; }
.deal-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-bottom: 36px; text-align: left; }
.deal-card { background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 16px; padding: 20px; }
.deal-card h3 { font-size: 17px; margin-bottom: 6px; color: #38bdf8; }
.deal-card p { font-size: 13.5px; color: #e2e8f0; margin-bottom: 0; }
.order-btn { display: inline-block; padding: 14px 28px; border-radius: 14px; background: #0284c7; color: #ffffff; font-weight: 800; text-decoration: none; font-size: 15px; }`,
    js: `console.log("Monsoon surge campaign loaded.");`
  }
];

export default function PromotionalTemplatesTab({ onNavigateToNotifications = null }) {
  const { adminKey } = useAdminAuth ? useAdminAuth() : { adminKey: null };
  const authHeader = useMemo(() => ({
    'Content-Type': 'application/json',
    'x-admin-api-key': adminKey || 'admin-key'
  }), [adminKey]);

  // View mode: 'list' | 'builder'
  const [viewMode, setViewMode] = useState('list');
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Active Editing/Creating State
  const [editingId, setEditingId] = useState(null);
  const [templateName, setTemplateName] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [htmlContent, setHtmlContent] = useState('');
  const [cssContent, setCssContent] = useState('');
  const [jsContent, setJsContent] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [activeTab, setActiveTab] = useState('html'); // 'html' | 'css' | 'javascript'
  const [editorTheme, setEditorTheme] = useState('vs-dark'); // 'vs-dark' | 'light'
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Live Preview Settings
  const [previewDevice, setPreviewDevice] = useState('desktop'); // 'desktop' | 'tablet' | 'mobile'
  const [previewKey, setPreviewKey] = useState(Date.now());
  const [showPreviewDrawer, setShowPreviewDrawer] = useState(false);

  // Success Modal State
  const [publishedModalData, setPublishedModalData] = useState(null);

  // Version History and Audit Logs
  const [versions, setVersions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);

  // AI Prompt Studio States
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [includeTimer, setIncludeTimer] = useState(true);
  const [includeClaimModal, setIncludeClaimModal] = useState(true);

  // Fetch templates list
  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/admin/promotions?status=${statusFilter}&search=${encodeURIComponent(searchQuery)}`, {
        headers: authHeader
      });
      const json = await parseJsonResponse(res);
      if (json?.data && Array.isArray(json.data)) {
        setTemplates(json.data);
      } else {
        setTemplates([]);
      }
    } catch (err) {
      console.error('[Promotions] Fetch failed:', err);
      toast.error('Failed to load promotional templates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, [statusFilter, searchQuery]);

  // Open Create Builder
  const handleCreateNew = () => {
    setEditingId(null);
    const starter = STARTER_TEMPLATES[0];
    setTemplateName('');
    setTitle('');
    setDescription('');
    setHtmlContent(starter.html);
    setCssContent(starter.css);
    setJsContent(starter.js);
    setExpiresAt('');
    setActiveTab('html');
    setVersions([]);
    setAuditLogs([]);
    setViewMode('builder');
  };

  // Open Starter Template
  const handleApplyStarter = (starter) => {
    setTemplateName(starter.name);
    setTitle(starter.title);
    setDescription(starter.desc);
    setHtmlContent(starter.html);
    setCssContent(starter.css);
    setJsContent(starter.js);
    toast.success(`Loaded template "${starter.name}"`);
  };

  // Open Edit Builder
  const handleEditTemplate = async (template) => {
    setEditingId(template.id);
    setTemplateName(template.template_name || '');
    setTitle(template.title || '');
    setDescription(template.description || '');
    setHtmlContent(template.html_content || '');
    setCssContent(template.css_content || '');
    setJsContent(template.javascript_content || '');
    setExpiresAt(template.expires_at ? template.expires_at.slice(0, 16) : '');
    setActiveTab('html');
    setViewMode('builder');

    // Fetch version history & audit logs
    try {
      const res = await fetch(`${API_BASE}/api/admin/promotions/${template.id}`, { headers: authHeader });
      if (res.ok) {
        const json = await parseJsonResponse(res);
        setVersions(json?.versions || []);
        setAuditLogs(json?.auditLogs || []);
      }
    } catch (_) {}
  };

  // AI Promotional Template Generator Action
  const handleAIGenerate = async (customPrompt = null) => {
    let p = (customPrompt || aiPrompt || '').trim();
    if (!p) {
      toast.error('Please enter a description or prompt for the AI');
      return;
    }

    // Append feature preferences if selected
    if (includeTimer && !p.toLowerCase().includes('timer') && !p.toLowerCase().includes('countdown')) {
      p += ' (Include an interactive live countdown timer)';
    }
    if (includeClaimModal && !p.toLowerCase().includes('modal') && !p.toLowerCase().includes('voucher') && !p.toLowerCase().includes('coupon')) {
      p += ' (Include an interactive discount coupon claim modal with copy button)';
    }

    setAiLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/admin/promotions/ai-generate`, {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({
          prompt: p,
          existingTemplate: editingId ? { name: templateName, title } : null
        })
      });

      const data = await parseJsonResponse(res, 'Failed to generate promotional template with AI');
      if (!res.ok || !data?.success || !data?.template) {
        throw new Error(data?.error || 'Failed to generate promotional template with AI');
      }

      const t = data.template;
      setTemplateName(t.template_name || 'Festive AI Campaign');
      setTitle(t.title || 'Special Festive Wholesale Offer');
      setDescription(t.description || '');
      setHtmlContent(t.html_content || '');
      setCssContent(t.css_content || '');
      setJsContent(t.javascript_content || '');
      setPreviewKey(Date.now());
      setShowPreviewDrawer(true);
      setShowAiModal(false);
      setViewMode('builder');
      toast.success('🎉 AI generated template code loaded into Monaco Editor!');
    } catch (err) {
      console.error('[AI Generate]', err);
      toast.error(err.message || 'AI generation failed');
    } finally {
      setAiLoading(false);
    }
  };

  // Save Draft Action
  const handleSaveDraft = async () => {
    if (!templateName.trim()) {
      toast.error('Please enter a template name');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        template_name: templateName,
        title: title || templateName,
        description,
        html_content: htmlContent,
        css_content: cssContent,
        javascript_content: jsContent,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        status: 'DRAFT',
        createNewVersion: Boolean(editingId)
      };

      const url = editingId ? `${API_BASE}/api/admin/promotions/${editingId}` : `${API_BASE}/api/admin/promotions`;
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: authHeader,
        body: JSON.stringify(payload)
      });

      const json = await parseJsonResponse(res);
      if (json?.success) {
        toast.success(json.message || 'Draft saved successfully');
        if (!editingId && json.data?.id) {
          setEditingId(json.data.id);
        }
        fetchTemplates();
      } else {
        toast.error(json?.error || 'Failed to save draft');
      }
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Network error saving draft');
    } finally {
      setSaving(false);
    }
  };

  // Publish Promotion Action
  const handlePublish = async () => {
    if (!templateName.trim()) {
      toast.error('Template name is required');
      return;
    }
    if (!htmlContent.trim()) {
      toast.error('HTML content is required');
      return;
    }

    setPublishing(true);
    try {
      // Step 1: Save current changes first
      const savePayload = {
        template_name: templateName,
        title: title || templateName,
        description,
        html_content: htmlContent,
        css_content: cssContent,
        javascript_content: jsContent,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null
      };

      let targetId = editingId;
      if (!targetId) {
        const createRes = await fetch(`${API_BASE}/api/admin/promotions`, {
          method: 'POST',
          headers: authHeader,
          body: JSON.stringify(savePayload)
        });
        const createJson = await parseJsonResponse(createRes);
        if (!createJson?.success) throw new Error(createJson?.error || 'Failed to initialize promotion');
        targetId = createJson.data.id;
        setEditingId(targetId);
      } else {
        await fetch(`${API_BASE}/api/admin/promotions/${targetId}`, {
          method: 'PUT',
          headers: authHeader,
          body: JSON.stringify(savePayload)
        });
      }

      // Step 2: Trigger publish
      const pubRes = await fetch(`${API_BASE}/api/admin/promotions/${targetId}/publish`, {
        method: 'POST',
        headers: authHeader
      });
      const pubJson = await parseJsonResponse(pubRes);

      if (pubJson?.success) {
        toast.success('Promotion Published Successfully! 🎉');
        fetchTemplates();
        const fullUrl = `${window.location.origin}${pubJson.public_url}`;
        setPublishedModalData({
          title: pubJson.data?.title || title,
          template_name: pubJson.data?.template_name || templateName,
          slug: pubJson.data?.slug,
          public_url: fullUrl,
          relative_url: pubJson.public_url
        });
      } else {
        toast.error(pubJson?.error || 'Failed to publish promotion');
      }
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Error publishing promotion');
    } finally {
      setPublishing(false);
    }
  };

  // Unpublish action
  const handleUnpublish = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/api/admin/promotions/${id}/unpublish`, {
        method: 'POST',
        headers: authHeader
      });
      const json = await parseJsonResponse(res);
      if (json?.success) {
        toast.success('Promotion unpublished');
        fetchTemplates();
      } else {
        toast.error(json?.error || 'Failed to unpublish');
      }
    } catch (_) {
      toast.error('Network error unpublishing');
    }
  };

  // Duplicate action
  const handleDuplicate = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/api/admin/promotions/${id}/duplicate`, {
        method: 'POST',
        headers: authHeader
      });
      const json = await parseJsonResponse(res);
      if (json?.success) {
        toast.success('Promotion duplicated as Draft');
        fetchTemplates();
      } else {
        toast.error(json?.error || 'Failed to duplicate');
      }
    } catch (_) {
      toast.error('Network error duplicating');
    }
  };

  // Archive action
  const handleArchive = async (id) => {
    if (!window.confirm('Are you sure you want to archive this promotion?')) return;
    try {
      const res = await fetch(`${API_BASE}/api/admin/promotions/${id}/archive`, {
        method: 'POST',
        headers: authHeader
      });
      const json = await parseJsonResponse(res);
      if (json?.success) {
        toast.success('Promotion archived');
        fetchTemplates();
      } else {
        toast.error(json?.error || 'Failed to archive');
      }
    } catch (_) {
      toast.error('Network error archiving');
    }
  };

  // Copy Link helper
  const handleCopyLink = (slug) => {
    const fullUrl = `${window.location.origin}/promotions/${slug}`;
    navigator.clipboard.writeText(fullUrl);
    toast.success('Public URL copied to clipboard! 📋');
  };

  // Assemble HTML, CSS, and JS for sandboxed iframe
  const previewSrcDoc = useMemo(() => {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title || 'Promotional Offer Preview'}</title>
  <style>
    ${cssContent || ''}
  </style>
</head>
<body>
  ${htmlContent || '<div style="padding: 40px; text-align: center; color: #94a3b8; font-family: sans-serif;">Empty HTML template. Enter promotional HTML in the editor to preview.</div>'}
  <script>
    try {
      ${jsContent || ''}
    } catch (err) {
      console.error("Promotional Script Error:", err);
    }
  </script>
</body>
</html>`;
  }, [htmlContent, cssContent, jsContent, title, previewKey]);

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1400, margin: '0 auto', color: '#0f172a' }}>
      {/* ─────────────────────────────────────────────────────────────
          1. LIST / MANAGEMENT VIEW
      ───────────────────────────────────────────────────────────── */}
      {viewMode === 'list' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          {/* Header Bar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 24 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h2 style={{ fontSize: 24, fontWeight: 900, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
                  Promotional Templates
                </h2>
                <span style={{ fontSize: 12, fontWeight: 800, padding: '3px 10px', borderRadius: 20, background: 'rgba(0, 75, 147, 0.1)', color: '#004b93' }}>
                  Marketing Hub
                </span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#64748b' }}>
                Design, code, preview, and publish festive offers, seasonal banners, and campaign landing pages with isolated sandboxing.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setShowAiModal(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 18px',
                  borderRadius: 12,
                  background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: 13.5,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(124, 58, 237, 0.35)',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 6px 18px rgba(124, 58, 237, 0.45)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(124, 58, 237, 0.35)'; }}
              >
                <span style={{ fontSize: 16 }}>✨</span>
                <span>Generate with AI</span>
              </button>

              <button
                type="button"
                onClick={handleCreateNew}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 18px',
                  borderRadius: 12,
                  background: 'linear-gradient(135deg, #004b93 0%, #0a1d53 100%)',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: 13.5,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(0, 75, 147, 0.3)',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 6px 18px rgba(0, 75, 147, 0.4)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(0, 75, 147, 0.3)'; }}
              >
                <span style={{ fontSize: 16 }}>+</span>
                <span>Create Template</span>
              </button>
            </div>
          </div>

          {/* Controls: Filter Tabs & Search Bar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 20, background: '#ffffff', padding: '12px 16px', borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)' }}>
            {/* Status Tabs */}
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
              {['ALL', 'PUBLISHED', 'DRAFT', 'UNPUBLISHED', 'EXPIRED', 'ARCHIVED'].map((st) => {
                const isActive = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 10,
                      fontSize: 12,
                      fontWeight: isActive ? 800 : 600,
                      border: 'none',
                      cursor: 'pointer',
                      background: isActive ? '#004b93' : 'rgba(10, 29, 83, 0.04)',
                      color: isActive ? '#ffffff' : '#475569',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {st.charAt(0) + st.slice(1).toLowerCase()}
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', minWidth: 240, flex: 1, maxWidth: 360 }}>
              <input
                type="text"
                placeholder="Search templates or slug..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 34px',
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  outline: 'none',
                  background: '#f8fafc'
                }}
              />
              <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 14 }}>
                🔍
              </span>
            </div>
          </div>

          {/* Table Container */}
          <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)' }}>
            {loading ? (
              <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                <div style={{ width: 32, height: 32, borderRadius: '50%', border: '3px solid #e2e8f0', borderTopColor: '#004b93', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
                <div style={{ fontSize: 14, fontWeight: 700 }}>Loading templates...</div>
              </div>
            ) : templates.length === 0 ? (
              <div style={{ padding: '60px 24px', textAlign: 'center' }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>🎨</div>
                <h3 style={{ fontSize: 17, fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>No Promotional Templates Found</h3>
                <p style={{ fontSize: 13.5, color: '#64748b', maxWidth: 400, margin: '0 auto 20px' }}>
                  {searchQuery || statusFilter !== 'ALL'
                    ? 'No templates match your current filter or search criteria.'
                    : 'Get started by creating a festive banner or seasonal offer for regional distributors.'}
                </p>
                <button
                  type="button"
                  onClick={handleCreateNew}
                  style={{
                    padding: '8px 18px',
                    borderRadius: 10,
                    background: '#004b93',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: 'pointer'
                  }}
                >
                  + Create First Template
                </button>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: 11.5, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                      <th style={{ padding: '14px 20px' }}>Promotion Details</th>
                      <th style={{ padding: '14px 16px' }}>Status</th>
                      <th style={{ padding: '14px 16px' }}>Version</th>
                      <th style={{ padding: '14px 16px' }}>Published / Created</th>
                      <th style={{ padding: '14px 16px' }}>Expires</th>
                      <th style={{ padding: '14px 20px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {templates.map((tpl) => {
                      const isPub = tpl.status === 'PUBLISHED';
                      const isExp = tpl.status === 'EXPIRED';
                      const isDraft = tpl.status === 'DRAFT';

                      return (
                        <tr key={tpl.id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' }}>
                          {/* Promotion Details */}
                          <td style={{ padding: '14px 20px', verticalAlign: 'middle' }}>
                            <div style={{ fontWeight: 800, color: '#0f172a', fontSize: 14, marginBottom: 3 }}>
                              {tpl.template_name}
                            </div>
                            <div style={{ fontSize: 12, color: '#475569', display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontWeight: 600 }}>{tpl.title}</span>
                              <span style={{ color: '#cbd5e1' }}>•</span>
                              <code style={{ background: '#f1f5f9', padding: '1px 6px', borderRadius: 4, color: '#004b93', fontSize: 11 }}>
                                /promotions/{tpl.slug}
                              </code>
                            </div>
                          </td>

                          {/* Status Badge */}
                          <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '3px 10px',
                                borderRadius: 12,
                                fontSize: 11,
                                fontWeight: 800,
                                background: isPub
                                  ? 'rgba(16, 185, 129, 0.12)'
                                  : isExp
                                  ? 'rgba(239, 68, 68, 0.12)'
                                  : isDraft
                                  ? 'rgba(245, 158, 11, 0.12)'
                                  : '#f1f5f9',
                                color: isPub
                                  ? '#059669'
                                  : isExp
                                  ? '#dc2626'
                                  : isDraft
                                  ? '#d97706'
                                  : '#64748b'
                              }}
                            >
                              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
                              {tpl.status}
                            </span>
                          </td>

                          {/* Version */}
                          <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                            <span style={{ fontWeight: 700, color: '#334155', background: '#f8fafc', padding: '2px 8px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 11.5 }}>
                              v{tpl.version || 1}
                            </span>
                          </td>

                          {/* Published / Created */}
                          <td style={{ padding: '14px 16px', verticalAlign: 'middle', color: '#475569', fontSize: 12 }}>
                            {tpl.published_at ? (
                              <div>
                                <div style={{ fontWeight: 600, color: '#0f172a' }}>{new Date(tpl.published_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
                                <div style={{ fontSize: 10.5, color: '#94a3b8' }}>Published</div>
                              </div>
                            ) : (
                              <div>
                                <div>{new Date(tpl.created_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
                                <div style={{ fontSize: 10.5, color: '#94a3b8' }}>Created</div>
                              </div>
                            )}
                          </td>

                          {/* Expires */}
                          <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontSize: 12, color: '#64748b' }}>
                            {tpl.expires_at ? (
                              <span style={{ color: isExp ? '#dc2626' : '#334155', fontWeight: isExp ? 700 : 500 }}>
                                {new Date(tpl.expires_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                              </span>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>No Expiry</span>
                            )}
                          </td>

                          {/* Actions */}
                          <td style={{ padding: '14px 20px', verticalAlign: 'middle', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              {isPub && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyLink(tpl.slug)}
                                  title="Copy Public Link"
                                  style={{ padding: '5px 9px', borderRadius: 8, background: '#f1f5f9', border: '1px solid #e2e8f0', color: '#004b93', fontWeight: 700, fontSize: 11.5, cursor: 'pointer' }}
                                >
                                  🔗 Copy
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleEditTemplate(tpl)}
                                style={{ padding: '5px 11px', borderRadius: 8, background: '#004b93', border: 'none', color: '#ffffff', fontWeight: 700, fontSize: 11.5, cursor: 'pointer' }}
                              >
                                Edit / Code
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDuplicate(tpl.id)}
                                title="Duplicate Template"
                                style={{ padding: '5px 8px', borderRadius: 8, background: '#f8fafc', border: '1px solid #cbd5e1', color: '#475569', fontSize: 11.5, cursor: 'pointer' }}
                              >
                                📋
                              </button>

                              {isPub ? (
                                <button
                                  type="button"
                                  onClick={() => handleUnpublish(tpl.id)}
                                  title="Unpublish Promotion"
                                  style={{ padding: '5px 8px', borderRadius: 8, background: '#fee2e2', border: '1px solid #fca5a5', color: '#dc2626', fontSize: 11.5, cursor: 'pointer' }}
                                >
                                  ⏸
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleArchive(tpl.id)}
                                  title="Archive Promotion"
                                  style={{ padding: '5px 8px', borderRadius: 8, background: '#f1f5f9', border: '1px solid #e2e8f0', color: '#64748b', fontSize: 11.5, cursor: 'pointer' }}
                                >
                                  🗄️
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          2. BUILDER / CODE EDITOR VIEW
      ───────────────────────────────────────────────────────────── */}
      {viewMode === 'builder' && (
        <motion.div initial={{ opacity: 0, scale: 0.99 }} animate={{ opacity: 1, scale: 1 }}>
          {/* Top Builder Navigation */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 18, background: '#ffffff', padding: '14px 20px', borderRadius: 18, border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  fetchTemplates();
                }}
                style={{ background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 10, padding: '7px 12px', fontSize: 13, fontWeight: 700, color: '#334155', cursor: 'pointer' }}
              >
                ← Back to Templates
              </button>
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                  {templateName || 'Untitled Promotional Template'}
                </div>
                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                  {editingId ? 'Editing Template Draft' : 'New Template Setup'}
                </div>
              </div>
            </div>

            {/* Quick Starter Templates Selector & AI Prompt Architect */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setShowAiModal(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 15px',
                  borderRadius: 10,
                  background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: 12.5,
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(124, 58, 237, 0.35)',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>✨</span>
                <span>AI Prompt Architect</span>
              </button>

              <select
                onChange={(e) => {
                  const s = STARTER_TEMPLATES.find(t => t.name === e.target.value);
                  if (s) handleApplyStarter(s);
                }}
                defaultValue=""
                style={{ padding: '7px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 12.5, background: '#f8fafc', fontWeight: 600, color: '#334155' }}
              >
                <option value="" disabled>Load Starter Preset...</option>
                {STARTER_TEMPLATES.map(s => (
                  <option key={s.name} value={s.name}>{s.name}</option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowPreviewDrawer(!showPreviewDrawer)}
                style={{ padding: '7px 14px', borderRadius: 10, background: showPreviewDrawer ? '#e0f2fe' : '#f8fafc', border: '1px solid #cbd5e1', color: showPreviewDrawer ? '#0284c7' : '#334155', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}
              >
                👁️ {showPreviewDrawer ? 'Hide Live Preview' : 'Show Live Preview'}
              </button>

              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={saving || publishing}
                style={{ padding: '7px 16px', borderRadius: 10, background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#0f172a', fontWeight: 800, fontSize: 12.5, cursor: 'pointer' }}
              >
                {saving ? 'Saving Draft...' : 'Save Draft'}
              </button>

              <button
                type="button"
                onClick={handlePublish}
                disabled={saving || publishing}
                style={{ padding: '7px 18px', borderRadius: 10, background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', border: 'none', color: '#ffffff', fontWeight: 800, fontSize: 13, cursor: 'pointer', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)' }}
              >
                {publishing ? 'Publishing...' : '🚀 Publish Promotion'}
              </button>
            </div>
          </div>

          {/* Details Config Grid */}
          <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 20, marginBottom: 18, boxShadow: '0 2px 6px rgba(15, 23, 42, 0.02)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
              {/* Template Name */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Template Internal Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Diwali Bulk Bonanza 2026"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none' }}
                />
              </div>

              {/* Promotion Title */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Public Promotion Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Grand Festive Dhamaka Cashback"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none' }}
                />
              </div>

              {/* Campaign Expiry */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Campaign Expiration Date & Time (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none' }}
                />
              </div>
            </div>

            {/* Description */}
            <div style={{ marginTop: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                Description / Internal Campaign Notes
              </label>
              <textarea
                placeholder="Details on wholesale slabs, truck corridor routes, and distributor targets..."
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none', resize: 'vertical' }}
              />
            </div>
          </div>

          {/* Main Work Area: Code Editor + Live Preview */}
          <div style={{ display: 'grid', gridTemplateColumns: showPreviewDrawer ? '1fr 1fr' : '1fr', gap: 18, alignItems: 'start' }}>
            {/* Left Column: Monaco Code Editor */}
            <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)' }}>
              {/* Code Tab Switcher */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#0f172a', padding: '10px 16px', borderBottom: '1px solid rgba(255, 255, 255, 0.1)' }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setActiveTab('html')}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 800,
                      border: 'none',
                      cursor: 'pointer',
                      background: activeTab === 'html' ? '#ff671f' : 'rgba(255, 255, 255, 0.08)',
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span>🟠</span>
                    <span>HTML</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('css')}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 800,
                      border: 'none',
                      cursor: 'pointer',
                      background: activeTab === 'css' ? '#0284c7' : 'rgba(255, 255, 255, 0.08)',
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span>🔵</span>
                    <span>CSS</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('javascript')}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 800,
                      border: 'none',
                      cursor: 'pointer',
                      background: activeTab === 'javascript' ? '#eab308' : 'rgba(255, 255, 255, 0.08)',
                      color: activeTab === 'javascript' ? '#0f172a' : '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span>🟡</span>
                    <span>JavaScript</span>
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setShowAiModal(true)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                      border: 'none',
                      color: '#fff',
                      padding: '5px 12px',
                      borderRadius: 6,
                      fontSize: 11.5,
                      cursor: 'pointer',
                      fontWeight: 700,
                      boxShadow: '0 2px 8px rgba(124, 58, 237, 0.4)'
                    }}
                  >
                    <span>✨</span>
                    <span>AI Generate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTheme(editorTheme === 'vs-dark' ? 'light' : 'vs-dark')}
                    style={{ background: 'rgba(255, 255, 255, 0.1)', border: 'none', color: '#fff', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer', fontWeight: 600 }}
                  >
                    {editorTheme === 'vs-dark' ? '☀️ Light' : '🌙 Dark'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewKey(Date.now())}
                    title="Refresh Preview"
                    style={{ background: 'rgba(255, 255, 255, 0.1)', border: 'none', color: '#fff', padding: '4px 10px', borderRadius: 6, fontSize: 11, cursor: 'pointer', fontWeight: 600 }}
                  >
                    🔄 Run
                  </button>
                </div>
              </div>

              {/* Monaco Editor Container */}
              <div style={{ height: 560 }}>
                {activeTab === 'html' && (
                  <Editor
                    height="100%"
                    language="html"
                    theme={editorTheme}
                    value={htmlContent}
                    onChange={(val) => setHtmlContent(val || '')}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 13,
                      lineNumbers: 'on',
                      wordWrap: 'on',
                      automaticLayout: true,
                      tabSize: 2
                    }}
                  />
                )}
                {activeTab === 'css' && (
                  <Editor
                    height="100%"
                    language="css"
                    theme={editorTheme}
                    value={cssContent}
                    onChange={(val) => setCssContent(val || '')}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 13,
                      lineNumbers: 'on',
                      wordWrap: 'on',
                      automaticLayout: true,
                      tabSize: 2
                    }}
                  />
                )}
                {activeTab === 'javascript' && (
                  <Editor
                    height="100%"
                    language="javascript"
                    theme={editorTheme}
                    value={jsContent}
                    onChange={(val) => setJsContent(val || '')}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 13,
                      lineNumbers: 'on',
                      wordWrap: 'on',
                      automaticLayout: true,
                      tabSize: 2
                    }}
                  />
                )}
              </div>
            </div>

            {/* Right Column: Sandboxed Live Preview */}
            {showPreviewDrawer && (
              <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)', display: 'flex', flexDirection: 'column' }}>
                {/* Viewport Controls Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>Viewport:</span>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('desktop')}
                      style={{ padding: '4px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: previewDevice === 'desktop' ? 800 : 600, border: 'none', background: previewDevice === 'desktop' ? '#004b93' : '#e2e8f0', color: previewDevice === 'desktop' ? '#fff' : '#475569', cursor: 'pointer' }}
                    >
                      🖥️ Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('tablet')}
                      style={{ padding: '4px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: previewDevice === 'tablet' ? 800 : 600, border: 'none', background: previewDevice === 'tablet' ? '#004b93' : '#e2e8f0', color: previewDevice === 'tablet' ? '#fff' : '#475569', cursor: 'pointer' }}
                    >
                      📱 Tablet (768px)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('mobile')}
                      style={{ padding: '4px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: previewDevice === 'mobile' ? 800 : 600, border: 'none', background: previewDevice === 'mobile' ? '#004b93' : '#e2e8f0', color: previewDevice === 'mobile' ? '#fff' : '#475569', cursor: 'pointer' }}
                    >
                      📲 Mobile (375px)
                    </button>
                  </div>

                  <div style={{ fontSize: 11, color: '#16a34a', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>🛡️</span>
                    <span>Sandboxed Preview</span>
                  </div>
                </div>

                {/* Preview Frame Wrapper */}
                <div style={{ height: 560, background: '#1e293b', overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: previewDevice === 'desktop' ? 0 : 20 }}>
                  <div
                    style={{
                      width: previewDevice === 'desktop' ? '100%' : previewDevice === 'tablet' ? 768 : 375,
                      height: '100%',
                      background: '#fff',
                      borderRadius: previewDevice === 'desktop' ? 0 : 16,
                      boxShadow: previewDevice === 'desktop' ? 'none' : '0 25px 50px -12px rgba(0,0,0,0.5)',
                      overflow: 'hidden',
                      transition: 'width 0.3s ease'
                    }}
                  >
                    <iframe
                      key={previewKey}
                      title="Promotional Template Sandboxed Preview"
                      sandbox="allow-scripts"
                      srcDoc={previewSrcDoc}
                      style={{ width: '100%', height: '100%', border: 'none' }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          3. PUBLISHED SUCCESS MODAL
      ───────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {publishedModalData && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(10, 29, 83, 0.65)',
              backdropFilter: 'blur(10px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20
            }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              style={{
                background: '#ffffff',
                borderRadius: 24,
                width: '100%',
                maxWidth: 540,
                padding: 32,
                boxShadow: '0 30px 60px rgba(0, 0, 0, 0.25)',
                border: '1.5px solid rgba(16, 185, 129, 0.4)',
                textAlign: 'center'
              }}
            >
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(16, 185, 129, 0.12)', border: '2px solid #10b981', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, margin: '0 auto 18px' }}>
                ✓
              </div>

              <h2 style={{ fontSize: 22, fontWeight: 900, color: '#0f172a', marginBottom: 8 }}>
                Promotion Published Successfully!
              </h2>

              <p style={{ fontSize: 14, color: '#64748b', marginBottom: 20 }}>
                <strong>{publishedModalData.template_name}</strong> is now live and ready to be distributed to regional wholesale retailers.
              </p>

              {/* Public URL Box */}
              <div style={{ background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: 14, padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 24 }}>
                <code style={{ fontSize: 13, color: '#004b93', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {publishedModalData.public_url}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyLink(publishedModalData.slug)}
                  style={{ padding: '6px 14px', borderRadius: 8, background: '#004b93', color: '#ffffff', border: 'none', fontWeight: 800, fontSize: 12, cursor: 'pointer', flexShrink: 0 }}
                >
                  Copy Link
                </button>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <a
                  href={publishedModalData.relative_url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '12px 18px', borderRadius: 12, background: '#f1f5f9', color: '#0f172a', fontWeight: 800, textDecoration: 'none', fontSize: 13.5, border: '1px solid #cbd5e1' }}
                >
                  <span>👁️ Open Promotion</span>
                  <span>↗</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    const promoData = publishedModalData;
                    setPublishedModalData(null);
                    if (onNavigateToNotifications) {
                      onNavigateToNotifications({
                        actionLink: promoData.public_url,
                        title: `🎉 ${promoData.title}`
                      });
                    }
                  }}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '12px 18px', borderRadius: 12, background: 'linear-gradient(135deg, #004b93, #0a1d53)', color: '#ffffff', fontWeight: 800, border: 'none', fontSize: 13.5, cursor: 'pointer', boxShadow: '0 4px 14px rgba(0, 75, 147, 0.3)' }}
                >
                  <span>🔔 Create Notification</span>
                  <span>→</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: 10, marginTop: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    setPublishedModalData(null);
                    setViewMode('list');
                    fetchTemplates();
                  }}
                  style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 10, color: '#0f172a', fontSize: 13, fontWeight: 700, padding: '9px 16px', cursor: 'pointer' }}
                >
                  View in Templates List
                </button>
                <button
                  type="button"
                  onClick={() => setPublishedModalData(null)}
                  style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: '9px 12px' }}
                >
                  Continue Editing
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* AI Template Architect Modal */}
        {showAiModal && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              background: 'rgba(15, 23, 42, 0.75)',
              backdropFilter: 'blur(10px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20
            }}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              style={{
                background: '#ffffff',
                borderRadius: 24,
                width: '100%',
                maxWidth: 620,
                padding: '30px 28px',
                boxShadow: '0 30px 60px rgba(0, 0, 0, 0.3)',
                border: '1.5px solid rgba(124, 58, 237, 0.35)',
                position: 'relative'
              }}
            >
              {/* Modal Header */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 46, height: 46, borderRadius: 14, background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, color: '#fff', boxShadow: '0 8px 18px rgba(124, 58, 237, 0.3)' }}>
                    ✨
                  </div>
                  <div>
                    <h2 style={{ fontSize: 19, fontWeight: 900, color: '#0f172a', margin: 0 }}>
                      AI Promotional Template Architect
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
                      Describe your campaign in plain English — AI will code the HTML, CSS & JS for you.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !aiLoading && setShowAiModal(false)}
                  disabled={aiLoading}
                  style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', cursor: 'pointer', fontSize: 15 }}
                >
                  ✕
                </button>
              </div>

              {/* Prompt Textarea */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Your Promotion Prompt
                </label>
                <textarea
                  autoFocus
                  rows={4}
                  disabled={aiLoading}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g., Grand Diwali Dhamaka offer with 40% discount on Pepsi and 7UP crates, animated fireworks, countdown timer, and claim coupon code button..."
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 14,
                    border: '1.5px solid #cbd5e1',
                    fontSize: 13.5,
                    fontFamily: 'inherit',
                    lineHeight: 1.5,
                    outline: 'none',
                    resize: 'vertical',
                    background: '#f8fafc',
                    boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)'
                  }}
                />
              </div>

              {/* Quick Inspiration Chips */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: '#64748b', marginBottom: 8, letterSpacing: '0.05em' }}>
                  Quick Inspiration Ideas (Click to Try):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {[
                    { label: '🪔 Diwali 40% Off + Fireworks', prompt: 'Grand Diwali Festive Dhamaka offer with 40% discount on wholesale Pepsi crates, interactive fireworks burst animation, live countdown timer, and claim token modal.' },
                    { label: '🎨 Holi Blast BOGO', prompt: 'Holi Color Carnival with vibrant splashing colors, Buy 5 crates of Mirinda or 7UP get 1 Free, and instant wholesale cashback.' },
                    { label: '❄️ Summer Chill & Ice', prompt: 'Summer Ice Rush campaign with cool cyan gradient, icy refresh effects, 25% off on Sting and Mountain Dew crates, and fast 4-hour corridor dispatch.' },
                    { label: '⚡ 24H Flash Clearance', prompt: 'Urgent 24-hour flash warehouse clearance with flat ₹60 cashback per carton and high-velocity countdown timer.' },
                    { label: '🌧️ Monsoon Rush Deals', prompt: 'Monsoon bulk refreshment discounts for Slice mango and Aquafina crates across Bihar delivery depots.' }
                  ].map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={aiLoading}
                      onClick={() => setAiPrompt(chip.prompt)}
                      style={{
                        padding: '5px 11px',
                        borderRadius: 20,
                        background: 'rgba(124, 58, 237, 0.08)',
                        border: '1px solid rgba(124, 58, 237, 0.25)',
                        color: '#6d28d9',
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Feature Options */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, padding: '12px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0', marginBottom: 20 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={includeTimer}
                    onChange={(e) => setIncludeTimer(e.target.checked)}
                    disabled={aiLoading}
                  />
                  <span>⏱️ Include Countdown Timer</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={includeClaimModal}
                    onChange={(e) => setIncludeClaimModal(e.target.checked)}
                    disabled={aiLoading}
                  />
                  <span>🎁 Include Coupon Claim Modal</span>
                </label>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowAiModal(false)}
                  disabled={aiLoading}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 12,
                    background: '#f1f5f9',
                    border: '1px solid #cbd5e1',
                    color: '#475569',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => handleAIGenerate()}
                  disabled={aiLoading || !aiPrompt.trim()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 22px',
                    borderRadius: 12,
                    background: aiLoading || !aiPrompt.trim()
                      ? '#94a3b8'
                      : 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: 13.5,
                    fontWeight: 800,
                    cursor: aiLoading || !aiPrompt.trim() ? 'not-allowed' : 'pointer',
                    boxShadow: aiLoading || !aiPrompt.trim() ? 'none' : '0 6px 18px rgba(124, 58, 237, 0.4)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {aiLoading ? (
                    <>
                      <div style={{ width: 16, height: 16, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#ffffff', animation: 'spin 0.8s linear infinite' }} />
                      <span>Generating Code with AI...</span>
                    </>
                  ) : (
                    <>
                      <span>✨</span>
                      <span>Generate Code & Preview</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
