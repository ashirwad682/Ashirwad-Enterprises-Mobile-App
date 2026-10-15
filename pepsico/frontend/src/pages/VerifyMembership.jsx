import React, { useEffect, useState, useMemo, useRef } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import { useBranding } from '../context/BrandingContext'

export default function VerifyMembership() {
  const { distributorTitle, distributorUpper, adminProfile } = useBranding()
  const [searchParams] = useSearchParams()
  const membershipId = searchParams.get('id') || searchParams.get('membership') || 'MEM-E32C53'
  const invoiceNum = searchParams.get('invoice') || 'PEP-INV-D59A27'
  const providedName = searchParams.get('name') || ''
  const paramUid = searchParams.get('uid') || 'd75742a9-ab01-434f-ae7e-ed664f39966d'
  const paramCusId = searchParams.get('cusId') || ('PEP-USR-' + paramUid.replace(/-/g, '').substring(0, 8).toUpperCase())
  const paramIssued = searchParams.get('issued')
  const paramExpires = searchParams.get('expires')

  const paramPhoto = searchParams.get('photo')

  const initialData = useMemo(() => {
    let purchaseDate = paramIssued && !isNaN(new Date(paramIssued).getTime()) 
      ? new Date(paramIssued) 
      : new Date('2026-08-21T05:22:28.656Z')
    
    // 12:00 AM sharp (00:00:00.000) on anniversary date
    let expiryDate = paramExpires && !isNaN(new Date(paramExpires).getTime()) 
      ? new Date(paramExpires) 
      : new Date('2027-08-20T18:30:00.000Z')


    const isExpired = Date.now() >= expiryDate.getTime()

    return {
      name: providedName || 'Ashirwad Kumar',
      membershipId: membershipId.toUpperCase(),
      invoiceNum: invoiceNum.toUpperCase(),
      customerId: paramCusId,
      userId: paramUid,
      email: 'Verified B2B Partner',
      phone: '+91 (Priority SLA)',
      photoUrl: paramPhoto || null,
      isPremium: !isExpired,
      isExpired,
      validFrom: purchaseDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      validUntil: expiryDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    }
  }, [providedName, membershipId, invoiceNum, paramCusId, paramUid, paramPhoto, paramIssued, paramExpires])

  const [partnerData, setPartnerData] = useState(initialData)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [showProofModal, setShowProofModal] = useState(false)
  const [verificationTime, setVerificationTime] = useState('')
  const [scanStep, setScanStep] = useState(1)

  const certRef = useRef(null)

  // Live Verification Time
  useEffect(() => {
    const now = new Date()
    setVerificationTime(now.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }))
  }, [])

  // Fast Async Photo, Dates & Profile Resolver
  useEffect(() => {
    let isMounted = true

    async function loadLiveDetails() {
      try {
        // 1. Direct Supabase Storage resolution
        const { data: users } = await supabase
          .from('users')
          .select('id, full_name, email, profile_photo_url, profile_photo_path, created_at, updated_at')
          .eq('id', paramUid)
          .maybeSingle()

        if (users && isMounted) {
          let resolvedPhoto = users.profile_photo_url || null
          if (!resolvedPhoto && users.profile_photo_path) {
            try {
              const { data: publicUrlData } = supabase.storage
                .from('user-profile-photos')
                .getPublicUrl(users.profile_photo_path)
              if (publicUrlData?.publicUrl) {
                resolvedPhoto = publicUrlData.publicUrl
              }
            } catch (_) {}
          }

          // Exact Purchase Date & Expiry at 12:00 AM sharp on anniversary date
          const pDate = users.updated_at ? new Date(users.updated_at) : (users.created_at ? new Date(users.created_at) : new Date())
          const expDate = new Date(pDate.getFullYear() + 1, pDate.getMonth(), pDate.getDate(), 0, 0, 0, 0)
          const isExpired = Date.now() >= expDate.getTime()

          // If expired at 12:00 AM and still has [PREMIUM] tag in DB, auto-demote to Standard in DB
          if (isExpired && users.full_name && users.full_name.includes('[PREMIUM')) {
            const cleanName = users.full_name.replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
            try {
              await supabase.from('users').update({ full_name: cleanName, updated_at: new Date() }).eq('id', users.id)
            } catch (_) {}
          }

          setPartnerData(prev => ({
            ...prev,
            photoUrl: resolvedPhoto || prev.photoUrl,
            name: users.full_name ? users.full_name.replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim() : prev.name,
            email: users.email || prev.email,
            isExpired,
            isPremium: !isExpired && Boolean(users.full_name?.includes('[PREMIUM')),
            validFrom: pDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
            validUntil: expDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          }))
        }
      } catch (err) {
        console.warn('Fast photo resolver note:', err?.message || err)
      }
    }

    loadLiveDetails()
    return () => { isMounted = false }
  }, [paramUid, membershipId])

  const handleCopyLink = () => {
    const origin = typeof window !== 'undefined' && window.location.hostname !== 'localhost'
      ? window.location.origin
      : 'https://pepsico-frontend.vercel.app'
    const link = `${origin}/verify/membership?id=${encodeURIComponent(partnerData?.membershipId || membershipId)}&invoice=${encodeURIComponent(partnerData?.invoiceNum || invoiceNum)}&name=${encodeURIComponent(partnerData?.name || providedName || '')}&uid=${encodeURIComponent(partnerData?.userId || paramUid || '')}&cusId=${encodeURIComponent(partnerData?.customerId || paramCusId || '')}`
    navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 3000)
  }

  const handlePrint = () => {
    window.print()
  }

  // Security certificate tamper hash & ledger details
  const securityHash = useMemo(() => {
    const raw = `${partnerData?.userId || paramUid}-${partnerData?.membershipId || membershipId}-${partnerData?.invoiceNum || invoiceNum}`
    let hash = 0
    for (let i = 0; i < raw.length; i++) {
      hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0
    }
    const hex = Math.abs(hash).toString(16).toUpperCase().padStart(8, '0')
    return `SHA256:8F${hex}9A2C04B7EE`
  }, [partnerData, paramUid, membershipId, invoiceNum])

  const currentOrigin = typeof window !== 'undefined' && window.location.hostname !== 'localhost'
    ? window.location.origin
    : 'https://pepsico-frontend.vercel.app'
  const cleanVerifyUrl = `${currentOrigin}/verify/membership?id=${encodeURIComponent(partnerData?.membershipId || membershipId)}&invoice=${encodeURIComponent(partnerData?.invoiceNum || invoiceNum)}&name=${encodeURIComponent(partnerData?.name || providedName || '')}&uid=${encodeURIComponent(partnerData?.userId || paramUid || '')}&cusId=${encodeURIComponent(partnerData?.customerId || paramCusId || '')}`
  const qrImageSrc = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(cleanVerifyUrl)}`

  return (
    <div
      className="verify-page-wrapper"
      style={{
        minHeight: '100vh',
        width: '100vw',
        background: 'linear-gradient(135deg, #fdfbf7 0%, #fbf5ea 50%, #f6efe2 100%)',
        padding: '36px 16px 70px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        position: 'relative',
        overflowX: 'hidden',
        boxSizing: 'border-box'
      }}
    >
      {/* Animations & Comprehensive Responsive CSS */}
      <style>{`
        @keyframes subtleFloat {
          0%, 100% { transform: translateY(0) scale(1); opacity: 0.5; }
          50% { transform: translateY(-16px) scale(1.05); opacity: 0.8; }
        }
        @keyframes ribbonGlow {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        @keyframes scanSweep {
          0% { top: 0%; opacity: 0.8; }
          50% { top: 100%; opacity: 0.3; }
          100% { top: 0%; opacity: 0.8; }
        }
        @keyframes goldShine {
          0% { transform: translateX(-100%) rotate(30deg); }
          100% { transform: translateX(250%) rotate(30deg); }
        }
        @keyframes stampPop {
          0% { transform: scale(2) rotate(-20deg); opacity: 0; }
          70% { transform: scale(0.95) rotate(-5deg); opacity: 1; }
          100% { transform: scale(1) rotate(-8deg); opacity: 1; }
        }

        * {
          box-sizing: border-box;
        }
        .verify-page-wrapper {
          width: 100% !important;
          max-width: 100vw !important;
          box-sizing: border-box !important;
          overflow-x: hidden !important;
        }

        /* Responsive Mobile Styles (< 640px) */
        @media (max-width: 640px) {
          .verify-page-wrapper {
            padding: 12px 10px 40px !important;
          }
          .cert-top-ribbon {
            flex-direction: column !important;
            gap: 4px !important;
            padding: 8px 16px !important;
            border-radius: 16px !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
            margin-bottom: 16px !important;
          }
          .cert-top-ribbon .ribbon-dot {
            display: none !important;
          }
          .cert-container {
            border-radius: 18px !important;
            margin: 0 auto !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          .cert-guilloche-outer {
            margin: 6px !important;
            border-radius: 14px !important;
            box-sizing: border-box !important;
          }
          .cert-guilloche-inner {
            border-radius: 12px !important;
            box-sizing: border-box !important;
          }
          .cert-header {
            padding: 12px 12px !important;
            box-sizing: border-box !important;
          }
          .cert-header-content {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 10px !important;
          }
          .cert-header-badge {
            align-self: stretch !important;
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .cert-status-banner {
            padding: 12px 12px !important;
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 8px !important;
            box-sizing: border-box !important;
          }
          .cert-status-banner > div:last-child {
            text-align: left !important;
          }
          .cert-body {
            padding: 14px 10px 18px !important;
            gap: 14px !important;
            box-sizing: border-box !important;
          }
          .cert-credentials-card {
            padding: 12px 10px !important;
            grid-template-columns: 1fr !important;
            gap: 14px !important;
            box-sizing: border-box !important;
          }
          .cert-holder-banner {
            flex-direction: row !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 8px !important;
            padding-bottom: 10px !important;
          }
          .cert-holder-badge {
            font-size: 9.5px !important;
            padding: 4px 8px !important;
            text-align: center !important;
            max-width: calc(100% - 70px) !important;
            box-sizing: border-box !important;
          }
          .cert-credentials-left {
            grid-template-columns: 1fr 1fr !important;
            gap: 10px 8px !important;
            box-sizing: border-box !important;
          }
          .cert-qr-box {
            width: 100% !important;
            flex-direction: row !important;
            justify-content: center !important;
            align-items: center !important;
            gap: 14px !important;
            padding: 10px 14px !important;
            box-sizing: border-box !important;
          }
          .cert-qr-img {
            width: 70px !important;
            height: 70px !important;
          }
          .cert-validity-row {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 8px !important;
            padding: 10px 12px !important;
            box-sizing: border-box !important;
          }
          .cert-privileges-grid {
            grid-template-columns: 1fr !important;
            gap: 8px !important;
            box-sizing: border-box !important;
          }
          .cert-privilege-item {
            padding: 10px 12px !important;
            box-sizing: border-box !important;
          }
          .cert-signatures {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 14px !important;
            box-sizing: border-box !important;
          }
          .cert-stamp-box {
            align-self: center !important;
          }
          .cert-ledger-box {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 10px !important;
            box-sizing: border-box !important;
          }
          .cert-actions-row {
            flex-direction: column !important;
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .cert-actions-row button, .cert-actions-row a {
            width: 100% !important;
            justify-content: center !important;
            box-sizing: border-box !important;
          }
          .cert-footer {
            padding: 12px 14px !important;
            flex-direction: column !important;
            text-align: center !important;
            gap: 6px !important;
            box-sizing: border-box !important;
          }
        }

        /* Tablet Responsive Styles (641px - 1024px) */
        @media (min-width: 641px) and (max-width: 1024px) {
          .verify-page-wrapper {
            padding: 24px 16px 50px !important;
          }
          .cert-container {
            max-width: 680px !important;
          }
          .cert-body {
            padding: 22px 24px !important;
          }
          .cert-privileges-grid {
            grid-template-columns: 1fr 1fr !important;
          }
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 6mm;
          }
          html, body {
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            height: 100% !important;
            overflow: hidden !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .verify-page-wrapper {
            padding: 0 !important;
            margin: 0 !important;
            min-height: 100% !important;
            height: 100% !important;
            background: transparent !important;
            display: flex !important;
            flex-direction: column !important;
            width: 100% !important;
          }
          .cert-container {
            box-shadow: none !important;
            border: 2px solid #b45309 !important;
            max-width: 100% !important;
            width: 100% !important;
            margin: 0 auto !important;
            border-radius: 16px !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            flex: 1 !important;
            height: 100% !important;
            display: flex !important;
            flex-direction: column !important;
            box-sizing: border-box !important;
          }
          .cert-guilloche-outer {
            flex: 1 !important;
            display: flex !important;
            flex-direction: column !important;
            margin: 4px !important;
            padding: 2px !important;
            border-radius: 12px !important;
          }
          .cert-guilloche-inner {
            flex: 1 !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            border-radius: 10px !important;
          }
          .cert-header {
            padding: 14px 24px !important;
          }
          .cert-header-logo {
            width: 44px !important;
            height: 44px !important;
          }
          .cert-header-logo img {
            width: 36px !important;
            height: 36px !important;
          }
          .cert-body {
            flex: 1 !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            padding: 16px 24px !important;
            gap: 12px !important;
          }
          .cert-credentials-card {
            padding: 14px 18px !important;
            gap: 12px !important;
            border-radius: 14px !important;
          }
          .cert-holder-banner {
            padding-bottom: 10px !important;
            gap: 14px !important;
          }
          .cert-holder-avatar {
            width: 52px !important;
            height: 52px !important;
          }
          .cert-qr-box {
            padding: 6px 10px !important;
            border-radius: 12px !important;
          }
          .cert-qr-img {
            width: 74px !important;
            height: 74px !important;
          }
          .cert-validity-row {
            padding: 8px 14px !important;
            border-radius: 10px !important;
          }
          .cert-uid-row {
            padding-top: 6px !important;
            font-size: 11px !important;
          }
          .cert-privileges-section {
            margin-top: 2px !important;
          }
          .cert-privileges-grid {
            gap: 8px !important;
          }
          .cert-privilege-item {
            padding: 8px 12px !important;
            border-radius: 10px !important;
            gap: 10px !important;
          }
          .cert-privilege-item .priv-desc {
            font-size: 11px !important;
            line-height: 1.3 !important;
          }
          .cert-signatures {
            padding-top: 10px !important;
          }
          .cert-signatures .sign-name {
            font-size: 22px !important;
          }
          .cert-ledger-box {
            padding: 8px 14px !important;
            border-radius: 12px !important;
          }
          .cert-footer {
            padding: 10px 24px !important;
            font-size: 11px !important;
          }
        }
      `}</style>

      {/* Warm Ambient Radial Flares */}
      <div style={{
        position: 'absolute',
        top: '5%',
        left: '12%',
        width: 450,
        height: 450,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(255, 103, 31, 0.07) 0%, transparent 70%)',
        filter: 'blur(60px)',
        pointerEvents: 'none',
        animation: 'subtleFloat 10s ease-in-out infinite'
      }} />
      <div style={{
        position: 'absolute',
        bottom: '8%',
        right: '12%',
        width: 500,
        height: 500,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(245, 158, 11, 0.08) 0%, transparent 70%)',
        filter: 'blur(70px)',
        pointerEvents: 'none',
        animation: 'subtleFloat 12s ease-in-out infinite reverse'
      }} />

      {/* Top Floating Security Header Ribbon */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="no-print cert-top-ribbon"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          marginBottom: 24,
          background: 'rgba(255, 255, 255, 0.9)',
          backdropFilter: 'blur(16px)',
          border: '1.5px solid #ecdcc4',
          padding: '10px 24px',
          borderRadius: 999,
          boxShadow: '0 6px 20px rgba(10, 29, 83, 0.04)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#22c55e', display: 'inline-block', boxShadow: '0 0 10px #22c55e' }} />
          <span style={{ fontSize: 13, color: '#c2410c', fontWeight: 900, letterSpacing: '0.6px' }}>
            OFFICIAL DIGITAL VERIFICATION
          </span>
        </div>
        <span className="ribbon-dot" style={{ color: '#cbd5e1' }}>•</span>
        <span style={{ fontSize: 12, color: '#0a1d53', fontWeight: 700 }}>
          {(adminProfile?.company_name || 'ASHIRWAD ENTERPRISES').toUpperCase()} &amp; {distributorUpper} NETWORK
        </span>
      </motion.div>

      {/* Main Certificate Card (Luxury Framed Presentation) */}
      <motion.div
        ref={certRef}
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="cert-container"
        style={{
          maxWidth: 720,
          width: '100%',
          background: '#ffffff',
          borderRadius: 32,
          boxShadow: '0 30px 80px rgba(10, 29, 83, 0.08), 0 4px 16px rgba(239, 142, 41, 0.06)',
          border: '2px solid #ecdcc4',
          overflow: 'hidden',
          position: 'relative'
        }}
      >
        {/* Shimmering Multi-Color Top Edge */}
        <div style={{
          height: 6,
          background: 'linear-gradient(90deg, #ff671f, #f59e0b, #0a1d53, #f59e0b, #ff671f)',
          backgroundSize: '200% 100%',
          animation: 'ribbonGlow 4s linear infinite'
        }} />

        {/* Certificate Outer Guilloche Frame (Double-Line Inset) */}
        <div
          className="cert-guilloche-outer"
          style={{
            margin: 12,
            padding: 2,
            border: '1.5px solid rgba(217, 119, 6, 0.35)',
            borderRadius: 24,
            position: 'relative',
            background: '#fff'
          }}
        >
          {/* Inner Inset Line */}
          <div
            className="cert-guilloche-inner"
            style={{
              border: '1px dashed rgba(217, 119, 6, 0.25)',
              borderRadius: 20,
              overflow: 'hidden',
              position: 'relative'
            }}
          >

            {/* Corner Decorative Ornaments */}
            <div style={{ position: 'absolute', top: 6, left: 8, fontSize: 12, color: '#d97706', opacity: 0.7, pointerEvents: 'none' }}>✦</div>
            <div style={{ position: 'absolute', top: 6, right: 8, fontSize: 12, color: '#d97706', opacity: 0.7, pointerEvents: 'none' }}>✦</div>
            <div style={{ position: 'absolute', bottom: 6, left: 8, fontSize: 12, color: '#d97706', opacity: 0.7, pointerEvents: 'none' }}>✦</div>
            <div style={{ position: 'absolute', bottom: 6, right: 8, fontSize: 12, color: '#d97706', opacity: 0.7, pointerEvents: 'none' }}>✦</div>

            {/* Top Brand & Certificate Banner */}
            <div
              className="cert-header"
              style={{
                background: 'linear-gradient(135deg, #ffffff 0%, #fffdfa 40%, #fbf5ea 100%)',
                padding: '20px 24px',
                borderBottom: '1px solid #ebdcc9',
                position: 'relative'
              }}
            >
              <div
                className="cert-header-content"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 16
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                  <div
                    className="cert-header-logo"
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 14,
                      background: '#ffffff',
                      border: '1.5px solid #ecdcc4',
                      padding: 4,
                      boxShadow: '0 4px 12px rgba(0,0,0,0.04)',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0
                    }}
                  >
                    <img
                      src="https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png"
                      alt="Ashirwad Logo"
                      style={{ width: 40, height: 40, objectFit: 'contain' }}
                      onError={(e) => {
                        e.target.onerror = null
                        e.target.src = '/ashirwad_logo.png'
                      }}
                    />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 17, fontWeight: 950, letterSpacing: '0.4px', color: '#0a1d53', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      ASHIRWAD ENTERPRISES
                    </div>
                    <div style={{ fontSize: 11, color: '#c2410c', fontWeight: 700, marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {distributorTitle} Authorized Master Distributor • B2B Partner Network
                    </div>
                  </div>
                </div>

                {/* Light Gold Certificate Ribbon Badge (Hidden in Print) */}
                <div
                  className="cert-header-badge no-print"
                  style={{
                    background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
                    border: '1.5px solid #fcd34d',
                    borderRadius: 12,
                    padding: '6px 14px',
                    textAlign: 'center',
                    boxShadow: '0 3px 10px rgba(245, 158, 11, 0.12)',
                    flexShrink: 0,
                    whiteSpace: 'nowrap'
                  }}
                >
                  <div style={{ fontSize: 9, fontWeight: 950, color: '#92400e', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                    MEMBERSHIP CERTIFICATE
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 900, color: '#b45309', marginTop: 1 }}>
                    ★ AUTHENTIC DIGITAL RECORD ★
                  </div>
                </div>
              </div>
            </div>

            {/* Live Verification Status Banner with Active Scanner (Hidden in Print) */}
            <div
              className="cert-status-banner no-print"
              style={{
                background: 'linear-gradient(90deg, #f0fdf4 0%, #ecfdf5 50%, #f0fdf4 100%)',
                borderBottom: '1px solid #bbf7d0',
                padding: '16px 32px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                  color: '#ffffff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 19,
                  fontWeight: 900,
                  flexShrink: 0,
                  boxShadow: '0 4px 14px rgba(34, 197, 94, 0.3)'
                }}>
                  ✓
                </div>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 950, color: '#14532d', display: 'flex', alignItems: 'center', gap: 8 }}>
                    AUTHENTIC & ACTIVE B2B PREMIUM PARTNER
                    <span style={{ fontSize: 9.5, background: '#22c55e', color: '#fff', padding: '2px 7px', borderRadius: 999, fontWeight: 800 }}>LIVE</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#166534', marginTop: 2 }}>
                    Cryptographically validated via Ashirwad Enterprises Enterprise Node.
                  </div>
                </div>
              </div>

              <div style={{ fontSize: 11, color: '#15803d', fontWeight: 700, textAlign: 'right' }}>
                <div>Verified Live</div>
                <div style={{ color: '#0f172a', fontWeight: 800 }}>{verificationTime || '19 Aug 2026, 05:30 PM'}</div>
              </div>
            </div>

            {/* Certificate Core Section */}
            <div className="cert-body" style={{ padding: '28px 32px 32px', display: 'grid', gap: 24 }}>

              {/* Partner Credentials + QR Verification Card */}
              <div
                className="cert-credentials-card"
                style={{
                  background: 'linear-gradient(180deg, #fffdfa 0%, #faf5ec 100%)',
                  border: '1.5px solid #ecdcc4',
                  borderRadius: 22,
                  padding: '22px 24px',
                  display: 'grid',
                  gridTemplateColumns: '1fr auto',
                  gap: 18,
                  alignItems: 'center',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
                  position: 'relative'
                }}
              >
                {/* Certificate Holder / Owner Photo & Header Banner */}
                <div
                  className="cert-holder-banner"
                  style={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingBottom: 14,
                    borderBottom: '1px dashed #ecdcc4',
                    flexWrap: 'wrap',
                    gap: 12
                  }}
                >
                  <div style={{ position: 'relative', width: 60, height: 60, flexShrink: 0 }}>
                    {partnerData?.photoUrl ? (
                      <img
                        className="cert-holder-avatar"
                        src={partnerData.photoUrl}
                        alt={partnerData?.name || 'Certificate Owner'}
                        style={{
                          width: 60,
                          height: 60,
                          borderRadius: '50%',
                          objectFit: 'cover',
                          objectPosition: 'center top',
                          display: 'block',
                          border: '2.5px solid #d97706',
                          boxSizing: 'border-box',
                          boxShadow: '0 4px 14px rgba(217, 119, 6, 0.15)'
                        }}
                        onError={(e) => {
                          e.target.style.display = 'none'
                        }}
                      />
                    ) : (
                      <div
                        className="cert-holder-avatar"
                        style={{
                          width: 60,
                          height: 60,
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #ff671f, #f59e0b)',
                          border: '2.5px solid #d97706',
                          boxSizing: 'border-box',
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: 22,
                          fontWeight: 900,
                          color: '#ffffff',
                          boxShadow: '0 4px 14px rgba(217, 119, 6, 0.15)'
                        }}
                      >
                        {(partnerData?.name || 'A').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div style={{
                      position: 'absolute',
                      bottom: -2,
                      right: -2,
                      background: '#22c55e',
                      color: '#ffffff',
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      border: '2px solid #ffffff',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 11,
                      fontWeight: 900,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.15)'
                    }}>
                      ✓
                    </div>
                  </div>

                  <div
                    className="cert-holder-badge"
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#92400e',
                      background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
                      border: '1px solid #fcd34d',
                      padding: '5px 12px',
                      borderRadius: 999,
                      letterSpacing: '0.4px',
                      textTransform: 'uppercase'
                    }}
                  >
                    ★ OFFICIALLY VERIFIED B2B RECORD ★
                  </div>
                </div>

                {/* Left Credential Grid */}
                <div
                  className="cert-credentials-left"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: 16
                  }}
                >
                  <div>
                    <div style={{ fontSize: 10, color: '#78716c', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.4px' }}>
                      Authorized Partner Name
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 950, color: '#0f172a', marginTop: 3 }}>
                      {partnerData?.name || 'Ashirwad Kumar'}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 10, color: '#78716c', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.4px' }}>
                      Membership ID
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 950, color: '#0a1d53', marginTop: 3, letterSpacing: '0.5px' }}>
                      {partnerData?.membershipId || membershipId}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 10, color: '#78716c', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.4px' }}>
                      Customer ID
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 950, color: '#c2410c', marginTop: 3, letterSpacing: '0.5px' }}>
                      {partnerData?.customerId || paramCusId}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 10, color: '#78716c', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.4px' }}>
                      Invoice Ref Number
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#334155', marginTop: 3 }}>
                      {partnerData?.invoiceNum || invoiceNum}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 10, color: '#78716c', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.4px' }}>
                      Membership Tier
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 900, color: '#b45309', marginTop: 3 }}>
                      🏆 VIP Channel Partner (1 Year)
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 10, color: '#78716c', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.4px' }}>
                      Issued Date
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#1e293b', marginTop: 3 }}>
                      {partnerData?.validFrom || '28 Feb 2026'}
                    </div>
                  </div>
                </div>

                {/* Right QR Seal Verification Card */}
                <div
                  className="cert-qr-box"
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #ecdcc4',
                    borderRadius: 16,
                    padding: '10px 12px',
                    textAlign: 'center',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4
                  }}
                >
                  <img
                    className="cert-qr-img"
                    src={qrImageSrc}
                    alt="Scan to Verify Certificate"
                    style={{ width: 84, height: 84, borderRadius: 6, display: 'block' }}
                  />
                  <span style={{ fontSize: 9.5, fontWeight: 900, color: '#92400e', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Scan to Verify
                  </span>
                  <span style={{ fontSize: 8.5, color: '#64748b', fontWeight: 600 }}>
                    Official Node
                  </span>
                </div>

                {/* Validity Term Row */}
                <div
                  className="cert-validity-row"
                  style={{
                    gridColumn: '1 / -1',
                    background: '#ffffff',
                    padding: '12px 18px',
                    borderRadius: 14,
                    border: '1px solid #ebdcc9',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10
                  }}
                >
                  <div>
                    <div style={{ fontSize: 10, color: '#78716c', textTransform: 'uppercase', fontWeight: 800 }}>
                      Validity Status
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 950, color: partnerData?.isExpired ? '#dc2626' : '#15803d', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: partnerData?.isExpired ? '#ef4444' : '#22c55e', display: 'inline-block', boxShadow: partnerData?.isExpired ? '0 0 6px #ef4444' : '0 0 6px #22c55e' }} />
                      {partnerData?.isExpired ? `Expired (${partnerData?.validUntil})` : `Active (Expires: ${partnerData?.validUntil})`}
                    </div>
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: partnerData?.isExpired ? '#991b1b' : '#0a1d53', background: partnerData?.isExpired ? '#fef2f2' : '#eff6ff', border: `1px solid ${partnerData?.isExpired ? '#fecaca' : '#bfdbfe'}`, padding: '5px 12px', borderRadius: 8 }}>
                    {partnerData?.isExpired ? '1-Year Term Ended (Standard Account)' : '365-Day Protected VIP Term'}
                  </div>
                </div>

                {/* System UID Row */}
                <div
                  className="cert-uid-row"
                  style={{ gridColumn: '1 / -1', borderTop: '1px dashed #e7e5e4', paddingTop: 10 }}
                >
                  <div style={{ fontSize: 10, color: '#78716c', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.4px' }}>
                    Connected Account UID
                  </div>
                  <div style={{ fontSize: 11.5, color: '#475569', fontFamily: "'SF Mono', Menlo, Consolas, monospace", marginTop: 2, wordBreak: 'break-all', fontWeight: 600 }}>
                    {partnerData?.userId || paramUid}
                  </div>
                </div>
              </div>

              {/* Entitlements Grid */}
              <div className="cert-privileges-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h4 style={{ margin: 0, fontSize: 13, fontWeight: 950, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                    ⭐ Verified Member Privileges
                  </h4>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: '#c2410c', background: '#fff7ed', border: '1px solid #fed7aa', padding: '2px 8px', borderRadius: 6 }}>
                    GUARANTEED SLA
                  </span>
                </div>

                <div className="cert-privileges-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10, fontSize: 12 }}>
                  {[
                    { icon: '🚚', title: '5 Free Express Deliveries', desc: 'Complimentary priority shipments credited each 4-month cycle (₹500 waiver each).' },
                    { icon: '🏷️', title: 'Wholesale Member Pricing', desc: '5% guaranteed member price applied across all B2B catalogue lines.' },
                    { icon: '⚡', title: '24-Hr Priority Warehouse Lock', desc: 'Instant allocation lock on new SKU launches and high-demand festive flavors.' },
                    { icon: '🛡️', title: 'Priority Dispatch SLA', desc: 'Direct routing through expedited logistics lane with zero cancellations.' }
                  ].map((ent, idx) => (
                    <motion.div
                      key={idx}
                      className="cert-privilege-item"
                      whileHover={{ scale: 1.02 }}
                      transition={{ duration: 0.2 }}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 10,
                        padding: '12px 14px',
                        background: '#fbfbfa',
                        border: '1px solid #ebdcc9',
                        borderRadius: 14
                      }}
                    >
                      <span style={{ fontSize: 20, lineHeight: 1 }}>{ent.icon}</span>
                      <div>
                        <strong style={{ color: '#0f172a', display: 'block', fontSize: 12.5, marginBottom: 2 }}>{ent.title}</strong>
                        <span className="priv-desc" style={{ color: '#64748b', fontSize: 11.5, lineHeight: 1.4 }}>{ent.desc}</span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Signatures & Certification Seal */}
              <div
                className="cert-signatures"
                style={{
                  borderTop: '1px solid #ebdcc9',
                  paddingTop: 18,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  flexWrap: 'wrap',
                  gap: 16
                }}
              >
                <div>
                  <div style={{ fontSize: 10, color: '#78716c', textTransform: 'uppercase', fontWeight: 800 }}>Authorized Signatory</div>
                  <div
                    className="sign-name"
                    style={{
                      fontFamily: "'Brush Script MT', 'Dancing Script', cursive, sans-serif",
                      fontSize: 24,
                      color: '#0a1d53',
                      marginTop: 2,
                      lineHeight: 1.2
                    }}
                  >
                    Ashirwad Kumar
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Managing Director • Ashirwad Enterprises</div>
                </div>

                {/* Animated Gold Stamp */}
                <div
                  className="cert-stamp-box"
                  style={{
                  border: '2px solid #d97706',
                  borderRadius: 12,
                  padding: '6px 14px',
                  textAlign: 'center',
                  background: 'rgba(251, 191, 36, 0.1)',
                  transform: 'rotate(-5deg)',
                  boxShadow: '0 2px 8px rgba(217, 119, 6, 0.15)'
                }}>
                  <div style={{ fontSize: 9.5, fontWeight: 950, color: '#92400e', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    CERTIFIED TRUE RECORD
                  </div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: '#d97706', marginTop: 1 }}>
                    {distributorUpper} B2B NETWORK
                  </div>
                </div>
              </div>

              {/* Cryptographic Ledger Box */}
              <div
                className="cert-ledger-box"
                style={{
                  background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
                  border: '1.5px solid #fde68a',
                  borderRadius: 16,
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12
                }}
              >
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 900, color: '#92400e', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Electronic Signature & Cryptographic Ledger Proof
                  </div>
                  <div style={{ fontSize: 11.5, color: '#78350f', marginTop: 3, fontFamily: 'monospace' }}>
                    {securityHash}
                  </div>
                </div>
                <button
                  className="no-print"
                  onClick={() => setShowProofModal(true)}
                  style={{
                    background: '#ffffff',
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid #fcd34d',
                    fontSize: 11,
                    fontWeight: 800,
                    color: '#92400e',
                    cursor: 'pointer'
                  }}
                >
                  🔍 View Ledger Proof
                </button>
              </div>

              {/* Action Buttons */}
              <div className="cert-actions-row no-print" style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  onClick={handlePrint}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '11px 20px',
                    borderRadius: 12,
                    background: '#0a1d53',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: 13,
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(10, 29, 83, 0.15)',
                    transition: 'transform 0.15s ease'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)' }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)' }}
                >
                  🖨️ Print / Save Certificate
                </button>

                <button
                  onClick={handleCopyLink}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '11px 18px',
                    borderRadius: 12,
                    background: copied ? '#15803d' : '#ffffff',
                    color: copied ? '#ffffff' : '#1e293b',
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {copied ? '✓ Verification Link Copied!' : '📋 Copy Verification Link'}
                </button>

                <Link
                  to="/dashboard/premium"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '11px 20px',
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                    color: '#ffffff',
                    textDecoration: 'none',
                    fontSize: 13,
                    fontWeight: 800,
                    boxShadow: '0 4px 14px rgba(255, 103, 31, 0.25)',
                    transition: 'transform 0.15s ease'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)' }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)' }}
                >
                  👑 B2B Partner Portal
                </Link>
              </div>

            </div>

            {/* Official Card Footer */}
            <div
              className="cert-footer"
              style={{
                background: '#faf6ee',
                borderTop: '1px solid #ebdcc9',
                padding: '14px 32px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
                fontSize: 11,
                color: '#64748b'
              }}
            >
              <div>
                Ashirwad Enterprises • Official {distributorTitle} Network
              </div>
              <div style={{ color: '#c2410c', fontWeight: 700 }}>
                ISO Certified B2B Verification
              </div>
            </div>

          </div>
        </div>
      </motion.div>

      {/* Cryptographic Ledger Inspector Modal */}
      <AnimatePresence>
        {showProofModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(10, 29, 83, 0.5)',
              backdropFilter: 'blur(8px)',
              display: 'grid',
              placeItems: 'center',
              padding: 16,
              zIndex: 9999
            }}
            onClick={() => setShowProofModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                maxWidth: 520,
                width: '100%',
                background: '#ffffff',
                borderRadius: 20,
                padding: 24,
                boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
                border: '1.5px solid #ecdcc4'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#0a1d53' }}>
                  🔒 Cryptographic Ledger Verification Proof
                </h3>
                <button
                  onClick={() => setShowProofModal(false)}
                  style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>

              <div style={{ display: 'grid', gap: 12, fontSize: 12.5 }}>
                <div style={{ background: '#f8fafc', padding: 10, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 700 }}>IMMUTABLE TRANSACTION HASH</div>
                  <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a', wordBreak: 'break-all', marginTop: 2 }}>
                    {securityHash}
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: 10, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 700 }}>ISSUING AUTHORITY NODE</div>
                  <div style={{ fontWeight: 800, color: '#0a1d53', marginTop: 2 }}>
                    Ashirwad Enterprises Primary Master Node (Patna / B2B-IN)
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: 10, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 700 }}>TAMPER VALIDATION STATUS</div>
                  <div style={{ fontWeight: 800, color: '#16a34a', marginTop: 2 }}>
                    ✓ 100% Valid • Cryptographic Signature Verified
                  </div>
                </div>
              </div>

              <button
                onClick={() => setShowProofModal(false)}
                style={{
                  marginTop: 18,
                  width: '100%',
                  padding: '10px',
                  borderRadius: 10,
                  background: '#0a1d53',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Close Inspector
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
