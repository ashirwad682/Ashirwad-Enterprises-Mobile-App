import React, { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Link } from 'react-router-dom'
import BrandVideoLogo from '../components/BrandVideoLogo'
import { useBranding } from '../context/BrandingContext'
import { useMediaQuery } from '../lib/useMediaQuery'

export default function AboutPage() {
  const { distributorTitle, adminProfile } = useBranding()
  const isMobile = useMediaQuery('(max-width: 768px)')
  const isTablet = useMediaQuery('(max-width: 1024px)')

  const [copiedField, setCopiedField] = useState(null)
  const [activeMilestoneTab, setActiveMilestoneTab] = useState(0)

  // Copy to clipboard helper
  const handleCopy = (text, fieldName) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text)
      setCopiedField(fieldName)
      setTimeout(() => setCopiedField(null), 2400)
    }
  }

  // Corporate styling
  const corporateCardStyle = {
    background: 'rgba(255, 255, 255, 0.88)',
    backdropFilter: 'blur(20px)',
    WebkitBackdropFilter: 'blur(20px)',
    borderRadius: 22,
    border: '1px solid rgba(226, 218, 204, 0.75)',
    boxShadow: '0 14px 34px -4px rgba(140, 126, 108, 0.08)',
    padding: isMobile ? '18px 14px' : isTablet ? '24px 20px' : '32px 30px',
    boxSizing: 'border-box',
    width: '100%',
    maxWidth: '100%',
    transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
  }

  // Company Milestones Data (20-Year Heritage)
  const milestones = [
    {
      year: '2004',
      title: 'Inception in Patna, Bihar',
      badge: 'Foundation',
      color: '#c2410c',
      bg: '#fff7ed',
      border: '#fed7aa',
      desc: 'Ashirwad Enterprises commenced operations from a modest commercial depot in Patna, establishing direct wholesale supply relationships with neighborhood retail stores and local commercial establishments across Patna district.'
    },
    {
      year: '2011',
      title: 'Authorized FMCG Franchise Agreement',
      badge: 'Franchise Partner',
      color: '#047857',
      bg: '#ecfdf5',
      border: '#a7f3d0',
      desc: 'Formally awarded the authorized regional distribution agreement for global FMCG giant PepsiCo, securing factory-direct procurement channels for iconic consumer brands including Pepsi, Lay\'s, Kurkure, 7UP, and Mountain Dew.'
    },
    {
      year: '2017',
      title: 'Central Logistics Hub & Cold-Storage Infrastructure',
      badge: 'Infrastructure',
      color: '#1d4ed8',
      bg: '#eff6ff',
      border: '#bfdbfe',
      desc: 'Constructed the flagship 15,000+ sq. ft. Central Distribution Hub at Anisabad Bypass Road, Patna. Equipped the campus with climate-controlled beverage storage bays, automated pallet racks, and dedicated dispatch loading docks.'
    },
    {
      year: '2022',
      title: 'Statewide 38-District Logistics Coverage',
      badge: 'Statewide Grid',
      color: '#7e22ce',
      bg: '#faf5ff',
      border: '#e9d5ff',
      desc: 'Expanded direct corporate delivery corridors to all 38 districts of Bihar. Established regional transit hubs in North Bihar (Muzaffarpur) and South Bihar (Gaya), ensuring reliable next-day store delivery across Eastern India.'
    },
    {
      year: '2024–2026',
      title: 'Enterprise Digital Modernization',
      badge: 'Next-Gen Supply Chain',
      color: '#ea580c',
      bg: '#fff7ed',
      border: '#fed7aa',
      desc: 'Deployed cloud-native inventory synchronization, digital GST tax invoicing, OTP-authenticated driver handoffs, and an AI-powered logistics concierge—establishing Ashirwad Enterprises as Bihar\'s most technologically advanced wholesale distributor.'
    }
  ]

  return (
    <div style={{
      background: 'transparent',
      minHeight: '100vh',
      flex: 1,
      width: '100%',
      maxWidth: '100vw',
      display: 'flex',
      flexDirection: 'column',
      color: '#0f172a',
      fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      position: 'relative',
      overflowX: 'hidden',
      boxSizing: 'border-box'
    }}>
      {/* Inline styles for professional corporate presentation */}
      <style>{`
        .corp-stat-tile {
          transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .corp-stat-tile:hover {
          transform: translateY(-3px);
          border-color: #ea580c !important;
          box-shadow: 0 12px 30px rgba(234, 88, 12, 0.10) !important;
        }
        .corp-division-card {
          transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .corp-division-card:hover {
          transform: translateY(-2.5px);
          border-color: #ea580c !important;
          box-shadow: 0 14px 36px rgba(10, 29, 83, 0.08) !important;
        }
        @media (max-width: 768px) {
          .corp-stat-tile, .corp-division-card {
            min-width: 0 !important;
          }
          .corp-fact-chips {
            flex-direction: column !important;
            width: 100% !important;
          }
        }
      `}</style>

      <div style={{
        width: '100%',
        maxWidth: 1160,
        margin: '0 auto',
        padding: isMobile ? '16px 14px 72px' : isTablet ? '28px 20px 84px' : '36px 28px 100px',
        boxSizing: 'border-box',
        minWidth: 0
      }}>

        {/* ========================================================
            HERO: CORPORATE IDENTITY & STATUTORY PROFILE
        ======================================================== */}
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            width: '100%',
            maxWidth: '100%',
            boxSizing: 'border-box',
            marginBottom: isMobile ? 28 : 44
          }}
        >
          {/* Centered Brand Logo */}
          <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'center', maxWidth: '100%' }}>
            <BrandVideoLogo
              size={isMobile ? 76 : 106}
              style={{
                display: 'block',
                boxShadow: '0 16px 40px rgba(10, 29, 83, 0.20), 0 0 0 3px #fed7aa',
                borderRadius: 22,
                maxWidth: '100%'
              }}
            />
          </div>

          {/* Official Entity Badge */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: 8,
            maxWidth: '100%',
            padding: isMobile ? '6px 12px' : '6px 20px',
            borderRadius: 999,
            background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
            color: '#c2410c',
            border: '1.5px solid #fed7aa',
            fontWeight: 900,
            fontSize: isMobile ? 11 : 12.5,
            letterSpacing: '0.03em',
            textTransform: 'uppercase',
            marginBottom: 16,
            boxShadow: '0 4px 14px rgba(234, 88, 12, 0.08)',
            boxSizing: 'border-box',
            textAlign: 'center'
          }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', display: 'inline-block', flexShrink: 0, boxShadow: '0 0 8px #10b981' }} />
            <span style={{ wordBreak: 'break-word' }}>
              {isMobile ? 'Corporate Profile • B2B Entity • Est. 2004 Patna' : 'Corporate Profile • Registered B2B Entity • Est. 2004 Patna'}
            </span>
          </div>

          {/* Main Corporate Headline */}
          <h1 style={{
            fontSize: isMobile ? '1.7rem' : isTablet ? '2.4rem' : '3.1rem',
            fontWeight: 900,
            color: '#0a1d53',
            marginBottom: 10,
            letterSpacing: '-0.025em',
            lineHeight: 1.2,
            maxWidth: '100%',
            wordBreak: 'break-word'
          }}>
            About Ashirwad Enterprises
          </h1>

          {/* Subheading */}
          <div style={{
            fontSize: isMobile ? '0.95rem' : isTablet ? '1.15rem' : '1.3rem',
            fontWeight: 800,
            color: '#ea580c',
            marginBottom: 16,
            maxWidth: '100%',
            wordBreak: 'break-word',
            lineHeight: 1.35
          }}>
            Ashirwad Enterprises Central Distribution Pvt. Ltd.
          </div>

          {/* Corporate Narrative Focused Exclusively on the Company */}
          <p style={{
            color: '#475569',
            fontSize: isMobile ? 14 : 17,
            maxWidth: 820,
            width: '100%',
            margin: '0 auto 20px',
            lineHeight: 1.65,
            fontWeight: 500,
            boxSizing: 'border-box',
            wordBreak: 'break-word'
          }}>
            Founded in <strong>2004</strong> in Patna, Bihar, <strong>Ashirwad Enterprises Central Distribution Pvt. Ltd.</strong> is a leading authorized FMCG wholesale distributor and supply chain enterprise. For over two decades, our organization has served as the vital distribution bridge between global manufacturer plants and <strong>5,000+ local retail stores, hypermarkets, and institutional buyers</strong> across all 38 districts of Bihar and Eastern India.
          </p>

          {/* Corporate Fact Chips */}
          <div
            className="corp-fact-chips"
            style={{
            display: 'inline-flex',
            flexDirection: isMobile ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: isMobile ? 6 : 10,
            padding: isMobile ? '10px 14px' : '12px 18px',
            borderRadius: 16,
            background: '#ffffff',
            border: '1.5px solid #fed7aa',
            boxShadow: '0 4px 16px rgba(10, 29, 83, 0.04)',
            maxWidth: '100%',
            width: isMobile ? '100%' : 'auto',
            boxSizing: 'border-box',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: isMobile ? 12 : 13, color: '#334155', wordBreak: 'break-word' }}>
              <strong>Legal Form:</strong> Private Limited Wholesale Enterprise
            </div>
            {!isMobile && <span style={{ color: '#cbd5e1' }}>•</span>}
            <div style={{ fontSize: isMobile ? 12 : 13, color: '#334155', wordBreak: 'break-word' }}>
              <strong>HQ:</strong> Patna Central Distribution Hub, Anisabad Bypass
            </div>
            {!isMobile && <span style={{ color: '#cbd5e1' }}>•</span>}
            <div style={{ fontSize: isMobile ? 12 : 13, color: '#334155', wordBreak: 'break-word' }}>
              <strong>Territory:</strong> Bihar & Eastern India
            </div>
            {!isMobile && <span style={{ color: '#cbd5e1' }}>•</span>}
            <div style={{ fontSize: isMobile ? 12 : 13, color: '#059669', fontWeight: 800, wordBreak: 'break-word' }}>
              ✓ FSSAI & GST Certified
            </div>
          </div>
        </motion.div>

        {/* ========================================================
            CORPORATE KPI METRICS AT A GLANCE
        ======================================================== */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : isTablet ? 'repeat(3, 1fr)' : 'repeat(5, 1fr)',
          gap: isMobile ? 10 : 16,
          width: '100%',
          maxWidth: '100%',
          boxSizing: 'border-box',
          marginBottom: 36
        }}>
          {[
            { value: '20+ Yrs', label: 'Operating History', sub: 'Established 2004 in Patna', icon: '🏛️', color: '#c2410c', bg: '#fff7ed', border: '#fed7aa' },
            { value: '5,000+', label: 'Merchant Partners', sub: 'Active Retail Network', icon: '🏪', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
            { value: '38 Dist.', label: 'State Coverage', sub: 'North & South Bihar', icon: '📍', color: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe' },
            { value: '15,000 sq.ft', label: 'Central Hub', sub: 'Cold-Storage & Racking', icon: '📦', color: '#7e22ce', bg: '#faf5ff', border: '#e9d5ff' },
            { value: '100% Legal', label: 'B2B Compliance', sub: 'Direct Plant Sourced', icon: '🛡️', color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0' }
          ].map((kpi, idx) => (
            <div
              key={idx}
              className="corp-stat-tile"
              style={{
                background: '#ffffff',
                border: `1.5px solid ${kpi.border}`,
                borderRadius: 18,
                padding: isMobile ? '12px 10px' : '20px 16px',
                textAlign: 'center',
                boxShadow: '0 4px 16px rgba(10, 29, 83, 0.04)',
                boxSizing: 'border-box',
                gridColumn: isMobile && idx === 4 ? '1 / -1' : 'auto',
                maxWidth: '100%',
                wordBreak: 'break-word'
              }}
            >
              <div style={{
                width: isMobile ? 30 : 36,
                height: isMobile ? 30 : 36,
                borderRadius: 10,
                background: kpi.bg,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: isMobile ? 15 : 18,
                marginBottom: 6
              }}>
                {kpi.icon}
              </div>
              <div style={{ fontSize: isMobile ? 16 : 22, fontWeight: 900, color: kpi.color, lineHeight: 1.1, marginBottom: 4 }}>
                {kpi.value}
              </div>
              <div style={{ fontSize: isMobile ? 11.5 : 13, fontWeight: 800, color: '#0f172a', marginBottom: 2 }}>
                {kpi.label}
              </div>
              <div style={{ fontSize: isMobile ? 10 : 11, color: '#64748b', fontWeight: 500, lineHeight: 1.25 }}>
                {kpi.sub}
              </div>
            </div>
          ))}
        </div>

        {/* ========================================================
            SECTION 1: COMPANY PHILOSOPHY & EXECUTIVE OVERVIEW
        ======================================================== */}
        <div id="overview" style={{ marginBottom: 44, scrollMarginTop: 80, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
          <div style={{ ...corporateCardStyle, position: 'relative', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <span style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: '#ffedd5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                flexShrink: 0
              }}>🎯</span>
              <div>
                <h2 style={{ fontSize: isMobile ? 19 : 25, fontWeight: 900, color: '#0a1d53', margin: 0, wordBreak: 'break-word' }}>
                  Company Philosophy & Operating Principles
                </h2>
                <div style={{ fontSize: isMobile ? 11.5 : 12.5, color: '#ea580c', fontWeight: 800 }}>
                  Reliability • Provenance • Timeliness • Fair Wholesale Commerce
                </div>
              </div>
            </div>

            <p style={{ color: '#475569', fontSize: isMobile ? 14 : 16, lineHeight: 1.65, marginBottom: 18, wordBreak: 'break-word' }}>
              The FMCG landscape in Eastern India demands more than transactional supply; it requires deep regional relationships, absolute product authenticity, and unwavering delivery discipline. Ashirwad Enterprises was founded on the belief that regional retailers deserve direct access to manufacturer-sealed inventory with full batch traceability and fair, transparent wholesale volume terms.
            </p>

            {/* 3 Core Philosophical Pillars */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : isTablet ? '1fr' : 'repeat(3, 1fr)',
              gap: 14,
              width: '100%',
              maxWidth: '100%',
              boxSizing: 'border-box'
            }}>
              <div style={{ padding: '16px 14px', borderRadius: 16, background: '#f8fafc', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}>
                <div style={{ fontSize: 24, marginBottom: 8 }}>💎</div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#0a1d53', marginBottom: 6 }}>
                  Direct Factory Provenance
                </div>
                <div style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6 }}>
                  100% of inventory is procured directly under authorized agreements from certified manufacturing facilities. Zero grey-market stock or sub-distributor dilutions.
                </div>
              </div>

              <div style={{ padding: '16px 14px', borderRadius: 16, background: '#f8fafc', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}>
                <div style={{ fontSize: 24, marginBottom: 8 }}>🚚</div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#0a1d53', marginBottom: 6 }}>
                  Punctual Delivery Fulfillment
                </div>
                <div style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6 }}>
                  Our proprietary route dispatch matrix ensures that retail store shelves remain fully stocked, maintaining a consistent 99.4% on-time fulfillment rate across regional corridors.
                </div>
              </div>

              <div style={{ padding: '16px 14px', borderRadius: 16, background: '#f8fafc', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}>
                <div style={{ fontSize: 24, marginBottom: 8 }}>🤝</div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#0a1d53', marginBottom: 6 }}>
                  Merchant-First Partnership
                </div>
                <div style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6 }}>
                  We view our 5,000+ retail partners as long-term collaborators. We provide flexible commercial terms, transparent volume slab margins, and prioritized seasonal support.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================
            SECTION 2: MESSAGE FROM THE MANAGING DIRECTOR
        ======================================================== */}
        <div id="leadership" style={{ marginBottom: 44, scrollMarginTop: 80, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
          <div style={{
            ...corporateCardStyle,
            background: 'linear-gradient(135deg, #ffffff 0%, #fffdf8 50%, #fff7ed 100%)',
            border: '2px solid #fed7aa',
            position: 'relative'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <span style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: '#ffedd5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                flexShrink: 0
              }}>✍️</span>
              <div>
                <h2 style={{ fontSize: isMobile ? 19 : 25, fontWeight: 900, color: '#0a1d53', margin: 0, wordBreak: 'break-word' }}>
                  Message from the Managing Director
                </h2>
                <div style={{ fontSize: isMobile ? 11.5 : 12.5, color: '#ea580c', fontWeight: 800 }}>
                  Executive Leadership & Founding Vision
                </div>
              </div>
            </div>

            {/* Quote Block */}
            <div style={{
              position: 'relative',
              padding: isMobile ? '14px 12px 14px 16px' : '20px 24px 20px 28px',
              borderLeft: '4px solid #ea580c',
              background: 'rgba(255, 255, 255, 0.75)',
              borderRadius: '0 16px 16px 0',
              marginBottom: 16,
              boxSizing: 'border-box',
              width: '100%'
            }}>
              <p style={{
                fontSize: isMobile ? 13.5 : 16,
                color: '#334155',
                lineHeight: 1.7,
                fontStyle: 'italic',
                margin: 0,
                wordBreak: 'break-word'
              }}>
                "When we founded Ashirwad Enterprises in Patna back in 2004, our vision was simple yet demanding: build a distribution house that retailers could stake their livelihoods upon. FMCG products are daily consumer necessities; when a neighborhood store runs out of stock, they lose both immediate revenue and hard-earned customer loyalty.
                <br /><br />
                Over the past twenty years, our organization has grown from a single regional vehicle to a statewide logistics network covering all 38 districts of Bihar. Yet our foundational promise remains unchanged: every case that departs our Anisabad fulfillment center is 100% genuine, backed by statutory compliance, and delivered with genuine care for our merchant partner's success."
              </p>
            </div>

            {/* Signature & Credentials */}
            <div style={{
              display: 'flex',
              alignItems: isMobile ? 'flex-start' : 'center',
              flexDirection: isMobile ? 'column' : 'row',
              justifyContent: 'space-between',
              gap: 12,
              borderTop: '1px solid #fed7aa',
              paddingTop: 14,
              width: '100%',
              maxWidth: '100%',
              boxSizing: 'border-box'
            }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 900, color: '#0a1d53' }}>
                  Executive Directorate
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Ashirwad Enterprises Central Distribution Pvt. Ltd.
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#c2410c', fontWeight: 800, background: '#fff7ed', padding: '6px 12px', borderRadius: 999, border: '1px solid #fed7aa', maxWidth: '100%', boxSizing: 'border-box', flexWrap: 'wrap' }}>
                <span>🏛️ Patna Central Headquarters</span>
                <span>•</span>
                <span>Serving Bihar Since 2004</span>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================
            SECTION 3: 20-YEAR CORPORATE MILESTONES (HERITAGE)
        ======================================================== */}
        <div id="milestones" style={{ marginBottom: 44, scrollMarginTop: 80, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
          <div style={{ textAlign: 'center', marginBottom: 20, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 14px',
              borderRadius: 999,
              background: '#fff7ed',
              color: '#c2410c',
              border: '1px solid #fed7aa',
              fontWeight: 800,
              fontSize: 12,
              textTransform: 'uppercase',
              marginBottom: 8
            }}>
              <span>⏳ Heritage Timeline</span>
            </div>
            <h2 style={{ fontSize: isMobile ? 20 : 28, fontWeight: 900, color: '#0a1d53', margin: '0 0 6px', wordBreak: 'break-word' }}>
              Two Decades of Supply Chain Excellence (2004 – 2026)
            </h2>
            <p style={{ color: '#64748b', fontSize: isMobile ? 13.5 : 15, maxWidth: 650, margin: '0 auto', wordBreak: 'break-word' }}>
              Trace the evolution of Ashirwad Enterprises from its Patna founding into Eastern India’s premier authorized wholesale logistics partner.
            </p>
          </div>

          <div style={{ ...corporateCardStyle, padding: isMobile ? '16px 12px' : '28px 24px' }}>
            {/* Year Selector Pills */}
            <div style={{
              display: 'flex',
              gap: 8,
              width: '100%',
              maxWidth: '100%',
              boxSizing: 'border-box',
              minWidth: 0,
              overflowX: 'auto',
              paddingBottom: 12,
              marginBottom: 18,
              borderBottom: '1px solid #f1f5f9',
              scrollbarWidth: 'none',
              WebkitOverflowScrolling: 'touch'
            }}>
              {milestones.map((m, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveMilestoneTab(idx)}
                  style={{
                    background: activeMilestoneTab === idx ? 'linear-gradient(135deg, #0a1d53 0%, #004b93 100%)' : '#f8fafc',
                    color: activeMilestoneTab === idx ? '#ffffff' : '#475569',
                    border: activeMilestoneTab === idx ? 'none' : '1px solid #e2e8f0',
                    borderRadius: 14,
                    padding: isMobile ? '6px 12px' : '8px 16px',
                    fontWeight: 800,
                    fontSize: isMobile ? 12 : 13,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    boxShadow: activeMilestoneTab === idx ? '0 4px 12px rgba(10, 29, 83, 0.20)' : 'none',
                    transition: 'all 0.18s ease'
                  }}
                >
                  <span>{m.year}</span>
                  <span style={{ fontSize: 10, opacity: 0.8 }}>({m.badge})</span>
                </button>
              ))}
            </div>

            {/* Active Milestone Card */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeMilestoneTab}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
                style={{
                  background: milestones[activeMilestoneTab].bg,
                  border: `1.5px solid ${milestones[activeMilestoneTab].border}`,
                  borderRadius: 18,
                  padding: isMobile ? '16px 14px' : '26px 24px',
                  boxSizing: 'border-box',
                  width: '100%',
                  maxWidth: '100%'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <div style={{ fontSize: isMobile ? 20 : 28, fontWeight: 900, color: milestones[activeMilestoneTab].color }}>
                    Year {milestones[activeMilestoneTab].year}
                  </div>
                  <div style={{
                    fontSize: 11.5,
                    fontWeight: 900,
                    padding: '3px 10px',
                    borderRadius: 999,
                    background: '#ffffff',
                    color: milestones[activeMilestoneTab].color,
                    border: `1px solid ${milestones[activeMilestoneTab].border}`
                  }}>
                    {milestones[activeMilestoneTab].badge}
                  </div>
                </div>

                <h3 style={{ fontSize: isMobile ? 16.5 : 22, fontWeight: 900, color: '#0a1d53', marginBottom: 8, wordBreak: 'break-word' }}>
                  {milestones[activeMilestoneTab].title}
                </h3>

                <p style={{ fontSize: isMobile ? 13.5 : 15.5, color: '#334155', lineHeight: 1.65, margin: 0, wordBreak: 'break-word' }}>
                  {milestones[activeMilestoneTab].desc}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* ========================================================
            SECTION 4: CORPORATE DIVISIONS & ORGANIZATION
        ======================================================== */}
        <div id="divisions" style={{ marginBottom: 44, scrollMarginTop: 80, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
          <div style={{ textAlign: 'center', marginBottom: 20, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 14px',
              borderRadius: 999,
              background: '#eff6ff',
              color: '#1d4ed8',
              border: '1px solid #bfdbfe',
              fontWeight: 800,
              fontSize: 12,
              textTransform: 'uppercase',
              marginBottom: 8
            }}>
              <span>🏢 Organizational Structure</span>
            </div>
            <h2 style={{ fontSize: isMobile ? 20 : 28, fontWeight: 900, color: '#0a1d53', margin: '0 0 6px', wordBreak: 'break-word' }}>
              Company Divisions & Operational Structure
            </h2>
            <p style={{ color: '#64748b', fontSize: isMobile ? 13.5 : 15, maxWidth: 650, margin: '0 auto', wordBreak: 'break-word' }}>
              How our specialized teams maintain 24/7 fulfillment discipline across logistics, quality, and statutory accounts.
            </p>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
            gap: 16,
            width: '100%',
            maxWidth: '100%',
            boxSizing: 'border-box'
          }}>
            {[
              {
                icon: '🚚',
                title: 'Fleet Logistics & Route Management',
                lead: 'Logistics Command Desk',
                color: '#ea580c',
                bg: '#fff7ed',
                border: '#fed7aa',
                desc: 'Oversees daily distribution dispatch across state highways, route optimization algorithms, truck maintenance, and verified OTP driver handoff protocols across all 38 districts.'
              },
              {
                icon: '❄️',
                title: 'Cold-Chain & Quality Assurance',
                lead: 'Warehouse Operations Division',
                color: '#0284c7',
                bg: '#f0f9ff',
                border: '#bae6fd',
                desc: 'Manages climate-controlled beverage storage bays, moisture-locked snack handling, temperature telemetry, and automated FIFO (First-In, First-Out) stock rotation to maximize retail shelf life.'
              },
              {
                icon: '🤝',
                title: 'Commercial Merchant Relations',
                lead: 'Retailer Relationship Desk',
                color: '#059669',
                bg: '#ecfdf5',
                border: '#a7f3d0',
                desc: 'Dedicated account officers supporting 5,000+ retail merchants with custom credit agreements, volume slab margin consulting, festival inventory reservations, and billing inquiries.'
              },
              {
                icon: '📑',
                title: 'Regulatory Compliance & Statutory Accounts',
                lead: 'Finance & Governance Office',
                color: '#7e22ce',
                bg: '#faf5ff',
                border: '#e9d5ff',
                desc: 'Ensures 100% statutory adherence to Indian GST E-invoicing, E-way bill synchronization, HSN reporting, FSSAI hygiene standards, and annual corporate financial audits.'
              }
            ].map((div, idx) => (
              <div
                key={idx}
                className="corp-division-card"
                style={{
                  ...corporateCardStyle,
                  border: `1.5px solid ${div.border}`,
                  padding: isMobile ? '16px 14px' : '24px 22px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                  <div style={{
                    width: isMobile ? 38 : 44,
                    height: isMobile ? 38 : 44,
                    borderRadius: 12,
                    background: div.bg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: isMobile ? 19 : 22,
                    flexShrink: 0
                  }}>
                    {div.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: isMobile ? 15.5 : 17, fontWeight: 900, color: '#0a1d53', wordBreak: 'break-word' }}>
                      {div.title}
                    </div>
                    <div style={{ fontSize: isMobile ? 11.5 : 12, color: div.color, fontWeight: 700 }}>
                      {div.lead}
                    </div>
                  </div>
                </div>
                <p style={{ fontSize: isMobile ? 13 : 13.5, color: '#475569', lineHeight: 1.6, margin: 0, wordBreak: 'break-word' }}>
                  {div.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* ========================================================
            SECTION 5: CORPORATE CAMPUS & PHYSICAL INFRASTRUCTURE
        ======================================================== */}
        <div id="facilities" style={{ marginBottom: 44, scrollMarginTop: 80, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
          <div style={{ ...corporateCardStyle }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <span style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: '#eff6ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                flexShrink: 0
              }}>📦</span>
              <div>
                <h2 style={{ fontSize: isMobile ? 19 : 25, fontWeight: 900, color: '#0a1d53', margin: 0, wordBreak: 'break-word' }}>
                  Corporate Campus & Warehousing Infrastructure
                </h2>
                <div style={{ fontSize: isMobile ? 11.5 : 12.5, color: '#1d4ed8', fontWeight: 800 }}>
                  Patna Central Fulfillment Campus • Anisabad Bypass Road
                </div>
              </div>
            </div>

            <p style={{ color: '#475569', fontSize: isMobile ? 14 : 16, lineHeight: 1.65, marginBottom: 18, wordBreak: 'break-word' }}>
              Operating from our dedicated central distribution campus in Patna, Ashirwad Enterprises maintains modern warehousing facilities specifically engineered for high-velocity FMCG turnover and beverage storage.
            </p>

            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : isTablet ? '1fr' : 'repeat(3, 1fr)',
              gap: 14,
              width: '100%',
              maxWidth: '100%',
              boxSizing: 'border-box'
            }}>
              <div style={{ padding: '16px 14px', borderRadius: 16, background: '#f8fafc', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}>
                <div style={{ fontWeight: 800, fontSize: 14, color: '#0a1d53', marginBottom: 4 }}>
                  🏭 15,000+ Sq. Ft. Covered Space
                </div>
                <div style={{ fontSize: 12.5, color: '#64748b', lineHeight: 1.6 }}>
                  Heavy-duty industrial pallet racking designed to store and rotate tens of thousands of beverage cases and savory cartons safely.
                </div>
              </div>

              <div style={{ padding: '16px 14px', borderRadius: 16, background: '#f8fafc', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}>
                <div style={{ fontWeight: 800, fontSize: 14, color: '#0a1d53', marginBottom: 4 }}>
                  ❄️ Climate-Controlled Chambers
                </div>
                <div style={{ fontSize: 12.5, color: '#64748b', lineHeight: 1.6 }}>
                  Temperature-moderated warehouse bays shielding carbonated drinks and moisture-sensitive snacks from Bihar's extreme seasonal heat.
                </div>
              </div>

              <div style={{ padding: '16px 14px', borderRadius: 16, background: '#f8fafc', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}>
                <div style={{ fontWeight: 800, fontSize: 14, color: '#0a1d53', marginBottom: 4 }}>
                  🚛 Multi-Bay Dispatch Docks
                </div>
                <div style={{ fontSize: 12.5, color: '#64748b', lineHeight: 1.6 }}>
                  Concurrent loading and unloading bays allowing simultaneous intake of factory trailer consignments and dispatch of regional route trucks.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================
            SECTION 6: STATUTORY COMPLIANCE, QUALITY & GOVERNANCE
        ======================================================== */}
        <div id="governance" style={{ marginBottom: 44, scrollMarginTop: 80, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
          <div style={{ textAlign: 'center', marginBottom: 20, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 14px',
              borderRadius: 999,
              background: '#ecfdf5',
              color: '#047857',
              border: '1px solid #a7f3d0',
              fontWeight: 800,
              fontSize: 12,
              textTransform: 'uppercase',
              marginBottom: 8
            }}>
              <span>📜 Governance & Accreditations</span>
            </div>
            <h2 style={{ fontSize: isMobile ? 20 : 28, fontWeight: 900, color: '#0a1d53', margin: '0 0 6px', wordBreak: 'break-word' }}>
              Statutory Accreditations & Quality Protocols
            </h2>
            <p style={{ color: '#64748b', fontSize: isMobile ? 13.5 : 15, maxWidth: 650, margin: '0 auto', wordBreak: 'break-word' }}>
              Operating with complete legal transparency and food safety compliance under Indian statutory guidelines.
            </p>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : isTablet ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
            gap: 14,
            width: '100%',
            maxWidth: '100%',
            boxSizing: 'border-box'
          }}>
            {[
              {
                icon: '🥗',
                title: 'FSSAI Standards',
                badge: 'Food Safety Licensed',
                desc: 'Strict adherence to hygienic storage, clean handling, and batch expiry monitoring.'
              },
              {
                icon: '🏛️',
                title: 'GST Registered',
                badge: '100% Tax Compliant',
                desc: 'Official B2B tax invoice issuance with automated E-way bill synchronization for unhindered transit.'
              },
              {
                icon: '📜',
                title: 'Direct Franchise',
                badge: 'Authorized Agreement',
                desc: 'Direct corporate franchise contract guaranteeing authentic manufacturer batch warranty.'
              },
              {
                icon: '🔄',
                title: 'Automated FIFO',
                badge: 'Freshness Protocol',
                desc: 'First-In, First-Out warehouse management ensuring merchants receive consignments with maximum shelf life.'
              }
            ].map((gov, idx) => (
              <div
                key={idx}
                style={{
                  ...corporateCardStyle,
                  padding: isMobile ? '16px 14px' : '20px 16px',
                  borderRadius: 18,
                  textAlign: 'center'
                }}
              >
                <div style={{ fontSize: 28, marginBottom: 8 }}>{gov.icon}</div>
                <div style={{
                  display: 'inline-block',
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: '#f1f5f9',
                  color: '#475569',
                  fontSize: 11,
                  fontWeight: 800,
                  marginBottom: 8
                }}>
                  {gov.badge}
                </div>
                <div style={{ fontSize: 16, fontWeight: 900, color: '#0a1d53', marginBottom: 6, wordBreak: 'break-word' }}>
                  {gov.title}
                </div>
                <p style={{ fontSize: 12.5, color: '#64748b', lineHeight: 1.55, margin: 0, wordBreak: 'break-word' }}>
                  {gov.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* ========================================================
            SECTION 7: CORPORATE REGISTRY & REGISTERED OFFICE
        ======================================================== */}
        <div id="contact" style={{ marginBottom: 44, scrollMarginTop: 80, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
          <div style={{
            ...corporateCardStyle,
            background: 'linear-gradient(135deg, #ffffff 0%, #fffdf8 50%, #fff7ed 100%)',
            border: '2px solid #fed7aa',
            boxShadow: '0 16px 48px rgba(10, 29, 83, 0.06), 0 2px 8px rgba(0, 0, 0, 0.02)',
            position: 'relative',
            overflow: 'hidden',
            padding: isMobile ? '20px 14px' : '36px 32px'
          }}>
            {/* Ambient Background Glow */}
            <div style={{
              position: 'absolute',
              top: -60,
              right: -60,
              width: 220,
              height: 220,
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(234, 88, 12, 0.08) 0%, transparent 70%)',
              pointerEvents: 'none'
            }} />

            {/* Section Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
              <div>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 14px',
                  borderRadius: 999,
                  background: '#fff7ed',
                  color: '#c2410c',
                  border: '1px solid #fed7aa',
                  fontWeight: 800,
                  fontSize: 12,
                  textTransform: 'uppercase',
                  marginBottom: 8
                }}>
                  <span>📍 Registered Campus & Headquarters</span>
                </div>
                <h3 style={{ fontSize: isMobile ? 19 : 27, fontWeight: 900, color: '#0a1d53', margin: '0 0 6px', letterSpacing: '-0.015em', wordBreak: 'break-word' }}>
                  Ashirwad Enterprises Central Distribution Pvt. Ltd.
                </h3>
                <p style={{ color: '#64748b', fontSize: isMobile ? 13 : 15, margin: 0, lineHeight: 1.6, wordBreak: 'break-word' }}>
                  Official corporate headquarters, primary fulfillment center, fleet maintenance bays, and executive offices.
                </p>
              </div>

              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 14px',
                borderRadius: 12,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                fontSize: 12,
                color: '#334155',
                fontWeight: 700,
                maxWidth: '100%',
                boxSizing: 'border-box'
              }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', display: 'inline-block', flexShrink: 0, boxShadow: '0 0 6px #10b981' }} />
                <span>Patna Campus Operations: Active</span>
              </div>
            </div>

            {/* 4-Column Bento Credentials Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
              gap: 16,
              marginBottom: 24,
              width: '100%',
              maxWidth: '100%',
              boxSizing: 'border-box'
            }}>
              {/* Tile 1: Registered Campus Address */}
              <div style={{
                background: '#ffffff',
                border: '1.5px solid #fed7aa',
                borderRadius: 18,
                padding: isMobile ? '16px 14px' : '20px 18px',
                boxShadow: '0 4px 14px rgba(10, 29, 83, 0.03)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                boxSizing: 'border-box',
                width: '100%',
                maxWidth: '100%'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fff7ed', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: '#ea580c', flexShrink: 0 }}>
                      📍
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 900, color: '#0a1d53', wordBreak: 'break-word' }}>Registered Campus Address</div>
                      <div style={{ fontSize: 11, color: '#ea580c', fontWeight: 700 }}>Primary Master Warehouse Depot</div>
                    </div>
                  </div>
                  <p style={{ fontSize: 13.5, color: '#334155', lineHeight: 1.6, margin: '0 0 14px', fontWeight: 500, wordBreak: 'break-word' }}>
                    Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar, India
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', maxWidth: '100%' }}>
                  <button
                    type="button"
                    onClick={() => handleCopy('Patna Central Distribution Hub, Anisabad Bypass Road, Patna - 800002, Bihar, India', 'address')}
                    style={{
                      background: '#fff7ed',
                      color: '#c2410c',
                      border: '1px solid #fed7aa',
                      borderRadius: 10,
                      padding: '7px 14px',
                      fontWeight: 800,
                      fontSize: 12,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span>{copiedField === 'address' ? '✓' : '📋'}</span>
                    <span>{copiedField === 'address' ? 'Address Copied' : 'Copy Address'}</span>
                  </button>

                  <a
                    href="https://maps.google.com/?q=Anisabad+Patna+Bihar"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      background: '#f8fafc',
                      color: '#475569',
                      border: '1px solid #e2e8f0',
                      borderRadius: 10,
                      padding: '7px 14px',
                      fontWeight: 700,
                      fontSize: 12,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span>🗺️</span>
                    <span>Open in Maps</span>
                  </a>
                </div>
              </div>

              {/* Tile 2: Executive Helplines */}
              <div style={{
                background: '#ffffff',
                border: '1.5px solid #fed7aa',
                borderRadius: 18,
                padding: isMobile ? '16px 14px' : '20px 18px',
                boxShadow: '0 4px 14px rgba(10, 29, 83, 0.03)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                boxSizing: 'border-box',
                width: '100%',
                maxWidth: '100%'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: '#1d4ed8', flexShrink: 0 }}>
                      📞
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 900, color: '#0a1d53', wordBreak: 'break-word' }}>Executive Contact Helplines</div>
                      <div style={{ fontSize: 11, color: '#1d4ed8', fontWeight: 700 }}>Direct Regional Distribution Desk</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
                    <div style={{ fontSize: 14, color: '#0f172a', fontWeight: 800 }}>
                      Primary: <a href="tel:+919431024300" style={{ color: '#0a1d53', textDecoration: 'none' }}>+91 9431024300</a>
                    </div>
                    <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>
                      Operations: <a href="tel:+916203984567" style={{ color: '#475569', textDecoration: 'none' }}>+91 6203984567</a>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', maxWidth: '100%' }}>
                  <a
                    href="tel:+919431024300"
                    style={{
                      background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                      color: '#ffffff',
                      borderRadius: 10,
                      padding: '7px 16px',
                      fontWeight: 800,
                      fontSize: 12,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      boxShadow: '0 2px 8px rgba(234, 88, 12, 0.25)'
                    }}
                  >
                    <span>📞</span>
                    <span>Call Helpline Desk</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleCopy('+91 9431024300', 'phone')}
                    style={{
                      background: '#f8fafc',
                      color: '#475569',
                      border: '1px solid #e2e8f0',
                      borderRadius: 10,
                      padding: '7px 14px',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: 'pointer'
                    }}
                  >
                    {copiedField === 'phone' ? '✓ Copied' : 'Copy Number'}
                  </button>
                </div>
              </div>

              {/* Tile 3: Official WhatsApp Direct Desk */}
              <div style={{
                background: '#ffffff',
                border: '1.5px solid #a7f3d0',
                borderRadius: 18,
                padding: isMobile ? '16px 14px' : '20px 18px',
                boxShadow: '0 4px 14px rgba(10, 29, 83, 0.03)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                boxSizing: 'border-box',
                width: '100%',
                maxWidth: '100%'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <div style={{ width: 34, height: 34, borderRadius: 10, background: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: '#059669', flexShrink: 0 }}>
                      💬
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 900, color: '#0a1d53', wordBreak: 'break-word' }}>WhatsApp Official Helpline</div>
                      <div style={{ fontSize: 11, color: '#059669', fontWeight: 700 }}>Instant Merchant Inquiries & Orders</div>
                    </div>
                  </div>
                  <p style={{ fontSize: 13, color: '#334155', lineHeight: 1.6, margin: '0 0 14px', wordBreak: 'break-word' }}>
                    Connect with our dedicated logistics concierge on WhatsApp for order confirmation, invoice requests, and priority festival booking.
                  </p>
                </div>

                <div style={{ maxWidth: '100%' }}>
                  <a
                    href="https://wa.me/919431024300"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                      color: '#ffffff',
                      borderRadius: 10,
                      padding: '8px 18px',
                      fontWeight: 800,
                      fontSize: 12.5,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      boxShadow: '0 3px 10px rgba(5, 150, 105, 0.25)',
                      maxWidth: '100%',
                      boxSizing: 'border-box'
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
                      <path d="M20.52 3.48A11.8 11.8 0 0 0 12.06 0C5.43 0 .03 5.4.02 12.03a11.9 11.9 0 0 0 1.61 6L0 24l6.2-1.62a12 12 0 0 0 5.86 1.5h.01c6.63 0 12.03-5.4 12.03-12.03a11.9 11.9 0 0 0-3.58-8.37zm-8.45 18.3h-.01a9.9 9.9 0 0 1-5.02-1.37l-.36-.21-3.68.97.98-3.6-.24-.37a9.9 9.9 0 0 1-1.52-5.3c0-5.45 4.43-9.88 9.88-9.88a9.8 9.8 0 0 1 6.99 2.9 9.8 9.8 0 0 1 2.9 6.98c0 5.45-4.43 9.88-9.88 9.88zm5.42-7.39c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.29-.77.96-.94 1.16-.17.2-.35.22-.65.08-.3-.15-1.25-.47-2.39-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.29-.02-.45.13-.6.13-.13.3-.35.45-.52.15-.17.2-.29.3-.49.1-.2.05-.37-.03-.52-.07-.15-.66-1.61-.91-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.03 1.01-1.03 2.47 0 1.46 1.06 2.87 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.34z" />
                    </svg>
                    <span>Chat on Official WhatsApp</span>
                  </a>
                </div>
              </div>

              {/* Tile 4: Operating Schedule & Email */}
              <div style={{
                background: '#ffffff',
                border: '1.5px solid #fed7aa',
                borderRadius: 18,
                padding: isMobile ? '16px 14px' : '20px 18px',
                boxShadow: '0 4px 14px rgba(10, 29, 83, 0.03)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                boxSizing: 'border-box',
                width: '100%',
                maxWidth: '100%'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <div style={{ width: 34, height: 34, borderRadius: 10, background: '#faf5ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: '#7e22ce', flexShrink: 0 }}>
                      ⏰
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 900, color: '#0a1d53', wordBreak: 'break-word' }}>Operating Hours & Email</div>
                      <div style={{ fontSize: 11, color: '#7e22ce', fontWeight: 700 }}>Dispatch Desk & Correspondence</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.6, marginBottom: 8, wordBreak: 'break-word' }}>
                    <strong>Hours:</strong> Mon – Sat: 7:00 AM – 9:00 PM IST<br />
                    <span style={{ fontSize: 12, color: '#64748b' }}>(Sunday: Emergency Logistics Only)</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 12, wordBreak: 'break-all' }}>
                    <strong>Email:</strong> ashirwadenterprises.patna@gmail.com
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', maxWidth: '100%' }}>
                  <a
                    href="mailto:ashirwadenterprises.patna@gmail.com"
                    style={{
                      background: '#f8fafc',
                      color: '#0a1d53',
                      border: '1px solid #cbd5e1',
                      borderRadius: 10,
                      padding: '7px 14px',
                      fontWeight: 800,
                      fontSize: 12,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <span>✉️</span>
                    <span>Send Email</span>
                  </a>

                  <Link
                    to="/contact"
                    style={{
                      background: '#fff7ed',
                      color: '#c2410c',
                      border: '1px solid #fed7aa',
                      borderRadius: 10,
                      padding: '7px 14px',
                      fontWeight: 800,
                      fontSize: 12,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    <span>Contact Form</span>
                    <span>➔</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Bottom Statutory Compliance Strip */}
            <div style={{
              borderTop: '1px solid #fed7aa',
              paddingTop: 16,
              display: 'flex',
              flexDirection: isMobile ? 'column' : 'row',
              alignItems: isMobile ? 'flex-start' : 'center',
              justifyContent: 'space-between',
              gap: 12,
              fontSize: 12,
              color: '#64748b',
              width: '100%',
              maxWidth: '100%',
              boxSizing: 'border-box'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
                <span style={{ fontWeight: 800, color: '#0f172a' }}>Statutory Registrations:</span>
                <span style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: 6, fontWeight: 700, color: '#334155', wordBreak: 'break-all' }}>
                  GSTIN: {adminProfile?.gstin || '10ABCDE1234F1Z5'}
                </span>
                <span style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: 6, fontWeight: 700, color: '#334155' }}>
                  FSSAI Food Safety Licensed
                </span>
                <span style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: 6, fontWeight: 700, color: '#334155' }}>
                  CIN: B2B Private Limited Entity
                </span>
              </div>

              <div style={{ fontWeight: 700, color: '#ea580c' }}>
                ✓ Official Authorized Corporate Headquarters
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
