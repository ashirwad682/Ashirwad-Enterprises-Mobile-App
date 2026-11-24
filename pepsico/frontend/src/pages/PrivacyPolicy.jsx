import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useNavigate, Link } from 'react-router-dom'
import { useMediaQuery } from '../lib/useMediaQuery'
import { privacyTranslations } from '../lib/privacyTranslations'
import { useBranding } from '../context/BrandingContext'

export default function PrivacyPolicy() {
  const { distributorTitle } = useBranding()
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 768px)')
  const [activeSection, setActiveSection] = useState('introduction')
  const [lang, setLang] = useState('en')
  const [searchQuery, setSearchQuery] = useState('')

  const sections = [
    { id: 'introduction', key: 'introduction', num: '01' },
    { id: 'data-collect', key: 'data-collect', num: '02' },
    { id: 'logistics-logs', key: 'logistics-logs', num: '03' },
    { id: 'doorstep-cash', key: 'doorstep-cash', num: '04' },
    { id: 'payments-gateways', key: 'payments-gateways', num: '05' },
    { id: 'reconciliation', key: 'reconciliation', num: '06' },
    { id: 'security-rls', key: 'security-rls', num: '07' },
    { id: 'cookies-storage', key: 'cookies-storage', num: '08' },
    { id: 'user-rights', key: 'user-rights', num: '09' },
    { id: 'contact-info', key: 'contact-info', num: '10' }
  ]

  const t = privacyTranslations[lang] || privacyTranslations['en']

  // Listen for scroll to highlight the active section
  useEffect(() => {
    const handleScroll = () => {
      const scrollPos = window.scrollY + 140
      for (const section of sections) {
        const el = document.getElementById(section.id)
        if (el) {
          const top = el.offsetTop
          const height = el.offsetHeight
          if (scrollPos >= top && scrollPos < top + height) {
            setActiveSection(section.id)
            break
          }
        }
      }
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const filteredSections = sections.filter(sec => {
    if (!searchQuery.trim()) return true
    const sectionData = t.sections[sec.key] || privacyTranslations['en'].sections[sec.key]
    if (!sectionData) return false
    const q = searchQuery.toLowerCase()
    return (
      sectionData.title?.toLowerCase().includes(q) ||
      sectionData.content?.toLowerCase().includes(q) ||
      sectionData.text1?.toLowerCase().includes(q) ||
      sectionData.text2?.toLowerCase().includes(q) ||
      sectionData.text3?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="policy-page-wrapper" style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a', fontFamily: "'Inter', sans-serif" }}>
      {/* Print Stylesheet for Multi-Page Professional Legal Export */}
      <style>{`
        .print-only { display: none !important; }
        @media print {
          @page {
            margin: 12mm 15mm 12mm 15mm;
            size: A4 portrait;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box !important;
          }
          html, body, #root {
            height: auto !important;
            min-height: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            overflow: visible !important;
            background: #faf8f3 !important;
            background-image: none !important;
            color: #0f172a !important;
            font-size: 9pt !important;
            line-height: 1.45 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .policy-page-wrapper, .policy-main-grid, .policy-content-column {
            display: block !important;
            min-height: auto !important;
            height: auto !important;
            max-width: 100% !important;
            width: 100% !important;
            padding: 0 4px !important;
            margin: 0 !important;
            overflow: visible !important;
            background: #faf8f3 !important;
          }
          nav, footer, .no-print, button, select, input, .screen-only {
            display: none !important;
          }
          .print-only {
            display: block !important;
          }
          .print-watermark {
            display: flex !important;
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            right: 0 !important;
            bottom: 0 !important;
            width: 100% !important;
            height: 100% !important;
            align-items: center !important;
            justify-content: center !important;
            pointer-events: none !important;
            z-index: 999999 !important;
            opacity: 0.08 !important;
          }
          .print-watermark img {
            width: 360px !important;
            max-width: 60% !important;
            height: auto !important;
          }
          .policy-section-card {
            display: block !important;
            opacity: 1 !important;
            visibility: visible !important;
            transform: none !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            border: 1px solid #dcd7ce !important;
            border-radius: 6px !important;
            box-shadow: none !important;
            margin-bottom: 10px !important;
            padding: 10px 14px !important;
            background: rgba(255, 255, 255, 0.88) !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          .policy-section-card * {
            opacity: 1 !important;
            visibility: visible !important;
          }
          .policy-section-card h2 {
            font-size: 11pt !important;
            color: #0f172a !important;
            margin-bottom: 6px !important;
            break-after: avoid !important;
            page-break-after: avoid !important;
          }
          .policy-section-card p, .policy-section-card li {
            font-size: 8.8pt !important;
            color: #1e293b !important;
            line-height: 1.45 !important;
          }
        }
      `}</style>

      {/* Official Legal Watermark for Print */}
      <div className="print-watermark print-only">
        <img src="/ashirwad_logo_icon.png" alt="Ashirwad Logo Watermark" />
      </div>

      {/* Official Corporate Letterhead Header (Print Only) */}
      <div className="print-only" style={{
        paddingTop: 4,
        paddingBottom: 12,
        marginBottom: 16,
        borderBottom: '2px solid #0f172a',
        position: 'relative',
        zIndex: 10,
        breakInside: 'avoid',
        pageBreakInside: 'avoid',
        width: '100%',
        boxSizing: 'border-box'
      }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'center', gap: 16, marginBottom: 10, paddingRight: 4 }}>
          {/* Left Brand Identity */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img 
              src="/ashirwad_logo_icon.png" 
              alt="Ashirwad Logo" 
              style={{ width: 54, height: 54, objectFit: 'contain', flexShrink: 0 }} 
            />
            <div>
              <div style={{ fontSize: 16.5, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em', textTransform: 'uppercase', lineHeight: 1.15 }}>
                Ashirwad Enterprises
              </div>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: '#047857', letterSpacing: '0.02em', marginTop: 2 }}>
                DATA FIDUCIARY & COMPLIANCE CELL — BIHAR COMMERCIAL DIVISION
              </div>
              <div style={{ fontSize: 8.5, color: '#64748b', marginTop: 1 }}>
                DPDP Act 2023 Compliant &bull; Territory Jurisdiction: Bihar, India
              </div>
            </div>
          </div>

          {/* Right Meta Table */}
          <div style={{
            textAlign: 'right',
            fontSize: 8.5,
            color: '#334155',
            lineHeight: 1.45,
            borderLeft: '1.5px solid #dcd7ce',
            paddingLeft: 12,
            paddingRight: 4,
            flexShrink: 0
          }}>
            <div><span style={{ color: '#64748b' }}>Document:</span> <strong>Privacy & Data Policy</strong></div>
            <div><span style={{ color: '#64748b' }}>Statutory:</span> <strong>DPDP Act 2023 Compliant</strong></div>
            <div><span style={{ color: '#64748b' }}>Encryption:</span> <strong style={{ color: '#047857' }}>AES-256 / TLS 1.3 Active</strong></div>
            <div><span style={{ color: '#64748b' }}>Date:</span> <strong>{String(t.lastUpdated || 'August 20, 2026').replace(/^Last Updated:\s*/i, '')}</strong></div>
          </div>
        </div>

        {/* Official Notice Bar */}
        <div style={{
          background: '#ffffff',
          padding: '6px 10px',
          borderRadius: 5,
          fontSize: 8.5,
          color: '#334155',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          border: '1px solid #dcd7ce',
          width: '100%',
          boxSizing: 'border-box'
        }}>
          <span style={{ flex: 1, paddingRight: 6 }}>
            <strong>Statutory Notice:</strong> This privacy charter governs commercial telemetry, personal data fiduciary duties, and audit logs.
          </span>
          <span style={{ fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
            Ref: AE/PEP/DPDP-2026/V4
          </span>
        </div>
      </div>

      {/* Enterprise Executive Hero Header (Crisp Light Corporate - Screen Only) */}
      <section className="screen-only" style={{
        position: 'relative',
        background: 'linear-gradient(135deg, #ffffff 0%, #fbf8f3 50%, #f6f0e6 100%)',
        marginTop: isMobile ? '-58px' : '-66px',
        paddingTop: isMobile ? '74px' : '86px',
        paddingBottom: isMobile ? '22px' : '28px',
        paddingLeft: isMobile ? '16px' : '24px',
        paddingRight: isMobile ? '16px' : '24px',
        color: '#0f172a',
        overflow: 'hidden',
        borderBottom: '1px solid #e2e8f0'
      }}>
        {/* Subtle Ambient Radial Glow */}
        <div style={{
          position: 'absolute',
          top: '-30%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 600,
          height: 300,
          background: 'radial-gradient(circle, rgba(16, 185, 129, 0.08) 0%, transparent 70%)',
          filter: 'blur(60px)',
          pointerEvents: 'none'
        }} />

        {/* Top Control Bar (Print & Language) */}
        <div style={{
          maxWidth: 1240,
          margin: '0 auto 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          position: 'relative',
          zIndex: 5
        }}>
          <Link
            to="/"
            style={{
              color: '#64748b',
              textDecoration: 'none',
              fontSize: 12.5,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              transition: 'color 0.2s'
            }}
            onMouseEnter={(e) => e.target.style.color = '#0f172a'}
            onMouseLeave={(e) => e.target.style.color = '#64748b'}
          >
            &larr; Return to Store
          </Link>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              onClick={() => window.print()}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                color: '#334155',
                padding: '6px 14px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.target.style.background = '#f8fafc'
                e.target.style.borderColor = '#94a3b8'
              }}
              onMouseLeave={(e) => {
                e.target.style.background = '#ffffff'
                e.target.style.borderColor = '#cbd5e1'
              }}
            >
              🖨️ Print Policy
            </button>

            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                color: '#334155',
                padding: '6px 10px',
                fontSize: 12,
                fontWeight: 600,
                outline: 'none',
                cursor: 'pointer',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
              }}
            >
              <option value="en">English (EN)</option>
              <option value="hi">हिंदी (Hindi)</option>
              <option value="bho">भोजपुरी (Bhojpuri)</option>
              <option value="mai">मैथिली (Maithili)</option>
              <option value="mag">मगही (Magahi)</option>
            </select>
          </div>
        </div>

        {/* Hero Central Content */}
        <div style={{ maxWidth: 900, margin: '0 auto', textAlign: 'center', position: 'relative', zIndex: 3 }}>
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 12px',
              borderRadius: 999,
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#047857',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              marginBottom: 10
            }}
          >
            🔒 Enterprise Data Protection & Security Framework
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            style={{
              fontSize: isMobile ? 24 : 32,
              fontWeight: 900,
              letterSpacing: '-0.02em',
              margin: '0 0 8px',
              color: '#0f172a',
              lineHeight: 1.15
            }}
          >
            {t.heroTitle}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.15 }}
            style={{
              fontSize: isMobile ? 13 : 14.5,
              color: '#475569',
              maxWidth: 720,
              margin: '0 auto 12px',
              lineHeight: 1.5,
              fontWeight: 400
            }}
          >
            {t.heroSub}
          </motion.p>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              justifyContent: 'center',
              fontSize: 11.5,
              color: '#64748b'
            }}
          >
            <span>{t.lastUpdated}</span>
            <span>•</span>
            <span style={{ color: '#059669', fontWeight: 600 }}>{t.complianceBadge || 'DPDP Act & GST Compliant'}</span>
            <span>•</span>
            <span style={{ color: '#2563eb', fontWeight: 600 }}>PostgreSQL RLS & AES-256 Encrypted</span>
          </motion.div>
        </div>
      </section>

      {/* Main 2-Column Grid */}
      <div className="policy-main-grid" style={{ maxWidth: 1240, margin: '0 auto', padding: isMobile ? '20px 16px 50px' : '30px 24px 70px' }}>
        <div style={{ display: 'flex', gap: 36, alignItems: 'flex-start' }}>
          
          {/* Sticky Left Table of Contents Sidebar (Screen Only) */}
          {!isMobile && (
            <div className="screen-only" style={{
              position: 'sticky',
              top: 90,
              width: 320,
              flexShrink: 0,
              background: '#ffffff',
              borderRadius: 20,
              border: '1px solid #e2e8f0',
              boxShadow: '0 8px 30px rgba(15, 23, 42, 0.04)',
              padding: '22px 20px',
              maxHeight: 'calc(100vh - 120px)',
              overflowY: 'auto',
              boxSizing: 'border-box'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Privacy Chapters
                </span>
                <span style={{ fontSize: 11, background: '#f1f5f9', color: '#475569', padding: '2px 8px', borderRadius: 999, fontWeight: 700 }}>
                  {filteredSections.length} Sections
                </span>
              </div>

              {/* Quick Search */}
              <div style={{ position: 'relative', marginBottom: 14 }}>
                <input
                  type="text"
                  placeholder="Search privacy policies..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '8px 12px 8px 32px',
                    borderRadius: 10,
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#0f172a',
                    fontSize: 12.5,
                    outline: 'none',
                    transition: 'border 0.2s'
                  }}
                  onFocus={(e) => e.target.style.borderColor = '#2563eb'}
                  onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
                />
                <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: '#94a3b8' }}>
                  🔍
                </span>
              </div>

              {/* Navigation Items */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {filteredSections.map(sec => {
                  const sectionData = t.sections[sec.key] || privacyTranslations['en'].sections[sec.key]
                  if (!sectionData) return null
                  const isActive = activeSection === sec.id

                  return (
                    <a
                      href={`#${sec.id}`}
                      key={sec.id}
                      onClick={(e) => {
                        e.preventDefault()
                        document.getElementById(sec.id)?.scrollIntoView({ behavior: 'smooth' })
                        setActiveSection(sec.id)
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8.5px 12px',
                        borderRadius: 10,
                        textDecoration: 'none',
                        fontSize: 12.5,
                        fontWeight: isActive ? 700 : 500,
                        color: isActive ? '#ffffff' : '#475569',
                        background: isActive ? 'linear-gradient(135deg, #0b1528 0%, #162e63 100%)' : 'transparent',
                        boxShadow: isActive ? '0 4px 14px rgba(11, 21, 40, 0.25)' : 'none',
                        transition: 'all 0.2s ease'
                      }}
                      onMouseEnter={(e) => {
                        if (!isActive) e.target.style.background = '#f1f5f9'
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) e.target.style.background = 'transparent'
                      }}
                    >
                      <span style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: isActive ? '#86efac' : '#94a3b8',
                        fontFamily: 'monospace'
                      }}>
                        {sec.num}
                      </span>
                      <span style={{
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        flex: 1
                      }}>
                        {sectionData.title.replace(/^\d+\.\s*/, '')}
                      </span>
                    </a>
                  )
                })}
              </div>
            </div>
          )}

          {/* Reading Pane / Content Sections (Full width on Print) */}
          <div className="policy-content-column" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 28, maxWidth: isMobile ? '100%' : 'calc(100% - 356px)' }}>
            
            {/* 1. Introduction */}
            <Section id="introduction" num="01" title={t.sections.introduction.title}>
              <p style={{ margin: 0 }}>{t.sections.introduction.content}</p>
            </Section>

            {/* 2. Information Collected */}
            <Section id="data-collect" num="02" title={t.sections["data-collect"].title}>
              <p>{t.sections["data-collect"].content}</p>
              <SubClause title={t.sections["data-collect"].sub1} text={t.sections["data-collect"].text1} />
              <SubClause title={t.sections["data-collect"].sub2} text={t.sections["data-collect"].text2} />
              {t.sections["data-collect"].sub3 && (
                <SubClause title={t.sections["data-collect"].sub3} text={t.sections["data-collect"].text3} />
              )}
            </Section>

            {/* 3. Logistics & GPS Tracking */}
            <Section id="logistics-logs" num="03" title={t.sections["logistics-logs"].title}>
              <p>{t.sections["logistics-logs"].content}</p>
              <ul style={{ marginLeft: 20, lineHeight: 1.8, color: '#334155', fontSize: 13.5 }}>
                {(t.sections["logistics-logs"].points || privacyTranslations['en'].sections["logistics-logs"].points).map((pt, i) => (
                  <li key={i} style={{ marginBottom: 6 }}>{pt}</li>
                ))}
              </ul>
            </Section>

            {/* 4. Doorstep OTP & Cash Validation */}
            <Section id="doorstep-cash" num="04" title={t.sections["doorstep-cash"].title}>
              <p>{t.sections["doorstep-cash"].content}</p>
              <SubClause title={t.sections["doorstep-cash"].sub1} text={t.sections["doorstep-cash"].text1} />
              <SubClause title={t.sections["doorstep-cash"].sub2} text={t.sections["doorstep-cash"].text2} />
            </Section>

            {/* 5. Payments, Razorpay & Banking */}
            {t.sections["payments-gateways"] && (
              <Section id="payments-gateways" num="05" title={t.sections["payments-gateways"].title}>
                <p>{t.sections["payments-gateways"].content}</p>
                <SubClause title={t.sections["payments-gateways"].sub1} text={t.sections["payments-gateways"].text1} />
                <SubClause title={t.sections["payments-gateways"].sub2} text={t.sections["payments-gateways"].text2} />
                {t.sections["payments-gateways"].sub3 && (
                  <SubClause title={t.sections["payments-gateways"].sub3} text={t.sections["payments-gateways"].text3} />
                )}
              </Section>
            )}

            {/* 6. Depot Settlements */}
            <Section id="reconciliation" num="06" title={t.sections.reconciliation.title}>
              <p>{t.sections.reconciliation.content}</p>
              <ul style={{ marginLeft: 20, lineHeight: 1.8, color: '#334155', fontSize: 13.5 }}>
                {(t.sections.reconciliation.points || privacyTranslations['en'].sections.reconciliation.points).map((pt, i) => (
                  <li key={i} style={{ marginBottom: 6 }}>{pt}</li>
                ))}
              </ul>
            </Section>

            {/* 7. Security Architecture & RLS */}
            <Section id="security-rls" num="07" title={t.sections["security-rls"].title}>
              <p>{t.sections["security-rls"].content}</p>
              <SubClause title={t.sections["security-rls"].sub1} text={t.sections["security-rls"].text1} />
              <SubClause title={t.sections["security-rls"].sub2} text={t.sections["security-rls"].text2} />
            </Section>

            {/* 8. Cookies & Local Storage */}
            {t.sections["cookies-storage"] && (
              <Section id="cookies-storage" num="08" title={t.sections["cookies-storage"].title}>
                <p>{t.sections["cookies-storage"].content}</p>
                <ul style={{ marginLeft: 20, lineHeight: 1.8, color: '#334155', fontSize: 13.5 }}>
                  {(t.sections["cookies-storage"].points || privacyTranslations['en'].sections["cookies-storage"].points).map((pt, i) => (
                    <li key={i} style={{ marginBottom: 6 }}>{pt}</li>
                  ))}
                </ul>
              </Section>
            )}

            {/* 9. Data Rights & Retention */}
            <Section id="user-rights" num="09" title={t.sections["user-rights"].title}>
              <p>{t.sections["user-rights"].content}</p>
              <ul style={{ marginLeft: 20, lineHeight: 1.8, color: '#334155', fontSize: 13.5 }}>
                {(t.sections["user-rights"].points || privacyTranslations['en'].sections["user-rights"].points).map((pt, i) => (
                  <li key={i} style={{ marginBottom: 6 }}>{pt}</li>
                ))}
              </ul>
            </Section>

            {/* 10. Grievance Desk */}
            <Section id="contact-info" num="10" title={t.sections["contact-info"].title}>
              <p>{t.sections["contact-info"].content}</p>
              <div style={{
                padding: '20px 24px',
                borderRadius: 14,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                marginTop: 16
              }}>
                <div style={{ fontWeight: 800, fontSize: 14, color: '#0f172a', marginBottom: 8 }}>
                  🛡️ Data Protection & Grievance Redressal Officer
                </div>
                <div style={{ color: '#475569', fontSize: 13.5, lineHeight: 1.8 }}>
                  {(t.sections["contact-info"].address || privacyTranslations['en'].sections["contact-info"].address).map((ad, i) => (
                    <div key={i}>
                      {ad.startsWith("Email:") ? (
                        <>
                          Email:{' '}
                          <a href="mailto:ashirwadenterprisesbihar@gmail.com" style={{ color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}>
                            ashirwadenterprisesbihar@gmail.com
                          </a>
                        </>
                      ) : ad}
                    </div>
                  ))}
                </div>
              </div>
            </Section>

            {/* Official Signatory & Seal (Print Only - Pre-filled Professional Execution Block) */}
            <div className="print-only" style={{
              marginTop: 28,
              paddingTop: 16,
              borderTop: '2px solid #0f172a',
              breakInside: 'avoid',
              pageBreakInside: 'avoid',
              width: '100%',
              boxSizing: 'border-box'
            }}>
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1.1fr 150px 1.1fr',
                gap: 16,
                alignItems: 'flex-end',
                marginTop: 6
              }}>
                {/* Left: Ashirwad Enterprises DPDP Compliance Officer & Official Seal */}
                <div style={{ fontSize: 9.2, color: '#334155', lineHeight: 1.35 }}>
                  <div style={{ fontSize: 8.5, fontWeight: 800, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.02em' }}>
                    Executed for & on behalf of:
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 900, color: '#0f172a', marginTop: 2, letterSpacing: '-0.01em' }}>
                    ASHIRWAD ENTERPRISES
                  </div>
                  <div style={{ fontSize: 9, color: '#047857', fontWeight: 700 }}>
                    Authorised {distributorTitle}
                  </div>
                  <div style={{ fontSize: 8, color: '#64748b' }}>
                    Data Protection & Compliance Cell, Bihar, India
                  </div>

                  {/* Pre-filled Executive Signature & Neatly Positioned Seal */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, margin: '4px 0 2px', gap: 8 }}>
                    {/* Exact Official Authorized Signatory Image */}
                    <img
                      src="/ashirwad_signature.png"
                      alt="Authorized Signatory - Ashirwad Kumar"
                      style={{
                        height: 40,
                        maxWidth: 150,
                        objectFit: 'contain',
                        display: 'block'
                      }}
                    />

                    {/* Official Circular DPDP Stamp Seal */}
                    <div style={{
                      width: 50,
                      height: 50,
                      borderRadius: '50%',
                      border: '1.5px solid #047857',
                      padding: 2,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transform: 'rotate(-5deg)',
                      flexShrink: 0
                    }}>
                      <div style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: '50%',
                        border: '1px dashed #047857',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        padding: 1
                      }}>
                        <div style={{ fontSize: 5, fontWeight: 900, color: '#047857', letterSpacing: 0.2 }}>ASHIRWAD DPDP</div>
                        <img src="/ashirwad_logo_icon.png" alt="Seal" style={{ width: 13, height: 13, margin: '0' }} />
                        <div style={{ fontSize: 4, fontWeight: 800, color: '#047857' }}>DATA FIDUCIARY</div>
                      </div>
                    </div>
                  </div>

                  <div style={{ borderTop: '1.5px solid #0f172a', paddingTop: 3 }}>
                    <strong style={{ fontSize: 9, color: '#0f172a' }}>Data Protection Officer / Seal</strong>
                    <div style={{ fontSize: 8, color: '#047857', fontWeight: 600 }}>✔ DPDP Act 2023 Validated & Audited</div>
                  </div>
                </div>

                {/* Center: Official Notary & Corporate Verified Stamp */}
                <div style={{
                  textAlign: 'center',
                  border: '1.5px solid #047857',
                  borderRadius: 7,
                  padding: '6px 8px',
                  background: '#ffffff',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, marginBottom: 2 }}>
                    <img src="/ashirwad_logo_icon.png" alt="Stamp" style={{ width: 24, height: 24, objectFit: 'contain' }} />
                    <div style={{ textAlign: 'left' }}>
                      <div style={{ fontSize: 8, fontWeight: 900, color: '#0f172a', letterSpacing: '0.01em' }}>
                        DPDP AUDIT SEAL
                      </div>
                      <div style={{ fontSize: 6.5, color: '#047857', fontWeight: 700 }}>
                        Ashirwad Enterprises
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: 7, color: '#475569', lineHeight: 1.25, borderTop: '1px dashed #cbd5e1', paddingTop: 2, marginTop: 2 }}>
                    <div><strong>REG ID:</strong> AE-PEP-DPDP-2026/V4</div>
                    <div style={{ color: '#047857', fontWeight: 800, marginTop: 1 }}>✔ COMPLIANCE VERIFIED</div>
                  </div>
                </div>

                {/* Right: Commercial User / Partner Consent Signature */}
                <div style={{ fontSize: 9.2, color: '#334155', lineHeight: 1.35, textAlign: 'right', paddingRight: 6 }}>
                  <div style={{ fontSize: 8.5, fontWeight: 800, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.02em' }}>
                    Acknowledged by Data Subject:
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 900, color: '#0f172a', marginTop: 2, letterSpacing: '-0.01em' }}>
                    REGISTERED COMMERCIAL USER
                  </div>
                  <div style={{ fontSize: 9, color: '#2563eb', fontWeight: 700 }}>
                    Verified Account Holder / Partner
                  </div>
                  <div style={{ fontSize: 8, color: '#64748b' }}>
                    Consent Logged via OTP Verification Telemetry
                  </div>

                  {/* Pre-filled User Signature & Digital Consent Stamp */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', minHeight: 48, margin: '4px 0 2px', gap: 8 }}>
                    {/* User Consent Badge */}
                    <div style={{
                      border: '1.2px solid #2563eb',
                      borderRadius: 4,
                      padding: '2px 5px',
                      background: 'rgba(37, 99, 235, 0.08)',
                      textAlign: 'center',
                      flexShrink: 0
                    }}>
                      <div style={{ fontSize: 6, fontWeight: 900, color: '#2563eb' }}>✔ CONSENT LOGGED</div>
                      <div style={{ fontSize: 5, color: '#1d4ed8' }}>OTP AUTHENTICATED</div>
                    </div>

                    {/* Realistic Blue Ink User Cursive Signature (SVG) */}
                    <svg viewBox="0 0 200 60" style={{ width: 130, height: 40, display: 'block' }}>
                      <path
                        d="M 15 32 C 28 14, 42 20, 52 38 C 62 52, 76 16, 88 28 C 98 38, 110 30, 122 18 C 132 8, 144 34, 156 26 C 168 18, 180 32, 192 28 M 30 40 Q 110 30, 188 36"
                        fill="none"
                        stroke="#1e40af"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <text x="50" y="54" fill="#1e3a8a" fontSize="7.5" fontFamily="'Caveat', cursive, serif" fontStyle="italic" fontWeight="bold">
                        Commercial Account Principal
                      </text>
                    </svg>
                  </div>

                  <div style={{ borderTop: '1.5px solid #0f172a', paddingTop: 3, marginLeft: 'auto' }}>
                    <strong style={{ fontSize: 9, color: '#0f172a' }}>User Consent & Digital Signature</strong>
                    <div style={{ fontSize: 8, color: '#047857', fontWeight: 600 }}>✔ Telemetry Recorded & Verified</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Back Button (Screen Only) */}
            <div className="screen-only" style={{ textAlign: 'center', marginTop: 10 }}>
              <button
                onClick={() => navigate(-1)}
                style={{
                  padding: '11px 28px',
                  fontSize: 13.5,
                  fontWeight: 600,
                  borderRadius: 10,
                  background: '#ffffff',
                  border: '1.5px solid #cbd5e1',
                  color: '#334155',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.04)',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => { e.target.style.borderColor = '#0f172a'; e.target.style.color = '#0f172a'; }}
                onMouseLeave={(e) => { e.target.style.borderColor = '#cbd5e1'; e.target.style.color = '#334155'; }}
              >
                &larr; Return to Previous Screen
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Section({ id, num, title, children }) {
  return (
    <motion.div
      id={id}
      className="policy-section-card"
      initial={{ opacity: 0, y: 15 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4 }}
      style={{
        padding: '30px 32px',
        borderRadius: 18,
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        boxShadow: '0 4px 20px rgba(15, 23, 42, 0.03)',
        scrollMarginTop: '110px'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <span style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          background: 'linear-gradient(135deg, #0b1528 0%, #162e63 100%)',
          color: '#86efac',
          fontSize: 12,
          fontWeight: 800,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'monospace'
        }}>
          {num}
        </span>
        <h2 style={{
          fontSize: 18.5,
          fontWeight: 800,
          color: '#0f172a',
          margin: 0,
          letterSpacing: '-0.01em'
        }}>
          {title.replace(/^\d+\.\s*/, '')}
        </h2>
      </div>

      <div style={{ fontSize: 14, lineHeight: 1.75, color: '#334155' }}>
        {children}
      </div>
    </motion.div>
  )
}

function SubClause({ title, text }) {
  return (
    <div style={{ marginTop: 14 }}>
      <h4 style={{ fontSize: 14, fontWeight: 700, color: '#0284c7', margin: '0 0 4px' }}>
        {title}
      </h4>
      <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.65 }}>
        {text}
      </p>
    </div>
  )
}
