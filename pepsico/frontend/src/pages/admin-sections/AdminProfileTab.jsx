import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useBranding } from '../../context/BrandingContext'
import { useAdminAuth } from '../../context/AdminAuthContext'
import BrandVideoLogo from '../../components/BrandVideoLogo'
import { useMediaQuery } from '../../lib/useMediaQuery'

export default function AdminProfileTab() {
  const {
    distributorTitle,
    adminProfile,
    updateDistributorTitle,
    updateAdminProfile,
    resetToDefault,
    saving,
    defaultDistributorTitle
  } = useBranding()

  const { adminKey } = useAdminAuth()
  const isMobile = useMediaQuery('(max-width: 768px)')

  // Local form state
  const [termInput, setTermInput] = useState(distributorTitle || 'PepsiCo Distributor')
  const [profileForm, setProfileForm] = useState({
    admin_name: adminProfile?.admin_name || 'Ashirwad Enterprises Admin',
    company_name: adminProfile?.company_name || 'Ashirwad Enterprises',
    tagline: adminProfile?.tagline || 'Authorized PepsiCo Distributor',
    email: adminProfile?.email || 'ashirwadenterprisesbihar@gmail.com',
    phone: adminProfile?.phone || '+91 6204938006',
    address: adminProfile?.address || 'Patna, Bihar, India',
    gstin: adminProfile?.gstin || '10ABCDE1234F1Z5',
    operating_territory: adminProfile?.operating_territory || 'Bihar & Eastern Region',
    support_hours: adminProfile?.support_hours || '08:00 AM - 08:00 PM IST'
  })

  const [activePreviewTab, setActivePreviewTab] = useState('header')
  const [statusMessage, setStatusMessage] = useState(null)
  const [saveLoading, setSaveLoading] = useState(false)

  // Keep local input in sync if context updates externally
  useEffect(() => {
    if (distributorTitle) {
      setTermInput(distributorTitle)
    }
  }, [distributorTitle])

  useEffect(() => {
    if (adminProfile) {
      setProfileForm((prev) => ({
        ...prev,
        ...adminProfile
      }))
    }
  }, [adminProfile])

  const showStatus = (text, type = 'success') => {
    setStatusMessage({ text, type })
    setTimeout(() => setStatusMessage(null), 5000)
  }

  const handleSaveTerm = async (e) => {
    if (e) e.preventDefault()
    const clean = termInput.trim()
    if (!clean) {
      showStatus('Distributor term cannot be empty.', 'error')
      return
    }

    setSaveLoading(true)
    try {
      await updateDistributorTitle(clean, adminKey)
      showStatus(`Successfully updated distributor text to "${clean}". Changes are now active across the entire website!`)
    } catch (err) {
      showStatus(err.message || 'Failed to update distributor title.', 'error')
    } finally {
      setSaveLoading(false)
    }
  }

  const handleSaveFullProfile = async (e) => {
    if (e) e.preventDefault()
    setSaveLoading(true)
    try {
      await updateAdminProfile({
        ...profileForm,
        distributor_title: termInput.trim()
      }, adminKey)
      showStatus('Admin profile and distributor branding saved successfully to database!')
    } catch (err) {
      showStatus(err.message || 'Failed to update profile.', 'error')
    } finally {
      setSaveLoading(false)
    }
  }

  const handleReset = async () => {
    if (window.confirm(`Reset distributor title to default "${defaultDistributorTitle}"?`)) {
      setSaveLoading(true)
      try {
        await resetToDefault(adminKey)
        setTermInput(defaultDistributorTitle)
        showStatus(`Distributor term reset to default "${defaultDistributorTitle}".`)
      } catch (err) {
        showStatus('Failed to reset default term.', 'error')
      } finally {
        setSaveLoading(false)
      }
    }
  }

  const previewTerm = termInput.trim() || defaultDistributorTitle
  const previewUpper = previewTerm.toUpperCase()

  return (
    <div style={{ padding: isMobile ? '16px' : '28px', maxWidth: 1200, margin: '0 auto', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      
      {/* Toast Notification Alert */}
      <AnimatePresence>
        {statusMessage && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.98 }}
            style={{
              marginBottom: 20,
              padding: '14px 20px',
              borderRadius: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              background: statusMessage.type === 'error' ? '#fef2f2' : '#f0fdf4',
              border: `1px solid ${statusMessage.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
              color: statusMessage.type === 'error' ? '#991b1b' : '#166534',
              boxShadow: '0 8px 24px rgba(0,0,0,0.06)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, fontWeight: 700 }}>
              <span>{statusMessage.type === 'error' ? '⚠️' : '✅'}</span>
              <span>{statusMessage.text}</span>
            </div>
            <button
              onClick={() => setStatusMessage(null)}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 16, color: 'inherit', padding: 4 }}
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin Hero Header */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(255, 245, 230, 0.9) 0%, rgba(255, 236, 210, 0.7) 100%)',
        border: '1px solid rgba(226, 195, 155, 0.6)',
        borderRadius: 20,
        padding: isMobile ? '20px' : '28px 32px',
        marginBottom: 28,
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        alignItems: isMobile ? 'flex-start' : 'center',
        justifyContent: 'space-between',
        gap: 20,
        boxShadow: '0 12px 32px rgba(133, 89, 45, 0.08)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{
            width: 58,
            height: 58,
            borderRadius: 16,
            background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 28,
            color: '#fff',
            boxShadow: '0 8px 20px rgba(217, 119, 6, 0.3)',
            flexShrink: 0
          }}>
            👤
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 900, color: '#451a03' }}>
                Admin Profile & Dynamic Text
              </h1>
              <span style={{
                background: '#15803d',
                color: '#fff',
                padding: '3px 10px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.4px',
                textTransform: 'uppercase'
              }}>
                Super Admin
              </span>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#78350f', fontWeight: 600, lineHeight: 1.4 }}>
              Manage website identity, company information, and change the global <strong>“{distributorTitle}”</strong> term dynamically across all pages.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, alignSelf: isMobile ? 'stretch' : 'auto' }}>
          <div style={{
            padding: '8px 14px',
            borderRadius: 12,
            background: 'rgba(255, 255, 255, 0.8)',
            border: '1px solid rgba(217, 119, 6, 0.2)',
            fontSize: 11.5,
            fontWeight: 700,
            color: '#78350f',
            textAlign: 'center'
          }}>
            <div style={{ opacity: 0.6, fontSize: 10, textTransform: 'uppercase' }}>Database Status</div>
            <div style={{ color: '#15803d', display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#15803d', display: 'inline-block' }} />
              Live Synced
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.15fr 0.85fr', gap: 24, alignItems: 'start' }}>
        
        {/* Left Column: Dynamic Text Editor & Company Profile */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          
          {/* ========================================================================= */}
          {/* 🌟 HERO CARD: GLOBAL DISTRIBUTOR TERM CONFIGURATION */}
          {/* ========================================================================= */}
          <div style={{
            background: '#ffffff',
            border: '2px solid #f59e0b',
            borderRadius: 18,
            padding: isMobile ? '20px' : '26px',
            boxShadow: '0 12px 36px rgba(245, 158, 11, 0.12)',
            position: 'relative',
            overflow: 'hidden'
          }}>
            {/* Top decorative accent */}
            <div style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 4,
              background: 'linear-gradient(90deg, #f59e0b, #ea580c, #f59e0b)'
            }} />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 22 }}>⚡</span>
                <div>
                  <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
                    Distributor Global Term Configuration
                  </h2>
                  <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, marginTop: 2 }}>
                    Changes reflect everywhere <strong>“PepsiCo Distributor”</strong> appears
                  </div>
                </div>
              </div>

              <span style={{
                fontSize: 11,
                fontWeight: 800,
                color: '#d97706',
                background: '#fef3c7',
                padding: '4px 10px',
                borderRadius: 8
              }}>
                Instant Global Sync
              </span>
            </div>

            <p style={{ margin: '0 0 18px 0', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
              Update the text term below. This single setting dynamically powers the navbar, footer, agreements, checkout gateways, invoices, legal notices, and certificates across all user and admin screens.
            </p>

            <form onSubmit={handleSaveTerm}>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#1e293b', marginBottom: 8, letterSpacing: '0.3px', textTransform: 'uppercase' }}>
                  Distributor Display Term
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    value={termInput}
                    onChange={(e) => setTermInput(e.target.value)}
                    placeholder="e.g. PepsiCo Distributor"
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '12px 16px',
                      borderRadius: 12,
                      border: '2px solid #cbd5e1',
                      fontSize: 15,
                      fontWeight: 700,
                      color: '#0f172a',
                      background: '#f8fafc',
                      outline: 'none',
                      transition: 'border-color 0.2s',
                    }}
                    onFocus={(e) => { e.target.style.borderColor = '#d97706'; e.target.style.background = '#ffffff' }}
                    onBlur={(e) => { e.target.style.borderColor = '#cbd5e1'; e.target.style.background = '#f8fafc' }}
                  />
                  {termInput !== defaultDistributorTitle && (
                    <span style={{
                      position: 'absolute',
                      right: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#059669',
                      background: '#d1fae5',
                      padding: '2px 8px',
                      borderRadius: 6
                    }}>
                      Custom Term
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, fontSize: 11.5, color: '#64748b' }}>
                  <span>Default: <strong>{defaultDistributorTitle}</strong></span>
                  <span>{termInput.length} characters</span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="submit"
                  disabled={saveLoading || saving}
                  style={{
                    flex: 1,
                    minWidth: 160,
                    padding: '12px 20px',
                    borderRadius: 12,
                    border: 'none',
                    background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
                    color: '#ffffff',
                    fontSize: 13.5,
                    fontWeight: 800,
                    cursor: saveLoading || saving ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 14px rgba(217, 119, 6, 0.3)',
                    transition: 'all 0.15s ease',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8
                  }}
                >
                  {saveLoading || saving ? '💾 Updating Database…' : '💾 Save & Publish Across Website'}
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  disabled={saveLoading || saving || termInput === defaultDistributorTitle}
                  style={{
                    padding: '12px 18px',
                    borderRadius: 12,
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: termInput === defaultDistributorTitle ? '#94a3b8' : '#475569',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: termInput === defaultDistributorTitle || saveLoading ? 'not-allowed' : 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                  title="Reset to default PepsiCo Distributor"
                >
                  🔄 Reset Default
                </button>
              </div>
            </form>
          </div>

          {/* ========================================================================= */}
          {/* ADMIN PROFILE DETAILS & CONTACT INFORMATION */}
          {/* ========================================================================= */}
          <div style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 18,
            padding: isMobile ? '20px' : '26px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.04)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
              <span style={{ fontSize: 20 }}>🏢</span>
              <div>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
                  Admin Profile & Business Identity
                </h2>
                <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, marginTop: 2 }}>
                  Official credentials & contact details stored in the database
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveFullProfile}>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
                
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6, textTransform: 'uppercase' }}>
                    Company / Entity Name
                  </label>
                  <input
                    type="text"
                    value={profileForm.company_name}
                    onChange={(e) => setProfileForm({ ...profileForm, company_name: e.target.value })}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 14px',
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: '#0f172a'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6, textTransform: 'uppercase' }}>
                    Admin Display Name
                  </label>
                  <input
                    type="text"
                    value={profileForm.admin_name}
                    onChange={(e) => setProfileForm({ ...profileForm, admin_name: e.target.value })}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 14px',
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: '#0f172a'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6, textTransform: 'uppercase' }}>
                    Primary Contact Email
                  </label>
                  <input
                    type="email"
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 14px',
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: '#0f172a'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6, textTransform: 'uppercase' }}>
                    Hotline / Support Phone
                  </label>
                  <input
                    type="text"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 14px',
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: '#0f172a'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6, textTransform: 'uppercase' }}>
                    GSTIN / Tax ID
                  </label>
                  <input
                    type="text"
                    value={profileForm.gstin}
                    onChange={(e) => setProfileForm({ ...profileForm, gstin: e.target.value })}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 14px',
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: '#0f172a'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6, textTransform: 'uppercase' }}>
                    Territory / Region
                  </label>
                  <input
                    type="text"
                    value={profileForm.operating_territory}
                    onChange={(e) => setProfileForm({ ...profileForm, operating_territory: e.target.value })}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 14px',
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: '#0f172a'
                    }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6, textTransform: 'uppercase' }}>
                  Registered Warehouse & Office Address
                </label>
                <input
                  type="text"
                  value={profileForm.address}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1px solid #cbd5e1',
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: '#0f172a'
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={saveLoading}
                style={{
                  width: '100%',
                  padding: '12px 20px',
                  borderRadius: 12,
                  border: 'none',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: 13.5,
                  fontWeight: 800,
                  cursor: saveLoading ? 'not-allowed' : 'pointer',
                  transition: 'background 0.15s ease'
                }}
              >
                {saveLoading ? 'Saving Profile Details…' : 'Save Full Admin Profile'}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Live Website-Wide Render Previews */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          
          <div style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 18,
            padding: '22px',
            boxShadow: '0 8px 30px rgba(0,0,0,0.05)',
            position: 'sticky',
            top: 20
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 18 }}>👁️</span>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 900, color: '#0f172a' }}>
                  Live Website Previews
                </h3>
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#059669', background: '#d1fae5', padding: '3px 8px', borderRadius: 6 }}>
                Dynamic Value
              </span>
            </div>

            <p style={{ margin: '0 0 16px 0', fontSize: 12, color: '#64748b' }}>
              Preview how your updated term <strong>“{previewTerm}”</strong> immediately appears in different sections of the website:
            </p>

            {/* Preview Selector Tabs */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 16 }}>
              {[
                { id: 'header', label: '🏷️ Header & Footer' },
                { id: 'login', label: '🔐 Login & Register' },
                { id: 'checkout', label: '💳 Checkout & Pay' },
                { id: 'invoice', label: '📄 PDF Statements' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActivePreviewTab(t.id)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid',
                    borderColor: activePreviewTab === t.id ? '#d97706' : '#e2e8f0',
                    background: activePreviewTab === t.id ? '#fffbeb' : '#f8fafc',
                    color: activePreviewTab === t.id ? '#92400e' : '#64748b',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Interactive Preview Canvas */}
            <div style={{
              background: '#0f172a',
              borderRadius: 14,
              padding: 16,
              color: '#fff',
              minHeight: 200,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center'
            }}>
              
              {activePreviewTab === 'header' && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <div style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>
                    Navbar & Footer Brand Preview
                  </div>
                  <div className="author-card distributor-card branding-badge glass-surface" style={{ background: 'rgba(255,255,255,0.06)', padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ fontWeight: 900, fontSize: 15, letterSpacing: '1px', color: '#fff' }}>ASHIRWAD ENTERPRISES</div>
                    <div style={{ display: 'inline-block', marginTop: 4, background: '#f59e0b', color: '#0f172a', padding: '2px 8px', borderRadius: 4, fontSize: 10.5, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                      {previewTerm}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8, lineHeight: 1.4 }}>
                      Authorized {previewTerm} platform providing direct wholesale distribution across Bihar.
                    </div>
                  </div>
                </motion.div>
              )}

              {activePreviewTab === 'login' && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <div style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>
                    Authentication & Onboarding Preview
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.06)', padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>Welcome Back</div>
                    <div style={{ fontSize: 11.5, color: '#fbbf24', fontWeight: 700, marginTop: 2 }}>
                      Authorized {previewTerm}
                    </div>
                    <div style={{ marginTop: 12, padding: 8, background: 'rgba(0,0,0,0.3)', borderRadius: 6, fontSize: 10.5, color: '#cbd5e1' }}>
                      ⚖️ By signing in, you agree to the <strong>Authorized {previewTerm} Agreement</strong>.
                    </div>
                  </div>
                </motion.div>
              )}

              {activePreviewTab === 'checkout' && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <div style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>
                    Checkout Gateway & Confirmation Preview
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.06)', padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>Payment Description:</div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#38bdf8', marginTop: 2 }}>
                      Official Commercial Order Payment — {previewTerm}
                    </div>
                    <div style={{ marginTop: 10, fontSize: 12, color: '#86efac', fontWeight: 700 }}>
                      ✓ Confirmed by {previewTerm}
                    </div>
                  </div>
                </motion.div>
              )}

              {activePreviewTab === 'invoice' && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <div style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 8 }}>
                    PDF Invoices & Statements Header
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.06)', padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ fontSize: 13, fontWeight: 900, color: '#f59e0b', letterSpacing: '1.2px' }}>
                      {previewUpper}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 4 }}>
                      OFFICIAL COMMERCIAL STATEMENT • {previewUpper} NETWORK
                    </div>
                    <div style={{ fontSize: 9.5, color: '#64748b', marginTop: 8, fontStyle: 'italic' }}>
                      Auto-generated by Ashirwad Enterprises {previewTerm} platform.
                    </div>
                  </div>
                </motion.div>
              )}

            </div>

            {/* Quick stats checklist */}
            <div style={{ marginTop: 18, borderTop: '1px solid #f1f5f9', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: '#16a34a' }}>✓</span> Stored in database table <code>app_settings</code>
              </div>
              <div style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: '#16a34a' }}>✓</span> Broadcasts in real-time to active user tabs
              </div>
              <div style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: '#16a34a' }}>✓</span> Zero page reloads required
              </div>
            </div>

          </div>

        </div>

      </div>

    </div>
  )
}
