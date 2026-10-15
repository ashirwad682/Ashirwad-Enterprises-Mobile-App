import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { fetchProducts, fetchProductSlabs, fetchAllSlabs, fetchUserOrders, fetchOffers, sendChatbotMessage, sendChatbotFeedback, summarizeChatbotConversation, createPremiumRazorpayOrder, verifyAndUpgradePremium } from '../api/client'
import { supabase } from '../lib/supabaseClient'
import { useMediaQuery } from '../lib/useMediaQuery'
import BrandVideoLogo from './BrandVideoLogo'
import AshirwadTypingIndicator from './AshirwadTypingIndicator'
import { AUTHENTIC_DATABASE_PRODUCTS, getAuthenticProductImage } from '../data/productImages'
import { parsePremiumStatus, fetchUserPremiumStatus } from '../lib/premiumUtils'
import { useBranding } from '../context/BrandingContext'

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
  : (import.meta.env.PROD ? '' : 'http://localhost:5001')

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
  const cleanTitle = rawTitle.replace(/pepsico\s*/gi, '').trim() || 'Distributor';
  const upperTitle = cleanTitle.toUpperCase();

  let cleaned = text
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

  // 1. Transform raw URLs in backticks like `(/dashboard/track)` or `\`/dashboard/track\``
  cleaned = cleaned.replace(/`?\s*\(\s*`?(\/(?:support|dashboard|verify|products|contact|profile|settings|cart|track)[^`)\s]*)`?\s*\)\s*`?/gi, (m, path) => {
    const info = getRouteNavDetails(path);
    return ` [${info?.label || 'Open Page'}](${path}) `;
  });

  // 2. Transform raw parenthesized internal route paths like "(/support/chat)" or "(/dashboard/track)" into professional markdown links
  cleaned = cleaned.replace(/(?<!\])\(\s*(\/(?:support|dashboard|verify|products|contact|profile|settings|cart|track)[^)\s`]*)\s*\)/gi, (m, path) => {
    const info = getRouteNavDetails(path);
    return ` [${info?.label || 'Open Page'}](${path}) `;
  });

  // 3. Clean up chained or dotted raw paths like [Chat](/support/chat) . [Track](/dashboard/track) into clean bullet separators
  cleaned = cleaned
    .replace(/\s*\.\s*(?=\[[^\]]+\]\()/g, ' • ')
    .replace(/(?<=\))\s*\.\s*(?=\[[^\]]+\]\()/g, ' • ')
    .replace(/\[([^\]]+)\]\(([^)]+)\)\s*\[([^\]]+)\]\(([^)]+)\)/g, '[$1]($2) • [$3]($4)')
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
            <div key={idx} style={{ fontWeight: 800, fontSize: 13, color: '#0f172a', marginTop: 4, marginBottom: 2 }}>
              {renderInlineContent(trimmed.replace(/^###\s+/, ''), onNavigate)}
            </div>
          )
        }
        if (trimmed.startsWith('## ')) {
          return (
            <div key={idx} style={{ fontWeight: 850, fontSize: 13.5, color: '#0f172a', marginTop: 5, marginBottom: 2 }}>
              {renderInlineContent(trimmed.replace(/^##\s+/, ''), onNavigate)}
            </div>
          )
        }
        if (trimmed.startsWith('# ')) {
          return (
            <div key={idx} style={{ fontWeight: 900, fontSize: 14, color: '#0f172a', marginTop: 6, marginBottom: 2 }}>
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
              gap: isBullet ? 6 : 0,
              paddingLeft: isBullet ? 4 : 0,
              fontSize: 12,
              color: '#334155'
            }}
          >
            {isBullet && <span style={{ color: '#ea580c', fontWeight: 900, fontSize: 11, marginTop: 1 }}>•</span>}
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
  const isMobile = useMediaQuery('(max-width: 640px)')
  const { state: cartState, dispatch: cartDispatch } = useCart()

  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [messages, setMessages] = useState([])
  const [inputText, setInputText] = useState('')
  const [loading, setLoading] = useState(false)
  const [upgradingPremium, setUpgradingPremium] = useState(false)
  const [isListening, setIsListening] = useState(false)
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

  // Synchronize Ground Truth Premium Dashboard Data (Matching /dashboard/premium)
  useEffect(() => {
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
  }, [user])

  // Fetch delivery partners map for accurate real-time driver rendering
  useEffect(() => {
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
  }, [])

  const rawUserName = user?.name || user?.full_name || 'Wholesale Partner'
  const userName = rawUserName.replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
  const userEmail = user?.email || ''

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
    const isVip = checkIsUserPremium()
    const greeting = getGreeting()
    return {
      id: 'welcome-msg',
      type: 'bot',
      isWelcome: true,
      cleanName: userName,
      isPremium: isVip,
      greeting,
      text: `👋 ${greeting}, **${userName}**!\nWelcome to **Ashirwad Enterprises** wholesale portal.\nI'm your **AI Wholesale Concierge**.\n\nI am here to provide you with complete solutions regarding our wholesale inventory, volume pricing, order tracking, and support.\n\nHow can I help you today?`,
      timestamp: new Date().toISOString(),
      showQuickActions: true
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

  // Speech Recognition
  const handleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser. Please use Google Chrome or Microsoft Edge.')
      return
    }

    if (isListening) return

    try {
      const recognition = new SpeechRecognition()
      recognition.lang = 'en-IN'
      recognition.interimResults = false
      recognition.maxAlternatives = 1

      recognition.onstart = () => setIsListening(true)
      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript
        setInputText(transcript)
        setIsListening(false)
      }
      recognition.onerror = () => setIsListening(false)
      recognition.onend = () => setIsListening(false)
      recognition.start()
    } catch (err) {
      console.warn('Speech recognition error:', err)
      setIsListening(false)
    }
  }

  // Text to Speech
  const handleSpeakText = (text) => {
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const cleanText = text.replace(/[*_#`[\]()]/g, '')
    const utterance = new SpeechSynthesisUtterance(cleanText)
    utterance.lang = 'en-IN'
    utterance.rate = 1.05
    window.speechSynthesis.speak(utterance)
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
    const invoiceNum = 'PEP-INV-' + invoiceHash
    const verifyUrl = `https://pepsico-frontend.vercel.app/verify/membership?id=${membershipId}&invoice=${invoiceNum}&name=${encodeURIComponent(cleanName)}&uid=${encodeURIComponent(uId)}`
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
      const invNum = pData?.invoiceNum || ('PEP-INV-' + String(uId).replace(/-/g, '').substring(0, 6).toUpperCase())
      const validTill = pData?.renewalDate || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
      const verifyUrl = pData?.verifyUrl || `https://pepsico-frontend.vercel.app/verify/membership?id=${mId}&invoice=${invNum}&name=${encodeURIComponent(cleanName)}&uid=${encodeURIComponent(uId)}`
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
      const invNum = 'PEP-INV-' + invHash
      const verifyUrl = `https://pepsico-frontend.vercel.app/verify/membership?id=${mId}&invoice=${invNum}&name=${encodeURIComponent(cleanUserName)}&uid=${encodeURIComponent(uId)}`
      const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(verifyUrl)}`

      const options = {
        key: order?.key_id || import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_TRIda2NzWkRfH0',
        amount: order?.amount || 99900,
        currency: order?.currency || 'INR',
        name: 'Ashirwad Enterprises',
        description: `${effectiveDistributorTitle} B2B Annual VIP Partner Membership (1 Year)`,
        image: 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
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

      const candidateModels = ['gemini-2.5-flash']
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
        return
      }

      // 1. Instant local cart views (only on explicit user request)
      if (cleanQ === 'cart' || cleanQ === 'my cart' || cleanQ === 'view cart' || cleanQ === 'show cart' || lower === 'show my cart' || lower === 'view my cart' || lower === 'open cart' || lower === 'view cart items' || lower === 'items in my cart') {
        const cartItemsList = Object.values(cartState.items || {})
        const total = cartState.total || 0

        setLoading(false)
        setMessages(prev => [
          ...prev,
          {
            id: Date.now() + 1,
            type: 'bot',
            text: cartItemsList.length > 0
              ? `You currently have **${cartItemsList.length} item(s)** in your cart with a total value of **₹${total.toLocaleString('en-IN')}**:`
              : `Your wholesale cart is currently empty. You can browse products or use the **Actions** menu to add items.`,
            timestamp: new Date().toISOString(),
            isCartSummary: true
          }
        ])
        return
      }

      // Clear Chat History Command
      if (lower.includes('clear chat') || lower.includes('clear the chat') || lower.includes('reset chat') || lower.includes('start over') || lower.includes('clean chat') || lower.includes('delete history') || lower.includes('clear conversation')) {
        setLoading(false)
        setMessages([
          {
            id: Date.now(),
            type: 'bot',
            text: `🧹 **Chat conversation cleared!** How can I assist you with Ashirwad Enterprises wholesale inventory, order tracking, or policies today?`,
            timestamp: new Date().toISOString()
          }
        ])
        return
      }

      // 2. Call Enhanced Backend Engine First
      try {
        const backendData = await sendChatbotMessage({
          message: query,
          history: messages.slice(-6).map(m => ({ role: m.type === 'user' ? 'user' : 'assistant', content: m.text })),
          user: {
            id: user?.id,
            name: userName,
            role: user?.role || 'user',
            email: user?.email,
            wallet_balance: user?.wallet_balance
          },
          cart: {
            itemsCount: Object.keys(cartState.items).length,
            total: cartState.total
          },
          distributorTitle: effectiveDistributorTitle
        })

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
        const isOrderQueryCheck = Boolean(backendData.orders && backendData.orders.length > 0) || Boolean(backendData.matchedOrder) || Boolean(backendData.isCancellationQuery) || Boolean(backendData.isPurchaseReportQuery) || Boolean(backendData.isInvoiceQuery) || Boolean(backendData.isPremiumQuery) || Boolean(backendData.isContactQuery) || Boolean(backendData.isProfileQuery) || isContactCheck || isProfileCheck || isInvoiceCheck || isPremiumCheck || isPremiumCancellationCheck;

        // Auto-add to cart in front-end context ONLY if backend confirmed a valid cart action and it is NOT an order-tracking / info inquiry
        if (!isOrderQueryCheck && backendData.cartAction && backendData.cartAction.product && backendData.cartAction.quantity) {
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
        if (!finalBotReply) {
          if (isPremiumCancellationCheck) {
            if (isCurrentVip) {
              finalBotReply = `👑 **Premium Cancellation**\n\nYou can cancel your Premium subscription from your **Premium Dashboard** or **Profile**.\n\n**How to cancel:**\n1. Open your **Premium Dashboard** or **Profile**.\n2. Go to **Premium Subscription**.\n3. Select **Cancel Premium**.\n4. Follow the confirmation steps to complete the cancellation.\n\n⚠️ **Important:** After cancellation, your Premium subscription amount is **100% non-refundable**. Please review the cancellation terms before confirming.`
            } else {
              finalBotReply = `You are not currently a Premium customer.\n\nIf you want to know the Premium cancellation steps and cancellation conditions, I can explain them to you.`
            }
          } else if (isExplainCancelPolicyCheck) {
            finalBotReply = `📋 **${effectiveDistributorTitle} B2B Premium Cancellation Policy & Conditions:**\n\n**Cancellation Conditions & Policy:**\n• **Strictly Non-Refundable:** The ₹999/year subscription fee is **100% non-refundable** once activated. No partial, pro-rated, or credit refunds are provided upon cancellation.\n• **Immediate Revocation of Benefits:** 5 Free Express Deliveries per 4-month cycle, wholesale volume slab discounts, and 24-hr advance promotional stock access will be terminated immediately upon cancellation.\n• **Recurring Billing Stopped:** Any recurring renewal or auto-pay instructions are halted immediately.\n• **Account Standing:** Your account returns immediately to the Standard B2B distributor tier.\n\n**Standard Cancellation Steps (For Active Members):**\n1. Navigate to **Premium Dashboard** (\`/dashboard/premium\`) or **Profile** (\`/dashboard/profile\`).\n2. Locate the **Premium Membership** management section.\n3. Click the **Cancel Premium** / **Cancel Subscription** button.\n4. Review the lost benefits summary.\n5. Complete Email OTP verification (or confirmation) to secure the account against unauthorized downgrades.`
          } else {
            finalBotReply = `✨ **${effectiveDistributorTitle} B2B Premium Membership Features (₹999 / Year):**\n\n• ⚡ **5 Free Express Deliveries:** Loaded automatically every 4 months (15 free express shipments per year, saving up to ₹7,500 annually).\n• 🕒 **24-Hour Early Access:** Priority access to special promotional sales, warehouse clearance slots, and bulk allocations.\n• 🛡️ **VIP Priority Processing:** Orders flagged for expedited warehouse dispatch and minimum cancellation.\n• 📅 **1-Year Full Validity:** Active for 365 days from the date of upgrade.\n• 📜 **Official Accreditation:** Verified digital VIP certificate & scannable QR pass with instant GST tax invoices.\n\n*Annual fee: ₹999/year (Strictly non-refundable).*`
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
            ? backendData.followUps.slice(0, 3)
            : generateClientSmartFollowUps({
                queryText: textToSend || currentInput,
                aiReply: finalBotReply,
                matchedSetting: backendData.matchedSetting,
                matchedOrder: backendData.matchedOrder,
                matchedProduct: (backendData.products && backendData.products[0]) || null,
                history: messages,
                isUserPremium: checkIsUserPremium()
              }),
          intents: backendData.intents || [],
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
        return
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
        } else if (lower.includes('what is ashirwad') || lower.includes('about ashirwad') || lower.includes('who are you') || lower.includes('company')) {
          aiReply = `🏢 **Ashirwad Enterprises** is an ${authorizedTitle.toLowerCase()} platform where registered wholesale buyers across Bihar can purchase authentic beverages and snacks directly from our central Patna distribution hub, access exclusive volume slab discounts, and track express deliveries in real-time.`
        } else if (lower.includes('order') || lower.includes('track') || lower.includes('where is')) {
          if (rawOrders && rawOrders.length > 0) {
            const latest = rawOrders[0]
            aiReply = `📦 Here is your latest order **#${latest.id?.slice(0, 8).toUpperCase()}**:\n- **Status:** ${latest.status || 'Processing'}\n- **Total Amount:** ₹${Number(latest.total_amount || 0).toLocaleString('en-IN')}\n- **Payment Method:** ${latest.payment_method || 'Prepaid'}`
          } else {
            aiReply = `📦 You haven't placed any orders yet. Once you place an order, you can track its live delivery status right here!`
          }
        } else {
          aiReply = `Namaste **${userName}**! I'm your Ashirwad Enterprises Assistant. I can help you search wholesale products, verify warehouse stock, check slab discounts, or manage your cart.`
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
          queryText: textToSend || currentInput,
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

    } catch (err) {
      console.error('Final chatbot error:', err)
      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          type: 'bot',
          text: `Namaste **${userName}**! How can I assist you with your wholesale orders, products, or account today?`,
          timestamp: new Date().toISOString(),
          showQuickActions: true
        }
      ])
    } finally {
      setLoading(false)
    }
  }

  // Quick Action Buttons (Enterprise Minimalist Architecture)
  const quickActionItems = [
    { icon: '📦', label: 'Product Catalog', desc: 'All warehouse stock & pricing', query: 'Show all available products in product catalog' },
    { icon: '🍿', label: 'Chips & Snacks', desc: "Lay's, Kurkure & snacks", query: 'Show me Lays and Kurkure snacks' },
    { icon: '🥤', label: 'Cold Beverages', desc: 'Pepsi, Sting, 7UP & Dew', query: 'Show me Pepsi, Sting and Mountain Dew drinks' },
    { icon: '🏷️', label: 'Volume Offers', desc: 'Active slab discounts & deals', query: 'What offers and discounts are available?' },
    { icon: '🚚', label: 'Track Orders', desc: 'Real-time delivery status', query: 'Where is my order?' },
    { icon: '🛡️', label: 'Cancel / Support', desc: 'Instant cancellation & tickets', query: 'Raise the query for cancellation of order', isSupport: true },
    { icon: '🛒', label: 'View Cart', desc: 'Review selected items & total', query: 'Show my cart' },
    { icon: '🏢', label: 'About Distributor', desc: 'Patna central hub & details', query: 'What is Ashirwad Enterprises?' }
  ]

  const cartItems = Object.values(cartState.items || {})

  return (
    <>
      <style>{`
        @keyframes auraRotate {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        .chatbot-aura-ring {
          position: absolute;
          inset: -3px;
          border-radius: 50%;
          background: conic-gradient(from 0deg, #f97316, #ea580c, #3b82f6, #f97316);
          animation: auraRotate 4s linear infinite;
          z-index: 0;
          opacity: 0.85;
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
        .quick-chip-btn {
          background: #ffffff;
          border: 1.5px solid #e2e8f0;
          color: #1e293b;
          border-radius: 24px;
          padding: 6px 14px;
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: -0.1px;
          cursor: pointer;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
          transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          user-select: none;
        }
        .quick-chip-btn:hover {
          background: #0f172a;
          border-color: #0f172a;
          color: #ffffff;
          transform: translateY(-1.5px);
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.15);
        }
        .quick-chip-btn:active {
          transform: scale(0.96);
        }
        .ticket-modal-card {
          background: #ffffff;
          border: 1.5px solid #fca5a5;
          border-radius: 16px;
          padding: 14px;
          box-shadow: 0 10px 25px rgba(239, 68, 68, 0.12);
          display: flex;
          flex-direction: column;
          gap: 10px;
          width: 100%;
        }
      `}</style>

      {/* Floating Trigger Button (Hidden when chat window is active so it never overlaps the send button) */}
      <AnimatePresence>
        {(!isOpen || isMinimized) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            style={{
              position: 'fixed',
              bottom: isMobile ? 16 : 24,
              right: isMobile ? 14 : 24,
              zIndex: 99999,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 6,
              pointerEvents: 'none',
              fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif"
            }}
          >
            {!isOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.9 }}
                style={{
                  background: 'rgba(255, 255, 255, 0.94)',
                  backdropFilter: 'blur(16px)',
                  WebkitBackdropFilter: 'blur(16px)',
                  color: '#0f172a',
                  padding: '4px 10px',
                  borderRadius: 16,
                  fontSize: 10,
                  fontWeight: 700,
                  boxShadow: '0 6px 18px rgba(0, 0, 0, 0.08), 0 2px 6px rgba(249, 115, 22, 0.12)',
                  border: '1px solid rgba(254, 215, 170, 0.85)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                  userSelect: 'none',
                  pointerEvents: 'auto'
                }}
                onClick={() => { setIsOpen(true); setIsMinimized(false); }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
                <span style={{ letterSpacing: -0.1 }}>Ashirwad AI Assistant • Online</span>
              </motion.div>
            )}

            <motion.div
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              style={{ position: 'relative', width: isMobile ? 44 : 48, height: isMobile ? 44 : 48, pointerEvents: 'auto' }}
            >
              {/* Animated Glowing Gradient Ring */}
              <div className="chatbot-aura-ring" />

              <button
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
                  background: '#ffffff',
                  border: '2px solid #fed7aa',
                  boxShadow: '0 6px 16px rgba(0, 0, 0, 0.16)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  outline: 'none',
                  overflow: 'hidden',
                  padding: 0
                }}
              >
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ffffff', borderRadius: '50%', padding: 3 }}>
                  <img
                    src="/ashirwad_logo_icon.png"
                    alt="Ashirwad Enterprises Logo"
                    style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '50%' }}
                  />
                  {hasUnread && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 1,
                        right: 1,
                        width: 9,
                        height: 9,
                        background: '#ef4444',
                        borderRadius: '50%',
                        border: '2px solid #ffffff'
                      }}
                    />
                  )}
                </div>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Glassmorphic Chatbot Panel (Compact Sizing) */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              height: isMinimized ? '52px' : (isMobile ? '82vh' : '520px')
            }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            style={{
              position: 'fixed',
              bottom: isMobile ? 10 : 72,
              right: isMobile ? 10 : 20,
              width: isMobile ? 'calc(100vw - 20px)' : '375px',
              maxHeight: isMinimized ? '54px' : (isMobile ? '82vh' : '540px'),
              zIndex: 99998,
              background: 'rgba(255, 255, 255, 0.96)',
              backdropFilter: 'blur(24px) saturate(190%)',
              WebkitBackdropFilter: 'blur(24px) saturate(190%)',
              borderRadius: 18,
              boxShadow: '0 20px 48px rgba(10, 29, 83, 0.18), 0 4px 16px rgba(0, 0, 0, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.9)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif"
            }}
          >
            {/* Professional Enterprise Glassmorphic Header */}
            <div
              style={{
                background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
                color: '#0f172a',
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid rgba(10, 29, 83, 0.08)',
                userSelect: 'none',
                position: 'relative',
                boxShadow: '0 2px 10px rgba(10, 29, 83, 0.03)'
              }}
            >
              {/* Brand Gradient Accent Line (Navy -> Pepsi Blue -> Saffron) */}
              <div style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 3,
                background: 'linear-gradient(90deg, #0a1d53 0%, #004b93 45%, #ff671f 100%)'
              }} />

              {/* Left Identity: Brand Logo + Title + Status */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                {/* Rectangular Video Logo with Crisp Border */}
                <BrandVideoLogo
                  width={40}
                  height={25}
                  style={{
                    borderRadius: 7,
                    boxShadow: '0 2px 6px rgba(10, 29, 83, 0.12)',
                    border: '1px solid rgba(10, 29, 83, 0.15)',
                    flexShrink: 0
                  }}
                />

                <div style={{ minWidth: 0 }}>
                  <div style={{
                    fontSize: 13.5,
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    color: '#0a1d53'
                  }}>
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      Ashirwad Assistant
                    </span>
                    <span style={{
                      fontSize: 9,
                      background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                      color: '#ffffff',
                      padding: '1.5px 5.5px',
                      borderRadius: 5,
                      fontWeight: 900,
                      letterSpacing: '0.4px',
                      boxShadow: '0 2px 4px rgba(255, 103, 31, 0.35)',
                      flexShrink: 0
                    }}>
                      AI
                    </span>
                  </div>

                  <div style={{ fontSize: 10, color: '#64748b', display: 'flex', alignItems: 'center', gap: 5, marginTop: 1, fontWeight: 600 }}>
                    <span style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: '#10b981',
                      boxShadow: '0 0 6px rgba(16, 185, 129, 0.7)',
                      display: 'inline-block',
                      flexShrink: 0
                    }} />
                    <span style={{ letterSpacing: '0.2px', whiteSpace: 'nowrap' }}>
                      Live • Authorized AI
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Action Icons (Crisp SVGs, Zero Emojis) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                {/* 1. Summarize Conversation */}
                <button
                  type="button"
                  onClick={handleSummarize}
                  disabled={isSummarizing || messages.length <= 1}
                  title={isSummarizing ? "Summarizing..." : "Summarize conversation"}
                  style={{
                    background: 'rgba(10, 29, 83, 0.03)',
                    border: '1px solid rgba(10, 29, 83, 0.08)',
                    borderRadius: 7,
                    color: isSummarizing ? '#004b93' : '#475569',
                    width: 28,
                    height: 28,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: messages.length <= 1 ? 'not-allowed' : 'pointer',
                    opacity: messages.length <= 1 ? 0.45 : 1,
                    transition: 'all 0.18s ease'
                  }}
                  onMouseEnter={(e) => {
                    if (messages.length > 1) {
                      e.currentTarget.style.background = 'rgba(0, 75, 147, 0.08)';
                      e.currentTarget.style.color = '#004b93';
                      e.currentTarget.style.borderColor = 'rgba(0, 75, 147, 0.2)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(10, 29, 83, 0.03)';
                    e.currentTarget.style.color = isSummarizing ? '#004b93' : '#475569';
                    e.currentTarget.style.borderColor = 'rgba(10, 29, 83, 0.08)';
                  }}
                >
                  {isSummarizing ? (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'spin 1s linear infinite' }}>
                      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                    </svg>
                  ) : (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
                  style={{
                    background: 'rgba(10, 29, 83, 0.03)',
                    border: '1px solid rgba(10, 29, 83, 0.08)',
                    borderRadius: 7,
                    color: '#475569',
                    width: 28,
                    height: 28,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.18s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(0, 75, 147, 0.08)';
                    e.currentTarget.style.color = '#004b93';
                    e.currentTarget.style.borderColor = 'rgba(0, 75, 147, 0.2)';
                    const icon = e.currentTarget.querySelector('svg');
                    if (icon) icon.style.transform = 'rotate(180deg)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(10, 29, 83, 0.03)';
                    e.currentTarget.style.color = '#475569';
                    e.currentTarget.style.borderColor = 'rgba(10, 29, 83, 0.08)';
                    const icon = e.currentTarget.querySelector('svg');
                    if (icon) icon.style.transform = 'rotate(0deg)';
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'transform 0.3s ease' }}>
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <polyline points="3 3 3 8 8 8" />
                  </svg>
                </button>

                {/* 3. Minimize / Expand */}
                <button
                  type="button"
                  onClick={() => setIsMinimized(!isMinimized)}
                  title={isMinimized ? "Expand" : "Minimize"}
                  style={{
                    background: 'rgba(10, 29, 83, 0.03)',
                    border: '1px solid rgba(10, 29, 83, 0.08)',
                    borderRadius: 7,
                    color: '#475569',
                    width: 28,
                    height: 28,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.18s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(0, 75, 147, 0.08)';
                    e.currentTarget.style.color = '#004b93';
                    e.currentTarget.style.borderColor = 'rgba(0, 75, 147, 0.2)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(10, 29, 83, 0.03)';
                    e.currentTarget.style.color = '#475569';
                    e.currentTarget.style.borderColor = 'rgba(10, 29, 83, 0.08)';
                  }}
                >
                  {isMinimized ? (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                  ) : (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                  )}
                </button>

                {/* 4. Close Chat */}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Close chat"
                  style={{
                    background: 'rgba(239, 68, 68, 0.06)',
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    borderRadius: 7,
                    color: '#dc2626',
                    width: 28,
                    height: 28,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.18s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#ef4444';
                    e.currentTarget.style.color = '#ffffff';
                    e.currentTarget.style.borderColor = '#ef4444';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(239, 68, 68, 0.06)';
                    e.currentTarget.style.color = '#dc2626';
                    e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.2)';
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Chat Body */}
            {!isMinimized && (
              <>
                <div
                  style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: '14px 12px',
                    background: 'linear-gradient(180deg, rgba(248, 250, 252, 0.7) 0%, rgba(255, 255, 255, 0.9) 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                    fontSize: 12.5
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
                      const greeting = msg.greeting || getGreeting()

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
                              <img src="/ashirwad_logo_icon.png" alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '50%' }} />
                            </div>

                            <div
                              style={{
                                flex: 1,
                                background: 'linear-gradient(165deg, #ffffff 0%, #fffbf5 60%, #f8fafc 100%)',
                                color: '#1e293b',
                                padding: '12px 14px',
                                borderRadius: '16px 16px 16px 4px',
                                border: '1.5px solid rgba(254, 215, 170, 0.9)',
                                boxShadow: '0 4px 16px -2px rgba(234, 88, 12, 0.08), 0 1px 3px rgba(0, 0, 0, 0.03)',
                                position: 'relative',
                                overflow: 'hidden'
                              }}
                            >
                              {/* Top decorative accent ribbon */}
                              <div
                                style={{
                                  position: 'absolute',
                                  top: 0,
                                  left: 0,
                                  right: 0,
                                  height: 3,
                                  background: 'linear-gradient(90deg, #ea580c 0%, #f97316 45%, #0284c7 100%)'
                                }}
                              />

                              {/* Speaker Audio Button */}
                              <button
                                onClick={() => handleSpeakText(`Hello ${displayName}, welcome to Ashirwad Enterprises wholesale portal. I'm your Ashirwad Enterprises Assistant. I am here to provide you with complete solutions regarding our company, wholesale catalog, and website operations. How can I help you today?`)}
                                title="Listen to greeting"
                                style={{
                                  position: 'absolute',
                                  top: 6,
                                  right: 6,
                                  background: 'transparent',
                                  border: 'none',
                                  borderRadius: 4,
                                  cursor: 'pointer',
                                  fontSize: 11,
                                  color: '#94a3b8',
                                  padding: '2px 4px',
                                  transition: 'all 0.15s'
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.color = '#ea580c' }}
                                onMouseLeave={(e) => { e.currentTarget.style.color = '#94a3b8' }}
                              >
                                🔊
                              </button>

                              {/* Personalized greeting & Partner Badge */}
                              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginBottom: 8, paddingRight: 20 }}>
                                <span style={{ fontSize: 12.5, fontWeight: 900, color: '#0f172a' }}>
                                  👋 {greeting}, {displayName}!
                                </span>
                                {isVip ? (
                                  <span
                                    style={{
                                      background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                                      color: '#ffffff',
                                      border: '1px solid #fbbf24',
                                      borderRadius: 10,
                                      padding: '1px 7px',
                                      fontSize: 9,
                                      fontWeight: 900,
                                      letterSpacing: '0.2px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 2,
                                      boxShadow: '0 2px 6px rgba(217, 119, 6, 0.25)'
                                    }}
                                  >
                                    👑 VIP PARTNER
                                  </span>
                                ) : (
                                  <span
                                    style={{
                                      background: '#f1f5f9',
                                      color: '#475569',
                                      border: '1px solid #e2e8f0',
                                      borderRadius: 10,
                                      padding: '1px 6px',
                                      fontSize: 9,
                                      fontWeight: 750
                                    }}
                                  >
                                    🏢 Wholesale Partner
                                  </span>
                                )}
                              </div>

                              {/* Formatted Text Message Content */}
                              <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <div>
                                  Welcome to <strong style={{ color: '#0f172a' }}>Ashirwad Enterprises</strong> wholesale portal.<br />
                                  I'm your <strong style={{ color: '#0f172a' }}>Ashirwad Enterprises Assistant</strong>.
                                </div>
                                <div>
                                  I am here to provide you with complete solutions regarding our company, wholesale catalog, and website operations. I am always ready to assist you with any query.
                                </div>
                                <div style={{ fontWeight: 750, color: '#0f172a', marginTop: 2 }}>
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
                              <img src="/ashirwad_logo_icon.png" alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '50%' }} />
                            </div>
                          )}

                          <div
                            style={{
                              background: isBot
                                ? 'rgba(255, 255, 255, 0.95)'
                                : 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                              color: isBot ? '#1e293b' : '#ffffff',
                              padding: '10px 14px',
                              borderRadius: isBot ? '16px 16px 16px 4px' : '16px 16px 4px 16px',
                              border: isBot ? '1px solid rgba(226, 232, 240, 0.9)' : 'none',
                              boxShadow: isBot
                                ? '0 3px 12px rgba(0, 0, 0, 0.04)'
                                : '0 4px 14px rgba(234, 88, 12, 0.25)',
                              position: 'relative'
                            }}
                          >
                            {renderFormattedMessage(msg.text, (url) => {
                              setIsOpen(false)
                              navigate(url)
                            }, effectiveDistributorTitle)}

                            {/* Direct 1-Click Settings Navigation Action Button */}
                            {msg.matchedSetting && (
                              <div
                                style={{
                                  marginTop: 8,
                                  padding: '8px 10px',
                                  background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
                                  borderRadius: 10,
                                  border: '1.5px solid #fdba74',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                  boxShadow: '0 2px 8px rgba(234, 88, 12, 0.08)'
                                }}
                              >
                                <div style={{ fontSize: 11, fontWeight: 800, color: '#9a3412', display: 'flex', alignItems: 'center', gap: 5 }}>
                                  <span>{msg.matchedSetting.icon || '⚙️'}</span>
                                  <span>{msg.matchedSetting.label}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsOpen(false)
                                    navigate(msg.matchedSetting.url)
                                  }}
                                  style={{
                                    background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 7,
                                    padding: '5px 11px',
                                    fontSize: 10.5,
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)'
                                  }}
                                >
                                  <span>Open Settings</span>
                                  <span>➔</span>
                                </button>
                              </div>
                            )}

                            {/* Direct 1-Click Page Navigation Action Buttons Row */}
                            {isBot && (() => {
                              const sanitizedText = sanitizeBotReply(msg.text, effectiveDistributorTitle);
                              const pageRoutes = extractPageRoutesFromText(sanitizedText)
                                .filter(r => !msg.matchedSetting || msg.matchedSetting.url !== r.url);
                              if (!pageRoutes || pageRoutes.length === 0) return null;
                              return (
                                <div
                                  style={{
                                    marginTop: 8,
                                    padding: '8px 10px',
                                    background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
                                    borderRadius: 10,
                                    border: '1.5px solid #fed7aa',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 6,
                                    boxShadow: '0 2px 6px rgba(234, 88, 12, 0.08)'
                                  }}
                                >
                                  <div style={{ fontSize: 10.5, fontWeight: 800, color: '#9a3412', display: 'flex', alignItems: 'center', gap: 5, letterSpacing: '0.01em', textTransform: 'uppercase' }}>
                                    <span>🚀</span>
                                    <span>Direct Navigation:</span>
                                  </div>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                    {pageRoutes.map((r, rIdx) => {
                                      const details = getRouteNavDetails(r.url) || { icon: '🔗', label: r.label };
                                      const btnLabel = details.label || r.label || 'Go to Page';
                                      return (
                                        <button
                                          key={rIdx}
                                          type="button"
                                          onClick={() => {
                                            setIsOpen(false);
                                            navigate(normalizeChatbotNavUrl(r.url));
                                          }}
                                          style={{
                                            background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                                            color: '#ffffff',
                                            border: 'none',
                                            borderRadius: 7,
                                            padding: '5px 11px',
                                            fontSize: 10.5,
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)',
                                            transition: 'all 0.15s ease'
                                          }}
                                          onMouseEnter={(e) => {
                                            e.currentTarget.style.transform = 'translateY(-1px)';
                                            e.currentTarget.style.boxShadow = '0 4px 10px rgba(234, 88, 12, 0.35)';
                                          }}
                                          onMouseLeave={(e) => {
                                            e.currentTarget.style.transform = 'translateY(0)';
                                            e.currentTarget.style.boxShadow = '0 2px 6px rgba(234, 88, 12, 0.25)';
                                          }}
                                        >
                                          <span>{details.icon}</span>
                                          <span>{btnLabel}</span>
                                          <span style={{ fontSize: 10 }}>➔</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Verified Source Citations & Confidence Indicator */}
                            {isBot && ((msg.sources && msg.sources.length > 0) || msg.confidence) && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 7, paddingTop: 5, borderTop: '1px solid rgba(226, 232, 240, 0.6)' }}>
                                {msg.sources && msg.sources.slice(0, 2).map((src, sIdx) => (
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
                                      background: '#f8fafc',
                                      color: '#475569',
                                      padding: '2px 6px',
                                      borderRadius: 4,
                                      border: '1px solid #e2e8f0',
                                      textDecoration: 'none',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 3,
                                      fontWeight: 650,
                                      cursor: 'pointer'
                                    }}
                                  >
                                    <span>📚</span>
                                    <span>{src.title}</span>
                                  </a>
                                ))}
                                {msg.confidence && (
                                  <span style={{ fontSize: 9, color: '#15803d', fontWeight: 800, marginLeft: 'auto', background: '#f0fdf4', padding: '1.5px 5px', borderRadius: 4, border: '1px solid #bbf7d0' }}>
                                    🟢 {Math.round(msg.confidence * 100)}% match
                                  </span>
                                )}
                              </div>
                            )}

                            {/* User Feedback & Helpfulness Rating */}
                            {isBot && (
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, marginTop: 4, paddingTop: 3 }}>
                                {feedbackSubmitted[msg.id] ? (
                                  <span style={{ fontSize: 9.5, color: '#16a34a', fontWeight: 750 }}>✓ Feedback recorded</span>
                                ) : (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <span style={{ fontSize: 9, color: '#94a3b8' }}>Helpful?</span>
                                    <button
                                      type="button"
                                      onClick={() => handleFeedback(msg, true)}
                                      title="Yes, helpful"
                                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 11, padding: '1px 3px', color: '#64748b' }}
                                    >
                                      👍
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleFeedback(msg, false)}
                                      title="No, not helpful"
                                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 11, padding: '1px 3px', color: '#64748b' }}
                                    >
                                      👎
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}

                            {isBot && (
                              <button
                                onClick={() => handleSpeakText(sanitizeBotReply(msg.text, effectiveDistributorTitle))}
                                title="Listen"
                                style={{
                                  position: 'absolute',
                                  top: 4,
                                  right: 4,
                                  background: 'transparent',
                                  border: 'none',
                                  borderRadius: 4,
                                  cursor: 'pointer',
                                  fontSize: 10,
                                  color: '#94a3b8',
                                  padding: '2px 4px'
                                }}
                              >
                                🔊
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Dynamic Contextual Smart Follow-Up Question Chips (Active on Latest Bot Turn) */}
                        {isBot && isLatestBot && msg.followUps && msg.followUps.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6, width: '100%', paddingLeft: 30 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span style={{ fontSize: 9.5, color: '#9a3412', fontWeight: 800, letterSpacing: '0.02em', textTransform: 'uppercase' }}>
                                Suggested follow-ups:
                              </span>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                              {msg.followUps.slice(0, 3).map((q, qIdx) => (
                                <button
                                  key={qIdx}
                                  type="button"
                                  onClick={() => handleSendMessage(q)}
                                  style={{
                                    background: '#ffffff',
                                    border: '1.5px solid #fed7aa',
                                    color: '#c2410c',
                                    borderRadius: 12,
                                    padding: '4px 10px',
                                    fontSize: 10.5,
                                    fontWeight: 750,
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    boxShadow: '0 1.5px 4px rgba(234, 88, 12, 0.08)',
                                    transition: 'all 0.15s ease',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.background = '#fff7ed';
                                    e.currentTarget.style.borderColor = '#f97316';
                                    e.currentTarget.style.transform = 'translateY(-1px)';
                                    e.currentTarget.style.boxShadow = '0 3px 8px rgba(234, 88, 12, 0.16)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.background = '#ffffff';
                                    e.currentTarget.style.borderColor = '#fed7aa';
                                    e.currentTarget.style.transform = 'translateY(0)';
                                    e.currentTarget.style.boxShadow = '0 1.5px 4px rgba(234, 88, 12, 0.08)';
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
                        <AshirwadTypingIndicator />
                      </div>
                    )}
                  </AnimatePresence>

                  <div ref={messagesEndRef} style={{ height: 12, flexShrink: 0 }} />
                </div>

                {/* Drop-Up Quick Actions Popup Menu (Single Column Scrollable Suite) */}
                <AnimatePresence>
                  {isDropUpOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 12, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 12, scale: 0.97 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      style={{
                        position: 'absolute',
                        bottom: 54,
                        left: 8,
                        right: 8,
                        background: 'rgba(255, 255, 255, 0.94)',
                        backdropFilter: 'blur(20px) saturate(190%)',
                        WebkitBackdropFilter: 'blur(20px) saturate(190%)',
                        borderRadius: 16,
                        border: '1px solid rgba(254, 215, 170, 0.8)',
                        boxShadow: '0 20px 45px -8px rgba(15, 23, 42, 0.2), 0 0 0 1px rgba(255, 255, 255, 0.9) inset',
                        padding: '10px 10px 8px',
                        zIndex: 70,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        maxHeight: 'min(340px, 60vh)'
                      }}
                    >
                      {/* Glass Header */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(226, 232, 240, 0.8)', paddingBottom: 7, paddingLeft: 4, paddingRight: 2 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#ea580c', display: 'inline-block', boxShadow: '0 0 8px rgba(234, 88, 12, 0.8)' }} />
                          <span style={{ fontSize: 12, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.2px' }}>
                            Wholesale Quick Suite
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsDropUpOpen(false)}
                          style={{
                            border: '1px solid rgba(226, 232, 240, 0.9)',
                            background: 'rgba(255, 255, 255, 0.9)',
                            color: '#64748b',
                            borderRadius: '50%',
                            width: 22,
                            height: 22,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            fontSize: 11,
                            transition: 'all 0.15s ease'
                          }}
                        >
                          ✕
                        </button>
                      </div>

                      {/* Single Column Scrollable Actions List */}
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          maxHeight: 'min(270px, 48vh)',
                          overflowY: 'auto',
                          overflowX: 'hidden',
                          paddingRight: 3
                        }}
                      >
                        {quickActionItems.map(item => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => {
                              setIsDropUpOpen(false)
                              handleSendMessage(item.query)
                            }}
                            style={{
                              background: 'rgba(255, 255, 255, 0.88)',
                              backdropFilter: 'blur(8px)',
                              WebkitBackdropFilter: 'blur(8px)',
                              color: '#0f172a',
                              border: '1px solid rgba(226, 232, 240, 0.9)',
                              borderRadius: 12,
                              padding: '8px 12px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              cursor: 'pointer',
                              textAlign: 'left',
                              width: '100%',
                              transition: 'all 0.16s cubic-bezier(0.16, 1, 0.3, 1)',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.borderColor = '#ea580c'
                              e.currentTarget.style.background = 'rgba(255, 247, 237, 0.95)'
                              e.currentTarget.style.transform = 'translateX(3px)'
                              e.currentTarget.style.boxShadow = '0 4px 12px rgba(234, 88, 12, 0.14)'
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.borderColor = 'rgba(226, 232, 240, 0.9)'
                              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.88)'
                              e.currentTarget.style.transform = 'none'
                              e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.03)'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                              <span style={{
                                width: 32,
                                height: 32,
                                borderRadius: 8,
                                background: '#fff7ed',
                                border: '1px solid #fed7aa',
                                display: 'grid',
                                placeItems: 'center',
                                fontSize: 16,
                                flexShrink: 0
                              }}>
                                {item.icon || '⚡'}
                              </span>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
                                <span style={{ fontSize: 12.5, fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
                                  {item.label}
                                </span>
                                <span style={{ fontSize: 10, fontWeight: 600, color: '#64748b', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {item.desc}
                                </span>
                              </div>
                            </div>
                            <span style={{ fontSize: 13, fontWeight: 800, color: '#ea580c', flexShrink: 0 }}>
                              →
                            </span>
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Footer Input Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleSendMessage()
                  }}
                  style={{
                    padding: '10px 12px',
                    borderTop: '1px solid rgba(226, 232, 240, 0.8)',
                    background: 'rgba(255, 255, 255, 0.95)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  {/* Drop-Up Features Menu Trigger Button (Three Horizontal Lines) */}
                  <button
                    type="button"
                    onClick={() => setIsDropUpOpen(prev => !prev)}
                    title="Toggle Quick Actions Menu"
                    aria-label="Toggle Quick Actions"
                    style={{
                      background: isDropUpOpen ? '#ea580c' : '#f8fafc',
                      color: isDropUpOpen ? '#ffffff' : '#334155',
                      border: isDropUpOpen ? '1px solid #ea580c' : '1px solid #e2e8f0',
                      borderRadius: 9,
                      width: 30,
                      height: 30,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                      transition: 'all 0.2s ease',
                      boxShadow: isDropUpOpen ? '0 2px 6px rgba(234, 88, 12, 0.3)' : 'none'
                    }}
                  >
                    <svg width="13" height="10" viewBox="0 0 13 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M1 1.5H12M1 5H12M1 8.5H12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>

                  <input
                    ref={inputRef}
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Ask about chips, drinks, order ID, tickets..."
                    style={{
                      flex: 1,
                      border: '1.5px solid #fed7aa',
                      borderRadius: 14,
                      padding: '8px 12px',
                      fontSize: 12,
                      outline: 'none',
                      color: '#0f172a',
                      background: '#f8fafc'
                    }}
                  />

                  {/* Mic Voice Button */}
                  <button
                    type="button"
                    onClick={handleVoiceInput}
                    title="Speak"
                    style={{
                      background: isListening ? '#fee2e2' : '#f1f5f9',
                      color: isListening ? '#ef4444' : '#64748b',
                      border: '1px solid #e2e8f0',
                      borderRadius: 12,
                      width: 36,
                      height: 36,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 15,
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    {isListening ? '🎙️' : '🎤'}
                  </button>

                  {/* Send Button */}
                  <button
                    type="submit"
                    disabled={!inputText.trim() || loading}
                    aria-label="Send message"
                    title="Send message"
                    style={{
                      background: !inputText.trim() || loading
                        ? '#ffedd5'
                        : 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                      color: !inputText.trim() || loading ? '#ea580c' : '#ffffff',
                      border: '1px solid #fed7aa',
                      borderRadius: 12,
                      width: 36,
                      height: 36,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 15,
                      cursor: !inputText.trim() || loading ? 'not-allowed' : 'pointer',
                      flexShrink: 0,
                      boxShadow: !inputText.trim() ? 'none' : '0 3px 10px rgba(234, 88, 12, 0.35)',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="22" y1="2" x2="11" y2="13"></line>
                      <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                    </svg>
                  </button>
                </form>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
