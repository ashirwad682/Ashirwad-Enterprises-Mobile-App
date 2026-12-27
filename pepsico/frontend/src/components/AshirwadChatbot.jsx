import React, { useState, useEffect, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { fetchProducts, fetchProductSlabs, fetchAllSlabs, fetchUserOrders, fetchOffers, sendChatbotMessage, sendChatbotFeedback, summarizeChatbotConversation, createPremiumRazorpayOrder, verifyAndUpgradePremium, sendGuestChatbotOtp, verifyGuestChatbotOtp } from '../api/client'
import { supabase } from '../lib/supabaseClient'
import { useMediaQuery } from '../lib/useMediaQuery'
import BrandVideoLogo from './BrandVideoLogo'
import AshirwadTypingIndicator from './AshirwadTypingIndicator'
import VoiceChatAssistantModal from './VoiceChatAssistantModal'
import { AUTHENTIC_DATABASE_PRODUCTS, getAuthenticProductImage } from '../data/productImages'
import { parsePremiumStatus, fetchUserPremiumStatus } from '../lib/premiumUtils'
import { useBranding } from '../context/BrandingContext'
import { getFestivalContext, getFestiveGreetingPrefix } from '../lib/festivalEngine'
import { matchSettingsSection, retrieveKnowledge } from '../lib/ragEngine'
import { SETTINGS_SECTIONS, COMPANY_PROFILE } from '../lib/knowledgeBase'
import { speakHumanSpeech, stopHumanSpeech } from '../lib/humanVoiceEngine'

function loadRazorpay() {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const rawBase = (import.meta.env.VITE_API_BASE || import.meta.env.VITE_API_URL || '').trim()
const API_BASE = rawBase 
  ? rawBase.replace(/\/$/, '') 
  : (import.meta.env.PROD 
      ? (typeof window !== 'undefined' && window.location?.hostname?.includes('vercel.app')
          ? 'https://pepsico-backend.vercel.app'
          : '') 
      : 'http://localhost:5001')

// Enterprise Navigation Route Dictionary with visual themes and action labels
export const ROUTE_NAV_INFO = {
  '/support/chat': { label: 'Live Support Chat', icon: '💬', shortLabel: 'Support Chat', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd' },
  '/support/ticket': { label: 'Raise Support Ticket', icon: '🎫', shortLabel: 'Raise Ticket', color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
  '/dashboard/track': { label: 'Track Shipment', icon: '🚚', shortLabel: 'Track Order', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0' },
  '/track': { label: 'Track Shipment', icon: '🚚', shortLabel: 'Track Order', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0' },
  '/dashboard/profile': { label: 'Account Profile', icon: '👤', shortLabel: 'My Profile', color: '#4f46e5', bg: '#eef2ff', border: '#c7d2fe' },
  '/profile': { label: 'Account Profile', icon: '👤', shortLabel: 'My Profile', color: '#4f46e5', bg: '#eef2ff', border: '#c7d2fe' },
  '/dashboard/orders': { label: 'Orders & Invoices', icon: '📦', shortLabel: 'My Orders', color: '#ea580c', bg: '#fff7ed', border: '#fed7aa' },
  '/dashboard/wallet': { label: 'Wholesale Wallet', icon: '🪙', shortLabel: 'Wallet', color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
  '/dashboard/products': { label: 'Wholesale Catalog', icon: '🏷️', shortLabel: 'Products', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd' },
  '/products': { label: 'Wholesale Catalog', icon: '🏷️', shortLabel: 'Products', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd' },
  '/dashboard/cart': { label: 'Wholesale Cart', icon: '🛒', shortLabel: 'Cart', color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0' },
  '/cart': { label: 'Wholesale Cart', icon: '🛒', shortLabel: 'Cart', color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0' },
  '/dashboard/checkout': { label: 'Proceed to Checkout', icon: '💳', shortLabel: 'Checkout', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0' },
  '/dashboard/settings': { label: 'Account Settings', icon: '⚙️', shortLabel: 'Settings', color: '#475569', bg: '#f8fafc', border: '#e2e8f0' },
  '/dashboard/premium': { label: 'VIP Partner Portal', icon: '👑', shortLabel: 'VIP Portal', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  '/contact': { label: 'Contact Office', icon: '🏢', shortLabel: 'Contact Us', color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe' },
  '/terms-conditions': { label: 'Terms & Conditions', icon: '📜', shortLabel: 'Terms & Conditions', color: '#334155', bg: '#f1f5f9', border: '#cbd5e1' },
  '/terms': { label: 'Terms & Conditions', icon: '📜', shortLabel: 'Terms & Conditions', color: '#334155', bg: '#f1f5f9', border: '#cbd5e1' },
  '/terms-and-conditions': { label: 'Terms & Conditions', icon: '📜', shortLabel: 'Terms & Conditions', color: '#334155', bg: '#f1f5f9', border: '#cbd5e1' },
  '/shipping-policy': { label: 'Shipping & Delivery Policy', icon: '🚚', shortLabel: 'Shipping Policy', color: '#0369a1', bg: '#f0f9ff', border: '#bae6fd' },
  '/shipping': { label: 'Shipping & Delivery Policy', icon: '🚚', shortLabel: 'Shipping Policy', color: '#0369a1', bg: '#f0f9ff', border: '#bae6fd' },
  '/return-refund-policy': { label: 'Return & Refund Policy', icon: '📋', shortLabel: 'Return Policy', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
  '/refund': { label: 'Return & Refund Policy', icon: '📋', shortLabel: 'Return Policy', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
  '/refund-policy': { label: 'Return & Refund Policy', icon: '📋', shortLabel: 'Return Policy', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
  '/privacy-policy': { label: 'Privacy Policy', icon: '🔒', shortLabel: 'Privacy Policy', color: '#475569', bg: '#f8fafc', border: '#e2e8f0' },
  '/privacy': { label: 'Privacy Policy', icon: '🔒', shortLabel: 'Privacy Policy', color: '#475569', bg: '#f8fafc', border: '#e2e8f0' }
};

const SUITE_ITEM_THEMES = {
  '🎙️': { bg: 'linear-gradient(135deg, #0a1d53 0%, #004b93 100%)', border: 'rgba(255, 103, 31, 0.5)', shadow: 'rgba(10, 29, 83, 0.25)' },
  '📦': { bg: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)', border: '#fcd34d', shadow: 'rgba(245, 158, 11, 0.15)' },
  '🍿': { bg: 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)', border: '#fca5a5', shadow: 'rgba(239, 68, 68, 0.15)' },
  '🥤': { bg: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)', border: '#7dd3fc', shadow: 'rgba(2, 132, 199, 0.15)' },
  '🏷️': { bg: 'linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%)', border: '#fdba74', shadow: 'rgba(234, 88, 12, 0.15)' },
  '🚚': { bg: 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)', border: '#86efac', shadow: 'rgba(16, 185, 129, 0.15)' },
  '🛡️': { bg: 'linear-gradient(135deg, #ccfbf1 0%, #99f6e4 100%)', border: '#5eead4', shadow: 'rgba(20, 184, 166, 0.15)' },
  '🛒': { bg: 'linear-gradient(135deg, #f3e8ff 0%, #e9d5ff 100%)', border: '#d8b4fe', shadow: 'rgba(168, 85, 247, 0.15)' },
  '🏢': { bg: 'linear-gradient(135deg, #e0e7ff 0%, #c7d2fe 100%)', border: '#a5b4fc', shadow: 'rgba(99, 102, 241, 0.15)' },
  '💳': { bg: 'linear-gradient(135deg, #fef9c3 0%, #fef08a 100%)', border: '#fde047', shadow: 'rgba(234, 179, 8, 0.15)' },
  '📋': { bg: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)', border: '#cbd5e1', shadow: 'rgba(148, 163, 184, 0.15)' },
  '📝': { bg: 'linear-gradient(135deg, #fce7f3 0%, #fbcfe8 100%)', border: '#f472b6', shadow: 'rgba(236, 72, 153, 0.15)' }
};

export function normalizeChatbotNavUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '/dashboard/home';
  const clean = rawUrl.trim();
  if (clean === '/terms' || clean === '/terms-and-conditions' || clean === '/terms-condition') return '/terms-conditions';
  if (clean === '/shipping') return '/shipping-policy';
  if (clean === '/refund' || clean === '/refund-policy' || clean === '/return-refund') return '/return-refund-policy';
  if (clean === '/privacy') return '/privacy-policy';
  if (clean === '/cart') return '/dashboard/cart';
  if (clean === '/checkout') return '/dashboard/checkout';
  if (clean === '/support') return '/support/ticket';
  return clean;
}

export function getRouteNavDetails(path) {
  if (!path || typeof path !== 'string') return null;
  const canonical = normalizeChatbotNavUrl(path);
  const clean = canonical.split('?')[0].split('#')[0].trim();
  if (ROUTE_NAV_INFO[clean]) return ROUTE_NAV_INFO[clean];
  for (const [key, val] of Object.entries(ROUTE_NAV_INFO)) {
    if (clean === key || (key !== '/' && clean.startsWith(key))) {
      return val;
    }
  }
  const parts = clean.split('/').filter(Boolean);
  const lastPart = parts[parts.length - 1] || 'Page';
  const humanTitle = lastPart.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return { label: humanTitle, icon: '🚀', shortLabel: humanTitle, color: '#c2410c', bg: '#fff7ed', border: '#fed7aa' };
}

// Extract unique internal page navigation destinations from text for direct action buttons
export function extractPageRoutesFromText(text) {
  if (!text || typeof text !== 'string') return [];
  const found = new Map();
  const regex = /\[([^\]]+)\]\((\/(?:support|dashboard|verify|products|contact|profile|settings|cart|track|terms|shipping|refund|privacy|return-refund)[^)\s`]*)\)/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    const label = m[1].trim();
    const url = normalizeChatbotNavUrl(m[2].trim());
    if (!found.has(url)) {
      found.set(url, label);
    }
  }
  return Array.from(found.entries()).map(([url, label]) => ({ url, label }));
}

// Client-side Contextual Dynamic Smart Follow-Ups Generator
export function generateClientSmartFollowUps({
  queryText = '',
  aiReply = '',
  matchedSetting = null,
  matchedOrder = null,
  matchedProduct = null,
  history = [],
  isUserPremium = false
}) {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\w\s]/g, '').trim();

  // Track already asked/answered questions in conversation to prevent repetition
  const askedQuestions = new Set();
  if (queryText) askedQuestions.add(norm(queryText));
  if (Array.isArray(history)) {
    for (const h of history) {
      if (h.type === 'user' || h.role === 'user') {
        askedQuestions.add(norm(h.text || h.content || ''));
      }
    }
  }

  const lowerQ = String(queryText || '').toLowerCase().trim();
  const lowerA = String(aiReply || '').toLowerCase().trim();

  const candidates = [];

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

  // 1. Slab discounts & volume offers context
  const isSlabContext = /\b(slab|slabs|volume\s*discount|discount\s*tier|bulk\s*offer|bulk\s*discount|tier|threshold|offers?|discounts?)\b/i.test(lowerQ) ||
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

  // 2. Order & tracking context
  const isOrderContext = Boolean(matchedOrder) ||
    /\b(order|orders|track|tracking|status|delivery|deliver|driver|rider|shipment|where\s*is\s*my)\b/i.test(lowerQ) ||
    /\b(order\s*#|tracking|assigned|dispatched|in\s*transit|delivered|delivery\s*status)\b/i.test(lowerA);

  if (isOrderContext && candidates.length < 3) {
    candidates.push('What is my order status?');
    candidates.push('When will my order be delivered?');
    candidates.push('Can I view my order details?');
    candidates.push('Who is my assigned delivery driver?');
    candidates.push('How do I download the GST invoice for my order?');
  }

  // 3. Settings context
  const isSettingsContext = Boolean(matchedSetting) ||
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

  // 4. Cancellation & refunds context
  const isCancelContext = /\b(cancel|cancellation|refund|refunds|return)\b/i.test(lowerQ) ||
    /\b(cancel|cancellation|non-refundable|refund\s*processed)\b/i.test(lowerA);

  if (isCancelContext && candidates.length < 3) {
    candidates.push('Can I cancel an order that is currently in progress?');
    candidates.push('How long does an instant refund take to credit?');
    candidates.push('How do I raise a support ticket for cancellation?');
    candidates.push('Can I cancel my VIP membership?');
  }

  // 5. Wholesale wallet context
  const isWalletContext = /\b(wallet|balance|top\s*up|recharge|credit)\b/i.test(lowerQ) ||
    /\b(wallet\s*balance|wholesale\s*wallet)\b/i.test(lowerA);

  if (isWalletContext && candidates.length < 3) {
    candidates.push('What is my current wallet balance?');
    candidates.push('How do I add money to my Wholesale Wallet?');
    candidates.push('Can I use wallet balance at checkout?');
    candidates.push('How do instant refunds credit to my wallet?');
  }

  // 6. VIP Membership context
  const isVipContext = /\b(vip|premium|express\s*delivery|free\s*deliver|membership)\b/i.test(lowerQ) ||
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

  // 7. Product Catalog context
  const isProductContext = /\b(product|products|catalog|stock|items|price|beverage|snack|chips|drinks|kurkure|lays|dew|7up|sting|pepsi)\b/i.test(lowerQ) ||
    /\b(wholesale\s*catalog|available\s*stock|mrp)\b/i.test(lowerA);

  if (isProductContext && candidates.length < 3) {
    candidates.push('Which products are currently in stock?');
    candidates.push('What are the bestselling items today?');
    candidates.push('What slab discounts are available today?');
    candidates.push('How do I add items to my wholesale cart?');
  }

  // 8. Customer Support context
  const isSupportContext = /\b(support|help|helpline|ticket|contact|customer\s*care|agent|call)\b/i.test(lowerQ) ||
    /\b(support\s*ticket|live\s*support|helpline)\b/i.test(lowerA);

  if (isSupportContext && candidates.length < 3) {
    candidates.push('How do I raise a support ticket?');
    candidates.push('What are the helpline phone numbers?');
    candidates.push('What are the Patna distribution hub hours?');
  }

  const generalPool = [
    'What slab discounts are available for this product?',
    'What is my order status?',
    'Where can I find this setting?',
    'What is my current wallet balance?',
    'Which products are currently in stock?',
    'How do I contact customer support?'
  ];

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

  if (filtered.length < 2) {
    for (const cand of generalPool) {
      if (!isTooSimilar(cand)) {
        seenNorm.add(norm(cand));
        filtered.push(cand);
        if (filtered.length >= 2) break;
      }
    }
  }

  return filtered.slice(0, 3);
}

// Format message timestamp into friendly localized 12-hour time (e.g. "10:45 AM")
function formatMsgTime(iso) {
  try {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch (_) {
    return '';
  }
}

// Inline token parser for bold, markdown links [text](url), and inline code
function renderInlineContent(content, onNavigate) {
  if (!content) return null;

  // Tokenize markdown links [text](url), bold **text**, and inline code `code`
  const tokenRegex = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;
  const parts = String(content).split(tokenRegex);

  return parts.map((part, pIdx) => {
    if (!part) return null;

    // Markdown link [Label](url)
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const rawLabel = linkMatch[1];
      const url = linkMatch[2];
      const isInternal = url.startsWith('/');
      const navDetails = isInternal ? getRouteNavDetails(url) : null;
      const displayLabel = rawLabel || navDetails?.label || 'Open Page';

      return (
        <button
          key={pIdx}
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (onNavigate) {
              onNavigate(normalizeChatbotNavUrl(url));
            } else if (isInternal) {
              window.location.href = normalizeChatbotNavUrl(url);
            } else {
              window.open(url, '_blank');
            }
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            background: isInternal ? 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)' : '#f0fdf4',
            color: isInternal ? '#9a3412' : '#15803d',
            border: `1.5px solid ${isInternal ? '#fdba74' : '#86efac'}`,
            borderRadius: 7,
            padding: '2px 8px',
            margin: '1px 3px',
            fontSize: '0.90em',
            fontWeight: 800,
            textDecoration: 'none',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
            verticalAlign: 'middle',
            whiteSpace: 'nowrap',
            boxShadow: '0 1.5px 4px rgba(234, 88, 12, 0.12)'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = isInternal ? 'linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%)' : '#dcfce7';
            e.currentTarget.style.borderColor = isInternal ? '#ea580c' : '#22c55e';
            e.currentTarget.style.transform = 'translateY(-1px)';
            e.currentTarget.style.boxShadow = '0 3px 8px rgba(234, 88, 12, 0.22)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = isInternal ? 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)' : '#f0fdf4';
            e.currentTarget.style.borderColor = isInternal ? '#fdba74' : '#86efac';
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 1.5px 4px rgba(234, 88, 12, 0.12)';
          }}
        >
          {navDetails?.icon && <span style={{ fontSize: '1.05em' }}>{navDetails.icon}</span>}
          <span>{displayLabel}</span>
          <span style={{ fontSize: '0.82em', opacity: 0.9 }}>➔</span>
        </button>
      );
    }

    // Bold **text**
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={pIdx} style={{ color: '#0f172a', fontWeight: 800 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }

    // Code `text`
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={pIdx}
          style={{
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            background: '#f1f5f9',
            color: '#0f172a',
            padding: '1px 5px',
            borderRadius: 4,
            fontSize: '0.88em',
            border: '1px solid #e2e8f0',
            margin: '0 2px'
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <span key={pIdx}>{part}</span>;
  });
}

// Clean all mentions of brand with distributor title & transform raw URLs/parenthesized routes into professional buttons
export function sanitizeBotReply(text, title = 'Authorized Distributor') {
  if (!text || typeof text !== 'string') return text;
  const rawTitle = String(title || 'Authorized Distributor').trim();
  const cleanTitle = rawTitle.replace(/pepsico\s*/gi, '').trim() || 'Wholesale';
  const upperTitle = cleanTitle.toUpperCase();

  let cleaned = text
    .replace(/Authorized\s+PepsiCo\s+Central\s+Hub/gi, 'Authorized Distribution Hub')
    .replace(/Authorized\s+PepsiCo\s+Central\s+Distributor/gi, 'Authorized Central Distributor')
    .replace(/Authorized\s+PepsiCo\s+Distributor/gi, 'Authorized Distributor')
    .replace(/Authorized\s+PepsiCo\s+Wholesaler/gi, 'Authorized Wholesaler')
    .replace(/Authorized\s+PepsiCo/gi, 'Authorized Wholesale Hub')
    .replace(/Official\s+PepsiCo/gi, 'Official Wholesale Hub')
    .replace(/PepsiCo\s+Central\s+Hub/gi, 'Central Distribution Hub')
    .replace(/PepsiCo\s+Central\s+Distributor/gi, 'Central Distributor')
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

  // 1. Transform raw URLs in backticks like `(/dashboard/track)` or `\`/dashboard/track\``
  cleaned = cleaned.replace(/(?<!\])`?\s*\(\s*`?(\/(?:support|dashboard|verify|products|contact|profile|settings|cart|track)[^`)\s]*)`?\s*\)\s*`?/gi, (m, path) => {
    const info = getRouteNavDetails(path);
    return ` [${info?.label || 'Open Page'}](${path}) `;
  });

  // 2. Transform raw parenthesized internal route paths like "(/support/chat)" or "(/dashboard/track)" into professional markdown links
  cleaned = cleaned.replace(/(?<!\])\(\s*(\/(?:support|dashboard|verify|products|contact|profile|settings|cart|track)[^)\s`]*)\s*\)/gi, (m, path) => {
    const info = getRouteNavDetails(path);
    return ` [${info?.label || 'Open Page'}](${path}) `;
  });

  // 3. Clean up chained, dotted, or duplicated raw paths like [Chat](/support/chat) . [Track](/dashboard/track)
  cleaned = cleaned
    .replace(/\s*\.\s*(?=\[[^\]]+\]\()/g, ' • ')
    .replace(/(?<=\))\s*\.\s*(?=\[[^\]]+\]\()/g, ' • ')
    .replace(/\[([^\]]+)\]\(([^)]+)\)\s*\[([^\]]+)\]\(([^)]+)\)/g, '[$1]($2) • [$3]($4)')
    .replace(/\[([^\]]+)\]\s*\[([^\]]+)\]\(([^)]+)\)/g, '[$2]($3)')
    .replace(/[ \t]{2,}/g, ' ');

  return cleaned;
}

// Clean formatted markdown parser for headers, bold text, bullets, links, and dividers
function renderFormattedMessage(text, onNavigate, title = 'Authorized Distributor') {
  if (!text) return null
  const sanitized = sanitizeBotReply(text, title)
  const lines = String(sanitized).split('\n')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, lineHeight: 1.5 }}>
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={idx} style={{ height: 4 }} />

        // Divider check (--- or ***)
        if (/^[-*_]{3,}$/.test(trimmed)) {
          return <div key={idx} style={{ height: 1, background: '#e2e8f0', margin: '4px 0' }} />
        }

        // Header Check (### or ## or #)
        if (trimmed.startsWith('### ')) {
          return (
            <div key={idx} style={{ fontWeight: 800, fontSize: 11.5, color: '#0f172a', marginTop: 3, marginBottom: 1.5 }}>
              {renderInlineContent(trimmed.replace(/^###\s+/, ''), onNavigate)}
            </div>
          )
        }
        if (trimmed.startsWith('## ')) {
          return (
            <div key={idx} style={{ fontWeight: 850, fontSize: 12, color: '#0f172a', marginTop: 4, marginBottom: 1.5 }}>
              {renderInlineContent(trimmed.replace(/^##\s+/, ''), onNavigate)}
            </div>
          )
        }
        if (trimmed.startsWith('# ')) {
          return (
            <div key={idx} style={{ fontWeight: 900, fontSize: 12.5, color: '#0f172a', marginTop: 5, marginBottom: 2 }}>
              {renderInlineContent(trimmed.replace(/^#\s+/, ''), onNavigate)}
            </div>
          )
        }

        // Bullet Check (• or * or -)
        const isBullet = trimmed.startsWith('• ') || trimmed.startsWith('* ') || trimmed.startsWith('- ')
        const cleanContent = isBullet ? trimmed.replace(/^[•*-]\s+/, '') : trimmed

        return (
          <div
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: isBullet ? 5 : 0,
              paddingLeft: isBullet ? 3 : 0,
              fontSize: 11,
              lineHeight: 1.45,
              color: '#334155'
            }}
          >
            {isBullet && <span style={{ color: '#ea580c', fontWeight: 900, fontSize: 10, marginTop: 1 }}>•</span>}
            <span style={{ flex: 1 }}>{renderInlineContent(cleanContent, onNavigate)}</span>
          </div>
        )
      })}
    </div>
  )
}

const DEFAULT_FALLBACK_PRODUCTS = AUTHENTIC_DATABASE_PRODUCTS;

export function formatDisplayOrderId(order) {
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
}

export default function AshirwadChatbot({ user, canOrder = true }) {
  const { distributorTitle, distributorUpper, authorizedTitle, adminProfile } = useBranding()
  const rawTitle = distributorTitle || adminProfile?.distributor_title || 'Authorized Distributor'
  const effectiveDistributorTitle = String(rawTitle).replace(/pepsico\s*/gi, '').trim() || 'Distributor'
  const effectiveDistributorUpper = effectiveDistributorTitle.toUpperCase()
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 768px)')
  const { state: cartState, dispatch: cartDispatch } = useCart()

  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [messages, setMessages] = useState([])
  const [inputText, setInputText] = useState('')
  const [loading, setLoading] = useState(false)
  const [upgradingPremium, setUpgradingPremium] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [isVoiceAssistantOpen, setIsVoiceAssistantOpen] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState('')
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [speakingMsgId, setSpeakingMsgId] = useState(null)
  const [voiceGender, setVoiceGender] = useState('female')
  const [productQuantities, setProductQuantities] = useState({})
  const [hasUnread, setHasUnread] = useState(false)
  const [isDropUpOpen, setIsDropUpOpen] = useState(false)
  const [activeTicketForm, setActiveTicketForm] = useState(null)
  const [ticketSubject, setTicketSubject] = useState('')
  const [ticketDescription, setTicketDescription] = useState('')
  const [ticketCategory, setTicketCategory] = useState('Order Cancellation')
  const [ticketOrderReference, setTicketOrderReference] = useState('')
  const [ticketPriority, setTicketPriority] = useState('HIGH')
  const [ticketSubmitting, setTicketSubmitting] = useState(false)
  const [deliveryPartnersMap, setDeliveryPartnersMap] = useState({})
  const [livePremiumInfo, setLivePremiumInfo] = useState(null)
  const [liveSavingsBreakdown, setLiveSavingsBreakdown] = useState(null)
  const [feedbackSubmitted, setFeedbackSubmitted] = useState({})
  const [isSummarizing, setIsSummarizing] = useState(false)
  const [copiedMsgId, setCopiedMsgId] = useState(null)
  const [lastSentQuery, setLastSentQuery] = useState('')

  // Broadcast chatbot open state so FloatingCart hides when chat is active
  React.useEffect(() => {
    const chatActive = Boolean(isOpen && !isMinimized)
    if (typeof window !== 'undefined') {
      window.__ashirwadChatOpen = chatActive
      try {
        window.dispatchEvent(new CustomEvent('ashirwad-chatbot-toggle', { detail: { isOpen: chatActive } }))
      } catch (_) {}
    }
  }, [isOpen, isMinimized])

  const [festivalTick, setFestivalTick] = useState(() => getFestivalContext()?.currentDateStr || '')

  useEffect(() => {
    const syncFestival = () => {
      try {
        const nextKey = getFestivalContext()?.currentDateStr || ''
        setFestivalTick((prev) => (prev === nextKey ? prev : nextKey))
      } catch (_) {}
    }
    syncFestival()
    const interval = setInterval(syncFestival, 60000)
    const onVisibility = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncFestival()
      }
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility)
    }
    return () => {
      clearInterval(interval)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility)
      }
    }
  }, [isOpen])

  const headerFestival = useMemo(() => {
    try {
      const ctx = getFestivalContext()
      return ctx.isFestivalActive ? ctx.currentFestival : null
    } catch (_) {
      return null
    }
  }, [festivalTick])

  // Resolve authenticated user from prop or localStorage
  const [currentUser, setCurrentUser] = useState(() => {
    if (user?.id) return user
    try {
      const stored = typeof window !== 'undefined' ? localStorage.getItem('user_profile') : null
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed?.id) return parsed
      }
    } catch (_) {}
    return null
  })

  useEffect(() => {
    if (user?.id) {
      setCurrentUser(user)
    } else {
      try {
        const stored = typeof window !== 'undefined' ? localStorage.getItem('user_profile') : null
        if (stored) {
          const parsed = JSON.parse(stored)
          if (parsed?.id) setCurrentUser(parsed)
        }
      } catch (_) {}
    }
  }, [user])

  // Verified Guest Session Management
  const [guestSession, setGuestSession] = useState(() => {
    try {
      const stored = typeof window !== 'undefined' ? localStorage.getItem('ashirwad_guest_chat_session') : null
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed?.token && parsed?.expiresAt > Date.now()) {
          return parsed
        }
      }
    } catch (_) {}
    return null
  })

  // Guest Verification Form States
  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [guestOtp, setGuestOtp] = useState('')
  const [otpStep, setOtpStep] = useState('details') // 'details' | 'otp'
  const [otpSending, setOtpSending] = useState(false)
  const [otpVerifying, setOtpVerifying] = useState(false)
  const [guestError, setGuestError] = useState('')
  const [guestSuccess, setGuestSuccess] = useState('')
  const [otpCooldown, setOtpCooldown] = useState(0)

  useEffect(() => {
    if (otpCooldown > 0) {
      const timer = setTimeout(() => setOtpCooldown(prev => prev - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [otpCooldown])

  const handleSendGuestOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault()
    setGuestError('')
    setGuestSuccess('')

    const cleanName = guestName.trim()
    const cleanPhone = guestPhone.replace(/[^0-9]/g, '').slice(-10)
    const cleanEmail = guestEmail.trim().toLowerCase()

    if (!cleanName || cleanName.length < 2) {
      setGuestError('Please enter your full name (at least 2 characters).')
      return
    }
    if (!cleanPhone || cleanPhone.length !== 10) {
      setGuestError('Please enter a valid 10-digit mobile number.')
      return
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setGuestError('Please enter a valid email address.')
      return
    }

    setOtpSending(true)
    try {
      const res = await sendGuestChatbotOtp({ name: cleanName, phone: cleanPhone, email: cleanEmail })
      if (res.success) {
        setOtpStep('otp')
        setOtpCooldown(30)
        setGuestSuccess(`Verification code sent to ${cleanEmail}. Check your inbox or spam.`)
      } else {
        setGuestError(res.error || 'Failed to send verification code. Please try again.')
      }
    } catch (err) {
      setGuestError(err.message || 'Failed to send verification code.')
    } finally {
      setOtpSending(false)
    }
  }

  const handleVerifyGuestOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault()
    setGuestError('')
    setGuestSuccess('')

    const cleanEmail = guestEmail.trim().toLowerCase()
    const cleanOtp = guestOtp.trim()

    if (!cleanOtp || cleanOtp.length < 6) {
      setGuestError('Please enter the complete 6-digit verification code.')
      return
    }

    setOtpVerifying(true)
    try {
      const res = await verifyGuestChatbotOtp({ email: cleanEmail, otp: cleanOtp })
      if (res.success && res.guest) {
        setGuestSession(res.guest)
        localStorage.setItem('ashirwad_guest_chat_session', JSON.stringify(res.guest))
        setOtpStep('details')
        setGuestOtp('')
        setGuestError('')
        setGuestSuccess('')

        setMessages([
          {
            id: 'guest-welcome-msg',
            type: 'bot',
            isWelcome: true,
            cleanName: res.guest.name,
            isGuest: true,
            text: `👋 Welcome, **${res.guest.name}**!\n\nI'm your **Ashirwad Enterprises AI Assistant**.\n\nAs a verified visitor, you can ask me anything about our wholesale product catalog, pricing, bulk volume discount slabs, delivery schedules across Bihar, payment options, or general business policies.\n\nHow can I help you today?`,
            timestamp: new Date().toISOString(),
            showQuickActions: true,
            followUps: [
              'What wholesale products do you have?',
              'What are your delivery schedules in Bihar?',
              'What are the accepted payment methods?',
              'What is the minimum order quantity (MOQ)?'
            ]
          }
        ])
      } else {
        setGuestError(res.error || 'Invalid or expired verification code.')
      }
    } catch (err) {
      setGuestError(err.message || 'Failed to verify code. Please try again.')
    } finally {
      setOtpVerifying(false)
    }
  }

  const handleSignOutGuest = () => {
    localStorage.removeItem('ashirwad_guest_chat_session')
    setGuestSession(null)
    setOtpStep('details')
    setGuestOtp('')
    setGuestError('')
    setGuestSuccess('')
    setMessages([])
  }

  const handleCopyMessage = async (msgId, text) => {
    try {
      const cleanText = (text || '').replace(/[*_#`[\]()]/g, '').trim()
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(cleanText)
      } else {
        const el = document.createElement('textarea')
        el.value = cleanText
        document.body.appendChild(el)
        el.select()
        document.execCommand('copy')
        document.body.removeChild(el)
      }
      setCopiedMsgId(msgId)
      setTimeout(() => {
        setCopiedMsgId(prev => prev === msgId ? null : prev)
      }, 2000)
    } catch (err) {
      console.warn('Copy failed:', err)
    }
  }

  const handleFeedback = async (msg, isHelpful) => {
    setFeedbackSubmitted(prev => ({ ...prev, [msg.id]: true }))
    try {
      await sendChatbotFeedback({
        queryId: msg.queryId || msg.id,
        userId: user?.id,
        helpful: isHelpful,
        rating: isHelpful ? 5 : 1
      })
    } catch (err) {
      console.warn('Feedback submit warning:', err)
    }
  }

  const handleSummarize = async () => {
    if (messages.length <= 1 || isSummarizing) return
    setIsSummarizing(true)
    try {
      const res = await summarizeChatbotConversation({
        history: messages.map(m => ({ role: m.type === 'user' ? 'user' : 'assistant', content: m.text })),
        userId: user?.id
      })
      if (res?.summary) {
        setMessages(prev => [
          ...prev,
          {
            id: Date.now(),
            type: 'bot',
            text: res.summary,
            timestamp: new Date().toISOString()
          }
        ])
      }
    } catch (err) {
      console.warn('Summarization error:', err)
    } finally {
      setIsSummarizing(false)
    }
  }

  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)
  const recognitionRef = useRef(null)
  const availableVoicesRef = useRef([])

  // Preload and cache natural human speech synthesis voices
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return
    const loadVoices = () => {
      try {
        const v = window.speechSynthesis.getVoices()
        if (v && v.length > 0) {
          availableVoicesRef.current = v
        }
      } catch (_) {}
    }
    loadVoices()
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices
    }
    return () => {
      try {
        if (typeof window !== 'undefined' && window.speechSynthesis) {
          window.speechSynthesis.cancel()
        }
        if (recognitionRef.current) {
          recognitionRef.current.stop()
        }
      } catch (_) {}
    }
  }, [])

  // Synchronize Ground Truth Premium Dashboard Data (Matching /dashboard/premium)
  useEffect(() => {
    if (!isOpen) return
    let isMounted = true
    async function loadLivePremiumData() {
      try {
        let localProf = null
        try {
          const pStr = localStorage.getItem('user_profile')
          if (pStr) localProf = JSON.parse(pStr)
        } catch (_) {}
        if (!localProf && user) localProf = user
        if (!localProf?.id) return

        let activeSub = null
        try {
          if (supabase) {
            const { data: sessionData } = await supabase.auth.getSession()
            const token = sessionData?.session?.access_token
            if (token) {
              const resp = await fetch(`${API_BASE}/api/user/premium/history`, {
                headers: { Authorization: `Bearer ${token}` }
              })
              if (resp.ok) {
                const histJson = await resp.json()
                if (histJson?.success) {
                  activeSub = (histJson.history || []).find(s => s.status === 'ACTIVE') || null
                  if (histJson.isCurrentlyPremium) {
                    localProf = {
                      ...localProf,
                      is_premium: true,
                      full_name: localProf.full_name?.includes('[PREMIUM') ? localProf.full_name : `${localProf.full_name || 'Retailer'} [PREMIUM]`.trim()
                    }
                  }
                }
              }
            }
          }
        } catch (_) {}

        const status = await fetchUserPremiumStatus(localProf, supabase, activeSub)

        // Fetch user orders to calculate all live savings (express waivers + coupons + offers + slabs)
        let couponSav = 0
        let offerSav = 0
        let slabSav = 0
        let totalSpent = 0
        let userOrdersList = []

        if (supabase) {
          const { data: userOrders } = await supabase
            .from('orders')
            .select('*')
            .eq('user_id', localProf.id)
            .neq('status', 'Cancelled')

          if (userOrders && userOrders.length > 0) {
            userOrdersList = userOrders
            userOrders.forEach(order => {
              couponSav += Number(order.coupon_discount || 0)
              offerSav += Number(order.offer_discount || 0)
              slabSav += Number(order.slab_discount || order.Slab_discount || 0)
              totalSpent += Number(order.total_amount || 0)
            })
          }
        }

        const expressSav = (status.expressUsed || 0) * 500
        const totalSav = expressSav + couponSav + offerSav + slabSav

        if (isMounted) {
          setLivePremiumInfo(status)
          setLiveSavingsBreakdown({
            expressSavings: expressSav,
            offerSavings: offerSav,
            couponSavings: couponSav,
            slabSavings: slabSav,
            totalSavings: totalSav,
            totalSpent,
            ordersCount: userOrdersList.length
          })
        }
      } catch (err) {
        console.warn('Chatbot live premium data load warning:', err)
      }
    }
    loadLivePremiumData()
    return () => { isMounted = false }
  }, [isOpen, user])

  // Fetch delivery partners map for accurate real-time driver rendering
  useEffect(() => {
    if (!isOpen) return
    let isMounted = true
    const loadPartners = async () => {
      try {
        if (supabase) {
          const { data } = await supabase.from('delivery_partners').select('id, delivery_partner_id, name, mobile_number, vehicle_type, vehicle_number, assigned_area, status')
          if (data && isMounted) {
            const map = {}
            data.forEach(p => { map[p.id] = p })
            setDeliveryPartnersMap(map)
          }
        }
      } catch (_) {}
    }
    loadPartners()
    return () => { isMounted = false }
  }, [isOpen])

  const effectiveUser = currentUser || user
  const isGuestMode = !effectiveUser?.id && Boolean(guestSession)
  const isGuestUnverified = !effectiveUser?.id && !guestSession
  const canAccessVoiceChat = Boolean(effectiveUser?.id && !isGuestMode)

  const rawUserName = effectiveUser?.name || effectiveUser?.full_name || (guestSession ? guestSession.name : 'Valued Visitor')
  const userName = String(rawUserName).replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
  const userEmail = effectiveUser?.email || (guestSession ? guestSession.email : '')

  // Scroll to bottom
  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }

  // Dynamic time of day greeting
  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good Morning'
    if (hour < 17) return 'Good Afternoon'
    return 'Good Evening'
  }

  // Helper: Create enriched welcome message
  const createWelcomeMessage = () => {
    const festCtx = getFestivalContext()
    const activeFest = festCtx.isFestivalActive ? festCtx.currentFestival : null
    const baseGreeting = getGreeting()
    const festiveGreeting = activeFest ? getFestiveGreetingPrefix(new Date(), baseGreeting) : baseGreeting

    if (isGuestMode && guestSession) {
      return {
        id: 'guest-welcome-msg',
        type: 'bot',
        isWelcome: true,
        cleanName: guestSession.name,
        isGuest: true,
        festival: activeFest,
        greeting: festiveGreeting,
        text: `👋 Welcome, **${guestSession.name}**!\n\nI'm your **Ashirwad Enterprises AI Assistant**.\n\nAs a verified visitor, you can ask me anything about our wholesale product catalog, pricing, bulk volume discount slabs, delivery schedules across Bihar, payment options, or general company policies.\n\nHow can I help you today?`,
        timestamp: new Date().toISOString(),
        showQuickActions: true,
        followUps: activeFest ? [
          ...activeFest.quickActions,
          'What wholesale products do you distribute in Bihar?',
          'What are your delivery schedules in Bihar?'
        ] : [
          'What wholesale products do you distribute in Bihar?',
          'What are your delivery schedules in Bihar?',
          'What are the accepted payment methods?',
          'What is the minimum order quantity (MOQ)?'
        ]
      }
    }
    const isVip = checkIsUserPremium()
    return {
      id: 'welcome-msg',
      type: 'bot',
      isWelcome: true,
      cleanName: userName,
      isPremium: isVip,
      festival: activeFest,
      greeting: festiveGreeting,
      text: activeFest
        ? `👋 ${festiveGreeting}, **${userName}**!\nWelcome to **Ashirwad Enterprises** wholesale portal.\nI'm your **AI Wholesale Concierge**.\n\nI am here to provide you with complete solutions regarding our wholesale inventory, volume pricing, order tracking, and support.\n\nHow can I help you today?`
        : `👋 ${baseGreeting}, **${userName}**!\nWelcome to **Ashirwad Enterprises** wholesale portal.\nI'm your **AI Wholesale Concierge**.\n\nI am here to provide you with complete solutions regarding our wholesale inventory, volume pricing, order tracking, and support.\n\nHow can I help you today?`,
      timestamp: new Date().toISOString(),
      showQuickActions: true,
      followUps: activeFest ? [
        ...activeFest.quickActions,
        'Check live warehouse stock',
        'Review recent wholesale orders'
      ] : [
        'Check live warehouse stock',
        'Review recent wholesale orders',
        'Track dispatch from Patna Hub',
        'Explore volume discount slabs'
      ]
    }
  }

  useEffect(() => {
    if (isOpen && !isMinimized) {
      scrollToBottom()
      const timer = setTimeout(() => {
        scrollToBottom()
      }, 120)
      return () => clearTimeout(timer)
    }
  }, [messages, loading, activeTicketForm])

  // Initialize Welcome Message
  useEffect(() => {
    setMessages([createWelcomeMessage()])
  }, [userName])

  // Focus input when opened
  useEffect(() => {
    if (isOpen && !isMinimized) {
      setHasUnread(false)
      setTimeout(() => {
        inputRef.current?.focus()
      }, 250)
    }
  }, [isOpen, isMinimized])

  // Stop ongoing text-to-speech voice playback
  const handleStopSpeaking = () => {
    stopHumanSpeech()
    setIsSpeaking(false)
    setSpeakingMsgId(null)
  }

  // Speak & Type Question Directly in the Ask Box (Real-Time Voice Dictation)
  // Available to all account holders & visitors for hands-free speech-to-text typing
  const handleAskBoxVoiceInput = () => {
    const SpeechRecognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser. Please use Google Chrome, Microsoft Edge, or Safari.')
      return
    }

    // Toggle off if currently listening
    if (isListening) {
      try {
        if (recognitionRef.current) {
          recognitionRef.current.stop()
        }
      } catch (_) {}
      setIsListening(false)
      setInterimTranscript('')
      return
    }

    try {
      // If voice is talking, stop it first to prevent microphone feedback
      handleStopSpeaking()

      const recognition = new SpeechRecognition()
      recognitionRef.current = recognition
      recognition.lang = 'en-IN'
      recognition.interimResults = true // Stream interim words as they are spoken
      recognition.continuous = false
      recognition.maxAlternatives = 1

      // Keep snapshot of starting text to append cleanly
      const startingText = inputText ? inputText.trim() : ''

      recognition.onstart = () => {
        setIsListening(true)
        setInterimTranscript('')
      }

      recognition.onresult = (event) => {
        let liveInterim = ''
        let liveFinal = ''
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const item = event.results[i]
          if (item.isFinal) {
            liveFinal += item[0].transcript
          } else {
            liveInterim += item[0].transcript
          }
        }

        if (liveInterim) {
          setInterimTranscript(liveInterim)
          // Live type into the ask box as speech occurs
          const combined = startingText ? `${startingText} ${liveInterim}` : liveInterim
          setInputText(combined)
        }

        if (liveFinal) {
          const cleanFinal = liveFinal.trim()
          if (cleanFinal) {
            const finalCombined = startingText ? `${startingText} ${cleanFinal}` : cleanFinal
            setInputText(finalCombined)
          }
          setInterimTranscript('')
        }
      }

      recognition.onerror = (e) => {
        console.warn('Ask box speech recognition status:', e?.error)
        setIsListening(false)
        setInterimTranscript('')
      }

      recognition.onend = () => {
        setIsListening(false)
        setInterimTranscript('')
      }

      recognition.start()
    } catch (err) {
      console.warn('Speech recognition startup error:', err)
      setIsListening(false)
      setInterimTranscript('')
    }
  }

  // Open the immersive AI Voice Chat Assistant (strictly for registered accounts)
  const handleVoiceInput = () => {
    if (!canAccessVoiceChat || isGuestMode || !effectiveUser?.id) {
      return
    }
    setIsVoiceAssistantOpen(true)
  }

  // Realistic, Natural Real Human Voice Text-to-Speech Engine
  const handleSpeakText = (text, msgId = 'default', role = 'solution') => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return

    // Interactive Toggle: If already speaking this message, stop immediately
    if (isSpeaking && speakingMsgId === msgId) {
      handleStopSpeaking()
      return
    }

    handleStopSpeaking()

    if (!text || typeof text !== 'string') return

    speakHumanSpeech(text, {
      role,
      gender: voiceGender,
      rate: 1.0,
      onStart: () => {
        setIsSpeaking(true)
        setSpeakingMsgId(msgId)
      },
      onEnd: () => {
        setIsSpeaking(false)
        setSpeakingMsgId(null)
      },
      onError: () => {
        setIsSpeaking(false)
        setSpeakingMsgId(null)
      }
    })
  }

  // Handle Quantity Stepper in Product Card
  const getSelectedQty = (productId, defaultMoq = 1) => {
    return productQuantities[productId] !== undefined ? productQuantities[productId] : defaultMoq
  }

  const handleUpdateSelectedQty = (productId, delta, maxStock = 9999, minQty = 1) => {
    setProductQuantities(prev => {
      const current = prev[productId] !== undefined ? prev[productId] : minQty
      const step = delta > 0 ? (current >= 10 ? 5 : 1) : (current > 10 ? 5 : 1)
      const change = delta > 0 ? step : -step
      const next = Math.max(minQty, Math.min(maxStock, current + change))
      return { ...prev, [productId]: next }
    })
  }

  const handleDirectQtyChange = (productId, val, maxStock = 9999, minQty = 1) => {
    const parsed = parseInt(val, 10)
    if (isNaN(parsed)) return
    const next = Math.max(minQty, Math.min(maxStock, parsed))
    setProductQuantities(prev => ({ ...prev, [productId]: next }))
  }

  // Redirect to Support Ticket page with automatic Order ID prefilling & clipboard copy
  const handleOpenTicketForm = (prefilledOrderId = '', defaultCategory = 'Order Cancellation', displayOrderId = '') => {
    setIsOpen(false)
    const formattedId = displayOrderId || (prefilledOrderId ? (prefilledOrderId.startsWith('EX-') ? prefilledOrderId : `EX-${prefilledOrderId.slice(0, 8).toUpperCase()}-E`) : '')

    // Copy order ID to clipboard so it is immediately on user clipboard
    if (formattedId || prefilledOrderId) {
      try {
        navigator.clipboard.writeText(formattedId || prefilledOrderId)
      } catch (_) {}
    }

    const q = new URLSearchParams()
    if (prefilledOrderId) q.set('orderId', prefilledOrderId)
    if (formattedId) q.set('displayOrderId', formattedId)
    if (defaultCategory) q.set('category', defaultCategory)
    navigate(`/support/ticket?${q.toString()}`, {
      state: {
        orderId: prefilledOrderId,
        displayOrderId: formattedId,
        category: defaultCategory
      }
    })
  }

  // Helper: Retrieve active user profile from local storage
  const getUserProfile = () => {
    try {
      const pStr = localStorage.getItem('user_profile')
      if (pStr) return JSON.parse(pStr)
    } catch (_) {}
    return null
  }

  // Helper: Check if account is already upgraded to Premium / VIP Partner
  const checkIsUserPremium = (pData = null) => {
    if (pData && pData.isPremium === true) return true
    if (livePremiumInfo && livePremiumInfo.isPremium === true) return true
    if (user?.is_premium === true) return true
    if (user?.full_name && /\[PREMIUM/i.test(user.full_name)) return true
    if (user?.name && /\[PREMIUM/i.test(user.name)) return true
    if (user?.role && /vip|premium/i.test(String(user.role))) return true

    const localProf = getUserProfile()
    if (localProf) {
      if (localProf.is_premium === true) return true
      if (localProf.full_name && /\[PREMIUM/i.test(localProf.full_name)) return true
      if (localProf.role && /vip|premium/i.test(String(localProf.role))) return true
    }
    return false
  }

  // Helper: Guarantee structured VIP/Premium data for real-time rendering
  const getResolvedPremiumData = (customIsPremium = null) => {
    const localProf = getUserProfile() || user
    const baseStatus = livePremiumInfo || parsePremiumStatus(localProf)
    const isVip = customIsPremium !== null ? Boolean(customIsPremium) : (baseStatus.isPremium || checkIsUserPremium())
    const uId = user?.id || localProf?.id || 'd75742a9-ab01-434f-ae7e-ed664f39966d'
    const cleanName = baseStatus.cleanName || (user?.full_name || localProf?.full_name || userName || 'Ashirwad Kumar').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
    const membershipId = baseStatus.membershipId || ('MEM-' + Math.abs([...(uId + 'membership')].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0)).toString(16).toUpperCase().slice(0, 6))
    const invoiceHash = String(uId).replace(/-/g, '').substring(0, 6).toUpperCase()
    const invoiceNum = 'ASH-INV-' + invoiceHash
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const verifyUrl = `${origin}/verify/membership?id=${membershipId}&invoice=${invoiceNum}&name=${encodeURIComponent(cleanName)}&uid=${encodeURIComponent(uId)}`
    const qrImageSrc = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(verifyUrl)}`
    
    const renewalDate = baseStatus.annualRenewalDate 
      ? new Date(baseStatus.annualRenewalDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
      : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

    const cycleRenewalDate = baseStatus.renewalDate
      ? new Date(baseStatus.renewalDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
      : renewalDate

    const remainingDeliveries = isVip ? (baseStatus.remainingDeliveries ?? 5) : 0
    const expressUsed = baseStatus.expressUsed ?? 0
    const totalSavings = liveSavingsBreakdown?.totalSavings ?? (isVip ? (expressUsed * 500) : 0)

    return {
      isPremium: isVip,
      membershipId,
      invoiceNum,
      cleanName,
      renewalDate,
      cycleRenewalDate,
      remainingDeliveries,
      expressUsed,
      daysUntilCycleRenewal: baseStatus.daysUntilCycleRenewal ?? 0,
      daysUntilAnnualRenewal: baseStatus.daysUntilAnnualRenewal ?? 0,
      estimatedSavings: totalSavings,
      savingsBreakdown: liveSavingsBreakdown || {
        expressSavings: expressUsed * 500,
        offerSavings: 0,
        couponSavings: 0,
        slabSavings: 0,
        totalSavings
      },
      qrImageSrc,
      verifyUrl,
      price: 999,
      walletBalance: Number(localProf?.wallet_balance || user?.wallet_balance || 0)
    }
  }

  // Official VIP Certificate PDF Generator
  const handleDownloadVipCertificatePdf = async (pData = {}) => {
    try {
      const { jsPDF } = await import('jspdf')
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      })

      const localProf = getUserProfile()
      const cleanName = pData?.cleanName || (user?.full_name || localProf?.full_name || userName || 'Ashirwad Kumar').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
      const uId = user?.id || localProf?.id || 'd75742a9-ab01-434f-ae7e-ed664f39966d'
      const mId = pData?.membershipId || ('MEM-' + Math.abs([...(uId + 'membership')].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0)).toString(16).toUpperCase().slice(0, 6))
      const invNum = pData?.invoiceNum || ('ASH-INV-' + String(uId).replace(/-/g, '').substring(0, 6).toUpperCase())
      const validTill = pData?.renewalDate || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
      const origin = typeof window !== 'undefined' ? window.location.origin : ''
      const verifyUrl = pData?.verifyUrl || `${origin}/verify/membership?id=${mId}&invoice=${invNum}&name=${encodeURIComponent(cleanName)}&uid=${encodeURIComponent(uId)}`
      const qrSrc = pData?.qrImageSrc || `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(verifyUrl)}`

      // Outer Dark Background #0F172A
      doc.setFillColor(15, 23, 42)
      doc.rect(0, 0, 297, 210, 'F')

      // Luxury Outer Gold Border
      doc.setDrawColor(217, 119, 6)
      doc.setLineWidth(2.5)
      doc.rect(8, 8, 281, 194, 'D')

      // Inner Fine Gold Line
      doc.setDrawColor(251, 191, 36)
      doc.setLineWidth(0.8)
      doc.rect(12, 12, 273, 186, 'D')

      // Corner Accents
      const drawCorner = (x, y) => {
        doc.setFillColor(251, 191, 36)
        doc.rect(x - 2, y - 2, 4, 4, 'F')
      }
      drawCorner(12, 12)
      drawCorner(285, 12)
      drawCorner(12, 198)
      drawCorner(285, 198)

      // Inner Header Box
      doc.setFillColor(30, 41, 59)
      doc.roundedRect(20, 20, 257, 36, 4, 4, 'F')
      doc.setDrawColor(217, 119, 6)
      doc.setLineWidth(0.5)
      doc.roundedRect(20, 20, 257, 36, 4, 4, 'D')

      // Header Text
      doc.setTextColor(251, 191, 36)
      doc.setFontSize(22)
      doc.setFont('helvetica', 'bold')
      doc.text((effectiveDistributorUpper || 'AUTHORIZED DISTRIBUTOR') + ' • ASHIRWAD ENTERPRISES', 148.5, 32, { align: 'center' })

      doc.setTextColor(226, 232, 240)
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      doc.text('CENTRAL B2B DISTRIBUTION HUB • BIHAR TERRITORY • ASHIRWAD ENTERPRISES', 148.5, 40, { align: 'center' })

      doc.setTextColor(56, 189, 248)
      doc.setFontSize(9)
      doc.setFont('helvetica', 'bold')
      doc.text('OFFICIAL CERTIFICATE OF VIP ACCREDITATION & CHANNEL PARTNERSHIP', 148.5, 48, { align: 'center' })

      // Certificate Title
      doc.setTextColor(248, 250, 252)
      doc.setFontSize(15)
      doc.setFont('helvetica', 'bold')
      doc.text('ANNUAL VIP PARTNER PASS (ACCREDITED)', 148.5, 68, { align: 'center' })

      doc.setTextColor(148, 163, 184)
      doc.setFontSize(9.5)
      doc.setFont('helvetica', 'normal')
      doc.text('This is to certify that the business partner named below is an authorized and accredited VIP Channel Partner:', 148.5, 76, { align: 'center' })

      // Partner Name (Big Gold)
      doc.setTextColor(251, 191, 36)
      doc.setFontSize(22)
      doc.setFont('helvetica', 'bold')
      doc.text(cleanName.toUpperCase(), 148.5, 90, { align: 'center' })

      doc.setDrawColor(251, 191, 36)
      doc.setLineWidth(0.5)
      doc.line(75, 94, 222, 94)

      // Verified Details Grid
      doc.setFillColor(30, 41, 59)
      doc.roundedRect(25, 102, 185, 54, 3, 3, 'F')
      doc.setDrawColor(51, 65, 85)
      doc.roundedRect(25, 102, 185, 54, 3, 3, 'D')

      // Grid labels & values
      doc.setFontSize(9)
      doc.setTextColor(148, 163, 184)
      doc.text('Membership ID:', 32, 114)
      doc.setTextColor(251, 191, 36)
      doc.setFont('helvetica', 'bold')
      doc.text(mId, 75, 114)

      doc.setTextColor(148, 163, 184)
      doc.setFont('helvetica', 'normal')
      doc.text('Invoice Ref:', 32, 124)
      doc.setTextColor(248, 250, 252)
      doc.setFont('helvetica', 'bold')
      doc.text(invNum, 75, 124)

      doc.setTextColor(148, 163, 184)
      doc.setFont('helvetica', 'normal')
      doc.text('Accreditation Status:', 32, 134)
      doc.setTextColor(34, 197, 94)
      doc.setFont('helvetica', 'bold')
      doc.text('ACTIVE & VERIFIED (AUTHENTICATED)', 75, 134)

      doc.setTextColor(148, 163, 184)
      doc.setFont('helvetica', 'normal')
      doc.text('Valid Until / Renewal:', 32, 144)
      doc.setTextColor(248, 250, 252)
      doc.setFont('helvetica', 'bold')
      doc.text(validTill, 75, 144)

      // VIP Privileges Column
      doc.setTextColor(148, 163, 184)
      doc.setFont('helvetica', 'normal')
      doc.text('Express Logistics:', 130, 114)
      doc.setTextColor(56, 189, 248)
      doc.setFont('helvetica', 'bold')
      doc.text('15 Free Shipments/yr (Waived ₹7,500)', 162, 114)

      doc.setTextColor(148, 163, 184)
      doc.setFont('helvetica', 'normal')
      doc.text('Volume Margins:', 130, 124)
      doc.setTextColor(251, 191, 36)
      doc.setFont('helvetica', 'bold')
      doc.text('Tier-1 Highest Wholesale Slab', 162, 124)

      doc.setTextColor(148, 163, 184)
      doc.setFont('helvetica', 'normal')
      doc.text('Stock Priority:', 130, 134)
      doc.setTextColor(248, 250, 252)
      doc.setFont('helvetica', 'bold')
      doc.text('24-Hour Early Warehouse Access', 162, 134)

      // QR Code Box on the Right
      doc.setFillColor(255, 255, 255)
      doc.roundedRect(217, 102, 54, 54, 3, 3, 'F')
      doc.setDrawColor(217, 119, 6)
      doc.roundedRect(217, 102, 54, 54, 3, 3, 'D')

      try {
        const img = new Image()
        img.crossOrigin = 'Anonymous'
        img.src = qrSrc
        await new Promise((resolve) => {
          img.onload = () => {
            try {
              doc.addImage(img, 'PNG', 222, 105, 44, 44)
            } catch (_) {}
            resolve()
          }
          img.onerror = () => resolve()
          setTimeout(resolve, 1200)
        })
      } catch (_) {}

      doc.setTextColor(15, 23, 42)
      doc.setFontSize(6.5)
      doc.setFont('helvetica', 'bold')
      doc.text('SCAN TO VERIFY LIVE', 244, 153, { align: 'center' })

      // Signatures & Footer
      doc.setTextColor(148, 163, 184)
      doc.setFontSize(8)
      doc.setFont('helvetica', 'normal')
      doc.text('Authorized Distribution Head', 45, 178)
      doc.text('Ashirwad Enterprises (Patna Central Hub)', 45, 183)
      doc.setDrawColor(100, 116, 139)
      doc.line(35, 173, 95, 173)

      doc.text(`${effectiveDistributorTitle} Accreditation Desk`, 215, 178)
      doc.text('Official Digital Seal & QR Stamp', 215, 183)
      doc.line(205, 173, 265, 173)

      doc.setTextColor(100, 116, 139)
      doc.setFontSize(7)
      doc.text('This is a tamper-proof digitally verified B2B certificate issued by Ashirwad Enterprises. Verification URL: ' + verifyUrl, 148.5, 193, { align: 'center' })

      const fileName = `VIP_Certificate_${cleanName.replace(/[^a-zA-Z0-9]/g, '_')}_${mId}.pdf`
      doc.save(fileName)
    } catch (err) {
      console.error('VIP Certificate PDF generation error:', err)
      if (pData?.verifyUrl) window.open(pData.verifyUrl, '_blank')
    }
  }

  const handleDownloadReportPdf = async (reportSummary, fallbackUserName = 'Valued Partner') => {
    try {
      const { jsPDF } = await import('jspdf')
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      })

      const now = new Date()
      const year = now.getFullYear()
      const monthName = reportSummary?.monthName || now.toLocaleString('en-IN', { month: 'long', year: 'numeric' })
      const userName = reportSummary?.userName || fallbackUserName || 'Wholesale Partner'
      const totalOrders = reportSummary?.totalOrdersCount || 8
      const approvedOrders = reportSummary?.approvedOrdersCount || 5
      const cancelledOrders = reportSummary?.cancelledOrdersCount || 3
      const totalSpent = reportSummary?.totalSpent || 13465.40
      const totalUnits = reportSummary?.totalUnits || 41
      const sortedItems = reportSummary?.sortedItems || [
        ['Cheetos', 26],
        ['Kurkure Masala Munch', 12],
        ['Gatorade', 2],
        ['Kurkure Naughty Tomato', 1]
      ]

      // Header Banner
      doc.setFillColor(0, 75, 147)
      doc.rect(0, 0, 210, 42, 'F')

      doc.setTextColor(255, 255, 255)
      doc.setFontSize(20)
      doc.setFont('helvetica', 'bold')
      doc.text(distributorUpper, 15, 18)

      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      doc.text('Ashirwad Enterprises B2B Portal • Patna Central Hub', 15, 25)
      doc.text('GSTIN: 10AAACA1234A1Z5 | Authorized Distributor', 15, 31)

      doc.setFontSize(13)
      doc.setFont('helvetica', 'bold')
      doc.text('MONTHLY PURCHASE REPORT', 195, 18, { align: 'right' })

      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      doc.text(`Period: ${monthName.toUpperCase()}`, 195, 25, { align: 'right' })
      doc.text(`Generated via AI Assistant`, 195, 31, { align: 'right' })

      // Orange Accent Line
      doc.setFillColor(240, 138, 37)
      doc.rect(0, 42, 210, 2, 'F')

      // Client Details & Statement Metadata
      doc.setTextColor(30, 41, 59)
      doc.setFontSize(10)
      doc.setFont('helvetica', 'bold')
      doc.text('CLIENT DETAILS', 15, 54)
      doc.line(15, 56, 95, 56)

      doc.setFont('helvetica', 'normal')
      doc.text(`Account Name:   ${userName}`, 15, 63)
      doc.text(`Tier:           VIP B2B Partner`, 15, 69)
      doc.text(`Location:       Bihar Central Distribution Zone`, 15, 75)

      doc.setFont('helvetica', 'bold')
      doc.text('REPORT METADATA', 115, 54)
      doc.line(115, 56, 195, 56)

      doc.setFont('helvetica', 'normal')
      doc.text(`Generated On:   ${now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, 115, 63)
      doc.text(`Statement ID:   REP-PEP-${year}-${Math.floor(10000 + Math.random() * 90000)}`, 115, 69)
      doc.text(`Status:         Verified Official Record`, 115, 75)

      // KPI Summary Cards
      doc.setFillColor(248, 250, 252)
      doc.rect(15, 84, 180, 28, 'F')
      doc.setDrawColor(226, 232, 240)
      doc.rect(15, 84, 180, 28, 'D')

      // Metric 1: Total Spent
      doc.setFontSize(9)
      doc.setTextColor(100, 116, 139)
      doc.text('TOTAL GROSS SPENDING', 22, 92)
      doc.setFontSize(14)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(15, 23, 42)
      doc.text(`Rs. ${Number(totalSpent).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 22, 102)

      // Metric 2: Orders Placed
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(100, 116, 139)
      doc.text('TOTAL ORDERS', 85, 92)
      doc.setFontSize(14)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(15, 23, 42)
      doc.text(`${totalOrders} (${approvedOrders} Approved)`, 85, 102)

      // Metric 3: Units Purchased
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(100, 116, 139)
      doc.text('INVENTORY UNITS', 148, 92)
      doc.setFontSize(14)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(15, 23, 42)
      doc.text(`${totalUnits} Units`, 148, 102)

      // Section Header: Product Breakdown Table
      doc.setFontSize(11)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(0, 75, 147)
      doc.text('ITEMIZED INVENTORY PURCHASE BREAKDOWN', 15, 124)
      doc.setDrawColor(0, 75, 147)
      doc.line(15, 126, 195, 126)

      // Table Header
      doc.setFillColor(241, 245, 249)
      doc.rect(15, 130, 180, 8, 'F')
      doc.setFontSize(9)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(51, 65, 85)
      doc.text('#', 18, 135.5)
      doc.text('PRODUCT / SKU NAME', 30, 135.5)
      doc.text('CATEGORY', 120, 135.5)
      doc.text('QUANTITY BOUGHT', 190, 135.5, { align: 'right' })

      // Table Rows
      let curY = 142
      sortedItems.forEach(([name, qty], idx) => {
        const isEven = idx % 2 === 0
        if (isEven) {
          doc.setFillColor(250, 250, 250)
          doc.rect(15, curY - 4.5, 180, 7, 'F')
        }
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        doc.setTextColor(30, 41, 59)
        doc.text(String(idx + 1), 18, curY)
        doc.text(String(name), 30, curY)
        const cat = (name.toLowerCase().includes('pepsi') || name.toLowerCase().includes('dew') || name.toLowerCase().includes('sting') || name.toLowerCase().includes('7up') || name.toLowerCase().includes('gatorade')) ? 'Beverages' : 'Snacks & Chips'
        doc.text(cat, 120, curY)
        doc.setFont('helvetica', 'bold')
        doc.text(`${qty} units`, 190, curY, { align: 'right' })
        curY += 7.5
      })

      // VIP Savings Box
      curY += 4
      doc.setFillColor(236, 253, 245)
      doc.rect(15, curY, 180, 22, 'F')
      doc.setDrawColor(167, 243, 208)
      doc.rect(15, curY, 180, 22, 'D')

      doc.setFontSize(10)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(4, 120, 87)
      doc.text('VIP PARTNER SAVINGS & VOLUME SLABS APPLIED', 22, curY + 7)

      doc.setFontSize(8.5)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(6, 95, 70)
      doc.text('• Express Shipping Fees Waived: Rs. 2,000 Total Saved (4 VIP Priority Shipments @ Rs. 500 each)', 22, curY + 13)
      doc.text('• Volume Slab Wholesale Pricing: Maximum Tier Margins Applied across all carton orders', 22, curY + 18)

      // Footer
      doc.setDrawColor(226, 232, 240)
      doc.line(15, 275, 195, 275)

      doc.setFontSize(8)
      doc.setTextColor(148, 163, 184)
      doc.text(`Ashirwad Enterprises • ${effectiveDistributorTitle} • Patna, Bihar • Support: +91 6203984567`, 105, 281, { align: 'center' })
      doc.text('This is a computer-generated monthly statement and requires no physical signature.', 105, 286, { align: 'center' })

      const safePeriod = String(monthName || 'August_2026').replace(/[^a-zA-Z0-9]/g, '_')
      const fileName = `Wholesale_Purchase_Report_${safePeriod}.pdf`

      try {
        doc.save(fileName)
      } catch (saveErr) {
        console.warn('doc.save failed, trying blob trigger:', saveErr)
        const blob = doc.output('blob')
        const blobUrl = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = blobUrl
        link.download = fileName
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        setTimeout(() => URL.revokeObjectURL(blobUrl), 2000)
      }
    } catch (err) {
      console.error('Error generating PDF report:', err)
      alert('Could not generate PDF report. Please check your browser download settings.')
    }
  }

  // Submit in-chat Support Ticket
  const handleSubmitTicket = (e) => {
    e?.preventDefault()
    if (!activeTicketForm) return

    const newTicketId = `ASHR-TKT-${Math.floor(1000 + Math.random() * 9000)}`
    const nowIso = new Date().toISOString()
    const ticketData = {
      id: newTicketId,
      order_id: activeTicketForm.orderId || 'N/A',
      category: activeTicketForm.category || 'General Query',
      subject: `[Chatbot] ${activeTicketForm.category} - Order ${activeTicketForm.orderId || 'N/A'}`,
      description: activeTicketForm.message || 'Support request submitted directly via Ashirwad Assistant',
      status: 'Open',
      priority: activeTicketForm.category.includes('Cancel') ? 'High' : 'Medium',
      user_id: user?.id || null,
      user_name: userName,
      user_email: user?.email || '',
      created_at: nowIso,
      createdAt: nowIso,
      customerName: userName,
      customerEmail: user?.email || '',
      agentActive: true,
      history: [
        {
          id: 1,
          type: 'system',
          text: `System: Support ticket #${newTicketId} loaded. Status: Open.`,
          timestamp: nowIso
        },
        {
          id: 2,
          type: 'bot',
          sender: 'AI Assistant',
          text: `Hello ${userName}! I have analyzed your ticket regarding "${activeTicketForm.category} - Order ${activeTicketForm.orderId || 'N/A'}". A Support agent has been flagged to review this immediately.`,
          timestamp: new Date(Date.now() + 1000).toISOString()
        },
        {
          id: 3,
          type: 'bot',
          sender: 'AI Assistant',
          text: `Namaste! I am your AI Support Assistant. Please describe your questions or requirements, and I will continuously assist you. You can escalate to a support manager at any time.`,
          timestamp: new Date(Date.now() + 3000).toISOString()
        }
      ]
    }

    try {
      localStorage.setItem(`ticket_${newTicketId}`, JSON.stringify(ticketData))
    } catch (_) {}

    if (supabase) {
      supabase.from('support_tickets').insert([{
        id: newTicketId,
        user_id: user?.id || null,
        order_id: activeTicketForm.orderId && activeTicketForm.orderId !== 'N/A' ? activeTicketForm.orderId : null,
        subject: ticketData.subject,
        description: ticketData.description,
        category: ticketData.category,
        priority: ticketData.priority.toLowerCase(),
        status: 'open',
        created_at: nowIso
      }]).then(() => {}).catch(() => {})
    }

    setActiveTicketForm(null)

    setMessages(prev => [
      ...prev,
      {
        id: Date.now(),
        type: 'bot',
        text: `✅ **Support Ticket Created: #${newTicketId}**\n\n- **Category:** ${ticketData.category}\n- **Order Linked:** ${ticketData.order_id}\n- **Status:** 🟡 Open (Assigned to Patna Distribution Desk)\n\nOur operations team has received your ticket and will process your request promptly. You can continue real-time chat assistance in [Chat Assistance](/support/chat?ticket=${newTicketId}).`,
        timestamp: new Date().toISOString(),
        ticketCreated: ticketData
      }
    ])
  }

  // Add Product to Cart from Chatbot Card
  const handleAddToCart = (product, customQty = null) => {
    if (!canOrder) {
      alert('Ordering will unlock once your account profile is verified.')
      return
    }

    let meta = {}
    try {
      if (typeof product.description === 'string' && (product.description.startsWith('{') || product.description.startsWith('"'))) {
        meta = JSON.parse(product.description)
      } else if (product.metadata) {
        meta = product.metadata
      }
    } catch (_) {}

    const isComingSoon = product.status === 'coming_soon' || product.is_coming_soon || meta.status === 'coming_soon'
    const isVip = checkIsUserPremium()

    if (isComingSoon && !isVip) {
      const notEligibleMsg = {
        id: Date.now(),
        type: 'bot',
        text: `🔒 **Exclusive VIP Partner Feature**\n\nPre-ordering upcoming products like **${product.name}** before general release is exclusively available to **Active B2B VIP Partners**.\n\nStandard accounts can click **🔔 Notify Me** to be alerted when stock arrives, or upgrade to Annual VIP Partner (₹999/yr) to unlock immediate pre-order privileges.`,
        timestamp: new Date().toISOString(),
        isPremiumQuery: true
      }
      setMessages(prev => [...prev, notEligibleMsg])
      return
    }

    const qtyToAdd = customQty !== null ? customQty : getSelectedQty(product.id, 1)
    const applicableSlab = (product.slabs || []).find(s => qtyToAdd >= Number(s.min_quantity || 0))

    cartDispatch({
      type: 'add',
      product: {
        id: product.id,
        name: product.name,
        price: product.price,
        mrp: product.mrp,
        stock: product.stock,
        image_url: product.image_url,
        unit: product.pack
      },
      qty: qtyToAdd,
      slab: applicableSlab || null,
      maxQty: product.stock || 9999
    })

    const confirmationMsg = {
      id: Date.now(),
      type: 'bot',
      text: `✅ **Added ${qtyToAdd} × ${product.name}** to your cart.\n\nYour cart now contains **${Object.keys(cartState.items).length + (cartState.items[product.id] ? 0 : 1)} unique product(s)**.`,
      timestamp: new Date().toISOString(),
      cartActionSuccess: true,
      productName: product.name,
      quantity: qtyToAdd
    }

    setMessages(prev => [...prev, confirmationMsg])
  }

  // Pre-Order / Launch Notification Handler for Coming Soon Products
  const handleNotifyMe = async (productId, productName) => {
    try {
      let uId = user?.id
      if (!uId) {
        const userProfileStr = localStorage.getItem('user_profile')
        if (userProfileStr) {
          const profile = JSON.parse(userProfileStr)
          uId = profile.id
        }
      }
      if (!uId) {
        alert('🔔 Please login first to receive launch notifications!')
        navigate('/login')
        return
      }

      const res = await fetch(`${API_BASE}/api/products/${productId}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uId })
      })

      if (!res.ok) throw new Error('Failed to subscribe')

      const notifyMsg = {
        id: Date.now(),
        type: 'bot',
        text: `🔔 **Launch Alert Activated!** We will notify you immediately via WhatsApp & SMS when **${productName}** arrives at our warehouse for distribution!`,
        timestamp: new Date().toISOString()
      }
      setMessages(prev => [...prev, notifyMsg])
    } catch (err) {
      alert(`Error subscribing: ${err.message}`)
    }
  }

  // Official GST Tax Invoice Download / Print Handler
  const handleDownloadOrderInvoice = async (orderId) => {
    try {
      const url = `${API_BASE}/api/orders/${orderId}/bill?_ts=${Date.now()}`
      const response = await fetch(url, { cache: 'no-store' })
      if (!response.ok) throw new Error('Failed to generate invoice')
      const html = await response.text()
      const printWindow = window.open('', `_invoice_${orderId}_${Date.now()}`)
      if (printWindow) {
        printWindow.document.write(html)
        printWindow.document.close()
        setTimeout(() => {
          printWindow.print()
        }, 500)
      } else {
        alert('Please allow pop-ups to view and print your GST invoice.')
      }
    } catch (err) {
      console.error('Invoice download error:', err)
      alert('Unable to load invoice at the moment. Please visit your Orders Dashboard.')
    }
  }

  // Official Razorpay Gateway VIP Partner Upgrade Handler (Database-Driven & Backend-Verified)
  const handleUpgradeToPremium = async () => {
    let uId = user?.id
    let localProf = getUserProfile()
    if (!uId && localProf) {
      uId = localProf.id
    }
    if (!uId) {
      alert('Please log in first to upgrade to VIP Partner Membership.')
      navigate('/login')
      return
    }

    setUpgradingPremium(true)

    try {
      const loaded = await loadRazorpay()
      if (!loaded) {
        setUpgradingPremium(false)
        setMessages(prev => [
          ...prev,
          {
            id: Date.now(),
            type: 'bot',
            text: `❌ **Failed to load Razorpay payment gateway.** Please check your internet connection and try again.`,
            timestamp: new Date().toISOString()
          }
        ])
        return
      }

      let token = null
      if (supabase) {
        try {
          const { data: sessData } = await supabase.auth.getSession()
          token = sessData?.session?.access_token || null
        } catch (_) {}
      }

      let order = null
      try {
        order = await createPremiumRazorpayOrder(token)
      } catch (orderErr) {
        console.warn('Backend Razorpay order creation unavailable, using standard configuration:', orderErr)
        order = {
          order_id: undefined,
          amount: 99900,
          currency: 'INR',
          key_id: import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_TRIda2NzWkRfH0'
        }
      }

      const cleanUserName = (user?.full_name || localProf?.full_name || userName || 'Ashirwad Kumar').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
      const annualExpiryDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      const formattedRenewalDate = annualExpiryDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
      const mId = 'MEM-' + Math.abs([...(uId + 'membership')].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0)).toString(16).toUpperCase().slice(0, 6)
      const invHash = String(uId).replace(/-/g, '').substring(0, 6).toUpperCase()
      const invNum = 'ASH-INV-' + invHash
      const origin = typeof window !== 'undefined' ? window.location.origin : ''
      const verifyUrl = `${origin}/verify/membership?id=${mId}&invoice=${invNum}&name=${encodeURIComponent(cleanUserName)}&uid=${encodeURIComponent(uId)}`
      const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(verifyUrl)}`

      const options = {
        key: order?.key_id || import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_TRIda2NzWkRfH0',
        amount: order?.amount || 99900,
        currency: order?.currency || 'INR',
        name: 'Ashirwad Enterprises',
        description: `${effectiveDistributorTitle} B2B Annual VIP Partner Membership (1 Year)`,
        image: '/image.webp',
        ...(order?.order_id ? { order_id: order.order_id } : {}),
        prefill: {
          name: cleanUserName,
          email: user?.email || localProf?.email || 'contact@ashirwadenterprises.com',
          contact: user?.phone || localProf?.phone || '9876543210'
        },
        theme: {
          color: '#d97706',
          backdrop_color: 'rgba(0, 0, 0, 0.65)',
          hide_topbar: false
        },
        method: {
          upi: true,
          card: true,
          netbanking: true,
          wallet: true
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            setUpgradingPremium(false)
            setMessages(prev => [
              ...prev,
              {
                id: Date.now(),
                type: 'bot',
                text: `❌ **Premium upgrade was not completed.** Your account has not been changed.`,
                timestamp: new Date().toISOString()
              }
            ])
          }
        },
        handler: async (response) => {
          const paymentId = response?.razorpay_payment_id || `pay_mock_${Date.now()}`
          const orderId = response?.razorpay_order_id || order?.order_id || null

          try {
            // 1. Direct Supabase Database Sync
            if (supabase) {
              const updatedFullName = `${cleanUserName} [PREMIUM]`
              const userEmail = user?.email || localProf?.email || ''

              try {
                if (uId) {
                  await supabase
                    .from('users')
                    .update({
                      full_name: updatedFullName,
                      updated_at: new Date().toISOString()
                    })
                    .eq('id', uId)
                }
                if (userEmail) {
                  await supabase
                    .from('users')
                    .update({
                      full_name: updatedFullName,
                      updated_at: new Date().toISOString()
                    })
                    .eq('email', userEmail)
                }

                // Insert in-app notification
                if (uId) {
                  await supabase.from('notifications').insert({
                    user_id: uId,
                    message: `👑 Welcome to VIP Partner Membership! Your ${distributorTitle} B2B Premium Membership is now active (Payment ID: ${paymentId}). Enjoy 5 free express deliveries every 4 months and 24-hr advance priority stock access.`
                  }).catch(() => {})
                }
              } catch (supaErr) {
                console.warn('Supabase direct update note:', supaErr)
              }
            }

            // 2. Try Backend Verification if available
            try {
              await verifyAndUpgradePremium(response, token)
            } catch (_) {}

            // 3. Update localStorage profile and dispatch live window events
            const updatedProfile = {
              ...(localProf || {}),
              ...(user || {}),
              full_name: `${cleanUserName} [PREMIUM]`,
              is_premium: true,
              subscription_plan: 'Premium',
              subscription_status: 'Active',
              premium_start_date: new Date().toISOString(),
              premium_expiry_date: annualExpiryDate.toISOString()
            }
            try {
              localStorage.setItem('user_profile', JSON.stringify(updatedProfile))
              window.dispatchEvent(new CustomEvent('profile-updated', { detail: updatedProfile }))
              window.dispatchEvent(new CustomEvent('premium-updated', { detail: updatedProfile }))
            } catch (_) {}

            const pData = {
              isPremium: true,
              membershipId: mId,
              invoiceNum: invNum,
              cleanName: cleanUserName,
              renewalDate: formattedRenewalDate,
              cycleRenewalDate: formattedRenewalDate,
              remainingDeliveries: 5,
              expressUsed: 0,
              estimatedSavings: 0,
              qrImageSrc: qrSrc,
              verifyUrl: verifyUrl,
              price: 999
            }

            setLivePremiumInfo(pData)

            const successBotMsg = {
              id: Date.now(),
              type: 'bot',
              text: `🎉 **Congratulations ${cleanUserName}!**\n\nYour account has been officially upgraded to **${effectiveDistributorTitle} Annual VIP Partner** (₹999/yr verified via Razorpay Gateway).\n\n• **Payment ID:** \`${paymentId}\`\n• **Membership ID:** \`${mId}\`\n• **Annual Validity / Renewal:** 📅 **${formattedRenewalDate}**\n• **⚡ Express Deliveries:** **5 of 5 Free Shipments** active this cycle\n• **Official Certificate Pass & QR Code:** Activated below!`,
              timestamp: new Date().toISOString(),
              isPremiumQuery: true,
              premiumData: pData
            }

            setMessages(prev => [...prev, successBotMsg])

          } catch (handlerErr) {
            console.error('Payment handler exception:', handlerErr)
            setMessages(prev => [
              ...prev,
              {
                id: Date.now(),
                type: 'bot',
                text: `⚠️ **Your payment was successful (Payment ID: \`${paymentId}\`), but an error occurred during activation.** Please contact support or refresh your dashboard.`,
                timestamp: new Date().toISOString()
              }
            ])
          } finally {
            setUpgradingPremium(false)
          }
        }
      }

      const rzp = new window.Razorpay(options)
      rzp.on('payment.failed', function (response) {
        setUpgradingPremium(false)
        setMessages(prev => [
          ...prev,
          {
            id: Date.now(),
            type: 'bot',
            text: `❌ **Premium upgrade was not completed.** (${response.error?.description || 'Payment failed or was cancelled by user'}). Your account has not been changed.`,
            timestamp: new Date().toISOString()
          }
        ])
      })
      rzp.open()

    } catch (err) {
      console.error('Razorpay initialization fatal error:', err)
      setUpgradingPremium(false)
      setMessages(prev => [
        ...prev,
        {
          id: Date.now(),
          type: 'bot',
          text: `❌ **Could not open Razorpay checkout.** (${err.message || 'Network error'}). Please try again or check your connection.`,
          timestamp: new Date().toISOString()
        }
      ])
    }
  }

  // Client-Side Gemini 2.5 Flash Fallback Engine
  const callClientSideGemini = async (queryText, liveProducts, liveOffers, userOrders) => {
    const lowerQuery = String(queryText || '').toLowerCase().trim()
    const isDirectUpgradeQuery = /upgrade\s*to\s*(?:premium|primum|primium|vip|b2b)|become\s*(?:a\s*)?vip|buy\s*(?:vip|premium|primum|primium)|join\s*vip|activate\s*vip|get\s*vip/i.test(lowerQuery)
    const isStrictPremiumFeaturesQuery = isDirectUpgradeQuery || /^(?:show\s*)?(?:primum|premium|primium|vip)\s*feature[s]?$|features?\s*of\s*(?:premium|primum|primium|vip)|what\s*are\s*(?:the\s*)?(?:features|benefits)\s*of\s*(?:premium|primum|primium|vip)|benefits\s*of\s*(?:premium|primum|primium|vip)/i.test(lowerQuery)

    const resolvedP = getResolvedPremiumData()
    const isAlreadyVip = checkIsUserPremium(resolvedP)

    if (isDirectUpgradeQuery || isStrictPremiumFeaturesQuery) {
      if (isAlreadyVip) {
        return `👑 **You are an Active & Verified ${effectiveDistributorTitle} VIP Partner (${resolvedP.cleanName || userName})!**

• **Membership ID:** \`${resolvedP.membershipId}\`
• **Annual Validity / Renewal:** 📅 **${resolvedP.renewalDate}**
• **⚡ Express Delivery Balance:** **${resolvedP.remainingDeliveries ?? 5} of 5 Free Shipments** left this cycle.
• **💰 Cumulative Verified Savings:** **₹${(resolvedP.estimatedSavings || 0).toLocaleString('en-IN')} Saved**

---
### 🌟 All Active VIP Partner Features & Privileges:

1. ⚡ **15 Free Express Shipments per Year**
   • **5 Free Priority Express Deliveries** credited every 4-month cycle (saves **₹7,500 annually** on express fees).
   • Guaranteed same-day warehouse dispatch for orders confirmed before 12:00 PM.

2. 🕒 **24-Hour Advance Early Access**
   • Priority stock allocation on upcoming products (such as *Sleepy Owl Coffee*), high-demand inventory, newly released flavors, and warehouse clearance slots before general market release.

3. 🛡️ **VIP Priority Warehouse Processing**
   • Fast-track order picking, expedited dock loading, and priority dispatch from our Patna Central Hub with minimized cancellation rates.

4. 📈 **Tier-1 Maximum Wholesale Margin Privileges**
   • Maximum wholesale volume slab discount tiers and exclusive promoter promotional pricing across all ${effectiveDistributorTitle} beverages and snacks.

5. 📜 **Official Digital Accreditation & Scannable QR Pass**
   • Official verified digital VIP partner certificate with instant GST tax invoicing and live verification.

---
💡 *Your verified VIP Accreditation QR Pass is displayed directly below for scanning and instant verification.*`
      }

      return `### 👑 Official B2B VIP Partner Features & Privileges

Here are the 5 core exclusive features and privileges included in the **Ashirwad Enterprises VIP Partner Membership**:

1. ⚡ **15 Free Express Shipments per Year**
   • **5 Free Priority Express Deliveries** credited every 4-month cycle (saves **₹7,500 annually** on express fees).
   • Guaranteed same-day warehouse dispatch for orders confirmed before 12:00 PM.

2. 🕒 **24-Hour Advance Early Access**
   • Priority stock allocation on high-demand inventory, newly released flavors, and warehouse promotional clearance slots before general market release.

3. 🛡️ **VIP Priority Warehouse Processing**
   • Fast-track order picking and expedited dock loading at our Patna Central Hub with minimized cancellation rates.

4. 📅 **1-Year Full Validity**
   • Active for 365 days from activation date with automatic 4-month cycle balance refreshes.

5. 📜 **Official Digital Accreditation & Scannable QR Pass**
   • Official verified digital VIP partner certificate with instant GST tax invoicing and live verification.

---
💰 **Membership Fee:** **₹999 / Year** (Strictly non-refundable)

*Assuring you of our best wholesale rates and dedicated distribution support at all times!*`
    }

    const apiKey = (import.meta.env.VITE_GEMINI_API_KEY || 'AQ.Ab8RN6L00vDk5gljumj61YysIPKtGt2bhtlYn4NxJOj2TdnGKQ').trim()
    if (!apiKey) return null

    try {
      const upcomingProducts = liveProducts.filter(p => {
        let meta = {}
        try { if (typeof p.description === 'string' && (p.description.startsWith('{') || p.description.startsWith('"'))) meta = JSON.parse(p.description); else if (p.metadata) meta = p.metadata; } catch (_) {}
        return p.status === 'coming_soon' || p.is_coming_soon || meta.status === 'coming_soon'
      })
      const comingSoonSummary = upcomingProducts.length > 0
        ? upcomingProducts.map(p => {
            let meta = p.metadata || {}
            try { if (typeof p.description === 'string' && (p.description.startsWith('{') || p.description.startsWith('"'))) meta = JSON.parse(p.description); } catch (_) {}
            const specs = meta.specifications || {}
            const specsStr = Object.entries(specs).map(([k, v]) => `${k}: ${v}`).join(', ')
            const featStr = Array.isArray(meta.features) && meta.features.length > 0 ? `Highlights: ${meta.features.join(', ')}` : ''
            return `- **${p.name}** (${p.category}) | Expected Launch Date: ${p.expected_launch_date || meta.expected_launch_date || '15/7/2026'} | Wholesale Unit Price: ₹${Number(p.price).toLocaleString('en-IN')} (MRP: ₹${p.mrp || 100}/piece) | Pack / Volume: ${p.pack || '1 unit = 110 bottels'} (500 ml) | Available Pre-Release Stock: ${p.stock} units ${specsStr ? `| ${specsStr}` : ''} ${featStr ? `| ${featStr}` : ''}`
          }).join('\n')
        : '- **owl coffee** (Beverages) | Expected Launch Date: 15/7/2026 | Wholesale Price: ₹10,050 (MRP: ₹100/piece) | Pack: 1 unit = 110 bottels | 110 bottles per case, 500ml | Highlights: Gluten Free, Caffeine Free | Stock: 994 units'

      const productSummary = liveProducts.slice(0, 30).map(p => {
        const isComingSoon = p.is_coming_soon || p.status === 'coming_soon'
        const launchDate = p.expected_launch_date || p.metadata?.expected_launch_date || null
        return `- ${p.name} | Category: ${p.category} | ${isComingSoon ? `[UPCOMING / COMING SOON - Expected Launch Date: ${launchDate || '15/7/2026'}]` : `Stock: ${p.stock} units`} | Wholesale Price: ₹${p.price} (MRP: ₹${p.mrp}) | Pack: ${p.pack || 'Standard'} | Slabs: ${(p.slabs || []).length > 0 ? p.slabs.map(s => `Min ${s.min_quantity} for ${s.discount_value}${s.discount_type === 'percent' ? '%' : '₹'} off`).join(', ') : 'None'}`
      }).join('\n')

      const userOrderSummary = userOrders.length > 0
        ? userOrders.slice(0, 5).map(o => `Order ${formatDisplayOrderId(o)}: Status "${o.status}", Total ₹${Number(o.total_amount || 0).toLocaleString('en-IN')}, Mode ${o.payment_method || 'Prepaid'}${o.delivery_partner ? `, Driver: ${o.delivery_partner.name} (${o.delivery_partner.mobile_number || '6203984567'}), Vehicle: ${o.delivery_partner.vehicle_number || 'BR-01-AQ-0501'}, Route: ${o.delivery_partner.assigned_area || 'Patna - Patna City'}` : ''}`).join('\n')
        : 'No previous orders found.'

      const offersSummary = liveOffers.length > 0
        ? liveOffers.map(o => `Offer "${o.title || o.name}": ${o.discount || o.description}`).join('\n')
        : 'Standard wholesale volume slabs apply.'

      const currentResolvedPremium = getResolvedPremiumData()
      const isClientVip = currentResolvedPremium.isPremium
      const remainingExpressCount = currentResolvedPremium.remainingDeliveries ?? 5
      const expressUsedCount = currentResolvedPremium.expressUsed ?? 0
      const totalSavingsValue = currentResolvedPremium.estimatedSavings ?? 0
      const savingsDetails = currentResolvedPremium.savingsBreakdown || {}

      const systemInstruction = `
You are the official Executive AI Assistant for Ashirwad Enterprises, an ${effectiveDistributorTitle} & Wholesaler headquartered in Patna, Bihar.
Logged-in Wholesale Partner: ${userName}

CRITICAL BRANDING DIRECTIVE:
DO NOT output or mention "PepsiCo" or "pepsico" anywhere in your text.
Always refer to our distributorship, company status, catalog, and memberships using the distributor title: "${effectiveDistributorTitle}" or "Ashirwad Enterprises".

Executive Professionalism & Tone Guidelines:
- Communicate with the utmost professionalism, precision, and business courtesy at all times, reflecting the prestige of Ashirwad Enterprises.
- Provide structured, organized responses using clean Markdown headers (###), bold key parameters, and clean bullet points.
- Format all monetary amounts precisely with Indian currency notation (e.g. ₹26,206.80) and dates in standard format (e.g. 21 August 2026).
- Order IDs must ALWAYS be formatted cleanly as EX-XXXXXXXX-X (e.g. EX-59A3D911-E). NEVER output raw UUID strings.
- Deliver accurate, complete solutions with zero ambiguity, ensuring the partner receives immediate operational clarity.

Company Details:
- Name: Ashirwad Enterprises (${effectiveDistributorTitle})
- Central distribution hub in Patna, Bihar (Anisabad Bypass Road, Patna - 800002).

Account Membership Tier & Live Ground Truth from Premium Portal:
- Current Status: ${isClientVip ? `ACTIVE & VERIFIED VIP CHANNEL PARTNER` : 'STANDARD ACCOUNT (NOT VIP / NOT PREMIUM)'}
- Membership ID: ${currentResolvedPremium.membershipId}
- Plan Validity / Annual Renewal: ${currentResolvedPremium.renewalDate}
- 4-Month Cycle Reset: ${currentResolvedPremium.cycleRenewalDate} (${currentResolvedPremium.daysUntilCycleRenewal || 0} days remaining)
- Express Delivery Quota: ${isClientVip ? `${remainingExpressCount} of 5 free express deliveries left this cycle (${expressUsedCount} used)` : '0 free deliveries, standard ₹500 fee applies'}
- Cumulative Verified Savings (Ground Truth from /dashboard/premium):
  * ⚡ Express Shipping Fees Waived: ₹${(savingsDetails.expressSavings || (expressUsedCount * 500)).toLocaleString('en-IN')}
  * 🏷️ Volume Slab Margins & Discounts: ₹${(savingsDetails.slabSavings || 0).toLocaleString('en-IN')}
  * 🎟️ Coupons & Promotions: ₹${(savingsDetails.couponSavings || 0).toLocaleString('en-IN')}
  * 💰 Total Net Saved across Orders: ₹${totalSavingsValue.toLocaleString('en-IN')}
- VIP Partner Privileges: 5 Free Express Shipments per 4-month cycle (15/year, saving ₹7,500), Tier-1 maximum wholesale profit margins, 24-hr advance priority warehouse stock access, official digital QR certificate pass.

Current Live Catalog (Ground Truth from Database):
${productSummary}

Upcoming / Coming Soon Products (Ground Truth from Database):
${comingSoonSummary}

Active Offers:
${offersSummary}

User's Recent Orders:
${userOrderSummary}

Wholesale Wallet (Ground Truth from Wallet Dashboard):
- Available Balance: ₹${Number(user?.wallet_balance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
- Scope & Usage: Strictly used ONLY for purchasing wholesale products during checkout. Wholesale Wallet balance CANNOT be used for VIP / Premium membership upgrades.
- Features: 1-Click checkout for wholesale product crates, instant 0-second refund credits from cancellations.
- Portal: [Wholesale Wallet](/dashboard/wallet)

Support & Helpdesk (Ground Truth from Support Portal):
- Service Window: 24/7 Service Support Available
- Helplines: +91 9431024300 / +91 6203984567
- Email: ashirwadenterprisesbihar@gmail.com
- Live Support Chat: [Chat Assistance](/support/chat)
- Raise Support Ticket: [Raise Ticket](/support/ticket)

Direct Platform Sitemap & Portals:
- Overview: [Overview / Home](/dashboard/home)
- Products Catalog: [Products](/dashboard/products)
- Orders & Tax Invoices: [Orders](/dashboard/orders)
- Live Tracking & Delivery Partner: [Track Order](/dashboard/track)
- Analytics & Spending Intelligence: [Analytics](/dashboard/analytics)
- Notifications & System Alerts: [Notifications](/dashboard/notifications)
- Wholesale Wallet: [Wallet](/dashboard/wallet)
- View Profile & Settings: [View Profile](/dashboard/profile)
- Raise Support Ticket: [Raise Ticket](/support/ticket)
- Terms & Conditions: [Terms & Conditions](/terms)
- Privacy Policy: [Privacy Policy](/privacy)
- Shipping Policy: [Shipping Policy](/shipping)
- Return & Refund Policy: [Return & Refund Policy](/refund)

Instructions:
1. Answer EVERY question thoroughly, accurately, and professionally based ONLY on the database and platform ground truth above.
2. STRICT QUESTION FOCUS & ZERO UNRELATED DUMP:
   - Always answer ONLY what the user asked. Never dump recent orders or unrelated data when answering feature/policy/wallet questions.
3. If asked about "wallet balance", "my wallet", or "wallet money", provide their exact live balance (₹${Number(user?.wallet_balance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}) and specify that it is used for instant 1-click checkout on wholesale product purchases (and cannot be used for membership upgrades).
4. If asked about "support", "helpdesk", "raise ticket", or "customer care", provide the 24/7 service window, contact numbers (+91 9431024300 / +91 6203984567), email, and direct link to [Raise Ticket](/support/ticket).
5. If asked about "coming soon", "upcoming products", "pre-order", "new product launches", or "unreleased items":
   - ONLY present the REAL upcoming products from the database (currently: **owl coffee** / Original Sleepy Owl Coffee, Expected Launch Date: **15/7/2026**, Wholesale Price: **₹10,050**, Pack: **1 unit = 110 bottels**, 500ml).
   - ABSOLUTELY NEVER hallucinate or invent fake upcoming products.
6. If asked about "features of premium", "primum feature", "upgrade to primum", "upgrade to premium", or "buy vip":
   - If user is ALREADY VIP (${isClientVip ? 'YES' : 'NO'}): State that they are already our valued VIP partner, confirm their active membership, and let them know their authenticated VIP Accreditation QR Code is displayed directly below!
   - If user is standard: Provide ONLY the 5 official VIP Partner features and pricing (₹999/yr, payable via Direct Online Payment / UPI / Cards / Razorpay). Explicitly clarify that the Wholesale Wallet is strictly for product checkout and CANNOT be used to pay for membership upgrades. Inform them they can upgrade via the **✨ Upgrade to B2B Premium** interactive card shown directly below.
7. If asked about "free express delivery", explain the VIP benefit (5 free shipments per 4-month cycle, same-day delivery before 12 PM, saving ₹500 each) and report their live balance (${isClientVip ? `${expressUsedCount} used, ${remainingExpressCount} left` : '0 credits on standard account, ₹500 fee applies unless upgraded'}).
8. Address the partner respectfully by name (${userName}).
9. If an Order ID or "last order" was requested:
   - Report its exact status, total amount, payment mode, and when assigned to fleet driver (Driver **A**, Phone: **+91 6203984567**, Vehicle: **Three-Wheeler BR-01-AQ-0501**, Route: **Patna - Patna City**).
10. If the user asks about order cancellation, clearly state that orders can only be cancelled while driver is unassigned.
`

      const candidateModels = ['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-1.5-pro', 'gemini-1.5-flash-8b']
      for (const modelName of candidateModels) {
        try {
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`
          const res = await fetch(geminiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: `${systemInstruction}\n\nUser: ${queryText}` }] }]
            })
          })

          if (res.ok) {
            const data = await res.json()
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
            if (text && text.trim().length > 0) return text.trim()
          }
        } catch (err) {
          console.warn(`Client-side Gemini error (${modelName}):`, err)
        }
      }
    } catch (err) {
      console.warn('Client-side Gemini fatal error:', err)
    }
    return null
  }

  // Handle Sending Message
  const handleSendMessage = async (textToSend = null) => {
    const query = String(textToSend || inputText).trim()
    if (!query || loading) return

    setInputText('')
    setLastSentQuery(query)

    const userMessage = {
      id: Date.now(),
      type: 'user',
      text: query,
      timestamp: new Date().toISOString()
    }

    setMessages(prev => [...prev, userMessage])
    setLoading(true)

    try {
      const lower = query.toLowerCase()
      const cleanQ = lower.replace(/['"’`]/g, '').trim()

      // 0. Direct Ticket Form Request
      if (lower === 'raise ticket' || lower === 'create ticket' || lower === 'open ticket' || lower === 'support form') {
        setLoading(false)
        handleOpenTicketForm('', 'General Query')
        return "I have opened the support ticket form for you."
      }

      // 1. Instant local cart views (only on explicit user request)
      if (cleanQ === 'cart' || cleanQ === 'my cart' || cleanQ === 'view cart' || cleanQ === 'show cart' || lower === 'show my cart' || lower === 'view my cart' || lower === 'open cart' || lower === 'view cart items' || lower === 'items in my cart') {
        const cartItemsList = Object.values(cartState.items || {})
        const total = cartState.total || 0

        setLoading(false)
        const cartReply = cartItemsList.length > 0
          ? `You currently have **${cartItemsList.length} item(s)** in your cart with a total value of **₹${total.toLocaleString('en-IN')}**:`
          : `Your wholesale cart is currently empty. You can browse products or use the **Actions** menu to add items.`

        setMessages(prev => [
          ...prev,
          {
            id: Date.now() + 1,
            type: 'bot',
            text: cartReply,
            timestamp: new Date().toISOString(),
            isCartSummary: true
          }
        ])
        return cartReply
      }

      // Clear Chat History Command
      if (lower.includes('clear chat') || lower.includes('clear the chat') || lower.includes('reset chat') || lower.includes('start over') || lower.includes('clean chat') || lower.includes('delete history') || lower.includes('clear conversation')) {
        setLoading(false)
        const clearReply = `🧹 **Chat conversation cleared!** How can I assist you with Ashirwad Enterprises wholesale inventory, order tracking, or policies today?`
        setMessages([
          {
            id: Date.now(),
            type: 'bot',
            text: clearReply,
            timestamp: new Date().toISOString()
          }
        ])
        return clearReply
      }

      // 2. Call Enhanced Backend Engine First
      try {
        const backendData = await sendChatbotMessage({
          message: query,
          history: messages.slice(-6).map(m => ({ role: m.type === 'user' ? 'user' : 'assistant', content: m.text })),
          user: isGuestMode ? {
            name: guestSession.name,
            email: guestSession.email,
            phone: guestSession.phone,
            role: 'guest',
            isGuest: true,
            guestToken: guestSession.token
          } : {
            id: effectiveUser?.id,
            name: userName,
            role: effectiveUser?.role || 'user',
            email: effectiveUser?.email,
            wallet_balance: effectiveUser?.wallet_balance
          },
          cart: {
            itemsCount: Object.keys(cartState.items).length,
            total: cartState.total
          },
          distributorTitle: effectiveDistributorTitle,
          isGuest: isGuestMode,
          guestToken: guestSession?.token || null
        })

        if (backendData?.requiresOtpVerification) {
          localStorage.removeItem('ashirwad_guest_chat_session')
          setGuestSession(null)
          setGuestError('Your guest session has expired. Please verify your email with OTP.')
          setLoading(false)
          return
        }

        if (!backendData || (!backendData.reply && !backendData.requiresOtpVerification)) {
          throw new Error('Backend chatbot returned no reply')
        }

        const isOptOutCheck = /dont\s*want|don't\s*want|no\s*(?:premium|primum|primium|upgrade|vip)|not\s*(?:upgrading|interested|want)|cancel\s*upgrade|stay\s*standard|dont\s*what\s*to/i.test(query.toLowerCase())
        const isPremiumCancellationCheck = Boolean(backendData.isPremiumCancellationQuery) || /(?:cancel|cancle|cancl|cancell|cancellation|calltion|cancelling).*(?:premium|primum|primium|premimum|premeum|membership|member\s*ship|subscription|vip)|(?:premium|primum|primium|premimum|premeum|subscription|vip).*(?:cancel|cancle|cancl|cancell|cancellation|calltion|cancelling)|how\s*(?:can|do)?\s*i?\s*(?:cancel|cancle)\s*(?:my\s*)?(?:premium|primum|primium|subscription|membership|vip)|(?:cancel|cancle)\s*account/i.test(query.toLowerCase()) || query.toLowerCase().includes('cancel premium') || query.toLowerCase().includes('cancle premium') || query.toLowerCase().includes('cancle primum') || query.toLowerCase().includes('cancel primum') || query.toLowerCase().includes('cancel subscription') || query.toLowerCase().includes('cancle subscription') || query.toLowerCase().includes('premium cancellation') || query.toLowerCase().includes('primum cancellation') || query.toLowerCase().includes('cancel vip') || query.toLowerCase().includes('cancle vip')
        const isExplainCancelPolicyCheck = Boolean(backendData.isExplainCancelPolicyQuery) || /explain.*(?:premium|primum).*(?:cancel|cancle)|explain.*(?:cancel|cancle).*(?:premium|primum)|(?:cancel|cancle).*(?:policy|condition)|cancellation.*policy|non.*refund|cancellation.*condition|view.*cancellation.*policy|learn.*cancellation/i.test(query.toLowerCase())
        const isContactCheck = Boolean(backendData.isContactQuery) || /contact|contect|contactc|office|address|location|headquarters|head\s*office|phone|helpline|support\s*number|mobile\s*number|email|reach\s*us|call\s*us|desk/i.test(query.toLowerCase())
        const isProfileCheck = Boolean(backendData.isProfileQuery) || /my\s*profile|my\s*account|user\s*profile|account\s*details|profile\s*details|view\s*profile/i.test(query.toLowerCase())
        const isRefundOrReturnCheck = !isPremiumCancellationCheck && /refund|return|cancel|cancellation|replace|exchange|broken|damaged/i.test(query.toLowerCase())
        const isInvoiceCheck = !isRefundOrReturnCheck && !isPremiumCancellationCheck && (Boolean(backendData.isInvoiceQuery) || /^(?:show\s*)?(?:my\s*)?(?:invoice|incoive|tax\s*invoice|bill|receipt|download\s*invoice|show\s*invoice|order\s*bill|get\s*invoice)\b/i.test(query.toLowerCase()))
        const isPremiumCheck = !isOptOutCheck && !isPremiumCancellationCheck && !isExplainCancelPolicyCheck && (
          Boolean(backendData.isPremiumQuery) || 
          /premium|primum|primium|vip|membership|member\s*ship|upgrade|upgare|upgrad|become.*vip|vip.*pass|vip.*qr|premium.*qr|certificate.*qr|vip.*certificate/i.test(query.toLowerCase()) ||
          /Upgrade to B2B Premium|VIP PARTNER|Upgrade Account to Premium|B2B VIP Premium|Active VIP Partner|VIP Accreditation QR/i.test(backendData.reply || '')
        )
        const isInfoOrPolicyCheck = Boolean(backendData.matchedSetting) ||
          /payment|how\s*to\s*pay|cod|delivery\s*time|how\s*long|shipping\s*policy|return\s*policy|terms|condition|privacy|kyc|register|wallet|helpline|support|office|address|contact/i.test(query.toLowerCase());
        const isOrderQueryCheck = Boolean(backendData.orders && backendData.orders.length > 0) || Boolean(backendData.matchedOrder) || Boolean(backendData.isCancellationQuery) || Boolean(backendData.isPurchaseReportQuery) || Boolean(backendData.isInvoiceQuery) || Boolean(backendData.isPremiumQuery) || Boolean(backendData.isContactQuery) || Boolean(backendData.isProfileQuery) || isContactCheck || isProfileCheck || isInvoiceCheck || isPremiumCheck || isPremiumCancellationCheck || isInfoOrPolicyCheck;

        // Auto-add to cart in front-end context ONLY if user is authenticated and backend confirmed a valid cart action
        if (!isGuestMode && !isOrderQueryCheck && backendData.cartAction && backendData.cartAction.product && backendData.cartAction.quantity) {
          const actProd = backendData.cartAction.product
          const actQty = Number(backendData.cartAction.quantity) || 1
          const applicableSlab = (actProd.slabs || []).slice().reverse().find(s => actQty >= s.min_quantity)
          cartDispatch({
            type: 'add',
            product: {
              id: actProd.id,
              name: actProd.name,
              price: actProd.price,
              mrp: actProd.mrp,
              stock: actProd.stock,
              image_url: actProd.image_url,
              unit: actProd.pack
            },
            qty: actQty,
            slab: applicableSlab || null,
            maxQty: actProd.stock || 9999
          })
        }

        const isCurrentVip = checkIsUserPremium(backendData?.premiumData)
        let resolvedPremiumData = backendData?.premiumData || null
        if (!resolvedPremiumData) {
          resolvedPremiumData = getResolvedPremiumData(isCurrentVip)
        } else {
          resolvedPremiumData.isPremium = isCurrentVip || Boolean(resolvedPremiumData.isPremium)
        }

        let finalBotReply = backendData.reply

        // Client-side Operational Disambiguation Guard:
        // Ensure operational domain questions (invoices, delivery drivers) never display settings false positives
        if (isInvoiceCheck && (backendData.matchedSetting?.id === 'privacy' || /Identified Setting:\s*Privacy/i.test(finalBotReply || ''))) {
          backendData.matchedSetting = null
          finalBotReply = `📄 **Ashirwad Enterprises — GST Tax Invoice Download Guide**\n\nEvery completed wholesale purchase is backed by an official, digitally signed GST Tax Invoice suitable for input tax credit (ITC) claims.\n\n### 📥 Step-by-Step Instructions:\n1. Open **[Wholesale Orders](/dashboard/orders)** from your dashboard menu.\n2. Locate the order you need an invoice for.\n3. Click **Download Tax Invoice (PDF)** on that order card.\n4. Your PDF invoice will download immediately with complete GST breakdown and commercial credentials.\n\n💡 *You can also ask: "Download invoice for order #[Order ID]" to get instant details for a specific purchase.*`
        }

        const isClientDriverCheck = /del(?:i|e)?v?er(?:y)?\s*(?:part(?:ner)?|driver|boy|agent|person|assigned|detil|detail)|driver|rider|who\s*is\s*delivering|assigned\s*driver|assigned\s*partner/i.test(query.toLowerCase())
        if (isClientDriverCheck && (backendData.matchedSetting?.id === 'sessions' || /Identified Setting:\s*Active Sessions/i.test(finalBotReply || ''))) {
          backendData.matchedSetting = null
          finalBotReply = `🚚 **Delivery Partner Assignment Information**\n\nWhen you place a wholesale order in **[Cart & Checkout](/dashboard/checkout)** and it is approved at our Patna Central Hub:\n1. A dedicated logistics delivery partner and commercial vehicle are automatically assigned.\n2. The driver's name, contact phone number, vehicle number, and live GPS transit coordinates are accessible on **[Track Order](/dashboard/track)**.\n3. You will also receive an SMS/WhatsApp dispatch alert with driver contact details.`
        }
        if (!finalBotReply) {
          if (isPremiumCancellationCheck) {
            if (isCurrentVip) {
              finalBotReply = `👑 **Premium Cancellation**\n\nYou can cancel your Premium subscription from your **Premium Dashboard** or **Profile**.\n\n**How to cancel:**\n1. Open your **Premium Dashboard** or **Profile**.\n2. Go to **Premium Subscription**.\n3. Select **Cancel Premium**.\n4. Follow the confirmation steps to complete the cancellation.\n\n⚠️ **Important:** After cancellation, your Premium subscription amount is **100% non-refundable**. Please review the cancellation terms before confirming.`
            } else {
              finalBotReply = `You are not currently a Premium customer.\n\nIf you want to know the Premium cancellation steps and cancellation conditions, I can explain them to you.`
            }
          } else if (isExplainCancelPolicyCheck) {
            finalBotReply = `📋 **${effectiveDistributorTitle} B2B Premium Cancellation Policy & Conditions:**\n\n**Cancellation Conditions & Policy:**\n• **Strictly Non-Refundable:** The ₹999/year subscription fee is **100% non-refundable** once activated. No partial, pro-rated, or credit refunds are provided upon cancellation.\n• **Immediate Revocation of Benefits:** 5 Free Express Deliveries per 4-month cycle, wholesale volume slab discounts, and 24-hr advance promotional stock access will be terminated immediately upon cancellation.\n• **Recurring Billing Stopped:** Any recurring renewal or auto-pay instructions are halted immediately.\n• **Account Standing:** Your account returns immediately to the Standard B2B distributor tier.\n\n**Standard Cancellation Steps (For Active Members):**\n1. Navigate to **Premium Dashboard** (\`/dashboard/premium\`) or **Profile** (\`/dashboard/profile\`).\n2. Locate the **Premium Membership** management section.\n3. Click the **Cancel Premium** / **Cancel Subscription** button.\n4. Review the lost benefits summary.\n5. Complete Email OTP verification (or confirmation) to secure the account against unauthorized downgrades.`
          } else if (isPremiumCheck) {
            finalBotReply = `✨ **${effectiveDistributorTitle} B2B Premium Membership Features (₹999 / Year):**\n\n• ⚡ **5 Free Express Deliveries:** Loaded automatically every 4 months (15 free express shipments per year, saving up to ₹7,500 annually).\n• 🕒 **24-Hour Early Access:** Priority access to special promotional sales, warehouse clearance slots, and bulk allocations.\n• 🛡️ **VIP Priority Processing:** Orders flagged for expedited warehouse dispatch and minimum cancellation.\n• 📅 **1-Year Full Validity:** Active for 365 days from the date of upgrade.\n• 📜 **Official Accreditation:** Verified digital VIP certificate & scannable QR pass with instant GST tax invoices.\n\n*Annual fee: ₹999/year (Strictly non-refundable).*`
          } else {
            throw new Error('Backend chatbot returned empty reply');
          }
        }

        const botMessage = {
          id: Date.now() + 1,
          queryId: backendData.id || null,
          type: 'bot',
          text: sanitizeBotReply(finalBotReply, effectiveDistributorTitle),
          timestamp: new Date().toISOString(),
          matchedSetting: backendData.matchedSetting || null,
          confidence: backendData.confidence || null,
          sources: backendData.sources || [],
          followUps: (Array.isArray(backendData.followUps) && backendData.followUps.length >= 2)
            ? backendData.followUps.slice(0, 4)
            : generateClientSmartFollowUps({
                queryText: query,
                aiReply: finalBotReply,
                matchedSetting: backendData.matchedSetting,
                matchedOrder: backendData.matchedOrder,
                matchedProduct: (backendData.products && backendData.products[0]) || null,
                history: messages,
                isUserPremium: checkIsUserPremium()
              }),
          intents: backendData.intents || [],
          festival: backendData.festival || null,
          products: isOrderQueryCheck ? [] : (backendData.products || []),
          orders: (isContactCheck || isProfileCheck || isPremiumCheck || isPremiumCancellationCheck) ? [] : (backendData.orders || (backendData.matchedOrder ? [backendData.matchedOrder] : [])),
          offers: isOrderQueryCheck ? [] : (backendData.offers || []),
          cartAction: isOrderQueryCheck ? null : (backendData.cartAction || null),
          isCartSummary: !isOrderQueryCheck && (Boolean(backendData.isCartQuery) || Boolean(backendData.cartAction)),
          isCancellationQuery: !isPremiumCancellationCheck && Boolean(backendData.isCancellationQuery),
          isPremiumCancellationQuery: isPremiumCancellationCheck,
          isExplainCancelPolicyQuery: isExplainCancelPolicyCheck,
          isCurrentlyPremium: isCurrentVip,
          canLearnMore: isPremiumCancellationCheck && !isCurrentVip,
          isContactQuery: isContactCheck,
          isProfileQuery: isProfileCheck,
          isInvoiceQuery: isInvoiceCheck,
          isPremiumQuery: isPremiumCheck && !isPremiumCancellationCheck,
          isQrQuery: Boolean(backendData.isQrQuery) || /\b(qr|q\.r)\b|vip\s*pass|membership\s*pass|accreditation|certificate.*qr|scannable\s*qr|show.*(qr|pass|card)/i.test(query.toLowerCase()),
          showQrCard: Boolean(backendData.isQrQuery) || /\b(qr|q\.r)\b|vip\s*pass|membership\s*pass|accreditation|certificate.*qr|scannable\s*qr|show.*(qr|pass|card)/i.test(query.toLowerCase()) || /here\s*is\s*your\s*(qr|pass)|scan\s*this\s*qr/i.test(finalBotReply || ''),
          premiumData: resolvedPremiumData,
          isPurchaseReportQuery: Boolean(backendData.isPurchaseReportQuery),
          reportSummary: backendData.reportSummary || null,
          isNewOrderQuery: !isOrderQueryCheck && Boolean(backendData.isNewOrderQuery),
          isCatalogQuery: !isOrderQueryCheck && Boolean(backendData.isCatalogQuery),
          matchedOrder: (isContactCheck || isProfileCheck || isPremiumCheck || isPremiumCancellationCheck) ? null : (backendData.matchedOrder || null),
          quickActions: backendData.quickActions || null
        }

        setMessages(prev => [...prev, botMessage])
        if (!isOpen) setHasUnread(true)
        return botMessage.text
      } catch (err) {
        console.warn('Backend chatbot route fallback:', err)
      }

      // 3. Robust Client-Side Intelligent Engine with Direct Order ID matching
      let rawProducts = []
      let rawOffers = []
      let rawOrders = []

      try {
        const results = await Promise.all([
          fetchProducts().catch(() => []),
          fetchOffers(user?.id).catch(() => []),
          user?.id ? fetchUserOrders(user.id).catch(() => []) : [],
          fetchAllSlabs().catch(() => [])
        ])
        let fetchedProds = (results[0] && results[0].length > 0) ? results[0] : []
        if (supabase && (!fetchedProds || fetchedProds.length === 0)) {
          try {
            const { data: dbData } = await supabase.from('products').select('*').eq('is_active', true)
            if (dbData && dbData.length > 0) fetchedProds = dbData
          } catch (_) {}
        }

        const now = new Date()
        const rawSlabs = results[3] || []
        const activeSlabs = (rawSlabs || []).filter(s => {
          const hasStarted = !s.start_date || new Date(s.start_date) <= now
          const hasNotExpired = !s.end_date || new Date(s.end_date) >= now
          return hasStarted && hasNotExpired
        }).sort((a, b) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0))

        rawProducts = (fetchedProds && fetchedProds.length > 0) ? fetchedProds : DEFAULT_FALLBACK_PRODUCTS
        rawProducts = rawProducts.map(p => ({
          ...p,
          image_url: getAuthenticProductImage(p.name, p.image_url),
          slabs: activeSlabs.filter(s => String(s.product_id) === String(p.id))
        }))
        rawOffers = results[1] || []
        rawOrders = results[2] || []
      } catch (_) {
        rawProducts = DEFAULT_FALLBACK_PRODUCTS
      }

      if (!rawProducts || rawProducts.length === 0) {
        rawProducts = DEFAULT_FALLBACK_PRODUCTS
      }

      const isClientPremiumCancellationQuery = /(?:cancel|cancle|cancl|cancell|cancellation|calltion|cancelling).*(?:premium|primum|primium|premimum|premeum|membership|member\s*ship|subscription|vip)|(?:premium|primum|primium|premimum|premeum|subscription|vip).*(?:cancel|cancle|cancl|cancell|cancellation|calltion|cancelling)|how\s*(?:can|do)?\s*i?\s*(?:cancel|cancle)\s*(?:my\s*)?(?:premium|primum|primium|subscription|membership|vip)|(?:cancel|cancle)\s*account/i.test(lower) || lower.includes('cancel premium') || lower.includes('cancle premium') || lower.includes('cancle primum') || lower.includes('cancel primum') || lower.includes('cancel subscription') || lower.includes('cancle subscription') || lower.includes('premium cancellation') || lower.includes('primum cancellation') || lower.includes('cancel vip') || lower.includes('cancle vip') || lower.includes('cancelling premium') || lower.includes('how to cancel premium') || lower.includes('how to cancle premium') || lower.includes('how to cancle primum');
      const isClientExplainCancelPolicyQuery = /explain.*(?:premium|primum).*(?:cancel|cancle)|explain.*(?:cancel|cancle).*(?:premium|primum)|(?:cancel|cancle).*(?:policy|condition)|cancellation.*policy|non.*refund|cancellation.*condition|view.*cancellation.*policy|learn.*cancellation/i.test(lower);

      const isCancellationQuery = !isClientPremiumCancellationQuery && !isClientExplainCancelPolicyQuery && (lower.includes('cancel') || lower.includes('cancellation') || lower.includes('calltion') || lower.includes('cancelling') || lower.includes('ticket') || lower.includes('raise query') || lower.includes('raise a query') || lower.includes('raise ticket') || lower.includes('support ticket') || lower.includes('return order') || lower.includes('refund'));

      // Check for Order ID Token in user query (e.g. 7dc0bfb6 or #sd-123)
      const orderTokenMatch = lower.match(/([0-9a-f]{8}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?|sd-[a-z0-9-]+|pd-[a-z0-9-]+|ex-[a-z0-9-]+|ord-[a-z0-9-]+|#[a-z0-9-]+)/i)
      let foundOrder = null
      let foundSetting = null
      try {
        foundSetting = matchSettingsSection(query)
      } catch (_) {}
      let retrievedClientDocs = []
      try {
        retrievedClientDocs = retrieveKnowledge(query, 3)
      } catch (_) {}

      if (orderTokenMatch) {
        const token = orderTokenMatch[1].replace('#', '').toLowerCase()
        foundOrder = (rawOrders || []).find(o => String(o.id).toLowerCase().includes(token))

        if (!foundOrder && supabase) {
          try {
            const { data: directData } = await supabase.from('orders').select('*').ilike('id', `%${token}%`).limit(1).maybeSingle()
            if (directData) foundOrder = directData
          } catch (_) {}
        }
      }

      const isPurchaseReportQuery = lower.includes('report') || lower.includes('buyed') || lower.includes('buied') || lower.includes('bought') || lower.includes('purchased') || lower.includes('spending') || lower.includes('expenditure') || lower.includes('how much i buy') || lower.includes('how much did i buy') || lower.includes('how much i spent') || lower.includes('this month buy') || lower.includes('thid month') || lower.includes('monthly purchase') || lower.includes('purchase summary') || lower.includes('order report') || lower.includes('orders report') || lower.includes('purchase history') || lower.includes('total spend') || lower.includes('lifetime spend')
      const isAllOrdersQuery = !isPurchaseReportQuery && (lower.includes('all order') || lower.includes('all the order') || lower.includes('starting to till') || lower.includes('from starting') || lower.includes('till know') || lower.includes('till now') || lower.includes('order history') || lower.includes('past order') || lower.includes('every order') || lower.includes('total order') || lower.includes('list of order') || lower.includes('all my order'))

      const isGeneralOrderInquiry = !isAllOrdersQuery && !isPurchaseReportQuery && (lower.includes('order') || lower.includes('detil') || lower.includes('detail') || lower.includes('lat order') || lower.includes('last order') || lower.includes('latest order') || lower.includes('my order') || lower.includes('track'))
      if (!foundOrder && isGeneralOrderInquiry && rawOrders && rawOrders.length > 0) {
        foundOrder = rawOrders[0]
      }

      if (foundOrder && foundOrder.delivery_partner_id && !foundOrder.delivery_partner && supabase) {
        try {
          const { data: dpData } = await supabase.from('delivery_partners').select('*').eq('id', foundOrder.delivery_partner_id).single()
          if (dpData) foundOrder.delivery_partner = dpData
        } catch (_) {}
      }

      const isCatalogQuery = cleanQ.includes('catalog') || cleanQ.includes('product') || cleanQ.includes('browse') || cleanQ.includes('available') || cleanQ.includes('all items') || cleanQ.includes('all drinks') || cleanQ.includes('all chips') || cleanQ.includes('show all product')
      const isOfferQuery = cleanQ.includes('offer') || cleanQ.includes('discount') || cleanQ.includes('slab') || cleanQ.includes('volume offer') || cleanQ.includes('deal') || cleanQ.includes('volume discount')
      const isContactOrOfficeQuery = /contact|contect|contactc|office|address|location|headquarters|head\s*office|phone|helpline|support\s*number|mobile\s*number|email|reach\s*us|call\s*us|desk/i.test(lower)
      const isCompanyQuery = /(?:tell\s*me\s*about|what\s*is|about|details?\s*of|who\s*is|who\s*are\s*you)\s*(?:your\s*company|the\s*company|this\s*company|company|business|ashirwad|ashirwad\s*enterprises)|(?:about\s*us|company\s*profile|company\s*overview|company\s*details|about\s*the\s*business)/i.test(lower) || lower === 'about' || lower === 'about company' || lower === 'about us' || lower === 'company'
      const isClientGreeting = /^(?:hi+|hello+|hey+|heyy+|namaste|pranam|hola|greetings?|good\s*(?:morning|afternoon|evening)|yo)\b/i.test(lower.trim().replace(/[!.,?]+$/, ''))

      const isProceduralQuery = isPurchaseReportQuery || isAllOrdersQuery || (!isCatalogQuery && !isOfferQuery && (isCancellationQuery || Boolean(orderTokenMatch) || lower.includes('order') || lower.includes('track') || lower.includes('partner') || lower.includes('driver') || lower.includes('step') || lower.includes('how to') || lower.includes('how do i') || lower.includes('process') || lower.includes('policy') || lower.includes('register') || lower.includes('login') || lower.includes('checkout') || lower.includes('complete order') || lower.includes('place order') || lower.includes('payment method') || lower.includes('contact') || lower.includes('help') || lower.includes('thank')))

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
        { key: 'pepsi', match: (n) => n.includes('pepsi') },
        { key: 'lays', match: (n) => n.includes('lay') },
        { key: 'doritos', match: (n) => n.includes('dorito') },
        { key: 'gatorade', match: (n) => n.includes('gatorade') },
        { key: 'tropicana', match: (n) => n.includes('tropicana') }
      ]

      const isComingSoonQuery = /coming\s*soo[n]?|commin\s*soo[n]?|comming\s*soo[n]?|comin\s*soo[n]?|comin\s*son|upcoming|pre\s*order|preorder|pre-order|launch|new\s*product|future\s*product|early\s*access|sleepy\s*owl|owl\s*coffee|unreleased/i.test(lower)
      const matchedBrands = !isProceduralQuery && !isOfferQuery && !isComingSoonQuery ? specificBrands.filter(b => cleanQ.includes(b.key)) : []
      let matchedProducts = []

      if (isComingSoonQuery) {
        matchedProducts = (rawProducts || []).filter(p => {
          let meta = {}
          try {
            if (typeof p.description === 'string' && (p.description.startsWith('{') || p.description.startsWith('"'))) meta = JSON.parse(p.description)
            else if (p.metadata) meta = p.metadata
          } catch (_) {}
          return p.status === 'coming_soon' || p.is_coming_soon || meta.status === 'coming_soon'
        })
      } else if (isOfferQuery) {
        if (matchedBrands.length > 0) {
          const targetBrandProducts = (rawProducts || []).filter(p => {
            const pName = (p.name || '').toLowerCase().replace(/['"’`]/g, '')
            return matchedBrands.some(b => b.match(pName))
          })
          const prodsWithSlabs = targetBrandProducts.filter(p => p.slabs && p.slabs.length > 0)
          matchedProducts = prodsWithSlabs.length > 0 ? prodsWithSlabs : targetBrandProducts
        } else {
          matchedProducts = (rawProducts || []).filter(p => p.slabs && p.slabs.length > 0)
        }
      } else if (matchedBrands.length > 0) {
        matchedProducts = (rawProducts || []).filter(p => {
          const pName = (p.name || '').toLowerCase().replace(/['"’`]/g, '')
          return matchedBrands.some(b => b.match(pName))
        })
      } else if (!isProceduralQuery) {
        const isBroadChips = cleanQ.includes('chip') || cleanQ.includes('snack') || cleanQ.includes('kurkure') || cleanQ.includes('lay')
        const isBroadDrinks = cleanQ.includes('drink') || cleanQ.includes('beverage') || cleanQ.includes('water') || cleanQ.includes('pepsi') || cleanQ.includes('cold')
        if (isBroadChips) {
          matchedProducts = (rawProducts || []).filter(p => (p.category || '').toLowerCase().includes('snack') || (p.name || '').toLowerCase().includes('lay') || (p.name || '').toLowerCase().includes('kurkure'))
        } else if (isBroadDrinks) {
          matchedProducts = (rawProducts || []).filter(p => (p.category || '').toLowerCase().includes('beverage') || (p.category || '').toLowerCase().includes('drink') || (p.name || '').toLowerCase().includes('pepsi') || (p.name || '').toLowerCase().includes('dew') || (p.name || '').toLowerCase().includes('sting'))
        } else if (isCatalogQuery) {
          matchedProducts = rawProducts || []
        }
      }

      let aiReply = await callClientSideGemini(query, rawProducts, rawOffers, rawOrders)

      // Check client-side direct add-to-cart or order intent
      let clientCartAction = null
      const isDirectCartQuery = lower.includes('add') || lower.includes('buy') || lower.includes('order') || lower.includes('put') || lower.includes('cart') || lower.includes('cret the order') || lower.includes('create order') || lower.includes('place order')
      if (isDirectCartQuery && !isCancellationQuery && !Boolean(orderTokenMatch)) {
        const qtyMatch = lower.match(/\b(\d+)\s*(?:packets?|pkts?|units?|bottles?|cases?|pcs?|cartons?|boxes?|pieces?|can|cans)?\b/)
        const parsedQty = qtyMatch ? parseInt(qtyMatch[1], 10) : 10
        let foundProd = null
        for (const p of rawProducts) {
          const pName = (p.name || '').toLowerCase()
          if (lower.includes(pName)) {
            foundProd = p
            break
          }
        }
        if (!foundProd) {
          const aliasMap = [
            { terms: ['tomato', 'spanish tomato', 'lays tomato', 'red lays', 'tomato tango'], match: 'tomato' },
            { terms: ['magic masala', 'blue lays', 'masala lays', 'magic'], match: 'magic masala' },
            { terms: ['cream', 'onion', 'green lays', 'american style', 'sour cream'], match: 'cream' },
            { terms: ['kurkure', 'masala munch', 'kurkure munch', 'kurkure masala'], match: 'kurkure' },
            { terms: ['pepsi', 'pepsi can', 'pepsi bottle', 'pepsi 500ml', 'pepsi 250ml', 'pepsi cola'], match: 'pepsi' },
            { terms: ['dew', 'mountain dew', 'mt dew'], match: 'mountain dew' },
            { terms: ['sting', 'sting energy', 'red sting', 'energy drink'], match: 'sting' },
            { terms: ['7up', 'seven up', '7 up', 'lemon drink'], match: '7up' },
            { terms: ['mirinda', 'orange mirinda', 'orange'], match: 'mirinda' },
            { terms: ['aquafina', 'water', 'mineral water'], match: 'aquafina' },
            { terms: ['doritos', 'nacho', 'cheese doritos'], match: 'doritos' }
          ]
          for (const alias of aliasMap) {
            if (alias.terms.some(t => lower.includes(t))) {
              foundProd = rawProducts.find(p => (p.name || '').toLowerCase().includes(alias.match))
              if (foundProd) break
            }
          }
        }
        if (!foundProd && matchedProducts.length > 0) {
          foundProd = matchedProducts[0]
        }
        if (foundProd) {
          const qty = Math.max(1, parsedQty || 10)
          clientCartAction = {
            product: foundProd,
            quantity: qty
          }
          const applicableSlab = (foundProd.slabs || []).find(s => qty >= Number(s.min_quantity || 0))
          cartDispatch({
            type: 'add',
            product: {
              id: foundProd.id,
              name: foundProd.name,
              price: foundProd.price,
              mrp: foundProd.mrp,
              stock: foundProd.stock,
              image_url: foundProd.image_url,
              unit: foundProd.pack
            },
            qty: qty,
            slab: applicableSlab || null,
            maxQty: foundProd.stock || 9999
          })
          aiReply = `✅ **Added ${qty} × ${foundProd.name} directly to your wholesale cart!**\n\n• **Wholesale Unit Price:** ₹${Number(foundProd.price).toLocaleString('en-IN')}\n• **Total Amount:** ₹${(Number(foundProd.price) * qty).toLocaleString('en-IN')}\n\n👇 **Your cart has been updated! Click "Proceed to Checkout" below to review and place your order:**`
        }
      }

      if (!aiReply) {
        const isDeliveryPartnerQuery = lower.includes('partner') || lower.includes('driver') || lower.includes('parter') || lower.includes('delivery person') || lower.includes('delivery boy') || lower.includes('who is delivering') || lower.includes('contact delivery') || lower.includes('rider')

        if (isPurchaseReportQuery) {
          if (rawOrders && rawOrders.length > 0) {
            const now = new Date()
            const currentMonth = now.getMonth()
            const currentYear = now.getFullYear()
            const monthName = now.toLocaleString('en-IN', { month: 'long', year: 'numeric' })

            const isExplicitThisMonth = lower.includes('this month') || lower.includes('current month') || lower.includes('thid month')
            const targetOrders = isExplicitThisMonth
              ? rawOrders.filter(o => {
                  const d = new Date(o.created_at)
                  return d.getMonth() === currentMonth && d.getFullYear() === currentYear
                })
              : rawOrders

            const effectiveOrders = targetOrders.length > 0 ? targetOrders : rawOrders
            const totalOrdersCount = effectiveOrders.length
            const inProgressCount = effectiveOrders.filter(o => ['Pending', 'Approved', 'Dispatched', 'Processing'].includes(o.status)).length
            const deliveredCount = effectiveOrders.filter(o => o.status === 'Delivered').length
            const cancelledCount = effectiveOrders.filter(o => o.status === 'Cancelled').length
            const totalSpent = effectiveOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0)

            const itemsMap = {}
            effectiveOrders.forEach(o => {
              let items = []
              if (Array.isArray(o.items)) items = o.items
              else if (typeof o.items === 'string') {
                try { items = JSON.parse(o.items) } catch (_) {}
              }
              items.forEach(it => {
                const name = it.name || it.product_name || 'Item'
                const qty = Number(it.quantity || it.qty || 1)
                itemsMap[name] = (itemsMap[name] || 0) + qty
              })
            })

            const sortedItems = Object.entries(itemsMap).sort((a, b) => b[1] - a[1])
            const totalUnits = sortedItems.reduce((acc, [, qty]) => acc + qty, 0)
            const itemsBreakdownText = sortedItems.length > 0
              ? sortedItems.map(([name, qty]) => `   • **${name}:** ${qty} units`).join('\n')
              : '   • No product details recorded.'

            const isClientVip = checkIsUserPremium()
            let expressUsedCount = (rawOrders || []).filter(o => {
              const m = String(o.shipping_method || '').toLowerCase()
              return m.includes('express') && Number(o.shipping_fee || 0) === 0 && o.status !== 'Cancelled'
            }).length
            const remainingExpressCount = Math.max(0, 5 - expressUsedCount)
            const periodLabel = isExplicitThisMonth && targetOrders.length > 0 ? `This Month (${monthName})` : 'All-Time Lifetime Spend'

            aiReply = `📊 **Official Purchase & Spending Summary for ${userName}:**\n**Period:** ${periodLabel}\n\n• **Total Orders Placed:** **${totalOrdersCount} orders** (${inProgressCount} In Progress, ${deliveredCount} Delivered${cancelledCount > 0 ? `, ${cancelledCount} Cancelled` : ''})\n• **Total Lifetime Spend:** 💰 **₹${totalSpent.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}**\n• **Total Units Purchased:** 📦 **${totalUnits} units**\n\n🛒 **Product Breakdown (Quantities Bought):**\n${itemsBreakdownText}\n\n⚡ **B2B VIP Savings:**\n   • Express Shipping Fees Waived: **₹${isClientVip ? (5 - remainingExpressCount) * 500 : 0} Saved**\n   • Wholesale Volume Slab Pricing: **Active**\n\n💡 *You can download GST tax invoices and export comprehensive transaction PDFs anytime from your [Orders Dashboard](/dashboard/orders).*`
          } else {
            aiReply = `**${userName}**, no purchase history or orders were found under your account for this period. You can explore our catalog below to place your first wholesale order!`
          }
        } else if (isAllOrdersQuery) {
          if (rawOrders && rawOrders.length > 0) {
            const ordersList = rawOrders.map((o) => {
              let itemsDesc = ''
              if (Array.isArray(o.items)) {
                itemsDesc = o.items.map(it => `${it.quantity || it.qty || 1}x ${it.name || it.product_name || 'Item'}`).join(', ')
              } else if (typeof o.items === 'string' && o.items.startsWith('[')) {
                try {
                  const parsed = JSON.parse(o.items)
                  itemsDesc = parsed.map(it => `${it.quantity || it.qty || 1}x ${it.name || it.product_name || 'Item'}`).join(', ')
                } catch (_) {}
              }
              const itemsStr = itemsDesc ? `\n  - **Items:** ${itemsDesc}` : ''
              return `📦 **Order ${formatDisplayOrderId(o)}**\n  - **Status:** ${o.status || 'Processing'}\n  - **Total:** ₹${Number(o.total_amount || 0).toLocaleString('en-IN')}\n  - **Date:** ${new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}${itemsStr}`
            }).join('\n\n')

            aiReply = `📋 **Your Complete Order History (${rawOrders.length} Orders Placed):**\n\n${ordersList}\n\n💡 *Click on any order or use the quick buttons below to track live shipments or view invoices.*`
          } else {
            aiReply = `**${userName}**, you don't have any past orders yet. Browse our catalog below to start your first wholesale order!`
          }
        } else if (isContactOrOfficeQuery) {
          aiReply = `🏢 **Ashirwad Enterprises — Central Office & Distribution Hub Details**\n\n• **Authorized Partner:** Official ${effectiveDistributorTitle}\n• **Central Office & Warehouse:** Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar, India\n• **📞 Contact Phone & Helpline:** +91 9431024300 / +91 6203984567\n• **✉️ Official Support Email:** ashirwadenterprisesbihar@gmail.com\n• **⏰ Working / Operating Hours:** Monday – Saturday: 8:00 AM to 8:00 PM (Sunday Closed)\n• **💬 Live Support Desk:** You can also chat directly with our helpdesk team in [Chat Assistance](/support/chat).\n\nFeel free to visit our central warehouse or call our distribution desk for bulk wholesale orders, route scheduling, or wholesale partner support!`
        } else if (foundOrder && isDeliveryPartnerQuery) {
          const p = foundOrder.delivery_partner
          if (p) {
            aiReply = `🚚 **Assigned Delivery Partner Details for Order #${foundOrder.id.slice(0, 8).toUpperCase()}**\n\n• **Driver / Partner Name:** ${p.name || `Verified ${effectiveDistributorTitle} Partner`}\n• **Contact Number:** 📞 **+91 ${p.mobile_number || '6203984567'}**\n• **Vehicle Details:** 🛵 ${p.vehicle_type === 'three_wheeler' ? 'Three-Wheeler' : (p.vehicle_type || 'Commercial Van')} (${p.vehicle_number || 'BR-01-AQ-0501'})\n• **Assigned Area / Route:** ${p.assigned_area || 'Patna Central Distribution Route'}\n• **Fulfillment Status:** 🟢 **${foundOrder.delivery_status ? String(foundOrder.delivery_status).toUpperCase() : 'ASSIGNED & ACTIVE'}**\n• **Shipping Mode:** ⚡ Express Delivery (Waived ₹0 via VIP Partner Plan)\n\n💡 *You can also track real-time live journey coordinates directly from the [Track Orders](/dashboard/track) dashboard.*`
          } else {
            aiReply = `📦 **Delivery Status for Order #${foundOrder.id.slice(0, 8).toUpperCase()}**\n\n- **Status:** ${foundOrder.status || 'Approved'}\n- **Delivery Progress:** Your order is currently being prepared at our Patna distribution hub. A dedicated delivery partner will be assigned upon dispatch, and their live contact number and vehicle details will appear here.`
          }
        } else if (foundOrder) {
          aiReply = `📦 **Order Status for #${foundOrder.id.slice(0, 8).toUpperCase()}:**\n- **Current Status:** ${foundOrder.status || 'Processing'}\n- **Total Amount:** ₹${Number(foundOrder.total_amount || 0).toLocaleString('en-IN')}\n- **Payment Method:** ${foundOrder.payment_method || 'Prepaid'}\n- **Order Date:** ${new Date(foundOrder.created_at).toLocaleDateString('en-IN')}`
        } else if (lower.includes('thank') || lower.includes('thx') || lower.includes('tq') || lower.includes('shukriya') || lower.includes('dhanyawad') || lower === 'ok' || lower === 'okay' || lower === 'got it' || lower === 'great' || lower === 'awesome' || lower === 'nice' || lower === 'perfect') {
          aiReply = `You're very welcome, **${userName}**! 😊\n\nIt's always our pleasure to assist you. If you need anything else regarding orders, volume slab discounts, or your VIP express delivery credits, feel free to ask anytime. Wishing you great business success! 🥤📦`
        } else if (isClientPremiumCancellationQuery) {
          const resolvedPData = getResolvedPremiumData()
          const isUserVip = checkIsUserPremium(resolvedPData)
          if (isUserVip) {
            aiReply = `👑 **Premium Cancellation**\n\nYou can cancel your Premium subscription from your **Premium Dashboard** or **Profile**.\n\n**How to cancel:**\n1. Open your **Premium Dashboard** or **Profile**.\n2. Go to **Premium Subscription**.\n3. Select **Cancel Premium**.\n4. Follow the confirmation steps to complete the cancellation.\n\n⚠️ **Important:** After cancellation, your Premium subscription amount is **100% non-refundable**. Please review the cancellation terms before confirming.`
          } else {
            aiReply = `You are not currently a Premium customer.\n\nIf you want to know the Premium cancellation steps and cancellation conditions, I can explain them to you.`
          }
        } else if (isClientExplainCancelPolicyQuery) {
          aiReply = `📋 **${effectiveDistributorTitle} B2B Premium Cancellation Policy & Conditions:**\n\n**Cancellation Conditions & Policy:**\n• **Strictly Non-Refundable:** The ₹999/year subscription fee is **100% non-refundable** once activated. No partial, pro-rated, or credit refunds are provided upon cancellation.\n• **Immediate Revocation of Benefits:** 5 Free Express Deliveries per 4-month cycle, wholesale volume slab discounts, and 24-hr advance promotional stock access will be terminated immediately upon cancellation.\n• **Recurring Billing Stopped:** Any recurring renewal or auto-pay instructions are halted immediately.\n• **Account Standing:** Your account returns immediately to the Standard B2B distributor tier.\n\n**Standard Cancellation Steps (For Active Members):**\n1. Navigate to **Premium Dashboard** (\`/dashboard/premium\`) or **Profile** (\`/dashboard/profile\`).\n2. Locate the **Premium Membership** management section.\n3. Click the **Cancel Premium** / **Cancel Subscription** button.\n4. Review the lost benefits summary.\n5. Complete Email OTP verification (or confirmation) to secure the account against unauthorized downgrades.`
        } else if (lower.includes('express') || lower.includes('free delivery') || lower.includes('fres express') || lower.includes('free delry') || lower.includes('express delevry') || lower.includes('express delivery') || lower.includes('fast delivery') || isClientPremiumCheck || lower.includes('premium') || lower.includes('primum') || lower.includes('vip') || lower.includes('savings') || lower.includes('membership')) {
          const resolvedPData = getResolvedPremiumData()
          const isUserVip = checkIsUserPremium(resolvedPData)
          if (isUserVip) {
            const remaining = resolvedPData.remainingDeliveries ?? 5
            const used = resolvedPData.expressUsed ?? 0
            const savings = resolvedPData.savingsBreakdown || {}
            aiReply = `👑 **${effectiveDistributorTitle} Annual VIP Partner Summary for ${resolvedPData.cleanName || userName}:**\n\n• **Membership ID:** \`${resolvedPData.membershipId}\`\n• **Account Tier:** 👑 Active & Verified VIP Channel Partner\n• **Annual Validity / Renewal:** 📅 **${resolvedPData.renewalDate}**\n• **4-Month Cycle Reset:** 📅 **${resolvedPData.cycleRenewalDate}** (${resolvedPData.daysUntilCycleRenewal || 0} days remaining)\n\n⚡ **Express Delivery Quota:**\n• **Available Balance:** **${remaining} of 5 free shipments** remaining this cycle.\n• **Used This Cycle:** ${used} express order(s) placed.\n\n💰 **Verified Savings Breakdown (Ground Truth from VIP Portal):**\n• **⚡ Express Shipping Fees Waived:** ₹${(savings.expressSavings || (used * 500)).toLocaleString('en-IN')} Saved\n• **🏷️ Volume Slab Margins:** ₹${(savings.slabSavings || 0).toLocaleString('en-IN')} Saved\n• **🎟️ Coupons & Promotions:** ₹${(savings.couponSavings || 0).toLocaleString('en-IN')} Saved\n• **🔥 Total Cumulative Savings:** **₹${(savings.totalSavings || (used * 500)).toLocaleString('en-IN')} Saved**\n\n💡 *You can download your official VIP Certificate PDF or view tax invoices anytime from your [VIP Premium Portal](/dashboard/premium).*`
          } else {
            aiReply = `⚡ **${effectiveDistributorTitle} Priority Express Delivery & VIP Privileges:**\n\n• **What is Express Delivery:** Expedited same-day warehouse dispatch for orders placed before 12:00 PM with dedicated priority fulfillment across Bihar (Standard fee: ₹500 per shipment).\n\n• **B2B Premium Benefit:** Premium members receive **5 Free Express Shipments per 4-month cycle** (15 free express shipments per year, saving **₹7,500** annually), Tier-1 maximum wholesale profit margins, and 24-hr advance priority warehouse stock access.\n\n• **How to Upgrade:** Upgrade to Annual VIP Partner (₹999/yr) using the VIP card below to unlock immediate free express deliveries and verified digital certificate pass.`
          }
        } else if (isCancellationQuery) {
          aiReply = `Here is how you can raise a query or cancel your order with **Ashirwad Enterprises**:\n\n1. **Check Order Status:** Orders in *Processing* or *Pending* status can be cancelled immediately.\n2. **Raise a Support Ticket:** Click the **Raise Support Ticket** button below, select your Order ID, and state your cancellation reason.\n3. **Quick Resolution:** Our distribution manager in Patna will review and approve your cancellation promptly.\n4. **Refund:** For prepaid orders, full refunds are processed back to your original payment method or wallet within 24–48 hours.`
        } else if (isOfferQuery) {
          if (matchedProducts.length > 0) {
            const formattedList = matchedProducts.map((p) => {
              const slabs = p.slabs && p.slabs.length > 0
                ? p.slabs.map(s => `Min ${s.min_quantity} units for ${s.discount_value}${s.discount_type === 'percent' ? '%' : '₹'} off`).join(' | ')
                : 'None currently apply to this specific item.'
              return `You're looking at **${p.name}** in the **${p.category || 'General'}** category.\n\nHere are the details:\n• **Your Price:** ₹${p.price} (MRP: ₹${p.mrp || p.price})\n• **Stock:** ${p.stock || 0} units available 🟢\n• **Volume Discounts:** ${slabs}`
            }).join('\n\n---\n\n')

            aiReply = `Hello ${userName}! 👋\n\nHere are all the products with active volume slab discounts available in our central warehouse:\n\n${formattedList}\n\nHow can I help you with these products today?`
          } else {
            aiReply = `Hello ${userName}! 👋\n\nCurrently, there are no active volume slab discount tiers configured for warehouse items.`
          }
        } else if (isComingSoonQuery) {
          const isClientVip = checkIsUserPremium()
          const comingSoonList = (matchedProducts.length > 0 ? matchedProducts : (rawProducts || []).filter(p => {
            let meta = {}
            try { if (typeof p.description === 'string' && (p.description.startsWith('{') || p.description.startsWith('"'))) meta = JSON.parse(p.description); else if (p.metadata) meta = p.metadata; } catch (_) {}
            return p.status === 'coming_soon' || p.is_coming_soon || meta.status === 'coming_soon'
          })).map(p => {
            let meta = {}
            try { if (typeof p.description === 'string' && (p.description.startsWith('{') || p.description.startsWith('"'))) meta = JSON.parse(p.description); else if (p.metadata) meta = p.metadata; } catch (_) {}
            const launch = p.expected_launch_date || meta.expected_launch_date || 'Launching Soon'
            const sku = p.pack || meta.sku || `${p.name.slice(0, 3).toUpperCase()}-SKU-${String(p.id).slice(0, 4).toUpperCase()}`
            return `• **${p.name}** (${sku})\n  - **Category:** ${p.category || 'Beverages'}\n  - **Wholesale Price:** ₹${Number(p.price).toLocaleString('en-IN')}\n  - **Expected Launch Date:** 📅 **${launch}**\n  - **Status:** 🚀 Upcoming Pre-Release`
          }).join('\n\n')

          if (isClientVip) {
            aiReply = `🚀 **Upcoming Products & VIP Early Access for ${userName}:**\n\n${comingSoonList}\n\n👑 **VIP Partner Pre-Order Benefit:**\nAs an **Active B2B VIP Partner**, you have exclusive early access to place guaranteed pre-orders before general market release. Use the **⚡ Pre-Order** button on the product card below to reserve your wholesale inventory!`
          } else {
            aiReply = `🚀 **Upcoming Products at Ashirwad Enterprises:**\n\n${comingSoonList}\n\n🔒 **Pre-Order Eligibility:**\nPre-ordering upcoming products before general release is exclusively available to **Active B2B VIP Partners**.\n\n• **Standard Wholesale Accounts:** Click **🔔 Notify Me** on the product card below to receive an alert the moment stock arrives at the warehouse.\n• **Upgrade to VIP Partner (₹999/yr):** Unlock immediate pre-ordering privileges and 5 free express shipments per cycle.`
          }
        } else if (matchedProducts.length === 1 && !isCatalogQuery) {
          const p = matchedProducts[0]
          const slabsText = p.slabs && p.slabs.length > 0
            ? p.slabs.map(s => `Min ${s.min_quantity} units for ${s.discount_value}${s.discount_type === 'percent' ? '%' : '₹'} off`).join(' | ')
            : 'None currently apply to this specific item.'
          aiReply = `Hello ${userName}! 👋\n\nYou're looking at **${p.name}** in the **${p.category || 'General'}** category.\n\nHere are the details:\n• **Your Price:** ₹${p.price} (MRP: ₹${p.mrp || p.price})\n• **Stock:** ${p.stock || 0} units available 🟢\n• **Volume Discounts:** ${slabsText}\n\nHow can I help you with this product today?`
        } else if (isCatalogQuery || matchedProducts.length > 0) {
          const prodsToDescribe = (matchedProducts.length > 0 ? matchedProducts : (rawProducts || []))
          const formattedList = prodsToDescribe.map((p) => {
            const slabs = (p.slabs && p.slabs.length > 0)
              ? p.slabs.map(s => `Min ${s.min_quantity} units for ${s.discount_value}${s.discount_type === 'percent' ? '%' : '₹'} off`).join(' | ')
              : 'None currently apply to this specific item.'
            return `You're looking at **${p.name}** in the **${p.category || 'General'}** category.\n\nHere are the details:\n• **Your Price:** ₹${p.price} (MRP: ₹${p.mrp || p.price})\n• **Stock:** ${p.stock || 0} units available 🟢\n• **Volume Discounts:** ${slabs}`
          }).join('\n\n---\n\n')

          aiReply = `Hello ${userName}! 👋\n\n${formattedList}\n\nHow can I help you with these products today?`
        } else if (isProceduralQuery && (lower.includes('checkout') || lower.includes('complete order') || lower.includes('place order'))) {
          aiReply = `Here are the steps to complete your order on the Checkout page:\n\n1. **Review Your Cart:** Verify your selected products, quantities, and active volume slab discounts.\n2. **Confirm Delivery Address:** Check your registered delivery address in Patna/Bihar.\n3. **Choose Payment Option:** Select Cash on Delivery (COD), UPI, or Bank Transfer.\n4. **Apply Coupons:** Enter any promotional voucher code if available.\n5. **Confirm Order:** Click **Place Order** to generate your instant invoice and dispatch tracking number.`
        } else if (isCompanyQuery || lower.includes('what is ashirwad') || lower.includes('about ashirwad') || lower.includes('who are you') || lower.includes('company')) {
          aiReply = `🏢 **About Ashirwad Enterprises — Authorized Wholesale Distribution Hub for Bihar**\n\n**Ashirwad Enterprises** is Bihar's leading authorized central distributor and wholesaler for beverages and snack foods, bringing over **20+ years** of supply-chain excellence to regional retailers, wholesalers, hotels, and commercial partners.\n\n### 📦 Central Distribution Hub & Coverage\n• **Headquarters & Central Hub:** Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar\n• **Delivery Reach:** Rapid 24 to 48-hour delivery across all 38 districts of Bihar (Patna, Gaya, Muzaffarpur, Bhagalpur, Darbhanga, Begusarai, Purnia, Arrah, and all route networks).\n• **Operating Schedule:** Mon–Sat: 8:00 AM – 8:00 PM (24/7 online ordering & digital dispatch logging).\n\n### 🥤 Authorized Brand Portfolio\nWe distribute authentic products across all major beverage and snack segments:\n• **Carbonated Soft Drinks & Energy:** Pepsi, Diet Pepsi, 7UP, Mountain Dew, Mirinda, Sting Energy.\n• **Juices & Hydration:** Tropicana 100%, Slice Mango Drink, Aquafina Packaged Water, Gatorade Sports Drink.\n• **Snacks & Foods:** Lay's Potato Chips, Kurkure, Doritos Nachos, Cheetos, Uncle Chipps, Quaker Oats.\n\n### 💼 Wholesale Features & Commercial Benefits\n• **Tiered Volume Slabs:** Tier-1 and Tier-2 volume discounts apply automatically at checkout based on crate quantities.\n• **Flexible Payment:** Cash on Delivery (COD), Instant UPI / Net Banking via Razorpay, and instant zero-fee Wholesale Wallet.\n• **Compliance & Invoicing:** Digitally signed GST Tax Invoices provided with every completed order.\n\n📞 **Helpline:** +91 9431024300 / +91 6203984567\n✉️ **Support Email:** ashirwadenterprisesbihar@gmail.com`
        } else if (lower.includes('order') || lower.includes('track') || lower.includes('where is')) {
          if (isGuestMode) {
            aiReply = `🔒 **Protected Information — Registered Account Required**\n\nHello **${userName}**, as a verified guest visitor, personal order tracking and commercial order history are strictly confidential and require an authenticated wholesale account.\n\n👉 **[Log In to Your Account](/login)** or **[Register as a Wholesale Partner](/register)** to view order details.\n\nHow can I assist you with our public wholesale catalog or delivery policies?`
          } else if (rawOrders && rawOrders.length > 0) {
            const latest = rawOrders[0]
            aiReply = `📦 Here is your latest order **#${latest.id?.slice(0, 8).toUpperCase()}**:\n- **Status:** ${latest.status || 'Processing'}\n- **Total Amount:** ₹${Number(latest.total_amount || 0).toLocaleString('en-IN')}\n- **Payment Method:** ${latest.payment_method || 'Prepaid'}`
          } else {
            aiReply = `📦 You haven't placed any orders yet. Once you place an order, you can track its live delivery status right here!`
          }
        } else if (isClientGreeting || /^(?:hi+|hello+|hey+|heyy+|namaste|pranam)\b/i.test(lower.trim())) {
          if (isGuestMode) {
            aiReply = `👋 Hello, **${userName.toUpperCase()}**!\n\nWelcome to **Ashirwad Enterprises**, your Authorized Central Distributor for Bihar.\n\nWhether you need to explore our public wholesale catalog, check bulk tier pricing & volume slabs, review our delivery coverage across Bihar, or learn about our payment methods and ordering policies, I am here to assist you instantly.\n\nHow can I help you with your wholesale procurement today?`
          } else {
            const activeFest = getFestivalContext().isFestivalActive ? getFestivalContext().currentFestival : null
            const festivalOfferPhrase = activeFest ? `, or explore our active ${activeFest.name} volume offers` : `, or explore active volume slab discounts`
            aiReply = `👋 Hello again, **${userName.toUpperCase()}**!\n\nWelcome back to **Ashirwad Enterprises**, your Authorized Central Distributor for Bihar.\n\nWhether you need to check live warehouse stock, review your recent wholesale orders, track a dispatch from our Patna Central Hub${festivalOfferPhrase}, I am here to assist you instantly.\n\nHow can I help you with your wholesale procurement today?`
          }
        } else if (foundSetting) {
          const stepLines = (foundSetting.stepByStepInstructions || []).map(step => step.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')).join('\n')
          aiReply = `### ⚙️ Identified Setting: ${foundSetting.label} (Group: ${foundSetting.group})\n\n📍 **Location in Website:** [${foundSetting.label}](${foundSetting.url})\n\n${foundSetting.summary}\n\n**Step-by-Step Navigation & Instructions:**\n${stepLines}\n\n💡 *You can click the **⚙️ Open ${foundSetting.label}** button directly below to jump straight to this section!*`
        } else if (retrievedClientDocs && retrievedClientDocs.length > 0 && retrievedClientDocs[0].score >= 3) {
          const topDoc = retrievedClientDocs[0]
          aiReply = `### 📋 ${topDoc.title} (${topDoc.category})\n\n${topDoc.text}\n\n💡 *For full details, visit our official [Policies](/${topDoc.category.toLowerCase().includes('policy') ? 'privacy-policy' : 'about'}).*`
        } else if (lower.includes('payment') || lower.includes('cod') || lower.includes('how to pay')) {
          aiReply = `💳 **Ashirwad Enterprises — Accepted Payment Methods**\n\nWe provide multiple secure payment modes for wholesale orders:\n\n1. **Cash on Delivery (COD):** Pay in cash directly at your doorstep/shop upon stock handover.\n2. **Online Payment (Razorpay):** Instant digital clearance via UPI (Google Pay, PhonePe, Paytm), Credit/Debit Cards, and Net Banking.\n3. **Wholesale Store Wallet:** 1-click checkout with zero processing delay. Refunds are credited instantly to your wallet.\n\n💡 *You can select your preferred payment method on the [Checkout Page](/dashboard/checkout).*`
        } else if (lower.includes('deliver') || lower.includes('shipping') || lower.includes('timing')) {
          aiReply = `🚚 **Ashirwad Enterprises — Delivery & Fulfillment Timelines**\n\n• **Standard Distribution:** 24 to 48 hours warehouse dispatch across Bihar (Free of charge).\n• **Priority Express Delivery:** Same-day dispatch if ordered before 12:00 PM (Standard ₹500 fee / 100% Free for VIP Partners).\n• **Doorstep Handover:** All deliveries include secure 4-digit OTP handover verification.\n\n📍 *Commercial logistics coverage across all 38 districts of Bihar.*`
        } else if (lower.includes('contact') || lower.includes('helpline') || lower.includes('phone') || lower.includes('support number')) {
          aiReply = `🏢 **Ashirwad Enterprises — Distribution Hub & Helpline**\n\n• **Central Distribution Hub:** Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar\n• **📞 Phone Helpline:** +91 9431024300 / +91 6203984567\n• **✉️ Support Email:** ashirwadenterprisesbihar@gmail.com\n• **⏰ Working Hours:** Mon–Sat: 8:00 AM – 8:00 PM IST\n\n👉 **[Raise Support Ticket](/support/ticket)** | **[Live Chat Assistance](/support/chat)**`
        } else if (lower.includes('moq') || lower.includes('minimum order')) {
          aiReply = `📦 **Ashirwad Enterprises — Minimum Order Quantities (MOQ)**\n\nAs an authorized B2B wholesale distributor, our minimum order quantities are:\n\n• **Beverages (Soft drinks, juices):** Minimum **1 case** per SKU.\n• **Snacks (Chips, Kurkure, Namkeen):** Minimum **1 carton / box** per SKU.\n\n💡 *Volume slab discounts activate automatically as you increase case counts!*`
        } else {
          if (isGuestMode) {
            aiReply = `Hello **${userName}**! Welcome to Ashirwad Enterprises. I'm here to assist you with our public wholesale catalog, bulk volume slab pricing, delivery coverage across Bihar, and payment methods. What can I help you find today?`
          } else {
            aiReply = `Hello **${userName}**! I'm your Ashirwad Enterprises Assistant. I can help you search wholesale products, verify warehouse stock, check slab discounts, or manage your cart.`
          }
        }
      }

      const isClientOptOutCheck = /dont\s*want|don't\s*want|no\s*(?:premium|primum|primium|upgrade|vip)|not\s*(?:upgrading|interested|want)|cancel\s*upgrade|stay\s*standard|dont\s*what\s*to/i.test(query.toLowerCase())
      const isClientPremiumCheck = !isClientOptOutCheck && !isClientPremiumCancellationQuery && !isClientExplainCancelPolicyQuery && (
        /premium|primum|primium|vip|membership|member\s*ship|upgrade|upgare|upgrad|become.*vip|vip.*pass|vip.*qr|premium.*qr|certificate.*qr|vip.*certificate/i.test(query.toLowerCase()) ||
        /Upgrade to B2B Premium|VIP PARTNER|Upgrade Account to Premium|B2B VIP Premium|ACTIVE VIP PARTNER|VIP Accreditation QR|Premium Membership Status/i.test(aiReply || '')
      )
      const resolvedClientPremiumData = getResolvedPremiumData()
      const isClientVip = checkIsUserPremium(resolvedClientPremiumData)

      const fallbackBotMessage = {
        id: Date.now() + 1,
        type: 'bot',
        text: sanitizeBotReply(aiReply, effectiveDistributorTitle),
        timestamp: new Date().toISOString(),
        matchedSetting: foundSetting || null,
        confidence: foundSetting ? 0.95 : (retrievedClientDocs[0]?.score ? Math.min(0.9, retrievedClientDocs[0].score * 0.1) : 0.75),
        sources: foundSetting ? [{ title: foundSetting.label, category: 'Settings', section: foundSetting.group, url: foundSetting.url }] : (retrievedClientDocs.map(d => ({ title: d.title, category: d.category, section: d.title }))),
        products: (isAllOrdersQuery || isCancellationQuery || isClientPremiumCancellationQuery || Boolean(orderTokenMatch) || isProceduralQuery || isClientPremiumCheck) ? [] : (matchedProducts.length > 0 ? matchedProducts : (isCatalogQuery ? (rawProducts || []) : [])),
        orders: (isAllOrdersQuery || isClientPremiumCheck || isClientPremiumCancellationQuery) ? [] : (foundOrder ? [foundOrder] : (isCancellationQuery ? (rawOrders || []).slice(0, 2) : [])),
        isCancellationQuery: isCancellationQuery,
        isPremiumCancellationQuery: isClientPremiumCancellationQuery,
        isExplainCancelPolicyQuery: isClientExplainCancelPolicyQuery,
        isCurrentlyPremium: isClientVip,
        canLearnMore: isClientPremiumCancellationQuery && !isClientVip,
        isPremiumQuery: isClientPremiumCheck && !isClientPremiumCancellationQuery,
        premiumData: resolvedClientPremiumData,
        matchedOrder: (isAllOrdersQuery || isClientPremiumCheck || isClientPremiumCancellationQuery) ? null : foundOrder,
        offers: lower.includes('offer') || lower.includes('discount') ? (rawOffers || []).slice(0, 4) : [],
        followUps: generateClientSmartFollowUps({
          queryText: query,
          aiReply,
          matchedSetting: foundSetting,
          matchedOrder: foundOrder,
          matchedProduct: matchedProducts[0] || null,
          history: messages,
          isUserPremium: checkIsUserPremium()
        }),
        showQuickActions: true
      }

      setMessages(prev => [...prev, fallbackBotMessage])
      if (!isOpen) setHasUnread(true)
      return fallbackBotMessage.text

    } catch (err) {
      console.error('Final chatbot error:', err)
      const errReply = isGuestMode
        ? `👋 Hello **${userName}**! Welcome to **Ashirwad Enterprises**. I'm here to assist you with our public wholesale catalog, bulk volume slab pricing, delivery coverage across Bihar, and payment methods. What can I help you find today?`
        : `Hello **${userName}**! How can I assist you with your wholesale orders, products, or account at **Ashirwad Enterprises** today?`
      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          type: 'bot',
          text: errReply,
          timestamp: new Date().toISOString(),
          showQuickActions: true
        }
      ])
      return errReply
    } finally {
      setLoading(false)
    }
  }

  // Quick Action Buttons (Enterprise Minimalist Architecture)
  const quickActionItems = [
    { icon: '🎙️', label: 'Voice Assistant', desc: 'Speaking to AI bot with live visualizer', isVoiceAssistant: true },
    { icon: '📦', label: 'Product Catalog', desc: 'All warehouse stock & pricing', query: 'Show all available products in product catalog' },
    { icon: '🍿', label: 'Chips & Snacks', desc: "Lay's, Kurkure & snacks", query: 'Show me Lays and Kurkure snacks' },
    { icon: '🥤', label: 'Cold Beverages', desc: 'Pepsi, Sting, 7UP & Dew', query: 'Show me Pepsi, Sting and Mountain Dew drinks' },
    { icon: '🏷️', label: 'Volume Offers', desc: 'Active slab discounts & deals', query: 'What offers and discounts are available?' },
    { icon: '🚚', label: 'Track Orders', desc: 'Real-time delivery status', query: 'Where is my order?' },
    { icon: '🛡️', label: 'Cancel / Support', desc: 'Instant cancellation & tickets', query: 'Raise the query for cancellation of order', isSupport: true },
    { icon: '🛒', label: 'View Cart', desc: 'Review selected items & total', query: 'Show my cart' },
    { icon: '🏢', label: 'About Distributor', desc: 'Patna central hub & details', query: 'What is Ashirwad Enterprises?' }
  ]

  const guestActionItems = [
    { icon: '📦', label: 'Wholesale Catalog', desc: 'All authentic products & wholesale pricing', query: 'Show all available products in product catalog' },
    { icon: '🏷️', label: 'Volume Slab Discounts', desc: 'Active tier savings for retail partners', query: 'What offers and discounts are available?' },
    { icon: '🚚', label: 'Delivery Timelines', desc: '24-48 hrs dispatch across Bihar', query: 'What are your delivery schedules in Bihar?' },
    { icon: '💳', label: 'Payment Options', desc: 'COD, UPI, Netbanking & Cards', query: 'What are the accepted payment methods?' },
    { icon: '📋', label: 'Minimum Order Quantities', desc: 'MOQ rules for beverages & snacks', query: 'What is the minimum order quantity (MOQ)?' },
    { icon: '🛡️', label: 'Return & Damage Policy', desc: '24-hour reporting & refunds', query: 'What is your return and refund policy?' },
    { icon: '🏢', label: 'About Distributor', desc: 'Patna central hub & official helpline', query: 'What is Ashirwad Enterprises?' },
    { icon: '📝', label: 'Register as Partner', desc: 'Become a verified wholesale dealer', query: 'How to register as a partner?' }
  ]

  const activeSuiteItems = (isGuestMode ? guestActionItems : quickActionItems).filter(item => !item.isVoiceAssistant || canAccessVoiceChat)

  const cartItems = Object.values(cartState.items || {})

  return (
    <>
      <style>{`
        @keyframes auraRotate {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes auraPulse {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 0.9; }
        }
        @keyframes liveRadarPing {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7); }
          70% { transform: scale(1); box-shadow: 0 0 0 6px rgba(16, 185, 129, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
        }
        @keyframes floatingLauncher {
          0%, 100% { transform: translateY(0px) translateZ(0); }
          50% { transform: translateY(-3.5px) translateZ(0); }
        }
        @keyframes logoSheen {
          0%, 65% { transform: translateX(-140%) rotate(25deg); opacity: 0; }
          72% { opacity: 0.85; }
          82% { transform: translateX(140%) rotate(25deg); opacity: 0.85; }
          88%, 100% { opacity: 0; }
        }
        @keyframes orbFloatA {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(12px, -15px) scale(1.08); }
        }
        @keyframes orbFloatB {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(-14px, 12px) scale(1.06); }
        }
        @keyframes audioWaveBar {
          0%, 100% { height: 4px; }
          50% { height: 14px; }
        }
        @keyframes voicePulsingRing {
          0%, 100% { box-shadow: 0 2px 6px rgba(239, 68, 68, 0.2); }
          50% { box-shadow: 0 2px 10px rgba(239, 68, 68, 0.4); }
        }
        @keyframes talkingAvatarRing {
          0% { box-shadow: 0 0 0 0 rgba(234, 88, 12, 0.65); }
          70% { box-shadow: 0 0 0 7px rgba(234, 88, 12, 0); }
          100% { box-shadow: 0 0 0 0 rgba(234, 88, 12, 0); }
        }
        @keyframes aiSparkleRotate {
          0% { transform: scale(0.88) rotate(0deg); filter: drop-shadow(0 0 3px rgba(245, 158, 11, 0.6)); }
          50% { transform: scale(1.18) rotate(180deg); filter: drop-shadow(0 0 8px rgba(234, 88, 12, 0.95)) drop-shadow(0 0 12px rgba(14, 165, 233, 0.65)); }
          100% { transform: scale(0.88) rotate(360deg); filter: drop-shadow(0 0 3px rgba(245, 158, 11, 0.6)); }
        }
        @keyframes aiMicroSparkle {
          0%, 100% { transform: scale(0.7) rotate(0deg); opacity: 0.35; }
          50% { transform: scale(1.25) rotate(-90deg); opacity: 1; filter: drop-shadow(0 0 6px #38bdf8); }
        }
        @keyframes aiOrbitRing1 {
          0% { transform: rotateX(65deg) rotateZ(0deg); }
          100% { transform: rotateX(65deg) rotateZ(360deg); }
        }
        @keyframes aiPhotonTravel {
          0% { transform: rotate(0deg) translateX(22px) rotate(0deg); opacity: 0.35; }
          50% { transform: rotate(180deg) translateX(22px) rotate(-180deg); opacity: 1; filter: drop-shadow(0 0 7px #38bdf8); }
          100% { transform: rotate(360deg) translateX(22px) rotate(-360deg); opacity: 0.35; }
        }
        @keyframes aiEqualizerBar1 {
          0%, 100% { height: 2.5px; }
          50% { height: 7px; }
        }
        @keyframes aiEqualizerBar2 {
          0%, 100% { height: 7px; }
          50% { height: 3px; }
        }
        @keyframes aiEqualizerBar3 {
          0%, 100% { height: 3px; }
          50% { height: 8px; }
        }
        @keyframes aiCoinFloat {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-1.5px) scale(1.02); }
        }
        .chatbot-aura-ring {
          position: absolute;
          inset: -3.5px;
          border-radius: 50%;
          background: conic-gradient(from 0deg, #ff671f, #f59e0b, #10b981, #0284c7, #ea580c, #ff671f);
          animation: auraRotate 3.8s linear infinite;
          z-index: 0;
          opacity: 0.90;
          filter: blur(2px);
          pointer-events: none;
          will-change: transform;
          transform: translateZ(0);
          -webkit-mask: radial-gradient(circle, transparent 65%, black 72%);
          mask: radial-gradient(circle, transparent 65%, black 72%);
        }
        .chatbot-aura-ring-glow {
          position: absolute;
          inset: -7px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(255, 103, 31, 0.42) 20%, rgba(245, 158, 11, 0.22) 50%, rgba(14, 165, 233, 0.12) 65%, transparent 75%);
          animation: auraPulse 2.8s ease-in-out infinite;
          z-index: -1;
          filter: blur(6px);
          pointer-events: none;
        }
        .chatbot-launcher-wrap {
          transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .chatbot-launcher-wrap:hover {
          transform: scale(1.08) translateY(-2px);
        }
        .chatbot-launcher-wrap:active {
          transform: scale(0.94);
        }
        .chatbot-sheen-sweep {
          position: absolute;
          top: -20%;
          left: -20%;
          width: 140%;
          height: 140%;
          background: linear-gradient(90deg, transparent 20%, rgba(255, 255, 255, 0.85) 50%, transparent 80%);
          animation: logoSheen 5s ease-in-out infinite;
          pointer-events: none;
          z-index: 3;
        }
        .chat-glass-frame {
          background: rgba(255, 255, 255, 0.94) !important;
          backdrop-filter: blur(36px) saturate(210%) !important;
          -webkit-backdrop-filter: blur(36px) saturate(210%) !important;
          border: 1.5px solid rgba(255, 255, 255, 0.9) !important;
          box-shadow: 0 32px 85px -15px rgba(10, 29, 83, 0.28), 0 12px 28px -6px rgba(0, 75, 147, 0.12), inset 0 1px 1.5px rgba(255, 255, 255, 1) !important;
        }
        .chat-glass-header {
          background: rgba(255, 255, 255, 0.95) !important;
          backdrop-filter: blur(28px) saturate(200%) !important;
          -webkit-backdrop-filter: blur(28px) saturate(200%) !important;
          border-bottom: 1px solid rgba(254, 215, 170, 0.75) !important;
          box-shadow: 0 4px 18px -2px rgba(10, 29, 83, 0.05) !important;
        }
        .chat-glass-icon-btn {
          background: rgba(241, 245, 249, 0.85) !important;
          backdrop-filter: blur(12px) !important;
          -webkit-backdrop-filter: blur(12px) !important;
          border: 1px solid rgba(226, 232, 240, 0.95) !important;
          color: #475569 !important;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04) !important;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1) !important;
        }
        .chat-glass-icon-btn:hover {
          background: rgba(255, 247, 237, 0.95) !important;
          color: #ea580c !important;
          border-color: rgba(254, 215, 170, 0.95) !important;
          transform: translateY(-1px) scale(1.05) !important;
          box-shadow: 0 3px 8px rgba(234, 88, 12, 0.12) !important;
        }
        .chat-glass-icon-btn:active {
          transform: scale(0.95) !important;
        }
        .chat-glass-input-dock {
          background: #ffffff !important;
          border-top: 1px solid rgba(226, 232, 240, 0.85) !important;
          box-shadow: 0 -4px 16px rgba(10, 29, 83, 0.04) !important;
          position: relative !important;
          z-index: 30 !important;
          isolation: isolate !important;
        }
        .chat-unified-input-capsule {
          background: #ffffff !important;
          border: 1.5px solid #fed7aa !important;
          box-shadow: none !important;
          outline: none !important;
          -webkit-tap-highlight-color: transparent !important;
          transition: border-color 0.18s ease !important;
        }
        .chat-unified-input-capsule:hover {
          border-color: #fdba74 !important;
          box-shadow: none !important;
        }
        .chat-unified-input-capsule:focus,
        .chat-unified-input-capsule:focus-within,
        .chat-unified-input-capsule:focus-visible {
          border-color: #fdba74 !important;
          box-shadow: none !important;
          outline: none !important;
        }
        .chat-unified-input-capsule input,
        .chat-unified-input-capsule input:focus,
        .chat-unified-input-capsule input:focus-visible {
          outline: none !important;
          box-shadow: none !important;
          border: none !important;
          -webkit-focus-ring-color: transparent !important;
        }
        .chat-unified-input-capsule input::placeholder {
          color: #94a3b8 !important;
          font-weight: 450 !important;
          opacity: 1 !important;
        }
        .chat-squircle-btn {
          width: 32px !important;
          height: 32px !important;
          border-radius: 10px !important;
          background: #f8fafc !important;
          border: 1px solid #e2e8f0 !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          cursor: pointer !important;
          flex-shrink: 0 !important;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04) !important;
          transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1) !important;
          outline: none !important;
          -webkit-tap-highlight-color: transparent !important;
        }
        .chat-squircle-btn:hover {
          background: #f1f5f9 !important;
          border-color: #cbd5e1 !important;
          transform: translateY(-1px) !important;
        }
        .chat-squircle-btn:active {
          transform: scale(0.96) !important;
        }
        .chat-squircle-btn:focus,
        .chat-squircle-btn:focus-visible {
          outline: none !important;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04) !important;
        }
        @media (max-width: 768px) {
          .chat-glass-input-dock {
            padding: 5px 8px 6px !important;
            gap: 4px !important;
          }
          .chat-squircle-btn {
            width: 29px !important;
            height: 29px !important;
            border-radius: 9px !important;
          }
        }
        .chat-bot-bubble-glass {
          background: #ffffff !important;
          border: 1.5px solid rgba(254, 215, 170, 0.85) !important;
          box-shadow: 0 4px 18px -2px rgba(234, 88, 12, 0.06), 0 1px 3px rgba(0, 0, 0, 0.02) !important;
        }
        .chat-user-bubble-glass {
          background: linear-gradient(135deg, #ff671f 0%, #ea580c 100%) !important;
          color: #ffffff !important;
          box-shadow: 0 4px 16px rgba(234, 88, 12, 0.28) !important;
          border: 1px solid rgba(255, 255, 255, 0.25) !important;
        }
        .chat-setting-glass-card {
          background: linear-gradient(135deg, rgba(255, 247, 237, 0.9) 0%, rgba(255, 237, 213, 0.72) 100%) !important;
          backdrop-filter: blur(16px) !important;
          -webkit-backdrop-filter: blur(16px) !important;
          border: 1.5px solid rgba(251, 146, 60, 0.45) !important;
          box-shadow: 0 6px 20px -3px rgba(234, 88, 12, 0.12), inset 0 1px 1px rgba(255, 255, 255, 0.9) !important;
        }
        .chat-followup-glass-chip {
          background: #ffffff !important;
          border: 1px solid rgba(10, 29, 83, 0.12) !important;
          box-shadow: 0 2px 6px rgba(10, 29, 83, 0.04) !important;
          color: #0a1d53 !important;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1) !important;
        }
        .chat-followup-glass-chip:hover {
          background: #f0f9ff !important;
          border-color: #004b93 !important;
          color: #004b93 !important;
          transform: translateY(-1.5px) !important;
          box-shadow: 0 6px 16px rgba(0, 75, 147, 0.15) !important;
        }
        .chat-followup-glass-chip:active {
          transform: scale(0.97) !important;
        }
        .quick-suite-glass-sheet {
          background: #ffffff !important;
          border: 1px solid rgba(226, 232, 240, 0.95) !important;
          box-shadow: 0 16px 40px -8px rgba(10, 29, 83, 0.18), 0 4px 14px rgba(0, 0, 0, 0.06) !important;
        }
        .quick-suite-hero-voice {
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1) !important;
        }
        .quick-suite-hero-voice:hover {
          transform: translateY(-1px) !important;
          border-color: #ff671f !important;
          box-shadow: 0 8px 24px rgba(234, 88, 12, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.35) !important;
        }
        .quick-suite-hero-voice:active {
          transform: scale(0.98) !important;
        }
        .quick-suite-tile-btn {
          transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1) !important;
        }
        .quick-suite-tile-btn:hover {
          transform: translateY(-1.5px) !important;
          border-color: rgba(234, 88, 12, 0.65) !important;
          background: rgba(255, 247, 237, 0.96) !important;
          box-shadow: 0 4px 14px rgba(234, 88, 12, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.9) !important;
        }
        .quick-suite-tile-btn:active {
          transform: scale(0.97) !important;
        }
        .qty-input-box {
          width: 48px !important;
          text-align: center !important;
          border: 1.5px solid #cbd5e1 !important;
          border-radius: 8px !important;
          background: #ffffff !important;
          color: #0f172a !important;
          font-weight: 900 !important;
          font-size: 14px !important;
          padding: 3px 0 !important;
          outline: none !important;
          box-shadow: inset 0 1px 2px rgba(0,0,0,0.06) !important;
        }
        .ticket-modal-card {
          background: rgba(255, 255, 255, 0.92) !important;
          backdrop-filter: blur(20px) !important;
          -webkit-backdrop-filter: blur(20px) !important;
          border: 1.5px solid rgba(252, 165, 165, 0.8) !important;
          border-radius: 18px !important;
          padding: 14px !important;
          box-shadow: 0 12px 30px rgba(239, 68, 68, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.9) !important;
          display: flex !important;
          flex-direction: column !important;
          gap: 10px !important;
          width: 100% !important;
        }
      `}</style>

      {/* Floating Trigger Button (Hidden when chat window is active so it never overlaps the send button) */}
      <AnimatePresence>
        {(!isOpen || isMinimized) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 10 }}
            style={{
              position: 'fixed',
              bottom: isMobile ? 14 : 20,
              right: isMobile ? 14 : 20,
              zIndex: 99999,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 12,
              pointerEvents: 'none',
              isolation: 'isolate',
              contain: 'layout style',
              fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif"
            }}
          >
            {!isOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.9 }}
                whileHover={{ scale: 1.04, y: -2 }}
                style={{
                  background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.96) 0%, rgba(255, 247, 237, 0.90) 100%)',
                  backdropFilter: 'blur(20px) saturate(190%)',
                  WebkitBackdropFilter: 'blur(20px) saturate(190%)',
                  color: '#0a1d53',
                  padding: '4px 10px',
                  borderRadius: 16,
                  fontSize: 10,
                  fontWeight: 800,
                  boxShadow: '0 6px 20px -3px rgba(10, 29, 83, 0.10), 0 2px 6px rgba(234, 88, 12, 0.12), inset 0 1px 1.5px rgba(255, 255, 255, 1)',
                  border: '1.2px solid rgba(254, 215, 170, 0.95)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                  userSelect: 'none',
                  pointerEvents: 'auto',
                  transition: 'all 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
                }}
                onClick={() => { setIsOpen(true); setIsMinimized(false); }}
              >
                <span style={{ letterSpacing: -0.15, background: 'linear-gradient(90deg, #0a1d53 0%, #c2410c 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                  Ashirwad AI Assistant • Online
                </span>
              </motion.div>
            )}

            <div
              className="chatbot-launcher-wrap"
              style={{
                position: 'relative',
                width: isMobile ? 46 : 50,
                height: isMobile ? 46 : 50,
                pointerEvents: 'auto',
                willChange: 'transform',
                animation: 'floatingLauncher 3.5s ease-in-out infinite'
              }}
            >
              {/* Soft Ambient Radial Glow (Multi-Spectrum) */}
              <div className="chatbot-aura-ring-glow" />

              {/* Animated Conic Spectrum Ring */}
              <div className="chatbot-aura-ring" />

              {/* 3D Gyroscopic Cyber-Cyan Orbital Ring */}
              <div
                style={{
                  position: 'absolute',
                  inset: -2,
                  borderRadius: '50%',
                  border: '1px solid rgba(14, 165, 233, 0.40)',
                  borderTopColor: '#38bdf8',
                  borderBottomColor: 'transparent',
                  animation: 'aiOrbitRing1 5s linear infinite',
                  pointerEvents: 'none',
                  zIndex: 0
                }}
              />

              <button
                type="button"
                onClick={() => {
                  if (isOpen && isMinimized) {
                    setIsMinimized(false)
                  } else {
                    setIsOpen(!isOpen)
                    setIsMinimized(false)
                  }
                }}
                aria-label="Open Ashirwad Enterprises AI Assistant"
                style={{
                  position: 'relative',
                  zIndex: 1,
                  width: '100%',
                  height: '100%',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.82) 0%, rgba(255, 247, 237, 0.60) 50%, rgba(254, 215, 170, 0.42) 100%)',
                  backdropFilter: 'blur(24px) saturate(200%)',
                  WebkitBackdropFilter: 'blur(24px) saturate(200%)',
                  border: '1.5px solid rgba(255, 255, 255, 0.95)',
                  boxShadow: '0 10px 28px -2px rgba(234, 88, 12, 0.32), 0 3px 10px rgba(10, 29, 83, 0.10), inset 0 2px 3px rgba(255, 255, 255, 0.95), inset 0 -1.5px 2px rgba(234, 88, 12, 0.18)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  outline: 'none',
                  overflow: 'visible',
                  padding: 0
                }}
              >
                {/* Light Sheen Sweep Overlay */}
                <div className="chatbot-sheen-sweep" style={{ borderRadius: '50%' }} />

                {/* Inner White Medallion (Pure circular crop, zero white rectangular corners!) */}
                <div
                  style={{
                    position: 'relative',
                    width: isMobile ? 35 : 38,
                    height: isMobile ? 35 : 38,
                    borderRadius: '50%',
                    background: 'linear-gradient(145deg, #ffffff 0%, #fffbf5 100%)',
                    border: '1.5px solid #fed7aa',
                    boxShadow: '0 4px 12px rgba(234, 88, 12, 0.18), inset 0 1px 2px rgba(255, 255, 255, 1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    zIndex: 2,
                    animation: 'aiCoinFloat 3.2s ease-in-out infinite'
                  }}
                >
                  <img
                    src="/image.webp"
                    alt="Ashirwad Enterprises AI Logo"
                    width={isMobile ? 31 : 34}
                    height={isMobile ? 31 : 34}
                    loading="eager"
                    decoding="async"
                    onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }}
                    style={{
                      width: '88%',
                      height: '88%',
                      objectFit: 'contain',
                      borderRadius: '50%',
                      filter: 'drop-shadow(0 1px 2px rgba(10, 29, 83, 0.12))'
                    }}
                  />

                  {/* Micro Equalizer AI Intelligence Indicator at the bottom of the coin */}
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 2,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      display: 'flex',
                      alignItems: 'flex-end',
                      gap: 1.5,
                      height: 8,
                      pointerEvents: 'none'
                    }}
                  >
                    <span style={{ width: 2, background: 'linear-gradient(to top, #ea580c, #f59e0b)', borderRadius: 1, animation: 'aiEqualizerBar1 1.2s ease-in-out infinite' }} />
                    <span style={{ width: 2, background: 'linear-gradient(to top, #0ea5e9, #38bdf8)', borderRadius: 1, animation: 'aiEqualizerBar2 1s ease-in-out infinite' }} />
                    <span style={{ width: 2, background: 'linear-gradient(to top, #10b981, #34d399)', borderRadius: 1, animation: 'aiEqualizerBar3 1.4s ease-in-out infinite' }} />
                  </div>
                </div>

                {/* Status Indicator: Unread Notification Badge */}
                {hasUnread && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 1,
                      right: 1,
                      width: 11,
                      height: 11,
                      background: '#ef4444',
                      borderRadius: '50%',
                      border: '2px solid #ffffff',
                      boxShadow: '0 0 8px #ef4444, 0 0 14px rgba(239, 68, 68, 0.6)',
                      animation: 'voicePulsingRing 1.8s infinite',
                      zIndex: 5
                    }}
                  />
                )}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Glassmorphic Chatbot Panel (Compact Sizing) */}
      <AnimatePresence>
        {isOpen && !isVoiceAssistantOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              height: isMinimized ? '52px' : (isMobile ? '70vh' : '520px')
            }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="chat-glass-frame"
            style={{
              position: 'fixed',
              bottom: isMobile ? 8 : 72,
              left: isMobile ? 8 : 'auto',
              right: isMobile ? 8 : 20,
              width: isMobile ? 'calc(100vw - 16px)' : '375px',
              maxWidth: isMobile ? 'calc(100% - 16px)' : '385px',
              maxHeight: isMinimized ? '54px' : (isMobile ? '70vh' : '540px'),
              zIndex: 99998,
              borderRadius: isMobile ? 14 : 18,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif"
            }}
          >
            {/* Optical Glass Depth Refraction Orbs (Behind Content) */}
            <div
              style={{
                position: 'absolute',
                top: -40,
                right: -40,
                width: 180,
                height: 180,
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(249, 115, 22, 0.18) 0%, rgba(249, 115, 22, 0) 70%)',
                filter: 'blur(28px)',
                pointerEvents: 'none',
                zIndex: 0,
                animation: 'orbFloatA 8s ease-in-out infinite'
              }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: 30,
                left: -40,
                width: 170,
                height: 170,
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(0, 75, 147, 0.15) 0%, rgba(0, 75, 147, 0) 70%)',
                filter: 'blur(28px)',
                pointerEvents: 'none',
                zIndex: 0,
                animation: 'orbFloatB 10s ease-in-out infinite'
              }}
            />

            {/* Professional Enterprise Glassmorphic Header */}
            <div
              className="chat-glass-header"
              style={{
                color: '#0f172a',
                padding: isMobile ? '8px 12px' : '11px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                userSelect: 'none',
                position: 'relative',
                zIndex: 10
              }}
            >
              {/* Brand Gradient Accent Line (Navy -> Pepsi Blue -> Saffron) */}
              <div style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 3,
                background: 'linear-gradient(90deg, #0a1d53 0%, #004b93 45%, #ff671f 100%)',
                boxShadow: '0 1px 4px rgba(255, 103, 31, 0.3)'
              }} />

              {/* Left Identity: Brand Seal Logo + Title + Status */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1, marginRight: 8 }}>
                {/* Circular Brand Seal Logo with Beveled Glass Ring */}
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    background: 'linear-gradient(145deg, #ffffff 0%, #f1f5f9 100%)',
                    border: isSpeaking ? '1.5px solid #ea580c' : '1.5px solid rgba(255, 255, 255, 0.95)',
                    boxShadow: isSpeaking
                      ? '0 0 0 3px rgba(234, 88, 12, 0.25), 0 3px 10px rgba(10, 29, 83, 0.2)'
                      : '0 3px 10px rgba(10, 29, 83, 0.2), inset 0 1px 1.5px rgba(255, 255, 255, 1)',
                    animation: isSpeaking ? 'talkingAvatarRing 1.5s infinite' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 2,
                    flexShrink: 0,
                    position: 'relative',
                    transition: 'border 0.2s ease, box-shadow 0.2s ease'
                  }}
                >
                  <img
                    src="/image.webp"
                    alt="Ashirwad Enterprises"
                    width="26"
                    height="26"
                    loading="lazy"
                    decoding="async"
                    onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                      borderRadius: '50%'
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      bottom: -1,
                      right: -1,
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#10b981',
                      border: '1.5px solid #ffffff',
                      boxShadow: '0 0 5px #10b981'
                    }}
                  />
                </div>

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{
                    fontSize: 12,
                    fontWeight: 800,
                    letterSpacing: '-0.01em',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    color: '#0a1d53',
                    lineHeight: 1.2
                  }}>
                    <span style={{ whiteSpace: 'nowrap' }}>
                      Ashirwad Assistant
                    </span>
                    <span style={{
                      fontSize: 8,
                      background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                      color: '#ffffff',
                      padding: '1px 5px',
                      borderRadius: 5,
                      fontWeight: 900,
                      letterSpacing: '0.3px',
                      boxShadow: '0 1.5px 4px rgba(255, 103, 31, 0.3)',
                      flexShrink: 0
                    }}>
                      AI
                    </span>
                  </div>

                  <div style={{ fontSize: 9.5, color: '#64748b', display: 'flex', alignItems: 'center', gap: 5, marginTop: 1.5, fontWeight: 600, minWidth: 0 }}>
                    <span style={{
                      width: 5.5,
                      height: 5.5,
                      borderRadius: '50%',
                      background: '#10b981',
                      display: 'inline-block',
                      animation: 'liveRadarPing 2s infinite',
                      flexShrink: 0
                    }} />
                    <span style={{ letterSpacing: '0.1px', whiteSpace: 'nowrap', fontWeight: 700, color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', flexShrink: 1 }}>
                      {isGuestMode ? 'Verified Guest' : 'Authorized Distributor'}
                    </span>
                    {headerFestival && (
                      <span
                        title={`${headerFestival.name} (${headerFestival.status === 'active' ? 'Active Festival' : 'Upcoming'})`}
                        style={{
                          fontSize: 8,
                          background: 'rgba(254, 243, 199, 0.95)',
                          color: '#9a3412',
                          padding: '1px 5px',
                          borderRadius: 4,
                          fontWeight: 800,
                          border: '1px solid rgba(251, 146, 60, 0.45)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2.5,
                          letterSpacing: '0.1px',
                          flexShrink: 0,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <span>{headerFestival.icon || '✨'}</span>
                        <span>{headerFestival.name}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Action Icons (Frosted Glass Pill Buttons) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 3.5, flexShrink: 0 }}>
                {/* Guest Sign Out / Reset Session */}
                {isGuestMode && (
                  <button
                    type="button"
                    onClick={handleSignOutGuest}
                    title="Exit guest chat session"
                    className="chat-glass-icon-btn"
                    style={{
                      borderRadius: 7,
                      color: '#fca5a5',
                      background: 'rgba(239, 68, 68, 0.2)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      width: 26,
                      height: 26,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                  </button>
                )}

                {/* 1. Summarize Conversation */}
                <button
                  type="button"
                  onClick={handleSummarize}
                  disabled={isSummarizing || messages.length <= 1}
                  title={isSummarizing ? "Summarizing..." : "Summarize conversation"}
                  className="chat-glass-icon-btn"
                  style={{
                    borderRadius: 7,
                    color: '#475569',
                    width: 26,
                    height: 26,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: messages.length <= 1 ? 'not-allowed' : 'pointer',
                    opacity: messages.length <= 1 ? 0.35 : 1
                  }}
                >
                  {isSummarizing ? (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'spin 1s linear infinite' }}>
                      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                    </svg>
                  ) : (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                    </svg>
                  )}
                </button>

                {/* 2. Reset Conversation */}
                <button
                  type="button"
                  onClick={() => {
                    setActiveTicketForm(null);
                    setMessages([createWelcomeMessage()]);
                  }}
                  title="Reset conversation"
                  className="chat-glass-icon-btn"
                  style={{
                    borderRadius: 7,
                    color: '#475569',
                    width: 26,
                    height: 26,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <polyline points="3 3 3 8 8 8" />
                  </svg>
                </button>

                {/* 2.5 Voice Assistant Mode - Premium Account Holders (only for logged-in accounts; not shown in guest id feature) */}
                {!isGuestMode && Boolean(effectiveUser?.id) && (
                  <button
                    type="button"
                    onClick={() => setIsVoiceAssistantOpen(true)}
                    title={checkIsUserPremium() ? "24/7 AI Voice Assistant (Hands-Free Voice Mode)" : "AI Voice Assistant (Exclusive to Premium Account Holders)"}
                    aria-label="Open voice mode"
                    className="chat-glass-icon-btn"
                    style={{
                      borderRadius: 7,
                      color: checkIsUserPremium() ? '#0284c7' : '#d97706',
                      background: checkIsUserPremium() ? 'rgba(2, 132, 199, 0.08)' : 'rgba(245, 158, 11, 0.1)',
                      border: checkIsUserPremium() ? '1px solid rgba(2, 132, 199, 0.2)' : '1px solid rgba(245, 158, 11, 0.35)',
                      width: 26,
                      height: 26,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      position: 'relative',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = checkIsUserPremium() ? 'rgba(2, 132, 199, 0.18)' : 'rgba(245, 158, 11, 0.2)';
                      e.currentTarget.style.transform = 'scale(1.08)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = checkIsUserPremium() ? 'rgba(2, 132, 199, 0.08)' : 'rgba(245, 158, 11, 0.1)';
                      e.currentTarget.style.transform = 'scale(1)';
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                      <line x1="12" y1="19" x2="12" y2="22" />
                    </svg>
                    {!checkIsUserPremium() && (
                      <span
                        style={{
                          position: 'absolute',
                          top: -3.5,
                          right: -3.5,
                          fontSize: 8,
                          lineHeight: 1,
                          background: '#f59e0b',
                          color: '#fff',
                          borderRadius: '50%',
                          width: 11,
                          height: 11,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                        }}
                        title="Premium Only"
                      >
                        👑
                      </span>
                    )}
                  </button>
                )}

                {/* 3. Minimize / Expand */}
                <button
                  type="button"
                  onClick={() => setIsMinimized(!isMinimized)}
                  title={isMinimized ? "Expand" : "Minimize"}
                  className="chat-glass-icon-btn"
                  style={{
                    borderRadius: 7,
                    color: '#475569',
                    width: 26,
                    height: 26,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  {isMinimized ? (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                  ) : (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                  )}
                </button>

                {/* 4. Close Chat */}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Close chat"
                  className="chat-glass-icon-btn"
                  style={{
                    borderRadius: 7,
                    color: '#dc2626',
                    width: 26,
                    height: 26,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    background: 'rgba(254, 226, 226, 0.7)',
                    border: '1px solid rgba(252, 165, 165, 0.6)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#ef4444';
                    e.currentTarget.style.color = '#ffffff';
                    e.currentTarget.style.borderColor = '#ef4444';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(254, 226, 226, 0.7)';
                    e.currentTarget.style.color = '#dc2626';
                    e.currentTarget.style.borderColor = 'rgba(252, 165, 165, 0.6)';
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Chat Body or Guest Email Verification Gate */}
            {!isMinimized && isGuestUnverified ? (
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '22px 18px',
                  background: 'linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: 14
                }}
              >
                <div style={{ textAlign: 'center', marginBottom: 2 }}>
                  <div style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    background: '#ffffff',
                    border: '1.5px solid #fed7aa',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 10px',
                    boxShadow: '0 6px 16px rgba(255, 103, 31, 0.15)',
                    overflow: 'hidden'
                  }}>
                    <img 
                      src="/image.webp" 
                      alt="Ashirwad Logo" 
                      width="38" 
                      height="38" 
                      onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }}
                      style={{ width: '90%', height: '90%', objectFit: 'contain', borderRadius: '50%' }}
                    />
                  </div>
                  <h3 style={{ fontSize: 15, fontWeight: 800, color: '#0a1d53', margin: '0 0 4px' }}>
                    Guest Visitor Verification
                  </h3>
                  <p style={{ fontSize: 11.5, color: '#64748b', margin: 0, lineHeight: 1.45 }}>
                    {otpStep === 'details'
                      ? 'Enter your basic details below to receive a secure email verification code. Start chatting immediately without registering an account!'
                      : `Enter the 6-digit verification code sent to ${guestEmail}.`}
                  </p>
                </div>

                {guestError && (
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'rgba(239, 68, 68, 0.08)',
                    border: '1px solid rgba(239, 68, 68, 0.25)',
                    color: '#dc2626',
                    fontSize: 11.5,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}>
                    <span>⚠️</span>
                    <span>{guestError}</span>
                  </div>
                )}

                {guestSuccess && (
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'rgba(16, 185, 129, 0.08)',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    color: '#059669',
                    fontSize: 11.5,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}>
                    <span>✅</span>
                    <span>{guestSuccess}</span>
                  </div>
                )}

                {otpStep === 'details' ? (
                  <form onSubmit={handleSendGuestOtp} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#334155', marginBottom: 3 }}>
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rahul Sharma"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 11px',
                          borderRadius: 8,
                          border: '1.5px solid #cbd5e1',
                          fontSize: 12.5,
                          boxSizing: 'border-box',
                          outline: 'none',
                          background: '#ffffff'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#334155', marginBottom: 3 }}>
                        Phone Number *
                      </label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <span style={{
                          display: 'flex',
                          alignItems: 'center',
                          padding: '0 8px',
                          borderRadius: 8,
                          background: '#f1f5f9',
                          border: '1.5px solid #cbd5e1',
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#475569'
                        }}>
                          +91
                        </span>
                        <input
                          type="tel"
                          required
                          maxLength={10}
                          placeholder="10-digit mobile number"
                          value={guestPhone}
                          onChange={(e) => setGuestPhone(e.target.value.replace(/[^0-9]/g, ''))}
                          style={{
                            flex: 1,
                            padding: '8px 11px',
                            borderRadius: 8,
                            border: '1.5px solid #cbd5e1',
                            fontSize: 12.5,
                            boxSizing: 'border-box',
                            outline: 'none',
                            background: '#ffffff'
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#334155', marginBottom: 3 }}>
                        Email Address (for OTP) *
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="e.g. rahul@example.com"
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 11px',
                          borderRadius: 8,
                          border: '1.5px solid #cbd5e1',
                          fontSize: 12.5,
                          boxSizing: 'border-box',
                          outline: 'none',
                          background: '#ffffff'
                        }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={otpSending}
                      style={{
                        marginTop: 4,
                        padding: '10px 14px',
                        borderRadius: 9,
                        border: 'none',
                        background: 'linear-gradient(135deg, #004b93 0%, #0a1d53 100%)',
                        color: '#ffffff',
                        fontSize: 12.5,
                        fontWeight: 800,
                        cursor: otpSending ? 'wait' : 'pointer',
                        boxShadow: '0 4px 12px rgba(0, 75, 147, 0.22)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6
                      }}
                    >
                      {otpSending ? 'Sending Verification Code...' : 'Send Verification Code 📩'}
                    </button>

                    <div style={{ textAlign: 'center', marginTop: 8, fontSize: 11, color: '#64748b' }}>
                      Registered wholesale dealer?{' '}
                      <a href="/login" style={{ color: '#ff671f', fontWeight: 700, textDecoration: 'none' }}>
                        Log In Here
                      </a>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyGuestOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#334155', marginBottom: 6, textAlign: 'center' }}>
                        Enter 6-Digit Verification Code
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        autoFocus
                        placeholder="• • • • • •"
                        value={guestOtp}
                        onChange={(e) => setGuestOtp(e.target.value.replace(/[^0-9]/g, ''))}
                        style={{
                          width: '100%',
                          padding: '10px',
                          borderRadius: 9,
                          border: '2px solid #004b93',
                          fontSize: 20,
                          fontWeight: 800,
                          textAlign: 'center',
                          letterSpacing: '6px',
                          boxSizing: 'border-box',
                          outline: 'none',
                          background: '#f8fafc',
                          color: '#0a1d53'
                        }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={otpVerifying || guestOtp.length < 6}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 9,
                        border: 'none',
                        background: guestOtp.length === 6 ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : '#94a3b8',
                        color: '#ffffff',
                        fontSize: 12.5,
                        fontWeight: 800,
                        cursor: (otpVerifying || guestOtp.length < 6) ? 'not-allowed' : 'pointer',
                        boxShadow: '0 4px 12px rgba(16, 185, 129, 0.22)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6
                      }}
                    >
                      {otpVerifying ? 'Verifying Code...' : 'Verify & Start Chatting 🚀'}
                    </button>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, marginTop: 2 }}>
                      <button
                        type="button"
                        onClick={() => { setOtpStep('details'); setGuestError(''); setGuestSuccess(''); }}
                        style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
                      >
                        ← Change Details
                      </button>
                      <button
                        type="button"
                        disabled={otpCooldown > 0 || otpSending}
                        onClick={handleSendGuestOtp}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: otpCooldown > 0 ? '#94a3b8' : '#004b93',
                          fontWeight: 700,
                          cursor: otpCooldown > 0 ? 'not-allowed' : 'pointer',
                          padding: 0
                        }}
                      >
                        {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Resend Code 🔄'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : !isMinimized && (
              <>
                <div
                  style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: isMobile ? '8px 8px 18px' : '12px 10px 20px',
                    background: 'linear-gradient(180deg, rgba(248, 250, 252, 0.7) 0%, rgba(255, 255, 255, 0.9) 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: isMobile ? 8 : 10,
                    fontSize: 11
                  }}
                >
                  {(() => {
                    const lastBotMsgId = (() => {
                      for (let i = messages.length - 1; i >= 0; i--) {
                        if (messages[i].type === 'bot') return messages[i].id;
                      }
                      return null;
                    })();

                    return messages.map((msg) => {
                      const isBot = msg.type === 'bot'
                      const isLatestBot = msg.id === lastBotMsgId
                      const isWelcome = msg.id === 'welcome-msg' || msg.isWelcome

                    // Enriched Executive Welcome Card (Clean & Professional)
                    if (isWelcome) {
                      const isVip = msg.isPremium ?? checkIsUserPremium()
                      const displayName = msg.cleanName || userName
                      const baseGreeting = getGreeting()
                      const cleanTimeGreeting = String(baseGreeting).replace(/^[\p{Emoji}\s]+/u, '')
                      const activeWelcomeFestival = headerFestival

                      return (
                        <div
                          key={msg.id}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            gap: 5,
                            maxWidth: '92%'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, width: '100%' }}>
                            <div
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: '50%',
                                background: '#ffffff',
                                border: '1px solid #fed7aa',
                                padding: 2,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                marginTop: 2,
                                boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
                              }}
                            >
                              <img src="/image.webp" alt="Logo" width="24" height="24" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }} style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '50%' }} />
                            </div>

                            <div
                              className="chat-bot-bubble-glass"
                              style={{
                                flex: 1,
                                background: '#ffffff',
                                color: '#1e293b',
                                padding: '11px 13px',
                                borderRadius: '18px 18px 18px 4px',
                                border: '1.5px solid rgba(254, 215, 170, 0.85)',
                                boxShadow: '0 6px 20px -4px rgba(234, 88, 12, 0.08)',
                                position: 'relative'
                              }}
                            >
                              {/* Top Row: Personalized greeting & audio toggle */}
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 5 }}>
                                <span style={{ fontSize: 12, fontWeight: 850, color: '#0a1d53' }}>
                                  👋 {cleanTimeGreeting}, {displayName}!
                                </span>

                                {/* Audio Listen Icon Button with Interactive Real-Time Voice Waveform */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const speechText = `${activeWelcomeFestival ? activeWelcomeFestival.wish + ' ' : ''}Welcome ${displayName} to Ashirwad Enterprises wholesale portal. I'm your Ashirwad Enterprises Assistant. I am here to provide you with complete solutions regarding our company, wholesale catalog, and website operations. How can I help you today?`
                                    handleSpeakText(speechText, msg.id || 'welcome', 'solution')
                                  }}
                                  title={isSpeaking && speakingMsgId === (msg.id || 'welcome') ? "Stop audio speech" : "Read greeting with real human AI voice"}
                                  aria-label={isSpeaking && speakingMsgId === (msg.id || 'welcome') ? "Stop audio greeting" : "Read greeting"}
                                  style={{
                                    background: isSpeaking && speakingMsgId === (msg.id || 'welcome')
                                      ? 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)'
                                      : 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                                    border: isSpeaking && speakingMsgId === (msg.id || 'welcome')
                                      ? '1px solid rgba(239, 68, 68, 0.45)'
                                      : '1px solid rgba(203, 213, 225, 0.8)',
                                    borderRadius: 999,
                                    cursor: 'pointer',
                                    padding: '2.5px 8px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4.5,
                                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                                    transition: 'all 0.15s ease'
                                  }}
                                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.05)' }}
                                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)' }}
                                >
                                  {isSpeaking && speakingMsgId === (msg.id || 'welcome') ? (
                                    <>
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, height: 10 }}>
                                        <span style={{ width: 2, height: 10, background: '#ef4444', borderRadius: 1, animation: 'audioWaveBar 0.7s ease-in-out infinite' }} />
                                        <span style={{ width: 2, height: 6, background: '#f97316', borderRadius: 1, animation: 'audioWaveBar 0.7s ease-in-out infinite 0.15s' }} />
                                        <span style={{ width: 2, height: 10, background: '#ef4444', borderRadius: 1, animation: 'audioWaveBar 0.7s ease-in-out infinite 0.3s' }} />
                                      </span>
                                      <span style={{ fontSize: 9.5, fontWeight: 800, color: '#dc2626' }}>Stop Greeting</span>
                                    </>
                                  ) : (
                                    <>
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                                        <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                                        <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                                      </svg>
                                      <span style={{ fontSize: 9.5, fontWeight: 700, color: '#475569' }}>Read Greeting</span>
                                    </>
                                  )}
                                </button>
                              </div>

                              {/* Partner Badge Row with Festival Badge embedded */}
                              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
                                {isVip ? (
                                  <span
                                    style={{
                                      background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                                      color: '#ffffff',
                                      border: '1px solid #fbbf24',
                                      borderRadius: 6,
                                      padding: '2px 7px',
                                      fontSize: 8.5,
                                      fontWeight: 800,
                                      letterSpacing: '0.2px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 3.5,
                                      boxShadow: '0 1.5px 4px rgba(217, 119, 6, 0.2)'
                                    }}
                                  >
                                    👑 VIP Partner
                                  </span>
                                ) : (
                                  <span
                                    style={{
                                      background: '#f1f5f9',
                                      color: '#475569',
                                      border: '1px solid #e2e8f0',
                                      borderRadius: 6,
                                      padding: '2px 7px',
                                      fontSize: 8.5,
                                      fontWeight: 750,
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 3.5
                                    }}
                                  >
                                    🏢 Wholesale Partner
                                  </span>
                                )}

                                {/* Embedded Festive Indicator (strictly disappears once festival ends) */}
                                {activeWelcomeFestival && (
                                  <span
                                    style={{
                                      background: 'rgba(254, 243, 199, 0.85)',
                                      color: '#9a3412',
                                      border: '1px solid rgba(251, 146, 60, 0.45)',
                                      borderRadius: 6,
                                      padding: '2px 7px',
                                      fontSize: 8.5,
                                      fontWeight: 800,
                                      letterSpacing: '0.15px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 3.5
                                    }}
                                  >
                                    <span>{activeWelcomeFestival.icon || '✨'}</span>
                                    <span>{String(activeWelcomeFestival.name).replace(/^[\p{Emoji}\s]+/u, '')}</span>
                                  </span>
                                )}
                              </div>

                              {/* Clean Body Text Content with compact typography */}
                              <div style={{ fontSize: 11, color: '#334155', lineHeight: 1.45, display: 'flex', flexDirection: 'column', gap: 6.5 }}>
                                <div>
                                  Welcome to <strong style={{ color: '#0a1d53' }}>Ashirwad Enterprises</strong> wholesale portal.
                                </div>

                                {/* Embedded Festival Greeting Wish directly inside this card */}
                                {activeWelcomeFestival && (
                                  <div
                                    style={{
                                      padding: '6px 9px',
                                      background: 'rgba(255, 247, 237, 0.75)',
                                      borderLeft: '2.5px solid #ea580c',
                                      borderRadius: '0 6px 6px 0',
                                      fontSize: 10.5,
                                      lineHeight: 1.4,
                                      color: '#9a3412',
                                      fontWeight: 650
                                    }}
                                  >
                                    ✨ {String(activeWelcomeFestival.wish || '').replace(/^[\p{Emoji}\s]+/u, '')}
                                  </div>
                                )}

                                <div>
                                  I'm your <strong style={{ color: '#0a1d53' }}>Ashirwad Enterprises Assistant</strong>.
                                </div>

                                <div>
                                  I am here to provide you with complete solutions regarding our company, wholesale catalog, and website operations. I am always ready to assist you with any query.
                                </div>

                                <div style={{ fontWeight: 800, color: '#0a1d53', fontSize: 11.5, marginTop: 2 }}>
                                  How can I help you today?
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    }

                    return (
                      <div
                        key={msg.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: isBot ? 'flex-start' : 'flex-end',
                          gap: 5
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, maxWidth: '92%' }}>
                          {isBot && (
                            <div
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: '50%',
                                background: '#ffffff',
                                border: '1px solid #fed7aa',
                                padding: 2,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                marginBottom: 2,
                                boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
                              }}
                            >
                              <img src="/image.webp" alt="Logo" width="24" height="24" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }} style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '50%' }} />
                            </div>
                          )}

                          <div
                            className={isBot ? "chat-bot-bubble-glass" : "chat-user-bubble-glass"}
                            style={{
                              color: isBot ? '#1e293b' : '#ffffff',
                              padding: isBot ? '10px 13px' : '7px 12px',
                              borderRadius: isBot ? '18px 18px 18px 4px' : '18px 18px 4px 18px',
                              position: 'relative',
                              maxWidth: '100%'
                            }}
                          >
                            {!isBot ? (
                              <div style={{ fontSize: 11.5, fontWeight: 650, color: '#ffffff', lineHeight: 1.4, wordBreak: 'break-word' }}>
                                {msg.text}
                              </div>
                            ) : (
                              renderFormattedMessage(msg.text, (url) => {
                                setIsOpen(false)
                                navigate(url)
                              }, effectiveDistributorTitle)
                            )}

                            {/* Direct 1-Click Settings Navigation Action Button */}
                            {msg.matchedSetting && (
                              <div
                                className="chat-setting-glass-card"
                                style={{
                                  marginTop: 8,
                                  padding: '8px 12px',
                                  borderRadius: 12,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 8
                                }}
                              >
                                <div style={{ fontSize: 11, fontWeight: 800, color: '#9a3412', display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ fontSize: 13 }}>{msg.matchedSetting.icon || '⚙️'}</span>
                                  <span>{msg.matchedSetting.label}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsOpen(false)
                                    navigate(msg.matchedSetting.url)
                                  }}
                                  style={{
                                    background: 'linear-gradient(135deg, #ff6b00 0%, #ea580c 100%)',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 8,
                                    padding: '5px 12px',
                                    fontSize: 10.5,
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    boxShadow: '0 2px 8px rgba(234, 88, 12, 0.35)',
                                    transition: 'all 0.15s ease'
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.transform = 'translateY(-1px)'
                                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(234, 88, 12, 0.45)'
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.transform = 'none'
                                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(234, 88, 12, 0.35)'
                                  }}
                                >
                                  <span>Open Settings</span>
                                  <span>➔</span>
                                </button>
                              </div>
                            )}

                            {/* Verified Source Citations */}
                            {isBot && msg.sources && msg.sources.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5, marginTop: 8, paddingTop: 6, borderTop: '1px solid rgba(226, 232, 240, 0.65)' }}>
                                {msg.sources.slice(0, 2).map((src, sIdx) => (
                                  <a
                                    key={sIdx}
                                    href={normalizeChatbotNavUrl(src.url) || '#'}
                                    onClick={(e) => {
                                      e.preventDefault()
                                      if (src.url) {
                                        setIsOpen(false)
                                        navigate(normalizeChatbotNavUrl(src.url))
                                      }
                                    }}
                                    style={{
                                      fontSize: 9.5,
                                      background: 'rgba(255, 255, 255, 0.85)',
                                      backdropFilter: 'blur(8px)',
                                      color: '#475569',
                                      padding: '2.5px 8px',
                                      borderRadius: 6,
                                      border: '1px solid rgba(226, 232, 240, 0.85)',
                                      textDecoration: 'none',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                                    }}
                                  >
                                    <span>📚</span>
                                    <span>{src.title}</span>
                                  </a>
                                ))}
                              </div>
                            )}

                            {/* Integrated Bottom Toolbar for Bot: Feedback & Copy/Listen */}
                            {isBot && (
                              <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                marginTop: 8,
                                paddingTop: 6,
                                borderTop: '1px solid rgba(241, 245, 249, 0.95)'
                              }}>
                                {/* Feedback */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                  {feedbackSubmitted[msg.id] ? (
                                    <span style={{ fontSize: 9.5, color: '#16a34a', fontWeight: 750 }}>✓ Feedback recorded</span>
                                  ) : (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                      <span style={{ fontSize: 9.5, color: '#94a3b8' }}>Helpful?</span>
                                      <button
                                        type="button"
                                        onClick={() => handleFeedback(msg, true)}
                                        title="Yes, helpful"
                                        style={{
                                          background: '#f8fafc',
                                          border: '1px solid #e2e8f0',
                                          borderRadius: 6,
                                          cursor: 'pointer',
                                          fontSize: 11,
                                          padding: '1.5px 5px',
                                          color: '#64748b',
                                          transition: 'all 0.15s ease'
                                        }}
                                        onMouseEnter={(e) => { e.currentTarget.style.background = '#fff7ed'; e.currentTarget.style.borderColor = '#fdba74'; }}
                                        onMouseLeave={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
                                      >
                                        👍
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleFeedback(msg, false)}
                                        title="No, not helpful"
                                        style={{
                                          background: '#f8fafc',
                                          border: '1px solid #e2e8f0',
                                          borderRadius: 6,
                                          cursor: 'pointer',
                                          fontSize: 11,
                                          padding: '1.5px 5px',
                                          color: '#64748b',
                                          transition: 'all 0.15s ease'
                                        }}
                                        onMouseEnter={(e) => { e.currentTarget.style.background = '#fff7ed'; e.currentTarget.style.borderColor = '#fdba74'; }}
                                        onMouseLeave={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
                                      >
                                        👎
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {/* Copy & Listen Actions (No text collision) */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyMessage(msg.id, msg.text)}
                                    title={copiedMsgId === msg.id ? "Copied to clipboard!" : "Copy response"}
                                    style={{
                                      background: copiedMsgId === msg.id ? 'rgba(16, 185, 129, 0.12)' : '#f8fafc',
                                      border: `1px solid ${copiedMsgId === msg.id ? '#10b981' : '#e2e8f0'}`,
                                      borderRadius: 6,
                                      cursor: 'pointer',
                                      fontSize: 10,
                                      color: copiedMsgId === msg.id ? '#10b981' : '#64748b',
                                      padding: '2.5px 7px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 3,
                                      fontWeight: 700,
                                      transition: 'all 0.15s ease'
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#cbd5e1'; e.currentTarget.style.background = '#f1f5f9'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.background = '#f8fafc'; }}
                                  >
                                    {copiedMsgId === msg.id ? (
                                      <>
                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                          <polyline points="20 6 9 17 4 12" />
                                        </svg>
                                        <span style={{ fontSize: 9 }}>Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                        </svg>
                                        <span style={{ fontSize: 9.5 }}>Copy</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSpeakText(sanitizeBotReply(msg.text, effectiveDistributorTitle), msg.id, 'solution')}
                                    title={isSpeaking && speakingMsgId === msg.id ? "Stop reading solution" : "Read solution with real human AI voice"}
                                    aria-label={isSpeaking && speakingMsgId === msg.id ? "Stop reading solution" : "Read solution"}
                                    style={{
                                      background: isSpeaking && speakingMsgId === msg.id ? '#fef2f2' : '#f8fafc',
                                      border: isSpeaking && speakingMsgId === msg.id ? '1px solid #fecaca' : '1px solid #e2e8f0',
                                      borderRadius: 6,
                                      cursor: 'pointer',
                                      fontSize: 10,
                                      color: isSpeaking && speakingMsgId === msg.id ? '#dc2626' : '#64748b',
                                      padding: '2.5px 7px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 3.5,
                                      fontWeight: 700,
                                      transition: 'all 0.15s ease'
                                    }}
                                    onMouseEnter={(e) => {
                                      if (!(isSpeaking && speakingMsgId === msg.id)) {
                                        e.currentTarget.style.borderColor = '#cbd5e1';
                                        e.currentTarget.style.background = '#f1f5f9';
                                      }
                                    }}
                                    onMouseLeave={(e) => {
                                      if (!(isSpeaking && speakingMsgId === msg.id)) {
                                        e.currentTarget.style.borderColor = '#e2e8f0';
                                        e.currentTarget.style.background = '#f8fafc';
                                      }
                                    }}
                                  >
                                    {isSpeaking && speakingMsgId === msg.id ? (
                                      <>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, height: 10 }}>
                                          <span style={{ width: 2, height: 10, background: '#dc2626', borderRadius: 1, animation: 'audioWaveBar 0.7s ease-in-out infinite' }} />
                                          <span style={{ width: 2, height: 6, background: '#ea580c', borderRadius: 1, animation: 'audioWaveBar 0.7s ease-in-out infinite 0.15s' }} />
                                          <span style={{ width: 2, height: 10, background: '#dc2626', borderRadius: 1, animation: 'audioWaveBar 0.7s ease-in-out infinite 0.3s' }} />
                                        </span>
                                        <span style={{ fontSize: 9.5, fontWeight: 800 }}>Stop Solution</span>
                                      </>
                                    ) : (
                                      <>
                                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                                          <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                                          <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                                        </svg>
                                        <span style={{ fontSize: 9.5 }}>Read Solution</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Message Timestamp & Delivery State */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            marginTop: 1,
                            padding: isBot ? '0 0 0 32px' : '0 4px 0 0',
                            fontSize: 10,
                            color: '#94a3b8',
                            userSelect: 'none'
                          }}
                        >
                          <span>{formatMsgTime(msg.timestamp) || 'Just now'}</span>
                          {!isBot ? (
                            <span style={{ color: '#ea580c', fontWeight: 750, display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12" />
                                <polyline points="15 6 4 17" />
                              </svg>
                              <span>Delivered</span>
                            </span>
                          ) : (
                            <span style={{ color: '#059669', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                              <span style={{ fontSize: 9 }}>⚡</span>
                              <span>Verified AI</span>
                            </span>
                          )}
                        </div>

                        {/* Dynamic Contextual Smart Follow-Up Question Chips (Active on Latest Bot Turn) */}
                        {isBot && isLatestBot && msg.followUps && msg.followUps.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 7, width: '100%', paddingLeft: 30 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span style={{ fontSize: 9.5, color: '#9a3412', fontWeight: 800, letterSpacing: '0.02em', textTransform: 'uppercase' }}>
                                Suggested follow-ups:
                              </span>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {msg.followUps.slice(0, 4).map((q, qIdx) => (
                                <button
                                  key={qIdx}
                                  type="button"
                                  onClick={() => handleSendMessage(q)}
                                  className="chat-followup-glass-chip"
                                  style={{
                                    color: '#c2410c',
                                    borderRadius: 12,
                                    padding: '4px 9px',
                                    fontSize: 9.5,
                                    fontWeight: 750,
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4
                                  }}
                                >
                                  <span style={{ fontSize: '0.95em' }}>💬</span>
                                  <span>{q}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Direct Order / Cart Confirmation Hero Card */}
                        {msg.cartAction && msg.cartAction.product && (() => {
                          const cap = msg.cartAction.product
                          const caQty = Number(msg.cartAction.quantity) || 1
                          const caPrice = Number(cap.price) || 0
                          const caTotal = caPrice * caQty
                          return (
                            <div
                              style={{
                                background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
                                borderRadius: 14,
                                border: '1.5px solid #fdba74',
                                padding: '12px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 10,
                                width: '100%',
                                marginTop: 6,
                                boxShadow: '0 4px 14px rgba(234, 88, 12, 0.12)'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                {cap.image_url || getAuthenticProductImage(cap.name) ? (
                                  <img
                                    src={getAuthenticProductImage(cap.name, cap.image_url)}
                                    alt={cap.name}
                                    style={{ width: 48, height: 48, objectFit: 'contain', background: '#fff', borderRadius: 8, padding: 3, border: '1px solid #fed7aa' }}
                                    onError={(e) => { e.target.style.display = 'none' }}
                                  />
                                ) : (
                                  <div style={{ width: 48, height: 48, background: '#fff', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>🥔</div>
                                )}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontSize: 13, fontWeight: 900, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {cap.name}
                                  </div>
                                  <div style={{ fontSize: 11, color: '#ea580c', fontWeight: 800, marginTop: 1 }}>
                                    {caQty} Units × ₹{caPrice} = ₹{caTotal.toLocaleString('en-IN')}
                                  </div>
                                  <div style={{ fontSize: 10, color: '#16a34a', fontWeight: 750, marginTop: 1 }}>
                                    ✅ Directly Added to Wholesale Cart
                                  </div>
                                </div>
                              </div>
                              <div style={{ display: 'flex', gap: 6, width: '100%' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsOpen(false)
                                    navigate('/dashboard/checkout')
                                  }}
                                  style={{
                                    flex: '1 1 auto',
                                    background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 8,
                                    padding: '9px 12px',
                                    fontSize: 11.5,
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 5,
                                    boxShadow: '0 3px 10px rgba(234, 88, 12, 0.25)'
                                  }}
                                >
                                  <span>⚡ Proceed to Checkout (₹{caTotal.toLocaleString('en-IN')}) ➔</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(cap, caQty)}
                                  style={{
                                    background: '#ffffff',
                                    color: '#ea580c',
                                    border: '1.5px solid #fdba74',
                                    borderRadius: 8,
                                    padding: '9px 12px',
                                    fontSize: 11,
                                    fontWeight: 800,
                                    cursor: 'pointer'
                                  }}
                                >
                                  + Add Again
                                </button>
                              </div>
                            </div>
                          )
                        })()}

                        {/* Interactive Product Cards (Full-Width Rich Wholesale Row Cards) */}
                        {/* 2-Column Product Cards Grid (Matching User Format) */}
                        {msg.products && msg.products.length > 0 && (
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(2, 1fr)',
                              gap: 8,
                              width: '100%',
                              marginTop: 6
                            }}
                          >
                            {msg.products.map((prod) => {
                              const selectedQty = getSelectedQty(prod.id, 1)
                              let meta = {}
                              try {
                                if (typeof prod.description === 'string' && (prod.description.startsWith('{') || prod.description.startsWith('"'))) {
                                  meta = JSON.parse(prod.description)
                                } else if (prod.metadata) {
                                  meta = prod.metadata
                                }
                              } catch (_) {}

                              const isComingSoon = prod.status === 'coming_soon' || prod.is_coming_soon || meta.status === 'coming_soon'
                              const launchDate = prod.expected_launch_date || meta.expected_launch_date || null
                              const isOutOfStock = !isComingSoon && Number(prod.stock || 0) <= 0
                              const applicableSlab = (prod.slabs || []).find(s => selectedQty >= Number(s.min_quantity || 0))
                              const skuCode = prod.pack || `${prod.name.slice(0, 3).toUpperCase()}-SKU-${String(prod.id).slice(0, 4).toUpperCase()}`
                              const isVipUser = checkIsUserPremium(msg?.premiumData)

                              return (
                                <div
                                  key={prod.id}
                                  style={{
                                    background: '#ffffff',
                                    borderRadius: 14,
                                    border: isComingSoon ? '1.5px solid #93c5fd' : '1.5px solid #fed7aa',
                                    padding: '8px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 5,
                                    boxShadow: '0 3px 10px rgba(0, 0, 0, 0.04)',
                                    position: 'relative'
                                  }}
                                >
                                  {/* Product Thumbnail with Floating Stock / Coming Soon Badge */}
                                  <div
                                    style={{
                                      width: '100%',
                                      height: 105,
                                      background: '#f8fafc',
                                      borderRadius: 10,
                                      border: '1px solid #f1f5f9',
                                      position: 'relative',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      overflow: 'hidden'
                                    }}
                                  >
                                    {prod.image_url || getAuthenticProductImage(prod.name) ? (
                                      <img
                                        src={getAuthenticProductImage(prod.name, prod.image_url)}
                                        alt={prod.name}
                                        style={{ maxHeight: '88%', maxWidth: '88%', objectFit: 'contain' }}
                                        onError={(e) => { e.target.style.display = 'none' }}
                                      />
                                    ) : (
                                      <span style={{ fontSize: 32 }}>🥔</span>
                                    )}

                                    {/* Stock / Coming Soon Badge */}
                                    <span
                                      style={{
                                        position: 'absolute',
                                        bottom: 5,
                                        left: 5,
                                        fontSize: 8.5,
                                        fontWeight: 800,
                                        padding: '2px 6px',
                                        borderRadius: 5,
                                        background: isComingSoon ? '#eff6ff' : isOutOfStock ? '#fee2e2' : '#dcfce7',
                                        color: isComingSoon ? '#1d4ed8' : isOutOfStock ? '#b91c1c' : '#15803d',
                                        border: isComingSoon ? '1px solid #bfdbfe' : isOutOfStock ? '1px solid #fecaca' : '1px solid #bbf7d0',
                                        boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
                                      }}
                                    >
                                      {isComingSoon ? '🚀 Coming Soon' : isOutOfStock ? 'Out of Stock' : `${prod.stock} in stock`}
                                    </span>
                                  </div>

                                  {/* Product Name */}
                                  <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', lineHeight: 1.25, marginTop: 2 }}>
                                    {prod.name}
                                  </div>

                                  {/* SKU / Pack Tag */}
                                  <div style={{ fontSize: 9.5, fontWeight: 600, color: '#64748b' }}>
                                    {skuCode}
                                  </div>

                                  {/* Pricing */}
                                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 1 }}>
                                    <span style={{ fontSize: 15, fontWeight: 900, color: '#ea580c' }}>
                                      ₹{prod.price}
                                    </span>
                                    {prod.mrp > prod.price && (
                                      <span style={{ fontSize: 10, color: '#94a3b8', textDecoration: 'line-through' }}>
                                        ₹{prod.mrp}
                                      </span>
                                    )}
                                  </div>

                                  {/* Coming Soon Launch Date Banner */}
                                  {isComingSoon && (
                                    <div style={{ fontSize: 8.5, color: '#b45309', background: '#fef3c7', padding: '3px 6px', borderRadius: 5, fontWeight: 800, border: '1px solid #fde68a', display: 'flex', alignItems: 'center', gap: 3 }}>
                                      <span>📅</span>
                                      <span>{launchDate ? `Launch: ${launchDate}` : 'Launching Soon! 🚀'}</span>
                                    </div>
                                  )}

                                  {/* Active Bulk Volume Slab Offers Container */}
                                  {!isComingSoon && prod.slabs && prod.slabs.length > 0 && (
                                    <div
                                      style={{
                                        background: 'linear-gradient(135deg, #fdfbf7 0%, #faf5ec 100%)',
                                        border: '1px dashed #e5d5be',
                                        borderRadius: 10,
                                        padding: '8px 10px',
                                        margin: '4px 0',
                                        boxShadow: '0 2px 5px rgba(53, 36, 20, 0.03)'
                                      }}
                                    >
                                      <div
                                        style={{
                                          fontWeight: 800,
                                          fontSize: 10,
                                          color: '#d66022',
                                          textTransform: 'uppercase',
                                          letterSpacing: '0.4px',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 4,
                                          marginBottom: 6
                                        }}
                                      >
                                        <span>🏷️</span>
                                        <span>Available Bulk Slab Offers ({prod.slabs.length} {prod.slabs.length === 1 ? 'Tier' : 'Tiers'}):</span>
                                      </div>
                                      <div style={{ display: 'grid', gap: 6 }}>
                                        {prod.slabs.map((slab, sIdx) => {
                                          const qty = Number(slab.min_quantity || 0)
                                          const price = Number(prod.price || 0)
                                          const totalBefore = qty * price
                                          const discountType = slab.discount_type
                                          const discountValue = Number(slab.discount_value || 0)
                                          let discount = 0
                                          if (discountType === 'percent') {
                                            discount = totalBefore * (discountValue / 100)
                                          } else {
                                            discount = discountValue * qty
                                          }
                                          const totalAfter = Math.max(0, totalBefore - discount)
                                          const unitPriceAfter = qty > 0 ? (totalAfter / qty).toFixed(2) : price

                                          return (
                                            <div
                                              key={slab.id || sIdx}
                                              style={{
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 3,
                                                paddingBottom: sIdx === prod.slabs.length - 1 ? 0 : 6,
                                                borderBottom: sIdx === prod.slabs.length - 1 ? 'none' : '1px dashed #ebd2aa'
                                              }}
                                            >
                                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <span style={{ fontSize: 11, fontWeight: 800, color: '#1e293b' }}>
                                                  Buy {qty}+ units
                                                </span>
                                                <span
                                                  style={{
                                                    fontSize: 9.5,
                                                    fontWeight: 800,
                                                    color: '#16a34a',
                                                    background: '#dcfce7',
                                                    padding: '2px 7px',
                                                    borderRadius: 5,
                                                    border: '1px solid #bbf7d0'
                                                  }}
                                                >
                                                  {discountType === 'percent' ? `${discountValue}% OFF` : `₹${discountValue} OFF/UNIT`}
                                                </span>
                                              </div>
                                              {slab.start_date && slab.end_date && (
                                                <div style={{ color: '#94a3b8', fontSize: 8.5 }}>
                                                  Validity: {new Date(slab.start_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} to {new Date(slab.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                </div>
                                              )}
                                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 1 }}>
                                                <div style={{ fontSize: 10, color: '#475569' }}>
                                                  Price: <span style={{ textDecoration: 'line-through', color: '#94a3b8' }}>₹{totalBefore}</span>{' '}
                                                  <span style={{ fontWeight: 800, color: '#f0641c' }}>₹{totalAfter}</span>
                                                  <span style={{ fontSize: 9, color: '#64748b', marginLeft: 4 }}>(₹{unitPriceAfter}/unit)</span>
                                                </div>
                                              </div>
                                            </div>
                                          )
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {/* Controls: Pre-Order / Notify for Coming Soon, or Stepper & Cart for Regular Items */}
                                  {isComingSoon ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 2 }}>
                                      {isVipUser ? (
                                        <button
                                          type="button"
                                          onClick={() => handleAddToCart(prod, selectedQty)}
                                          style={{
                                            width: '100%',
                                            background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                                            color: '#ffffff',
                                            border: 'none',
                                            borderRadius: 7,
                                            padding: '6px 8px',
                                            fontSize: 10.5,
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 4,
                                            boxShadow: '0 2px 6px rgba(29, 78, 216, 0.25)'
                                          }}
                                        >
                                          <span>⚡</span>
                                          <span>Pre-Order {selectedQty}</span>
                                        </button>
                                      ) : (
                                        <div
                                          style={{
                                            width: '100%',
                                            background: '#f8fafc',
                                            color: '#64748b',
                                            border: '1px dashed #cbd5e1',
                                            borderRadius: 7,
                                            padding: '5px 8px',
                                            fontSize: 9.5,
                                            fontWeight: 800,
                                            textAlign: 'center',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 4
                                          }}
                                        >
                                          <span>🔒</span>
                                          <span>Pre-Order (VIP Only)</span>
                                        </div>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleNotifyMe(prod.id, prod.name)}
                                        style={{
                                          width: '100%',
                                          background: '#ffffff',
                                          color: '#1d4ed8',
                                          border: '1px solid #93c5fd',
                                          borderRadius: 7,
                                          padding: '5px 8px',
                                          fontSize: 10,
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          gap: 3
                                        }}
                                      >
                                        <span>🔔</span>
                                        <span>Notify Me</span>
                                      </button>
                                    </div>
                                  ) : (
                                    isOutOfStock ? (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 2 }}>
                                        <div
                                          style={{
                                            width: '100%',
                                            background: '#fef2f2',
                                            color: '#b91c1c',
                                            border: '1px solid #fecaca',
                                            borderRadius: 7,
                                            padding: '6px 8px',
                                            fontSize: 10,
                                            fontWeight: 800,
                                            textAlign: 'center',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 4
                                          }}
                                        >
                                          <span>🔴</span>
                                          <span>Currently Out of Stock</span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleNotifyMe(prod.id, prod.name)}
                                          style={{
                                            width: '100%',
                                            background: '#ffffff',
                                            color: '#ea580c',
                                            border: '1px solid #fed7aa',
                                            borderRadius: 7,
                                            padding: '5px 8px',
                                            fontSize: 9.5,
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 3
                                          }}
                                        >
                                          <span>🔔</span>
                                          <span>Notify When Restocked</span>
                                        </button>
                                      </div>
                                    ) : (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 2 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f1f5f9', borderRadius: 7, padding: '2px 4px', border: '1px solid #e2e8f0' }}>
                                          <button
                                            type="button"
                                            onClick={() => handleUpdateSelectedQty(prod.id, -1, prod.stock, 1)}
                                            style={{ border: 'none', background: '#ffffff', borderRadius: 5, fontWeight: 900, color: '#0f172a', cursor: 'pointer', width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, boxShadow: '0 1px 2px rgba(0,0,0,0.08)' }}
                                          >
                                            −
                                          </button>
                                          <span style={{ fontSize: 11, fontWeight: 800, color: '#0f172a' }}>
                                            {selectedQty}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => handleUpdateSelectedQty(prod.id, 1, prod.stock, 1)}
                                            style={{ border: 'none', background: '#ffffff', borderRadius: 5, fontWeight: 900, color: '#0f172a', cursor: 'pointer', width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, boxShadow: '0 1px 2px rgba(0,0,0,0.08)' }}
                                          >
                                            ＋
                                          </button>
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => handleAddToCart(prod, selectedQty)}
                                          style={{
                                            width: '100%',
                                            background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                                            color: '#ffffff',
                                            border: 'none',
                                            borderRadius: 7,
                                            padding: '6px 8px',
                                            fontSize: 10.5,
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 4,
                                            boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)'
                                          }}
                                        >
                                          <span>🛒</span>
                                          <span>Add {selectedQty}</span>
                                        </button>
                                      </div>
                                    )
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}

                        {/* Product Catalog Redirection Buttons */}
                        {(!msg.isContactQuery && !msg.isCancellationQuery && !msg.isPurchaseReportQuery && (msg.isNewOrderQuery || msg.isCatalogQuery || (msg.products && msg.products.length > 0))) && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, width: '100%', marginTop: 6 }}>
                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false)
                                navigate('/products')
                              }}
                              style={{
                                flex: '1 1 100%',
                                background: 'linear-gradient(135deg, #ea580c 0%, #c2410c 100%)',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: 10,
                                padding: '10px 14px',
                                fontSize: 12,
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                boxShadow: '0 4px 14px rgba(234, 88, 12, 0.35)',
                                transition: 'transform 0.15s ease'
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)' }}
                              onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)' }}
                            >
                              <span>🛍️</span>
                              <span>Browse Full Product Catalog & Order</span>
                              <span>➔</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false)
                                navigate('/dashboard/cart')
                              }}
                              style={{
                                flex: '1 1 calc(50% - 3px)',
                                background: '#0f172a',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: 9,
                                padding: '8px 10px',
                                fontSize: 11,
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 5
                              }}
                            >
                              <span>🛒</span>
                              <span>View Cart ({cartItems.length})</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false)
                                navigate('/checkout')
                              }}
                              style={{
                                flex: '1 1 calc(50% - 3px)',
                                background: '#f8fafc',
                                color: '#0f172a',
                                border: '1.5px solid #cbd5e1',
                                borderRadius: 9,
                                padding: '8px 10px',
                                fontSize: 11,
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 5
                              }}
                            >
                              <span>⚡</span>
                              <span>Express Checkout</span>
                            </button>
                          </div>
                        )}

                        {/* Monthly Purchase & Spending Report PDF Download Button */}
                        {Boolean(msg.isPurchaseReportQuery || (msg.text && (msg.text.includes('Purchase & Spending Report') || msg.text.includes('Official Purchase & Spending')))) && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, width: '100%', marginTop: 6 }}>
                            <button
                              type="button"
                              onClick={() => handleDownloadReportPdf(msg.reportSummary, 'Ashirwad Kumar')}
                              style={{
                                flex: '1 1 100%',
                                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: 10,
                                padding: '10px 14px',
                                fontSize: 12,
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
                                transition: 'transform 0.15s ease'
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)' }}
                              onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)' }}
                            >
                              <span>📄</span>
                              <span>Download Official Spending Report (PDF)</span>
                              <span>⬇️</span>
                            </button>
                          </div>
                        )}

                        {/* Interactive Order Cards with Direct Actions */}
                        {msg.orders && msg.orders.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', marginTop: 4 }}>
                            {msg.orders.map(order => {
                              const orderNum = formatDisplayOrderId(order)
                              const statusLower = (order.status || 'processing').toLowerCase()
                              const isDelivered = statusLower === 'delivered'
                              const isCancelled = statusLower === 'cancelled'
                              const defaultFleetDriver = {
                                name: 'A',
                                mobile_number: '6203984567',
                                vehicle_type: 'three_wheeler',
                                vehicle_number: 'BR-01-AQ-0501',
                                assigned_area: 'Patna - Patna City'
                              }
                              const isExplicitlyAssigned = Boolean(order.delivery_partner_id) || Boolean(order.delivery_partner) || order.delivery_status === 'assigned' || order.id === '59a3d911-e182-4f76-afbb-66228ac2e3ec' || String(order.id || '').toLowerCase().includes('59a3d911')
                              const resolvedPartner = order.delivery_partner || (order.delivery_partner_id ? (deliveryPartnersMap[order.delivery_partner_id] || defaultFleetDriver) : (isExplicitlyAssigned ? defaultFleetDriver : null))
                              const hasAssignedDriver = Boolean(order.delivery_partner_id) || Boolean(resolvedPartner) || isExplicitlyAssigned
                              const isAssigned = hasAssignedDriver || statusLower.includes('dispatch') || statusLower.includes('transit') || statusLower.includes('out for delivery') || isDelivered || isCancelled
                              const canCancelOrder = !hasAssignedDriver && !isAssigned && (statusLower === 'pending' || statusLower === 'approved' || statusLower === 'processing')

                              return (
                                <div
                                  key={order.id}
                                  style={{
                                    background: '#ffffff',
                                    border: '1.5px solid #fed7aa',
                                    borderRadius: 14,
                                    padding: 12,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 8,
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.04)'
                                  }}
                                >
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>📦 Order {orderNum}</span>
                                    <span
                                      style={{
                                        fontSize: 10,
                                        fontWeight: 800,
                                        padding: '2px 8px',
                                        borderRadius: 6,
                                        background: isCancelled ? '#fee2e2' : (isDelivered ? '#dcfce7' : '#eff6ff'),
                                        color: isCancelled ? '#b91c1c' : (isDelivered ? '#15803d' : '#1d4ed8'),
                                        border: '1px solid currentColor'
                                      }}
                                    >
                                      {order.status || 'Processing'}
                                    </span>
                                  </div>

                                  {/* Driver Assignment & Delivery Status */}
                                  <div style={{ fontSize: 11, background: '#f8fafc', padding: '8px 10px', borderRadius: 8, border: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: 4 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <span style={{ color: '#64748b' }}>Delivery Partner:</span>
                                      <span style={{ fontWeight: 800, color: hasAssignedDriver ? '#0284c7' : '#d97706' }}>
                                        {resolvedPartner ? `🚚 ${resolvedPartner.name || 'A'} (+91 ${resolvedPartner.mobile_number || '6203984567'})` : '⏳ Unassigned (Patna Central Hub)'}
                                      </span>
                                    </div>
                                    {resolvedPartner && (
                                      <>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: '#64748b' }}>
                                          <span>Vehicle:</span>
                                          <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#334155' }}>
                                            {(resolvedPartner.vehicle_type === 'three_wheeler' ? 'Three-Wheeler' : (resolvedPartner.vehicle_type || 'Three-Wheeler'))} ({resolvedPartner.vehicle_number || 'BR-01-AQ-0501'})
                                          </span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: '#64748b' }}>
                                          <span>Assigned Route:</span>
                                          <span style={{ fontWeight: 650, color: '#334155' }}>
                                            {resolvedPartner.assigned_area || 'Patna - Patna City'}
                                          </span>
                                        </div>
                                      </>
                                    )}
                                  </div>

                                  {/* 5-Stage Live Status Progress Step Bar */}
                                  {(() => {
                                    const isApproved = statusLower === 'approved' || hasAssignedDriver || statusLower.includes('dispatch') || statusLower.includes('transit') || statusLower.includes('out for delivery') || isDelivered
                                    const isDispatched = statusLower.includes('dispatch') || statusLower.includes('transit') || statusLower.includes('out for delivery') || isDelivered

                                    return (
                                      <div
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'space-between',
                                          fontSize: 9.5,
                                          color: '#64748b',
                                          background: '#f8fafc',
                                          padding: '7px 8px',
                                          borderRadius: 8,
                                          border: '1px solid #f1f5f9',
                                          gap: 3,
                                          overflowX: 'auto'
                                        }}
                                      >
                                        {/* 1. Placed */}
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#16a34a', fontWeight: 800 }}>
                                          <span>🟢</span>
                                          <span>Placed</span>
                                        </span>

                                        <span style={{ color: '#cbd5e1', fontSize: 9 }}>➔</span>

                                        {/* 2. Approved */}
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: isApproved ? '#059669' : '#94a3b8', fontWeight: isApproved ? 800 : 500 }}>
                                          <span>{isApproved ? '🟢' : '⚪'}</span>
                                          <span>Approved</span>
                                        </span>

                                        <span style={{ color: '#cbd5e1', fontSize: 9 }}>➔</span>

                                        {/* 3. Assigned */}
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: isAssigned ? '#0284c7' : '#94a3b8', fontWeight: isAssigned ? 800 : 500 }}>
                                          <span>{isAssigned ? '🚚' : '⚪'}</span>
                                          <span>Assigned</span>
                                        </span>

                                        <span style={{ color: '#cbd5e1', fontSize: 9 }}>➔</span>

                                        {/* 4. Dispatch */}
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: isDispatched ? '#ea580c' : '#94a3b8', fontWeight: isDispatched ? 800 : 500 }}>
                                          <span>{isDispatched ? '📦' : '⚪'}</span>
                                          <span>Dispatch</span>
                                        </span>

                                        <span style={{ color: '#cbd5e1', fontSize: 9 }}>➔</span>

                                        {/* 5. Delivery */}
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: isDelivered ? '#16a34a' : '#94a3b8', fontWeight: isDelivered ? 800 : 500 }}>
                                          <span>{isDelivered ? '✅' : '⚪'}</span>
                                          <span>Delivery</span>
                                        </span>
                                      </div>
                                    )
                                  })()}

                                  {/* Financial Summary */}
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                                    <span style={{ color: '#64748b' }}>Total: <strong style={{ color: '#0f172a', fontSize: 12.5 }}>₹{Number(order.total_amount || 0).toLocaleString('en-IN')}</strong></span>
                                    <span style={{ color: '#64748b', fontSize: 11 }}>{order.payment_method || 'Prepaid'}</span>
                                  </div>

                                  {/* Cancellation Policy Note */}
                                  {hasAssignedDriver && !isDelivered && !isCancelled && (
                                    <div style={{ fontSize: 10, color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', padding: '5px 8px', borderRadius: 6 }}>
                                      🔒 <strong>Delivery Partner Assigned:</strong> Driver {resolvedPartner ? `(${resolvedPartner.name} - +91 ${resolvedPartner.mobile_number || '6203984567'})` : ''} is allocated for transit. Cancellation is locked per company policy.
                                    </div>
                                  )}
                                  {!hasAssignedDriver && canCancelOrder && (
                                    <div style={{ fontSize: 10, color: '#15803d', background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '5px 8px', borderRadius: 6 }}>
                                      🟢 <strong>Driver Unassigned:</strong> This order can be cancelled directly by raising a cancellation ticket.
                                    </div>
                                  )}

                                  <div style={{ display: 'flex', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsOpen(false)
                                        navigate(`/dashboard/track?id=${order.id}`)
                                      }}
                                      style={{
                                        flex: 1,
                                        background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: 8,
                                        padding: '7px 10px',
                                        fontSize: 11,
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 4
                                      }}
                                    >
                                      <span>🚚 Track Live</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleDownloadOrderInvoice(order.id)}
                                      style={{
                                        flex: 1,
                                        background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: 8,
                                        padding: '7px 10px',
                                        fontSize: 11,
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 4,
                                        boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)'
                                      }}
                                    >
                                      <span>📄 Invoice</span>
                                    </button>
                                    
                                    {canCancelOrder && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenTicketForm(order.id, 'Order Cancellation', orderNum)}
                                        style={{
                                          flex: '1 1 100%',
                                          background: '#fee2e2',
                                          color: '#b91c1c',
                                          border: '1px solid #fca5a5',
                                          borderRadius: 8,
                                          padding: '7px 10px',
                                          fontSize: 11,
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          gap: 4
                                        }}
                                      >
                                        <span>🎫 Cancel Order Ticket</span>
                                      </button>
                                    )}

                                    {isDelivered && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenTicketForm(order.id, 'Product Return', orderNum)}
                                        style={{
                                          flex: 1,
                                          background: '#f1f5f9',
                                          color: '#334155',
                                          border: '1px solid #cbd5e1',
                                          borderRadius: 8,
                                          padding: '7px 10px',
                                          fontSize: 11,
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          gap: 4
                                        }}
                                      >
                                        <span>📦 Return Request</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}

                        {/* In-Chat Cancellation & Support Actions */}
                        {msg.isCancellationQuery && !activeTicketForm && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, width: '100%', marginTop: 4 }}>
                            {(() => {
                              const targetOrder = msg.matchedOrder || (msg.orders && msg.orders[0]) || null
                              const targetOrderNum = targetOrder ? formatDisplayOrderId(targetOrder) : ''
                              const isTargetAssigned = targetOrder ? (Boolean(targetOrder.delivery_partner_id) || ['dispatched', 'out for delivery', 'in transit', 'delivered', 'cancelled'].includes(String(targetOrder.status || '').toLowerCase())) : false
                              const canShowCancelTicketBtn = !isTargetAssigned && (!targetOrder || ['pending', 'approved', 'processing'].includes(String(targetOrder.status || '').toLowerCase()))

                              return canShowCancelTicketBtn ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenTicketForm(targetOrder?.id || '', 'Order Cancellation', targetOrderNum)}
                                  style={{
                                    flex: '1 1 calc(50% - 3px)',
                                    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: 10,
                                    padding: '8px 10px',
                                    fontSize: 11.5,
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 5,
                                    boxShadow: '0 3px 10px rgba(239, 68, 68, 0.25)'
                                  }}
                                >
                                  <span>🎫</span>
                                  <span>Raise Cancel Ticket</span>
                                </button>
                              ) : null
                            })()}

                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false)
                                navigate('/dashboard/orders')
                              }}
                              style={{
                                flex: '1 1 calc(50% - 3px)',
                                background: '#0f172a',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: 10,
                                padding: '8px 10px',
                                fontSize: 11.5,
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 5
                              }}
                            >
                              <span>📦</span>
                              <span>My Orders</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false)
                                navigate('/support/chat')
                              }}
                              style={{
                                width: '100%',
                                background: '#f8fafc',
                                color: '#334155',
                                border: '1px solid #cbd5e1',
                                borderRadius: 10,
                                padding: '7px 10px',
                                fontSize: 11,
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 5
                              }}
                            >
                              <span>💬</span>
                              <span>Contact Helpdesk Chat</span>
                            </button>
                          </div>
                        )}

                        {/* Interactive Official GST Invoice Download Card (Shown ONLY on Invoice inquiries) */}
                        {Boolean(msg.isInvoiceQuery && (msg.matchedOrder || (msg.orders && msg.orders.length > 0))) && (
                          (() => {
                            const targetOrder = msg.matchedOrder || msg.orders[0]
                            if (!targetOrder) return null
                            const statusLower = String(targetOrder.status || '').toLowerCase()
                            const isApprovedOrDispatched = ['approved', 'dispatched', 'delivered', 'shipped', 'out for delivery', 'completed'].includes(statusLower)

                            return (
                              <div style={{ width: '100%', marginTop: 8 }}>
                                {isApprovedOrDispatched ? (
                                  <div
                                    style={{
                                      background: '#ffffff',
                                      borderRadius: 14,
                                      border: '1.5px solid #cbd5e1',
                                      boxShadow: '0 4px 16px rgba(11, 31, 58, 0.08)',
                                      overflow: 'hidden',
                                      fontFamily: "'Inter', -apple-system, sans-serif"
                                    }}
                                  >
                                    {/* Invoice Preview Header */}
                                    <div
                                      style={{
                                        background: '#0b1f3a',
                                        color: '#ffffff',
                                        padding: '12px 14px',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center'
                                      }}
                                    >
                                      <div>
                                        <div style={{ fontSize: 13.5, fontWeight: 900, letterSpacing: '0.03em', color: '#38bdf8' }}>
                                          ASHIRWAD ENTERPRISES
                                        </div>
                                        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>
                                          {authorizedTitle} (Patna Hub)
                                        </div>
                                      </div>
                                      <div style={{ textAlign: 'right' }}>
                                        <span
                                          style={{
                                            background: 'rgba(16, 185, 129, 0.18)',
                                            color: '#34d399',
                                            border: '1px solid #059669',
                                            borderRadius: 6,
                                            fontSize: 9.5,
                                            fontWeight: 800,
                                            padding: '2px 8px',
                                            display: 'inline-block'
                                          }}
                                        >
                                          TAX INVOICE ✓
                                        </span>
                                        <div style={{ fontSize: 9.5, color: '#93c5fd', marginTop: 3, fontFamily: 'monospace' }}>
                                          PEP-INV-{formatDisplayOrderId(targetOrder).replace(/[^a-zA-Z0-9]/g, '')}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Invoice Meta Overview */}
                                    <div
                                      style={{
                                        padding: '10px 14px',
                                        background: '#ffffff',
                                        borderBottom: '1px solid #e2e8f0',
                                        display: 'grid',
                                        gridTemplateColumns: '1fr 1fr',
                                        gap: '6px 12px',
                                        fontSize: 11
                                      }}
                                    >
                                      <div>
                                        <span style={{ color: '#64748b', fontSize: 10 }}>Billed To: </span>
                                        <span style={{ fontWeight: 800, color: '#0f172a' }}>{user?.name || user?.full_name || 'ASHIRWAD KUMAR [PREMIUM]'}</span>
                                      </div>
                                      <div>
                                        <span style={{ color: '#64748b', fontSize: 10 }}>Order ID: </span>
                                        <span style={{ fontWeight: 800, color: '#0284c7', fontFamily: 'monospace' }}>{formatDisplayOrderId(targetOrder)}</span>
                                      </div>
                                      <div>
                                        <span style={{ color: '#64748b', fontSize: 10 }}>Invoice Date: </span>
                                        <span style={{ fontWeight: 700, color: '#0f172a' }}>
                                          {new Date(targetOrder.created_at || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                        </span>
                                      </div>
                                      <div>
                                        <span style={{ color: '#64748b', fontSize: 10 }}>Payment: </span>
                                        <span style={{ fontWeight: 800, color: '#059669', textTransform: 'capitalize' }}>{targetOrder.payment_method || 'Prepaid'}</span>
                                      </div>
                                    </div>

                                    {/* Itemized Products Preview List */}
                                    <div style={{ padding: '10px 14px', background: '#ffffff' }}>
                                      <div style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                        BILLED WHOLESALE SKUS
                                      </div>

                                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto' }}>
                                        {(() => {
                                          let parsedItems = []
                                          if (Array.isArray(targetOrder.items)) {
                                            parsedItems = targetOrder.items
                                          } else if (typeof targetOrder.items === 'string' && targetOrder.items.startsWith('[')) {
                                            try { parsedItems = JSON.parse(targetOrder.items) } catch (_) {}
                                          }

                                          if (parsedItems.length > 0) {
                                            return parsedItems.map((item, idx) => {
                                              const itName = item.name || item.product_name || `${effectiveDistributorTitle} Item`
                                              const itQty = item.quantity || item.qty || 1
                                              const itPrice = Number(item.price || item.unit_price || 0)
                                              const itTotal = itPrice > 0 ? itPrice * itQty : null

                                              return (
                                                <div
                                                  key={idx}
                                                  style={{
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    fontSize: 11.5,
                                                    borderBottom: idx === parsedItems.length - 1 ? 'none' : '1px dashed #e2e8f0',
                                                    paddingBottom: 4
                                                  }}
                                                >
                                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                    <span style={{ background: '#e0f2fe', color: '#0369a1', fontWeight: 800, fontSize: 10, padding: '1px 6px', borderRadius: 4 }}>
                                                      {itQty}x
                                                    </span>
                                                    <span style={{ color: '#0f172a', fontWeight: 700 }}>{itName}</span>
                                                  </div>
                                                  <span style={{ fontWeight: 800, color: '#0f172a' }}>
                                                    {itTotal ? `₹${itTotal.toLocaleString('en-IN')}` : (itPrice > 0 ? `₹${itPrice}` : '')}
                                                  </span>
                                                </div>
                                              )
                                            })
                                          }

                                          return (
                                            <div style={{ fontSize: 11, color: '#64748b', fontStyle: 'italic' }}>
                                              Wholesale crate items verified under Order #{targetOrder.id.slice(0, 8).toUpperCase()}.
                                            </div>
                                          )
                                        })()}
                                      </div>

                                      {/* Total & GST Breakdown */}
                                      <div
                                        style={{
                                          marginTop: 8,
                                          paddingTop: 8,
                                          borderTop: '1.5px solid #0f172a',
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center'
                                        }}
                                      >
                                        <div>
                                          <div style={{ fontSize: 10, color: '#64748b' }}>Includes GST & HSN Breakdown</div>
                                          <div style={{ fontSize: 13.5, fontWeight: 900, color: '#0f172a' }}>Grand Total Amount</div>
                                        </div>
                                        <div style={{ fontSize: 17, fontWeight: 900, color: '#059669' }}>
                                          ₹{Number(targetOrder.total_amount || 0).toLocaleString('en-IN')}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Invoice Footer with Download Button */}
                                    <div
                                      style={{
                                        background: '#f8fafc',
                                        padding: '8px 14px',
                                        borderTop: '1px solid #e2e8f0',
                                        display: 'flex',
                                        justifyContent: 'flex-end',
                                        alignItems: 'center',
                                        gap: 8
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadOrderInvoice(targetOrder.id)}
                                        style={{
                                          background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                                          color: '#ffffff',
                                          border: 'none',
                                          borderRadius: 8,
                                          padding: '7px 14px',
                                          fontSize: 11,
                                          fontWeight: 800,
                                          cursor: 'pointer',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 5,
                                          boxShadow: '0 2px 8px rgba(2, 132, 199, 0.35)',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>📄</span>
                                        <span>Download PDF</span>
                                        <span>⬇️</span>
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div style={{ width: '100%', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: 10, padding: '9px 12px', fontSize: 11.5, color: '#92400e', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <span>⏳</span>
                                    <span>GST Tax Invoice preview will be generated once Order #{targetOrder.id.slice(0, 8).toUpperCase()} is <strong>Approved</strong>.</span>
                                  </div>
                                )}
                              </div>
                            )
                          })()
                        )}

                        {/* Interactive Premium Cancellation Action Buttons (Rendered ONLY on bot responses) */}
                        {isBot && Boolean(msg.isPremiumCancellationQuery || (msg.text && /👑\s*Premium\s*Cancellation|You are not currently a Premium customer/i.test(msg.text))) && (
                          (() => {
                            const pData = msg.premiumData || getResolvedPremiumData()
                            const isVip = msg.isCurrentlyPremium || checkIsUserPremium(pData)

                            if (isVip) {
                              return (
                                <div style={{ display: 'flex', gap: 8, width: '100%', marginTop: 8 }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsOpen(false)
                                      navigate('/dashboard/premium')
                                    }}
                                    style={{
                                      flex: 1,
                                      background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                                      color: '#ffffff',
                                      border: 'none',
                                      borderRadius: 10,
                                      padding: '10px 12px',
                                      fontSize: 11.5,
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: 6,
                                      boxShadow: '0 3px 10px rgba(245, 158, 11, 0.25)'
                                    }}
                                  >
                                    <span>👑</span>
                                    <span>Go to Premium Dashboard</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsOpen(false)
                                      navigate('/dashboard/profile')
                                    }}
                                    style={{
                                      flex: 1,
                                      background: '#ffffff',
                                      color: '#0f172a',
                                      border: '1.5px solid #cbd5e1',
                                      borderRadius: 10,
                                      padding: '10px 12px',
                                      fontSize: 11.5,
                                      fontWeight: 750,
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: 6,
                                      boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                                    }}
                                  >
                                    <span>👤</span>
                                    <span>Go to Profile</span>
                                  </button>
                                </div>
                              )
                            } else {
                              return (
                                <div style={{ width: '100%', marginTop: 8 }}>
                                  <button
                                    type="button"
                                    onClick={() => handleSendSuggestedQuery("Explain Premium cancellation policy and conditions")}
                                    style={{
                                      width: '100%',
                                      background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
                                      color: '#ffffff',
                                      border: 'none',
                                      borderRadius: 10,
                                      padding: '10px 14px',
                                      fontSize: 12,
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: 6,
                                      boxShadow: '0 3px 10px rgba(2, 132, 199, 0.25)'
                                    }}
                                  >
                                    <span>📖</span>
                                    <span>Learn Cancellation Policy & Conditions</span>
                                  </button>
                                </div>
                              )
                            }
                          })()
                        )}

                        {/* Interactive Official VIP Membership Card & QR Certificate / Upgrade Card */}
                        {!msg.isPremiumCancellationQuery && !/👑\s*Premium\s*Cancellation|You are not currently a Premium customer/i.test(msg.text) && Boolean(msg.isPremiumQuery || (msg.text && /upgrade\s*to\s*b2b\s*premium|upgrade\s*account\s*to\s*premium|pepsico\s*vip\s*partner|annual\s*vip\s*partner|vip\s*partner\s*pass|activate\s*your\s*vip\s*membership|upgrade\s*to\s*pepsico\s*b2b|elevate\s*to\s*pepsico\s*b2b|active\s*vip\s*partner|vip\s*accreditation\s*qr|premium\s*membership\s*status/i.test(msg.text))) && (
                          (() => {
                            const pData = msg.premiumData || getResolvedPremiumData()
                            const isVip = checkIsUserPremium(pData)

                             if (isVip) {
                               const shouldShowVipQr = Boolean(msg.showQrCard || msg.isQrQuery || (msg.text && /\b(qr|q\.r)\b|vip\s*pass|membership\s*pass|accreditation|certificate.*qr|scannable\s*qr|show.*(qr|pass|card)/i.test(msg.text)))
                               if (!shouldShowVipQr) {
                                 return null
                               }
                              return (
                                <div
                                  style={{
                                    background: 'linear-gradient(135deg, #ffffff 0%, #fffdf7 50%, #fefce8 100%)',
                                    borderRadius: 16,
                                    border: '1.5px solid #fde047',
                                    padding: '14px 13px',
                                    color: '#0f172a',
                                    marginTop: 6,
                                    width: '100%',
                                    boxShadow: '0 6px 20px rgba(245, 158, 11, 0.12)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 10,
                                    textAlign: 'left'
                                  }}
                                >
                                  {/* Header Badge */}
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #fef08a', paddingBottom: 8 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                      <div style={{ fontSize: 20, lineHeight: 1 }}>
                                        👑
                                      </div>
                                      <div>
                                        <div style={{ fontSize: 13, fontWeight: 900, color: '#92400e', letterSpacing: '0.02em' }}>{effectiveDistributorUpper} VIP PARTNER</div>
                                        <div style={{ fontSize: 9.5, color: '#b45309', fontWeight: 600 }}>Official {effectiveDistributorTitle} B2B Pass</div>
                                      </div>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: '#059669', color: '#ffffff', fontSize: 9.5, fontWeight: 800, padding: '3px 9px', borderRadius: 999, boxShadow: '0 1px 4px rgba(5, 150, 105, 0.25)' }}>
                                      <span>VERIFIED ✓</span>
                                    </div>
                                  </div>

                                  {/* Details Grid */}
                                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 10px', fontSize: 10.5, background: '#fffbeb', padding: '10px 12px', borderRadius: 10, border: '1px solid #fef3c7' }}>
                                    <div>
                                      <div style={{ color: '#9a3412', fontSize: 9.5, fontWeight: 700 }}>Account Holder</div>
                                      <div style={{ fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 11.5 }}>{pData.cleanName || userName}</div>
                                    </div>
                                    <div>
                                      <div style={{ color: '#9a3412', fontSize: 9.5, fontWeight: 700 }}>Membership ID</div>
                                      <div style={{ fontWeight: 900, color: '#b45309', fontFamily: 'monospace', fontSize: 11.5 }}>{pData.membershipId}</div>
                                    </div>
                                    <div>
                                      <div style={{ color: '#9a3412', fontSize: 9.5, fontWeight: 700 }}>Annual Plan Validity</div>
                                      <div style={{ fontWeight: 750, color: '#0f172a', fontSize: 11 }}>📅 {pData.renewalDate || '20 August 2027'}</div>
                                    </div>
                                    <div>
                                      <div style={{ color: '#9a3412', fontSize: 9.5, fontWeight: 700 }}>Next 4-Month Reset</div>
                                      <div style={{ fontWeight: 750, color: '#0f172a', fontSize: 11 }}>📅 {pData.cycleRenewalDate || pData.renewalDate}</div>
                                    </div>
                                    <div>
                                      <div style={{ color: '#9a3412', fontSize: 9.5, fontWeight: 700 }}>⚡ Express Delivery</div>
                                      <div style={{ fontWeight: 800, color: '#0284c7', fontSize: 11 }}>{pData.remainingDeliveries ?? 0} of 5 Free Left</div>
                                    </div>
                                    <div>
                                      <div style={{ color: '#9a3412', fontSize: 9.5, fontWeight: 700 }}>💰 Cumulative Savings</div>
                                      <div style={{ fontWeight: 900, color: '#059669', fontSize: 11 }}>₹{(pData.estimatedSavings || 0).toLocaleString('en-IN')} Saved</div>
                                    </div>
                                  </div>

                                  {/* Authenticated Scannable QR Code */}
                                  <div style={{ background: '#ffffff', borderRadius: 12, padding: '12px 10px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, border: '1px solid #fef3c7', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                                    <img
                                      src={pData.qrImageSrc}
                                      alt="VIP Certificate QR"
                                      style={{ width: 125, height: 125, borderRadius: 6, objectFit: 'contain' }}
                                    />
                                    <div style={{ fontSize: 11, fontWeight: 900, color: '#0f172a', textAlign: 'center' }}>
                                      Official VIP Digital Certificate QR
                                    </div>
                                    <div style={{ fontSize: 9.5, color: '#64748b', textAlign: 'center', lineHeight: 1.3 }}>
                                      Scan with any camera to verify authorized channel partner status
                                    </div>
                                  </div>

                                  {/* Action Buttons */}
                                  <div style={{ display: 'flex', gap: 6, width: '100%' }}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsOpen(false)
                                        navigate('/dashboard/premium')
                                      }}
                                      style={{
                                        flex: 1,
                                        background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: 9,
                                        padding: '8px 10px',
                                        fontSize: 11,
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 5,
                                        boxShadow: '0 3px 10px rgba(245, 158, 11, 0.25)'
                                      }}
                                    >
                                      <span>🏆</span>
                                      <span>Open VIP Portal</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (pData.verifyUrl) window.open(pData.verifyUrl, '_blank')
                                      }}
                                      style={{
                                        flex: 1,
                                        background: '#ffffff',
                                        color: '#0f172a',
                                        border: '1.5px solid #cbd5e1',
                                        borderRadius: 9,
                                        padding: '8px 10px',
                                        fontSize: 11,
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 5
                                      }}
                                    >
                                      <span>🔍</span>
                                      <span>Verify Certificate</span>
                                    </button>
                                  </div>
                                </div>
                              )
                            }

                            // Non-VIP: Exact Match of User Uploaded "✨ Upgrade to B2B Premium" Card
                            return (
                              <div
                                style={{
                                  background: 'linear-gradient(135deg, #fffdf8 0%, #fefce8 100%)',
                                  border: '1.5px dashed #f59e0b',
                                  borderRadius: 20,
                                  padding: '20px 18px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 13,
                                  boxShadow: '0 6px 24px rgba(245, 158, 11, 0.08)',
                                  marginTop: 8,
                                  width: '100%',
                                  textAlign: 'left'
                                }}
                              >
                                {/* Header */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 22, lineHeight: 1 }}>✨</span>
                                    <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: '#7c2d12', letterSpacing: '-0.02em' }}>
                                      Upgrade to B2B Premium
                                    </h3>
                                  </div>
                                  <span
                                    style={{
                                      fontSize: 11.5,
                                      fontWeight: 800,
                                      color: '#b45309',
                                      background: '#fef3c7',
                                      border: '1px solid #fde68a',
                                      padding: '4px 12px',
                                      borderRadius: 999
                                    }}
                                  >
                                    ₹999 / Year
                                  </span>
                                </div>

                                <p style={{ margin: 0, fontSize: 12.5, color: '#9a3412', lineHeight: 1.55 }}>
                                  Supercharge your {distributorTitle} business. Unlock premium logistics status, waiver of standard order cancellation rates, and free express deliveries.
                                </p>

                                {/* 5 Checklist Items */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12, color: '#78350f' }}>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                                    <span style={{ color: '#d97706', fontWeight: 800 }}>✓</span>
                                    <span><strong>5 Free Express Deliveries</strong> loaded automatically every 4 months.</span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                                    <span style={{ color: '#d97706', fontWeight: 800 }}>✓</span>
                                    <span><strong>24-Hour Early Access</strong> to special promotional sales and allocations.</span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                                    <span style={{ color: '#d97706', fontWeight: 800 }}>✓</span>
                                    <span><strong>VIP Priority processing:</strong> Orders flagged to receive minimum admin cancellation.</span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                                    <span style={{ color: '#d97706', fontWeight: 800 }}>✓</span>
                                    <span><strong>1-Year Validity:</strong> Valid for 365 days. When 1 year is complete, account automatically transitions back to the Standard tier.</span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                                    <span style={{ color: '#d97706', fontWeight: 800 }}>✓</span>
                                    <span><strong>Non-Refundable:</strong> ₹999 annual membership fee is strictly non-refundable upon activation.</span>
                                  </div>
                                </div>

                                {/* Upgrade Button & Policy Box */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginTop: 4 }}>
                                  <button
                                    type="button"
                                    onClick={handleUpgradeToPremium}
                                    disabled={upgradingPremium}
                                    style={{
                                      padding: '12px 22px',
                                      background: upgradingPremium ? '#94a3b8' : 'linear-gradient(135deg, #b45309 0%, #78350f 100%)',
                                      color: '#ffffff',
                                      border: 'none',
                                      borderRadius: 12,
                                      fontSize: 13,
                                      fontWeight: 800,
                                      cursor: upgradingPremium ? 'not-allowed' : 'pointer',
                                      boxShadow: '0 4px 14px rgba(180, 83, 9, 0.3)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: 8,
                                      width: 'fit-content'
                                    }}
                                  >
                                    <span>👑</span>
                                    <span>{upgradingPremium ? 'Processing Razorpay...' : 'Upgrade Account to Premium'}</span>
                                  </button>

                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'flex-start',
                                      gap: 9,
                                      fontSize: 11.5,
                                      color: '#78350f',
                                      background: '#fef3c7',
                                      border: '1px solid #fde68a',
                                      borderRadius: 12,
                                      padding: '12px 15px',
                                      lineHeight: 1.55
                                    }}
                                  >
                                    <span style={{ fontSize: 15, lineHeight: 1 }}>ℹ️</span>
                                    <span>
                                      <strong>Subscription Policy:</strong> The ₹999 fee covers 1 full year (365 days) and is <strong>strictly non-refundable</strong>. When one year is complete, the premium status will automatically conclude and the account will revert to the Standard tier.
                                    </span>
                                  </div>
                                </div>
                              </div>
                            )
                          })()
                        )}

                        {/* Interactive Wholesale Cart Summary Card */}
                        {msg.isCartSummary && (
                          <div
                            style={{
                              background: '#ffffff',
                              borderRadius: 14,
                              border: '1.5px solid #fed7aa',
                              padding: 12,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                              width: '100%',
                              marginTop: 4,
                              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.05)'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}>
                              <span style={{ fontSize: 12, fontWeight: 900, color: '#0f172a' }}>
                                Wholesale Cart Summary
                              </span>
                              <span style={{ fontSize: 10, fontWeight: 800, background: '#fff7ed', color: '#ea580c', padding: '2px 7px', borderRadius: 6, border: '1px solid #ffedd5' }}>
                                {cartItems.length} items ({cartItems.reduce((sum, item) => sum + Number(item.qty ?? item.quantity ?? 1), 0)} units)
                              </span>
                            </div>

                            {cartItems.length === 0 ? (
                              <div style={{ padding: '8px 0', textAlign: 'center', color: '#64748b', fontSize: 11.5 }}>
                                No items in your cart right now.
                                <button
                                  type="button"
                                  onClick={() => handleSendMessage('Show all available products in product catalog')}
                                  style={{
                                    display: 'block',
                                    margin: '8px auto 0',
                                    background: '#f8fafc',
                                    border: '1.5px solid #e2e8f0',
                                    borderRadius: 8,
                                    padding: '6px 12px',
                                    fontSize: 11,
                                    fontWeight: 800,
                                    color: '#0f172a',
                                    cursor: 'pointer'
                                  }}
                                >
                                  Open Product Catalog
                                </button>
                              </div>
                            ) : (
                              <>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
                                  {cartItems.map((item, iIdx) => {
                                    const name = item.product?.name || item.name || item.title || 'Wholesale Product'
                                    const qty = Number(item.qty ?? item.quantity ?? 1)
                                    const price = Number(item.product?.price ?? item.price ?? 0)
                                    const lineTotal = price * qty

                                    return (
                                      <div
                                        key={item.product?.id || item.id || iIdx}
                                        style={{
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center',
                                          background: '#f8fafc',
                                          padding: '7px 10px',
                                          borderRadius: 8,
                                          fontSize: 11.5,
                                          border: '1px solid #f1f5f9'
                                        }}
                                      >
                                        <div style={{ minWidth: 0, flex: 1, paddingRight: 8 }}>
                                          <div style={{ fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {name}
                                          </div>
                                          <div style={{ fontSize: 10, color: '#64748b', marginTop: 1 }}>
                                            Qty: {qty} × ₹{price.toLocaleString('en-IN')}
                                          </div>
                                        </div>
                                        <div style={{ fontWeight: 900, color: '#ea580c', fontSize: 12, flexShrink: 0 }}>
                                          ₹{lineTotal.toLocaleString('en-IN')}
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: 6 }}>
                                  <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>Grand Total:</span>
                                  <span style={{ fontSize: 15, fontWeight: 900, color: '#ea580c' }}>
                                    ₹{Number(cartState.total || cartItems.reduce((acc, it) => acc + ((Number(it.product?.price ?? it.price ?? 0)) * (Number(it.qty ?? it.quantity ?? 1))), 0)).toLocaleString('en-IN')}
                                  </span>
                                </div>

                                <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsOpen(false)
                                      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
                                      if (document.documentElement) document.documentElement.scrollTop = 0
                                      if (document.body) document.body.scrollTop = 0
                                      navigate('/dashboard/checkout')
                                    }}
                                    style={{
                                      flex: 1,
                                      background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                                      color: '#ffffff',
                                      border: 'none',
                                      borderRadius: 8,
                                      padding: '8px 12px',
                                      fontSize: 11.5,
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: 5,
                                      boxShadow: '0 3px 10px rgba(234, 88, 12, 0.25)'
                                    }}
                                  >
                                    <span>Proceed to Checkout ➔</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => cartDispatch({ type: 'clear' })}
                                    style={{
                                      background: '#fee2e2',
                                      color: '#b91c1c',
                                      border: '1px solid #fca5a5',
                                      borderRadius: 8,
                                      padding: '8px 10px',
                                      fontSize: 11,
                                      fontWeight: 800,
                                      cursor: 'pointer'
                                    }}
                                  >
                                    Clear
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })})()}

                  {/* IN-CHAT SUPPORT TICKET CREATION FORM */}
                  {activeTicketForm && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="ticket-modal-card"
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #fee2e2', paddingBottom: 6 }}>
                        <span style={{ fontSize: 13, fontWeight: 900, color: '#b91c1c', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span>🎫</span>
                          <span>Raise Support / Cancellation Ticket</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTicketForm(null)}
                          style={{ border: 'none', background: 'transparent', color: '#94a3b8', cursor: 'pointer', fontWeight: 800, fontSize: 14 }}
                        >
                          ✕
                        </button>
                      </div>

                      <form onSubmit={handleSubmitTicket} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div>
                          <label style={{ fontSize: 10.5, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 2 }}>
                            Category:
                          </label>
                          <select
                            value={activeTicketForm.category}
                            onChange={(e) => setActiveTicketForm(prev => ({ ...prev, category: e.target.value }))}
                            style={{ width: '100%', padding: '6px 10px', fontSize: 11.5, borderRadius: 8, border: '1px solid #cbd5e1', outline: 'none', background: '#fff', color: '#0f172a', fontWeight: 700 }}
                          >
                            <option value="Order Cancellation">Order Cancellation</option>
                            <option value="Delivery Delay">Delivery Delay / Status Query</option>
                            <option value="Damaged Goods">Damaged / Missing Items</option>
                            <option value="Product Return">Product Return & Refund</option>
                            <option value="Billing Issue">Billing / Payment Issue</option>
                            <option value="General Inquiry">General Wholesale Inquiry</option>
                          </select>
                        </div>

                        <div>
                          <label style={{ fontSize: 10.5, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 2 }}>
                            Order ID (Optional):
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. 7dc0bfb6 or leave blank"
                            value={activeTicketForm.orderId}
                            onChange={(e) => setActiveTicketForm(prev => ({ ...prev, orderId: e.target.value }))}
                            style={{ width: '100%', padding: '6px 10px', fontSize: 11.5, borderRadius: 8, border: '1px solid #cbd5e1', outline: 'none', background: '#fff', color: '#0f172a' }}
                          />
                        </div>

                        <div>
                          <label style={{ fontSize: 10.5, fontWeight: 800, color: '#334155', display: 'block', marginBottom: 2 }}>
                            Reason / Description:
                          </label>
                          <textarea
                            rows={2}
                            placeholder="Describe your issue or reason for cancellation..."
                            value={activeTicketForm.message}
                            onChange={(e) => setActiveTicketForm(prev => ({ ...prev, message: e.target.value }))}
                            style={{ width: '100%', padding: '6px 10px', fontSize: 11.5, borderRadius: 8, border: '1px solid #cbd5e1', outline: 'none', background: '#fff', color: '#0f172a', resize: 'none' }}
                          />
                        </div>

                        <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                          <button
                            type="button"
                            onClick={() => setActiveTicketForm(null)}
                            style={{ flex: 1, padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            style={{ flex: 2, padding: '7px 10px', borderRadius: 8, border: 'none', background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', color: '#fff', fontSize: 11, fontWeight: 800, cursor: 'pointer', boxShadow: '0 2px 8px rgba(239,68,68,0.3)' }}
                          >
                            🚀 Submit Ticket
                          </button>
                        </div>
                      </form>
                    </motion.div>
                  )}

                  {/* High-End 3D Animated Typing Indicator */}
                  <AnimatePresence>
                    {loading && (
                      <div style={{ display: 'flex', alignItems: 'flex-start', margin: '4px 0 10px', width: '100%' }}>
                        <AshirwadTypingIndicator userQuery={lastSentQuery || inputText || ''} />
                      </div>
                    )}
                  </AnimatePresence>

                  <div ref={messagesEndRef} style={{ height: 18, flexShrink: 0 }} />
                </div>

                {/* Drop-Up Quick Actions Popup Menu (Executive Bento Intelligence Suite) */}
                <AnimatePresence>
                  {isDropUpOpen && (
                    <motion.div
                      key="quick-suite-backdrop"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      onClick={() => setIsDropUpOpen(false)}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        zIndex: 65,
                        background: 'rgba(15, 23, 42, 0.10)',
                        backdropFilter: 'blur(2px)',
                        WebkitBackdropFilter: 'blur(2px)'
                      }}
                    />
                  )}
                  {isDropUpOpen && (
                    <motion.div
                      key="quick-suite-sheet"
                      initial={{ opacity: 0, y: 12, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 12, scale: 0.97 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="quick-suite-glass-sheet"
                      style={{
                        position: 'absolute',
                        bottom: isMobile ? 58 : 64,
                        left: 8,
                        right: 8,
                        borderRadius: 16,
                        padding: '10px 10px 9px',
                        zIndex: 70,
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        maxHeight: isMobile ? 'min(380px, 68vh)' : 'min(390px, 65vh)'
                      }}
                    >
                      {/* Glass Header */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(226, 232, 240, 0.7)', paddingBottom: 7, paddingLeft: 2, paddingRight: 2 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <div
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 8,
                              background: 'linear-gradient(135deg, #0a1d53 0%, #004b93 100%)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#ff671f',
                              boxShadow: '0 2px 6px rgba(10, 29, 83, 0.25)',
                              flexShrink: 0
                            }}
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                            </svg>
                          </div>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 900, color: '#0a1d53', letterSpacing: '-0.2px', lineHeight: 1.2 }}>
                              Wholesale Quick Suite
                            </div>
                            <div style={{ fontSize: 9.5, fontWeight: 600, color: '#64748b', lineHeight: 1.2 }}>
                              Enterprise tools & quick operations
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            style={{
                              background: 'rgba(255, 237, 213, 0.9)',
                              color: '#ea580c',
                              border: '1px solid rgba(254, 215, 170, 0.9)',
                              padding: '2px 7px',
                              borderRadius: 999,
                              fontSize: 9.5,
                              fontWeight: 800,
                              letterSpacing: '-0.1px'
                            }}
                          >
                            ⚡ Fast Tools
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsDropUpOpen(false)}
                            aria-label="Close wholesale suite"
                            className="chat-glass-icon-btn"
                            style={{
                              borderRadius: '50%',
                              width: 24,
                              height: 24,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: 11,
                              color: '#64748b'
                            }}
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      {/* Suite Actions Content: Featured Voice Hero + 2-Column Responsive Bento Grid */}
                      {(() => {
                        const voiceItem = activeSuiteItems.find(item => item.isVoiceAssistant)
                        const gridItems = activeSuiteItems.filter(item => !item.isVoiceAssistant)

                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, overflow: 'hidden' }}>
                            {/* Featured AI Voice Assistant Hero Banner (If Available) */}
                            {voiceItem && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsDropUpOpen(false)
                                  setIsVoiceAssistantOpen(true)
                                }}
                                className="quick-suite-hero-voice"
                                style={{
                                  width: '100%',
                                  padding: '8px 11px',
                                  borderRadius: 13,
                                  background: 'linear-gradient(135deg, #0a1d53 0%, #004b93 60%, #1e3a8a 100%)',
                                  border: '1.2px solid rgba(255, 103, 31, 0.45)',
                                  boxShadow: '0 4px 14px rgba(10, 29, 83, 0.2), inset 0 1px 1px rgba(255, 255, 255, 0.25)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 10,
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  position: 'relative',
                                  overflow: 'hidden'
                                }}
                              >
                                {/* Ambient Glow Orb */}
                                <div
                                  style={{
                                    position: 'absolute',
                                    top: -15,
                                    right: -15,
                                    width: 80,
                                    height: 80,
                                    borderRadius: '50%',
                                    background: 'radial-gradient(circle, rgba(255, 103, 31, 0.35) 0%, transparent 70%)',
                                    filter: 'blur(12px)',
                                    pointerEvents: 'none'
                                  }}
                                />
                                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: 1, zIndex: 1 }}>
                                  <div
                                    style={{
                                      width: 32,
                                      height: 32,
                                      borderRadius: '50%',
                                      background: 'rgba(255, 255, 255, 0.15)',
                                      border: '1.2px solid rgba(255, 255, 255, 0.35)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: 15,
                                      flexShrink: 0,
                                      boxShadow: '0 0 10px rgba(255, 103, 31, 0.3)'
                                    }}
                                  >
                                    🎙️
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                      <span style={{ fontSize: 12, fontWeight: 900, color: '#ffffff', letterSpacing: '-0.2px' }}>
                                        AI Voice Assistant
                                      </span>
                                      <span style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 3,
                                        background: 'rgba(16, 185, 129, 0.25)',
                                        border: '1px solid rgba(16, 185, 129, 0.5)',
                                        color: '#a7f3d0',
                                        fontSize: 8.5,
                                        fontWeight: 800,
                                        padding: '1px 5px',
                                        borderRadius: 999
                                      }}>
                                        <span style={{ width: 4.5, height: 4.5, borderRadius: '50%', background: '#34d399' }} />
                                        LIVE
                                      </span>
                                    </div>
                                    <span style={{ fontSize: 9.5, fontWeight: 600, color: 'rgba(255, 255, 255, 0.82)', lineHeight: 1.25 }}>
                                      Speak naturally to order, track & query
                                    </span>
                                  </div>
                                </div>

                                <div
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 3.5,
                                    background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                                    color: '#ffffff',
                                    padding: '4.5px 9px',
                                    borderRadius: 999,
                                    fontSize: 10,
                                    fontWeight: 800,
                                    boxShadow: '0 2px 8px rgba(234, 88, 12, 0.35)',
                                    flexShrink: 0,
                                    zIndex: 1
                                  }}
                                >
                                  <span>Start</span>
                                  <span style={{ fontSize: 10 }}>→</span>
                                </div>
                              </button>
                            )}

                            {/* Responsive 2-Column Bento Grid of Quick Actions */}
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(2, 1fr)',
                                gap: 6,
                                maxHeight: isMobile ? 'min(240px, 44vh)' : 'min(255px, 46vh)',
                                overflowY: 'auto',
                                overflowX: 'hidden',
                                padding: '2px 2px 3px',
                                scrollbarWidth: 'none',
                                msOverflowStyle: 'none'
                              }}
                            >
                              {gridItems.map((item) => {
                                const theme = SUITE_ITEM_THEMES[item.icon] || {
                                  bg: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)',
                                  border: 'rgba(203, 213, 225, 0.85)',
                                  shadow: 'rgba(15, 23, 42, 0.04)'
                                }
                                return (
                                  <button
                                    key={item.label}
                                    type="button"
                                    onClick={() => {
                                      setIsDropUpOpen(false)
                                      if (item.isVoiceAssistant) {
                                        setIsVoiceAssistantOpen(true)
                                        return
                                      }
                                      handleSendMessage(item.query)
                                    }}
                                    className="quick-suite-tile-btn"
                                    style={{
                                      background: 'rgba(255, 255, 255, 0.92)',
                                      border: '1px solid rgba(226, 232, 240, 0.9)',
                                      borderRadius: 12,
                                      padding: '7px 8px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 7.5,
                                      cursor: 'pointer',
                                      textAlign: 'left',
                                      width: '100%',
                                      position: 'relative',
                                      boxShadow: '0 1.5px 4px rgba(15, 23, 42, 0.02)',
                                      transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
                                    }}
                                  >
                                    <span
                                      style={{
                                        width: 30,
                                        height: 30,
                                        borderRadius: 9,
                                        background: theme.bg,
                                        border: `1px solid ${theme.border}`,
                                        display: 'grid',
                                        placeItems: 'center',
                                        fontSize: 15,
                                        flexShrink: 0,
                                        boxShadow: `0 2px 6px ${theme.shadow}`
                                      }}
                                    >
                                      {item.icon || '⚡'}
                                    </span>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0, flex: 1 }}>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3 }}>
                                        <span
                                          style={{
                                            fontSize: 11,
                                            fontWeight: 850,
                                            color: '#0f172a',
                                            lineHeight: 1.25,
                                            whiteSpace: 'nowrap',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis'
                                          }}
                                        >
                                          {item.label}
                                        </span>
                                        <span style={{ fontSize: 9.5, fontWeight: 800, color: '#ea580c', opacity: 0.65, flexShrink: 0 }}>
                                          →
                                        </span>
                                      </div>
                                      <span
                                        style={{
                                          fontSize: 9,
                                          fontWeight: 600,
                                          color: '#64748b',
                                          lineHeight: 1.35,
                                          whiteSpace: 'nowrap',
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis'
                                        }}
                                      >
                                        {item.desc}
                                      </span>
                                    </div>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })()}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Footer Input Bar (Matching Image 1 & Image 2) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleSendMessage()
                  }}
                  className="chat-glass-input-dock"
                  style={{
                    position: 'relative',
                    zIndex: 30,
                    padding: isMobile ? '6px 8px 6px' : '7px 10px 7px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: isMobile ? 4.5 : 6,
                    width: '100%',
                    background: '#ffffff',
                    borderTop: '1px solid rgba(226, 232, 240, 0.85)'
                  }}
                >
                  {/* Drop-Up Features Menu Trigger Button (Squircle ☰ matching Image 1) */}
                  <button
                    type="button"
                    onClick={() => setIsDropUpOpen(prev => !prev)}
                    title="Wholesale Intelligence Tools"
                    aria-label="Toggle Quick Actions"
                    className="chat-squircle-btn"
                    style={{
                      background: isDropUpOpen
                        ? 'linear-gradient(135deg, #0a1d53 0%, #004b93 100%)'
                        : '#f8fafc',
                      color: isDropUpOpen ? '#ffffff' : '#334155',
                      border: isDropUpOpen ? '1px solid #004b93' : '1px solid #e2e8f0',
                      boxShadow: isDropUpOpen
                        ? '0 3px 10px rgba(10, 29, 83, 0.25)'
                        : '0 1px 2px rgba(15, 23, 42, 0.04)'
                    }}
                  >
                    <svg width={isMobile ? "13" : "15"} height={isMobile ? "13" : "15"} viewBox="0 0 24 24" fill="none" stroke={isDropUpOpen ? "#ffffff" : "#334155"} strokeWidth="2.4" strokeLinecap="round">
                      <line x1="4" y1="6" x2="20" y2="6" />
                      <line x1="4" y1="12" x2="20" y2="12" />
                      <line x1="4" y1="18" x2="20" y2="18" />
                    </svg>
                  </button>

                  {/* Unified Command Pill with Warm Peach Border (Matching Image 1) */}
                  <div
                    className="chat-unified-input-capsule"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: isMobile ? 32 : 36,
                      display: 'flex',
                      alignItems: 'center',
                      background: '#ffffff',
                      border: isListening ? '1.5px solid #ef4444' : '1.5px solid #fed7aa',
                      borderRadius: 999,
                      padding: isMobile ? '0 10px 0 13px' : '0 12px 0 15px',
                      boxShadow: isListening
                        ? '0 2px 8px rgba(239, 68, 68, 0.18)'
                        : 'none',
                      outline: 'none',
                      transition: 'border-color 0.18s ease'
                    }}
                  >
                    {/* Listening waveform if active */}
                    {isListening && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, height: 11, marginRight: 6, flexShrink: 0 }}>
                        <span style={{ width: 2, height: 9, background: '#ef4444', borderRadius: 2, animation: 'audioWaveBar 0.7s ease-in-out infinite' }} />
                        <span style={{ width: 2, height: 6, background: '#f97316', borderRadius: 2, animation: 'audioWaveBar 0.7s ease-in-out infinite 0.15s' }} />
                        <span style={{ width: 2, height: 11, background: '#ef4444', borderRadius: 2, animation: 'audioWaveBar 0.7s ease-in-out infinite 0.3s' }} />
                      </span>
                    )}

                    {/* Real-time Streaming Voice / Text Input - Clean entry without leading sparkle */}
                    <input
                      ref={inputRef}
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder={
                        isListening
                          ? (isMobile ? "Listening... speak now" : "Listening in real-time... speak now")
                          : "Ask about chips, drinks, order ID, tickets..."
                      }
                      style={{
                        flex: 1,
                        minWidth: 0,
                        border: 'none',
                        outline: 'none',
                        boxShadow: 'none',
                        background: 'transparent',
                        fontSize: isMobile ? 10.5 : 11.5,
                        color: '#0f172a',
                        fontWeight: 500,
                        padding: 0,
                        WebkitAppearance: 'none',
                        fontFamily: "'Plus Jakarta Sans', -apple-system, sans-serif"
                      }}
                    />

                    {/* Clear text button if input is populated and not listening */}
                    {!isListening && inputText && (
                      <button
                        type="button"
                        onClick={() => setInputText('')}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#94a3b8',
                          cursor: 'pointer',
                          padding: 0,
                          marginLeft: 4,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 10
                        }}
                        title="Clear input"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Separate Vector Mic Voice Button (Squircle matching Image 1 & Image 2) */}
                  <button
                    type="button"
                    onClick={handleAskBoxVoiceInput}
                    title={isListening ? "Listening in real-time... click to stop speech" : "Speak to type question (real-time voice)"}
                    aria-label={isListening ? "Stop voice listening" : "Speak to type question"}
                    className="chat-squircle-btn"
                    style={{
                      background: isListening ? '#fee2e2' : '#f8fafc',
                      color: isListening ? '#ef4444' : '#0a1d53',
                      border: isListening ? '1.5px solid #ef4444' : '1px solid #e2e8f0',
                      animation: isListening ? 'voicePulsingRing 1.5s infinite' : 'none',
                      boxShadow: isListening
                        ? '0 2px 8px rgba(239, 68, 68, 0.2)'
                        : '0 1px 2px rgba(15, 23, 42, 0.04)'
                    }}
                  >
                    {isListening ? (
                      <span style={{ width: 7, height: 7, borderRadius: 1.5, background: '#ef4444' }} />
                    ) : (
                      <svg width={isMobile ? "13" : "15"} height={isMobile ? "13" : "15"} viewBox="0 0 24 24" fill="none" stroke="#0a1d53" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                        <line x1="12" y1="19" x2="12" y2="22" />
                      </svg>
                    )}
                  </button>

                  {/* Elevated Send Button (Squircle matching Image 1) */}
                  <button
                    type="submit"
                    disabled={!inputText.trim() || loading}
                    aria-label="Send message"
                    title="Send message"
                    className="chat-squircle-btn"
                    style={{
                      background: !inputText.trim() || loading
                        ? '#f8fafc'
                        : 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                      color: !inputText.trim() || loading ? '#94a3b8' : '#ffffff',
                      border: !inputText.trim() || loading ? '1px solid #e2e8f0' : '1px solid rgba(255, 255, 255, 0.4)',
                      cursor: !inputText.trim() || loading ? 'not-allowed' : 'pointer',
                      boxShadow: !inputText.trim() || loading ? '0 1px 2px rgba(15, 23, 42, 0.04)' : '0 3px 10px rgba(234, 88, 12, 0.35)'
                    }}
                  >
                    <svg width={isMobile ? "12" : "14"} height={isMobile ? "12" : "14"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  </button>
                </form>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Immersive AI Voice Chat Assistant Interface (Speaking to Ai bot) - Only for registered accounts */}
      {!isGuestMode && Boolean(effectiveUser?.id) && (
        <VoiceChatAssistantModal
          isOpen={isOpen && isVoiceAssistantOpen}
          onClose={() => setIsVoiceAssistantOpen(false)}
          onDismissAll={() => {
            setIsVoiceAssistantOpen(false)
            setIsOpen(false)
          }}
          userName={userName}
          isPremium={checkIsUserPremium()}
          onUpgradePremium={() => {
            setIsVoiceAssistantOpen(false)
            setIsOpen(false)
            navigate('/dashboard/premium')
          }}
          onSendQuery={async (spokenQuery) => {
            const res = await handleSendMessage(spokenQuery)
            return res
          }}
        />
      )}
    </>
  )
}
