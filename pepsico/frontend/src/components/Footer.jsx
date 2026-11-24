import React from 'react'
import { useLocation, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import BrandVideoLogo from './BrandVideoLogo'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useBranding } from '../context/BrandingContext'
import { prefetchRoute } from '../lib/routePrefetch'

const SOCIAL_LINKS = [
  { key: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com' },
  { key: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/ashirwadenterprisesbihar/' },
  { key: 'whatsapp', label: 'WhatsApp', href: 'https://wa.me/916204938006' },
  { key: 'twitter', label: 'Twitter', href: 'https://x.com/Ashirwad_enterp' },
  { key: 'email', label: 'Email', href: 'mailto:ashirwadenterprisesbihar@gmail.com' },
  { key: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/profile.php?id=61593518686233' }
]

export default function Footer() {
  const isMobile = useMediaQuery('(max-width: 768px)')
  const { pathname } = useLocation()
  const hideFooter = pathname.startsWith('/admin/dashboard')
    || pathname.startsWith('/delivery-dashboard')
    || pathname.startsWith('/delevery')
    || pathname.startsWith('/manager-dashboard')
    || pathname.startsWith('/warehouse-dashboard')
    || pathname.startsWith('/verify')
    || pathname.startsWith('/support/chat')
    || pathname === '/warehouse'
    || pathname === '/warehouse-login'
    || pathname === '/login'
    || pathname === '/register'
    || pathname === '/delivery-login'
    || pathname === '/manager-login'
    || pathname === '/reset-password'
    || pathname === '/manager-password-reset'
    || pathname === '/delivery-reset-password'
    || pathname === '/dashboard/order-success'

  const { distributorTitle } = useBranding()

  if (hideFooter) return null

  return (
    <footer id="site-footer" data-section="footer" className="site-footer">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="site-footer__inner"
      >
        <div className="site-footer__grid">
          {/* Brand Section */}
          <div style={{ 
            display: 'grid', 
            gap: 12, 
            background: 'rgba(255, 255, 255, 0.03)', 
            padding: isMobile ? '18px 16px' : '22px 24px 20px', 
            borderRadius: '18px', 
            border: '1px solid rgba(255, 255, 255, 0.07)',
            boxShadow: '0 8px 30px rgba(0, 0, 0, 0.25)',
            backdropFilter: 'blur(10px)',
            maxWidth: '340px',
            width: '100%',
            justifySelf: isMobile ? 'center' : 'start'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 10 : 14 }}>
              <BrandVideoLogo
                width={isMobile ? 54 : 64}
                height={isMobile ? 36 : 42}
                style={{
                  borderRadius: 10,
                  boxShadow: '0 6px 18px rgba(0,0,0,0.3)',
                  flexShrink: 0
                }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: isMobile ? 14 : 15, letterSpacing: '1.4px', textTransform: 'uppercase', lineHeight: 1.15, color: '#fff' }}>ASHIRWAD</div>
                <div style={{ fontWeight: 700, fontSize: isMobile ? 8.5 : 9.5, letterSpacing: '2.2px', textTransform: 'uppercase', lineHeight: 1.15, color: 'rgba(255, 255, 255, 0.85)' }}>ENTERPRISES</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, margin: '2px 0' }}>
                  <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.2)' }} />
                  <span style={{ fontSize: 6, lineHeight: 1, color: '#f59e0b' }}>◆</span>
                  <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.2)' }} />
                </div>
                <div style={{ fontSize: isMobile ? 8.5 : 9.5, fontWeight: 700, letterSpacing: '1.4px', color: '#94a3b8', textTransform: 'uppercase', lineHeight: 1.15 }}>{distributorTitle || 'DISTRIBUTOR'}</div>
              </div>
            </div>
            <p style={{ margin: '4px 0 6px 0', fontSize: 12, lineHeight: 1.55, color: 'rgba(255, 255, 255, 0.65)' }}>
              Premium distribution technology to plan releases, push orders, and deliver a unified {distributorTitle || 'Distributor'} experience across every territory.
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 4, justifyContent: isMobile ? 'center' : 'flex-start' }}>
              {SOCIAL_LINKS.map((item) => (
                <SocialIconLink key={item.key} platform={item.key} href={item.href} label={item.label} />
              ))}
            </div>
          </div>

          {/* Quick Links */}
          <div style={{ display: 'grid', gap: 14, alignContent: 'start', padding: '6px 0' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13, textTransform: 'uppercase', letterSpacing: '1.8px', color: '#fff' }}>QUICK LINKS</div>
              <div style={{ width: '28px', height: '2px', background: '#c97a44', marginTop: '8px', borderRadius: '999px' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: 13 }}>
              <FooterLink label="Home" href="/" />
              <FooterLink label="Dashboard" href="/dashboard" />
              <FooterLink label="About" href="/about" />
              <FooterLink label="Contact" href="/contact" />
            </div>
          </div>

          {/* Support */}
          <div style={{ display: 'grid', gap: 14, alignContent: 'start', padding: '6px 0' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13, textTransform: 'uppercase', letterSpacing: '1.8px', color: '#fff' }}>SUPPORT</div>
              <div style={{ width: '28px', height: '2px', background: '#c97a44', marginTop: '8px', borderRadius: '999px' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: 13 }}>
              <FooterLink label="Raise Ticket" href="/support/ticket" />
              <FooterLink label="Chat Assistance" href="/support/chat" />
              <FooterButton
                label="Report an Issue"
                badge="NEW"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.__openReportIssue) {
                    window.__openReportIssue({ section: 'Footer & Policies' })
                  }
                }}
              />
              <FooterAnchor href="mailto:ashirwadenterprisesbihar@gmail.com">Email Support</FooterAnchor>
              <div style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 2 }}>
                Service window: <strong style={{ color: '#fff', fontWeight: 700 }}>24/7</strong>
              </div>
            </div>
          </div>

          {/* Legal */}
          <div style={{ display: 'grid', gap: 14, alignContent: 'start', padding: '6px 0' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13, textTransform: 'uppercase', letterSpacing: '1.8px', color: '#fff' }}>LEGAL</div>
              <div style={{ width: '28px', height: '2px', background: '#c97a44', marginTop: '8px', borderRadius: '999px' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: 13 }}>
              <FooterLink label="Terms & Conditions" href="/terms-conditions" />
              <FooterLink label="Privacy Policy" href="/privacy-policy" />
              <FooterLink label="Shipping Policy" href="/shipping-policy" />
              <FooterLink label="Return & Refund Policy" href="/return-refund-policy" />
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="site-footer__base" style={{
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          paddingTop: '22px',
          marginTop: '36px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: '4px',
          fontSize: '12px',
          color: 'rgba(255, 255, 255, 0.55)',
          lineHeight: '1.5'
        }}>
          <div>
            © Copyright <strong style={{ color: '#fff', fontWeight: '700' }}>Ashirwad Enterprises</strong>. All Rights Reserved
          </div>
          <div style={{ 
            fontWeight: '700', 
            color: 'rgba(255, 255, 255, 0.85)', 
            fontSize: '12px',
            letterSpacing: '0.2px'
          }}>
            Developed & Deployed by the team of Ashirwad Enterprises.
          </div>
        </div>
      </motion.div>
    </footer>
  )
}

function FooterLink({ label, href }) {
  const [isHovered, setIsHovered] = React.useState(false)
  return (
    <Link
      to={href}
      style={{
        color: isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.65)',
        textDecoration: 'none',
        transition: 'color 0.2s ease, transform 0.2s ease',
        display: 'inline-block',
        lineHeight: 1.4,
        padding: '2px 0',
        transform: isHovered ? 'translateX(3px)' : 'translateX(0)',
      }}
      onMouseEnter={() => {
        setIsHovered(true)
        prefetchRoute(href)
      }}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={() => prefetchRoute(href)}
      onFocus={() => prefetchRoute(href)}
    >
      {label}
    </Link>
  )
}

function FooterAnchor({ href, children }) {
  const [isHovered, setIsHovered] = React.useState(false)
  return (
    <a
      href={href}
      style={{
        color: isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.65)',
        textDecoration: 'none',
        transition: 'color 0.2s ease, transform 0.2s ease',
        display: 'inline-block',
        lineHeight: 1.4,
        padding: '2px 0',
        transform: isHovered ? 'translateX(3px)' : 'translateX(0)',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {children}
    </a>
  )
}

function FooterButton({ label, onClick, badge }) {
  const [isHovered, setIsHovered] = React.useState(false)
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: 'none',
        border: 'none',
        padding: '2px 0',
        margin: 0,
        color: isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.65)',
        textAlign: 'left',
        fontSize: 13,
        fontWeight: 500,
        fontFamily: 'inherit',
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        lineHeight: 1.4,
        transition: 'color 0.2s ease, transform 0.2s ease',
        transform: isHovered ? 'translateX(3px)' : 'translateX(0)',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <span>{label}</span>
      {badge && (
        <span
          style={{
            fontSize: 9,
            fontWeight: 800,
            letterSpacing: '0.6px',
            textTransform: 'uppercase',
            background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
            color: '#ffffff',
            padding: '2px 6.5px',
            borderRadius: 999,
            lineHeight: 1,
            display: 'inline-flex',
            alignItems: 'center',
            boxShadow: '0 2px 6px rgba(234, 88, 12, 0.35)'
          }}
        >
          {badge}
        </span>
      )}
    </button>
  )
}

function SocialIconLink({ platform, href, label }) {
  return (
    <a
      href={href}
      target={href.startsWith('mailto:') ? undefined : '_blank'}
      rel={href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
      aria-label={label}
      title={label}
      style={{
        width: 36,
        height: 36,
        minWidth: 36,
        minHeight: 36,
        borderRadius: 9,
        border: '1px solid rgba(255, 255, 255, 0.12)',
        background: 'rgba(255, 255, 255, 0.08)',
        color: '#cbd5e1',
        display: 'grid',
        placeItems: 'center',
        textDecoration: 'none',
        transition: 'all 0.2s ease',
        backdropFilter: 'blur(4px)'
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.background = 'rgba(255, 255, 255, 0.18)'
        event.currentTarget.style.color = '#ffffff'
        event.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.25)'
        event.currentTarget.style.transform = 'translateY(-1px)'
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)'
        event.currentTarget.style.color = '#cbd5e1'
        event.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.12)'
        event.currentTarget.style.transform = 'translateY(0)'
      }}
    >
      <SocialGlyph platform={platform} />
    </a>
  )
}

function SocialGlyph({ platform }) {
  if (platform === 'linkedin') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M5.34 3.5a1.84 1.84 0 1 1 0 3.68 1.84 1.84 0 0 1 0-3.68zM3.75 8.25h3.2v12h-3.2zm5.2 0h3.06v1.64h.04c.43-.81 1.48-1.66 3.05-1.66 3.26 0 3.86 2.14 3.86 4.92v7.1h-3.2v-6.3c0-1.5-.03-3.43-2.09-3.43-2.1 0-2.42 1.63-2.42 3.32v6.41h-3.2z" />
      </svg>
    )
  }

  if (platform === 'instagram') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" ry="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    )
  }

  if (platform === 'whatsapp') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M20.52 3.48A11.8 11.8 0 0 0 12.06 0C5.43 0 .03 5.4.02 12.03a11.9 11.9 0 0 0 1.61 6L0 24l6.2-1.62a12 12 0 0 0 5.86 1.5h.01c6.63 0 12.03-5.4 12.03-12.03a11.9 11.9 0 0 0-3.58-8.37zm-8.45 18.3h-.01a9.9 9.9 0 0 1-5.02-1.37l-.36-.21-3.68.97.98-3.6-.24-.37a9.9 9.9 0 0 1-1.52-5.3c0-5.45 4.43-9.88 9.88-9.88a9.8 9.8 0 0 1 6.99 2.9 9.8 9.8 0 0 1 2.9 6.98c0 5.45-4.43 9.88-9.88 9.88zm5.42-7.39c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.29-.77.96-.94 1.16-.17.2-.35.22-.65.08-.3-.15-1.25-.47-2.39-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.29-.02-.45.13-.6.13-.13.3-.35.45-.52.15-.17.2-.29.3-.49.1-.2.05-.37-.03-.52-.07-.15-.66-1.61-.91-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.03 1.01-1.03 2.47 0 1.46 1.06 2.87 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.34z" />
      </svg>
    )
  }

  if (platform === 'twitter') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M22 5.9c-.74.33-1.54.55-2.37.65a4.1 4.1 0 0 0 1.8-2.27 8.3 8.3 0 0 1-2.62 1 4.14 4.14 0 0 0-7.06 3.77A11.76 11.76 0 0 1 3.2 4.7a4.14 4.14 0 0 0 1.28 5.53c-.64-.02-1.24-.2-1.76-.48v.05c0 2 1.42 3.67 3.3 4.05a4.2 4.2 0 0 1-1.86.07 4.15 4.15 0 0 0 3.87 2.87A8.33 8.33 0 0 1 2 18.5 11.75 11.75 0 0 0 8.36 20c7.64 0 11.82-6.33 11.82-11.82v-.54c.8-.58 1.5-1.3 2.05-2.12z" />
      </svg>
    )
  }

  if (platform === 'facebook') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.87.24-1.46 1.5-1.46h1.6V4.9c-.28-.04-1.23-.1-2.35-.1-2.32 0-3.91 1.42-3.91 4.02V11H8v3h2.8v8h2.7z" />
      </svg>
    )
  }

  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zm0 2v.2l8 4.8 8-4.8V8l-8 4.8L4 8z" />
    </svg>
  )
}
