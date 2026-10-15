import React, { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import { fetchNotifications, markNotificationRead, markAllNotificationsRead } from '../api/client'
import { useMediaQuery } from '../lib/useMediaQuery'
import PromotionCardModal, { extractPromotionSlug } from './PromotionCardModal'
import { useLiquidGlass } from '../context/LiquidGlassContext'

// Clean unicode emojis & redundant prefixes from notification titles and bodies
function cleanNotificationText(text) {
  if (!text || typeof text !== 'string') return ''
  return text
    .replace(/^([\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{27BF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|[\u{2300}-\u{23FF}]|[\u{2B50}-\u{2B55}]|[\u{FE00}-\u{FE0F}]|[\s\u200B-\u200D])+/u, '')
    .trim()
}

// Vector Category Icon Component (iOS frosted glass styling)
function NotificationCategoryIcon({ category, size = 18 }) {
  switch (category) {
    case 'approved':
    case 'unblocked':
    case 'success':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      )
    case 'blocked':
    case 'danger':
    case 'alert':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
        </svg>
      )
    case 'document':
    case 'kyc':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      )
    case 'order':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m7.5 4.27 9 5.15" />
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      )
    case 'delivery':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="1" y="3" width="15" height="13" rx="2" />
          <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
          <circle cx="5.5" cy="18.5" r="2.5" />
          <circle cx="18.5" cy="18.5" r="2.5" />
        </svg>
      )
    case 'payment':
    case 'wallet':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      )
    case 'security':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      )
    case 'announcement':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3 11 18-5v12L3 14v-3z" />
          <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
        </svg>
      )
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      )
  }
}

// Category theme tokens for liquid frosted glass styling
function getCategoryTheme(category) {
  switch (category) {
    case 'approved':
    case 'unblocked':
    case 'success':
      return {
        iconBg: 'linear-gradient(135deg, rgba(16, 185, 129, 0.18) 0%, rgba(5, 150, 105, 0.06) 100%)',
        iconBorder: 'rgba(16, 185, 129, 0.35)',
        iconColor: '#059669',
        glowColor: 'rgba(16, 185, 129, 0.15)'
      }
    case 'blocked':
    case 'danger':
    case 'alert':
      return {
        iconBg: 'linear-gradient(135deg, rgba(239, 68, 68, 0.18) 0%, rgba(220, 38, 38, 0.06) 100%)',
        iconBorder: 'rgba(239, 68, 68, 0.35)',
        iconColor: '#dc2626',
        glowColor: 'rgba(239, 68, 68, 0.15)'
      }
    case 'document':
    case 'kyc':
      return {
        iconBg: 'linear-gradient(135deg, rgba(245, 158, 11, 0.18) 0%, rgba(217, 119, 6, 0.06) 100%)',
        iconBorder: 'rgba(245, 158, 11, 0.35)',
        iconColor: '#d97706',
        glowColor: 'rgba(245, 158, 11, 0.15)'
      }
    case 'order':
      return {
        iconBg: 'linear-gradient(135deg, rgba(2, 132, 199, 0.18) 0%, rgba(3, 105, 161, 0.06) 100%)',
        iconBorder: 'rgba(2, 132, 199, 0.35)',
        iconColor: '#0284c7',
        glowColor: 'rgba(2, 132, 199, 0.15)'
      }
    case 'delivery':
      return {
        iconBg: 'linear-gradient(135deg, rgba(139, 92, 246, 0.18) 0%, rgba(109, 40, 217, 0.06) 100%)',
        iconBorder: 'rgba(139, 92, 246, 0.35)',
        iconColor: '#7c3aed',
        glowColor: 'rgba(139, 92, 246, 0.15)'
      }
    case 'payment':
    case 'wallet':
      return {
        iconBg: 'linear-gradient(135deg, rgba(13, 148, 136, 0.18) 0%, rgba(15, 118, 110, 0.06) 100%)',
        iconBorder: 'rgba(13, 148, 136, 0.35)',
        iconColor: '#0f766e',
        glowColor: 'rgba(13, 148, 136, 0.15)'
      }
    case 'security':
      return {
        iconBg: 'linear-gradient(135deg, rgba(249, 115, 22, 0.18) 0%, rgba(194, 65, 12, 0.06) 100%)',
        iconBorder: 'rgba(249, 115, 22, 0.35)',
        iconColor: '#ea580c',
        glowColor: 'rgba(249, 115, 22, 0.15)'
      }
    default:
      return {
        iconBg: 'linear-gradient(135deg, rgba(10, 29, 83, 0.12) 0%, rgba(2, 132, 199, 0.05) 100%)',
        iconBorder: 'rgba(10, 29, 83, 0.22)',
        iconColor: '#004b93',
        glowColor: 'rgba(0, 75, 147, 0.12)'
      }
  }
}

function parseNotification(item) {
  const rawMessage = item?.message || item?.body || ''
  let title = item?.title || ''
  let body = ''
  let category = item?.type || 'system'
  let actionLink = item?.action_link || ''

  if (typeof rawMessage === 'string') {
    const trimmed = rawMessage.trim()
    
    // Extract [ACTION_LINK:url] marker if present
    const actionLinkMatch = trimmed.match(/\[ACTION_LINK:(.+?)\]/)
    if (actionLinkMatch) {
      actionLink = actionLinkMatch[1].trim()
    }
    // Remove the ACTION_LINK marker from visible text
    const cleanedMessage = trimmed.replace(/\n?\[ACTION_LINK:.+?\]/g, '').trim()

    const prefixes = [
      { tag: '[Festive Announcement]', cat: 'announcement' },
      { tag: '[Order Update]', cat: 'order' },
      { tag: '[System Alert]', cat: 'system' },
      { tag: '[Payment Notification]', cat: 'payment' },
      { tag: '[Inventory Update]', cat: 'inventory' },
      { tag: '[Delivery Update]', cat: 'delivery' },
      { tag: '[Security Alert]', cat: 'security' }
    ]

    let matched = false
    for (const p of prefixes) {
      if (cleanedMessage.startsWith(p.tag)) {
        category = p.cat
        const clean = cleanedMessage.substring(p.tag.length).trim()
        const lines = clean.split('\n')
        if (!title) title = lines[0] || 'Update'
        body = lines.slice(1).join(' ').trim() || lines[0]
        matched = true
        break
      }
    }

    if (!matched) {
      const lines = cleanedMessage.split('\n')
      if (!title) title = lines[0] || 'Notification'
      body = lines.slice(1).join(' ').trim() || lines[0]
    }
  }

  // Intelligent category detection based on message context
  const lowerText = `${title} ${rawMessage}`.toLowerCase()
  if (lowerText.includes('unblock') || lowerText.includes('lifted') || lowerText.includes('approved')) {
    category = 'approved'
  } else if (lowerText.includes('block') || lowerText.includes('banned') || lowerText.includes('suspended')) {
    category = 'blocked'
  } else if (lowerText.includes('kyc') || lowerText.includes('flagged') || lowerText.includes('document') || lowerText.includes('verification')) {
    category = 'document'
  } else if (lowerText.includes('delivery') || lowerText.includes('dispatch') || lowerText.includes('transit') || lowerText.includes('driver')) {
    category = 'delivery'
  } else if (lowerText.includes('payment') || lowerText.includes('wallet') || lowerText.includes('invoice') || lowerText.includes('refund')) {
    category = 'payment'
  } else if (lowerText.includes('order') || category === 'order') {
    category = 'order'
  } else if (lowerText.includes('security') || lowerText.includes('password') || lowerText.includes('login')) {
    category = 'security'
  } else if (lowerText.includes('festive') || lowerText.includes('offer') || lowerText.includes('announcement') || lowerText.includes('promo')) {
    category = 'announcement'
  }

  const cleanTitle = cleanNotificationText(title) || 'Notification Alert'
  const cleanBody = cleanNotificationText(body) || cleanNotificationText(rawMessage.replace(/\n?\[ACTION_LINK:.+?\]/g, ''))

  return {
    ...item,
    parsedTitle: title || 'Notification Alert',
    parsedBody: body || rawMessage,
    cleanTitle,
    cleanBody,
    computedCategory: category,
    actionLink,
    isUnread: !item?.is_read
  }
}

function formatRelativeTime(dateString) {
  if (!dateString) return ''
  try {
    const now = new Date()
    const past = new Date(dateString)
    const diffMs = now - past
    if (diffMs < 0) return 'Just now'

    const diffSec = Math.floor(diffMs / 1000)
    if (diffSec < 60) return 'Just now'

    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) return `${diffMin}m ago`

    const diffHours = Math.floor(diffMin / 60)
    if (diffHours < 24) return `${diffHours}h ago`

    const diffDays = Math.floor(diffHours / 24)
    if (diffDays === 1) return 'Yesterday'
    if (diffDays < 7) return `${diffDays}d ago`

    return past.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })
  } catch (_) {
    return ''
  }
}

export default function NotificationBell({ userId }) {
  const { settings: lgSettings } = useLiquidGlass()
  const isLiquidGlass = Boolean(lgSettings?.enabled && lgSettings?.applyTo?.notifications !== false)
  const [isOpen, setIsOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)
  const [selectedPromo, setSelectedPromo] = useState(null)
  const dropdownRef = useRef(null)
  const panelRef = useRef(null)
  const isMobile = useMediaQuery('(max-width: 900px)')
  const navigate = useNavigate()

  const loadNotifications = useCallback(async (showSpinner = false) => {
    if (!userId) return
    if (showSpinner) setLoading(true)
    try {
      const data = await fetchNotifications(userId)
      if (Array.isArray(data)) {
        setNotifications(data)
      }
    } catch (err) {
      console.warn('[NotificationBell] Failed to fetch notifications:', err)
    } finally {
      if (showSpinner) setLoading(false)
    }
  }, [userId])

  // Initial fetch and Realtime subscription
  useEffect(() => {
    if (!userId) return

    loadNotifications(true)

    // Supabase Real-time listener on public.notifications table
    let channel = null
    try {
      channel = supabase
        .channel(`header-notifications-${userId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${userId}`
          },
          () => {
            loadNotifications(false)
          }
        )
        .subscribe()
    } catch (err) {
      console.warn('[NotificationBell] Realtime subscription error:', err)
    }

    // Polling fallback every 45s
    const interval = setInterval(() => {
      loadNotifications(false)
    }, 45000)

    return () => {
      clearInterval(interval)
      if (channel) {
        supabase.removeChannel(channel)
      }
    }
  }, [userId, loadNotifications])

  // Click outside and escape key handling
  useEffect(() => {
    if (!isOpen) return

    const handleClickOutside = (e) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target) &&
        (!panelRef.current || !panelRef.current.contains(e.target))
      ) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const parsedList = notifications.map(parseNotification)
  const unreadCount = parsedList.filter(n => n.isUnread).length

  const handleMarkAllRead = async () => {
    if (!userId || unreadCount === 0 || markingAll) return
    setMarkingAll(true)
    try {
      await markAllNotificationsRead(userId)
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })))
    } catch (err) {
      console.warn('[NotificationBell] Mark all as read failed:', err)
    } finally {
      setMarkingAll(false)
    }
  }

  const handleItemClick = async (item) => {
    if (item.isUnread) {
      // Optimistic local update
      setNotifications(prev =>
        prev.map(n => (n.id === item.id ? { ...n, is_read: true } : n))
      )
      try {
        await markNotificationRead(item.id, true)
      } catch (_) {}
    }

    setIsOpen(false)

    // If notification has an action link, open in card modal or external link
    if (item.actionLink) {
      const link = item.actionLink
      const slug = extractPromotionSlug(link)

      // If it's a promotional template link, open on the SAME page in card format!
      if (slug || link.includes('/promotion')) {
        setSelectedPromo({
          slug,
          actionLink: link,
          title: item.parsedTitle || item.cleanTitle || 'Special Promotion'
        })
        return
      }

      // Other external links
      try {
        const url = new URL(link.startsWith('http') ? link : `https://${link}`)
        window.open(url.href, '_blank', 'noopener,noreferrer')
        return
      } catch (_) {
        navigate(link.startsWith('/') ? link : `/${link}`)
        return
      }
    }

    // Deep link navigation based on content
    const msg = (item.message || '').toLowerCase()
    if (msg.includes('order') || item.type === 'order') {
      navigate('/dashboard/orders')
    } else if (msg.includes('wallet') || msg.includes('payment') || item.type === 'payment') {
      navigate('/dashboard/wallet')
    } else if (msg.includes('profile') || msg.includes('kyc')) {
      navigate('/dashboard/profile')
    } else {
      navigate('/dashboard/notifications')
    }

  }

  const handleViewAll = () => {
    setIsOpen(false)
    navigate('/dashboard/notifications')
  }

  return (
    <div ref={dropdownRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      {/* Bell Trigger Button - iOS Liquid Glass */}
      <button
        type="button"
        id="header-notification-bell-btn"
        className="notification-bell-btn btn-glass glass-surface"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(prev => !prev)}
        style={{
          position: 'relative',
          width: isMobile ? 36 : 40,
          height: isMobile ? 36 : 40,
          borderRadius: '50%',
          border: isLiquidGlass
            ? (isOpen ? '1.5px solid var(--lg-tint-color, #0284c7)' : 'var(--lg-border)')
            : (isOpen ? '1.5px solid #004b93' : '1px solid rgba(255, 255, 255, 0.75)'),
          background: isLiquidGlass
            ? 'var(--lg-bg)'
            : (isOpen ? 'rgba(240, 249, 255, 0.85)' : 'rgba(255, 255, 255, 0.55)'),
          backdropFilter: isLiquidGlass ? 'var(--lg-backdrop-filter)' : 'blur(16px)',
          WebkitBackdropFilter: isLiquidGlass ? 'var(--lg-backdrop-filter)' : 'blur(16px)',
          boxShadow: isLiquidGlass
            ? 'var(--lg-shadow)'
            : (isOpen
              ? '0 4px 18px rgba(0, 75, 147, 0.22), 0 0 0 3px rgba(0, 75, 147, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.9)'
              : '0 2px 10px rgba(10, 29, 83, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.85)'),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          padding: 0,
          color: isOpen ? '#004b93' : '#1e293b',
          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
        onMouseEnter={(e) => {
          if (!isOpen) {
            e.currentTarget.style.borderColor = 'rgba(0, 75, 147, 0.35)'
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.85)'
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(10, 29, 83, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.95)'
            e.currentTarget.style.transform = 'translateY(-1px)'
          }
        }}
        onMouseLeave={(e) => {
          if (!isOpen) {
            e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.75)'
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.55)'
            e.currentTarget.style.boxShadow = '0 2px 10px rgba(10, 29, 83, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.85)'
            e.currentTarget.style.transform = 'none'
          }
        }}
      >
        {/* Modern Crisp Bell SVG */}
        <svg
          width={isMobile ? 18 : 20}
          height={isMobile ? 18 : 20}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transition: 'transform 0.2s ease' }}
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>

        {/* Unread Badge / Ping Animation */}
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              minWidth: 19,
              height: 19,
              padding: '0 5px',
              borderRadius: 10,
              background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
              color: '#ffffff',
              fontSize: 11,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid #ffffff',
              boxShadow: '0 2px 6px rgba(220, 38, 38, 0.45)',
              lineHeight: 1
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
            <span
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                borderRadius: 10,
                border: '1.5px solid rgba(239, 68, 68, 0.8)',
                animation: 'bellRipple 2s infinite ease-out'
              }}
            />
          </span>
        )}
      </button>

      <style>{`
        @keyframes bellRipple {
          0% { transform: scale(1); opacity: 0.9; }
          100% { transform: scale(1.6); opacity: 0; }
        }
        .ios27-glass-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .ios27-glass-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .ios27-glass-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(10, 29, 83, 0.15);
          border-radius: 10px;
        }
        .ios27-glass-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(10, 29, 83, 0.28);
        }
      `}</style>

      {/* Dropdown Panel Flyout - Full iOS 27 Liquid Glass Effect with Mobile Portal */}
      {(() => {
        const dropdownPanel = (
          <AnimatePresence>
            {isOpen && (
              <>
                {/* Mobile Backdrop Scrim with Blur to eliminate text collisions */}
                {isMobile && (
                  <motion.div
                    key="notification-mobile-scrim"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setIsOpen(false)}
                    style={{
                      position: 'fixed',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      background: 'rgba(10, 20, 45, 0.45)',
                      backdropFilter: 'blur(8px)',
                      WebkitBackdropFilter: 'blur(8px)',
                      zIndex: 999998
                    }}
                  />
                )}

                <motion.div
                  key="header-notification-dropdown-panel"
                  id="header-notification-dropdown-panel"
                  className="notification-dropdown glass-surface"
                  data-notification-panel="true"
                  ref={panelRef}
                  initial={isMobile ? { opacity: 0, y: -10, scale: 0.96 } : { opacity: 0, y: 12, scale: 0.95, filter: 'blur(10px)' }}
                  animate={isMobile ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                  exit={isMobile ? { opacity: 0, y: -8, scale: 0.96 } : { opacity: 0, y: 10, scale: 0.95, filter: 'blur(8px)' }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  style={{
                    position: isMobile ? 'fixed' : 'absolute',
                    top: isMobile ? 66 : 'calc(100% + 12px)',
                    left: isMobile ? 12 : 'auto',
                    right: isMobile ? 12 : 0,
                    width: isMobile ? 'auto' : 410,
                    maxWidth: isMobile ? 420 : '94vw',
                    margin: isMobile ? '0 auto' : undefined,
                    background: isLiquidGlass
                      ? 'var(--lg-bg)'
                      : (isMobile
                        ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.65) 0%, rgba(255, 255, 255, 0.42) 100%)'
                        : 'linear-gradient(135deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.08) 100%)'),
                    backdropFilter: isLiquidGlass ? 'var(--lg-backdrop-filter)' : 'blur(50px) saturate(220%) contrast(104%)',
                    WebkitBackdropFilter: isLiquidGlass ? 'var(--lg-backdrop-filter)' : 'blur(50px) saturate(220%) contrast(104%)',
                    borderRadius: 24,
                    border: isLiquidGlass
                      ? 'var(--lg-border)'
                      : (isMobile ? '1px solid rgba(255, 255, 255, 0.65)' : '1px solid rgba(255, 255, 255, 0.45)'),
                    boxShadow: isLiquidGlass
                      ? 'var(--lg-shadow)'
                      : (isMobile
                        ? '0 25px 70px -15px rgba(0, 0, 0, 0.4), inset 0 1.5px 0.5px rgba(255, 255, 255, 0.95), inset 0 -1px 1px rgba(255, 255, 255, 0.25)'
                        : '0 30px 80px -15px rgba(10, 29, 83, 0.22), inset 0 1.5px 0.5px rgba(255, 255, 255, 0.85), inset 0 -1px 1px rgba(255, 255, 255, 0.15)'),
                    overflow: 'hidden',
                    zIndex: 999999,
                    display: 'flex',
                    flexDirection: 'column'
                  }}
                >
                  {/* Header Section */}
                  <div
                    style={{
                      padding: isMobile ? '14px 16px' : '16px 20px',
                      borderBottom: isLiquidGlass
                        ? '1px solid rgba(255, 255, 255, 0.2)'
                        : '1px solid rgba(255, 255, 255, 0.25)',
                      background: isLiquidGlass
                        ? 'rgba(255, 255, 255, 0.08)'
                        : (isMobile ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.08)'),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: isMobile ? 16 : 17, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em' }}>
                        Notifications
                      </span>
                      {unreadCount > 0 ? (
                        <span
                          style={{
                            background: 'rgba(239, 68, 68, 0.15)',
                            color: '#dc2626',
                            fontSize: 11,
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: 20,
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                        >
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#dc2626' }} />
                          {unreadCount} new
                        </span>
                      ) : (
                        <span
                          style={{
                            background: 'rgba(255, 255, 255, 0.35)',
                            color: '#334155',
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '3px 9px',
                            borderRadius: 20,
                            border: '1px solid rgba(255, 255, 255, 0.55)',
                            boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.75)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                        >
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          All caught up
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          disabled={markingAll}
                          style={{
                            background: 'rgba(255, 255, 255, 0.4)',
                            border: '1px solid rgba(255, 255, 255, 0.65)',
                            color: '#004b93',
                            fontSize: 11.5,
                            fontWeight: 800,
                            cursor: 'pointer',
                            padding: '5px 10px',
                            borderRadius: 12,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            boxShadow: '0 2px 8px rgba(2, 132, 199, 0.08), inset 0 1px 1px rgba(255, 255, 255, 0.85)',
                            transition: 'all 0.15s ease'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.65)'
                            e.currentTarget.style.transform = 'translateY(-1px)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.4)'
                            e.currentTarget.style.transform = 'none'
                          }}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="18 6 9 17 4 12" />
                          </svg>
                          <span>{markingAll ? 'Marking...' : 'Mark read'}</span>
                        </button>
                      )}

                      {/* Mobile explicit close button */}
                      {isMobile && (
                        <button
                          type="button"
                          onClick={() => setIsOpen(false)}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            border: '1px solid rgba(255, 255, 255, 0.65)',
                            background: 'rgba(255, 255, 255, 0.45)',
                            color: '#334155',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            fontSize: 13,
                            fontWeight: 800,
                            padding: 0,
                            flexShrink: 0,
                            boxShadow: '0 2px 6px rgba(0, 0, 0, 0.06), inset 0 1px 1px #fff'
                          }}
                          title="Close"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Notifications Scrollable List */}
                  <div
                    className="ios27-glass-scrollbar"
                    style={{
                      maxHeight: isMobile ? 'min(50vh, 380px)' : 'min(52vh, 400px)',
                      overflowY: 'auto',
                      padding: '10px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7
                    }}
                  >
                    {loading && parsedList.length === 0 ? (
                      <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b' }}>
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            border: '2.5px solid rgba(2, 132, 199, 0.2)',
                            borderTopColor: '#004b93',
                            animation: 'spin 0.8s linear infinite',
                            margin: '0 auto 12px'
                          }}
                        />
                        <div style={{ fontSize: 13, fontWeight: 700 }}>Loading notifications...</div>
                      </div>
                    ) : parsedList.length === 0 ? (
                      /* Empty State */
                      <div style={{ padding: '44px 24px', textAlign: 'center' }}>
                        <div
                          style={{
                            width: 56,
                            height: 56,
                            borderRadius: '50%',
                            background: 'rgba(255, 255, 255, 0.45)',
                            border: '1px solid rgba(255, 255, 255, 0.75)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            margin: '0 auto 14px',
                            color: '#004b93',
                            boxShadow: '0 8px 20px rgba(10, 29, 83, 0.06), inset 0 1px 1px rgba(255, 255, 255, 0.8)'
                          }}
                        >
                          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                          </svg>
                        </div>
                        <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>
                          No notifications yet
                        </div>
                        <div style={{ fontSize: 12.5, color: '#64748b', maxWidth: 260, margin: '0 auto', lineHeight: 1.4 }}>
                          Order dispatches, wallet receipts, and alerts will appear here in real time.
                        </div>
                      </div>
                    ) : (
                      /* List of items - iOS 27 Liquid Glass Cards */
                      parsedList.slice(0, 8).map((item) => {
                        const theme = getCategoryTheme(item.computedCategory)
                        return (
                          <motion.div
                            key={item.id}
                            className="notification-item glass-surface"
                            whileHover={{ scale: 1.01, y: -1 }}
                            transition={{ duration: 0.15 }}
                            onClick={() => handleItemClick(item)}
                            style={{
                              padding: '12px 14px',
                              borderRadius: 16,
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 12,
                              cursor: 'pointer',
                              background: isLiquidGlass
                                ? (item.isUnread ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.14)')
                                : (item.isUnread
                                  ? (isMobile
                                    ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.65) 0%, rgba(240, 248, 255, 0.38) 100%)'
                                    : 'linear-gradient(135deg, rgba(255, 255, 255, 0.3) 0%, rgba(240, 248, 255, 0.12) 100%)')
                                  : (isMobile
                                    ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.48) 0%, rgba(255, 255, 255, 0.25) 100%)'
                                    : 'linear-gradient(135deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.05) 100%)')),
                              backdropFilter: isLiquidGlass ? 'blur(10px)' : undefined,
                              WebkitBackdropFilter: isLiquidGlass ? 'blur(10px)' : undefined,
                              border: isLiquidGlass
                                ? (item.isUnread ? '1px solid rgba(255, 255, 255, 0.55)' : '1px solid rgba(255, 255, 255, 0.35)')
                                : (item.isUnread
                                  ? '1px solid rgba(2, 132, 199, 0.35)'
                                  : '1px solid rgba(255, 255, 255, 0.55)'),
                              boxShadow: isLiquidGlass
                                ? '0 4px 16px -2px rgba(0, 0, 0, 0.08), inset 0 1px 1px rgba(255, 255, 255, 0.7)'
                                : (item.isUnread
                                  ? '0 4px 16px -2px rgba(2, 132, 199, 0.1), inset 0 1px 1px rgba(255, 255, 255, 0.85), inset 0 -1px 0 rgba(255, 255, 255, 0.15)'
                                  : '0 4px 12px -2px rgba(10, 29, 83, 0.03), inset 0 1px 1px rgba(255, 255, 255, 0.7), inset 0 -1px 0 rgba(255, 255, 255, 0.1)'),
                              position: 'relative',
                              transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = item.isUnread
                                ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.5) 0%, rgba(224, 242, 254, 0.28) 100%)'
                                : 'linear-gradient(135deg, rgba(255, 255, 255, 0.35) 0%, rgba(255, 255, 255, 0.15) 100%)'
                              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.7)'
                              e.currentTarget.style.boxShadow = '0 8px 24px -4px rgba(10, 29, 83, 0.1), inset 0 1px 1.5px rgba(255, 255, 255, 0.95)'
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = item.isUnread
                                ? isMobile
                                  ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.65) 0%, rgba(240, 248, 255, 0.38) 100%)'
                                  : 'linear-gradient(135deg, rgba(255, 255, 255, 0.3) 0%, rgba(240, 248, 255, 0.12) 100%)'
                                : isMobile
                                  ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.48) 0%, rgba(255, 255, 255, 0.25) 100%)'
                                  : 'linear-gradient(135deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.05) 100%)'
                              e.currentTarget.style.borderColor = item.isUnread
                                ? 'rgba(2, 132, 199, 0.35)'
                                : '1px solid rgba(255, 255, 255, 0.55)'
                              e.currentTarget.style.boxShadow = item.isUnread
                                ? '0 4px 16px -2px rgba(2, 132, 199, 0.1), inset 0 1px 1px rgba(255, 255, 255, 0.85), inset 0 -1px 0 rgba(255, 255, 255, 0.15)'
                                : '0 4px 12px -2px rgba(10, 29, 83, 0.03), inset 0 1px 1px rgba(255, 255, 255, 0.7), inset 0 -1px 0 rgba(255, 255, 255, 0.1)'
                            }}
                          >
                            {/* Category Frosted Glass Capsule Icon */}
                            <div
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 12,
                                background: theme.iconBg,
                                border: `1px solid ${theme.iconBorder}`,
                                color: theme.iconColor,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                marginTop: 1,
                                boxShadow: `0 3px 10px ${theme.glowColor}, inset 0 1px 0 rgba(255, 255, 255, 0.8)`
                              }}
                            >
                              <NotificationCategoryIcon category={item.computedCategory} size={19} />
                            </div>

                            {/* Content */}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 3 }}>
                                <span
                                  style={{
                                    fontSize: 13.5,
                                    fontWeight: item.isUnread ? 800 : 600,
                                    color: item.isUnread ? '#0f172a' : '#1e293b',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    letterSpacing: '-0.01em'
                                  }}
                                >
                                  {item.cleanTitle}
                                </span>
                                <span
                                  style={{
                                    fontSize: 11,
                                    color: '#64748b',
                                    fontWeight: 600,
                                    flexShrink: 0
                                  }}
                                >
                                  {formatRelativeTime(item.created_at)}
                                </span>
                              </div>

                              <div
                                style={{
                                  fontSize: 12,
                                  color: item.isUnread ? '#334155' : '#475569',
                                  lineHeight: 1.42,
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                  fontWeight: item.isUnread ? 500 : 400
                                }}
                              >
                                {item.cleanBody}
                              </div>

                              {/* Promotional Action Button */}
                              {item.actionLink && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleItemClick(item)
                                  }}
                                  style={{
                                    marginTop: 8,
                                    padding: '6px 14px',
                                    borderRadius: 10,
                                    border: '1px solid rgba(255, 255, 255, 0.65)',
                                    background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.16) 0%, rgba(255, 255, 255, 0.35) 100%)',
                                    color: '#004b93',
                                    fontSize: 11.5,
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    boxShadow: '0 4px 12px rgba(2, 132, 199, 0.12), inset 0 1px 1px rgba(255, 255, 255, 0.95)',
                                    transition: 'all 0.2s ease',
                                    letterSpacing: '-0.01em'
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.background = 'linear-gradient(135deg, rgba(2, 132, 199, 0.25) 0%, rgba(255, 255, 255, 0.45) 100%)'
                                    e.currentTarget.style.borderColor = 'rgba(2, 132, 199, 0.4)'
                                    e.currentTarget.style.transform = 'translateY(-1px)'
                                    e.currentTarget.style.boxShadow = '0 6px 18px rgba(2, 132, 199, 0.18), inset 0 1px 1px #fff'
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.background = 'linear-gradient(135deg, rgba(2, 132, 199, 0.16) 0%, rgba(255, 255, 255, 0.35) 100%)'
                                    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.65)'
                                    e.currentTarget.style.transform = 'none'
                                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(2, 132, 199, 0.12), inset 0 1px 1px rgba(255, 255, 255, 0.95)'
                                  }}
                                >
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                                    <polyline points="15 3 21 3 21 9" />
                                    <line x1="10" y1="14" x2="21" y2="3" />
                                  </svg>
                                  <span>View Promotion</span>
                                  <span style={{ fontSize: 13 }}>→</span>
                                </button>
                              )}
                            </div>

                            {/* Unread indicator glass dot */}
                            {item.isUnread && (
                              <span
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  background: 'linear-gradient(135deg, #0284c7 0%, #004b93 100%)',
                                  border: '2px solid rgba(255, 255, 255, 0.95)',
                                  boxShadow: '0 0 8px rgba(2, 132, 199, 0.5)',
                                  marginTop: 6,
                                  flexShrink: 0
                                }}
                              />
                            )}
                          </motion.div>
                        )
                      })
                    )}
                  </div>

                  {/* Footer Action */}
                  <div
                    style={{
                      padding: '12px 18px',
                      borderTop: isLiquidGlass ? '1px solid rgba(255, 255, 255, 0.18)' : '1px solid rgba(255, 255, 255, 0.2)',
                      background: isLiquidGlass ? 'rgba(255, 255, 255, 0.05)' : (isMobile ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.06)'),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <button
                      type="button"
                      onClick={handleViewAll}
                      style={{
                        background: isLiquidGlass
                          ? 'rgba(255, 255, 255, 0.22)'
                          : (isMobile
                            ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.6) 0%, rgba(255, 255, 255, 0.35) 100%)'
                            : 'linear-gradient(135deg, rgba(255, 255, 255, 0.25) 0%, rgba(255, 255, 255, 0.08) 100%)'),
                        backdropFilter: isLiquidGlass ? 'blur(10px)' : undefined,
                        WebkitBackdropFilter: isLiquidGlass ? 'blur(10px)' : undefined,
                        border: isLiquidGlass ? '1px solid rgba(255, 255, 255, 0.55)' : '1px solid rgba(255, 255, 255, 0.65)',
                        color: '#004b93',
                        fontSize: 12.5,
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '7px 16px',
                        borderRadius: 14,
                        boxShadow: isLiquidGlass
                          ? '0 4px 16px rgba(0, 0, 0, 0.06), inset 0 1px 1.5px rgba(255, 255, 255, 0.85)'
                          : '0 4px 16px rgba(10, 29, 83, 0.05), inset 0 1px 1.5px rgba(255, 255, 255, 0.95)',
                        transition: 'all 0.2s ease'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'linear-gradient(135deg, rgba(255, 255, 255, 0.65) 0%, rgba(255, 255, 255, 0.35) 100%)'
                        e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.85)'
                        e.currentTarget.style.transform = 'translateY(-1px)'
                        e.currentTarget.style.boxShadow = '0 6px 22px rgba(2, 132, 199, 0.15), inset 0 1px 1.5px #fff'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = isMobile
                          ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.6) 0%, rgba(255, 255, 255, 0.35) 100%)'
                          : 'linear-gradient(135deg, rgba(255, 255, 255, 0.25) 0%, rgba(255, 255, 255, 0.08) 100%)'
                        e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.65)'
                        e.currentTarget.style.transform = 'none'
                        e.currentTarget.style.boxShadow = '0 4px 16px rgba(10, 29, 83, 0.05), inset 0 1px 1.5px rgba(255, 255, 255, 0.85)'
                      }}
                    >
                      <span>View all notifications in Dashboard</span>
                      <span style={{ fontSize: 14, transition: 'transform 0.15s ease' }}>→</span>
                    </button>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        )

        return isMobile && typeof document !== 'undefined'
          ? createPortal(dropdownPanel, document.body)
          : dropdownPanel
      })()}

      {/* Global In-Page Promotion Card Modal View */}
      <PromotionCardModal
        isOpen={Boolean(selectedPromo)}
        onClose={() => setSelectedPromo(null)}
        slug={selectedPromo?.slug}
        actionLink={selectedPromo?.actionLink}
      />
    </div>
  )
}
