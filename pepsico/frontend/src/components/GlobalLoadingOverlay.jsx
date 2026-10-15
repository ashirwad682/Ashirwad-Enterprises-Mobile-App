import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useLoading } from '../context/LoadingContext'
import Ashirwad3DLoader from './Ashirwad3DLoader'

export default function GlobalLoadingOverlay() {
  const { showLoader, loadingMessage, globalError, clearError, isOnline } = useLoading()

  return (
    <>
      {/* 3D Global Loader Overlay */}
      <AnimatePresence>
        {showLoader && (
          <motion.div
            key="global-loader-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 999999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(255, 255, 255, 0.82)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              pointerEvents: 'all'
            }}
          >
            <Ashirwad3DLoader 
              message={loadingMessage} 
              subMessage={!isOnline ? 'ATTEMPTING NETWORK RECONNECT…' : 'AUTHORIZED DISTRIBUTOR PARTNER'}
              delayMs={0}
              minHeight="auto"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Actionable Error Notification */}
      <AnimatePresence>
        {globalError && (
          <motion.div
            key="global-error-toast"
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            style={{
              position: 'fixed',
              bottom: 24,
              right: 24,
              maxWidth: 420,
              width: 'calc(100% - 48px)',
              zIndex: 999998,
              background: 'rgba(255, 255, 255, 0.96)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              borderRadius: 16,
              boxShadow: '0 20px 40px -15px rgba(220, 38, 38, 0.15), 0 0 0 1px rgba(220, 38, 38, 0.1)',
              padding: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              fontFamily: 'system-ui, -apple-system, sans-serif'
            }}
            role="alert"
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <div style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: globalError.isOffline ? '#fef3c7' : '#fee2e2',
                color: globalError.isOffline ? '#d97706' : '#dc2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
                flexShrink: 0
              }}>
                {globalError.isOffline ? '📡' : '⚠️'}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                  {globalError.title || (globalError.isOffline ? 'Offline Mode' : 'Connection Notice')}
                </div>
                <div style={{ fontSize: 13, color: '#64748b', marginTop: 2, lineHeight: 1.4 }}>
                  {globalError.message}
                </div>
              </div>
              <button
                onClick={clearError}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  fontSize: 18,
                  padding: 4,
                  lineHeight: 1
                }}
                aria-label="Close notification"
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 4 }}>
              <button
                onClick={clearError}
                style={{
                  padding: '6px 14px',
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  color: '#475569',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Dismiss
              </button>
              {globalError.retryFn && (
                <button
                  onClick={() => {
                    const fn = globalError.retryFn
                    clearError()
                    if (typeof fn === 'function') fn()
                  }}
                  style={{
                    padding: '6px 16px',
                    borderRadius: 8,
                    border: 'none',
                    background: 'linear-gradient(135deg, #f97316, #ea580c)',
                    color: '#fff',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(249, 115, 22, 0.25)'
                  }}
                >
                  ↻ Retry Now
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
