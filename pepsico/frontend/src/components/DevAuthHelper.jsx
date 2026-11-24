import React, { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { DEV_TEST_ACCOUNTS } from '../lib/localAuthAdapter'
import { isLocalAuthActive } from '../lib/supabaseClient'

export default function DevAuthHelper() {
  // STRICT SECURITY CHECK: Never render in production
  if (!import.meta.env.DEV || !isLocalAuthActive) {
    return null
  }

  const [isOpen, setIsOpen] = useState(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  // Only show floating helper on dedicated auth / login pages (never on landing page or main app)
  const isAuthPage =
    pathname === '/login' ||
    pathname === '/admin/login' ||
    pathname === '/admin' ||
    pathname === '/manager-login' ||
    pathname === '/delivery-login' ||
    pathname === '/warehouse-login'

  if (!isAuthPage) {
    return null
  }

  const roles = [
    { key: 'user', icon: '👤', label: 'User (Retailer)', account: DEV_TEST_ACCOUNTS.user },
    { key: 'admin', icon: '🔐', label: 'Admin', account: DEV_TEST_ACCOUNTS.admin },
    { key: 'manager', icon: '💼', label: 'Manager', account: DEV_TEST_ACCOUNTS.manager },
    { key: 'delivery', icon: '🚚', label: 'Delivery Partner', account: DEV_TEST_ACCOUNTS.delivery },
    { key: 'warehouse', icon: '🏭', label: 'Warehouse', account: DEV_TEST_ACCOUNTS.warehouse }
  ]

  const handleSelectRole = (role) => {
    navigate(role.account.loginUrl)
    setIsOpen(false)
  }

  return (
    <div style={{ position: 'fixed', bottom: 18, left: 18, zIndex: 999999, fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 14px',
            borderRadius: 999,
            background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
            color: '#f8fafc',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            letterSpacing: '0.02em',
            transition: 'transform 0.2s ease'
          }}
          onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.04)')}
          onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
        >
          <span style={{ fontSize: 14 }}>🧪</span>
          <span>Local Dev Auth Active</span>
          <span style={{ fontSize: 10, background: '#ea580c', color: '#fff', padding: '2px 6px', borderRadius: 999, fontWeight: 800 }}>
            5 ROLES
          </span>
        </button>
      ) : (
        <div
          style={{
            width: 340,
            maxHeight: 'calc(100vh - 40px)',
            background: '#ffffff',
            borderRadius: 18,
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.28), 0 0 0 1px rgba(0, 0, 0, 0.08)',
            border: '1px solid #e2e8f0',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          {/* Header */}
          <div style={{ background: '#0f172a', color: '#fff', padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16 }}>🧪</span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 13 }}>Local Dev Auth Credentials</div>
                <div style={{ fontSize: 10, color: '#94a3b8' }}>Bypasses cloud egress quota</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: 16, cursor: 'pointer', padding: 4 }}
            >
              ✕
            </button>
          </div>

          {/* Role selector list */}
          <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', maxHeight: 380 }}>
            {roles.map((r) => {
              const isCurrent = pathname === r.account.loginUrl
              return (
                <div
                  key={r.key}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 12,
                    background: isCurrent ? '#eff6ff' : '#f8fafc',
                    border: isCurrent ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 12.5, color: '#0f172a' }}>
                      <span>{r.icon}</span>
                      <span>{r.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectRole(r)}
                      style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        border: 'none',
                        background: isCurrent ? '#0284c7' : '#e2e8f0',
                        color: isCurrent ? '#fff' : '#334155',
                        fontSize: 10.5,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {isCurrent ? 'Current' : 'Go to Login'}
                    </button>
                  </div>
                  <div style={{ fontSize: 10.5, color: '#64748b', wordBreak: 'break-all' }}>
                    <strong>ID / Email:</strong>{' '}
                    <code style={{ background: '#e2e8f0', padding: '1px 4px', borderRadius: 4, color: '#0f172a' }}>
                      {r.account.email || r.account.username || 'N/A'}
                    </code>
                  </div>
                  <div style={{ fontSize: 10.5, color: '#64748b', wordBreak: 'break-all' }}>
                    <strong>Key / Pass:</strong>{' '}
                    <code style={{ background: '#e2e8f0', padding: '1px 4px', borderRadius: 4, color: '#ea580c', fontWeight: 700 }}>
                      {r.account.password || r.account.accessKey}
                    </code>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Footer with switch info */}
          <div style={{ background: '#f8fafc', padding: '8px 12px', borderTop: '1px solid #e2e8f0', fontSize: 10, color: '#64748b' }}>
            <span>To switch to cloud Supabase: </span>
            <code style={{ background: '#e2e8f0', padding: '1px 4px', borderRadius: 4 }}>VITE_AUTH_MODE=production</code>
          </div>
        </div>
      )}
    </div>
  )
}

