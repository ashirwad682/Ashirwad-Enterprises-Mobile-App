import React from 'react'
import { motion } from 'framer-motion'
import Ashirwad3DLoader from './Ashirwad3DLoader'

export default function BrandLoadingOverlay({
  message = 'Loading your workspace…',
  subMessage = 'ASHIRWAD ENTERPRISES • AUTHORIZED DISTRIBUTOR'
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 'calc(100vh - 140px)',
        padding: 24,
        background: 'radial-gradient(ellipse at top, rgba(245, 158, 11, 0.08) 0%, rgba(248, 250, 252, 0.96) 70%)'
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '32px 36px',
          borderRadius: 24,
          background: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          boxShadow: '0 24px 60px -12px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(245, 158, 11, 0.25)',
          maxWidth: 420,
          width: '100%',
          textAlign: 'center',
          boxSizing: 'border-box'
        }}
      >
        <Ashirwad3DLoader message={message} subMessage={subMessage} minHeight="auto" />
      </motion.div>
    </div>
  )
}
