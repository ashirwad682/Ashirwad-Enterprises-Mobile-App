import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import BrandVideoLogo from '../components/BrandVideoLogo'
import { useMediaQuery } from '../lib/useMediaQuery'

export default function NotFound() {
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 640px)')
  const isTablet = useMediaQuery('(max-width: 1024px)')

  return (
    <div
      style={{
        minHeight: '80vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobile ? '32px 16px' : '48px 24px',
        boxSizing: 'border-box'
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        style={{
          maxWidth: 560,
          width: '100%',
          background: '#ffffff',
          borderRadius: 24,
          border: '1.5px solid #fed7aa',
          boxShadow: '0 20px 50px -10px rgba(234, 88, 12, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.04)',
          padding: isMobile ? '32px 20px' : '44px 36px',
          textAlign: 'center',
          boxSizing: 'border-box'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
          <BrandVideoLogo
            width={isMobile ? 76 : 92}
            height={isMobile ? 48 : 58}
            style={{
              borderRadius: 14,
              boxShadow: '0 8px 20px rgba(234, 88, 12, 0.18)'
            }}
          />
        </div>

        <span
          style={{
            display: 'inline-block',
            padding: '4px 14px',
            borderRadius: 9999,
            background: '#ffedd5',
            color: '#c2410c',
            fontWeight: 800,
            fontSize: 12,
            letterSpacing: '0.5px',
            textTransform: 'uppercase',
            marginBottom: 14
          }}
        >
          404 Error • Page Not Found
        </span>

        <h1
          style={{
            fontSize: isMobile ? 26 : 32,
            fontWeight: 900,
            color: '#0f172a',
            margin: '0 0 10px',
            letterSpacing: '-0.02em',
            lineHeight: 1.2
          }}
        >
          Looking for something in our wholesale depot?
        </h1>

        <p
          style={{
            fontSize: isMobile ? 13.5 : 15,
            color: '#64748b',
            lineHeight: 1.6,
            margin: '0 0 28px'
          }}
        >
          The page or route you requested does not exist or may have been updated. You can safely return to the wholesale portal or browse our active inventory.
        </p>

        <div
          style={{
            display: 'flex',
            flexDirection: isMobile ? 'column' : 'row',
            gap: 12,
            justifyContent: 'center',
            alignItems: 'stretch'
          }}
        >
          <button
            type="button"
            onClick={() => navigate(-1)}
            style={{
              padding: '12px 22px',
              borderRadius: 12,
              background: '#f8fafc',
              color: '#334155',
              border: '1.5px solid #cbd5e1',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
              transition: 'background 0.15s ease'
            }}
          >
            ← Go Back
          </button>

          <Link
            to="/"
            style={{
              padding: '12px 24px',
              borderRadius: 12,
              background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 14,
              textDecoration: 'none',
              boxShadow: '0 4px 14px rgba(234, 88, 12, 0.35)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6
            }}
          >
            🏠 Return to Home
          </Link>

          <Link
            to="/products"
            style={{
              padding: '12px 20px',
              borderRadius: 12,
              background: '#fffaf5',
              color: '#ea580c',
              border: '1.5px solid #fed7aa',
              fontWeight: 700,
              fontSize: 14,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            📦 Products Catalog
          </Link>
        </div>
      </motion.div>
    </div>
  )
}
