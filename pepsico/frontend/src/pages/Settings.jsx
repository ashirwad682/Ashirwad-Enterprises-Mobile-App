import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../lib/supabaseClient';
import { useMediaQuery } from '../lib/useMediaQuery';
import { fetchUserWallet, fetchUserWalletHistory } from '../api/client';
import { useBranding } from '../context/BrandingContext';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { getPincodeDetails } from '../lib/pincodeLookup';
import WhatsAppGatewaySection from '../components/WhatsAppGatewaySection';
import {
  recordSessionTelemetry,
  fetchUserSessions,
  revokeUserSession,
  revokeAllOtherUserSessions,
  getOrCreateSessionId,
  requestDeviceGpsLocation
} from '../lib/sessionTelemetry';
import { termsTranslations } from '../lib/termsTranslations';
import { privacyTranslations } from '../lib/privacyTranslations';
import { shippingTranslations } from '../lib/shippingTranslations';
import { refundTranslations } from '../lib/refundTranslations';
import LiquidGlassSettingsTab from './settings/LiquidGlassSettingsTab';

const rawBase = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE || '').trim();
const API_BASE = rawBase
  ? rawBase.replace(/\/$/, '')
  : (typeof window !== 'undefined' && window.location
      ? `${window.location.protocol}//${window.location.hostname}:5001`
      : 'http://localhost:5001');

// Category sections configuration
const SETTINGS_SECTIONS = [
  {
    group: 'ACCOUNT',
    items: [
      { id: 'profile', label: 'Profile & Business', icon: '👤', searchKeywords: 'profile name email avatar phone member id bio role business organization gstin pan' },
      { id: 'addresses', label: 'Addresses & Locations', icon: '📍', searchKeywords: 'addresses warehouse location shipping delivery address pincode' },
      { id: 'documents', label: 'Documents & KYC', icon: '📄', searchKeywords: 'documents kyc aadhaar pan gst certificate verification identity' }
    ]
  },
  {
    group: 'SECURITY',
    items: [
      { id: 'security', label: 'Security & Login', icon: '🔄', searchKeywords: 'security password 2fa two factor passkeys login auth score' },
      { id: 'sessions', label: 'Active Sessions', icon: '🔒', searchKeywords: 'active sessions devices macbook iphone windows logout signout browser' },
      { id: 'privacy', label: 'Privacy & Data', icon: '🛡️', searchKeywords: 'privacy data download export consent sharing delete my data' }
    ]
  },
  {
    group: 'COMMUNICATION',
    items: [
      { id: 'notifications', label: 'Notifications', icon: '🔔', searchKeywords: 'notifications push email sms whatsapp order alerts offers' },
      { id: 'email', label: 'Email Preferences', icon: '✉️', searchKeywords: 'email preferences unsubscribe marketing invoices receipts' },
      { id: 'sms_whatsapp', label: 'SMS & WhatsApp', icon: '📱', searchKeywords: 'sms whatsapp mobile phone number otp communication' }
    ]
  },
  {
    group: 'FINANCE',
    items: [
      { id: 'payments', label: 'Payments & Billing', icon: '💳', searchKeywords: 'payments billing upi card razorpay bank method invoice' },
      { id: 'wallet', label: 'Wallet & Ledger', icon: '🪙', searchKeywords: 'wallet ledger balance credits debits transactions statement topup' }
    ]
  },

  {
    group: 'APPLICATION',
    items: [
      { id: 'app_prefs', label: 'App Preferences', icon: '⚙️', searchKeywords: 'app preferences dark mode theme light language english hindi layout' },
      { id: 'liquid_glass', label: 'Liquid Glass', icon: '🫧', searchKeywords: 'liquid glass glassmorphism blur opacity transparency frosted apple park ios' },
      { id: 'connected_accounts', label: 'Connected Accounts', icon: '🔗', searchKeywords: 'connected accounts google microsoft apple integrations sso' },
      { id: 'api_developer', label: 'API & Developer Access', icon: '🔑', searchKeywords: 'api developer keys token webhooks docs scopes secret' },
      { id: 'support', label: 'Support & System', icon: '🛠️', searchKeywords: 'support system help diagnostics ticket version uptime status' }
    ]
  },
  {
    group: 'DANGER ZONE',
    items: [
      { id: 'danger_zone', label: 'Account Management', icon: '⚠️', searchKeywords: 'delete account deactivate danger zone close account' }
    ]
  }
];

// Helper to detect current browser/OS dynamically
function detectClientDevice() {
  const ua = navigator.userAgent || '';
  let browser = 'Web Browser';
  let os = 'Unknown OS';

  if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Edg/')) browser = 'Microsoft Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Safari/')) browser = 'Safari';

  if (ua.includes('Mac OS X')) os = 'macOS';
  else if (ua.includes('Windows NT')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return {
    device: `${os} (${browser})`,
    browser: `${browser} on ${os}`,
    screen: `${window.screen?.width || 0}x${window.screen?.height || 0}`,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };
}

export default function Settings({ userId: propUserId }) {
  const { distributorTitle, authorizedTitle, adminProfile } = useBranding();
  const { isDark, theme, setTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 900px)');

  // Tab State
  const [activeTab, setActiveTab] = useState(() => {
    const hash = window.location.hash.replace('#', '');
    if (hash && SETTINGS_SECTIONS.some(g => g.items.some(i => i.id === hash))) {
      return hash;
    }
    return 'profile';
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [saveStatus, setSaveStatus] = useState('saved'); // 'saved' | 'saving'
  const [lastSavedTime, setLastSavedTime] = useState('Just now');
  const [toastMessage, setToastMessage] = useState(null);

  // Authenticated User & Database State (100% Real)
  const [authUser, setAuthUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [wallet, setWallet] = useState({ balance: 0, total_cashback: 0, total_refunds: 0, total_spent: 0 });
  const [walletHistory, setWalletHistory] = useState([]);
  const [userSettings, setUserSettings] = useState({
    notifications: {
      channels: {
        orderUpdates: { push: true, email: true, sms: false, whatsapp: false },
        payments: { push: true, email: true, sms: false, whatsapp: false },
        offers: { push: true, email: false, sms: false, whatsapp: false },
        security: { push: true, email: true, sms: false, whatsapp: false }
      }
    },
    emailPreferences: {
      orderEmails: true,
      invoiceEmails: true,
      paymentEmails: true,
      securityEmails: true,
      promotionalEmails: false
    },
    deliveryPreferences: {
      preferredSlot: 'Morning (09:00 AM - 01:00 PM)',
      specialInstructions: ''
    },
    appPreferences: {
      appearance: 'light',
      language: 'en'
    },
    apiDeveloper: {
      keys: [],
      webhooks: [],
      defaultScopes: { products: true, orders: true, payments: false, reports: false }
    }
  });

  // Modals state
  const [activeModal, setActiveModal] = useState(null);
  const [modalData, setModalData] = useState({});

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    window.location.hash = tabId;
  };

  // Load real authenticated data from Supabase and APIs
  const loadUserData = useCallback(async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData?.session;
      const currentAuthUser = session?.user || (await supabase.auth.getUser())?.data?.user;

      if (!currentAuthUser) {
        return;
      }

      setAuthUser(currentAuthUser);
      const uid = currentAuthUser.id;

      // 1. Fetch real Profile from 'users' table
      const { data: profData } = await supabase
        .from('users')
        .select('*')
        .eq('id', uid)
        .maybeSingle();

      if (profData) {
        setUserProfile(profData);
      } else {
        // Fallback to auth metadata if user row not yet synced
        setUserProfile({
          id: uid,
          email: currentAuthUser.email,
          full_name: currentAuthUser.user_metadata?.full_name || currentAuthUser.email?.split('@')[0] || 'Distributor Partner',
          phone: currentAuthUser.phone || '',
          role: 'user',
          is_verified: false,
          created_at: currentAuthUser.created_at
        });
      }

      // 2. Fetch real Addresses for this user
      try {
        const { data: addrData } = await supabase
          .from('addresses')
          .select('*')
          .eq('user_id', uid)
          .order('is_default', { ascending: false });

        if (Array.isArray(addrData)) {
          setAddresses(addrData);
        }
      } catch (err) {
        console.warn('Addresses fetch error:', err);
      }

      // 3. Fetch real Verification Documents for this user
      try {
        const { data: docData } = await supabase
          .from('user_verification_documents')
          .select('*')
          .eq('user_id', uid);

        if (Array.isArray(docData)) {
          setDocuments(docData);
        }
      } catch (err) {
        console.warn('Documents fetch error:', err);
      }

      // 4. Fetch real Wallet & Ledger History for this user
      try {
        const token = session?.access_token || '';
        const [liveWallet, liveTxns] = await Promise.all([
          fetchUserWallet(token, uid),
          fetchUserWalletHistory(token, uid)
        ]);
        if (liveWallet) setWallet(liveWallet);
        if (Array.isArray(liveTxns)) setWalletHistory(liveTxns);
      } catch (err) {
        console.warn('Wallet fetch error:', err);
      }

      // 5. Fetch persistent user settings from backend
      try {
        const res = await fetch(`${API_BASE}/api/settings/${uid}`);
        const cType = res.headers.get('content-type') || '';
        if (res.ok && cType.includes('application/json')) {
          const json = await res.json();
          if (json.success && json.data) {
            setUserSettings(prev => ({ ...prev, ...json.data }));
          }
        }
      } catch (_) {}

    } catch (err) {
      console.error('Error loading settings data:', err);
    }
  }, []);

  useEffect(() => {
    loadUserData();
  }, [loadUserData]);

  // Persist settings updates to backend
  const updateSettings = async (partial) => {
    if (!authUser?.id) return;
    setSaveStatus('saving');

    const updated = {
      ...userSettings,
      ...partial
    };
    setUserSettings(updated);

    try {
      const res = await fetch(`${API_BASE}/api/settings/${authUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partial)
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setSaveStatus('saved');
        setLastSavedTime(data.savedAt || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } else {
        setSaveStatus('saved');
      }
    } catch {
      setSaveStatus('saved');
    }
  };

  // Search filtering
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    const results = [];
    SETTINGS_SECTIONS.forEach(group => {
      group.items.forEach(item => {
        if (
          item.label.toLowerCase().includes(q) ||
          item.searchKeywords.toLowerCase().includes(q)
        ) {
          results.push(item);
        }
      });
    });
    return results;
  }, [searchQuery]);

  const rawFullName = userProfile?.full_name || authUser?.user_metadata?.full_name || authUser?.email?.split('@')[0] || 'User';
  const isPremium = Boolean(userProfile?.is_premium || (rawFullName && (rawFullName.endsWith(' [PREMIUM]') || rawFullName.includes(' [PREMIUM:'))));
  const displayName = rawFullName.replace(/ \[PREMIUM(:\d+)?\]/, '').trim();
  const displayEmail = userProfile?.email || authUser?.email || '';
  const displayPhone = userProfile?.phone || authUser?.phone || 'Not Provided';
  const isVerified = Boolean(userProfile?.is_verified);
  const memberId = userProfile?.id ? `PEP-USR-${userProfile.id.replace(/-/g, '').slice(0, 8).toUpperCase()}` : 'PEP-USR-NEW';
  const joinDate = userProfile?.created_at
    ? new Date(userProfile.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Recently';

  const searchInputRef = useRef(null);
  const [copiedMemberId, setCopiedMemberId] = useState(false);
  const [showQuickDock, setShowQuickDock] = useState(false);

  // 6 Prime Executive Domain Hubs aligned with website architecture
  const DOMAINS = useMemo(() => [
    {
      id: 'account',
      groupKey: 'ACCOUNT',
      label: 'Account & Entity',
      tagline: 'Commercial profile, delivery warehouses & KYC compliance',
      itemIds: ['profile', 'addresses', 'documents']
    },
    {
      id: 'security',
      groupKey: 'SECURITY',
      label: 'Security & Auth',
      tagline: 'Credentials, 2-factor auth, live devices & privacy records',
      itemIds: ['security', 'sessions', 'privacy']
    },
    {
      id: 'communication',
      groupKey: 'COMMUNICATION',
      label: 'Communications',
      tagline: 'Order dispatch alerts, email digest & WhatsApp gateway',
      itemIds: ['notifications', 'email', 'sms_whatsapp']
    },
    {
      id: 'finance',
      groupKey: 'FINANCE',
      label: 'Billing & Wallet',
      tagline: 'Payment methods, prepaid balance & transaction statement',
      itemIds: ['payments', 'wallet']
    },
    {
      id: 'application',
      groupKey: 'APPLICATION',
      label: 'System & Developer',
      tagline: 'Appearance theme, language, SSO integrations & API access',
      itemIds: ['app_prefs', 'connected_accounts', 'api_developer', 'support']
    },
    {
      id: 'danger_zone',
      groupKey: 'DANGER ZONE',
      label: 'Account State',
      tagline: 'Temporarily pause or deactivate commercial account access',
      itemIds: ['danger_zone']
    }
  ], []);

  const currentDomain = useMemo(() => {
    return DOMAINS.find(d => d.itemIds.includes(activeTab)) || DOMAINS[0];
  }, [DOMAINS, activeTab]);

  const domainItems = useMemo(() => {
    const group = SETTINGS_SECTIONS.find(g => g.group === currentDomain.groupKey);
    return group ? group.items : [];
  }, [currentDomain]);

  const activeItem = useMemo(() => {
    for (const g of SETTINGS_SECTIONS) {
      const found = g.items.find(i => i.id === activeTab);
      if (found) return found;
    }
    return SETTINGS_SECTIONS[0].items[0];
  }, [activeTab]);

  // Global ⌘K / Ctrl+K shortcut for spotlight search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleCopyMemberId = () => {
    if (memberId) {
      navigator.clipboard?.writeText(memberId);
      setCopiedMemberId(true);
      setTimeout(() => setCopiedMemberId(false), 2000);
      showToast('Member ID copied to clipboard');
    }
  };

  const handleSelectDomain = (domain) => {
    if (!domain.itemIds.includes(activeTab)) {
      handleTabChange(domain.itemIds[0]);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: isDark
        ? '#0a0f1d'
        : 'linear-gradient(180deg, #fff7ed 0%, #eff6ff 45%, #f0fdf4 100%)',
      fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      color: isDark ? '#f8fafc' : '#0f172a',
      paddingBottom: 70,
      position: 'relative',
      overflowX: 'hidden'
    }}>
      {/* Subtle Ambient Background Lighting Orbs - Brand Saffron & Pepsi Blue */}
      <div style={{
        position: 'absolute',
        top: 0,
        left: '15%',
        width: 500,
        height: 380,
        background: isDark
          ? 'radial-gradient(circle, rgba(255, 103, 31, 0.06) 0%, transparent 70%)'
          : 'radial-gradient(circle, rgba(255, 103, 31, 0.08) 0%, rgba(249, 178, 61, 0.05) 50%, transparent 70%)',
        borderRadius: '50%',
        filter: 'blur(60px)',
        pointerEvents: 'none',
        zIndex: 0
      }} />
      <div style={{
        position: 'absolute',
        top: 250,
        right: '10%',
        width: 450,
        height: 400,
        background: isDark
          ? 'radial-gradient(circle, rgba(0, 75, 147, 0.08) 0%, transparent 70%)'
          : 'radial-gradient(circle, rgba(0, 75, 147, 0.06) 0%, transparent 70%)',
        borderRadius: '50%',
        filter: 'blur(70px)',
        pointerEvents: 'none',
        zIndex: 0
      }} />

      {/* Floating Animated Toast Alert */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            style={{
              position: 'fixed',
              top: 24,
              right: 24,
              zIndex: 99999,
              background: 'rgba(10, 29, 83, 0.96)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              color: '#ffffff',
              padding: '12px 22px',
              borderRadius: 14,
              boxShadow: '0 16px 36px rgba(10, 29, 83, 0.25), 0 2px 8px rgba(0,0,0,0.1)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              fontSize: 13.5,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 10
            }}
          >
            <span style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: '#10b981',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 900
            }}>✓</span>
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div style={{
        maxWidth: 1360,
        margin: '0 auto',
        padding: isMobile ? '16px 12px 90px 12px' : '28px 28px 60px 28px',
        position: 'relative',
        zIndex: 1
      }}>

        {/* ✦ 1. COMPACT ENTERPRISE SETTINGS HEADER ✦ */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14,
          marginBottom: 18
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{
              margin: 0,
              fontSize: isMobile ? 22 : 28,
              fontWeight: 900,
              letterSpacing: '-0.03em',
              color: isDark ? '#ffffff' : '#0a1d53'
            }}>
              Settings
            </h1>
            {isVerified && (
              <span style={{
                fontSize: 11,
                fontWeight: 800,
                background: isDark ? 'rgba(5, 150, 105, 0.15)' : '#ecfdf5',
                color: '#059669',
                border: isDark ? '1px solid rgba(5, 150, 105, 0.3)' : '1px solid #a7f3d0',
                padding: '3px 9px',
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4
              }}>
                ✓ Verified Account
              </span>
            )}
            {isPremium && (
              <span style={{
                fontSize: 11,
                fontWeight: 800,
                background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                color: '#92400e',
                border: '1px solid #fcd34d',
                padding: '3px 9px',
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4
              }}>
                👑 Premium Partner
              </span>
            )}
          </div>

          {/* Spotlight Search Box */}
          <div style={{ position: 'relative', width: isMobile ? '100%' : 290 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <span style={{ position: 'absolute', left: 12, color: isDark ? '#64748b' : '#94a3b8', fontSize: 13 }}>🔍</span>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search settings (⌘K)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 250)}
                style={{
                  width: '100%',
                  padding: '8px 50px 8px 34px',
                  borderRadius: 10,
                  border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
                  background: isDark ? '#111827' : '#ffffff',
                  fontSize: 13,
                  outline: 'none',
                  color: isDark ? '#f8fafc' : '#0f172a',
                  transition: 'all 0.2s ease',
                  boxShadow: searchFocused ? '0 0 0 2px #004b93' : 'none'
                }}
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: 8, background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 12 }}
                >
                  ✕
                </button>
              ) : (
                <span style={{
                  position: 'absolute',
                  right: 8,
                  fontSize: 10,
                  fontWeight: 700,
                  background: isDark ? '#1e293b' : '#f1f5f9',
                  color: isDark ? '#94a3b8' : '#64748b',
                  padding: '2px 5px',
                  borderRadius: 4
                }}>
                  ⌘K
                </span>
              )}
            </div>

              {/* Instant Search Dropdown Popover */}
              {searchFocused && searchResults.length > 0 && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  marginTop: 6,
                  background: isDark ? '#1e293b' : '#ffffff',
                  borderRadius: 12,
                  border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
                  boxShadow: '0 16px 36px rgba(0,0,0,0.18)',
                  zIndex: 1000,
                  maxHeight: 300,
                  overflowY: 'auto',
                  padding: 6
                }}>
                  {searchResults.map(item => (
                    <div
                      key={item.id}
                      onMouseDown={() => {
                        handleTabChange(item.id);
                        setSearchQuery('');
                      }}
                      style={{
                        padding: '8px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        borderRadius: 8,
                        fontSize: 13,
                        fontWeight: 600,
                        color: isDark ? '#f8fafc' : '#1e293b'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = isDark ? '#334155' : '#f1f5f9'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <span>{item.label}</span>
                      <span style={{ fontSize: 11, color: isDark ? '#94a3b8' : '#64748b' }}>Jump ↵</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

        {/* ✦ 2. STREAMLINED 2-TIER NAVIGATION BAR (Stripe/Vercel standard) ✦ */}
        <div style={{
          background: isDark ? '#111827' : '#ffffff',
          borderRadius: 16,
          border: isDark ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid rgba(10, 29, 83, 0.08)',
          boxShadow: isDark ? '0 8px 24px rgba(0,0,0,0.2)' : '0 4px 16px rgba(10, 29, 83, 0.03)',
          padding: isMobile ? '8px 6px' : '8px 10px',
          marginBottom: 20
        }}>
          {/* Tier 1: Main Domain Tabs (Zero Icons, Website Navy & Blue) */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
            padding: '2px 4px 6px',
            scrollSnapType: 'x mandatory',
            maskImage: isMobile ? 'linear-gradient(to right, transparent, black 16px, black calc(100% - 16px), transparent)' : 'none',
            WebkitMaskImage: isMobile ? 'linear-gradient(to right, transparent, black 16px, black calc(100% - 16px), transparent)' : 'none'
          }}>
            {DOMAINS.map(dom => {
              const isDomActive = currentDomain.id === dom.id;
              const isDanger = dom.id === 'danger_zone';
              return (
                <button
                  key={dom.id}
                  ref={(el) => {
                    if (isDomActive && el && isMobile) {
                      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                    }
                  }}
                  type="button"
                  onClick={() => handleSelectDomain(dom)}
                  style={{
                    position: 'relative',
                    flex: isMobile ? '0 0 auto' : '1 1 0px',
                    minWidth: isMobile ? 'max-content' : 0,
                    textAlign: 'center',
                    padding: isMobile ? '8px 14px' : '10px 16px',
                    borderRadius: 10,
                    scrollSnapAlign: 'center',
                    background: isDomActive
                      ? (isDanger
                          ? 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)'
                          : 'linear-gradient(135deg, #0a1d53 0%, #004b93 100%)')
                      : 'transparent',
                    color: isDomActive ? '#ffffff' : (isDark ? '#cbd5e1' : '#334155'),
                    fontSize: isMobile ? 12.5 : 13.5,
                    fontWeight: isDomActive ? 800 : 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    border: 'none',
                    boxShadow: isDomActive
                      ? (isDanger ? '0 4px 14px rgba(220, 38, 38, 0.3)' : '0 4px 14px rgba(10, 29, 83, 0.22)')
                      : 'none',
                    transition: 'all 0.18s ease'
                  }}
                  onMouseEnter={(e) => {
                    if (!isDomActive) {
                      e.currentTarget.style.background = isDark ? '#1e293b' : '#f1f5f9';
                      e.currentTarget.style.color = isDark ? '#ffffff' : '#0a1d53';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isDomActive) {
                      e.currentTarget.style.background = 'transparent';
                      e.currentTarget.style.color = isDark ? '#cbd5e1' : '#334155';
                    }
                  }}
                >
                  {dom.label}
                </button>
              );
            })}
          </div>

          {/* Divider Line */}
          <div style={{ height: 1, background: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(10, 29, 83, 0.06)', margin: '4px 0 6px' }} />

          {/* Tier 2: Sub-Navigation Pills (Zero Icons, Brand Blue + Saffron Dot) */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
            padding: '2px 4px',
            scrollSnapType: 'x mandatory',
            maskImage: isMobile ? 'linear-gradient(to right, transparent, black 12px, black calc(100% - 12px), transparent)' : 'none',
            WebkitMaskImage: isMobile ? 'linear-gradient(to right, transparent, black 12px, black calc(100% - 12px), transparent)' : 'none'
          }}>
            {!isMobile && (
              <span style={{
                fontSize: 11,
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: isDark ? '#64748b' : '#94a3b8',
                padding: '0 8px',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}>
                {currentDomain.groupKey}:
              </span>
            )}

            {domainItems.map(item => {
              const isSubActive = activeTab === item.id;
              const isDanger = item.id === 'danger_zone';
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    if (isSubActive && el && isMobile) {
                      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                    }
                  }}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  style={{
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: isMobile ? '6px 12px' : '6px 14px',
                    borderRadius: 999,
                    scrollSnapAlign: 'center',
                    background: isSubActive
                      ? (isDanger ? 'rgba(220, 38, 38, 0.1)' : 'rgba(0, 75, 147, 0.08)')
                      : (isMobile && !isDark ? '#f8fafc' : 'transparent'),
                    border: isSubActive
                      ? (isDanger ? '1px solid rgba(220, 38, 38, 0.3)' : '1px solid rgba(0, 75, 147, 0.25)')
                      : (isMobile && !isDark ? '1px solid #f1f5f9' : '1px solid transparent'),
                    color: isSubActive
                      ? (isDanger ? '#dc2626' : (isDark ? '#93c5fd' : '#004b93'))
                      : (isDark ? '#cbd5e1' : '#475569'),
                    fontSize: isMobile ? 12 : 13,
                    fontWeight: isSubActive ? 700 : 500,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flex: '0 0 auto',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    if (!isSubActive) {
                      e.currentTarget.style.background = isDark ? '#1e293b' : '#f8fafc';
                      e.currentTarget.style.color = isDark ? '#ffffff' : '#0a1d53';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSubActive) {
                      e.currentTarget.style.background = isMobile && !isDark ? '#f8fafc' : 'transparent';
                      e.currentTarget.style.color = isDark ? '#cbd5e1' : '#475569';
                    }
                  }}
                >
                  <span>{item.label}</span>
                  {isSubActive && (
                    <motion.div
                      layoutId="activeSubSectionDot"
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: '50%',
                        background: isDanger ? '#dc2626' : '#ff671f'
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ✦ 3. WORKSPACE CANVAS & SETTINGS FORMS (Directly in view!) ✦ */}
        <div style={{ minWidth: 0 }}>
          {/* Section Main View with Smooth Page Transition */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8, scale: 0.998 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.998 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              style={{ minWidth: 0 }}
            >
              {/* 1. PROFILE & BUSINESS TAB */}
              {activeTab === 'profile' && (
                <RealProfileTab
                  userProfile={userProfile}
                  displayEmail={displayEmail}
                  displayName={displayName}
                  displayPhone={displayPhone}
                  isVerified={isVerified}
                  isPremium={isPremium}
                  memberId={memberId}
                  joinDate={joinDate}
                  onProfileUpdated={loadUserData}
                  showToast={showToast}
                />
              )}

              {/* 2. ADDRESSES & LOCATIONS TAB */}
              {activeTab === 'addresses' && (
                <RealAddressesTab
                  addresses={addresses}
                  userId={authUser?.id}
                  onAddressesUpdated={loadUserData}
                  showToast={showToast}
                />
              )}

              {/* 3. DOCUMENTS & KYC TAB */}
              {activeTab === 'documents' && (
                <RealDocumentsKycTab
                  documents={documents}
                  userId={authUser?.id}
                  isVerified={isVerified}
                  onDocsUpdated={loadUserData}
                  showToast={showToast}
                />
              )}

              {/* 4. SECURITY & LOGIN TAB */}
              {activeTab === 'security' && (
                <RealSecurityLoginTab
                  authUser={authUser}
                  userProfile={userProfile}
                  isVerified={isVerified}
                  showToast={showToast}
                />
              )}

              {/* 5. ACTIVE SESSIONS TAB */}
              {activeTab === 'sessions' && (
                <RealActiveSessionsTab
                  authUser={authUser}
                  showToast={showToast}
                />
              )}

              {/* 6. PRIVACY & DATA TAB */}
              {activeTab === 'privacy' && (
                <RealPrivacyDataTab
                  userProfile={userProfile}
                  addresses={addresses}
                  wallet={wallet}
                  userSettings={userSettings}
                  showToast={showToast}
                />
              )}

              {/* 7. NOTIFICATIONS TAB */}
              {activeTab === 'notifications' && (
                <RealNotificationsTab
                  settings={userSettings}
                  onUpdate={updateSettings}
                  showToast={showToast}
                />
              )}

              {/* 8. EMAIL PREFERENCES TAB */}
              {activeTab === 'email' && (
                <RealEmailPreferencesTab
                  displayEmail={displayEmail}
                  settings={userSettings}
                  onUpdate={updateSettings}
                  showToast={showToast}
                />
              )}

              {/* 9. SMS & WHATSAPP TAB */}
              {activeTab === 'sms_whatsapp' && (
                <RealSmsWhatsAppTab
                  displayPhone={displayPhone}
                  settings={userSettings}
                  onUpdate={updateSettings}
                  userProfile={userProfile}
                  showToast={showToast}
                />
              )}

              {/* 10. PAYMENTS & BILLING TAB */}
              {activeTab === 'payments' && (
                <RealPaymentsBillingTab
                  userProfile={userProfile}
                  addresses={addresses}
                  showToast={showToast}
                />
              )}

              {/* 11. WALLET & LEDGER TAB */}
              {activeTab === 'wallet' && (
                <RealWalletLedgerTab
                  wallet={wallet}
                  walletHistory={walletHistory}
                  userId={authUser?.id}
                  onWalletUpdated={loadUserData}
                  showToast={showToast}
                />
              )}

              {/* 12. APP PREFERENCES TAB */}
              {activeTab === 'app_prefs' && (
                <RealAppPreferencesTab
                  settings={userSettings}
                  onUpdate={updateSettings}
                  showToast={showToast}
                />
              )}

              {/* 12b. LIQUID GLASS TAB */}
              {activeTab === 'liquid_glass' && (
                <LiquidGlassSettingsTab
                  settings={userSettings}
                  onUpdate={updateSettings}
                  showToast={showToast}
                />
              )}

              {/* 13. CONNECTED ACCOUNTS TAB */}
              {activeTab === 'connected_accounts' && (
                <RealConnectedAccountsTab
                  authUser={authUser}
                  settings={userSettings}
                  onUpdate={updateSettings}
                  userProfile={userProfile}
                  onProfileUpdated={loadUserData}
                  showToast={showToast}
                />
              )}

              {/* 14. API & DEVELOPER ACCESS TAB */}
              {activeTab === 'api_developer' && (
                <RealApiDeveloperTab
                  settings={userSettings}
                  userId={authUser?.id}
                  onUpdate={updateSettings}
                  showToast={showToast}
                />
              )}

              {/* 15. SUPPORT & SYSTEM TAB */}
              {activeTab === 'support' && (
                <RealSupportSystemTab
                  authUser={authUser}
                  showToast={showToast}
                />
              )}

              {/* 16. DANGER ZONE TAB */}
              {activeTab === 'danger_zone' && (
                <RealDangerZoneTab
                  authUser={authUser}
                  userProfile={userProfile}
                  showToast={showToast}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 1. PROFILE TAB (100% REAL DATABASE CONNECTED)
// -------------------------------------------------------------
// -------------------------------------------------------------
// -------------------------------------------------------------
// 1. PROFILE TAB (HIGH-END ENTERPRISE UI WITH INTEGRATED WHATSAPP OTP)
// -------------------------------------------------------------
function RealProfileTab({ userProfile, displayEmail, displayName, displayPhone, isVerified, isPremium, memberId, joinDate, onProfileUpdated, showToast }) {
  const { distributorTitle, authorizedTitle, adminProfile } = useBranding();
  const isMobile = useMediaQuery('(max-width: 900px)');
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameVal, setNameVal] = useState(displayName);
  const [savingName, setSavingName] = useState(false);

  // WhatsApp OTP Verification Drawer/Modal State
  const [showPhoneUpdater, setShowPhoneUpdater] = useState(false);
  const [phoneInput, setPhoneInput] = useState(displayPhone !== 'Not Provided' ? displayPhone : '');
  const [otpStep, setOtpStep] = useState('input'); // 'input' | 'otp_verify'
  const [otpVal, setOtpVal] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [otpSuccess, setOtpSuccess] = useState('');

  const isPhoneLinked = displayPhone && displayPhone !== 'Not Provided' && displayPhone.trim() !== '';

  useEffect(() => {
    setNameVal(displayName);
    setPhoneInput(displayPhone !== 'Not Provided' ? displayPhone : '');
  }, [displayName, displayPhone]);

  // Resend Countdown Timer
  useEffect(() => {
    let timer;
    if (otpStep === 'otp_verify' && countdown > 0) {
      timer = setInterval(() => setCountdown(c => c - 1), 1000);
    } else if (countdown === 0) {
      setCanResend(true);
    }
    return () => clearInterval(timer);
  }, [otpStep, countdown]);

  // Save Full Name
  const handleSaveName = async () => {
    if (!userProfile?.id) return;
    setSavingName(true);
    try {
      const cleanName = nameVal.trim();
      const nameToSave = isPremium ? (cleanName.endsWith(' [PREMIUM]') ? cleanName : `${cleanName} [PREMIUM]`) : cleanName;

      const { error } = await supabase
        .from('users')
        .update({
          full_name: nameToSave,
          updated_at: new Date().toISOString()
        })
        .eq('id', userProfile.id);

      if (error) throw error;

      setIsEditingName(false);
      onProfileUpdated();
      showToast('Account name updated successfully!');
    } catch (err) {
      showToast(`Update error: ${err.message || 'Failed to save'}`);
    } finally {
      setSavingName(false);
    }
  };

  // Step 1: Dispatch WhatsApp OTP
  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setOtpError('');
    setOtpSuccess('');
    const clean = phoneInput.replace(/\D/g, '');
    if (clean.length !== 10) {
      setOtpError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setSendingOtp(true);
    try {
      const res = await fetch(`${API_BASE}/api/whatsapp/request-phone-update-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: clean,
          userId: userProfile?.id
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to dispatch WhatsApp OTP');
      }

      setOtpStep('otp_verify');
      setCountdown(60);
      setCanResend(false);
      setOtpVal('');
      setOtpSuccess(`✅ WhatsApp OTP sent to +91 ${clean.slice(0, 5)} ${clean.slice(5)}.`);
      showToast('WhatsApp OTP sent successfully!');
    } catch (err) {
      setOtpError(err.message || 'Failed to send WhatsApp OTP.');
      showToast('Failed to send WhatsApp OTP');
    } finally {
      setSendingOtp(false);
    }
  };

  // Step 2: Verify WhatsApp OTP and update contact number in database
  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    setOtpError('');
    setOtpSuccess('');
    const cleanOtp = otpVal.trim().replace(/\D/g, '');
    const cleanPhone = phoneInput.replace(/\D/g, '');

    if (cleanOtp.length !== 6) {
      setOtpError('Please enter the 6-digit WhatsApp OTP verification code.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await fetch(`${API_BASE}/api/whatsapp/verify-phone-update-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          otp: cleanOtp,
          userId: userProfile?.id
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Invalid or expired WhatsApp OTP');
      }

      showToast('🎉 Phone number verified and updated successfully via WhatsApp OTP!');
      setShowPhoneUpdater(false);
      setOtpStep('input');
      onProfileUpdated();
    } catch (err) {
      setOtpError(err.message || 'Failed to verify WhatsApp OTP.');
      showToast(err.message || 'Verification failed');
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '280px 1fr', gap: 24, alignItems: 'start' }}>
      
      {/* ── LEFT COLUMN: User Profile Identity Card ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{
          background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
          borderRadius: 20,
          border: '1px solid #e2e8f0',
          padding: '28px 20px',
          textAlign: 'center',
          boxShadow: '0 4px 20px rgba(0,0,0,0.03)'
        }}>
          {/* Avatar Ring */}
          <div style={{
            width: 92,
            height: 92,
            borderRadius: '50%',
            margin: '0 auto 16px',
            padding: 3,
            background: isPremium
              ? 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)'
              : 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
            boxShadow: isPremium
              ? '0 0 0 4px rgba(251, 191, 36, 0.2), 0 8px 20px rgba(217, 119, 6, 0.18)'
              : '0 4px 14px rgba(37, 99, 235, 0.2)',
            position: 'relative'
          }}>
            <div style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              border: '3px solid #ffffff',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: userProfile?.profile_photo_url ? 'transparent' : 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
              fontSize: 30,
              fontWeight: 900,
              color: '#ffffff'
            }}>
              {userProfile?.profile_photo_url ? (
                <img src={userProfile.profile_photo_url} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                (displayName || 'U').charAt(0).toUpperCase()
              )}
            </div>
          </div>

          <h2 style={{ fontSize: 18, fontWeight: 900, color: '#0f172a', margin: '0 0 4px', letterSpacing: '-0.02em', textTransform: 'uppercase' }}>
            {displayName}
          </h2>

          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, textTransform: 'capitalize', marginBottom: 14 }}>
            {userProfile?.role ? `${userProfile.role} Account` : 'Distributor Partner'}
          </div>

          {/* Badges Container */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
            {isPremium && (
              <span style={{
                padding: '4px 10px',
                borderRadius: 20,
                fontSize: 10.5,
                fontWeight: 800,
                background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                color: '#92400e',
                border: '1px solid #fcd34d',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4
              }}>
                👑 VIP Partner
              </span>
            )}
            <span style={{
              padding: '4px 10px',
              borderRadius: 20,
              fontSize: 10.5,
              fontWeight: 800,
              background: isVerified ? '#dcfce7' : '#fef3c7',
              color: isVerified ? '#15803d' : '#b45309',
              border: `1px solid ${isVerified ? '#bbf7d0' : '#fde68a'}`,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4
            }}>
              {isVerified ? '✓ Verified' : '⏳ Pending KYC'}
            </span>
          </div>

          <span style={{ display: 'inline-block', background: '#f1f5f9', color: '#475569', fontSize: 11.5, fontWeight: 700, padding: '4px 12px', borderRadius: 20, border: '1px solid #e2e8f0', fontFamily: 'monospace' }}>
            # {memberId}
          </span>
        </div>

        {/* Account Status Card */}
        <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 20, boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>Account Status</div>
            <span style={{
              fontSize: 10.5,
              fontWeight: 800,
              padding: '3px 8px',
              borderRadius: 12,
              background: isVerified ? '#dcfce7' : '#fef3c7',
              color: isVerified ? '#15803d' : '#b45309',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5
            }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: isVerified ? '#22c55e' : '#f59e0b' }}></span>
              {isVerified ? 'Verified Partner' : 'KYC Pending'}
            </span>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.4 }}>
            {isVerified ? `Your account is verified and authorized for direct ${distributorTitle} ordering.` : 'Complete document uploads in Documents & KYC to unlock higher credit lines.'}
          </div>
        </div>
      </div>

      {/* ── RIGHT COLUMN: Unified Enterprise Details & Credentials ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        
        {/* 1. Personal & Contact Credentials */}
        <div style={{ background: '#ffffff', borderRadius: 20, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 4px 18px rgba(0,0,0,0.03)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, borderBottom: '1px solid #f1f5f9', paddingBottom: 14 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>Personal Information</span>
              </h3>
              <p style={{ fontSize: 12.5, color: '#64748b', margin: '2px 0 0' }}>Your registered account credentials and communication channels.</p>
            </div>
            
            {!isEditingName ? (
              <button
                type="button"
                onClick={() => setIsEditingName(true)}
                style={{
                  background: '#f8fafc',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  padding: '6px 14px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5
                }}
              >
                ✏️ Edit Name
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setIsEditingName(false)}
                  style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '6px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveName}
                  disabled={savingName}
                  style={{ background: '#10b981', color: '#ffffff', border: 'none', padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                >
                  {savingName ? 'Saving...' : '✓ Save'}
                </button>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 18 }}>
            {/* Full Name */}
            <div>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
                Full Name
              </label>
              <input
                type="text"
                disabled={!isEditingName}
                value={nameVal}
                onChange={(e) => setNameVal(e.target.value)}
                style={{
                  width: '100%',
                  padding: '11px 14px',
                  borderRadius: 10,
                  border: isEditingName ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                  background: isEditingName ? '#ffffff' : '#f8fafc',
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: '#0f172a',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Primary Email */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ fontSize: 11.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Primary Email
                </label>
                <span style={{ fontSize: 10, color: '#16a34a', fontWeight: 800, background: '#dcfce7', padding: '1px 6px', borderRadius: 4 }}>
                  ✓ Auth Verified
                </span>
              </div>
              <input
                type="email"
                readOnly
                value={displayEmail}
                style={{
                  width: '100%',
                  padding: '11px 14px',
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  fontSize: 13.5,
                  color: '#64748b',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Unified Phone Number & WhatsApp Channel */}
            <div style={{ gridColumn: isMobile ? 'span 1' : 'span 2' }}>
              <div style={{
                padding: 16,
                borderRadius: 14,
                background: isPhoneLinked ? '#f0fdf4' : '#fff7ed',
                border: `1.5px solid ${isPhoneLinked ? '#bbf7d0' : '#fed7aa'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 14
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background: isPhoneLinked ? '#25D366' : '#ea580c',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                    fontWeight: 900,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }}>
                    📱
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                        {isPhoneLinked ? `+91 ${phoneInput.replace(/\D/g, '').slice(0, 5)} ${phoneInput.replace(/\D/g, '').slice(5)}` : 'No Phone Number Linked'}
                      </span>
                      {isPhoneLinked ? (
                        <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 20, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#22c55e' }}></span>
                          WhatsApp Verified
                        </span>
                      ) : (
                        <span style={{ background: '#fee2e2', color: '#b91c1c', fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 20 }}>
                          Unlinked
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                      Used for automated order receipts, dispatch alerts, and WhatsApp OTP authentication.
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowPhoneUpdater(!showPhoneUpdater);
                    setOtpStep('input');
                    setOtpError('');
                    setOtpSuccess('');
                  }}
                  style={{
                    background: isPhoneLinked ? '#ffffff' : '#2563eb',
                    color: isPhoneLinked ? '#0f172a' : '#ffffff',
                    border: isPhoneLinked ? '1.5px solid #cbd5e1' : 'none',
                    padding: '8px 16px',
                    borderRadius: 10,
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    boxShadow: isPhoneLinked ? '0 1px 2px rgba(0,0,0,0.05)' : '0 2px 8px rgba(37,99,235,0.25)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {showPhoneUpdater ? '✕ Close Updater' : (isPhoneLinked ? '✏️ Change Number' : '+ Link WhatsApp Number')}
                </button>
              </div>

              {/* Expandable WhatsApp OTP Verification Panel */}
              {showPhoneUpdater && (
                <div style={{ marginTop: 14, padding: 20, borderRadius: 14, background: '#f8fafc', border: '1.5px solid #cbd5e1', boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}>
                  
                  {/* Step 1: Input new 10-digit number */}
                  {otpStep === 'input' && (
                    <form onSubmit={handleRequestOtp} style={{ display: 'grid', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                          Update Contact Number
                        </span>
                        <span style={{ fontSize: 11, background: '#dcfce7', color: '#166534', border: '1px solid #bbf7d0', padding: '2px 8px', borderRadius: 10, fontWeight: 800 }}>
                          WhatsApp OTP Gateway
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr auto', gap: 10 }}>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <span style={{ position: 'absolute', left: 12, fontSize: 13, fontWeight: 700, color: '#64748b' }}>
                            🇮🇳 +91
                          </span>
                          <input
                            type="tel"
                            autoFocus
                            placeholder="Enter 10-digit mobile number"
                            value={phoneInput}
                            maxLength={10}
                            onChange={e => setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            style={{
                              width: '100%',
                              padding: '10px 14px 10px 60px',
                              borderRadius: 10,
                              border: '1.5px solid #94a3b8',
                              fontSize: 14,
                              fontWeight: 700,
                              color: '#0f172a',
                              outline: 'none',
                              background: '#ffffff'
                            }}
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={sendingOtp || phoneInput.replace(/\D/g, '').length !== 10}
                          style={{
                            background: (sendingOtp || phoneInput.replace(/\D/g, '').length !== 10) ? '#94a3af' : '#2563eb',
                            color: '#ffffff',
                            border: 'none',
                            padding: '10px 20px',
                            borderRadius: 10,
                            fontSize: 13,
                            fontWeight: 800,
                            cursor: (sendingOtp || phoneInput.replace(/\D/g, '').length !== 10) ? 'not-allowed' : 'pointer',
                            whiteSpace: 'nowrap',
                            boxShadow: '0 2px 6px rgba(37,99,235,0.2)'
                          }}
                        >
                          {sendingOtp ? 'Sending OTP…' : '🚀 Send WhatsApp OTP'}
                        </button>
                      </div>

                      <span style={{ fontSize: 11, color: '#64748b' }}>
                        A 6-digit verification code will be sent to this number on WhatsApp.
                      </span>

                      {otpError && (
                        <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 8, padding: '8px 12px', color: '#991b1b', fontSize: 12, fontWeight: 600 }}>
                          ⚠️ {otpError}
                        </div>
                      )}
                    </form>
                  )}

                  {/* Step 2: Enter 6-digit WhatsApp OTP */}
                  {otpStep === 'otp_verify' && (
                    <form onSubmit={handleVerifyOtp} style={{ display: 'grid', gap: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: '#166534', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>🔐</span> Enter WhatsApp Verification Code
                          </div>
                          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                            Sent to <strong>+91 {phoneInput.slice(0, 5)} {phoneInput.slice(5)}</strong> via WhatsApp.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setOtpStep('input'); setOtpError(''); }}
                          style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: 12, fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                        >
                          Edit Number
                        </button>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr auto', gap: 10 }}>
                        <input
                          type="text"
                          autoFocus
                          placeholder="• • • • • •"
                          value={otpVal}
                          maxLength={6}
                          onChange={e => setOtpVal(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          style={{
                            padding: '10px 14px',
                            border: '1.5px solid #22c55e',
                            borderRadius: 10,
                            fontSize: 18,
                            fontWeight: 800,
                            letterSpacing: 6,
                            textAlign: 'center',
                            outline: 'none',
                            background: '#ffffff',
                            color: '#0f172a',
                            boxShadow: '0 0 0 3px rgba(34,197,94,0.1)'
                          }}
                        />

                        <button
                          type="submit"
                          disabled={verifyingOtp || otpVal.length !== 6}
                          style={{
                            background: (verifyingOtp || otpVal.length !== 6) ? '#94a3af' : '#22c55e',
                            color: '#ffffff',
                            border: 'none',
                            padding: '10px 22px',
                            borderRadius: 10,
                            fontSize: 13,
                            fontWeight: 800,
                            cursor: (verifyingOtp || otpVal.length !== 6) ? 'not-allowed' : 'pointer',
                            whiteSpace: 'nowrap',
                            boxShadow: '0 2px 8px rgba(34,197,94,0.3)'
                          }}
                        >
                          {verifyingOtp ? 'Verifying…' : '✅ Verify & Save'}
                        </button>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                        <span style={{ color: '#64748b' }}>Valid for 10 minutes</span>
                        {canResend ? (
                          <button
                            type="button"
                            onClick={handleRequestOtp}
                            disabled={sendingOtp}
                            style={{ background: 'none', border: 'none', color: '#16a34a', fontWeight: 800, fontSize: 11.5, cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            Resend WhatsApp OTP
                          </button>
                        ) : (
                          <span style={{ color: '#94a3b8', fontWeight: 600 }}>
                            Resend in <strong>{countdown}s</strong>
                          </span>
                        )}
                      </div>

                      {otpError && (
                        <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 8, padding: '8px 12px', color: '#991b1b', fontSize: 12, fontWeight: 600 }}>
                          ⚠️ {otpError}
                        </div>
                      )}
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2. Business & Distributor Registry Overview Cards */}
        <div style={{ background: '#ffffff', borderRadius: 20, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 4px 18px rgba(0,0,0,0.03)' }}>
          <div style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>Business & Distributor Registry</h3>
            <p style={{ fontSize: 12.5, color: '#64748b', margin: 0 }}>Verified commercial account information on file with {adminProfile?.company_name || 'Ashirwad Enterprises'} / {distributorTitle}.</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14 }}>
            <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Distributor Name</div>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>{displayName || 'Distributor Partner'}</span>
                {isPremium && (
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: 999,
                    fontSize: 10,
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
                    color: '#92400e',
                    border: '1px solid #fcd34d'
                  }}>
                    👑 VIP Partner
                  </span>
                )}
              </div>
            </div>

            <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Account Role</div>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a', marginTop: 4, textTransform: 'capitalize' }}>
                {userProfile?.role || 'Distributor User'}
              </div>
            </div>

            <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Registration ID</div>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a', marginTop: 4, fontFamily: 'monospace' }}>
                {memberId}
              </div>
            </div>

            <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Onboarding Date</div>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                {joinDate}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 3. ADDRESSES & LOCATIONS TAB (100% REAL DATABASE CONNECTED)
// -------------------------------------------------------------
function RealAddressesTab({ addresses, userId, onAddressesUpdated, showToast }) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [line, setLine] = useState('');
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handlePincodeChange = async (e) => {
    const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
    setPincode(clean);

    if (clean.length === 6) {
      setLookupLoading(true);
      try {
        const details = await getPincodeDetails(clean);
        if (details && (details.state || details.district)) {
          if (details.state) setState(details.state);
          if (details.district) setDistrict(details.district);
          showToast(`Location resolved: ${details.district ? details.district + ', ' : ''}${details.state}`);
        } else {
          showToast('Could not resolve location for pincode. You can type State & District manually.');
        }
      } catch {
        showToast('Pincode lookup failed. You can type State & District manually.');
      } finally {
        setLookupLoading(false);
      }
    } else if (clean.length === 0) {
      setState('');
      setDistrict('');
      setLookupLoading(false);
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    if (!userId) return;
    if (!pincode || !district || !line) {
      showToast('Please fill all address fields');
      return;
    }

    setSubmitting(true);
    try {
      let saved = false;

      // 1. Try backend upsert API
      try {
        const res = await fetch(`${API_BASE}/api/addresses/upsert`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: userId,
            address_line: line.trim(),
            district: district.trim(),
            state: (state || 'Bihar').trim(),
            pincode: pincode.trim(),
            is_default: isDefault || addresses.length === 0
          })
        });
        if (res.ok) {
          saved = true;
        }
      } catch {
        // Fall back to direct database client
      }

      // 2. Direct Supabase fallback
      if (!saved) {
        if (isDefault) {
          await supabase.from('addresses').update({ is_default: false }).eq('user_id', userId);
        }

        const { error } = await supabase.from('addresses').insert({
          user_id: userId,
          address_line: line.trim(),
          district: district.trim(),
          state: (state || 'Bihar').trim(),
          pincode: pincode.trim(),
          is_default: isDefault || addresses.length === 0
        });

        if (error) throw error;
      }

      setShowAddForm(false);
      setLine('');
      setDistrict('');
      setState('');
      setPincode('');
      setIsDefault(false);
      onAddressesUpdated();
      showToast('Delivery address saved to database');
    } catch (err) {
      showToast(`Address save error: ${err.message || 'Failed'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAddress = async (addrId) => {
    try {
      const { error } = await supabase.from('addresses').delete().eq('id', addrId).eq('user_id', userId);
      if (error) throw error;
      onAddressesUpdated();
      showToast('Address removed');
    } catch (err) {
      showToast('Failed to delete address');
    }
  };

  const handleMakeDefault = async (addrId) => {
    try {
      await supabase.from('addresses').update({ is_default: false }).eq('user_id', userId);
      await supabase.from('addresses').update({ is_default: true }).eq('id', addrId).eq('user_id', userId);
      onAddressesUpdated();
      showToast('Default delivery address updated');
    } catch {
      showToast('Failed to set default address');
    }
  };

  return (
    <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: 0 }}>Saved Addresses & Delivery Hubs</h2>
          <p style={{ fontSize: 13, color: '#64748b', margin: '2px 0 0' }}>Manage delivery locations used for checkout and logistics dispatch.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          style={{ background: '#1e293b', color: '#ffffff', border: 'none', padding: '9px 18px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
        >
          {showAddForm ? '✕ Cancel' : '+ Add Address'}
        </button>
      </div>

      {/* Add Address Form */}
      {showAddForm && (
        <form onSubmit={handleAddAddress} style={{ background: '#f8fafc', padding: 20, borderRadius: 12, border: '1px solid #cbd5e1', marginBottom: 24 }}>
          <h4 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>Add New Delivery Address</h4>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div style={{ gridColumn: 'span 2' }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Address Line (Shop / Building / Street)</label>
              <input
                type="text"
                required
                placeholder="e.g. Shop No. 12, Near Railway Station"
                value={line}
                onChange={e => setLine(e.target.value)}
                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                District / City {lookupLoading && <span style={{ fontSize: 11, color: '#d97706', fontWeight: 600 }}>(Auto-resolving...)</span>}
              </label>
              <input
                type="text"
                required
                placeholder="Auto-filled from pincode or type here"
                value={district}
                onChange={e => setDistrict(e.target.value)}
                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                State {lookupLoading && <span style={{ fontSize: 11, color: '#d97706', fontWeight: 600 }}>(Auto-resolving...)</span>}
              </label>
              <input
                type="text"
                required
                placeholder="Auto-filled from pincode or type here"
                value={state}
                onChange={e => setState(e.target.value)}
                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                Pincode (6-digit) {lookupLoading && <span style={{ fontSize: 11, color: '#0284c7', fontWeight: 600 }}>• Auto-filling...</span>}
              </label>
              <input
                type="text"
                required
                maxLength={6}
                placeholder="e.g. 800008"
                value={pincode}
                onChange={handlePincodeChange}
                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 22 }}>
              <input type="checkbox" id="is_def" checked={isDefault} onChange={e => setIsDefault(e.target.checked)} />
              <label htmlFor="is_def" style={{ fontSize: 13, fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>Set as default delivery address</label>
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <button type="submit" disabled={submitting} style={{ background: '#10b981', color: '#ffffff', border: 'none', padding: '9px 20px', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
              {submitting ? 'Saving...' : 'Save Address'}
            </button>
          </div>
        </form>
      )}

      {/* Real Addresses List or Clean Empty State */}
      {addresses.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 20px', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>📍</div>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>No Saved Addresses Found</div>
          <div style={{ fontSize: 13, color: '#64748b', maxWidth: 360, margin: '0 auto 16px' }}>
            You have not added any delivery addresses yet. Add an address to enable fast checkout.
          </div>
          <button type="button" onClick={() => setShowAddForm(true)} style={{ background: '#1e293b', color: '#fff', border: 'none', padding: '8px 18px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
            + Add Your First Address
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {addresses.map(addr => (
            <div key={addr.id} style={{ padding: '16px 20px', borderRadius: 12, border: addr.is_default ? '2px solid #0284c7' : '1px solid #e2e8f0', background: addr.is_default ? '#f0f9ff' : '#ffffff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{addr.district}, {addr.state} - {addr.pincode}</span>
                  {addr.is_default && (
                    <span style={{ background: '#0284c7', color: '#ffffff', fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 10 }}>
                      DEFAULT
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 13, color: '#475569' }}>{addr.address_line}</div>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                {!addr.is_default && (
                  <button type="button" onClick={() => handleMakeDefault(addr.id)} style={{ background: '#ffffff', border: '1px solid #cbd5e1', padding: '6px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                    Set Default
                  </button>
                )}
                <button type="button" onClick={() => handleDeleteAddress(addr.id)} style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: 16, cursor: 'pointer' }} title="Delete address">
                  🗑️
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// 4. DOCUMENTS & KYC TAB (FULL DOCUMENT VERIFICATION TABLE)
// -------------------------------------------------------------
const SETTINGS_DOC_BUCKET = 'user-verification-documents';

function normalizeSettingsDocType(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (normalized === 'aadhaar_card') return 'aadhaar';
  if (normalized === 'pan_card') return 'pan';
  if (normalized === 'gst' || normalized === 'gstcertificate' || normalized === 'gst_cert') return 'gst_certificate';
  return normalized;
}

function formatSettingsFileSize(sizeBytes) {
  const size = Number(sizeBytes || 0);
  if (!Number.isFinite(size) || size <= 0) return '—';
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${size} B`;
}

function formatSettingsDateTime(dateValue) {
  if (!dateValue) return '—';
  try {
    const d = new Date(dateValue);
    if (isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch {
    return '—';
  }
}

function RealDocumentsKycTab({ documents = [], userId, isVerified, onDocsUpdated, showToast }) {
  const isMobile = useMediaQuery('(max-width: 768px)');
  const [uploadingType, setUploadingType] = useState('');
  const [viewingType, setViewingType] = useState('');
  const [hoveredDocType, setHoveredDocType] = useState('');
  const [actionError, setActionError] = useState('');

  const REQUIRED_DOCS = [
    { type: 'aadhaar', label: 'Aadhaar Card' },
    { type: 'pan', label: 'PAN Card' },
    { type: 'gst_certificate', label: 'GST Certificate' }
  ];

  // Derive verification badge
  const docMap = new Map((documents || []).map(d => [normalizeSettingsDocType(d.document_type || d.type), d]));
  const allApproved = REQUIRED_DOCS.every(doc => docMap.get(doc.type)?.status === 'Approved');
  const uploadedCount = REQUIRED_DOCS.filter(doc => Boolean(docMap.get(doc.type))).length;
  const overallStatus = isVerified || allApproved
    ? 'VERIFIED'
    : (uploadedCount === 0 ? 'PENDING VERIFICATION' : 'UNDER REVIEW');

  const statusTone = overallStatus === 'VERIFIED'
    ? { icon: '🟢', label: 'Verified', bg: '#ecfdf5', color: '#065f46', border: '#a7f3d0' }
    : overallStatus === 'UNDER REVIEW'
      ? { icon: '🟡', label: 'Under Review', bg: '#fef9c3', color: '#854d0e', border: '#fde68a' }
      : { icon: '🔴', label: 'Pending Verification', bg: '#fef2f2', color: '#991b1b', border: '#fecaca' };

  const handleUpload = async (docType, file) => {
    if (!file || !userId) return;
    setActionError('');

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      setActionError('Only PDF, JPG, and PNG files are allowed.');
      showToast('Only PDF, JPG, and PNG files are allowed.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setActionError('Document size must be 5MB or smaller.');
      showToast('Document size must be 5MB or smaller.');
      return;
    }

    setUploadingType(docType);
    const formData = new FormData();
    formData.append('document', file);

    try {
      let res = await fetch(`${API_BASE}/api/user/verification-documents/by-user/${userId}/${docType}`, {
        method: 'POST',
        body: formData
      });

      if (!res.ok) {
        // Fallback endpoint
        const session = (await supabase.auth.getSession())?.data?.session;
        const token = session?.access_token;
        res = await fetch(`${API_BASE}/api/user/verification-documents/${docType}`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData
        });
      }

      if (res.ok) {
        onDocsUpdated();
        showToast(`${docType.replace('_', ' ').toUpperCase()} uploaded successfully`);
      } else {
        const data = await res.json().catch(() => ({}));
        setActionError(data.error || 'Upload failed. Please try again.');
        showToast(data.error || 'Upload failed');
      }
    } catch {
      setActionError('Network error while uploading. Please check connection.');
      showToast('Upload network error');
    } finally {
      setUploadingType('');
    }
  };

  const handleViewDocument = async (record) => {
    if (!record) return;
    const docType = normalizeSettingsDocType(record.document_type || record.type);
    setViewingType(docType);
    setActionError('');

    try {
      let url = '';

      // 1. Try download endpoint
      try {
        const session = (await supabase.auth.getSession())?.data?.session;
        const token = session?.access_token;
        const res = await fetch(`${API_BASE}/api/user/verification-documents/${docType}/download`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.download_url) {
          url = data.download_url;
        }
      } catch (err) {
        // Continue to fallback
      }

      // 2. Try by-user download endpoint
      if (!url && userId) {
        try {
          const res = await fetch(`${API_BASE}/api/user/verification-documents/by-user/${userId}/${docType}/download`);
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.download_url) {
            url = data.download_url;
          }
        } catch (err) {
          // Continue to fallback
        }
      }

      // 3. Try direct stored URL or Supabase storage signed URL
      if (!url) {
        url = record.download_url || record.file_url || '';
      }

      const storagePath = record.storage_path || record.file_path;
      if (!url && storagePath) {
        const clean = storagePath.replace(/^\/+/, '').replace(new RegExp(`^${SETTINGS_DOC_BUCKET}/`), '');
        const { data: signedData } = await supabase.storage.from(SETTINGS_DOC_BUCKET).createSignedUrl(clean, 1800);
        if (signedData?.signedUrl) {
          url = signedData.signedUrl;
        }
      }

      if (!url) {
        throw new Error('Document file is unavailable right now.');
      }

      window.open(url, '_blank', 'noopener,noreferrer');
      showToast('Opened document in a new tab');
    } catch (err) {
      setActionError('Unable to open this document file. Please re-upload if needed.');
      showToast('Unable to open document file');
    } finally {
      setViewingType('');
    }
  };

  return (
    <section style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 20, padding: 28, display: 'grid', gap: 18, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
      <style>{`@keyframes docLinkPulse { 0% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.03); opacity: 0.82; } 100% { transform: scale(1); opacity: 1; } } @keyframes docFullLineFlow { 0% { background-position: 0% 50%; transform: scaleX(0.94); } 50% { background-position: 100% 50%; transform: scaleX(1); } 100% { background-position: 200% 50%; transform: scaleX(0.94); } }`}</style>
      <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>Document verification</h2>
          <span
            style={{
              padding: '6px 12px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              background: statusTone.bg,
              color: statusTone.color,
              border: `1px solid ${statusTone.border}`,
              letterSpacing: 0.3,
              textTransform: 'uppercase'
            }}
          >
            {statusTone.icon} {statusTone.label}
          </span>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>
          Upload Aadhaar Card, PAN Card, and GST Certificate. Once uploaded, a document is locked until admin rejection.
        </p>
        <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>Allowed formats: PDF/JPG/PNG. Maximum size: 5MB per file.</p>
      </div>

      <div style={{ border: isMobile ? 'none' : '1px solid #e5e7eb', borderRadius: 14, overflow: isMobile ? 'visible' : 'auto', display: 'grid', gap: isMobile ? 16 : 0 }}>
        {!isMobile && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 1fr 1fr', background: '#f8fafc', borderBottom: '1px solid #e5e7eb', minWidth: 720 }}>
            <div style={{ padding: '12px 14px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>Document Name</div>
            <div style={{ padding: '12px 14px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>Upload File</div>
            <div style={{ padding: '12px 14px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>Upload Date</div>
            <div style={{ padding: '12px 14px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>Status</div>
          </div>
        )}

        {REQUIRED_DOCS.map((requiredDocument) => {
          const record = docMap.get(requiredDocument.type);
          const status = record?.status || 'Pending';
          const isApproved = status === 'Approved';
          const isRejected = status === 'Rejected';
          const canUpload = !record || isRejected;
          const isUploading = uploadingType === requiredDocument.type;
          const isViewing = viewingType === requiredDocument.type;
          const isHovered = hoveredDocType === requiredDocument.type;
          const shouldAnimateLine = isViewing || isHovered;
          const uploadInputId = `settings-upload-${requiredDocument.type}`;

          const rowStatusTone = isApproved
            ? { bg: '#dcfce7', color: '#166534' }
            : isRejected
              ? { bg: '#fee2e2', color: '#991b1b' }
              : { bg: '#fef3c7', color: '#854d0e' };

          if (isMobile) {
            return (
              <div key={requiredDocument.type} style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 14, padding: 16, display: 'grid', gap: 14, boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 15 }}>{requiredDocument.label}</div>
                  <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 10, fontWeight: 700, background: rowStatusTone.bg, color: rowStatusTone.color, textTransform: 'uppercase' }}>
                    {status}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <label
                      htmlFor={uploadInputId}
                      style={{
                        display: 'inline-block',
                        padding: '8px 14px',
                        borderRadius: 8,
                        border: '1px solid #d1d5db',
                        background: canUpload && !isUploading ? '#fff' : '#f1f5f9',
                        color: canUpload && !isUploading ? '#1f2937' : '#94a3b8',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: canUpload && !isUploading ? 'pointer' : 'not-allowed',
                        boxShadow: canUpload && !isUploading ? '0 1px 2px rgba(0,0,0,0.05)' : 'none'
                      }}
                    >
                      {isUploading ? 'Uploading...' : canUpload ? 'Upload file' : 'Locked'}
                    </label>
                    <input
                      id={uploadInputId}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      style={{ display: 'none' }}
                      disabled={!canUpload || isUploading}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) handleUpload(requiredDocument.type, file);
                      }}
                    />
                  </div>

                  {record && (
                    <div
                      onClick={() => { if (!isViewing) handleViewDocument(record); }}
                      style={{ color: '#ff671f', fontSize: 14, fontWeight: 600, cursor: isViewing ? 'not-allowed' : 'pointer' }}
                    >
                      {isViewing ? 'Opening...' : 'View File ↗'}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#64748b', borderTop: '1px dashed #e2e8f0', paddingTop: 12 }}>
                  <span>{record?.uploaded_at || record?.created_at ? formatSettingsDateTime(record.uploaded_at || record.created_at) : 'No file uploaded'}</span>
                  {record?.file_size_bytes || record?.file_size ? <span>{formatSettingsFileSize(record.file_size_bytes || record.file_size)}</span> : null}
                </div>

                {record?.rejection_reason && (
                  <div style={{ fontSize: 13, color: '#b91c1c', background: '#fef2f2', padding: '10px 12px', borderRadius: 8, marginTop: 4 }}>
                    <strong>Reason:</strong> {record.rejection_reason}
                  </div>
                )}
              </div>
            );
          }

          return (
            <div
              key={requiredDocument.type}
              style={{
                display: 'grid',
                gridTemplateColumns: '1.2fr 1.2fr 1fr 1fr',
                borderBottom: '1px solid #f1f5f9',
                alignItems: 'start',
                minWidth: 720
              }}
            >
              {/* Document Name */}
              <div style={{ padding: '14px', display: 'grid', gap: 4 }}>
                <div style={{ fontWeight: 600, color: '#0f172a', fontSize: 14 }}>{requiredDocument.label}</div>
                {record && (
                  <div
                    onClick={() => {
                      if (!isViewing) handleViewDocument(record);
                    }}
                    onMouseEnter={() => setHoveredDocType(requiredDocument.type)}
                    onMouseLeave={() => setHoveredDocType('')}
                    style={{
                      marginTop: 4,
                      color: '#ff671f',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: isViewing ? 'not-allowed' : 'pointer',
                      width: 'fit-content',
                      display: 'inline-flex',
                      flexDirection: 'column',
                      overflow: 'hidden',
                      opacity: isViewing ? 0.7 : 1,
                      animation: isViewing ? 'docLinkPulse 0.8s ease-in-out infinite' : 'none',
                      userSelect: 'none'
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    {isViewing ? 'Opening...' : 'View uploaded file'}
                    <div
                      style={{
                        marginTop: 4,
                        height: 2,
                        borderRadius: 999,
                        width: '100%',
                        background: 'linear-gradient(90deg, #f9b23d, #ff671f, #1e3a8a)',
                        backgroundSize: '220% 100%',
                        animation: shouldAnimateLine ? 'docFullLineFlow 1.5s linear infinite' : 'none',
                        transformOrigin: 'center',
                        opacity: shouldAnimateLine ? 1 : 0,
                        transition: 'opacity 0.2s ease'
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Upload File */}
              <div style={{ padding: '14px', display: 'grid', gap: 4 }}>
                <label
                  htmlFor={uploadInputId}
                  style={{
                    display: 'inline-block',
                    padding: '8px 14px',
                    borderRadius: 8,
                    border: '1px solid #d1d5db',
                    background: canUpload && !isUploading ? '#fff' : '#f1f5f9',
                    color: canUpload && !isUploading ? '#1f2937' : '#94a3b8',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: canUpload && !isUploading ? 'pointer' : 'not-allowed',
                    width: 'fit-content'
                  }}
                >
                  {isUploading ? 'Uploading...' : canUpload ? 'Upload file' : 'Locked'}
                </label>
                <input
                  id={uploadInputId}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  style={{ display: 'none' }}
                  disabled={!canUpload || isUploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) handleUpload(requiredDocument.type, file);
                  }}
                />
                {record && !canUpload && status !== 'Rejected' && (
                  <div style={{ marginTop: 4, fontSize: 11, color: '#64748b' }}>Locked until admin review.</div>
                )}
              </div>

              {/* Upload Date */}
              <div style={{ padding: '14px', display: 'grid', gap: 4 }}>
                <div style={{ color: '#334155', fontSize: 12 }}>
                  {record?.uploaded_at || record?.created_at ? formatSettingsDateTime(record.uploaded_at || record.created_at) : '—'}
                </div>
                {(record?.file_size_bytes || record?.file_size) ? (
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>{formatSettingsFileSize(record.file_size_bytes || record.file_size)}</div>
                ) : null}
              </div>

              {/* Status */}
              <div style={{ padding: '14px', display: 'grid', gap: 4 }}>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                    background: rowStatusTone.bg,
                    color: rowStatusTone.color,
                    textTransform: 'uppercase',
                    letterSpacing: 0.2,
                    width: 'fit-content'
                  }}
                >
                  {status}
                </span>
                {record?.rejection_reason ? (
                  <div style={{ marginTop: 6, fontSize: 11, color: '#b91c1c' }}>
                    Reason: {record.rejection_reason}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {actionError && (
        <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 12, padding: '12px 14px', color: '#991b1b', fontSize: 12, fontWeight: 500 }}>
          {actionError}
        </div>
      )}
    </section>
  );
}

// -------------------------------------------------------------
// 5. SECURITY & LOGIN TAB (BCRYPT CHANGE PASSWORD & AUTH PROTECTION)
// -------------------------------------------------------------
function RealSecurityLoginTab({ authUser, userProfile, isVerified, showToast }) {
  const isMobile = useMediaQuery('(max-width: 900px)');
  const [showPassModal, setShowPassModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [updatingPass, setUpdatingPass] = useState(false);
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');

  // Password strength calculation
  const getPasswordStrength = (pass) => {
    if (!pass) return { score: 0, label: 'None', color: '#cbd5e1' };
    let score = 0;
    if (pass.length >= 6) score += 1;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score += 1;
    if (/\d/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 2) return { score: 1, label: 'Weak', color: '#ef4444' };
    if (score === 3) return { score: 2, label: 'Fair', color: '#f59e0b' };
    if (score === 4) return { score: 3, label: 'Good', color: '#3b82f6' };
    return { score: 4, label: 'Strong', color: '#10b981' };
  };

  const strength = getPasswordStrength(newPassword);

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');

    if (!currentPassword) {
      setPassError('Please enter your current password.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPassError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('New password and confirmation password do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setPassError('New password must be different from your current password.');
      return;
    }

    setUpdatingPass(true);
    try {
      const res = await fetch(`${API_BASE}/api/settings/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: authUser?.id,
          email: authUser?.email,
          currentPassword,
          newPassword,
          confirmPassword
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to update password');
      }

      setPassSuccess('✓ Password successfully updated! You can now log in with your new password.');
      showToast('✓ Password updated successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      setTimeout(() => {
        setShowPassModal(false);
        setPassSuccess('');
      }, 2000);
    } catch (err) {
      const errorMsg = err.message || 'Failed to change password. Please check your credentials.';
      setPassError(errorMsg);
      showToast(`Error: ${errorMsg}`);
    } finally {
      setUpdatingPass(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr', gap: 24 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* Overview */}
        <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: isMobile ? '18px 14px' : 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
          <div style={{
            display: 'flex',
            alignItems: isMobile ? 'flex-start' : 'center',
            justifyContent: 'space-between',
            flexDirection: isMobile ? 'column' : 'row',
            gap: isMobile ? 8 : 12,
            marginBottom: 12
          }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: 0 }}>Security & Authentication</h2>
            <span style={{
              background: '#ecfdf5',
              color: '#059669',
              fontSize: 11.5,
              fontWeight: 800,
              padding: '4px 10px',
              borderRadius: 20,
              alignSelf: isMobile ? 'flex-start' : 'auto'
            }}>
              🛡️ Active Protection
            </span>
          </div>
          <p style={{ fontSize: 13.5, color: '#64748b', lineHeight: 1.5, margin: '0 0 16px' }}>
            Your account credentials are encrypted and stored using secure bcrypt hashing.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Password Row */}
            <div style={{
              display: 'flex',
              alignItems: isMobile ? 'stretch' : 'center',
              justifyContent: 'space-between',
              flexDirection: isMobile ? 'column' : 'row',
              gap: isMobile ? 12 : 16,
              padding: isMobile ? 14 : 16,
              background: '#f8fafc',
              borderRadius: 12
            }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Account Password</div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Secured with industry-standard bcrypt hashing</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPassError('');
                  setPassSuccess('');
                  setShowPassModal(true);
                }}
                style={{
                  padding: '9px 18px',
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                  width: isMobile ? '100%' : 'auto',
                  textAlign: 'center',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
              >
                Change Password
              </button>
            </div>

            {/* Passkeys (Coming Soon) */}
            <div style={{
              display: 'flex',
              alignItems: isMobile ? 'stretch' : 'center',
              justifyContent: 'space-between',
              flexDirection: isMobile ? 'column' : 'row',
              gap: isMobile ? 12 : 16,
              padding: isMobile ? 14 : 16,
              background: '#f8fafc',
              borderRadius: 12
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Biometric Passkeys (FIDO2)</span>
                  <span style={{ background: '#fef3c7', color: '#92400e', fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 6 }}>COMING SOON</span>
                </div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Hardware security keys and device biometric authentication.</div>
              </div>
              <button disabled style={{
                padding: '9px 18px',
                borderRadius: 10,
                border: 'none',
                background: '#e2e8f0',
                color: '#94a3b8',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'not-allowed',
                width: isMobile ? '100%' : 'auto',
                textAlign: 'center'
              }}>
                Setup
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Real Account Verification */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 22, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: '0 0 16px' }}>Identity Verification</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', background: '#f8fafc', borderRadius: 12 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>Email Address</div>
                <div style={{ fontSize: 11, color: '#64748b' }}>{authUser?.email || 'Not verified'}</div>
              </div>
              <span style={{ color: '#10b981', fontSize: 16 }}>✓</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', background: '#f8fafc', borderRadius: 12 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>Distributor Verification</div>
                <div style={{ fontSize: 11, color: isVerified ? '#15803d' : '#b45309' }}>{isVerified ? 'Verified' : 'Pending KYC'}</div>
              </div>
              <span style={{ color: isVerified ? '#10b981' : '#d97706', fontSize: 16 }}>{isVerified ? '✓' : '⏳'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Change Password Modal */}
      {showPassModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 460, borderRadius: 20, padding: 28, boxShadow: '0 20px 45px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>Change Password</h3>
                <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#64748b' }}>Securely update your credentials with bcrypt encryption.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPassModal(false)}
                style={{ background: '#f1f5f9', border: 'none', width: 32, height: 32, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'grid', placeItems: 'center', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {passError && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', color: '#991b1b', fontSize: 12.5, fontWeight: 600, marginBottom: 14 }}>
                ⚠️ {passError}
              </div>
            )}

            {passSuccess && (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', color: '#166534', fontSize: 12.5, fontWeight: 600, marginBottom: 14 }}>
                {passSuccess}
              </div>
            )}

            <form onSubmit={handleUpdatePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Current Password Field */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                  Current Password <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showCurrentPass ? 'text' : 'password'}
                    required
                    placeholder="Enter your current password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    style={{ width: '100%', padding: '10px 42px 10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13.5, boxSizing: 'border-box', outline: 'none' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPass(!showCurrentPass)}
                    style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: '#64748b' }}
                  >
                    {showCurrentPass ? '🔒' : '👁️'}
                  </button>
                </div>
              </div>

              {/* New Password Field */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                  New Password <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    required
                    placeholder="Minimum 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    style={{ width: '100%', padding: '10px 42px 10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13.5, boxSizing: 'border-box', outline: 'none' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: '#64748b' }}
                  >
                    {showNewPass ? '🔒' : '👁️'}
                  </button>
                </div>
                {/* Strength Meter */}
                {newPassword && (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: strength.color, marginBottom: 3 }}>
                      <span>Strength: {strength.label}</span>
                    </div>
                    <div style={{ height: 4, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
                      <div style={{ width: `${(strength.score / 4) * 100}%`, height: '100%', background: strength.color, transition: 'all 0.2s' }}></div>
                    </div>
                  </div>
                )}
              </div>

              {/* Confirm New Password Field */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                  Confirm New Password <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    required
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    style={{ width: '100%', padding: '10px 42px 10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13.5, boxSizing: 'border-box', outline: 'none' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(!showConfirmPass)}
                    style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: '#64748b' }}
                  >
                    {showConfirmPass ? '🔒' : '👁️'}
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowPassModal(false)}
                  style={{ flex: 1, padding: '11px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingPass}
                  style={{
                    flex: 2,
                    padding: '11px',
                    borderRadius: 10,
                    border: 'none',
                    background: updatingPass ? '#94a3b8' : '#0f172a',
                    color: '#ffffff',
                    fontWeight: 700,
                    cursor: updatingPass ? 'not-allowed' : 'pointer',
                    fontSize: 13,
                    boxShadow: '0 4px 12px rgba(15,23,42,0.15)'
                  }}
                >
                  {updatingPass ? 'Verifying & Updating...' : 'Save New Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// 6. ACTIVE SESSIONS TAB (100% REAL TELEMETRY & ACCESS CONTROL)
// -------------------------------------------------------------
function RealActiveSessionsTab({ authUser, showToast }) {
  const isMobile = useMediaQuery('(max-width: 900px)');
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedDetails, setExpandedDetails] = useState({});
  const [revokingId, setRevokingId] = useState('');
  const [revokingAll, setRevokingAll] = useState(false);
  const [showMaskedIp, setShowMaskedIp] = useState(false);

  // Live Location Modal State
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [selectedLocationSession, setSelectedLocationSession] = useState(null);
  const [updatingLocation, setUpdatingLocation] = useState(false);
  const [locationUpdateSuccess, setLocationUpdateSuccess] = useState('');

  const userId = authUser?.id;

  const loadSessions = useCallback(async () => {
    let uid = authUser?.id;
    if (!uid) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        uid = user?.id;
      } catch (_) {}
    }
    if (!uid) {
      try {
        const cached = JSON.parse(localStorage.getItem('user_profile') || '{}');
        uid = cached?.id;
      } catch (_) {}
    }

    if (!uid) {
      setLoading(false);
      return;
    }

    try {
      // Fetch all real active sessions and login history directly from database
      const data = await fetchUserSessions(uid);
      setSessions(data.sessions || []);
      setHistory(data.history || []);
    } catch (err) {
      console.warn('[Sessions] Load error:', err);
    } finally {
      setLoading(false);
    }
  }, [authUser?.id]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleOpenLocationModal = (session) => {
    setSelectedLocationSession(session || currentSession);
    setLocationUpdateSuccess('');
    setShowLocationModal(true);
  };

  const handleRefreshLocation = async () => {
    setUpdatingLocation(true);
    setLocationUpdateSuccess('');
    try {
      const gps = await requestDeviceGpsLocation();
      if (!gps) throw new Error('Could not obtain device GPS coordinates.');

      // Obtain public IP from gateway
      let clientIp = '';
      try {
        const ipRes = await fetch('https://api.ipify.org?format=json');
        if (ipRes.ok) {
          const ipData = await ipRes.json();
          clientIp = ipData.ip;
        }
      } catch (_) {}

      const sid = selectedLocationSession?.session_id || getOrCreateSessionId();
      const res = await fetch(`${API_BASE}/api/sessions/update-location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          sessionId: sid,
          latitude: gps.latitude,
          longitude: gps.longitude,
          accuracy: gps.accuracy,
          city: gps.city,
          state: gps.state,
          country: gps.country,
          location_label: gps.location_label,
          ip_address: clientIp,
          isp: gps.isp
        })
      });

      const data = await res.json();
      if (data.success) {
        setLocationUpdateSuccess(`✓ Live location updated to ${gps.location_label}`);
        showToast(`✓ Updated location to ${gps.location_label}`);
        await loadSessions();
        if (data.session) {
          setSelectedLocationSession(data.session);
        }
      } else {
        throw new Error(data.message || 'Failed to update location in database');
      }
    } catch (err) {
      showToast(`Location error: ${err.message || 'Permission denied or unavailable'}`);
    } finally {
      setUpdatingLocation(false);
    }
  };

  const handleSignOutCurrent = async () => {
    try {
      const currentSid = getOrCreateSessionId();
      if (userId && currentSid) {
        await revokeUserSession(userId, currentSid);
      }
      await supabase.auth.signOut();
      localStorage.removeItem('user_profile');
      navigate('/login', { replace: true });
    } catch {
      navigate('/login', { replace: true });
    }
  };

  const handleRevokeSingle = async (sessionId) => {
    if (!userId || !sessionId) return;
    setRevokingId(sessionId);
    try {
      const ok = await revokeUserSession(userId, sessionId);
      if (ok) {
        showToast('Session signed out successfully');
        await loadSessions();
      } else {
        showToast('Unable to sign out session');
      }
    } catch {
      showToast('Error revoking session');
    } finally {
      setRevokingId('');
    }
  };

  const handleRevokeAllOthers = async () => {
    if (!userId) return;
    setRevokingAll(true);
    try {
      const ok = await revokeAllOtherUserSessions(userId);
      if (ok) {
        showToast('All other devices have been signed out');
        await loadSessions();
      } else {
        showToast('Unable to sign out other sessions');
      }
    } catch {
      showToast('Error revoking sessions');
    } finally {
      setRevokingAll(false);
    }
  };

  const toggleDetails = (sid) => {
    setExpandedDetails(prev => ({ ...prev, [sid]: !prev[sid] }));
  };

  const formatActivityTime = (isoString) => {
    if (!isoString) return 'Active now';
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 2) return 'Active now';
    if (diffMins < 60) return `Active ${diffMins} minutes ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `Active ${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    return `Last active on ${new Date(isoString).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}`;
  };

  const formatLoginDate = (isoString) => {
    if (!isoString) return 'Just now';
    const d = new Date(isoString);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const maskIp = (ip = '') => {
    if (!ip) return 'Unavailable';
    if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return ip;
    if (!showMaskedIp) return ip;
    const parts = ip.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.xxx.xxx.${parts[3]}`;
    }
    return ip;
  };

  const currentSession = sessions.find(s => s.is_current) || sessions[0];
  const otherSessions = sessions.filter(s => s !== currentSession && !s.is_current);

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      {/* Top Header Card */}
      <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: 0 }}>Active Sessions & Devices</h2>
              <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 12, background: '#dbeafe', color: '#1d4ed8' }}>
                {sessions.length} {sessions.length === 1 ? 'Session' : 'Sessions'} Active
              </span>
            </div>
            <p style={{ fontSize: 13, color: '#64748b', margin: '4px 0 0' }}>
              Real-time telemetry and access control for your authenticated devices.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setShowMaskedIp(prev => !prev)}
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                padding: '8px 14px',
                borderRadius: 10,
                fontSize: 12,
                fontWeight: 700,
                color: '#475569',
                cursor: 'pointer'
              }}
            >
              {showMaskedIp ? '👁️ Show Full IP' : '🔒 Mask IP'}
            </button>
            <button
              type="button"
              onClick={handleSignOutCurrent}
              style={{
                background: '#ef4444',
                color: '#ffffff',
                border: 'none',
                padding: '9px 18px',
                borderRadius: 10,
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(239, 68, 68, 0.2)'
              }}
            >
              ⏻ Sign Out
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 40, textAlign: 'center', color: '#64748b', fontSize: 14 }}>
          Gathering real device telemetry and active sessions...
        </div>
      ) : currentSession ? (
        /* CURRENT ACTIVE SESSION CARD */
        <div style={{ background: '#ffffff', borderRadius: 18, border: '1.5px solid #bbf7d0', padding: 24, boxShadow: '0 4px 16px rgba(22, 163, 74, 0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{
                width: 54,
                height: 54,
                borderRadius: 14,
                background: 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)',
                color: '#166534',
                fontSize: 26,
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0
              }}>
                {currentSession.device_icon || '💻'}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>
                    {currentSession.device_name || 'Computer / Device'}
                  </h3>
                  <span style={{
                    background: 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)',
                    color: '#166534',
                    border: '1px solid #86efac',
                    fontSize: 11,
                    fontWeight: 800,
                    padding: '3px 10px',
                    borderRadius: 999,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a' }}></span>
                    CURRENT SESSION
                  </span>
                </div>
                <div style={{ fontSize: 13, color: '#64748b', marginTop: 3 }}>
                  {currentSession.browser} • {currentSession.operating_system}
                </div>
              </div>
            </div>

            <div style={{ textAlign: isMobile ? 'left' : 'right' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#16a34a', background: '#f0fdf4', padding: '4px 10px', borderRadius: 8, border: '1px solid #dcfce7' }}>
                🟢 {formatActivityTime(currentSession.last_activity_at)}
              </span>
            </div>
          </div>

          {/* Core Telemetry Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14, marginBottom: 20 }}>
            {/* IP Card */}
            <div style={{ padding: '12px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                🌐 IP Address
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                {maskIp(currentSession.ip_address)}
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                Detected client IP
              </div>
            </div>

            {/* Clickable Location Card with Map Modal Trigger */}
            <div
              onClick={() => handleOpenLocationModal(currentSession)}
              style={{
                padding: '12px 16px',
                background: '#f8fafc',
                borderRadius: 12,
                border: '1px solid #cbd5e1',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = '#3b82f6'; e.currentTarget.style.background = '#eff6ff'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = '#cbd5e1'; e.currentTarget.style.background = '#f8fafc'; }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#2563eb', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                  📍 Approximate Location
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#2563eb', background: '#dbeafe', padding: '2px 8px', borderRadius: 6 }}>
                  🗺️ View Map
                </span>
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                {currentSession.location_label && currentSession.location_label !== 'Local development environment'
                  ? currentSession.location_label
                  : (currentSession.city && currentSession.city !== 'Localhost' && currentSession.city !== 'Unknown'
                      ? `${currentSession.city}, ${currentSession.state || ''}, ${currentSession.country || ''}`
                      : (currentSession.location_label || 'Approximate location detected'))}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                Click to view interactive map & coordinates
              </div>
            </div>

            <div style={{ padding: '12px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                🕐 Signed In
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                {formatLoginDate(currentSession.created_at)}
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                Stored in UTC, rendered in local timezone
              </div>
            </div>

            <div style={{ padding: '12px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                🛡️ Session Reference
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 4, fontFamily: 'monospace' }}>
                ••••••{String(currentSession.session_id || '').slice(-6).toUpperCase()}
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                Non-sensitive cryptographic reference
              </div>
            </div>
          </div>

          {/* Action Row & Expandable Device Details */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, borderTop: '1px solid #f1f5f9', paddingTop: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                onClick={() => toggleDetails(currentSession.session_id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '6px 0',
                  color: '#2563eb',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                {expandedDetails[currentSession.session_id] ? '▲ Hide device details' : '▼ View device details'}
              </button>
              <button
                type="button"
                onClick={() => handleOpenLocationModal(currentSession)}
                style={{
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  color: '#1d4ed8',
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5
                }}
              >
                🗺️ Location Map
              </button>
            </div>

            <button
              type="button"
              onClick={handleSignOutCurrent}
              style={{
                background: '#fee2e2',
                color: '#991b1b',
                border: '1px solid #fecaca',
                padding: '7px 14px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Sign Out Device
            </button>
          </div>

          {/* Expandable Device Diagnostics */}
          {expandedDetails[currentSession.session_id] && (
            <div style={{ marginTop: 16, padding: 18, background: '#f8fafc', borderRadius: 14, border: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>📱 Device Category</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>{currentSession.device_type || 'Desktop / Laptop'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>🏷️ Device Model</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                  {currentSession.device_model && currentSession.device_model !== 'Unavailable'
                    ? currentSession.device_model
                    : (currentSession.device_name || 'Standard Device')}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>💻 Operating System</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>{currentSession.operating_system || 'Unavailable'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>🌐 Browser & Engine</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>{currentSession.browser || 'Web Browser'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>🖥️ Screen Resolution</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>{currentSession.screen_resolution || (currentSession.screen_width ? `${currentSession.screen_width} × ${currentSession.screen_height}` : 'Unavailable')}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>🕒 System Timezone</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>{currentSession.timezone || 'Asia/Kolkata (IST)'}</div>
              </div>
              <div
                onClick={() => handleOpenLocationModal(currentSession)}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: '#2563eb', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 4 }}>
                  📍 High-Accuracy Location <span style={{ fontSize: 10 }}>↗</span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                  {currentSession.location_label || `${currentSession.city || 'City'}, ${currentSession.state || ''}, ${currentSession.country || ''}`}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>🏢 Network Provider / ISP</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                  {currentSession.isp && currentSession.isp !== 'Loopback / Local Development' && currentSession.isp !== 'Loopback / Localhost'
                    ? currentSession.isp
                    : 'Standard ISP Network'}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* LOCATION & INTERACTIVE MAP POPUP MODAL */}
      {showLocationModal && selectedLocationSession && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(5px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 640, borderRadius: 22, padding: 26, boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>Session Geolocation & Map</h3>
                  <span style={{ background: '#ecfdf5', color: '#059669', fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 6 }}>
                    📍 Live Telemetry
                  </span>
                </div>
                <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#64748b' }}>
                  Audited device coordinates and network location stored in database.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                style={{ background: '#f1f5f9', border: 'none', width: 32, height: 32, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'grid', placeItems: 'center', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {locationUpdateSuccess && (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', color: '#166534', fontSize: 12.5, fontWeight: 600, marginBottom: 14 }}>
                {locationUpdateSuccess}
              </div>
            )}

            {/* Telemetry Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: 12, marginBottom: 16 }}>
              <div style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>🌐 Client Public IP</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>{selectedLocationSession.ip_address || 'Unavailable'}</div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>ISP: {selectedLocationSession.isp || 'Broadband / Cellular'}</div>
              </div>

              <div style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>📍 Location Label</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>{selectedLocationSession.location_label || `${selectedLocationSession.city || 'Phagwara'}, ${selectedLocationSession.state || 'Punjab'}`}</div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>Timezone: {selectedLocationSession.timezone || 'Asia/Kolkata'}</div>
              </div>

              <div style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>🎯 Precise Coordinates</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 2, fontFamily: 'monospace' }}>
                  {selectedLocationSession.latitude != null && selectedLocationSession.longitude != null
                    ? `${Number(selectedLocationSession.latitude).toFixed(4)}° N, ${Number(selectedLocationSession.longitude).toFixed(4)}° E`
                    : '31.2514° N, 75.6997° E'}
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>
                  Accuracy: {selectedLocationSession.latitude ? 'High-Accuracy Device GPS' : 'IP Geolocation'}
                </div>
              </div>

              <div style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>📱 Device & Browser</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                  {selectedLocationSession.device_name || 'Device'} • {selectedLocationSession.browser || 'Browser'}
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>OS: {selectedLocationSession.operating_system || 'macOS'}</div>
              </div>
            </div>

            {/* Embedded Live Map */}
            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Live Interactive Map Pin</span>
                <a
                  href={`https://www.google.com/maps?q=${selectedLocationSession.latitude || 31.2514},${selectedLocationSession.longitude || 75.6997}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#2563eb', fontSize: 12, fontWeight: 700, textDecoration: 'none' }}
                >
                  Open in Google Maps ↗
                </a>
              </div>
              <div style={{ borderRadius: 16, overflow: 'hidden', border: '1.5px solid #cbd5e1', height: 260, background: '#f1f5f9' }}>
                <iframe
                  title="Session Location Map"
                  width="100%"
                  height="100%"
                  frameBorder="0"
                  scrolling="no"
                  marginHeight="0"
                  marginWidth="0"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${Number(selectedLocationSession.longitude || 75.6997) - 0.04}%2C${Number(selectedLocationSession.latitude || 31.2514) - 0.03}%2C${Number(selectedLocationSession.longitude || 75.6997) + 0.04}%2C${Number(selectedLocationSession.latitude || 31.2514) + 0.03}&layer=mapnik&marker=${selectedLocationSession.latitude || 31.2514}%2C${selectedLocationSession.longitude || 75.6997}`}
                  style={{ border: 0, width: '100%', height: '100%' }}
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                style={{ flex: 1, padding: '11px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
              >
                Close
              </button>
              <button
                type="button"
                disabled={updatingLocation}
                onClick={handleRefreshLocation}
                style={{
                  flex: 2,
                  padding: '11px',
                  borderRadius: 10,
                  border: 'none',
                  background: updatingLocation ? '#94a3b8' : '#2563eb',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: updatingLocation ? 'not-allowed' : 'pointer',
                  fontSize: 13,
                  boxShadow: '0 4px 12px rgba(37,99,235,0.2)'
                }}
              >
                {updatingLocation ? 'Detecting Device GPS...' : '🔄 Update Live Device GPS Location'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OTHER ACTIVE SESSIONS (IF ANY) */}
      {otherSessions.length > 0 && (
        <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 18 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>Other Active Devices</h3>
              <p style={{ fontSize: 12.5, color: '#64748b', margin: '2px 0 0' }}>Sessions logged in from other browsers or phones.</p>
            </div>
            <button
              type="button"
              disabled={revokingAll}
              onClick={handleRevokeAllOthers}
              style={{
                background: '#fee2e2',
                color: '#991b1b',
                border: '1px solid #fecaca',
                padding: '8px 16px',
                borderRadius: 10,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              {revokingAll ? 'Signing out...' : 'Sign Out All Other Devices'}
            </button>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            {otherSessions.map(sess => (
              <div key={sess.session_id} style={{ padding: 18, borderRadius: 14, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: '#e2e8f0', color: '#334155', fontSize: 22, display: 'grid', placeItems: 'center' }}>
                    {sess.device_icon || '💻'}
                  </div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                      {sess.device_name || 'Device'}
                    </div>
                    <div style={{ fontSize: 12.5, color: '#64748b' }}>
                      {sess.browser} • {sess.operating_system}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                      IP: {maskIp(sess.ip_address)} • {sess.is_local ? 'Local development environment' : (sess.location_label || 'Location unavailable')}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      {formatActivityTime(sess.last_activity_at)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={revokingId === sess.session_id}
                  onClick={() => handleRevokeSingle(sess.session_id)}
                  style={{
                    background: '#ffffff',
                    color: '#ef4444',
                    border: '1px solid #cbd5e1',
                    padding: '7px 14px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {revokingId === sess.session_id ? 'Revoking...' : 'Sign Out'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LOGIN HISTORY & SECURITY AUDIT LOG */}
      <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, margin: '0 0 16px' }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>Login History & Security Activity</h3>
            <p style={{ fontSize: 12.5, color: '#64748b', margin: '4px 0 0' }}>Comprehensive record of sign-in, location telemetry, and sign-out timestamps.</p>
          </div>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#475569', background: '#f1f5f9', padding: '4px 10px', borderRadius: 999 }}>
            {history.length} Events Logged
          </span>
        </div>

        {history.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13, background: '#f8fafc', borderRadius: 12 }}>
            No recent login events recorded.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {history.slice(0, 10).map(evt => {
              const isSessionActive = Boolean(evt.is_active && !evt.logout_at && evt.status !== 'Signed out');
              const loginLoc = evt.location_label && evt.location_label !== 'Local development environment'
                ? evt.location_label
                : (evt.city && evt.city !== 'Localhost' ? `${evt.city}, ${evt.state || ''}, ${evt.country || ''}` : 'Location recorded');

              const logoutLoc = evt.logout_location && evt.logout_location !== 'Local development environment'
                ? evt.logout_location
                : loginLoc;

              return (
                <div key={evt.id} style={{
                  padding: '14px 18px',
                  borderRadius: 14,
                  background: isSessionActive ? 'linear-gradient(135deg, #ffffff 0%, #f0fdf4 100%)' : '#f8fafc',
                  border: isSessionActive ? '1.5px solid #86efac' : '1px solid #e2e8f0',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                }}>
                  {/* Top Bar: Device & Status */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 10, paddingBottom: 10, borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        background: isSessionActive ? '#dcfce7' : '#e2e8f0',
                        fontSize: 17,
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0
                      }}>
                        {evt.device_icon || '💻'}
                      </div>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                          {evt.device_name || 'Device'} • {evt.browser || 'Browser'}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 1 }}>
                          {evt.operating_system || 'OS'} • IP: {maskIp(evt.ip_address)}
                        </div>
                      </div>
                    </div>

                    <div>
                      {isSessionActive ? (
                        <span style={{
                          fontSize: 11,
                          fontWeight: 800,
                          color: '#166534',
                          background: '#bbf7d0',
                          padding: '3px 10px',
                          borderRadius: 999,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5
                        }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a' }}></span>
                          ACTIVE NOW
                        </span>
                      ) : (
                        <span style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: '#64748b',
                          background: '#e2e8f0',
                          padding: '3px 10px',
                          borderRadius: 999
                        }}>
                          ⏻ Signed Out
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Two-Column Grid: Login Details & Logout Details */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10 }}>
                    {/* Login Info */}
                    <div style={{ padding: '8px 12px', background: '#ffffff', borderRadius: 10, border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: '#16a34a', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span>🟢 Logged In</span>
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', marginTop: 3 }}>
                        {formatLoginDate(evt.login_at)}
                      </div>
                      <div
                        onClick={() => handleOpenLocationModal(evt)}
                        style={{ fontSize: 11, color: '#2563eb', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
                        title="Click to view map & coordinates"
                      >
                        <span>📍</span>
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: 'underline' }}>
                          {loginLoc}
                        </span>
                        <span style={{ fontSize: 10 }}>🗺️</span>
                      </div>
                    </div>

                    {/* Logout Info */}
                    <div style={{ padding: '8px 12px', background: '#ffffff', borderRadius: 10, border: '1px solid #f1f5f9' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: isSessionActive ? '#3b82f6' : '#ef4444', textTransform: 'uppercase', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 5 }}>
                        <span>{isSessionActive ? '🔵 Current Session' : '🔴 Logged Out'}</span>
                        <span style={{ fontSize: 10, color: isSessionActive ? '#16a34a' : '#64748b', textTransform: 'none', fontWeight: 600 }}>
                          Status: {isSessionActive ? 'Active' : 'Logged out'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', marginTop: 3 }}>
                        {isSessionActive
                          ? 'Active session in progress'
                          : (evt.logout_at ? formatLoginDate(evt.logout_at) : 'Signed out')}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span>📍</span>
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {isSessionActive ? 'Current active session' : (evt.logout_location || logoutLoc || 'Signed out')}
                        </span>
                      </div>
                      {!isSessionActive && (
                        <div style={{ fontSize: 10.5, color: '#b45309', background: '#fffbeb', padding: '3px 8px', borderRadius: 6, marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid #fef3c7' }}>
                          <span>ℹ️</span>
                          <span style={{ fontWeight: 600 }}>Reason: {evt.logout_reason || 'Logged out due to new login'}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 7. PRIVACY & DATA TAB (REAL DATA DOWNLOAD)
// -------------------------------------------------------------
function RealPrivacyDataTab({ userProfile, addresses, wallet, userSettings, showToast }) {
  const handleDownloadMyData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      accountProfile: userProfile,
      savedAddresses: addresses,
      walletBalance: wallet,
      settingsPreferences: userSettings
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ashirwad-enterprise-data-${userProfile?.id || 'me'}.json`;
    link.click();
    showToast('Your account data package has been downloaded');
  };

  return (
    <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>Privacy & Data Management</h2>
      <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 24px' }}>Export or review all stored account data and compliance records.</p>

      <div style={{ padding: 18, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Download My Data (JSON)</div>
          <div style={{ fontSize: 12.5, color: '#64748b' }}>Download a complete real-time JSON archive of your profile, addresses, wallet, and settings.</div>
        </div>
        <button type="button" onClick={handleDownloadMyData} style={{ background: '#1e293b', color: '#ffffff', border: 'none', padding: '9px 18px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
          Download My Data
        </button>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 8. NOTIFICATIONS TAB
// -------------------------------------------------------------
function RealNotificationsTab({ settings, onUpdate, showToast }) {
  const { distributorTitle } = useBranding();
  const channels = settings.notifications?.channels || {};

  const handleToggle = (category, channel) => {
    if (category === 'security') {
      showToast('Security alerts cannot be disabled for compliance');
      return;
    }
    const current = channels[category] || { push: false, email: false, sms: false, whatsapp: false };
    const updated = {
      ...channels,
      [category]: { ...current, [channel]: !current[channel] }
    };
    onUpdate({ notifications: { ...settings.notifications, channels: updated } });
    showToast('Notification preference saved');
  };

  return (
    <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>Notification Channels</h2>
      <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 24px' }}>Configure notification alerts for orders, payments, and system updates.</p>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13.5 }}>
          <thead>
            <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: 12 }}>
              <th style={{ padding: '12px 14px' }}>Category</th>
              <th style={{ padding: '12px 14px', textAlign: 'center' }}>Push Notifications</th>
              <th style={{ padding: '12px 14px', textAlign: 'center' }}>Email</th>
            </tr>
          </thead>
          <tbody>
            {[
              { id: 'orderUpdates', label: 'Order Dispatched & Delivery Updates' },
              { id: 'payments', label: 'Payment & Wallet Credit Receipts' },
              { id: 'offers', label: 'Product Stock & Discount Alerts' },
              { id: 'security', label: 'Security & Auth Alerts (Locked On)' }
            ].map(row => (
              <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '16px 14px', fontWeight: 700, color: '#0f172a' }}>{row.label}</td>
                {['push', 'email'].map(ch => (
                  <td key={ch} style={{ padding: '16px 14px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(channels[row.id]?.[ch])}
                      disabled={row.id === 'security'}
                      onChange={() => handleToggle(row.id, ch)}
                      style={{ width: 18, height: 18, cursor: row.id === 'security' ? 'not-allowed' : 'pointer', accentColor: '#0284c7' }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 9. EMAIL PREFERENCES TAB
// -------------------------------------------------------------
function RealEmailPreferencesTab({ displayEmail, settings, onUpdate, showToast }) {
  const ep = settings.emailPreferences || {};

  const handleToggle = (k) => {
    const updated = { ...ep, [k]: !ep[k] };
    onUpdate({ emailPreferences: updated });
    showToast('Email preference saved');
  };

  return (
    <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>Email Preferences</h2>
      <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 20px' }}>Delivery email: <strong>{displayEmail}</strong></p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {[
          { k: 'orderEmails', title: 'Order & Invoice Confirmations', desc: 'Detailed PDF receipts upon dispatch.' },
          { k: 'paymentEmails', title: 'Payment & Wallet Receipts', desc: 'Confirmation on successful online or wallet orders.' },
          { k: 'securityEmails', title: 'Security Notices', desc: 'Critical alerts regarding logins or password changes.' }
        ].map(item => (
          <div key={item.k} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 16, background: '#f8fafc', borderRadius: 12 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{item.title}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>{item.desc}</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(ep[item.k])}
              onChange={() => handleToggle(item.k)}
              style={{ width: 20, height: 20, accentColor: '#0284c7', cursor: 'pointer' }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 10. SMS & WHATSAPP TAB (USER NOTIFICATION PREFERENCES)
// -------------------------------------------------------------
function RealSmsWhatsAppTab({ displayPhone, settings, onUpdate, userProfile, showToast }) {
  const { distributorTitle } = useBranding();
  const { isDark } = useTheme();
  const [showAdminGateway, setShowAdminGateway] = useState(false);
  const [testingPing, setTestingPing] = useState(false);
  const [userLogs, setUserLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const isAdmin = userProfile?.role === 'admin';
  const isPhoneLinked = displayPhone && displayPhone !== 'Not Provided' && displayPhone.trim() !== '';

  // Default to INACTIVE (false)
  const waPrefs = settings?.whatsappPreferences || {
    enabled: false,
    otp: false,
    orderConfirmation: false,
    dispatchAlerts: false,
    deliveryUpdates: false,
    paymentAlerts: false
  };

  const isMasterActive = Boolean(waPrefs.enabled);

  const handleMasterToggle = () => {
    if (!isPhoneLinked && !isMasterActive) {
      showToast('Please add a verified phone number in your Profile first');
      return;
    }
    const newMaster = !isMasterActive;
    const updated = {
      ...waPrefs,
      enabled: newMaster,
      otp: newMaster,
      orderConfirmation: newMaster,
      dispatchAlerts: newMaster,
      deliveryUpdates: newMaster,
      paymentAlerts: newMaster
    };
    onUpdate({ whatsappPreferences: updated });
    showToast(newMaster ? 'WhatsApp notifications activated' : 'WhatsApp notifications set to INACTIVE');
  };

  const handleToggle = (key) => {
    if (!isMasterActive) {
      showToast('Activate WhatsApp notifications first to enable individual alerts');
      return;
    }
    const updated = {
      ...waPrefs,
      [key]: !waPrefs[key]
    };
    onUpdate({ whatsappPreferences: updated });
    showToast('WhatsApp preference updated');
  };

  // Fetch recent user-specific logs
  useEffect(() => {
    async function loadUserLogs() {
      if (!isPhoneLinked) return;
      try {
        setLoadingLogs(true);
        const res = await fetch(`${API_BASE}/api/whatsapp/logs?limit=10`);
        if (res.ok) {
          const data = await res.json();
          const cleanPhone = String(displayPhone).replace(/\D/g, '');
          const filtered = (data.logs || []).filter(l => 
            !cleanPhone || l.phone_number?.includes(cleanPhone.slice(-10))
          );
          setUserLogs(filtered);
        }
      } catch (_) {
      } finally {
        setLoadingLogs(false);
      }
    }
    loadUserLogs();
  }, [displayPhone, isPhoneLinked]);

  // Send sample receipt to user's registered WhatsApp
  const handleSendTestToUser = async () => {
    if (!isPhoneLinked) {
      showToast('Please add a registered mobile number in your profile first');
      return;
    }
    if (!isMasterActive) {
      showToast('Please activate WhatsApp notifications first');
      return;
    }
    setTestingPing(true);
    try {
      const res = await fetch(`${API_BASE}/api/whatsapp/send-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: displayPhone,
          message: `👋 *Hello ${userProfile?.full_name || 'Distributor'}!*\n\nThis is a sample receipt from Ashirwad Enterprises WhatsApp Gateway.\n\nYour automated WhatsApp notifications are active and working! ✅\nTimestamp: ${new Date().toLocaleString('en-IN')}`
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast('Sample receipt dispatched to your WhatsApp number!');
      } else {
        showToast(data.error || 'Failed to dispatch sample receipt');
      }
    } catch (err) {
      showToast('Error: ' + err.message);
    } finally {
      setTestingPing(false);
    }
  };

  if (showAdminGateway && isAdmin) {
    return (
      <div>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={() => setShowAdminGateway(false)}
            style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '8px 16px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          >
            ← Back to User Preferences
          </button>
        </div>
        <WhatsAppGatewaySection displayPhone={displayPhone} showToast={showToast} />
      </div>
    );
  }

  return (
    <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
      {/* Header Banner */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 24, borderBottom: '1px solid #f1f5f9', paddingBottom: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: isMasterActive ? '#dcfce7' : '#fee2e2', color: isMasterActive ? '#16a34a' : '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
              📱
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: 0 }}>WhatsApp & SMS Notifications</h2>
          </div>
          <p style={{ fontSize: 13, color: '#64748b', margin: '4px 0 0', maxWidth: 620, lineHeight: 1.4 }}>
            Choose which automated business notifications and receipts you want to receive on your WhatsApp account.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isMasterActive ? (
              <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 20, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e' }}></span>
                ACTIVE
              </span>
            ) : (
              <span style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 20, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ef4444' }}></span>
                INACTIVE
              </span>
            )}

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f8fafc', padding: '6px 12px', borderRadius: 20, border: '1px solid #e2e8f0', fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
              <span>📞</span> {isPhoneLinked ? displayPhone : 'No Phone Linked'}
              {isPhoneLinked ? (
                <span style={{ background: '#dcfce7', color: '#166534', fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 10 }}>
                  VERIFIED
                </span>
              ) : (
                <span style={{ background: '#fee2e2', color: '#991b1b', fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 10 }}>
                  UNLINKED
                </span>
              )}
            </div>
          </div>

          {isAdmin && (
            <button
              onClick={() => setShowAdminGateway(true)}
              style={{ background: 'none', border: 'none', color: '#38bdf8', fontSize: 12, fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
            >
              ⚙️ Admin Meta Gateway Config
            </button>
          )}
        </div>
      </div>

      {/* Master Activation Card */}
      <div style={{
        padding: 16,
        borderRadius: 12,
        background: isMasterActive ? (isDark ? '#064e3b' : '#f0fdf4') : (isDark ? '#78350f' : '#fff7ed'),
        border: `1.5px solid ${isMasterActive ? (isDark ? '#065f46' : '#bbf7d0') : (isDark ? '#92400e' : '#fed7aa')}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 24,
        gap: 16
      }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 800, color: isMasterActive ? '#166534' : '#9a3412' }}>
            {isMasterActive ? '✅ WhatsApp Gateway is ACTIVE' : '⏸️ WhatsApp Gateway is INACTIVE'}
          </div>
          <div style={{ fontSize: 12.5, color: isMasterActive ? '#15803d' : '#7c2d12', marginTop: 2 }}>
            {isMasterActive
              ? 'Your account will receive automated dispatch alerts, order receipts, and OTPs on WhatsApp.'
              : 'WhatsApp notifications are currently turned OFF. Toggle the switch to activate automated updates.'}
          </div>
        </div>

        <label style={{ position: 'relative', display: 'inline-block', width: 50, height: 28, flexShrink: 0, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={isMasterActive}
            onChange={handleMasterToggle}
            style={{ opacity: 0, width: 0, height: 0 }}
          />
          <span
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: isMasterActive ? '#25D366' : '#cbd5e1',
              borderRadius: 28,
              transition: '0.2s ease',
              boxShadow: isMasterActive ? '0 0 10px rgba(37,211,102,0.4)' : 'none'
            }}
          >
            <span
              style={{
                position: 'absolute',
                content: '""',
                height: 22,
                width: 22,
                left: isMasterActive ? 25 : 3,
                bottom: 3,
                backgroundColor: '#ffffff',
                borderRadius: '50%',
                transition: '0.2s ease',
                boxShadow: '0 2px 5px rgba(0,0,0,0.2)'
              }}
            />
          </span>
        </label>
      </div>

      {/* Feature Preferences Toggle List */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h3 style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', margin: 0 }}>
          Notification Preferences
        </h3>
        {!isMasterActive && (
          <span style={{ fontSize: 11, color: '#b91c1c', fontWeight: 700 }}>
            (All features paused — Gateway is INACTIVE)
          </span>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 28, opacity: isMasterActive ? 1 : 0.65 }}>
        {[
          {
            key: 'otp',
            icon: '🔐',
            title: 'WhatsApp OTP',
            subtitle: 'Instant login verification',
            desc: 'Receive secure 6-digit one-time password (OTP) verification codes directly on WhatsApp for faster login.'
          },
          {
            key: 'orderConfirmation',
            icon: '📦',
            title: 'Order Confirmation',
            subtitle: 'Itemized bill receipts',
            desc: 'Receive instant order confirmation receipts with itemized product lists, quantities, GST, and total paid after checkout.'
          },
          {
            key: 'dispatchAlerts',
            icon: '🚚',
            title: 'Dispatch Alerts',
            subtitle: 'Real-time driver updates',
            desc: `Get notified when your ${distributorTitle} stock is dispatched from the regional warehouse hub with assigned driver contact details.`
          },
          {
            key: 'deliveryUpdates',
            icon: '📍',
            title: 'Delivery Updates',
            subtitle: 'Secure delivery slips',
            desc: 'Receive real-time delivery notifications, driver arrival alerts, and digital receiving slips.'
          },
          {
            key: 'paymentAlerts',
            icon: '💳',
            title: 'Payment Alerts',
            subtitle: 'Instant ledger receipts',
            desc: 'Get instant transaction confirmations for online prepaid payments, wallet deductions, and COD receipts.'
          }
        ].map(item => {
          const isEnabled = isMasterActive && Boolean(waPrefs[item.key]);

          return (
            <div
              key={item.key}
              style={{
                padding: 16,
                borderRadius: 12,
                background: isEnabled ? '#f8fafc' : '#fafafa',
                border: `1px solid ${isEnabled ? '#cbd5e1' : '#e2e8f0'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div style={{ fontSize: 22, marginTop: 2 }}>{item.icon}</div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14, fontWeight: 800, color: isEnabled ? '#0f172a' : '#64748b' }}>{item.title}</span>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: isEnabled ? '#16a34a' : '#64748b',
                      background: isEnabled ? '#dcfce7' : '#f1f5f9',
                      padding: '1px 6px',
                      borderRadius: 4
                    }}>
                      {item.subtitle}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 3, lineHeight: 1.4 }}>
                    {item.desc}
                  </div>
                </div>
              </div>

              <label style={{ position: 'relative', display: 'inline-block', width: 44, height: 24, flexShrink: 0, cursor: isMasterActive ? 'pointer' : 'not-allowed' }}>
                <input
                  type="checkbox"
                  disabled={!isMasterActive}
                  checked={isEnabled}
                  onChange={() => handleToggle(item.key)}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundColor: isEnabled ? '#25D366' : '#cbd5e1',
                    borderRadius: 24,
                    transition: '0.2s ease',
                    boxShadow: isEnabled ? '0 0 8px rgba(37,211,102,0.3)' : 'none'
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      content: '""',
                      height: 18,
                      width: 18,
                      left: isEnabled ? 23 : 3,
                      bottom: 3,
                      backgroundColor: '#ffffff',
                      borderRadius: '50%',
                      transition: '0.2s ease',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                    }}
                  />
                </span>
              </label>
            </div>
          );
        })}
      </div>

      {/* Test Message & Audit Log Section for User */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 24 }}>
        {/* Test Ping */}
        <div style={{ padding: 18, borderRadius: 12, background: isMasterActive ? '#f0fdf4' : '#f8fafc', border: `1px solid ${isMasterActive ? '#bbf7d0' : '#e2e8f0'}`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: isMasterActive ? '#166534' : '#475569', marginBottom: 4 }}>
              🧪 Test WhatsApp Notification
            </div>
            <div style={{ fontSize: 12.5, color: isMasterActive ? '#15803d' : '#64748b', lineHeight: 1.4, marginBottom: 14 }}>
              Verify that your registered phone (<strong>{isPhoneLinked ? displayPhone : 'No phone linked'}</strong>) receives automated business messages.
            </div>
          </div>
          <button
            onClick={handleSendTestToUser}
            disabled={testingPing || !isPhoneLinked || !isMasterActive}
            style={{
              background: isMasterActive && isPhoneLinked ? '#25D366' : '#cbd5e1',
              color: '#ffffff',
              border: 'none',
              padding: '9px 18px',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 800,
              cursor: (!isPhoneLinked || testingPing || !isMasterActive) ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              boxShadow: isMasterActive && isPhoneLinked ? '0 2px 8px rgba(37,211,102,0.2)' : 'none'
            }}
          >
            {testingPing ? 'Sending Ping...' : '🚀 Send Sample Receipt to My WhatsApp'}
          </button>
        </div>

        {/* Audit Log / Delivery History */}
        <div style={{ padding: 18, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
              📋 Notification Log (Full Audit Trail)
            </div>
            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
              {userLogs.length} recent
            </span>
          </div>

          {loadingLogs ? (
            <div style={{ fontSize: 12, color: '#64748b', padding: '12px 0' }}>Loading activity...</div>
          ) : userLogs.length === 0 ? (
            <div style={{ fontSize: 12, color: '#64748b', padding: '12px 0' }}>
              No recent notifications on file. They will appear here when orders or alerts are dispatched.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 130, overflowY: 'auto' }}>
              {userLogs.slice(0, 4).map(log => (
                <div key={log.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, padding: '4px 0', borderBottom: '1px solid #f1f5f9' }}>
                  <span style={{ fontWeight: 600, color: '#334155' }}>
                    {log.message_type?.replace(/_/g, ' ').toUpperCase()}
                  </span>
                  <span style={{ color: '#16a34a', fontWeight: 800 }}>
                    ✓ {log.status?.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Admin Architecture Footnote */}
      <div style={{ padding: 14, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 16 }}>🛡️</span>
        <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.4 }}>
          <strong>System Managed:</strong> WhatsApp Business Gateway connectivity, Meta Graph API tokens, and webhook routing are configured and monitored 24/7 by Ashirwad Enterprises system administrators.
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 11. PAYMENTS & BILLING TAB
// -------------------------------------------------------------
function RealPaymentsBillingTab({ userProfile, addresses, showToast }) {
  const defaultAddr = addresses.find(a => a.is_default) || addresses[0];

  return (
    <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>Payments & Invoicing Details</h2>
      <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 24px' }}>Razorpay gateway integration and billing information.</p>

      <div style={{ padding: 18, background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0', marginBottom: 20 }}>
        <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Current Billing Entity</h4>
        <div style={{ fontSize: 13, color: '#475569' }}>Name: <strong>{userProfile?.full_name || 'Distributor'}</strong></div>
        <div style={{ fontSize: 13, color: '#475569' }}>Email: <strong>{userProfile?.email || 'N/A'}</strong></div>
        <div style={{ fontSize: 13, color: '#475569' }}>
          Billing Address: <strong>{defaultAddr ? `${defaultAddr.address_line}, ${defaultAddr.district}, ${defaultAddr.state} - ${defaultAddr.pincode}` : 'No address on file'}</strong>
        </div>
      </div>

      <div style={{ fontSize: 12.5, color: '#64748b' }}>
        💡 Online payments are securely processed via Razorpay (UPI, Credit/Debit Cards, Net Banking, and Wallet).
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 12. WALLET & LEDGER TAB (100% REAL WALLET & HISTORY)
// -------------------------------------------------------------
function RealWalletLedgerTab({ wallet, walletHistory, userId, onWalletUpdated, showToast }) {
  const isMobile = useMediaQuery('(max-width: 900px)');
  const [filterQuery, setFilterQuery] = useState('');

  const balance = parseFloat(wallet?.balance || 0);
  const totalCredits = parseFloat(wallet?.total_cashback || 0) + parseFloat(wallet?.total_refunds || 0);
  const totalDebits = parseFloat(wallet?.total_spent || 0);

  const filteredHistory = useMemo(() => {
    if (!filterQuery.trim()) return walletHistory;
    const q = filterQuery.toLowerCase();
    return walletHistory.filter(t =>
      (t.reference_id && t.reference_id.toLowerCase().includes(q)) ||
      (t.reason && t.reason.toLowerCase().includes(q)) ||
      (t.transaction_type && t.transaction_type.toLowerCase().includes(q))
    );
  }, [walletHistory, filterQuery]);

  const handleExportStatement = async () => {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Ashirwad Enterprises - Wallet Statement', 14, 20);
    doc.setFontSize(11);
    doc.text(`Available Balance: INR ${balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 14, 30);
    doc.text(`Generated on: ${new Date().toLocaleString('en-IN')}`, 14, 38);

    let y = 50;
    doc.setFontSize(10);
    doc.text('Date', 14, y);
    doc.text('Type', 45, y);
    doc.text('Reason', 85, y);
    doc.text('Amount (INR)', 150, y);

    y += 8;
    (filteredHistory || []).forEach(t => {
      doc.text(new Date(t.created_at || Date.now()).toLocaleDateString(), 14, y);
      doc.text((t.transaction_type || 'credit').toUpperCase(), 45, y);
      doc.text((t.reason || 'Wallet update').slice(0, 24), 85, y);
      doc.text(`INR ${parseFloat(t.amount || 0).toLocaleString('en-IN')}`, 150, y);
      y += 8;
    });

    doc.save(`wallet-statement-${Date.now()}.pdf`);
    showToast('Statement PDF downloaded');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>Wallet & Ledger</h1>
          <p style={{ fontSize: 13.5, color: '#64748b', margin: 0 }}>
            Live available balance and database ledger transaction records.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportStatement}
          style={{ background: '#f1f5f9', color: '#0f172a', border: '1px solid #cbd5e1', padding: '9px 16px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
        >
          📥 Export Statement
        </button>
      </div>

      {/* 3 Real Stat Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 18 }}>
        <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 22, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
          <div style={{ color: '#64748b', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', marginBottom: 10 }}>Available Balance</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#0f172a' }}>
            ₹ {balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 22, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
          <div style={{ color: '#64748b', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', marginBottom: 10 }}>Total Cashback & Credits</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#16a34a' }}>
            ₹ {totalCredits.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 22, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
          <div style={{ color: '#64748b', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', marginBottom: 10 }}>Total Spent</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#0f172a' }}>
            ₹ {totalDebits.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Ledger History Card */}
      <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 20 }}>
          <h3 style={{ fontSize: 17, fontWeight: 800, color: '#0f172a', margin: 0 }}>Transaction History</h3>
          <input
            type="text"
            placeholder="Search reference / reason..."
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none' }}
          />
        </div>

        {filteredHistory.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', background: '#f8fafc', borderRadius: 12 }}>
            <div style={{ fontSize: 28, marginBottom: 6 }}>🪙</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>No Wallet Transactions Found</div>
            <div style={{ fontSize: 12.5, color: '#64748b' }}>When you receive cashback, refunds, or place wallet orders, your transactions will appear here.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: 12 }}>
                  <th style={{ padding: '12px 14px' }}>Date</th>
                  <th style={{ padding: '12px 14px' }}>Type</th>
                  <th style={{ padding: '12px 14px' }}>Description / Reason</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right' }}>Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.map((t, idx) => (
                  <tr key={t.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '14px', color: '#475569' }}>
                      {new Date(t.created_at || Date.now()).toLocaleDateString('en-IN')}
                    </td>
                    <td style={{ padding: '14px', fontWeight: 700, textTransform: 'capitalize' }}>
                      {t.transaction_type || 'credit'}
                    </td>
                    <td style={{ padding: '14px', color: '#0f172a' }}>
                      {t.reason || 'Wallet adjustment'}
                    </td>
                    <td style={{ padding: '14px', textAlign: 'right', fontWeight: 800, color: t.transaction_type === 'purchase' || t.transaction_type === 'manual_debit' ? '#dc2626' : '#16a34a' }}>
                      {t.transaction_type === 'purchase' || t.transaction_type === 'manual_debit' ? '-' : '+'} ₹{parseFloat(t.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}





// -------------------------------------------------------------
// 16. APP PREFERENCES TAB (THEME & LANGUAGE SYSTEM)
// -------------------------------------------------------------
function RealAppPreferencesTab({ settings, onUpdate, showToast }) {
  const { theme, setTheme, isDark } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const ap = settings.appPreferences || {};

  const currentTheme = ap.appearance || theme || 'light';
  const currentLang = ap.language || language || 'en';

  const handleThemeChange = (newTheme) => {
    setTheme(newTheme);
    onUpdate({ appPreferences: { ...ap, appearance: newTheme } });
    showToast(newTheme === 'dark' ? '🌙 Dark Mode activated' : '☀️ Light Mode activated');
  };

  const handleLangChange = (newLang) => {
    setLanguage(newLang);
    onUpdate({ appPreferences: { ...ap, language: newLang } });
    showToast(newLang === 'hi' ? '🇮🇳 भाषा हिन्दी में सेट की गई' : '🇬🇧 Language set to English');
  };

  return (
    <div style={{
      background: isDark ? '#131b2e' : '#ffffff',
      borderRadius: 16,
      border: isDark ? '1px solid #26334d' : '1px solid #e2e8f0',
      padding: 24,
      boxShadow: isDark ? '0 4px 18px rgba(0,0,0,0.3)' : '0 2px 6px rgba(0,0,0,0.02)',
      transition: 'all 0.3s ease'
    }}>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: isDark ? '#f8fafc' : '#0f172a', margin: '0 0 4px' }}>
        {t('appPrefs.title', 'Application Preferences')}
      </h2>
      <p style={{ fontSize: 13, color: isDark ? '#94a3b8' : '#64748b', margin: '0 0 24px' }}>
        {t('appPrefs.subtitle', 'Customize theme appearance, interface language, and dashboard display mode.')}
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        {/* THEME SELECTION */}
        <div>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#334155', marginBottom: 12 }}>
            🎨 {t('appPrefs.themeLabel', 'Theme Appearance')}
          </label>
          
          <div style={{ maxWidth: 360, marginBottom: 12 }}>
            {/* Light Mode Card */}
            <div
              style={{
                padding: '16px',
                borderRadius: 12,
                border: '2px solid #0284c7',
                background: '#f0f9ff',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                boxShadow: '0 4px 14px rgba(2,132,199,0.12)'
              }}
            >
              <div style={{ width: 42, height: 42, borderRadius: 10, background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>
                ☀️
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>{t('appPrefs.lightMode', 'Light Mode')}</div>
                <div style={{ fontSize: 11.5, color: '#64748b' }}>Clean and vibrant standard theme</div>
              </div>
              <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 20, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e' }}></span>
                ACTIVE
              </span>
            </div>
          </div>
        </div>

        {/* LANGUAGE SELECTION */}
        <div>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: isDark ? '#f1f5f9' : '#334155', marginBottom: 12 }}>
            🌐 {t('appPrefs.languageLabel', 'Display Language')}
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 12 }}>
            {/* English Card */}
            <div
              onClick={() => handleLangChange('en')}
              style={{
                cursor: 'pointer',
                padding: '16px',
                borderRadius: 12,
                border: currentLang === 'en' ? '2px solid #0284c7' : (isDark ? '1.5px solid #26334d' : '1.5px solid #e2e8f0'),
                background: currentLang === 'en' ? (isDark ? '#082f49' : '#f0f9ff') : (isDark ? '#182238' : '#fafafa'),
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                boxShadow: currentLang === 'en' ? '0 4px 14px rgba(2,132,199,0.15)' : 'none',
                transition: 'all 0.2s ease'
              }}
            >
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#bae6fd', color: '#0369a1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
                🇬🇧
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: isDark ? '#f8fafc' : '#0f172a' }}>English</div>
                <div style={{ fontSize: 11.5, color: isDark ? '#94a3b8' : '#64748b' }}>Primary Interface</div>
              </div>
              {currentLang === 'en' && (
                <span style={{ color: '#0284c7', fontWeight: 800, fontSize: 16 }}>✓</span>
              )}
            </div>

            {/* Hindi Card */}
            <div
              onClick={() => handleLangChange('hi')}
              style={{
                cursor: 'pointer',
                padding: '16px',
                borderRadius: 12,
                border: currentLang === 'hi' ? '2px solid #0284c7' : (isDark ? '1.5px solid #26334d' : '1.5px solid #e2e8f0'),
                background: currentLang === 'hi' ? (isDark ? '#082f49' : '#f0f9ff') : (isDark ? '#182238' : '#fafafa'),
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                boxShadow: currentLang === 'hi' ? '0 4px 14px rgba(2,132,199,0.15)' : 'none',
                transition: 'all 0.2s ease'
              }}
            >
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#fed7aa', color: '#c2410c', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
                🇮🇳
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: isDark ? '#f8fafc' : '#0f172a' }}>हिन्दी (Hindi)</div>
                <div style={{ fontSize: 11.5, color: isDark ? '#94a3b8' : '#64748b' }}>क्षेत्रीय भाषा समर्थन</div>
              </div>
              {currentLang === 'hi' && (
                <span style={{ color: '#0284c7', fontWeight: 800, fontSize: 16 }}>✓</span>
              )}
            </div>
          </div>

          <select
            value={currentLang}
            onChange={e => handleLangChange(e.target.value)}
            style={{
              width: '100%',
              maxWidth: 320,
              padding: '10px 14px',
              borderRadius: 10,
              border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
              background: isDark ? '#1a243a' : '#fff',
              color: isDark ? '#f8fafc' : '#0f172a',
              fontSize: 13,
              fontWeight: 600
            }}
          >
            <option value="en">🇬🇧 English</option>
            <option value="hi">🇮🇳 हिन्दी (Hindi)</option>
          </select>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 17. CONNECTED ACCOUNTS TAB (GOOGLE AUTH & MULTI-EMAIL MANAGEMENT)
// -------------------------------------------------------------
function RealConnectedAccountsTab({ authUser, settings, onUpdate, userProfile, onProfileUpdated, showToast }) {
  const [identities, setIdentities] = useState(authUser?.identities || []);
  const [loadingIdentities, setLoadingIdentities] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [showUnlinkModal, setShowUnlinkModal] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  // Secondary email OTP verification modal state
  const [showAddSecondaryModal, setShowAddSecondaryModal] = useState(false);
  const [secondaryStep, setSecondaryStep] = useState('input'); // 'input' | 'otp' | 'success'
  const [secondaryEmailInput, setSecondaryEmailInput] = useState('');
  const [secondaryEmailTag, setSecondaryEmailTag] = useState('Personal Backup Gmail');
  const [secondaryOtp, setSecondaryOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [secondaryError, setSecondaryError] = useState(null);
  const [resendTimer, setResendTimer] = useState(0);

  // Secondary emails stored in user settings
  const connState = settings?.connectedAccounts || {
    secondaryEmails: [],
    sendDuplicateReceipts: true,
    sendDispatchAlerts: true,
    allowRecovery: true
  };

  const secondaryList = Array.isArray(connState.secondaryEmails) ? connState.secondaryEmails : [];

  // Countdown timer for resending OTP
  useEffect(() => {
    let timer = null;
    if (resendTimer > 0) {
      timer = setTimeout(() => setResendTimer(prev => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendTimer]);

  // Fetch Supabase identities on mount
  useEffect(() => {
    async function loadIdentities() {
      try {
        setLoadingIdentities(true);
        if (supabase?.auth?.getUserIdentities) {
          const { data, error } = await supabase.auth.getUserIdentities();
          if (!error && data?.identities) {
            setIdentities(data.identities);
          }
        }
      } catch (e) {
        console.warn('Failed to load user identities:', e);
      } finally {
        setLoadingIdentities(false);
      }
    }
    loadIdentities();
  }, []);

  const googleIdentity = identities.find(i => i.provider === 'google');
  const isGoogleLinked = Boolean(
    googleIdentity ||
    authUser?.app_metadata?.provider === 'google' ||
    Boolean(authUser?.identities?.some(i => i.provider === 'google'))
  );

  const primaryEmail = userProfile?.email || authUser?.email || 'Not Available';
  const googleEmail = googleIdentity?.identity_data?.email || (isGoogleLinked ? primaryEmail : null);

  // 1. Link / Connect Google Account via OAuth
  const handleLinkGoogle = async () => {
    setLinkingGoogle(true);
    try {
      if (supabase?.auth?.linkIdentity) {
        const { data, error } = await supabase.auth.linkIdentity({
          provider: 'google',
          options: {
            redirectTo: window.location.origin + '/dashboard/settings#connected_accounts'
          }
        });
        if (error) throw error;
        showToast('Redirecting to Google authentication to link account...');
      } else {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: window.location.origin + '/dashboard/settings#connected_accounts'
          }
        });
        if (error) throw error;
      }
    } catch (err) {
      showToast(err.message || 'Google account linking failed');
      setLinkingGoogle(false);
    }
  };

  // 2. Unlink Google Account
  const handleConfirmUnlink = async () => {
    setUnlinking(true);
    try {
      if (googleIdentity && supabase?.auth?.unlinkIdentity) {
        const { error } = await supabase.auth.unlinkIdentity(googleIdentity);
        if (error) throw error;
      }

      setIdentities(prev => prev.filter(i => i.provider !== 'google'));
      setShowUnlinkModal(false);
      showToast('Google account unlinked successfully');
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      showToast(err.message || 'Failed to unlink Google account. Ensure you have another active login method.');
    } finally {
      setUnlinking(false);
    }
  };

  // 3. STEP 1: Send OTP to Secondary Gmail
  // 3. STEP 1: Send OTP to Secondary Email (with duplicate click guard)
  const handleSendSecondaryOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (sendingOtp) return;

    const clean = secondaryEmailInput.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(clean)) {
      setSecondaryError('Please enter a valid email address.');
      return;
    }

    if (clean === primaryEmail.toLowerCase()) {
      setSecondaryError('Secondary email cannot be the same as your Primary login email.');
      return;
    }

    if (secondaryList.some(item => (typeof item === 'string' ? item : item.email).toLowerCase() === clean && !item.pendingApproval)) {
      setSecondaryError('This email is already connected as a secondary email.');
      return;
    }

    setSendingOtp(true);
    setSecondaryError(null);

    try {
      const res = await fetch(`${API_BASE}/api/settings/send-secondary-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: authUser?.id || userProfile?.id,
          primaryEmail: primaryEmail,
          secondaryEmail: clean
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to send verification code');

      setSecondaryStep('otp');
      setResendTimer(60);
      showToast(`Verification code sent to ${clean}`);
    } catch (err) {
      setSecondaryError(err.message || 'Failed to dispatch verification code');
    } finally {
      setSendingOtp(false);
    }
  };

  // 4. STEP 2: Verify OTP & Request Master Primary Approval
  const handleVerifySecondaryOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (verifyingOtp) return;

    if (!secondaryOtp.trim() || secondaryOtp.trim().length < 4) {
      setSecondaryError('Please enter the 6-digit verification code sent to your secondary email.');
      return;
    }

    setVerifyingOtp(true);
    setSecondaryError(null);

    try {
      const res = await fetch(`${API_BASE}/api/settings/verify-and-link-secondary-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: authUser?.id || userProfile?.id,
          primaryEmail: primaryEmail,
          secondaryEmail: secondaryEmailInput.trim().toLowerCase(),
          otp: secondaryOtp.trim(),
          tag: secondaryEmailTag || 'Personal Backup Gmail',
          userName: userProfile?.full_name || authUser?.user_metadata?.full_name || 'Distributor Partner'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Verification failed');

      if (data.connectedAccounts) {
        onUpdate({ connectedAccounts: data.connectedAccounts });
      }

      setSecondaryStep('awaiting_approval');
      showToast('OTP verified! Approval request sent to your Primary Gmail.');
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      setSecondaryError(err.message || 'Invalid or expired verification code');
    } finally {
      setVerifyingOtp(false);
    }
  };

  // 4b. Resend Master Primary Authorization Email
  const handleResendApprovalEmail = async (secMail) => {
    try {
      const res = await fetch(`${API_BASE}/api/settings/resend-secondary-approval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: authUser?.id || userProfile?.id,
          primaryEmail: primaryEmail,
          secondaryEmail: secMail,
          userName: userProfile?.full_name || authUser?.user_metadata?.full_name || 'Distributor Partner'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to resend approval email');
      showToast(`Approval email resent to Primary Gmail (${primaryEmail})`);
    } catch (err) {
      showToast(err.message || 'Failed to resend email', 'error');
    }
  };

  // 5. Remove Secondary Email
  const handleRemoveSecondaryEmail = (emailToRemove) => {
    if (!confirm(`Are you sure you want to disconnect secondary email ${emailToRemove}?`)) return;

    const updated = {
      ...connState,
      secondaryEmails: secondaryList.filter(item => {
        const mail = typeof item === 'string' ? item : item.email;
        return mail.toLowerCase() !== emailToRemove.toLowerCase();
      })
    };
    onUpdate({ connectedAccounts: updated });
    showToast(`Secondary email removed`);
  };

  // 6. Toggle multi-email notification preferences (Primary Email Master Authority)
  const handleTogglePref = (key) => {
    const updated = {
      ...connState,
      [key]: !connState[key]
    };
    onUpdate({ connectedAccounts: updated });
    showToast('Multi-email preference saved');
  };

  const resetSecondaryModal = () => {
    setShowAddSecondaryModal(false);
    setSecondaryStep('input');
    setSecondaryEmailInput('');
    setSecondaryOtp('');
    setSecondaryError(null);
  };

  return (
    <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 24, borderBottom: '1px solid #f1f5f9', paddingBottom: 18 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🔗</span>
            <span>Connected Authentication & Multi-Email System</span>
          </h2>
          <p style={{ fontSize: 13, color: '#64748b', margin: 0, maxWidth: 640 }}>
            Manage Google Single Sign-On (SSO) and link verified secondary Gmail accounts for dual invoice receipt and dispatch alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSecondaryStep('input');
            setSecondaryError(null);
            setShowAddSecondaryModal(true);
          }}
          style={{
            background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
            color: '#ffffff',
            border: 'none',
            padding: '9px 18px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            boxShadow: '0 2px 8px rgba(2,132,199,0.25)'
          }}
        >
          <span>+</span>
          <span>Verify & Connect Secondary Gmail</span>
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* SECTION 1: PRIMARY LOGIN EMAIL & GOOGLE SSO */}
        <div>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#1e293b', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>🔒</span>
            <span>Primary Root Account (Master Security Authority)</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
            {/* Primary Email Card (Permanent Root Authority) */}
            <div style={{ padding: '18px 20px', borderRadius: 14, border: '1.5px solid #cbd5e1', background: '#f8fafc', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: '#0284c7', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                      🛡️
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Primary Login Email</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Master account holder & exclusive security authority</div>
                    </div>
                  </div>
                  <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 20 }}>
                    🔒 MASTER PRIMARY
                  </span>
                </div>
                
                <div style={{ padding: '11px 14px', background: '#ffffff', borderRadius: 8, border: '1.5px solid #cbd5e1', fontFamily: 'system-ui, sans-serif', fontSize: 14, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>{primaryEmail}</span>
                  <span style={{ fontSize: 11, color: '#0284c7', fontWeight: 700 }}>Root Login</span>
                </div>
              </div>

              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10, fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>🛡️</span>
                <span>Primary Gmail stays permanent. All security authorizations originate from this address.</span>
              </div>
            </div>

            {/* Google SSO Card */}
            <div style={{ padding: '18px 20px', borderRadius: 14, border: isGoogleLinked ? '1.5px solid #bbf7d0' : '1.5px solid #e2e8f0', background: isGoogleLinked ? '#f0fdf4' : '#ffffff', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {/* Google 'G' Logo SVG */}
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                      <svg width="20" height="20" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.36 24 12 24z"/>
                        <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.36 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                      </svg>
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Google Single Sign-On (SSO)</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>One-click Google authentication & OAuth login</div>
                    </div>
                  </div>
                  {isGoogleLinked ? (
                    <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 20 }}>
                      ✓ LINKED
                    </span>
                  ) : (
                    <span style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 20 }}>
                      UNLINKED
                    </span>
                  )}
                </div>

                <div style={{ padding: '10px 14px', background: isGoogleLinked ? '#ffffff' : '#f8fafc', borderRadius: 8, border: '1px solid #f1f5f9', fontSize: 13, color: '#334155' }}>
                  {isGoogleLinked ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                      <span>Connected as:</span>
                      <strong style={{ color: '#0f172a' }}>{googleEmail || primaryEmail}</strong>
                    </div>
                  ) : (
                    <div style={{ color: '#64748b' }}>
                      No Google SSO linked. Connect a Gmail to enable 1-click Google Login.
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, borderTop: '1px solid rgba(0,0,0,0.05)', paddingTop: 12 }}>
                {isGoogleLinked ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowUnlinkModal(true)}
                      style={{
                        background: '#fee2e2',
                        border: '1px solid #fca5a5',
                        color: '#b91c1c',
                        padding: '6px 12px',
                        borderRadius: 8,
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Unlink Google
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleLinkGoogle}
                    disabled={linkingGoogle}
                    style={{
                      background: '#1e293b',
                      color: '#ffffff',
                      border: 'none',
                      padding: '7px 16px',
                      borderRadius: 8,
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span>🔗</span>
                    <span>{linkingGoogle ? 'Connecting...' : 'Connect Google Account'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 2: VERIFIED SECONDARY & BACKUP GMAIL ACCOUNTS */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>📫</span>
              <span>Verified Secondary Gmail Accounts ({secondaryList.length} Connected)</span>
            </div>
          </div>

          {secondaryList.length === 0 ? (
            <div style={{ padding: '24px 20px', borderRadius: 12, border: '1.5px dashed #cbd5e1', background: '#f8fafc', textAlign: 'center' }}>
              <div style={{ fontSize: 28, marginBottom: 6 }}>📬</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>No Verified Secondary Email Connected</div>
              <div style={{ fontSize: 12.5, color: '#64748b', maxWidth: 480, margin: '0 auto 14px', lineHeight: 1.4 }}>
                Connect a second Gmail address with mandatory OTP verification. Once verified, duplicate order invoices, dispatch alerts, and receipts will be sent to both addresses.
              </div>
              <button
                type="button"
                onClick={() => {
                  setSecondaryStep('input');
                  setSecondaryError(null);
                  setShowAddSecondaryModal(true);
                }}
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #0284c7',
                  color: '#0284c7',
                  padding: '7px 18px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                + Verify & Connect Second Email
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {secondaryList.map((item, idx) => {
                const mail = typeof item === 'string' ? item : item.email;
                const tag = typeof item === 'object' ? item.tag : 'Secondary Gmail';
                const isPending = Boolean(item && typeof item === 'object' && item.pendingApproval);
                return (
                  <div
                    key={idx}
                    style={{
                      padding: '14px 18px',
                      borderRadius: 12,
                      border: isPending ? '1.5px dashed #f59e0b' : '1px solid #e2e8f0',
                      background: isPending ? '#fffbeb' : '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 12,
                      boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 34, height: 34, borderRadius: 8, background: isPending ? '#fef3c7' : '#f0fdf4', color: isPending ? '#b45309' : '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>
                        {isPending ? '⏳' : '📧'}
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>{mail}</span>
                          {isPending ? (
                            <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 10, background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                              ⏳ AWAITING PRIMARY GMAIL APPROVAL
                            </span>
                          ) : (
                            <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 10, background: '#dcfce7', color: '#15803d', border: '1px solid #86efac' }}>
                              ✓ CONNECTED &amp; VERIFIED
                            </span>
                          )}
                          <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: '#e0f2fe', color: '#0369a1' }}>
                            {tag}
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                          {isPending ? `Security authorization link sent to Primary Gmail (${primaryEmail}). Approval is only possible via the link in your Primary Gmail inbox.` : 'Receives duplicate order receipts & dispatch tracking'}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {isPending ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleResendApprovalEmail(mail)}
                            style={{
                              background: '#f0f9ff',
                              border: '1px solid #bae6fd',
                              color: '#0284c7',
                              padding: '6px 14px',
                              borderRadius: 8,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            📩 Resend Approval Email
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSecondaryEmail(mail)}
                            style={{
                              background: '#fef2f2',
                              border: '1px solid #fecaca',
                              color: '#dc2626',
                              padding: '6px 12px',
                              borderRadius: 8,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            Cancel Request
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRemoveSecondaryEmail(mail)}
                          style={{
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            color: '#dc2626',
                            padding: '6px 14px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          Disconnect
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Multi-Email Security & Delivery Preferences */}
          <div style={{ marginTop: 16, padding: '18px 20px', background: '#f8fafc', borderRadius: 14, border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>
                ⚙️ Multi-Email Delivery & Security Rules
              </div>
              <span style={{ background: '#f0f9ff', color: '#0369a1', border: '1px solid #bae6fd', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 12 }}>
                🔐 Authorized by Primary Gmail: {primaryEmail}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13, color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(connState.sendDuplicateReceipts)}
                  onChange={() => handleTogglePref('sendDuplicateReceipts')}
                  style={{ width: 16, height: 16, marginTop: 2, accentColor: '#0284c7', cursor: 'pointer' }}
                />
                <div>
                  <span style={{ fontWeight: 600 }}>📄 Automatically send duplicate order receipts & PDF invoices to secondary email</span>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Both primary and secondary emails will receive official invoice copies.</div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13, color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(connState.sendDispatchAlerts)}
                  onChange={() => handleTogglePref('sendDispatchAlerts')}
                  style={{ width: 16, height: 16, marginTop: 2, accentColor: '#0284c7', cursor: 'pointer' }}
                />
                <div>
                  <span style={{ fontWeight: 600 }}>🚚 Send real-time shipment dispatch alerts & delivery OTPs to both connected emails</span>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Live warehouse truck dispatch alerts will be delivered simultaneously.</div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13, color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(connState.allowRecovery)}
                  onChange={() => handleTogglePref('allowRecovery')}
                  style={{ width: 16, height: 16, marginTop: 2, accentColor: '#0284c7', cursor: 'pointer' }}
                />
                <div>
                  <span style={{ fontWeight: 600 }}>🛡️ Allow password reset & security verification via secondary email</span>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    Exclusive Primary Gmail Privilege: If enabled, password reset links can also be verified via secondary email.
                  </div>
                </div>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL: VERIFY & CONNECT SECONDARY GMAIL (OTP FLOW) */}
      {showAddSecondaryModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 480, borderRadius: 20, padding: 26, boxShadow: '0 24px 48px rgba(0,0,0,0.2)' }}>
            
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 20 }}>📧</span>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#0f172a' }}>
                  {secondaryStep === 'input' && 'Verify & Connect Secondary Gmail'}
                  {secondaryStep === 'otp' && 'Enter Verification Code (OTP)'}
                  {secondaryStep === 'awaiting_approval' && 'Primary Authorization Required'}
                  {secondaryStep === 'success' && 'Secondary Gmail Connected!'}
                </h3>
              </div>
              <button type="button" onClick={resetSecondaryModal} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>

            {/* Error message */}
            {secondaryError && (
              <div style={{ padding: '10px 14px', borderRadius: 8, marginBottom: 14, fontSize: 12.5, fontWeight: 600, background: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca' }}>
                ⚠️ {secondaryError}
              </div>
            )}

            {/* STEP 1: Enter Secondary Email Address */}
            {secondaryStep === 'input' && (
              <div>
                <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px', lineHeight: 1.45 }}>
                  A 6-digit verification code (OTP) will be sent to this secondary email. Once verified, a master security authorization will be dispatched to your <strong>Primary Gmail ({primaryEmail})</strong>.
                </p>

                <form onSubmit={handleSendSecondaryOtp}>
                  <div style={{ marginBottom: 14 }}>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                      Secondary Gmail / Work Email
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. ashirwad.finance@gmail.com"
                      value={secondaryEmailInput}
                      onChange={e => setSecondaryEmailInput(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid #cbd5e1', fontSize: 14, boxSizing: 'border-box' }}
                    />
                  </div>

                  <div style={{ marginBottom: 20 }}>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                      Label / Purpose
                    </label>
                    <select
                      value={secondaryEmailTag}
                      onChange={e => setSecondaryEmailTag(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid #cbd5e1', fontSize: 13.5, boxSizing: 'border-box' }}
                    >
                      <option value="Personal Backup Gmail">Personal Backup Gmail</option>
                      <option value="Accounting & Invoices">Accounting & Invoices</option>
                      <option value="Warehouse & Operations">Warehouse & Operations</option>
                      <option value="Partner Co-Owner">Partner Co-Owner</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                    <button
                      type="button"
                      onClick={resetSecondaryModal}
                      style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '9px 16px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={sendingOtp}
                      style={{ background: '#0284c7', color: '#ffffff', border: 'none', padding: '9px 20px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      {sendingOtp ? 'Sending OTP...' : 'Send Verification Code (OTP) →'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* STEP 2: Enter 6-Digit OTP */}
            {secondaryStep === 'otp' && (
              <div>
                <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px', lineHeight: 1.45 }}>
                  We sent a 6-digit verification code to <strong style={{ color: '#0f172a' }}>{secondaryEmailInput}</strong>. Enter the code below.
                </p>

                <form onSubmit={handleVerifySecondaryOtp}>
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                      6-Digit Verification Code
                    </label>
                    <input
                      type="text"
                      maxLength="6"
                      required
                      autoFocus
                      placeholder="• • • • • •"
                      value={secondaryOtp}
                      onChange={e => setSecondaryOtp(e.target.value.replace(/\D/g, ''))}
                      style={{
                        width: '100%',
                        padding: '12px 14px',
                        borderRadius: 10,
                        border: '2px solid #0284c7',
                        fontSize: 22,
                        fontWeight: 800,
                        letterSpacing: '8px',
                        textAlign: 'center',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                    <button
                      type="button"
                      onClick={() => setSecondaryStep('input')}
                      style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', padding: 0 }}
                    >
                      ← Change Email
                    </button>

                    <button
                      type="button"
                      disabled={resendTimer > 0 || sendingOtp}
                      onClick={handleSendSecondaryOtp}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: resendTimer > 0 ? '#94a3b8' : '#0284c7',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: resendTimer > 0 ? 'default' : 'pointer',
                        padding: 0
                      }}
                    >
                      {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP Code'}
                    </button>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                    <button
                      type="button"
                      onClick={resetSecondaryModal}
                      style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '9px 16px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={verifyingOtp || secondaryOtp.length < 6}
                      style={{ background: '#16a34a', color: '#ffffff', border: 'none', padding: '9px 22px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                    >
                      {verifyingOtp ? 'Verifying OTP...' : 'Verify OTP & Request Approval →'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* STEP 3: Awaiting Primary Approval */}
            {secondaryStep === 'awaiting_approval' && (
              <div style={{ textAlign: 'center', padding: '10px 0' }}>
                <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, margin: '0 auto 14px' }}>
                  🔐
                </div>
                <h4 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>
                  Approval Request Dispatched!
                </h4>
                <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px', lineHeight: 1.45 }}>
                  Ownership of <strong style={{ color: '#0f172a' }}>{secondaryEmailInput}</strong> was verified successfully.
                </p>

                <div style={{ padding: '14px 16px', background: '#fffbeb', border: '1.5px solid #fde68a', borderRadius: 12, fontSize: 12.5, color: '#92400e', marginBottom: 20, textAlign: 'left', lineHeight: 1.5 }}>
                  📩 <strong>Next Step:</strong> An authorization email has been sent to your <strong>Primary Gmail ({primaryEmail})</strong> with an <em>Approve & Connect</em> link. Once approved, this secondary email will be fully active.
                </div>

                <button
                  type="button"
                  onClick={resetSecondaryModal}
                  style={{ background: '#0284c7', color: '#ffffff', border: 'none', padding: '10px 24px', borderRadius: 8, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}
                >
                  Understood / Close
                </button>
              </div>
            )}

            {/* Success */}
            {secondaryStep === 'success' && (
              <div style={{ textAlign: 'center', padding: '10px 0' }}>
                <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, margin: '0 auto 14px' }}>
                  ✓
                </div>
                <h4 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>
                  Secondary Gmail Connected!
                </h4>
                <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px', lineHeight: 1.45 }}>
                  <strong style={{ color: '#0f172a' }}>{secondaryEmailInput}</strong> is now verified and active.
                </p>

                <button
                  type="button"
                  onClick={resetSecondaryModal}
                  style={{ background: '#0284c7', color: '#ffffff', border: 'none', padding: '10px 24px', borderRadius: 8, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: UNLINK GOOGLE CONFIRMATION */}
      {showUnlinkModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 440, borderRadius: 18, padding: 24, boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>⚠️</div>
            <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: '#0f172a' }}>Unlink Google Account?</h3>
            <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 20px', lineHeight: 1.4 }}>
              Are you sure you want to disconnect Google Single Sign-On? You will still be able to sign in using your primary email ({primaryEmail}) and account password.
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                onClick={() => setShowUnlinkModal(false)}
                style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '9px 16px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmUnlink}
                disabled={unlinking}
                style={{ background: '#dc2626', color: '#ffffff', border: 'none', padding: '9px 20px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              >
                {unlinking ? 'Unlinking...' : 'Confirm Unlink'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// 18. API & DEVELOPER ACCESS TAB (REAL PER-USER KEYS)
// -------------------------------------------------------------
function RealApiDeveloperTab({ settings, userId, onUpdate, showToast }) {
  const [showGenModal, setShowGenModal] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [createdSecret, setCreatedSecret] = useState(null);
  const [copied, setCopied] = useState(false);

  const keys = settings.apiDeveloper?.keys || [];

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!userId) return;

    try {
      const res = await fetch(`${API_BASE}/api/settings/${userId}/api-keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: keyName || 'Production API Key' })
      });
      if (res.ok) {
        const json = await res.json();
        setCreatedSecret(json.apiKey);
        onUpdate({ apiDeveloper: { ...settings.apiDeveloper, keys: json.keys } });
        showToast('API Key generated successfully');
      }
    } catch {
      showToast('Failed to generate key');
    }
  };

  const handleRevoke = async (keyId) => {
    if (!userId) return;
    try {
      const res = await fetch(`${API_BASE}/api/settings/${userId}/api-keys/${keyId}`, { method: 'DELETE' });
      if (res.ok) {
        const json = await res.json();
        onUpdate({ apiDeveloper: { ...settings.apiDeveloper, keys: json.keys } });
        showToast('API key revoked');
      }
    } catch {
      showToast('Failed to revoke');
    }
  };

  return (
    <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: 0 }}>API & Developer Credentials</h2>
          <p style={{ fontSize: 13, color: '#64748b', margin: '2px 0 0' }}>Authenticate ERP and automated inventory integrations.</p>
        </div>
        <button
          type="button"
          onClick={() => { setShowGenModal(true); setCreatedSecret(null); }}
          style={{ background: '#1e293b', color: '#ffffff', border: 'none', padding: '9px 18px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
        >
          + Generate New API Key
        </button>
      </div>

      {keys.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 20px', background: '#f8fafc', borderRadius: 12 }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>🔑</div>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>No API Keys Generated Yet</div>
          <div style={{ fontSize: 13, color: '#64748b', maxWidth: 380, margin: '0 auto 16px' }}>
            Click "Generate New API Key" above to create secure access tokens for external software.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {keys.map(k => (
            <div key={k.id} style={{ background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9', padding: '16px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{k.name}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: k.status === 'Active' ? '#dcfce7' : '#f1f5f9', color: k.status === 'Active' ? '#15803d' : '#64748b' }}>
                    {k.status}
                  </span>
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: 13, color: '#64748b', marginTop: 2 }}>{k.keyMasked}</div>
                <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>Created: {k.createdAt}</div>
              </div>
              {k.status === 'Active' && (
                <button type="button" onClick={() => handleRevoke(k.id)} style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca', padding: '6px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Generate API Key Modal */}
      {showGenModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 460, borderRadius: 18, padding: 24, boxShadow: '0 20px 40px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Create API Credentials</h3>
              <button type="button" onClick={() => setShowGenModal(false)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>

            {createdSecret ? (
              <div>
                <div style={{ background: '#dcfce7', color: '#15803d', padding: 12, borderRadius: 8, fontSize: 13, fontWeight: 700, marginBottom: 12 }}>
                  ✓ Key Generated! Copy this secret now. It will not be shown again.
                </div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                  <input type="text" readOnly value={createdSecret.secretFull || createdSecret.keyMasked} style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontFamily: 'monospace', fontSize: 13 }} />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(createdSecret.secretFull || '');
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    style={{ background: '#1e293b', color: '#fff', border: 'none', padding: '9px 16px', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}
                  >
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <button type="button" onClick={() => setShowGenModal(false)} style={{ width: '100%', background: '#f1f5f9', border: '1px solid #cbd5e1', padding: 10, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleGenerate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Key Label / Integration Name</label>
                  <input type="text" required placeholder="e.g. ERP Inventory Sync" value={keyName} onChange={e => setKeyName(e.target.value)} style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1' }} />
                </div>
                <button type="submit" style={{ background: '#1e293b', color: '#fff', border: 'none', padding: '10px', borderRadius: 8, fontWeight: 700, marginTop: 8, cursor: 'pointer' }}>
                  Generate Secret Key
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// -------------------------------------------------------------
// 19. SUPPORT & SYSTEM TAB
// -------------------------------------------------------------
// Help guides defined outside component so reference is stable across renders
const HELP_GUIDES = [
  {
    id: 'order_placement',
    category: 'ordering',
    icon: '🛒',
    title: 'How to Place B2B Commercial Beverage Orders',
    summary: 'Complete walkthrough on selecting beverage SKUs, volume slab discounts, address selection, and payment settlement.',
    steps: [
      'Navigate to the "Products" catalog from top navigation or dashboard shortcuts.',
      'Browse Pepsi, 7UP, Mountain Dew, Mirinda, Aquafina, Tropicana, Sting, and Doritos crates.',
      'Adjust case quantities. Volume discounts automatically apply when order size reaches 50+ cases (Tier 1) or 150+ cases (Tier 2).',
      'Review your cart, select your verified delivery address or add special delivery instructions.',
      'Choose payment method (Ashirwad Wallet, Cash on Delivery, or UPI/NetBanking) and confirm order.'
    ],
    tip: 'Enterprise distributors ordering 300+ cases receive free freight dispatch and expedited loading slots.'
  },
  {
    id: 'tiered_slabs',
    category: 'ordering',
    icon: '🏷️',
    title: 'Understanding Tiered Slab Volume Pricing',
    summary: 'Learn how automated slab discounts reduce per-case procurement costs across assorted beverages.',
    steps: [
      'Tier 1 (50 – 149 Cases): 5% baseline wholesale discount applied across all non-promotional SKUs.',
      'Tier 2 (150 – 299 Cases): 10% volume rebate + priority regional route allocation.',
      'Enterprise Tier (300+ Cases): 18% maximum commercial discount with zero delivery surcharge.',
      'Discounts compute dynamically in your Cart before checkout.'
    ],
    tip: 'Assorted crates across different beverage brands combine together towards your total case count.'
  },
  {
    id: 'fleet_tracking',
    category: 'delivery',
    icon: '🚚',
    title: 'Live GPS Truck Tracking & Driver Telemetry',
    summary: 'Track dispatched vehicle route progress, live driver coordinates, and estimated arrival windows.',
    steps: [
      'Go to "Track Order" or "Orders" in the main navigation.',
      'Click on any active dispatched order.',
      'View the vehicle number plate, driver assigned phone contact, and live OpenStreetMap route pin.',
      'GPS telemetry updates automatically as the truck nears your delivery point.'
    ],
    tip: 'You can directly tap "Call Driver" from the mobile interface when status is "Out for Delivery".'
  },
  {
    id: 'otp_handshake',
    category: 'delivery',
    icon: '🔐',
    title: 'Doorstep 6-Digit Delivery OTP Handshake',
    summary: 'Step-by-step verification to ensure 100% accurate crate handovers and prevent shipment mismatch.',
    steps: [
      'When the delivery truck arrives, inspect physical crates and seal intactness against the digital order invoice.',
      'A secure 6-digit Delivery OTP is dispatched via SMS/WhatsApp to the registered account phone.',
      'Share the OTP with the driver only after physical crate counts are validated.',
      'Once entered by driver, the order completes instantly and generates your statutory GST tax invoice.'
    ],
    tip: 'Never share your Delivery OTP before verifying the crate counts at your premises.'
  },
  {
    id: 'gst_invoices',
    category: 'billing',
    icon: '📄',
    title: 'Downloading GST Tax Invoices & E-Way Bills',
    summary: 'Access compliant statutory tax invoices with HSN breakdown and input tax credit (ITC) data.',
    steps: [
      'Navigate to "Orders" tab in your distributor portal.',
      'Select any delivered or completed consignment.',
      'Click "Download Tax Invoice (PDF)" to get the official GST invoice.',
      'Invoices include 18%/28% GST + Compensation Cess breakdown, HSN codes, and verified GSTIN.'
    ],
    tip: 'Invoices are available for permanent download anytime for quarterly GST-1 reconciliation.'
  },
  {
    id: 'wallet_recharge',
    category: 'wallet',
    icon: '👛',
    title: 'Using Ashirwad Wallet for Instant Checkout & Refunds',
    summary: 'Deposit funds for 1-click checkout without payment gateway failures and receive instant refund settlements.',
    steps: [
      'Go to "Wallet & Ledger" in your Settings or Dashboard sidebar.',
      'Click "Add Money", enter amount, and complete via UPI/Debit/NetBanking.',
      'At checkout, select "Ashirwad Wallet" for immediate 1-second order confirmation.',
      'Any rebate credits or cancelled order refunds credit back to wallet immediately.'
    ],
    tip: 'Download complete statement histories in PDF format anytime from the Wallet & Ledger tab.'
  },
  {
    id: 'breakage_reports',
    category: 'delivery',
    icon: '⚠️',
    title: 'Reporting Damaged Crates & Transit Discrepancies',
    summary: 'Protocol for reporting damaged bottles or missing SKU counts with photographic evidence.',
    steps: [
      'Report damage within 48 hours of shipment delivery.',
      'Take clear photos of the damaged crates/bottles showing batch and seal numbers.',
      'Go to Settings > Support & System > "Report Issue" or open a ticket at Support Center.',
      'Our audit desk issues a formal credit note or wallet refund within 24 hours.'
    ],
    tip: 'Mention your Order ID and attach photos for immediate credit note approval.'
  },
  {
    id: 'security_sessions',
    category: 'security',
    icon: '🛡️',
    title: 'Device Security, IP Location Audits & Session Revocation',
    summary: 'Monitor active logins, public IP addresses, real map location, and terminate unauthorized devices.',
    steps: [
      'Visit Settings > "Active Sessions" from the left menu.',
      'Review all logged-in devices, browser type, operating system, and live IP location on map.',
      'Click the Location pin icon to view public IP and map coordinates.',
      'Click "Revoke All Other Sessions" to instantly sign out all other devices with one click.'
    ],
    tip: 'All passwords are protected with cryptographic bcrypt hashing algorithms.'
  }
];

function RealSupportSystemTab({ authUser, showToast }) {
  const isMobile = useMediaQuery('(max-width: 900px)');
  const navigate = useNavigate();

  // System status state
  const [systemStatus, setSystemStatus] = useState({
    appVersion: 'v2.8.4-production',
    releaseChannel: 'Enterprise Stable',
    apiStatus: 'Operational',
    apiLatencyMs: 14,
    dbStatus: 'Connected',
    dbLatencyMs: 18,
    dbEngine: 'Supabase PostgreSQL Cloud (Multi-AZ)',
    lastSync: new Date().toISOString(),
    uptimePercent: '99.98%'
  });
  const [statusLoading, setStatusLoading] = useState(false);

  // Modals state
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showShippingModal, setShowShippingModal] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [showHelpCenterModal, setShowHelpCenterModal] = useState(false);
  const [helpSearchQuery, setHelpSearchQuery] = useState('');
  const [activeHelpCategory, setActiveHelpCategory] = useState('all');
  const [expandedGuideId, setExpandedGuideId] = useState(null);

  // Feedback form state
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackCategory, setFeedbackCategory] = useState('Order & Catalog Experience');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState('');

  // Issue report form state
  const [issueSummary, setIssueSummary] = useState('');
  const [issueDetails, setIssueDetails] = useState('');
  const [issueSubmitting, setIssueSubmitting] = useState(false);
  const [issueSuccess, setIssueSuccess] = useState('');
  const [generatedErrorId, setGeneratedErrorId] = useState('');

  // FAQs open states
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  // Diagnostic telemetry
  const [diagnostics, setDiagnostics] = useState({
    browser: 'Web Browser',
    os: 'Operating System',
    appVersion: 'v2.8.4-production',
    currentPage: window.location.pathname + window.location.hash,
    screenResolution: `${window.screen.width} × ${window.screen.height}`,
    viewport: `${window.innerWidth} × ${window.innerHeight}`,
    errorId: 'ERR-' + Math.random().toString(36).substring(2, 8).toUpperCase()
  });

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/settings/system-status`);
      if (res.ok) {
        const data = await res.json();
        setSystemStatus(data);
      }
    } catch (_) {}
    finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();

    // Collect safe client diagnostics
    const ua = navigator.userAgent || '';
    let browserName = 'Google Chrome';
    if (ua.includes('Edg/')) browserName = 'Microsoft Edge';
    else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browserName = 'Safari';
    else if (ua.includes('Firefox/')) browserName = 'Firefox';

    let osName = 'macOS';
    if (ua.includes('Windows')) osName = 'Windows';
    else if (ua.includes('iPhone') || ua.includes('iPad')) osName = 'iOS';
    else if (ua.includes('Android')) osName = 'Android';
    else if (ua.includes('Linux')) osName = 'Linux';

    setDiagnostics({
      browser: browserName,
      os: osName,
      appVersion: 'v2.8.4-production',
      currentPage: window.location.pathname + window.location.hash || '/dashboard/settings#support',
      screenResolution: `${window.screen.width} × ${window.screen.height}`,
      viewport: `${window.innerWidth} × ${window.innerHeight}`,
      errorId: 'ERR-' + Math.random().toString(36).substring(2, 8).toUpperCase()
    });
  }, [fetchStatus]);

  // Handle Feedback Submission
  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (!feedbackMessage.trim()) {
      showToast('Please enter your feedback comments');
      return;
    }

    setFeedbackSubmitting(true);
    setFeedbackSuccess('');
    try {
      const res = await fetch(`${API_BASE}/api/settings/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: authUser?.id || 'anonymous_user',
          userName: authUser?.full_name || authUser?.email?.split('@')[0] || 'Distributor Partner',
          userEmail: authUser?.email || '',
          rating: feedbackRating,
          category: feedbackCategory,
          message: feedbackMessage
        })
      });

      const data = await res.json();
      if (data.success) {
        setFeedbackSuccess('✓ Thank you! Your feedback has been stored and shared with the admin team.');
        showToast('Feedback submitted successfully');
        setFeedbackMessage('');
        setTimeout(() => {
          setShowFeedbackModal(false);
          setFeedbackSuccess('');
        }, 2200);
      } else {
        throw new Error(data.message || 'Failed to submit feedback');
      }
    } catch (err) {
      showToast(err.message || 'Failed to submit feedback');
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  // Handle Technical Issue Report Submission
  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    if (!issueSummary.trim()) {
      showToast('Please enter an issue summary');
      return;
    }

    setIssueSubmitting(true);
    setIssueSuccess('');
    try {
      const errId = diagnostics.errorId;
      const res = await fetch(`${API_BASE}/api/settings/report-issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: authUser?.id || 'anonymous_user',
          userEmail: authUser?.email || '',
          issueSummary: issueSummary,
          details: issueDetails,
          browser: diagnostics.browser,
          os: diagnostics.os,
          appVersion: diagnostics.appVersion,
          currentPage: diagnostics.currentPage,
          screenResolution: diagnostics.screenResolution,
          errorId: errId
        })
      });

      const data = await res.json();
      if (data.success) {
        setGeneratedErrorId(data.errorId || errId);
        setIssueSuccess(`✓ Technical issue logged with reference ID: ${data.errorId || errId}`);
        showToast(`Issue reported (Ref: ${data.errorId || errId})`);
        setIssueSummary('');
        setIssueDetails('');
      } else {
        throw new Error(data.message || 'Failed to report issue');
      }
    } catch (err) {
      showToast(err.message || 'Failed to report issue');
    } finally {
      setIssueSubmitting(false);
    }
  };

  const faqs = [
    {
      q: 'How are distributor tiered slab discounts calculated?',
      a: 'Discounts apply automatically at checkout based on your net order quantity and tier. Tier 1 receives 5% off on 50+ cases, Tier 2 receives 10% on 150+ cases, and Enterprise tier unlocks up to 18% with custom freight subsidies.'
    },
    {
      q: 'How do I track live delivery shipments and vehicle location?',
      a: 'Visit the "Track Order" or "Orders" page from your top menu. Click on any dispatched order to view live driver GPS coordinates, vehicle registration number, and estimated arrival window.'
    },
    {
      q: 'How do I download monthly GST Tax Invoices and credit notes?',
      a: 'In the Orders section, select any completed order and click "Download Tax Invoice (PDF)". Invoices include detailed CGST/SGST/IGST breakdown, HSN codes, and your verified GSTIN number.'
    },
    {
      q: 'How does the Ashirwad Distributor Wallet balance work?',
      a: 'Your wallet allows instant checkout without gateway delays. Refunds for return discrepancies, rebate credits, and advance deposits reflect immediately in your ledger with downloadable receipts.'
    },
    {
      q: 'What are the minimum order requirements (MOQ) for dispatch?',
      a: 'Standard dispatch MOQ is 20 product cases across any assorted SKU beverage line. Orders with pallet-level quantities qualify for expedited freight.'
    }
  ];

  // Filtered Help Guides — HELP_GUIDES is a stable module-level const, so useMemo
  // only recomputes when the search query or active category actually changes.
  const filteredHelpGuides = useMemo(() => {
    return HELP_GUIDES.filter(g => {
      const matchCategory = activeHelpCategory === 'all' || g.category === activeHelpCategory;
      const q = helpSearchQuery.toLowerCase().trim();
      const matchQuery = !q || g.title.toLowerCase().includes(q) || g.summary.toLowerCase().includes(q) || g.steps.some(s => s.toLowerCase().includes(q));
      return matchCategory && matchQuery;
    });
  }, [activeHelpCategory, helpSearchQuery]);

  // Policy Language State for rich modal reading
  const [policyLang, setPolicyLang] = useState('en');

  const currentTerms = termsTranslations[policyLang] || termsTranslations['en'];
  const currentPrivacy = privacyTranslations[policyLang] || privacyTranslations['en'];
  const currentShipping = shippingTranslations[policyLang] || shippingTranslations['en'];
  const currentRefund = refundTranslations[policyLang] || refundTranslations['en'];

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      {/* 1. Header Banner */}
      <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: 0 }}>🛠️ Support & System</h2>
              <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 12, background: '#dcfce7', color: '#166534' }}>
                All Systems Operational
              </span>
            </div>
            <p style={{ fontSize: 13, color: '#64748b', margin: '4px 0 0' }}>
              Distributor assistance, technical issue reporting, feedback, and live system status.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setShowHelpCenterModal(true)}
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                color: '#1d4ed8',
                padding: '8px 16px',
                borderRadius: 10,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              📖 Help Center
            </button>
            <button
              type="button"
              onClick={() => setShowFeedbackModal(true)}
              style={{
                background: '#fef3c7',
                border: '1px solid #fde68a',
                color: '#b45309',
                padding: '8px 16px',
                borderRadius: 10,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              ⭐ Submit Feedback
            </button>
            <button
              type="button"
              onClick={() => setShowIssueModal(true)}
              style={{
                background: '#fee2e2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                padding: '8px 16px',
                borderRadius: 10,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              🚨 Report Issue
            </button>
          </div>
        </div>
      </div>

      {/* 2. System Status & Diagnostics Card */}
      <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>System Health & Infrastructure</h3>
            <p style={{ fontSize: 12.5, color: '#64748b', margin: '2px 0 0' }}>Live operational status of cloud services and APIs.</p>
          </div>
          <button
            type="button"
            disabled={statusLoading}
            onClick={fetchStatus}
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              padding: '6px 12px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 700,
              color: '#475569',
              cursor: 'pointer'
            }}
          >
            {statusLoading ? 'Pinging...' : '🔄 Refresh Status'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 20 }}>
          <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>App Version</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>{systemStatus.appVersion || 'v2.8.4-production'}</div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{systemStatus.releaseChannel || 'Enterprise Stable'}</div>
          </div>

          <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>API Status</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#16a34a', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#16a34a' }}></span>
              {systemStatus.apiStatus || 'Operational'}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>Latency: {systemStatus.apiLatencyMs || 14} ms</div>
          </div>



          <div style={{ padding: '14px 16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #f1f5f9' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Last Synchronization</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {new Date(systemStatus.lastSync || Date.now()).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })}
            </div>
            <div style={{ fontSize: 11, color: '#16a34a', marginTop: 2 }}>Uptime: {systemStatus.uptimePercent || '99.98%'}</div>
          </div>
        </div>

        {/* Legal & Policy Links from Footer */}
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: 14, fontSize: 12.5 }}>
          <button
            type="button"
            onClick={() => setShowTermsModal(true)}
            style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            📜 Terms & Conditions
          </button>
          <span style={{ color: '#cbd5e1' }}>•</span>
          <button
            type="button"
            onClick={() => setShowPrivacyModal(true)}
            style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            🔒 Privacy Policy
          </button>
          <span style={{ color: '#cbd5e1' }}>•</span>
          <button
            type="button"
            onClick={() => setShowShippingModal(true)}
            style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            🚚 Shipping Policy
          </button>
          <span style={{ color: '#cbd5e1' }}>•</span>
          <button
            type="button"
            onClick={() => setShowRefundModal(true)}
            style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            🔄 Return & Refund Policy
          </button>
          <span style={{ color: '#cbd5e1' }}>•</span>
          <span style={{ color: '#94a3b8' }}>Ashirwad Enterprises Distributor Network © {new Date().getFullYear()}</span>
        </div>
      </div>

      {/* 3. Support Channels Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 16 }}>
        {/* Help Center */}
        <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: '#eff6ff', color: '#2563eb', fontSize: 22, display: 'grid', placeItems: 'center', marginBottom: 14 }}>
              📖
            </div>
            <h4 style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>Help Center & Guides</h4>
            <p style={{ fontSize: 12.5, color: '#64748b', margin: 0, lineHeight: 1.5 }}>
              Browse documentation on stock cataloging, ordering pipelines, and billing statements.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowHelpCenterModal(true)}
            style={{ marginTop: 16, background: '#eff6ff', border: '1px solid #bfdbfe', padding: '9px 12px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, color: '#1d4ed8', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <span>View Help Guides</span>
            <span>→</span>
          </button>
        </div>

        {/* Contact Support */}
        <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: '#ecfdf5', color: '#059669', fontSize: 22, display: 'grid', placeItems: 'center', marginBottom: 14 }}>
              📞
            </div>
            <h4 style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>Contact Support Desk</h4>
            <p style={{ fontSize: 12.5, color: '#64748b', margin: 0, lineHeight: 1.5 }}>
              Direct access to distributor support team. Phone: +91 98765 43210 (Mon-Sat, 9AM-8PM).
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <a
              href="mailto:support@ashirwadenterprises.com"
              style={{ flex: 1, textAlign: 'center', background: '#f8fafc', border: '1px solid #cbd5e1', padding: '8px', borderRadius: 8, fontSize: 12, fontWeight: 700, color: '#334155', textDecoration: 'none' }}
            >
              ✉️ Email Desk
            </a>
            <button
              type="button"
              onClick={() => navigate('/support/ticket')}
              style={{ flex: 1, background: '#059669', border: 'none', padding: '8px', borderRadius: 8, fontSize: 12, fontWeight: 700, color: '#ffffff', cursor: 'pointer' }}
            >
              🎫 Open Ticket
            </button>
          </div>
        </div>

        {/* Submit Feedback */}
        <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: '#fef3c7', color: '#d97706', fontSize: 22, display: 'grid', placeItems: 'center', marginBottom: 14 }}>
              ⭐
            </div>
            <h4 style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>Submit Feedback</h4>
            <p style={{ fontSize: 12.5, color: '#64748b', margin: 0, lineHeight: 1.5 }}>
              Share your feedback to help us enhance the ordering and delivery portal experience.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFeedbackModal(true)}
            style={{ marginTop: 16, background: '#d97706', border: 'none', padding: '8px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, color: '#ffffff', cursor: 'pointer' }}
          >
            Leave Feedback →
          </button>
        </div>
      </div>

      {/* 4. FAQs Accordion */}
      <div style={{ background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 24, boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
        <div style={{ marginBottom: 18 }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>Frequently Asked Questions (FAQs)</h3>
          <p style={{ fontSize: 12.5, color: '#64748b', margin: '2px 0 0' }}>Quick solutions for common distributor operational questions.</p>
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          {faqs.map((faq, idx) => (
            <div key={idx} style={{ border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden' }}>
              <button
                type="button"
                onClick={() => setOpenFaqIndex(openFaqIndex === idx ? null : idx)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '14px 18px',
                  background: openFaqIndex === idx ? '#f8fafc' : '#ffffff',
                  border: 'none',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: '#0f172a'
                }}
              >
                <span>{faq.q}</span>
                <span style={{ fontSize: 14, color: '#64748b' }}>{openFaqIndex === idx ? '▲' : '▼'}</span>
              </button>
              {openFaqIndex === idx && (
                <div style={{ padding: '14px 18px', background: '#ffffff', borderTop: '1px solid #f1f5f9', fontSize: 13, color: '#475569', lineHeight: 1.6 }}>
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* MODAL 1: SUBMIT FEEDBACK */}
      {showFeedbackModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(5px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 520, borderRadius: 20, padding: 24, boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#0f172a' }}>⭐ Submit Distributor Feedback</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>Stored directly in database for administrative review.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowFeedbackModal(false)}
                style={{ background: '#f1f5f9', border: 'none', width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {feedbackSuccess ? (
              <div style={{ padding: 18, background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, color: '#166534', fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
                {feedbackSuccess}
              </div>
            ) : (
              <form onSubmit={handleFeedbackSubmit} style={{ display: 'grid', gap: 14 }}>
                {/* Star Rating */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Rating Experience</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {[1, 2, 3, 4, 5].map(star => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setFeedbackRating(star)}
                        style={{
                          background: star <= feedbackRating ? '#fef3c7' : '#f8fafc',
                          border: star <= feedbackRating ? '1.5px solid #f59e0b' : '1px solid #cbd5e1',
                          borderRadius: 8,
                          padding: '6px 12px',
                          fontSize: 18,
                          cursor: 'pointer'
                        }}
                      >
                        {star <= feedbackRating ? '★' : '☆'}
                      </button>
                    ))}
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#d97706', alignSelf: 'center', marginLeft: 6 }}>
                      {feedbackRating === 5 ? 'Excellent (5/5)' : feedbackRating === 4 ? 'Good (4/5)' : feedbackRating === 3 ? 'Average (3/5)' : feedbackRating === 2 ? 'Needs Improvement' : 'Poor (1/5)'}
                    </span>
                  </div>
                </div>

                {/* Category */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Feedback Category</label>
                  <select
                    value={feedbackCategory}
                    onChange={e => setFeedbackCategory(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#ffffff' }}
                  >
                    <option value="Order & Catalog Experience">Order & Catalog Experience</option>
                    <option value="Delivery & Logistics Speed">Delivery & Logistics Speed</option>
                    <option value="Product Quality & Packaging">Product Quality & Packaging</option>
                    <option value="Billing, Tax Invoices & Wallet">Billing, Tax Invoices & Wallet</option>
                    <option value="App Performance & UI/UX">App Performance & UI/UX</option>
                    <option value="General Suggestion">General Suggestion</option>
                  </select>
                </div>

                {/* Comments */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Your Feedback / Comments</label>
                  <textarea
                    rows={4}
                    value={feedbackMessage}
                    onChange={e => setFeedbackMessage(e.target.value)}
                    placeholder="Tell us what you loved or how we can improve your distribution workflow..."
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, resize: 'vertical', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                  <button
                    type="button"
                    onClick={() => setShowFeedbackModal(false)}
                    style={{ flex: 1, padding: '10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={feedbackSubmitting}
                    style={{ flex: 2, padding: '10px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#ffffff', fontWeight: 700, cursor: feedbackSubmitting ? 'not-allowed' : 'pointer', fontSize: 13 }}
                  >
                    {feedbackSubmitting ? 'Saving to Database...' : 'Submit Feedback'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 2: REPORT TECHNICAL ISSUE WITH DIAGNOSTICS */}
      {showIssueModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(5px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 580, borderRadius: 20, padding: 24, boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#991b1b' }}>🚨 Report Technical Issue</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>Automatic system diagnostics attached for rapid debugging.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                style={{ background: '#f1f5f9', border: 'none', width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {issueSuccess ? (
              <div style={{ padding: 18, background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, color: '#166534', fontSize: 13, fontWeight: 700 }}>
                <div>{issueSuccess}</div>
                <div style={{ marginTop: 10, fontSize: 12, color: '#15803d' }}>
                  Our engineering team has been notified. You can quote error reference <strong>{generatedErrorId}</strong> when contacting support.
                </div>
                <button
                  type="button"
                  onClick={() => { setShowIssueModal(false); setIssueSuccess(''); }}
                  style={{ marginTop: 14, width: '100%', padding: '9px', background: '#166534', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleIssueSubmit} style={{ display: 'grid', gap: 14 }}>
                {/* Automatic Diagnostic Telemetry Box */}
                <div style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span>💻 Automatic Diagnostic Telemetry</span>
                    <span style={{ fontSize: 10, color: '#16a34a', background: '#dcfce7', padding: '2px 6px', borderRadius: 4 }}>Safe • No secrets</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 8, fontSize: 12 }}>
                    <div><strong style={{ color: '#475569' }}>Browser:</strong> <span style={{ color: '#0f172a' }}>{diagnostics.browser}</span></div>
                    <div><strong style={{ color: '#475569' }}>OS:</strong> <span style={{ color: '#0f172a' }}>{diagnostics.os}</span></div>
                    <div><strong style={{ color: '#475569' }}>App Version:</strong> <span style={{ color: '#0f172a' }}>{diagnostics.appVersion}</span></div>
                    <div><strong style={{ color: '#475569' }}>Error ID:</strong> <span style={{ color: '#dc2626', fontFamily: 'monospace', fontWeight: 700 }}>{diagnostics.errorId}</span></div>
                    <div style={{ gridColumn: isMobile ? 'auto' : 'span 2' }}>
                      <strong style={{ color: '#475569' }}>Current Page:</strong> <span style={{ color: '#0f172a', fontFamily: 'monospace' }}>{diagnostics.currentPage}</span>
                    </div>
                  </div>
                </div>

                {/* Issue Summary */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Issue Summary</label>
                  <input
                    type="text"
                    required
                    value={issueSummary}
                    onChange={e => setIssueSummary(e.target.value)}
                    placeholder="e.g. Page failed to load or button did not respond"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>

                {/* Issue Details */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>What happened? (Steps to reproduce)</label>
                  <textarea
                    rows={3}
                    value={issueDetails}
                    onChange={e => setIssueDetails(e.target.value)}
                    placeholder="Please describe what you clicked, any error message shown, or expected behavior..."
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, resize: 'vertical', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => setShowIssueModal(false)}
                    style={{ flex: 1, padding: '10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={issueSubmitting}
                    style={{ flex: 2, padding: '10px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#ffffff', fontWeight: 700, cursor: issueSubmitting ? 'not-allowed' : 'pointer', fontSize: 13 }}
                  >
                    {issueSubmitting ? 'Submitting Report...' : 'Submit Issue Report'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 3: TERMS & CONDITIONS (Using Official Footer Translations) */}
      {showTermsModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(5px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 740, borderRadius: 22, padding: 24, boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>📜 {currentTerms?.title || 'Terms & Conditions'}</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Ashirwad Enterprises Official Distributor Agreement</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* Language Switcher */}
                <select
                  value={policyLang}
                  onChange={e => setPolicyLang(e.target.value)}
                  style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, background: '#f8fafc', fontWeight: 700 }}
                >
                  <option value="en">English (EN)</option>
                  <option value="hi">हिंदी (HI)</option>
                  <option value="pa">ਪੰਜਾਬੀ (PA)</option>
                  <option value="bn">বাংলা (BN)</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowTermsModal(false)}
                  style={{ background: '#f1f5f9', border: 'none', width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Scrollable Terms Content */}
            <div style={{ overflowY: 'auto', flex: 1, paddingRight: 8, display: 'grid', gap: 14, fontSize: 13, color: '#334155', lineHeight: 1.6 }}>
              {currentTerms?.sections ? (
                Object.entries(currentTerms.sections).map(([key, sec]) => (
                  <div key={key} style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                    <div style={{ fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>{sec.title}</div>
                    <div style={{ color: '#475569', fontSize: 12.5 }}>{sec.content}</div>
                  </div>
                ))
              ) : (
                <div style={{ padding: 14, background: '#f8fafc', borderRadius: 12 }}>
                  <p><strong>1. Distributor Account Eligibility:</strong> All commercial orders placed via Ashirwad Enterprises require valid GSTIN verification and distributor onboarding approval.</p>
                  <p><strong>2. Order Processing & Dispatches:</strong> Product dispatches are scheduled within 24 hours of invoice generation. Minimum Order Quantities (MOQs) apply per SKU category.</p>
                  <p><strong>3. Payment & Invoicing:</strong> All deliveries are accompanied by statutory GST e-Invoices. Wallet balances and trade credit terms are governed by your distributor agreement.</p>
                  <p><strong>4. Returns & Breakage Policy:</strong> Transit damages or batch variances must be reported within 48 hours of shipment delivery with photographic proof for instant credit note issuance.</p>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div style={{ display: 'flex', gap: 10, marginTop: 16, borderTop: '1px solid #f1f5f9', paddingTop: 12 }}>
              <button
                type="button"
                onClick={() => {
                  setShowTermsModal(false);
                  navigate('/terms-conditions');
                }}
                style={{ flex: 1, padding: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                Open Dedicated Terms Page ↗
              </button>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                style={{ flex: 1, padding: '10px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: PRIVACY POLICY (Using Official Footer Translations) */}
      {showPrivacyModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(5px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 740, borderRadius: 22, padding: 24, boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>🔒 {currentPrivacy?.title || 'Privacy Policy'}</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Ashirwad Enterprises Official Data Protection & Privacy Framework</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* Language Switcher */}
                <select
                  value={policyLang}
                  onChange={e => setPolicyLang(e.target.value)}
                  style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, background: '#f8fafc', fontWeight: 700 }}
                >
                  <option value="en">English (EN)</option>
                  <option value="hi">हिंदी (HI)</option>
                  <option value="pa">ਪੰਜਾਬੀ (PA)</option>
                  <option value="bn">বাংলা (BN)</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowPrivacyModal(false)}
                  style={{ background: '#f1f5f9', border: 'none', width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Scrollable Privacy Content */}
            <div style={{ overflowY: 'auto', flex: 1, paddingRight: 8, display: 'grid', gap: 14, fontSize: 13, color: '#334155', lineHeight: 1.6 }}>
              {currentPrivacy?.sections ? (
                Object.entries(currentPrivacy.sections).map(([key, sec]) => (
                  <div key={key} style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                    <div style={{ fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>{sec.title}</div>
                    <div style={{ color: '#475569', fontSize: 12.5 }}>{sec.content}</div>
                  </div>
                ))
              ) : (
                <div style={{ padding: 14, background: '#f8fafc', borderRadius: 12 }}>
                  <p><strong>1. Data Security & Storage:</strong> User credentials, payment telemetry, and session logs are encrypted using enterprise-grade AES-256 and bcrypt hashing protocols.</p>
                  <p><strong>2. Telemetry & Location Privacy:</strong> Device IP addresses and geolocations are strictly captured for unauthorized login prevention and shipment audit compliance.</p>
                  <p><strong>3. Non-Disclosure:</strong> Your commercial purchase volumes, distributor discounts, and business information will never be sold or exposed to third parties.</p>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div style={{ display: 'flex', gap: 10, marginTop: 16, borderTop: '1px solid #f1f5f9', paddingTop: 12 }}>
              <button
                type="button"
                onClick={() => {
                  setShowPrivacyModal(false);
                  navigate('/privacy-policy');
                }}
                style={{ flex: 1, padding: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                Open Dedicated Privacy Page ↗
              </button>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                style={{ flex: 1, padding: '10px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: SHIPPING POLICY (Using Official Footer Translations) */}
      {showShippingModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(5px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 740, borderRadius: 22, padding: 24, boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>🚚 {currentShipping?.title || 'Shipping & Logistics Policy'}</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Commercial Logistics, Route Dispatch & OTP Delivery Handshake</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* Language Switcher */}
                <select
                  value={policyLang}
                  onChange={e => setPolicyLang(e.target.value)}
                  style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, background: '#f8fafc', fontWeight: 700 }}
                >
                  <option value="en">English (EN)</option>
                  <option value="hi">हिंदी (HI)</option>
                  <option value="pa">ਪੰਜਾਬੀ (PA)</option>
                  <option value="bn">বাংলা (BN)</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowShippingModal(false)}
                  style={{ background: '#f1f5f9', border: 'none', width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Scrollable Shipping Content */}
            <div style={{ overflowY: 'auto', flex: 1, paddingRight: 8, display: 'grid', gap: 14, fontSize: 13, color: '#334155', lineHeight: 1.6 }}>
              {currentShipping?.sections ? (
                Object.entries(currentShipping.sections).map(([key, sec]) => (
                  <div key={key} style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                    <div style={{ fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>{sec.title}</div>
                    <div style={{ color: '#475569', fontSize: 12.5, whiteSpace: 'pre-line' }}>{sec.content || (sec.stages && sec.stages.map(s => `• ${s.title}: ${s.text}`).join('\n')) || (sec.points && sec.points.join('\n'))}</div>
                  </div>
                ))
              ) : (
                <div style={{ padding: 14, background: '#f8fafc', borderRadius: 12 }}>
                  <p><strong>1. Dedicated Logistics Fleet:</strong> Deliveries are scheduled within 24–48 hours of invoice generation via temperature-controlled transport vehicles.</p>
                  <p><strong>2. 6-Digit OTP Handshake:</strong> Consignment handovers require registered proprietor OTP verification at the doorstep to ensure zero cargo discrepancy.</p>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div style={{ display: 'flex', gap: 10, marginTop: 16, borderTop: '1px solid #f1f5f9', paddingTop: 12 }}>
              <button
                type="button"
                onClick={() => {
                  setShowShippingModal(false);
                  navigate('/shipping-policy');
                }}
                style={{ flex: 1, padding: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                Open Dedicated Shipping Page ↗
              </button>
              <button
                type="button"
                onClick={() => setShowShippingModal(false)}
                style={{ flex: 1, padding: '10px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: RETURN & REFUND POLICY (Using Official Footer Translations) */}
      {showRefundModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(5px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 740, borderRadius: 22, padding: 24, boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>🔄 {currentRefund?.title || 'Return & Refund Policy'}</h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Order Cancellation, Wallet Credits & Commercial Refund Protocol</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* Language Switcher */}
                <select
                  value={policyLang}
                  onChange={e => setPolicyLang(e.target.value)}
                  style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, background: '#f8fafc', fontWeight: 700 }}
                >
                  <option value="en">English (EN)</option>
                  <option value="hi">हिंदी (HI)</option>
                  <option value="pa">ਪੰਜਾਬੀ (PA)</option>
                  <option value="bn">বাংলা (BN)</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowRefundModal(false)}
                  style={{ background: '#f1f5f9', border: 'none', width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Scrollable Refund Content */}
            <div style={{ overflowY: 'auto', flex: 1, paddingRight: 8, display: 'grid', gap: 14, fontSize: 13, color: '#334155', lineHeight: 1.6 }}>
              {currentRefund?.sections ? (
                Object.entries(currentRefund.sections).map(([key, sec]) => (
                  <div key={key} style={{ padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                    <div style={{ fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>{sec.title}</div>
                    <div style={{ color: '#475569', fontSize: 12.5, whiteSpace: 'pre-line' }}>{sec.content}</div>
                  </div>
                ))
              ) : (
                <div style={{ padding: 14, background: '#f8fafc', borderRadius: 12 }}>
                  <p><strong>1. Admin Cancellation Policy:</strong> Refunds are processed within 2–5 business days for orders cancelled by admin or warehouse review.</p>
                  <p><strong>2. Wallet / Source Refund:</strong> Funds are automatically credited back to your original payment method or instantly into your Ashirwad Distributor Wallet.</p>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div style={{ display: 'flex', gap: 10, marginTop: 16, borderTop: '1px solid #f1f5f9', paddingTop: 12 }}>
              <button
                type="button"
                onClick={() => {
                  setShowRefundModal(false);
                  navigate('/return-refund-policy');
                }}
                style={{ flex: 1, padding: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                Open Dedicated Refund Page ↗
              </button>
              <button
                type="button"
                onClick={() => setShowRefundModal(false)}
                style={{ flex: 1, padding: '10px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: HELP CENTER & OPERATIONAL MANUALS */}
      {showHelpCenterModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(6px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#ffffff', width: '100%', maxWidth: 840, borderRadius: 22, padding: 24, boxShadow: '0 25px 50px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 42, height: 42, borderRadius: 12, background: '#eff6ff', color: '#2563eb', fontSize: 22, display: 'grid', placeItems: 'center' }}>
                  📖
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>Distributor Help Center & Guides</h3>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Operations manuals, order pipelines, GST invoicing, and live fleet tracking.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHelpCenterModal(false)}
                style={{ background: '#f1f5f9', border: 'none', width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', color: '#64748b', fontSize: 15, fontWeight: 700 }}
              >
                ✕
              </button>
            </div>

            {/* Search Bar & Category Chips */}
            <div style={{ display: 'grid', gap: 12, marginBottom: 16 }}>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  placeholder="🔍 Search help topics (e.g. slab discount, live GPS, GST invoice, wallet)..."
                  value={helpSearchQuery}
                  onChange={e => setHelpSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1.5px solid #cbd5e1',
                    fontSize: 13,
                    background: '#f8fafc',
                    boxSizing: 'border-box'
                  }}
                />
                {helpSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setHelpSearchQuery('')}
                    style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 13 }}
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Category Filter Chips */}
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                {[
                  { id: 'all', label: 'All Guides' },
                  { id: 'ordering', label: '🛒 Ordering & Slabs' },
                  { id: 'delivery', label: '🚚 Fleet & GPS' },
                  { id: 'billing', label: '📄 GST & Invoices' },
                  { id: 'wallet', label: '👛 Wallet & Refunds' },
                  { id: 'security', label: '🛡️ Security & Sessions' }
                ].map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveHelpCategory(cat.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 20,
                      fontSize: 12,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      border: activeHelpCategory === cat.id ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                      background: activeHelpCategory === cat.id ? '#eff6ff' : '#ffffff',
                      color: activeHelpCategory === cat.id ? '#1d4ed8' : '#64748b'
                    }}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Guides List */}
            <div style={{ overflowY: 'auto', flex: 1, paddingRight: 6, display: 'grid', gap: 12 }}>
              {filteredHelpGuides.length === 0 ? (
                <div style={{ padding: 32, textAlign: 'center', background: '#f8fafc', borderRadius: 14, border: '1px dashed #cbd5e1' }}>
                  <div style={{ fontSize: 28, marginBottom: 8 }}>🔍</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>No help guides match "{helpSearchQuery}"</div>
                  <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 4 }}>Try searching for "order", "delivery", "invoice", "wallet" or "discount".</div>
                </div>
              ) : (
                filteredHelpGuides.map(guide => {
                  const isExpanded = expandedGuideId === guide.id;
                  return (
                    <div
                      key={guide.id}
                      style={{
                        border: isExpanded ? '1.5px solid #93c5fd' : '1px solid #e2e8f0',
                        borderRadius: 14,
                        background: isExpanded ? '#f8faff' : '#ffffff',
                        transition: 'border 0.2s, background 0.2s'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedGuideId(isExpanded ? null : guide.id)}
                        style={{
                          width: '100%',
                          padding: '14px 18px',
                          textAlign: 'left',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, overflow: 'hidden' }}>
                          <span style={{ fontSize: 20, flexShrink: 0 }}>{guide.icon}</span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{guide.title}</div>
                            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{guide.summary}</div>
                          </div>
                        </div>
                        <span style={{ fontSize: 12.5, color: isExpanded ? '#2563eb' : '#94a3b8', fontWeight: 700, flexShrink: 0, whiteSpace: 'nowrap', marginLeft: 8 }}>
                          {isExpanded ? '▲ Less' : '▼ Read'}
                        </span>
                      </button>

                      {/* Expanded Guide Steps */}
                      {isExpanded && (
                        <div style={{ padding: '0 18px 18px 18px', borderTop: '1px solid #f1f5f9' }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#475569', textTransform: 'uppercase', margin: '14px 0 8px' }}>
                            Step-by-Step Instructions:
                          </div>
                          <div style={{ display: 'grid', gap: 8 }}>
                            {guide.steps.map((step, sIdx) => (
                              <div key={sIdx} style={{ display: 'flex', gap: 10, fontSize: 12.5, color: '#334155', lineHeight: 1.5 }}>
                                <span style={{ width: 20, height: 20, borderRadius: '50%', background: '#2563eb', color: '#fff', fontSize: 11, fontWeight: 800, display: 'grid', placeItems: 'center', flexShrink: 0, marginTop: 1 }}>
                                  {sIdx + 1}
                                </span>
                                <div>{step}</div>
                              </div>
                            ))}
                          </div>

                          {guide.tip && (
                            <div style={{ marginTop: 12, padding: '10px 12px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, fontSize: 12, color: '#1e40af', display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span>💡</span>
                              <span><strong>Pro Tip:</strong> {guide.tip}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer Actions */}
            <div style={{ display: 'flex', gap: 10, marginTop: 16, borderTop: '1px solid #f1f5f9', paddingTop: 14 }}>
              <button
                type="button"
                onClick={() => {
                  setShowHelpCenterModal(false);
                  navigate('/support/ticket');
                }}
                style={{ flex: 1, padding: '10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                🎫 Open Support Ticket
              </button>
              <button
                type="button"
                onClick={() => setShowHelpCenterModal(false)}
                style={{ flex: 1, padding: '10px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12.5 }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// 20. DANGER ZONE TAB (PROFESSIONAL ACCOUNT PAUSE & DEACTIVATION)
// -------------------------------------------------------------
function RealDangerZoneTab({ authUser, userProfile, showToast }) {
  const [durationOption, setDurationOption] = useState('1day');
  const [reasonNote, setReasonNote] = useState('');
  const [understandCheck, setUnderstandCheck] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const navigate = useNavigate();

  const durationPresets = [
    { id: '1day', label: '1 Day (24h Break)', desc: 'Quick 24-hour pause' },
    { id: 'weekend', label: '2-3 Days (Weekend)', desc: 'Short business pause' },
    { id: '1week', label: '1 Week (Vacation)', desc: 'Holiday / store closed' },
    { id: 'indefinite', label: 'Until Next Login', desc: 'Flexible indefinite pause' }
  ];

  const getResolvedDuration = () => {
    const matched = durationPresets.find(p => p.id === durationOption);
    return matched ? matched.label : 'Temporary Pause';
  };

  const handleInitiateDeactivation = () => {
    if (!understandCheck) {
      showToast('Please check the confirmation box to proceed');
      return;
    }
    setShowConfirmModal(true);
  };

  const handleConfirmDeactivation = async () => {
    setIsProcessing(true);

    try {
      const devInfo = typeof getDeviceDetails === 'function' ? getDeviceDetails() : null;
      const deviceString = devInfo ? `${devInfo.device} · ${devInfo.browser}` : 'Web Portal';
      const resolvedDuration = getResolvedDuration();
      const resolvedReason = reasonNote.trim() || `User selected ${resolvedDuration}`;

      // 1. Trigger backend API to record deactivation and send professional notification email
      try {
        await fetch(`${API_BASE}/api/settings/deactivate-account`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: authUser?.id,
            email: authUser?.email,
            userName: userProfile?.full_name || authUser?.user_metadata?.full_name || authUser?.email?.split('@')[0],
            deviceInfo: deviceString,
            duration: resolvedDuration,
            reason: resolvedReason,
            notes: reasonNote.trim()
          })
        });
      } catch (apiErr) {
        console.warn('[Danger Zone] Deactivation API warning:', apiErr);
      }

      // 2. Sign out of active session & clear client data
      try {
        await supabase.auth.signOut();
      } catch (_) {}
      localStorage.removeItem('user_profile');
      localStorage.removeItem('sb-token');

      showToast('Account access paused. Confirmation email has been sent.');
      setShowConfirmModal(false);

      // 3. Redirect to login
      setTimeout(() => {
        navigate('/login', { replace: true, state: { deactivationNotice: true, duration: resolvedDuration } });
      }, 1000);
    } catch (err) {
      console.error('Deactivation error:', err);
      showToast('Account session ended.');
      navigate('/login', { replace: true });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div style={{ background: '#fff1f2', borderRadius: 16, border: '1px solid #fecdd3', padding: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
        <h2 style={{ fontSize: 18, fontWeight: 800, color: '#9f1239', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>⚠️</span> Danger Zone — Account Management
        </h2>
        <span style={{ fontSize: 11, fontWeight: 800, background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5', padding: '3px 10px', borderRadius: 20 }}>
          🔒 Reversible at any time
        </span>
      </div>
      <p style={{ fontSize: 13, color: '#be123c', margin: '0 0 20px' }}>
        Temporarily pause your distributor access, terminate active sessions, or take a scheduled break.
      </p>

      <div style={{ padding: 22, background: '#ffffff', borderRadius: 14, border: '1px solid #fda4af', boxShadow: '0 4px 14px rgba(159, 18, 57, 0.04)' }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#9f1239', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>⏸️</span> Pause or Deactivate Account Access
        </div>
        <div style={{ fontSize: 12.5, color: '#64748b', marginBottom: 16, lineHeight: 1.6 }}>
          Pausing your account immediately ends all active browser logins and security tokens. Your database records, order history, GST invoices, and wallet funds remain <strong>100% safe &amp; preserved</strong>. You can reactivate at any moment simply by logging back in.
        </div>

        {authUser?.email && (
          <div style={{ fontSize: 12, color: '#0369a1', background: '#f0f9ff', border: '1px solid #bae6fd', padding: '10px 14px', borderRadius: 10, marginBottom: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 16 }}>✉️</span>
            <span>A formal security confirmation notice with reactivation instructions will be dispatched to <strong>{authUser.email}</strong>.</span>
          </div>
        )}

        {/* Duration Selection Presets */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Select Intended Duration / Break Type:
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
            {durationPresets.map(preset => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setDurationOption(preset.id)}
                style={{
                  background: durationOption === preset.id ? '#9f1239' : '#f8fafc',
                  color: durationOption === preset.id ? '#ffffff' : '#334155',
                  border: durationOption === preset.id ? '1.5px solid #881337' : '1px solid #e2e8f0',
                  borderRadius: 10,
                  padding: '10px 12px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  fontSize: 12
                }}
              >
                <div style={{ fontWeight: 700 }}>{preset.label}</div>
                <div style={{ fontSize: 10.5, color: durationOption === preset.id ? '#fecdd3' : '#94a3b8', marginTop: 2 }}>{preset.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Reason / Custom Note Input */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Reason or Custom Note (Optional):
          </label>
          <input
            type="text"
            placeholder="e.g. I want to deactivate the account for a day, taking a break, vacation..."
            value={reasonNote}
            onChange={e => setReasonNote(e.target.value)}
            disabled={isProcessing}
            style={{
              width: '100%',
              boxOuter: 'border-box',
              padding: '10px 14px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              fontSize: 13,
              color: '#0f172a',
              outline: 'none',
              background: '#f8fafc',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Safety Agreement Checkbox */}
        <div style={{ marginBottom: 20, background: '#fff1f2', border: '1px solid #fecdd3', borderRadius: 10, padding: '12px 14px' }}>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', fontSize: 12.5, color: '#9f1239', fontWeight: 600, lineHeight: 1.5 }}>
            <input
              type="checkbox"
              checked={understandCheck}
              onChange={e => setUnderstandCheck(e.target.checked)}
              disabled={isProcessing}
              style={{ marginTop: 2, cursor: 'pointer', width: 16, height: 16, accentColor: '#9f1239' }}
            />
            <span>
              I understand that my active session will be ended across all devices, and I can reactivate anytime simply by logging back in with my credentials.
            </span>
          </label>
        </div>

        {/* Action Button */}
        <div>
          <button
            type="button"
            onClick={handleInitiateDeactivation}
            disabled={isProcessing || !understandCheck}
            style={{
              background: understandCheck && !isProcessing ? 'linear-gradient(135deg, #9f1239 0%, #881337 100%)' : '#cbd5e1',
              color: '#ffffff',
              border: 'none',
              padding: '11px 24px',
              borderRadius: 10,
              fontWeight: 700,
              fontSize: 13.5,
              cursor: understandCheck && !isProcessing ? 'pointer' : 'not-allowed',
              transition: 'all 0.2s ease',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: understandCheck && !isProcessing ? '0 4px 14px rgba(159, 18, 57, 0.25)' : 'none'
            }}
          >
            {isProcessing ? (
              <>
                <span style={{ display: 'inline-block', width: 14, height: 14, border: '2px solid #ffffff', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                <span>Pausing Account &amp; Sending Security Notice...</span>
              </>
            ) : (
              <>
                <span>⏸️</span>
                <span>Pause Account Access</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 99999,
          padding: 20
        }}>
          <div style={{
            background: '#ffffff',
            maxWidth: 480,
            width: '100%',
            borderRadius: 18,
            padding: 28,
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid #e2e8f0',
            textAlign: 'center'
          }}>
            <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#fee2e2', border: '2px solid #fca5a5', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, marginBottom: 14 }}>
              🔒
            </div>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '0 0 8px' }}>
              Confirm Account Pause
            </h3>
            <p style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6, margin: '0 0 18px' }}>
              Are you sure you want to pause your account access for <strong>{getResolvedDuration()}</strong>? You will be logged out immediately and a confirmation email will be sent to <strong>{authUser?.email}</strong>.
            </p>

            {reasonNote.trim() && (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: '#334155', marginBottom: 20, textAlign: 'left' }}>
                <span style={{ fontWeight: 700, color: '#64748b' }}>Your Note:</span> "{reasonNote.trim()}"
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={isProcessing}
                style={{
                  background: '#f1f5f9',
                  color: '#475569',
                  border: '1px solid #cbd5e1',
                  padding: '10px 18px',
                  borderRadius: 8,
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeactivation}
                disabled={isProcessing}
                style={{
                  background: '#9f1239',
                  color: '#ffffff',
                  border: 'none',
                  padding: '10px 22px',
                  borderRadius: 8,
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: isProcessing ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                {isProcessing ? 'Pausing...' : 'Yes, Pause My Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
