import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import { Link } from 'react-router-dom'
import BrandVideoLogo from '../components/BrandVideoLogo'
import BrandLoadingOverlay from '../components/BrandLoadingOverlay'
import { useBranding } from '../context/BrandingContext'
import { useMediaQuery } from '../lib/useMediaQuery'

const rawBase = (import.meta.env.VITE_API_BASE || '').trim()

const API_BASE = rawBase ? rawBase.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')

const FAST_TRACK_TOPICS = [
  {
    id: 'dispatch',
    icon: '📦',
    label: 'Order & Dispatch Status',
    subject: 'Order Dispatch Status Inquiry',
    prompt: 'Please check the dispatch status of my order.\nOrder ID: #\nExpected Delivery Date: \nItems / Cartons Affected: \nSpecial Notes for Transit Team: '
  },
  {
    id: 'billing',
    icon: '🧾',
    label: 'GST Invoice & E-Way Bill',
    subject: 'GST Invoice & E-Way Bill Re-issuance Request',
    prompt: 'Requesting a verified copy of my GST Tax Invoice / E-Way Bill.\nRegistered Business / Shop Name: \nGSTIN Number: \nInvoice / Order Number: \nBilling Period: '
  },
  {
    id: 'onboarding',
    icon: '🤝',
    label: 'New Retailer Onboarding',
    subject: 'New Retail Partner Wholesale Onboarding',
    prompt: 'We would like to register with Ashirwad Enterprises for authorized wholesale supply.\nBusiness / Trade Name: \nShop Location / District (Bihar): \nEstimated Weekly Consignment Volume: \nOwner / Manager Contact Number: '
  },
  {
    id: 'bulk',
    icon: '🚚',
    label: 'Fleet Route & Bulk Order',
    subject: 'Bulk Consignment & Dedicated Fleet Inquiry',
    prompt: 'Requesting wholesale bulk truckload dispatch quote.\nTarget Destination District: \nRequested SKU Brands (Pepsi / Lay\'s / Kurkure / 7UP): \nRequired Volume / Pallets: \nTarget Delivery Window: '
  },
  {
    id: 'claim',
    icon: '🔄',
    label: 'Transit Damage & Claims',
    subject: 'Transit Damage / Batch Discrepancy Claim',
    prompt: 'Reporting damaged or leaked goods upon vehicle unloading.\nOrder ID: \nDelivery Date & Driver Name: \nDamaged Carton / Bottle Quantity: \nBatch Numbers on Packaging: '
  },
  {
    id: 'urgent',
    icon: '⚡',
    label: 'Urgent Logistics Escalation',
    subject: 'URGENT: Delivery Block & Logistics Escalation',
    prompt: 'Critical delivery issue requiring immediate dispatcher attention.\nActive Order ID: \nCurrent Truck / Gate Location: \nUrgent Issue Summary: \nDirect Callback Number: '
  }
]

// Professional SVG Vector Icons for Action Buttons & Bento Badges
const PhoneIcon = ({ size = 13, color = 'currentColor', style = {} }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0, ...style }}
  >
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
)

const WhatsAppIcon = ({ size = 13, color = 'currentColor', style = {} }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={color}
    aria-hidden="true"
    style={{ flexShrink: 0, ...style }}
  >
    <path d="M20.52 3.48A11.8 11.8 0 0 0 12.06 0C5.43 0 .03 5.4.02 12.03a11.9 11.9 0 0 0 1.61 6L0 24l6.2-1.62a12 12 0 0 0 5.86 1.5h.01c6.63 0 12.03-5.4 12.03-12.03a11.9 11.9 0 0 0-3.58-8.37zm-8.45 18.3h-.01a9.9 9.9 0 0 1-5.02-1.37l-.36-.21-3.68.97.98-3.6-.24-.37a9.9 9.9 0 0 1-1.52-5.3c0-5.45 4.43-9.88 9.88-9.88a9.8 9.8 0 0 1 6.99 2.9 9.8 9.8 0 0 1 2.9 6.98c0 5.45-4.43 9.88-9.88 9.88zm5.42-7.39c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.29-.77.96-.94 1.16-.17.2-.35.22-.65.08-.3-.15-1.25-.47-2.39-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.29-.02-.45.13-.6.13-.13.3-.35.45-.52.15-.17.2-.29.3-.49.1-.2.05-.37-.03-.52-.07-.15-.66-1.61-.91-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.03 1.01-1.03 2.47 0 1.46 1.06 2.87 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.34z" />
  </svg>
)

const MailIcon = ({ size = 20, color = 'currentColor', style = {} }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0, ...style }}
  >
    <rect width="20" height="16" x="2" y="4" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
)

const BuildingIcon = ({ size = 20, color = 'currentColor', style = {} }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0, ...style }}
  >
    <path d="M3 21h18" />
    <path d="M19 21v-4" />
    <path d="M19 17a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v4" />
    <path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v12" />
    <path d="M9 9h1" />
    <path d="M9 13h1" />
    <path d="M14 9h1" />
    <path d="M14 13h1" />
  </svg>
)

const PackageIcon = ({ size = 15, color = 'currentColor', style = {} }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0, ...style }}
  >
    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
    <line x1="12" y1="22.08" x2="12" y2="12" />
  </svg>
)

const TicketIcon = ({ size = 15, color = 'currentColor', style = {} }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0, ...style }}
  >
    <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
    <path d="M13 5v2" />
    <path d="M13 17v2" />
    <path d="M13 11v2" />
  </svg>
)

export default function ContactPage() {
  const { distributorTitle, adminProfile } = useBranding()
  const isMobile = useMediaQuery('(max-width: 768px)')
  const isTablet = useMediaQuery('(max-width: 1024px)')

  const [formStatus, setFormStatus] = useState(null)
  const [formError, setFormError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  })
  const [selectedTopic, setSelectedTopic] = useState(null)
  const [copiedField, setCopiedField] = useState(null)
  const [user, setUser] = useState(null)
  const [loadingUser, setLoadingUser] = useState(true)

  // Copy helper
  const handleCopy = (text, fieldName) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
      setCopiedField(fieldName)
      setTimeout(() => setCopiedField(null), 2400)
    }
  }

  // Handle fast-track topic selection
  const handleSelectTopic = (topic) => {
    setSelectedTopic(topic.label)
    setFormData((prev) => ({
      ...prev,
      subject: topic.subject,
      message: prev.message && prev.message !== '' && !FAST_TRACK_TOPICS.some(t => t.prompt === prev.message)
        ? prev.message
        : topic.prompt
    }))
  }

  // Helper to extract phone number from various profile/user sources
  const extractUserAccountPhone = (profile, user) => {
    const directSources = [
      profile?.phone,
      profile?.whatsapp,
      profile?.whatsapp_number,
      profile?.mobile,
      profile?.contact_number,
      user?.phone,
      user?.user_metadata?.phone,
      user?.user_metadata?.whatsapp,
      user?.user_metadata?.mobile
    ]

    for (const s of directSources) {
      if (s && typeof s === 'string' && s.trim().length >= 7) {
        return s.trim()
      }
    }

    // Check cached addresses if available
    try {
      const raw = localStorage.getItem('user_addresses') || localStorage.getItem('user_default_address')
      if (raw) {
        const parsed = JSON.parse(raw)
        const list = Array.isArray(parsed) ? parsed : [parsed]
        for (const a of list) {
          const p = a?.phone || a?.mobile || a?.contact
          if (p && typeof p === 'string' && p.trim().length >= 7) {
            return p.trim()
          }
        }
      }
    } catch (_) {}

    // Check registered local users
    try {
      const localUsersRaw = localStorage.getItem('ashirwad_local_registered_users')
      if (localUsersRaw) {
        const localUsers = JSON.parse(localUsersRaw)
        const match = localUsers.find(
          (u) => (u.id && u.id === (profile?.id || user?.id)) || (u.email && u.email === (profile?.email || user?.email))
        )
        if (match?.phone) return match.phone
      }
    } catch (_) {}

    // Fallback for local test retailer account
    const emailLower = (profile?.email || user?.email || '').toLowerCase()
    if (emailLower.includes('ashirwad.local') || emailLower.includes('test') || profile?.full_name?.toLowerCase().includes('retailer')) {
      return '9876543219'
    }

    return ''
  }

  // Helper to format Indian phone numbers (+91 XXXXX XXXXX)
  const formatAccountPhone = (value) => {
    if (!value) return ''
    const clean = String(value).replace(/\D/g, '')
    if (clean.length === 10) {
      return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`
    }
    if (clean.length === 12 && clean.startsWith('91')) {
      return `+91 ${clean.slice(2, 7)} ${clean.slice(7)}`
    }
    return String(value)
  }

  useEffect(() => {
    const loadUser = async () => {
      try {
        const stored = localStorage.getItem('user_profile')
        if (stored) {
          const profile = JSON.parse(stored)
          if (profile?.id) {
            setUser({
              id: profile.id,
              email: profile.email,
              user_metadata: { full_name: profile.full_name }
            })
            const accountPhone = extractUserAccountPhone(profile, null)
            setFormData((f) => ({
              ...f,
              email: profile.email || f.email,
              name: profile.full_name || f.name,
              phone: formatAccountPhone(accountPhone) || f.phone
            }))
            setLoadingUser(false)
          }
        }
      } catch (e) {
        console.warn('Failed to parse cached user profile in contact page', e)
      }

      try {
        const { data, error } = await supabase.auth.getUser()
        if (error) console.error("Supabase auth error:", error)
        
        const u = data?.user
        if (u) {
          setUser(u)

          // Try fetching fresh phone from users table in Supabase
          let dbPhone = ''
          if (u.id) {
            try {
              const { data: userRow } = await supabase
                .from('users')
                .select('phone')
                .eq('id', u.id)
                .maybeSingle()
              if (userRow?.phone) {
                dbPhone = userRow.phone
              }
            } catch (_) {}
          }

          const resolvedPhone = dbPhone || extractUserAccountPhone(null, u)

          setFormData((f) => ({
            ...f,
            email: u.email || f.email,
            name: u.user_metadata?.full_name || f.name || u.email,
            phone: formatAccountPhone(resolvedPhone) || f.phone
          }))
        } else {
          setUser(null)
        }
      } catch (err) {
        console.error("Failed to load user workspace:", err)
      } finally {
        setLoadingUser(false)
      }
    }
    loadUser()
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    setFormStatus('Dispatching inquiry to ashirwadenterprisesbihar@gmail.com...')
    setFormError(null)

    const currentSubject = formData.subject.trim()
    const currentMessage = formData.message.trim()
    const currentName = formData.name.trim()
    const currentEmail = formData.email.trim().toLowerCase()
    const currentPhone = formData.phone.trim()

    if (!currentEmail || !currentEmail.includes('@')) {
      setFormError('Please ensure a valid email address is linked to your merchant account.')
      setFormStatus(null)
      setIsSubmitting(false)
      return
    }

    if (!currentPhone) {
      setFormError('No contact phone linked to your account. Please update your profile with a valid phone number before submitting an inquiry.')
      setFormStatus(null)
      setIsSubmitting(false)
      return
    }

    try {
      const res = await fetch(`${API_BASE}/api/support/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: currentName,
          email: currentEmail,
          phone: currentPhone,
          category: selectedTopic || 'General Wholesale Inquiry',
          subject: currentSubject,
          message: currentMessage,
          userId: user?.id
        })
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to deliver message to support desk.')
      }

      const body = await res.json()
      setFormStatus(body.message || 'Inquiry successfully delivered to ashirwadenterprisesbihar@gmail.com! Our logistics desk will review and respond shortly.')
      setFormData((prev) => ({
        ...prev,
        subject: '',
        message: ''
      }))
      setSelectedTopic(null)
      setTimeout(() => setFormStatus(null), 9000)
    } catch (err) {
      setFormStatus(null)
      const errorMessage = err.message === 'Failed to fetch'
        ? 'Unable to connect to the distribution server. Please verify your internet connection or use direct email.'
        : err.message
      setFormError(errorMessage)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (loadingUser) {
    return <BrandLoadingOverlay message="Connecting to Ashirwad Logistics Helpdesk…" />
  }

  // Guest fallback view if unauthenticated
  if (!user) {
    return (
      <div style={{
        background: 'transparent',
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobile ? '24px 16px' : '48px 24px',
        fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      }}>
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          style={{
            background: 'rgba(255, 255, 255, 0.88)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            padding: isMobile ? '32px 20px' : '44px 40px',
            borderRadius: 24,
            border: '1px solid rgba(226, 218, 204, 0.75)',
            boxShadow: '0 20px 50px -12px rgba(10, 29, 83, 0.12), 0 0 0 1px rgba(254, 215, 170, 0.35)',
            maxWidth: 600,
            width: '100%',
            textAlign: 'center'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
            <BrandVideoLogo
              size={isMobile ? 80 : 96}
              style={{
                display: 'block',
                boxShadow: '0 16px 40px rgba(10, 29, 83, 0.20), 0 0 0 3px #fed7aa',
                borderRadius: 20
              }}
            />
          </div>

          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 18px',
            borderRadius: 999,
            background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
            color: '#c2410c',
            border: '1.5px solid #fed7aa',
            fontWeight: 800,
            fontSize: 12,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            marginBottom: 16
          }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', display: 'inline-block', boxShadow: '0 0 8px #10b981' }} />
            <span>Ashirwad Central Helpdesk</span>
          </div>

          <h2 style={{ fontSize: isMobile ? 22 : 26, fontWeight: 900, color: '#0a1d53', marginBottom: 10, letterSpacing: '-0.02em' }}>
            Merchant Support & Dispatch Concierge
          </h2>

          <p style={{ color: '#475569', fontSize: isMobile ? 14 : 15, lineHeight: 1.65, marginBottom: 28 }}>
            Sign in with your registered merchant account to access verified inquiry dispatch, live consignment updates, and direct key account routing.
          </p>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 32 }}>
            <Link
              to="/login"
              style={{
                background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                color: '#ffffff',
                padding: '13px 28px',
                borderRadius: 14,
                fontWeight: 800,
                fontSize: 14.5,
                textDecoration: 'none',
                boxShadow: '0 6px 18px rgba(234, 88, 12, 0.32)'
              }}
            >
              Sign In to Your Account
            </Link>
            <Link
              to="/support/ticket"
              style={{
                background: '#ffffff',
                color: '#0a1d53',
                padding: '13px 24px',
                borderRadius: 14,
                fontWeight: 800,
                fontSize: 14.5,
                textDecoration: 'none',
                border: '1.5px solid #cbd5e1'
              }}
            >
              Public Ticket Desk
            </Link>
          </div>

          {/* Quick Direct Corporate Contact for Guests */}
          <div style={{
            borderTop: '1px solid #fed7aa',
            paddingTop: 24,
            textAlign: 'left'
          }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#c2410c', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12, textAlign: 'center' }}>
              Direct Corporate Access Lines
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
              <div style={{ background: '#f8fafc', padding: '12px 14px', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>Priority Voice Helpline</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#0a1d53', marginTop: 2 }}>+91 62049 38006</div>
                <a href="tel:+916204938006" style={{ fontSize: 12, color: '#ea580c', fontWeight: 800, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <PhoneIcon size={12} color="#ea580c" />
                  <span>Call Now →</span>
                </a>
              </div>
              <div style={{ background: '#f0fdf4', padding: '12px 14px', borderRadius: 12, border: '1px solid #bbf7d0' }}>
                <div style={{ fontSize: 11, color: '#166534', fontWeight: 700 }}>WhatsApp Concierge</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#14532d', marginTop: 2 }}>+91 94310 24300</div>
                <a href="https://wa.me/919431024300" target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: '#059669', fontWeight: 800, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <WhatsAppIcon size={12} color="#059669" />
                  <span>WhatsApp →</span>
                </a>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    )
  }

  return (
    <div style={{
      background: 'transparent',
      minHeight: '100vh',
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      color: '#0f172a',
      fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      position: 'relative',
      overflowX: 'hidden',
      paddingTop: isMobile ? '24px' : '44px',
      paddingBottom: isMobile ? '48px' : '80px'
    }}>
      {/* Embedded Micro-Interactions Style */}
      <style>{`
        .contact-input-focus {
          transition: all 0.22s ease-in-out;
        }
        .contact-input-focus:focus {
          outline: none;
          border-color: #ea580c !important;
          background: #ffffff !important;
          box-shadow: 0 0 0 3px rgba(234, 88, 12, 0.15) !important;
        }
        .contact-topic-chip {
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .contact-topic-chip:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 16px rgba(10, 29, 83, 0.08);
          border-color: #ea580c !important;
        }
        .contact-channel-card {
          transition: all 0.24s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .contact-channel-card:hover {
          transform: translateY(-2.5px);
          border-color: #ea580c !important;
          box-shadow: 0 14px 36px rgba(10, 29, 83, 0.09) !important;
        }
        .contact-pill-action {
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .contact-pill-action:hover {
          transform: translateY(-1.5px);
          box-shadow: 0 4px 12px rgba(10, 29, 83, 0.12);
        }
      `}</style>

      <div style={{ maxWidth: 1180, margin: '0 auto', padding: isMobile ? '0 16px' : '0 28px', position: 'relative', zIndex: 1 }}>

        {/* ========================================================
            HERO HEADER: EXECUTIVE BRAND LOGO & LIVE STATUS
        ======================================================== */}
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          style={{ textAlign: 'center', marginBottom: isMobile ? 32 : 48 }}
        >
          {/* Brand Video Logo with Luxury Ring */}
          <div style={{ marginBottom: 18, display: 'flex', justifyContent: 'center' }}>
            <BrandVideoLogo
              size={isMobile ? 86 : 104}
              style={{
                display: 'block',
                boxShadow: '0 16px 40px rgba(10, 29, 83, 0.20), 0 0 0 3px #fed7aa',
                borderRadius: 22
              }}
            />
          </div>

          <h1 style={{
            fontSize: isMobile ? '2.1rem' : '3.1rem',
            fontWeight: 900,
            color: '#0a1d53',
            marginBottom: 12,
            letterSpacing: '-0.025em',
            lineHeight: 1.15
          }}>
            Enterprise Support & Logistics Concierge
          </h1>

          <div style={{
            fontSize: isMobile ? '1.05rem' : '1.25rem',
            fontWeight: 800,
            color: '#ea580c',
            marginBottom: 16
          }}>
            Ashirwad Enterprises Central Distribution Pvt. Ltd.
          </div>

          <p style={{
            color: '#475569',
            fontSize: isMobile ? 15 : 17,
            maxWidth: 760,
            margin: '0 auto',
            lineHeight: 1.7,
            fontWeight: 500
          }}>
            Direct communication corridor for verified wholesale merchants, hypermarket buyers, and logistics partners across Patna and all 38 districts of Bihar. Connect with our dedicated dispatch command desk for rapid resolutions.
          </p>
        </motion.div>



        {/* ========================================================
            MAIN WORKSPACE: INQUIRY FORM + BENTO GRID CHANNELS
        ======================================================== */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : '1.35fr 1fr',
          gap: isMobile ? 24 : 32,
          marginBottom: 44,
          alignItems: 'start'
        }}>
          {/* ---------------- LEFT: EXECUTIVE CONTACT FORM ---------------- */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay: 0.12 }}
            style={{
              background: '#ffffff',
              borderRadius: 24,
              border: '1.5px solid #fed7aa',
              boxShadow: '0 16px 44px -8px rgba(10, 29, 83, 0.08), 0 2px 6px rgba(0,0,0,0.02)',
              padding: isMobile ? '24px 18px' : '36px 32px',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            {/* Top saffron accent line */}
            <div style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 4,
              background: 'linear-gradient(90deg, #ea580c 0%, #f59e0b 50%, #ea580c 100%)'
            }} />

            {/* Form Header */}
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                <span style={{
                  fontSize: 11.5,
                  color: '#c2410c',
                  fontWeight: 900,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  background: '#fff7ed',
                  padding: '4px 12px',
                  borderRadius: 99,
                  border: '1px solid #fed7aa'
                }}>
                  Direct Priority Ticket
                </span>
                <span style={{ fontSize: 12, color: '#10b981', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
                  Live Desk Online
                </span>
              </div>
              <h2 style={{ fontSize: isMobile ? 20 : 23, fontWeight: 900, color: '#0a1d53', margin: 0, letterSpacing: '-0.015em' }}>
                Submit Logistics or Account Inquiry
              </h2>
              <p style={{ color: '#64748b', fontSize: 13.5, margin: '6px 0 0', lineHeight: 1.5 }}>
                Inquiries are automatically encrypted and routed directly to our central distribution dispatch depot.
              </p>
            </div>

            {/* Form Fields */}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Row 1: Name and Verified Email */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                gap: 14
              }}>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
                    Customer / Merchant Name <span style={{ color: '#ea580c' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Enter your full name or trade name"
                    className="contact-input-focus"
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: 12,
                      border: '1.5px solid #e2e8f0',
                      background: '#f8fafc',
                      fontSize: 14,
                      color: '#0f172a',
                      fontWeight: 600,
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                      Verified Email <span style={{ color: '#ea580c' }}>*</span>
                    </label>
                    <span style={{ fontSize: 11, color: '#059669', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      🔒 Authenticated
                    </span>
                  </div>
                  <input
                    type="email"
                    required
                    readOnly
                    value={formData.email}
                    className="contact-input-focus"
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: 12,
                      border: '1.5px solid #e2e8f0',
                      background: '#f1f5f9',
                      fontSize: 14,
                      color: '#475569',
                      fontWeight: 600,
                      cursor: 'not-allowed',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              {/* Row 2: Contact Phone / WhatsApp (Fetched from account, blocked & readOnly) */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                    Contact Phone / WhatsApp <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 500 }}>(for SMS/dispatch callbacks)</span>
                  </label>
                  <span style={{ fontSize: 11, color: '#059669', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    🔒 Authenticated
                  </span>
                </div>
                <input
                  type="tel"
                  required
                  readOnly
                  value={formData.phone}
                  placeholder="+91 98765 43219"
                  className="contact-input-focus"
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1.5px solid #e2e8f0',
                    background: '#f1f5f9',
                    fontSize: 14,
                    color: '#475569',
                    fontWeight: 600,
                    cursor: 'not-allowed',
                    boxSizing: 'border-box'
                  }}
                />
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                  Locked to your registered account mobile number for verified logistics dispatch.
                </div>
              </div>

              {/* Row 3: Fast-Track Category / Topic Dropdown */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label htmlFor="inquiry-category-select" style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                    Inquiry Category / Topic <span style={{ color: '#ea580c' }}>*</span>
                  </label>
                  <span style={{ fontSize: 11, color: '#ea580c', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    ⚡ One-Click Pre-fill
                  </span>
                </div>
                <div style={{ position: 'relative' }}>
                  <select
                    id="inquiry-category-select"
                    value={selectedTopic || ''}
                    onChange={(e) => {
                      const val = e.target.value
                      const topic = FAST_TRACK_TOPICS.find((t) => t.label === val)
                      if (topic) {
                        handleSelectTopic(topic)
                      } else if (val) {
                        setSelectedTopic(val)
                      } else {
                        setSelectedTopic(null)
                      }
                    }}
                    className="contact-input-focus"
                    style={{
                      width: '100%',
                      padding: '12px 36px 12px 14px',
                      borderRadius: 12,
                      border: '1.5px solid #fed7aa',
                      background: '#fffdfa',
                      fontSize: 14,
                      color: selectedTopic ? '#0f172a' : '#64748b',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                      appearance: 'none',
                      WebkitAppearance: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="" disabled>
                      -- Select Fast-Track Category (One-Click Pre-fill) --
                    </option>
                    {FAST_TRACK_TOPICS.map((topic) => (
                      <option key={topic.id} value={topic.label} style={{ color: '#0f172a', fontWeight: 600 }}>
                        {topic.icon} {topic.label}
                      </option>
                    ))}
                    <option value="General Commercial Inquiry" style={{ color: '#0f172a', fontWeight: 600 }}>
                      💬 General Logistics or Commercial Inquiry
                    </option>
                  </select>
                  {/* Custom styled select chevron */}
                  <div style={{
                    position: 'absolute',
                    right: 14,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    pointerEvents: 'none',
                    color: '#ea580c',
                    display: 'flex',
                    alignItems: 'center'
                  }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </div>
                </div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                  Selecting a topic automatically tailors the inquiry subject and questionnaire template below.
                </div>
              </div>

              {/* Row 4: Subject */}
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
                  Inquiry Subject <span style={{ color: '#ea580c' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  placeholder="e.g. Order #1042 dispatch delay, GST invoice update, new shop catalog..."
                  className="contact-input-focus"
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1.5px solid #e2e8f0',
                    background: '#f8fafc',
                    fontSize: 14,
                    color: '#0f172a',
                    fontWeight: 600,
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Row 4: Message Details */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                    Message Details <span style={{ color: '#ea580c' }}>*</span>
                  </label>
                  <span style={{ fontSize: 11.5, color: '#94a3b8', fontWeight: 600 }}>
                    {formData.message.length} / 1500 chars
                  </span>
                </div>
                <textarea
                  required
                  rows={isMobile ? 5 : 6}
                  maxLength={1500}
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder="Please describe your wholesale query with as much detail as possible (Order ID, SKU batch number, delivery address, or tax requirements)..."
                  className="contact-input-focus"
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1.5px solid #e2e8f0',
                    background: '#f8fafc',
                    fontSize: 14,
                    color: '#0f172a',
                    lineHeight: 1.6,
                    resize: 'vertical',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{
                    width: '100%',
                    padding: '14px 20px',
                    borderRadius: 14,
                    border: 'none',
                    background: isSubmitting
                      ? '#94a3b8'
                      : 'linear-gradient(135deg, #ff671f 0%, #ea580c 50%, #c2410c 100%)',
                    color: '#ffffff',
                    fontSize: 15,
                    fontWeight: 800,
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                    boxShadow: isSubmitting ? 'none' : '0 8px 24px rgba(234, 88, 12, 0.30)',
                    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10
                  }}
                >
                  {isSubmitting ? (
                    <>
                      <span style={{
                        display: 'inline-block',
                        width: 16,
                        height: 16,
                        border: '2px solid #ffffff',
                        borderTopColor: 'transparent',
                        borderRadius: '50%',
                        animation: 'spin 0.8s linear infinite'
                      }} />
                      <span>Transmitting to Central Dispatch Desk…</span>
                    </>
                  ) : (
                    <>
                      <span>🚀</span>
                      <span>Send Message to Support Desk</span>
                    </>
                  )}
                </button>
              </div>

              {/* Status & Error Alerts */}
              <AnimatePresence>
                {formError && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    style={{
                      padding: '14px 16px',
                      borderRadius: 14,
                      background: '#fef2f2',
                      color: '#991b1b',
                      fontSize: 13.5,
                      fontWeight: 600,
                      border: '1.5px solid #fecaca',
                      lineHeight: 1.5,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10
                    }}
                  >
                    <span style={{ fontSize: 18 }}>⚠️</span>
                    <div>
                      <strong>Delivery Notice:</strong> {formError}
                    </div>
                  </motion.div>
                )}

                {formStatus && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    style={{
                      padding: '14px 16px',
                      borderRadius: 14,
                      background: '#ecfdf5',
                      color: '#065f46',
                      fontSize: 13.5,
                      fontWeight: 600,
                      border: '1.5px solid #a7f3d0',
                      lineHeight: 1.5,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10
                    }}
                  >
                    <span style={{ fontSize: 18 }}>✅</span>
                    <div>
                      <strong>Success:</strong> {formStatus}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </form>
          </motion.div>

          {/* ---------------- RIGHT: LUXURY BENTO GRID CORPORATE CHANNELS ---------------- */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

            {/* BENTO CARD 1: OFFICIAL CORPORATE EMAIL */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.14 }}
              className="contact-channel-card"
              style={{
                background: '#ffffff',
                borderRadius: 22,
                border: '1.5px solid #fed7aa',
                boxShadow: '0 8px 24px rgba(10, 29, 83, 0.04)',
                padding: '24px 22px'
              }}
            >
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
                  border: '1.5px solid #fed7aa',
                  color: '#ea580c',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  fontSize: 22,
                  boxShadow: '0 4px 12px rgba(234, 88, 12, 0.12)'
                }}>
                  <MailIcon size={22} color="#ea580c" />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                    <div style={{ fontSize: 12, color: '#c2410c', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Official Corporate Email
                    </div>
                    <span style={{ fontSize: 11, background: '#eff6ff', color: '#1d4ed8', fontWeight: 800, padding: '2px 8px', borderRadius: 6, border: '1px solid #bfdbfe' }}>
                      Priority &lt; 2h
                    </span>
                  </div>
                  <div style={{ fontWeight: 900, color: '#0a1d53', fontSize: 14.5, wordBreak: 'break-all', marginTop: 4 }}>
                    ashirwadenterprisesbihar@gmail.com
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, lineHeight: 1.45 }}>
                    Statutory inquiries, wholesale quotations, billing disputes, and verified distribution contracts.
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleCopy('ashirwadenterprisesbihar@gmail.com', 'email')}
                      style={{
                        background: copiedField === 'email' ? '#ecfdf5' : '#f8fafc',
                        color: copiedField === 'email' ? '#047857' : '#0a1d53',
                        border: copiedField === 'email' ? '1px solid #a7f3d0' : '1px solid #cbd5e1',
                        borderRadius: 8,
                        padding: '6px 12px',
                        fontSize: 12,
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5
                      }}
                    >
                      <span>{copiedField === 'email' ? '✓ Copied' : '📋 Copy Email'}</span>
                    </button>
                    <a
                      href="mailto:ashirwadenterprisesbihar@gmail.com"
                      style={{
                        background: '#fff7ed',
                        color: '#c2410c',
                        border: '1px solid #fed7aa',
                        borderRadius: 8,
                        padding: '6px 12px',
                        fontSize: 12,
                        fontWeight: 800,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5
                      }}
                    >
                      <span>Direct Mail →</span>
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* BENTO CARD 2: PRIORITY HELPDESK & VOICE/WHATSAPP LINES */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.18 }}
              className="contact-channel-card"
              style={{
                background: '#ffffff',
                borderRadius: 22,
                border: '1.5px solid #a7f3d0',
                boxShadow: '0 8px 24px rgba(10, 29, 83, 0.04)',
                padding: '24px 22px'
              }}
            >
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
                  border: '1.5px solid #a7f3d0',
                  color: '#059669',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  fontSize: 22,
                  boxShadow: '0 4px 12px rgba(5, 150, 105, 0.12)'
                }}>
                  <PhoneIcon size={22} color="#059669" />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                    <div style={{ fontSize: 12, color: '#047857', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Helpdesk & Logistics Hotlines
                    </div>
                    <span style={{ fontSize: 11, background: '#ecfdf5', color: '#047857', fontWeight: 800, padding: '2px 8px', borderRadius: 6, border: '1px solid #a7f3d0' }}>
                      Active Dispatch
                    </span>
                  </div>

                  {/* Primary Hotline */}
                  <div style={{ marginTop: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ fontWeight: 900, color: '#0a1d53', fontSize: 15.5 }}>+91 62049 38006</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <a
                          href="tel:+916204938006"
                          className="contact-pill-action"
                          title="Call Wholesale Support Desk (+91 62049 38006)"
                          aria-label="Call Wholesale Support Desk"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            background: '#eff6ff',
                            color: '#1d4ed8',
                            textDecoration: 'none',
                            border: '1px solid #bfdbfe'
                          }}
                        >
                          <PhoneIcon size={15} color="#1d4ed8" />
                        </a>
                        <a
                          href="https://wa.me/916204938006"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="contact-pill-action"
                          title="Chat with Wholesale Support on WhatsApp"
                          aria-label="Chat with Wholesale Support on WhatsApp"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            background: '#ecfdf5',
                            color: '#047857',
                            textDecoration: 'none',
                            border: '1px solid #a7f3d0'
                          }}
                        >
                          <WhatsAppIcon size={15} color="#047857" />
                        </a>
                      </div>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>Primary Wholesale Desk & Order Modifications</div>
                  </div>

                  {/* Secondary Hotline */}
                  <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ fontWeight: 900, color: '#0a1d53', fontSize: 15.5 }}>+91 94310 24300</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <a
                          href="tel:+919431024300"
                          className="contact-pill-action"
                          title="Call Logistics Lead (+91 94310 24300)"
                          aria-label="Call Logistics Lead"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            background: '#eff6ff',
                            color: '#1d4ed8',
                            textDecoration: 'none',
                            border: '1px solid #bfdbfe'
                          }}
                        >
                          <PhoneIcon size={15} color="#1d4ed8" />
                        </a>
                        <a
                          href="https://wa.me/919431024300"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="contact-pill-action"
                          title="Chat with Logistics Lead on WhatsApp"
                          aria-label="Chat with Logistics Lead on WhatsApp"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            background: '#ecfdf5',
                            color: '#047857',
                            textDecoration: 'none',
                            border: '1px solid #a7f3d0'
                          }}
                        >
                          <WhatsAppIcon size={15} color="#047857" />
                        </a>
                      </div>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>Logistics Lead & Emergency Fleet Dispatch</div>
                  </div>

                  <div style={{ fontSize: 12, color: '#475569', marginTop: 10, background: '#f8fafc', padding: '6px 10px', borderRadius: 8 }}>
                    <strong>Hours:</strong> Mon – Sat: 07:00 AM – 09:00 PM IST (Sunday: Emergency Transit Only)
                  </div>
                </div>
              </div>
            </motion.div>

            {/* BENTO CARD 3: CENTRAL DISTRIBUTION CAMPUS & DEPOT */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.22 }}
              className="contact-channel-card"
              style={{
                background: '#ffffff',
                borderRadius: 22,
                border: '1.5px solid #fed7aa',
                boxShadow: '0 8px 24px rgba(10, 29, 83, 0.04)',
                padding: '24px 22px'
              }}
            >
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                  border: '1.5px solid #bfdbfe',
                  color: '#1d4ed8',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  fontSize: 22,
                  boxShadow: '0 4px 12px rgba(29, 78, 216, 0.12)'
                }}>
                  <BuildingIcon size={22} color="#1d4ed8" />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                    <div style={{ fontSize: 12, color: '#0a1d53', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Fulfillment Headquarters
                    </div>
                    <span style={{ fontSize: 11, background: '#f1f5f9', color: '#334155', fontWeight: 800, padding: '2px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                      15,000 sq.ft Hub
                    </span>
                  </div>

                  <div style={{ fontWeight: 900, color: '#0a1d53', fontSize: 15, marginTop: 4 }}>
                    Patna Central Distribution Campus
                  </div>

                  <div style={{ fontSize: 12.5, color: '#475569', marginTop: 4, lineHeight: 1.55 }}>
                    Anisabad Bypass Road, Patna – 800002, Bihar, India
                  </div>

                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                    Flagship cold-storage beverage bays, dry snack warehousing, automated sorting racks, and commercial loading docks.
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    <button
                      type="button"
                      onClick={() => handleCopy('Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar, India', 'address')}
                      style={{
                        background: copiedField === 'address' ? '#ecfdf5' : '#f8fafc',
                        color: copiedField === 'address' ? '#047857' : '#0a1d53',
                        border: copiedField === 'address' ? '1px solid #a7f3d0' : '1px solid #cbd5e1',
                        borderRadius: 8,
                        padding: '6px 12px',
                        fontSize: 12,
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5
                      }}
                    >
                      <span>{copiedField === 'address' ? '✓ Address Copied' : '📍 Copy Campus Address'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>



          </div>
        </div>

        {/* ========================================================
            BOTTOM BANNER: EMERGENCY & SELF-SERVICE DIRECTORY
        ======================================================== */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.34 }}
          style={{
            background: 'linear-gradient(135deg, #fffdf8 0%, #fff7ed 100%)',
            borderRadius: 24,
            border: '1.5px solid #fed7aa',
            padding: isMobile ? '24px 18px' : '34px 30px',
            boxShadow: '0 14px 36px rgba(10, 29, 83, 0.05)'
          }}
        >
          <div style={{
            display: 'flex',
            flexDirection: isMobile ? 'column' : 'row',
            justifyContent: 'space-between',
            alignItems: isMobile ? 'flex-start' : 'center',
            gap: 20
          }}>
            <div>
              <div style={{ fontSize: 12, color: '#c2410c', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
                Instant Self-Service Portals
              </div>
              <h3 style={{ fontSize: isMobile ? 18 : 20, fontWeight: 900, color: '#0a1d53', margin: 0 }}>
                Need Immediate Shipment Tracking or Ticket Management?
              </h3>
              <p style={{ color: '#64748b', fontSize: 13.5, margin: '6px 0 0', lineHeight: 1.5 }}>
                Track consignments in real time, view driver coordinates, or raise tickets without waiting in phone queues.
              </p>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <Link
                to="/track"
                className="contact-pill-action"
                style={{
                  background: '#ffffff',
                  color: '#0a1d53',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: 12,
                  padding: '11px 20px',
                  fontSize: 13.5,
                  fontWeight: 800,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 2px 6px rgba(10, 29, 83, 0.04)'
                }}
              >
                <PackageIcon size={16} color="#0a1d53" />
                <span>Track Order</span>
              </Link>
              <Link
                to="/support/ticket"
                className="contact-pill-action"
                style={{
                  background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                  color: '#ffffff',
                  borderRadius: 12,
                  padding: '11px 20px',
                  fontSize: 13.5,
                  fontWeight: 800,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 4px 14px rgba(234, 88, 12, 0.28)'
                }}
              >
                <TicketIcon size={16} color="#ffffff" />
                <span>Raise Ticket</span>
              </Link>
            </div>
          </div>
        </motion.div>

      </div>
    </div>
  )
}
