import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useNavigate, Link } from 'react-router-dom'
import { useMediaQuery } from '../lib/useMediaQuery'
import { shippingTranslations } from '../lib/shippingTranslations'
import { useBranding } from '../context/BrandingContext'

export default function ShippingPolicy() {
  const { distributorTitle, distributorUpper } = useBranding()
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 768px)')
  const [activeSection, setActiveSection] = useState('overview')
  const [lang, setLang] = useState('en')
  const [searchQuery, setSearchQuery] = useState('')

  const sections = [
    { id: 'overview', key: 'overview', num: '01' },
    { id: 'timelines', key: 'timelines', num: '02' },
    { id: 'cutoff', key: 'cutoff', num: '03' },
    { id: 'gpsTracking', key: 'gpsTracking', num: '04' },
    { id: 'otpValidation', key: 'otpValidation', num: '05' },
    { id: 'charges', key: 'charges', num: '06' },
    { id: 'codRules', key: 'codRules', num: '07' },
    { id: 'damagedCrates', key: 'damagedCrates', num: '08' },
    { id: 'failedDelivery', key: 'failedDelivery', num: '09' },
    { id: 'support', key: 'support', num: '10' }
  ]

  const t = shippingTranslations[lang] || shippingTranslations['en']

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
    const sectionData = t.sections[sec.key] || shippingTranslations['en'].sections[sec.key]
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
            margin: 10mm 12mm 10mm 12mm;
            size: A4 portrait;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box !important;
          }
          html, body, #root {
            height: auto !important;
            min-height: auto !important;
            overflow: visible !important;
            background: #faf7f2 !important;
            color: #0f172a !important;
            font-size: 9pt !important;
            line-height: 1.45 !important;
          }
          .policy-page-wrapper, .policy-main-grid, .policy-content-column {
            display: block !important;
            min-height: auto !important;
            height: auto !important;
            max-width: 100% !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
            background: #faf7f2 !important;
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
        pageBreakInside: 'avoid'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 10 }}>
          {/* Left Brand Identity */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img 
              src="/ashirwad_logo_icon.png" 
              alt="Ashirwad Logo" 
              style={{ width: 56, height: 56, objectFit: 'contain', flexShrink: 0 }} 
            />
            <div>
              <div style={{ fontSize: 17, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em', textTransform: 'uppercase', lineHeight: 1.15 }}>
                Ashirwad Enterprises
              </div>
              <div style={{ fontSize: 10, fontWeight: 800, color: '#0284c7', letterSpacing: '0.03em', marginTop: 2 }}>
                AUTHORISED {distributorUpper} — BIHAR COMMERCIAL LOGISTICS
              </div>
              <div style={{ fontSize: 8.5, color: '#64748b', marginTop: 1 }}>
                B2B Multi-Tier Freight Protocol &bull; GPS Tracked Commercial Fleet Network
              </div>
            </div>
          </div>

          {/* Right Meta Table */}
          <div style={{
            textAlign: 'right',
            fontSize: 8.5,
            color: '#334155',
            lineHeight: 1.4,
            borderLeft: '1.5px solid #dcd7ce',
            paddingLeft: 12,
            flexShrink: 0
          }}>
            <div><span style={{ color: '#64748b' }}>Document:</span> <strong>Shipping & Logistics Policy</strong></div>
            <div><span style={{ color: '#64748b' }}>SLA:</span> <strong style={{ color: '#0284c7' }}>Zero Transit Damage Handshake</strong></div>
            <div><span style={{ color: '#64748b' }}>Fleet Hub:</span> <strong>Central Depot, Bihar</strong></div>
            <div><span style={{ color: '#64748b' }}>Date:</span> <strong>{t.lastUpdated || 'August 20, 2026'}</strong></div>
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
          border: '1px solid #dcd7ce'
        }}>
          <span style={{ flex: 1 }}>
            <strong>Fleet Protocol Notice:</strong> This charter governs dispatch windows, multi-tier freight tariffs, damage claims & doorstep reconciliation.
          </span>
          <span style={{ fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
            Ref: AE/PEP/SHP-2026/V4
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
          background: 'radial-gradient(circle, rgba(2, 132, 199, 0.08) 0%, transparent 70%)',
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
              background: '#f0f9ff',
              border: '1px solid #bae6fd',
              color: '#0369a1',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              marginBottom: 10
            }}
          >
            {t.legalFramework || '🚚 Commercial B2B Logistics & Route Delivery Framework'}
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
            {t.title || t.heroTitle || 'Commercial Shipping & Logistics Policy'}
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
            {t.subtitle || t.heroSub}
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
            <span style={{ color: '#0284c7', fontWeight: 600 }}>{t.complianceBadge || 'Bihar Commercial Freight & GPS Monitored'}</span>
            <span>•</span>
            <span style={{ color: '#d97706', fontWeight: 600 }}>Zero Commercial Transit Damage SLA</span>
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
                  {t.tocTitle || 'Logistics Chapters'}
                </span>
                <span style={{ fontSize: 11, background: '#f1f5f9', color: '#475569', padding: '2px 8px', borderRadius: 999, fontWeight: 700 }}>
                  {filteredSections.length} Chapters
                </span>
              </div>

              {/* Quick Search */}
              <div style={{ position: 'relative', marginBottom: 14 }}>
                <input
                  type="text"
                  placeholder={t.searchPlaceholder || "Search shipping policies..."}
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
                  onFocus={(e) => e.target.style.borderColor = '#0284c7'}
                  onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
                />
                <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: '#94a3b8' }}>
                  🔍
                </span>
              </div>

              {/* Navigation Items */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {filteredSections.map(sec => {
                  const sectionData = t.sections[sec.key] || shippingTranslations['en'].sections[sec.key]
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
                        color: isActive ? '#38bdf8' : '#94a3b8',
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

              {/* Sidebar Quick Tracking Box */}
              <div style={{
                marginTop: 20,
                padding: '14px 16px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                border: '1px solid #e2e8f0'
              }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>
                  🛰️ Need Live Fleet Status?
                </div>
                <div style={{ fontSize: 11.5, color: '#64748b', lineHeight: 1.45, marginBottom: 10 }}>
                  Track your vehicle's live GPS route directly from your dashboard.
                </div>
                <Link
                  to="/track-order"
                  style={{
                    display: 'block',
                    textAlign: 'center',
                    padding: '6px 12px',
                    borderRadius: 8,
                    background: '#0f172a',
                    color: '#ffffff',
                    fontSize: 11.5,
                    fontWeight: 700,
                    textDecoration: 'none'
                  }}
                >
                  Go to Live Tracking &rarr;
                </Link>
              </div>
            </div>
          )}

          {/* Reading Pane / Content Sections */}
          <div className="policy-content-column" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 28, maxWidth: isMobile ? '100%' : 'calc(100% - 356px)' }}>
            
            {/* 1. Overview */}
            <Section id="overview" num="01" title={t.sections.overview.title}>
              <p>{t.sections.overview.content}</p>
              <SubClause title={t.sections.overview.sub1} text={t.sections.overview.text1} />
              <SubClause title={t.sections.overview.sub2} text={t.sections.overview.text2} />
            </Section>

            {/* 2. Delivery Methods & Timelines */}
            <Section id="timelines" num="02" title={t.sections.timelines.title}>
              <p>{t.sections.timelines.content}</p>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: 14, marginTop: 16 }}>
                {(t.sections.timelines.stages || shippingTranslations['en'].sections.timelines.stages).map((st, i) => (
                  <div key={i} style={{ padding: '16px 18px', borderRadius: 14, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0f172a', marginBottom: 4 }}>{st.title}</div>
                    <div style={{ fontSize: 12.5, color: '#64748b', lineHeight: 1.5 }}>{st.text}</div>
                  </div>
                ))}
              </div>
            </Section>

            {/* 3. Cut-off Times */}
            <Section id="cutoff" num="03" title={t.sections.cutoff.title}>
              <p>{t.sections.cutoff.content}</p>
              <SubClause title={t.sections.cutoff.sub1} text={t.sections.cutoff.text1} />
              <SubClause title={t.sections.cutoff.sub2} text={t.sections.cutoff.text2} />
              <SubClause title={t.sections.cutoff.sub3} text={t.sections.cutoff.text3} />
            </Section>

            {/* 4. 4-Stage GPS Tracking */}
            <Section id="gpsTracking" num="04" title={t.sections.gpsTracking.title}>
              <p>{t.sections.gpsTracking.content}</p>
              <SubClause title={t.sections.gpsTracking.sub1} text={t.sections.gpsTracking.text1} />
              <SubClause title={t.sections.gpsTracking.sub2} text={t.sections.gpsTracking.text2} />
            </Section>

            {/* 5. OTP Handshake */}
            <Section id="otpValidation" num="05" title={t.sections.otpValidation.title}>
              <p>{t.sections.otpValidation.content}</p>
              <ul style={{ marginLeft: 20, lineHeight: 1.8, color: '#334155', fontSize: 13.5 }}>
                {(t.sections.otpValidation.points || shippingTranslations['en'].sections.otpValidation.points).map((pt, i) => (
                  <li key={i} style={{ marginBottom: 6 }}>{pt}</li>
                ))}
              </ul>
            </Section>

            {/* 6. Freight Slabs & Free Delivery */}
            <Section id="charges" num="06" title={t.sections.charges.title}>
              <p>{t.sections.charges.content}</p>
              <SubClause title={t.sections.charges.sub1} text={t.sections.charges.text1} />
              <SubClause title={t.sections.charges.sub2} text={t.sections.charges.text2} />
              <SubClause title={t.sections.charges.sub3} text={t.sections.charges.text3} />
            </Section>

            {/* 7. Cash on Delivery (COD) Rules */}
            <Section id="codRules" num="07" title={t.sections.codRules.title}>
              <p>{t.sections.codRules.content}</p>
              
              {/* Highlighted COD Callout */}
              <div style={{
                padding: '16px 18px',
                background: 'rgba(239, 68, 68, 0.06)',
                border: '1.5px solid rgba(239, 68, 68, 0.35)',
                borderLeft: '5px solid #dc2626',
                borderRadius: 12,
                margin: '16px 0'
              }}>
                <div style={{ fontWeight: 800, color: '#991b1b', fontSize: 13.5, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>⚠️</span> {t.sections.codRules.sub2}
                </div>
                <div style={{ color: '#7f1d1d', fontSize: 13, lineHeight: 1.65 }}>
                  {t.sections.codRules.text2}
                </div>
              </div>

              <SubClause title={t.sections.codRules.sub1} text={t.sections.codRules.text1} />
            </Section>

            {/* 8. Transit Damages & Shortages */}
            <Section id="damagedCrates" num="08" title={t.sections.damagedCrates.title}>
              <p>{t.sections.damagedCrates.content}</p>
              <SubClause title={t.sections.damagedCrates.sub1} text={t.sections.damagedCrates.text1} />
              <SubClause title={t.sections.damagedCrates.sub2} text={t.sections.damagedCrates.text2} />
              <SubClause title={t.sections.damagedCrates.sub3} text={t.sections.damagedCrates.text3} />
            </Section>

            {/* 9. Failed Delivery Attempts */}
            <Section id="failedDelivery" num="09" title={t.sections.failedDelivery.title}>
              <p>{t.sections.failedDelivery.content}</p>
              <ul style={{ marginLeft: 20, lineHeight: 1.8, color: '#334155', fontSize: 13.5 }}>
                {(t.sections.failedDelivery.points || shippingTranslations['en'].sections.failedDelivery.points).map((pt, i) => (
                  <li key={i} style={{ marginBottom: 6 }}>{pt}</li>
                ))}
              </ul>
            </Section>

            {/* 10. Logistics Control Room Contact Desk */}
            <Section id="support" num="10" title={t.sections.support.title}>
              <p>{t.sections.support.content}</p>
              <div style={{
                padding: '20px 24px',
                borderRadius: 14,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                marginTop: 16
              }}>
                <div style={{ fontWeight: 800, fontSize: 14, color: '#0f172a', marginBottom: 8 }}>
                  🚚 Ashirwad Enterprises — Fleet Control & Logistics Desk
                </div>
                <div style={{ color: '#475569', fontSize: 13.5, lineHeight: 1.8 }}>
                  {(t.sections.support.address || shippingTranslations['en'].sections.support.address).map((ad, i) => (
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
                {/* Left: Ashirwad Logistics Director & Fleet Seal */}
                <div style={{ fontSize: 9.2, color: '#334155', lineHeight: 1.35 }}>
                  <div style={{ fontSize: 8.5, fontWeight: 800, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.02em' }}>
                    Executed for & on behalf of:
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 900, color: '#0f172a', marginTop: 2, letterSpacing: '-0.01em' }}>
                    ASHIRWAD ENTERPRISES
                  </div>
                  <div style={{ fontSize: 9, color: '#0284c7', fontWeight: 700 }}>
                    Authorised {distributorTitle}
                  </div>
                  <div style={{ fontSize: 8, color: '#64748b' }}>
                    Commercial Fleet & Logistics Command, Bihar, India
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

                    {/* Official Circular Fleet Stamp Seal */}
                    <div style={{
                      width: 50,
                      height: 50,
                      borderRadius: '50%',
                      border: '1.5px solid #0284c7',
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
                        border: '1px dashed #0284c7',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        padding: 1
                      }}>
                        <div style={{ fontSize: 5, fontWeight: 900, color: '#0284c7', letterSpacing: 0.2 }}>ASHIRWAD FLEET</div>
                        <img src="/ashirwad_logo_icon.png" alt="Seal" style={{ width: 13, height: 13, margin: '0' }} />
                        <div style={{ fontSize: 4, fontWeight: 800, color: '#0284c7' }}>DISPATCH AUTH.</div>
                      </div>
                    </div>
                  </div>

                  <div style={{ borderTop: '1.5px solid #0f172a', paddingTop: 3 }}>
                    <strong style={{ fontSize: 9, color: '#0f172a' }}>Logistics Director / Fleet Seal</strong>
                    <div style={{ fontSize: 8, color: '#047857', fontWeight: 600 }}>✔ Route Manifest & Dispatch Certified</div>
                  </div>
                </div>

                {/* Center: Official Notary & Corporate Verified Stamp */}
                <div style={{
                  textAlign: 'center',
                  border: '1.5px solid #0284c7',
                  borderRadius: 7,
                  padding: '6px 8px',
                  background: '#ffffff',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, marginBottom: 2 }}>
                    <img src="/ashirwad_logo_icon.png" alt="Stamp" style={{ width: 24, height: 24, objectFit: 'contain' }} />
                    <div style={{ textAlign: 'left' }}>
                      <div style={{ fontSize: 8, fontWeight: 900, color: '#0f172a', letterSpacing: '0.01em' }}>
                        FLEET LOGISTICS SEAL
                      </div>
                      <div style={{ fontSize: 6.5, color: '#0284c7', fontWeight: 700 }}>
                        Ashirwad Enterprises
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: 7, color: '#475569', lineHeight: 1.25, borderTop: '1px dashed #cbd5e1', paddingTop: 2, marginTop: 2 }}>
                    <div><strong>REG ID:</strong> AE-PEP-LOG-2026/V4</div>
                    <div style={{ color: '#047857', fontWeight: 800, marginTop: 1 }}>✔ ZERO DAMAGE SLA</div>
                  </div>
                </div>

                {/* Right: Commercial Store Receiver Signature */}
                <div style={{ fontSize: 9.2, color: '#334155', lineHeight: 1.35, textAlign: 'right', paddingRight: 6 }}>
                  <div style={{ fontSize: 8.5, fontWeight: 800, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.02em' }}>
                    Acknowledged by Receiving Buyer:
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 900, color: '#0f172a', marginTop: 2, letterSpacing: '-0.01em' }}>
                    DESTINATION STORE RECEIVER
                  </div>
                  <div style={{ fontSize: 9, color: '#0284c7', fontWeight: 700 }}>
                    Authorized Store Receiver
                  </div>
                  <div style={{ fontSize: 8, color: '#64748b' }}>
                    Doorstep OTP Verification & Manifest
                  </div>

                  {/* Pre-filled Store Receiver Signature & Digital Stamp */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', minHeight: 48, margin: '4px 0 2px', gap: 8 }}>
                    {/* Store Receiver Badge */}
                    <div style={{
                      border: '1.2px solid #0284c7',
                      borderRadius: 4,
                      padding: '2px 5px',
                      background: 'rgba(2, 132, 199, 0.08)',
                      textAlign: 'center',
                      flexShrink: 0
                    }}>
                      <div style={{ fontSize: 6, fontWeight: 900, color: '#0284c7' }}>✔ GOODS INSPECTED</div>
                      <div style={{ fontSize: 5, color: '#0369a1' }}>6-DIGIT OTP VERIFIED</div>
                    </div>

                    {/* Realistic Blue Ink Store Receiver Cursive Signature (SVG) */}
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
                        Authorized Store In-Charge
                      </text>
                    </svg>
                  </div>

                  <div style={{ borderTop: '1.5px solid #0f172a', paddingTop: 3, marginLeft: 'auto' }}>
                    <strong style={{ fontSize: 9, color: '#0f172a' }}>Store Receiver Signature</strong>
                    <div style={{ fontSize: 8, color: '#047857', fontWeight: 600 }}>✔ Crate Count Reconciled</div>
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
                {t.goBack || '← Return to Previous Screen'}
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
          color: '#fed7aa',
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
      <h4 style={{ fontSize: 14, fontWeight: 700, color: '#c2410c', margin: '0 0 4px' }}>
        {title}
      </h4>
      <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.65, whiteSpace: 'pre-line' }}>
        {text}
      </p>
    </div>
  )
}
