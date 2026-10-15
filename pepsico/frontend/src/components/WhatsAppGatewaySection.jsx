import React, { useState, useEffect, useCallback } from 'react';

const rawBase = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE || '').trim();
const API_BASE = rawBase
  ? rawBase.replace(/\/$/, '')
  : (typeof window !== 'undefined' && window.location
      ? `${window.location.protocol}//${window.location.hostname}:5001`
      : 'http://localhost:5001');

export default function WhatsAppGatewaySection({ displayPhone = '', showToast = () => {} }) {
  const [activeSubTab, setActiveSubTab] = useState('overview'); // overview, configure, logs, test, templates
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [testingSend, setTestingSend] = useState(false);

  // Gateway Settings State
  const [settings, setSettings] = useState({
    business_account_id: '',
    phone_number_id: '',
    access_token: '',
    access_token_masked: '',
    has_token: false,
    webhook_verify_token: 'ashirwad_pepsico_verify_token_2026',
    status: 'coming_soon',
    enabled: false,
    sender_name: 'Ashirwad Enterprises',
    support_phone: '+91 6204938006',
    templates: {
      order_confirmation: 'order_confirmation_v1',
      dispatch_alert: 'dispatch_alert_v1',
      delivery_update: 'delivery_update_v1',
      otp: 'otp_verification_v1'
    }
  });

  const [showTokenInput, setShowTokenInput] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);

  // Logs & Stats State
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({
    totalSent: 0,
    delivered: 0,
    failed: 0,
    orderConfirmations: 0,
    dispatchAlerts: 0,
    otps: 0
  });
  const [logsFilter, setLogsFilter] = useState({ type: '', status: '' });
  const [selectedMessage, setSelectedMessage] = useState(null);

  // Test Sender State
  const [testForm, setTestForm] = useState({
    phone: displayPhone || '916204938006',
    type: 'order_confirmation',
    customMessage: ''
  });
  const [testResult, setTestResult] = useState(null);

  // Fetch Settings
  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/api/whatsapp/settings`);
      if (res.ok) {
        const data = await res.json();
        setSettings(prev => ({
          ...prev,
          ...data,
          access_token: '' // don't overwrite with blank
        }));
      }
    } catch (err) {
      console.error('Failed to fetch WhatsApp settings:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch Logs
  const fetchLogs = useCallback(async () => {
    try {
      let url = `${API_BASE}/api/whatsapp/logs?limit=50`;
      if (logsFilter.type) url += `&message_type=${logsFilter.type}`;
      if (logsFilter.status) url += `&status=${logsFilter.status}`;

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        if (data.stats) setStats(data.stats);
      }
    } catch (err) {
      console.error('Failed to fetch WhatsApp logs:', err);
    }
  }, [logsFilter]);

  useEffect(() => {
    fetchSettings();
    fetchLogs();
  }, [fetchSettings, fetchLogs]);

  // Handle Save Settings
  const handleSaveSettings = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setVerifyResult(null);

    try {
      const payload = {
        business_account_id: settings.business_account_id,
        phone_number_id: settings.phone_number_id,
        webhook_verify_token: settings.webhook_verify_token,
        status: settings.status,
        enabled: settings.enabled,
        sender_name: settings.sender_name,
        support_phone: settings.support_phone,
        templates: settings.templates
      };

      if (settings.access_token && settings.access_token.trim()) {
        payload.access_token = settings.access_token.trim();
      }

      const res = await fetch(`${API_BASE}/api/whatsapp/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const data = await res.json();
        showToast('WhatsApp Gateway settings saved successfully!');
        setSettings(prev => ({
          ...prev,
          ...data.settings,
          access_token: ''
        }));
        setShowTokenInput(false);
      } else {
        showToast('Failed to save settings');
      }
    } catch (err) {
      showToast('Error saving settings: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  // Handle Verify Connection with Meta Graph API
  const handleVerifyConnection = async () => {
    setVerifying(true);
    setVerifyResult(null);

    try {
      const payload = {
        phone_number_id: settings.phone_number_id,
        access_token: settings.access_token || undefined
      };

      const res = await fetch(`${API_BASE}/api/whatsapp/verify-connection`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      setVerifyResult(data);

      if (data.success) {
        showToast('Connection verified successfully with Meta!');
      } else {
        showToast(data.error || 'Connection check failed');
      }
    } catch (err) {
      setVerifyResult({
        success: false,
        error: 'Network error connecting to verification endpoint: ' + err.message
      });
    } finally {
      setVerifying(false);
    }
  };

  // Handle Send Test Message
  const handleSendTest = async (e) => {
    if (e) e.preventDefault();
    if (!testForm.phone) {
      showToast('Please enter a valid recipient phone number');
      return;
    }

    setTestingSend(true);
    setTestResult(null);

    try {
      let messageToSend = testForm.customMessage;
      if (!messageToSend) {
        if (testForm.type === 'order_confirmation') {
          messageToSend = `Order Confirmed ✅\n\nOrder ID: AE-2026-000123\nCustomer: Ashirwad Kumar\n\nProducts:\n• Lays Classic — 10 cases\n• Kurkure Masala — 5 cases\n\nSubtotal: ₹14,500.00\nDiscount: ₹500.00\nGST: ₹2,520.00\nDelivery: ₹0.00\nTotal Paid: ₹16,520.00\n\nPayment: Paid\nOrder Status: Confirmed\n\nThank you for ordering from Ashirwad Enterprises.`;
        } else if (testForm.type === 'dispatch_alert') {
          messageToSend = `🚚 *Dispatch Alert — Ashirwad Enterprises*\n\nYour order *AE-2026-000123* has been dispatched from our regional warehouse hub!\n\n*Delivery Partner:* Verified Fleet Driver (📞 +91 6204938006)\n*Status:* Dispatched & In Transit\n\nThank you for partnering with Ashirwad Enterprises.`;
        } else if (testForm.type === 'otp') {
          messageToSend = `🔐 *Ashirwad Enterprises Verification Code*\n\nYour secure OTP for login is: *839201*\n\nValid for 10 minutes. Never share this code.`;
        } else {
          messageToSend = `👋 *Ashirwad Enterprises WhatsApp Gateway Test*\n\nLive integration test successful! Gateway is operating at full capacity.`;
        }
      }

      const res = await fetch(`${API_BASE}/api/whatsapp/send-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: testForm.phone,
          message: messageToSend
        })
      });

      const data = await res.json();
      setTestResult(data);

      if (data.success) {
        showToast('Test WhatsApp message dispatched successfully!');
        fetchLogs();
      } else {
        showToast(data.error || 'Failed to dispatch test message');
      }
    } catch (err) {
      setTestResult({ success: false, error: err.message });
      showToast('Error sending message: ' + err.message);
    } finally {
      setTestingSend(false);
    }
  };

  // Retry Failed Message
  const handleRetry = async (id) => {
    try {
      showToast('Retrying dispatch...');
      const res = await fetch(`${API_BASE}/api/whatsapp/retry/${id}`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        showToast('Message resent successfully!');
        fetchLogs();
      } else {
        showToast('Retry failed: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      showToast('Retry error: ' + err.message);
    }
  };

  const statusBadge = () => {
    if (settings.status === 'active' && settings.enabled) {
      return (
        <span style={{ background: '#dcfce7', color: '#15803d', fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 20, display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #86efac' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 6px #22c55e' }}></span>
          GATEWAY ACTIVE
        </span>
      );
    }
    if (settings.status === 'coming_soon') {
      return (
        <span style={{ background: '#fef3c7', color: '#92400e', fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 20, display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #fde68a' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#f59e0b' }}></span>
          COMING SOON / SANDBOX
        </span>
      );
    }
    return (
      <span style={{ background: '#fee2e2', color: '#b91c1c', fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 20, display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #fca5a5' }}>
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#ef4444' }}></span>
        INACTIVE
      </span>
    );
  };

  return (
    <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}>
      {/* Top Banner Header */}
      <div style={{ background: 'linear-gradient(135deg, #075E54 0%, #128C7E 50%, #25D366 100%)', padding: '24px 28px', color: '#ffffff' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <div style={{ width: 34, height: 34, borderRadius: 10, background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#25D366', fontSize: 20, fontWeight: 900, boxShadow: '0 2px 8px rgba(0,0,0,0.15)' }}>
                📱
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 800, margin: 0, color: '#ffffff' }}>WhatsApp Business Gateway</h2>
            </div>
            <p style={{ fontSize: 13.5, color: '#e0f2fe', margin: '4px 0 0', maxWidth: 620, lineHeight: 1.4 }}>
              Automated dispatch alerts, OTPs and order notifications directly on WhatsApp via official Meta Business Cloud API.
            </p>
          </div>
          <div>{statusBadge()}</div>
        </div>

        {/* Quick Feature Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 20, paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.2)' }}>
          {[
            { title: 'WhatsApp OTP', desc: 'Instant login verification' },
            { title: 'Order Confirmation', desc: 'Itemized bill receipts' },
            { title: 'Dispatch Alerts', desc: 'Real-time driver updates' },
            { title: 'Delivery Updates', desc: 'Secure delivery slips' },
            { title: 'Payment Alerts', desc: 'Instant ledger receipts' },
            { title: 'Notification Log', desc: 'Full audit delivery trail' }
          ].map((f, i) => (
            <div key={i} style={{ background: 'rgba(255, 255, 255, 0.12)', backdropFilter: 'blur(4px)', padding: '8px 12px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: '#86efac', fontSize: 13, fontWeight: 900 }}>✓</span>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#ffffff' }}>{f.title}</div>
                <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.8)' }}>{f.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', padding: '0 20px', gap: 6, overflowX: 'auto' }}>
        {[
          { id: 'overview', label: '📊 Gateway Overview & Status' },
          { id: 'configure', label: '⚙️ Configure Meta API' },
          { id: 'logs', label: `📋 Notification History (${stats.totalSent})` },
          { id: 'test', label: '🧪 Test Live Dispatch' },
          { id: 'templates', label: '📜 Meta Templates' }
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setActiveSubTab(t.id)}
            style={{
              padding: '13px 16px',
              fontSize: 13,
              fontWeight: activeSubTab === t.id ? 800 : 600,
              color: activeSubTab === t.id ? '#0f172a' : '#64748b',
              border: 'none',
              borderBottom: activeSubTab === t.id ? '3px solid #10b981' : '3px solid transparent',
              background: 'transparent',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease'
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div style={{ padding: 24 }}>
        {/* 1. OVERVIEW TAB */}
        {activeSubTab === 'overview' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
              <div style={{ padding: 18, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Total Notifications</div>
                <div style={{ fontSize: 26, fontWeight: 900, color: '#0f172a', margin: '4px 0' }}>{stats.totalSent}</div>
                <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>100% Audit Logged</div>
              </div>
              <div style={{ padding: 18, borderRadius: 12, background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                <div style={{ fontSize: 12, color: '#166534', fontWeight: 600 }}>Successfully Delivered</div>
                <div style={{ fontSize: 26, fontWeight: 900, color: '#15803d', margin: '4px 0' }}>{stats.delivered}</div>
                <div style={{ fontSize: 11, color: '#16a34a', fontWeight: 600 }}>
                  {stats.totalSent > 0 ? `${Math.round((stats.delivered / stats.totalSent) * 100)}% Delivery Rate` : 'Ready for traffic'}
                </div>
              </div>
              <div style={{ padding: 18, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Order Confirmations</div>
                <div style={{ fontSize: 26, fontWeight: 900, color: '#0f172a', margin: '4px 0' }}>{stats.orderConfirmations}</div>
                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Auto-dispatched on checkout</div>
              </div>
              <div style={{ padding: 18, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Dispatch Alerts</div>
                <div style={{ fontSize: 26, fontWeight: 900, color: '#0f172a', margin: '4px 0' }}>{stats.dispatchAlerts}</div>
                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Warehouse transit notifications</div>
              </div>
            </div>

            {/* Architecture Overview Card */}
            <div style={{ padding: 20, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 24 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>🔒 Production Architecture Security</h3>
              <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.5, margin: 0 }}>
                All WhatsApp API credentials, access tokens, and webhook verify secrets are stored and executed exclusively on the <strong>Node.js backend</strong>. The browser/React frontend never communicates with Meta Graph API directly, protecting your business credentials and providing an immutable audit trail for every automated message.
              </p>
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button
                onClick={() => setActiveSubTab('configure')}
                style={{ background: '#10b981', color: '#ffffff', border: 'none', padding: '10px 22px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
              >
                ⚙️ Configure WhatsApp Gateway
              </button>
              <button
                onClick={() => setActiveSubTab('test')}
                style={{ background: '#1e293b', color: '#ffffff', border: 'none', padding: '10px 20px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
              >
                🧪 Send Live Test Ping
              </button>
              <button
                onClick={() => setActiveSubTab('logs')}
                style={{ background: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', padding: '10px 20px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              >
                📋 View Audit History
              </button>
            </div>
          </div>
        )}

        {/* 2. CONFIGURE TAB */}
        {activeSubTab === 'configure' && (
          <form onSubmit={handleSaveSettings}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  WhatsApp Phone Number ID <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 104829384918234"
                  value={settings.phone_number_id || ''}
                  onChange={e => setSettings(s => ({ ...s, phone_number_id: e.target.value }))}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13.5, boxSizing: 'border-box' }}
                />
                <span style={{ fontSize: 11, color: '#64748b' }}>Found in Meta App Dashboard → WhatsApp → API Setup</span>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  WhatsApp Business Account ID (WABA ID)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 109283746519283"
                  value={settings.business_account_id || ''}
                  onChange={e => setSettings(s => ({ ...s, business_account_id: e.target.value }))}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13.5, boxSizing: 'border-box' }}
                />
                <span style={{ fontSize: 11, color: '#64748b' }}>Your Meta WhatsApp Business Account Identifier</span>
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                    Meta Graph API Access Token (Permanent System User Token)
                  </label>
                  {settings.has_token && !showTokenInput && (
                    <button
                      type="button"
                      onClick={() => setShowTokenInput(true)}
                      style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                    >
                      ✏️ Update Token
                    </button>
                  )}
                </div>

                {settings.has_token && !showTokenInput ? (
                  <div style={{ padding: '10px 14px', borderRadius: 8, background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', fontSize: 13, fontFamily: 'monospace' }}>
                    {settings.access_token_masked || '••••••••••••••••••••••••••••••••'} (Token securely stored on backend)
                  </div>
                ) : (
                  <input
                    type="password"
                    placeholder="Paste Meta Permanent Token (starts with EAAG...)"
                    value={settings.access_token || ''}
                    onChange={e => setSettings(s => ({ ...s, access_token: e.target.value }))}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13.5, boxSizing: 'border-box' }}
                  />
                )}
                <span style={{ fontSize: 11, color: '#64748b' }}>Generate under Meta Business Manager → System Users → Generate Token with `whatsapp_business_messaging`</span>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Gateway Operation Status
                </label>
                <select
                  value={settings.status || 'coming_soon'}
                  onChange={e => setSettings(s => ({ ...s, status: e.target.value }))}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13.5, background: '#ffffff', boxSizing: 'border-box' }}
                >
                  <option value="active">Active (Production Live Dispatches)</option>
                  <option value="coming_soon">Coming Soon / Sandbox Simulation</option>
                  <option value="inactive">Inactive (Disabled)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Sender Display Name
                </label>
                <input
                  type="text"
                  value={settings.sender_name || ''}
                  onChange={e => setSettings(s => ({ ...s, sender_name: e.target.value }))}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13.5, boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: 10, padding: 14, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                <input
                  type="checkbox"
                  id="wa_enable"
                  checked={Boolean(settings.enabled)}
                  onChange={e => setSettings(s => ({ ...s, enabled: e.target.checked }))}
                  style={{ width: 18, height: 18, cursor: 'pointer' }}
                />
                <label htmlFor="wa_enable" style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', cursor: 'pointer' }}>
                  Enable automatic outbound WhatsApp notifications for orders, dispatch alerts, and OTPs
                </label>
              </div>
            </div>

            {/* Verification Result Feedback */}
            {verifyResult && (
              <div style={{ marginBottom: 20, padding: 16, borderRadius: 10, background: verifyResult.success ? '#f0fdf4' : '#fef2f2', border: `1px solid ${verifyResult.success ? '#bbf7d0' : '#fee2e2'}` }}>
                {verifyResult.success ? (
                  <div>
                    <div style={{ color: '#166534', fontWeight: 800, fontSize: 14, marginBottom: 4 }}>
                      ✅ Meta Connection Successful!
                    </div>
                    <div style={{ fontSize: 12.5, color: '#166534' }}>
                      Verified Business: <strong>{verifyResult.verifiedName}</strong> | Phone Number: <strong>{verifyResult.displayPhoneNumber}</strong> | Quality Rating: <strong>{verifyResult.qualityRating}</strong>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ color: '#991b1b', fontWeight: 800, fontSize: 14, marginBottom: 4 }}>
                      ❌ Verification Failed
                    </div>
                    <div style={{ fontSize: 12.5, color: '#991b1b' }}>{verifyResult.error}</div>
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <button
                type="submit"
                disabled={saving}
                style={{ background: '#10b981', color: '#ffffff', border: 'none', padding: '11px 26px', borderRadius: 8, fontSize: 13.5, fontWeight: 800, cursor: 'pointer' }}
              >
                {saving ? 'Saving Settings...' : 'Save & Activate Configuration'}
              </button>

              <button
                type="button"
                onClick={handleVerifyConnection}
                disabled={verifying}
                style={{ background: '#1e293b', color: '#ffffff', border: 'none', padding: '11px 22px', borderRadius: 8, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}
              >
                {verifying ? 'Verifying with Meta...' : '🔍 Verify Meta Connection'}
              </button>
            </div>
          </form>
        )}

        {/* 3. LOGS TAB */}
        {activeSubTab === 'logs' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <select
                  value={logsFilter.type}
                  onChange={e => setLogsFilter(f => ({ ...f, type: e.target.value }))}
                  style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, background: '#ffffff' }}
                >
                  <option value="">All Message Types</option>
                  <option value="order_confirmation">Order Confirmation</option>
                  <option value="dispatch_alert">Dispatch Alert</option>
                  <option value="delivery_update">Delivery Update</option>
                  <option value="otp">OTP Authentication</option>
                  <option value="test">Test Message</option>
                </select>

                <select
                  value={logsFilter.status}
                  onChange={e => setLogsFilter(f => ({ ...f, status: e.target.value }))}
                  style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, background: '#ffffff' }}
                >
                  <option value="">All Statuses</option>
                  <option value="delivered">Delivered</option>
                  <option value="simulated">Simulated / Sandbox</option>
                  <option value="sent">Sent</option>
                  <option value="failed">Failed</option>
                </select>
              </div>

              <button
                onClick={fetchLogs}
                style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '8px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
              >
                🔄 Refresh Logs
              </button>
            </div>

            {logs.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>
                <div style={{ fontSize: 24, marginBottom: 8 }}>📭</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>No notification logs recorded yet</div>
                <div style={{ fontSize: 12.5, marginTop: 4 }}>Automated messages will appear here once orders or OTPs are dispatched.</div>
              </div>
            ) : (
              <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 10 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12.5 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700 }}>
                      <th style={{ padding: '12px 14px' }}>Time</th>
                      <th style={{ padding: '12px 14px' }}>Recipient</th>
                      <th style={{ padding: '12px 14px' }}>Type</th>
                      <th style={{ padding: '12px 14px' }}>Order ID</th>
                      <th style={{ padding: '12px 14px' }}>Status</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map(log => {
                      const isDelivered = log.status === 'delivered' || log.status === 'simulated';
                      const isFailed = log.status === 'failed';

                      return (
                        <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '12px 14px', color: '#64748b' }}>
                            {new Date(log.sent_at || log.created_at).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td style={{ padding: '12px 14px', fontWeight: 600, color: '#0f172a' }}>
                            {log.phone_number}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <span style={{ background: '#f1f5f9', color: '#334155', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                              {log.message_type?.replace(/_/g, ' ').toUpperCase()}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: '#64748b' }}>
                            {log.order_id ? `#${String(log.order_id).slice(0, 8)}` : '—'}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <span style={{
                              background: isDelivered ? '#dcfce7' : (isFailed ? '#fee2e2' : '#fef3c7'),
                              color: isDelivered ? '#15803d' : (isFailed ? '#b91c1c' : '#92400e'),
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 800
                            }}>
                              {log.status?.toUpperCase()}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                            <button
                              onClick={() => setSelectedMessage(log)}
                              style={{ background: '#f1f5f9', border: 'none', padding: '5px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', marginRight: 6 }}
                            >
                              View
                            </button>
                            {isFailed && (
                              <button
                                onClick={() => handleRetry(log.id)}
                                style={{ background: '#ef4444', color: '#ffffff', border: 'none', padding: '5px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                              >
                                Retry
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 4. TEST SENDER TAB */}
        {activeSubTab === 'test' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 24 }}>
            <form onSubmit={handleSendTest} style={{ background: '#f8fafc', padding: 20, borderRadius: 12, border: '1px solid #cbd5e1' }}>
              <h3 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>🧪 Live WhatsApp Ping Tester</h3>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                  Recipient Mobile Number (10 digits or with +91)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 916204938006"
                  value={testForm.phone}
                  onChange={e => setTestForm(f => ({ ...f, phone: e.target.value }))}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                  Sample Scenario / Message Preset
                </label>
                <select
                  value={testForm.type}
                  onChange={e => setTestForm(f => ({ ...f, type: e.target.value, customMessage: '' }))}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', boxSizing: 'border-box' }}
                >
                  <option value="order_confirmation">Order Confirmation Receipt</option>
                  <option value="dispatch_alert">Warehouse Dispatch Alert</option>
                  <option value="otp">Login & Verification OTP</option>
                  <option value="custom">Custom Text Payload</option>
                </select>
              </div>

              {testForm.type === 'custom' && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                    Custom Message Text
                  </label>
                  <textarea
                    rows={4}
                    value={testForm.customMessage}
                    onChange={e => setTestForm(f => ({ ...f, customMessage: e.target.value }))}
                    placeholder="Enter message text..."
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 13 }}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={testingSend}
                style={{ background: '#10b981', color: '#ffffff', border: 'none', padding: '10px 22px', borderRadius: 8, fontWeight: 700, fontSize: 13.5, cursor: 'pointer', width: '100%' }}
              >
                {testingSend ? 'Dispatched Ping...' : '🚀 Send WhatsApp Notification'}
              </button>

              {testResult && (
                <div style={{ marginTop: 16, padding: 12, borderRadius: 8, background: testResult.success ? '#f0fdf4' : '#fef2f2', border: `1px solid ${testResult.success ? '#bbf7d0' : '#fee2e2'}`, fontSize: 12 }}>
                  <strong>{testResult.success ? '✅ Dispatch Result:' : '❌ Dispatch Error:'}</strong> {testResult.status || testResult.error}
                  {testResult.messageId && <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Provider Message ID: {testResult.messageId}</div>}
                </div>
              )}
            </form>

            {/* Live Message Simulator Preview */}
            <div style={{ background: '#e5ddd5', borderRadius: 14, padding: 16, border: '1px solid #cbd5e1', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 320 }}>
              <div style={{ background: '#075e54', padding: '10px 14px', borderRadius: '10px 10px 0 0', color: '#ffffff', display: 'flex', alignItems: 'center', gap: 10, margin: '-16px -16px 14px -16px' }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#25d366', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>
                  🏢
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>Ashirwad Enterprises</div>
                  <div style={{ fontSize: 10, opacity: 0.8 }}>Official WhatsApp Business Account</div>
                </div>
              </div>

              <div style={{ background: '#ffffff', padding: '12px 14px', borderRadius: '0 12px 12px 12px', boxShadow: '0 1px 3px rgba(0,0,0,0.12)', fontSize: 12.5, lineHeight: 1.5, color: '#111827', whiteSpace: 'pre-wrap', position: 'relative' }}>
                {testForm.type === 'order_confirmation' && (
                  <>
                    <strong>Order Confirmed ✅</strong><br /><br />
                    Order ID: AE-2026-000123<br />
                    Customer: Ashirwad Kumar<br /><br />
                    Products:<br />
                    • Lays Classic — 10 cases<br />
                    • Kurkure Masala — 5 cases<br /><br />
                    Subtotal: ₹14,500.00<br />
                    Discount: ₹500.00<br />
                    GST: ₹2,520.00<br />
                    Delivery: ₹0.00<br />
                    Total Paid: ₹16,520.00<br /><br />
                    Payment: Paid<br />
                    Order Status: Confirmed<br /><br />
                    Thank you for ordering from Ashirwad Enterprises.
                  </>
                )}
                {testForm.type === 'dispatch_alert' && (
                  <>
                    🚚 <strong>Dispatch Alert — Ashirwad Enterprises</strong><br /><br />
                    Your order <strong>AE-2026-000123</strong> has been dispatched from our regional warehouse hub!<br /><br />
                    <strong>Delivery Partner:</strong> Verified Fleet Driver (📞 +91 6204938006)<br />
                    <strong>Status:</strong> Dispatched & In Transit<br /><br />
                    Thank you for partnering with Ashirwad Enterprises.
                  </>
                )}
                {testForm.type === 'otp' && (
                  <>
                    🔐 <strong>Ashirwad Enterprises Verification Code</strong><br /><br />
                    Your secure OTP for login is: <strong>839201</strong><br /><br />
                    Valid for 10 minutes. Never share this code.
                  </>
                )}
                {testForm.type === 'custom' && (testForm.customMessage || 'Preview text will appear here...')}

                <div style={{ textAlign: 'right', fontSize: 10, color: '#64748b', marginTop: 6 }}>
                  {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ✓✓
                </div>
              </div>

              <div style={{ textAlign: 'center', fontSize: 10.5, color: '#64748b', marginTop: 12 }}>
                🔒 End-to-end encrypted • Verified Meta Business Platform
              </div>
            </div>
          </div>
        )}

        {/* 5. TEMPLATES GUIDE TAB */}
        {activeSubTab === 'templates' && (
          <div>
            <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
              Meta Approved Message Templates
            </h3>
            <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 20px' }}>
              Under Meta WhatsApp Business Policy, business-initiated automated notifications require pre-approved message templates. The Ashirwad Enterprises gateway supports the following official templates:
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              {[
                {
                  name: 'order_confirmation_v1',
                  category: 'TRANSACTIONAL (Order Receipt)',
                  variables: '{{order_id}}, {{customer_name}}, {{items_list}}, {{total_paid}}, {{payment_status}}',
                  trigger: 'Triggered automatically after successful Razorpay checkout or COD confirmation'
                },
                {
                  name: 'dispatch_alert_v1',
                  category: 'LOGISTICS & SHIPPING',
                  variables: '{{order_id}}, {{partner_name}}, {{partner_phone}}, {{tracking_url}}',
                  trigger: 'Triggered when warehouse/admin marks order as Dispatched'
                },
                {
                  name: 'delivery_update_v1',
                  category: 'DELIVERY FULFILLMENT',
                  variables: '{{order_id}}, {{delivered_time}}, {{invoice_url}}',
                  trigger: 'Triggered upon successful delivery OTP verification by driver'
                },
                {
                  name: 'otp_verification_v1',
                  category: 'AUTHENTICATION',
                  variables: '{{otp_code}}, {{expiry_minutes}}',
                  trigger: 'Triggered during phone authentication or security checkpoint'
                }
              ].map((tmpl, idx) => (
                <div key={idx} style={{ padding: 18, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', fontFamily: 'monospace' }}>{tmpl.name}</span>
                    <span style={{ background: '#dbeafe', color: '#1d4ed8', fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 6 }}>{tmpl.category}</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#475569', marginBottom: 6 }}>
                    <strong>Variables:</strong> <code style={{ background: '#e2e8f0', padding: '1px 4px', borderRadius: 4 }}>{tmpl.variables}</code>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    <strong>Trigger:</strong> {tmpl.trigger}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Message Modal Preview */}
      {selectedMessage && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
          <div style={{ background: '#ffffff', borderRadius: 16, width: '100%', maxWidth: 520, padding: 24, boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Message Audit Record</h3>
              <button onClick={() => setSelectedMessage(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>

            <div style={{ fontSize: 12.5, color: '#64748b', marginBottom: 12 }}>
              To: <strong>{selectedMessage.phone_number}</strong> | Type: <strong>{selectedMessage.message_type}</strong> | Status: <strong>{selectedMessage.status}</strong>
            </div>

            <div style={{ background: '#f8fafc', padding: 14, borderRadius: 8, border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap', fontSize: 12.5, lineHeight: 1.5, maxHeight: 300, overflowY: 'auto', marginBottom: 16 }}>
              {selectedMessage.content}
            </div>

            <div style={{ textAlign: 'right' }}>
              <button
                onClick={() => setSelectedMessage(null)}
                style={{ background: '#1e293b', color: '#ffffff', border: 'none', padding: '8px 18px', borderRadius: 8, fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
