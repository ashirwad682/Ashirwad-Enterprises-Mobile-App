import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabaseClient'

export const BrandingContext = createContext(null)

const STORAGE_TITLE_KEY = 'app_distributor_title'
const STORAGE_PROFILE_KEY = 'app_admin_profile'
const DEFAULT_DISTRIBUTOR_TITLE = 'PepsiCo Distributor'

export function cleanTerm(val, fallback = DEFAULT_DISTRIBUTOR_TITLE) {
  if (!val) return fallback
  let str = String(val).trim()
  if (!str) return fallback
  try {
    const parsed = JSON.parse(str)
    if (typeof parsed === 'string' && parsed.trim()) str = parsed.trim()
  } catch (_) {}
  // Strip any type of quotation marks (straight quotes, curly quotes, escaped quotes)
  str = str.replace(/^["'“”‘’\\]+|["'“”‘’\\]+$/g, '').trim()
  return str || fallback
}

const DEFAULT_PROFILE = {
  distributor_title: DEFAULT_DISTRIBUTOR_TITLE,
  admin_name: 'Ashirwad Enterprises Admin',
  company_name: 'Ashirwad Enterprises',
  tagline: 'Authorized PepsiCo Distributor',
  email: 'ashirwadenterprisesbihar@gmail.com',
  phone: '+91 6204938006',
  address: 'Patna, Bihar, India',
  gstin: '10ABCDE1234F1Z5',
  operating_territory: 'Bihar & Eastern Region',
  support_hours: '08:00 AM - 08:00 PM IST',
  updated_at: new Date().toISOString()
}

const API_BASE = import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')
const LOCAL_API_BASE = 'http://localhost:5001'

function getApiBaseCandidates() {
  const isLocal = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
  if (isLocal) {
    return [LOCAL_API_BASE, '']
  }
  return API_BASE ? [API_BASE] : ['']
}

export function BrandingProvider({ children }) {
  const [distributorTitle, setDistributorTitleState] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_TITLE_KEY)
      if (stored && stored.trim()) return cleanTerm(stored)
    } catch (_) {}
    return DEFAULT_DISTRIBUTOR_TITLE
  })

  const [adminProfile, setAdminProfileState] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_PROFILE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        return {
          ...DEFAULT_PROFILE,
          ...parsed,
          distributor_title: cleanTerm(parsed.distributor_title || DEFAULT_DISTRIBUTOR_TITLE)
        }
      }
    } catch (_) {}
    return DEFAULT_PROFILE
  })

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const isFetchingRef = React.useRef(false)

  // Fetch dynamic branding from backend API / Supabase without blocking critical path
  const refreshBranding = useCallback(async () => {
    if (isFetchingRef.current) return
    isFetchingRef.current = true

    let fetched = false

    // 1. Try Supabase direct query for instant synchronization
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('key, value')
        .in('key', ['admin_profile', 'distributor_title'])

      if (!error && data && data.length > 0) {
        const profileRow = data.find((r) => r.key === 'admin_profile')
        const titleRow = data.find((r) => r.key === 'distributor_title')

        let nextTitle = null
        if (titleRow?.value) {
          const raw = typeof titleRow.value === 'string' ? titleRow.value : (titleRow.value.title || titleRow.value)
          nextTitle = cleanTerm(raw)
        } else if (profileRow?.value?.distributor_title) {
          nextTitle = cleanTerm(profileRow.value.distributor_title)
        }

        if (nextTitle && nextTitle.trim()) {
          const sanitized = cleanTerm(nextTitle)
          setDistributorTitleState(sanitized)
          localStorage.setItem(STORAGE_TITLE_KEY, sanitized)
        }

        if (profileRow?.value && typeof profileRow.value === 'object') {
          const sanitizedTitle = cleanTerm(nextTitle || DEFAULT_PROFILE.distributor_title)
          const merged = { ...DEFAULT_PROFILE, ...profileRow.value, distributor_title: sanitizedTitle }
          setAdminProfileState(merged)
          localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(merged))
        }
        fetched = true
      }
    } catch (_) {}

    // 2. Fallback to Express backend API candidate endpoints
    if (!fetched) {
      const candidates = getApiBaseCandidates()
      for (const base of candidates) {
        try {
          const url = `${base}/api/settings/branding`
          const res = await fetch(url, { headers: { 'Accept': 'application/json' }, silent: true })
          if (res.ok) {
            const data = await res.json()
            if (data?.distributor_title) {
              const cleanTitle = cleanTerm(data.distributor_title)
              setDistributorTitleState(cleanTitle)
              localStorage.setItem(STORAGE_TITLE_KEY, cleanTitle)
              const profile = { ...DEFAULT_PROFILE, ...data, distributor_title: cleanTitle }
              setAdminProfileState(profile)
              localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(profile))
              fetched = true
              break
            }
          }
        } catch (_) {}
      }
    }

    setLoading(false)
    isFetchingRef.current = false
  }, [])

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = 'Ashirwad Enterprises';
    }
    // Defer branding revalidation off the critical navigation path to avoid latency spikes during initial paint
    let idleHandle = null
    let timer = null
    const hasCachedBrand = Boolean(localStorage.getItem(STORAGE_TITLE_KEY))
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      idleHandle = window.requestIdleCallback(() => refreshBranding(), { timeout: hasCachedBrand ? 8000 : 3000 })
    } else {
      timer = setTimeout(() => refreshBranding(), hasCachedBrand ? 4000 : 1500)
    }

    // Listen to cross-tab updates or custom event dispatches
    const handleStorage = (e) => {
      if (e.key === STORAGE_TITLE_KEY && e.newValue) {
        setDistributorTitleState(cleanTerm(e.newValue))
      }
      if (e.key === STORAGE_PROFILE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue)
          setAdminProfileState({
            ...parsed,
            distributor_title: cleanTerm(parsed.distributor_title)
          })
        } catch (_) {}
      }
    }

    const handleCustomSync = (e) => {
      if (e.detail?.distributor_title) {
        setDistributorTitleState(cleanTerm(e.detail.distributor_title))
      }
      if (e.detail?.admin_profile) {
        setAdminProfileState({
          ...e.detail.admin_profile,
          distributor_title: cleanTerm(e.detail.admin_profile.distributor_title)
        })
      }
    }

    window.addEventListener('storage', handleStorage)
    window.addEventListener('branding-updated', handleCustomSync)

    // Realtime Supabase Database Subscription for app_settings
    let settingsChannel = null
    try {
      if (supabase && typeof supabase.channel === 'function') {
        settingsChannel = supabase
          .channel('realtime_app_settings_branding')
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'app_settings'
            },
            () => {
              refreshBranding()
            }
          )
          .subscribe()
      }
    } catch (_) {}

    return () => {
      if (idleHandle && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleHandle)
      }
      if (timer) clearTimeout(timer)
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener('branding-updated', handleCustomSync)
      if (settingsChannel) {
        try {
          supabase.removeChannel(settingsChannel)
        } catch (_) {}
      }
    }
  }, [refreshBranding])

  // Update Distributor Title dynamically from Admin Profile
  const updateDistributorTitle = useCallback(async (newTitle, adminKey = '') => {
    const cleanTitle = cleanTerm(newTitle, DEFAULT_DISTRIBUTOR_TITLE)
    setSaving(true)

    // Update local state immediately for 0-latency UI responsiveness
    setDistributorTitleState(cleanTitle)
    localStorage.setItem(STORAGE_TITLE_KEY, cleanTitle)

    const updatedProfile = {
      ...adminProfile,
      distributor_title: cleanTitle,
      updated_at: new Date().toISOString()
    }
    setAdminProfileState(updatedProfile)
    localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(updatedProfile))

    // Broadcast across current window
    window.dispatchEvent(new CustomEvent('branding-updated', {
      detail: { distributor_title: cleanTitle, admin_profile: updatedProfile }
    }))

    // Save to Database via backend API & Supabase
    let saveSuccess = false
    const candidates = getApiBaseCandidates()
    const activeKey = adminKey || sessionStorage.getItem('admin_access_key') || localStorage.getItem('admin_access_key') || ''

    for (const base of candidates) {
      try {
        const res = await fetch(`${base}/api/settings/admin-profile`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-key': activeKey,
            'x-admin-api-key': activeKey
          },
          body: JSON.stringify(updatedProfile)
        })
        if (res.ok) {
          saveSuccess = true
          break
        }
      } catch (_) {}
    }

    // Direct Supabase fallback upsert
    if (!saveSuccess) {
      try {
        await supabase.from('app_settings').upsert([
          {
            key: 'admin_profile',
            value: updatedProfile,
            updated_at: new Date().toISOString(),
            updated_by: 'admin'
          },
          {
            key: 'distributor_title',
            value: cleanTitle,
            updated_at: new Date().toISOString(),
            updated_by: 'admin'
          }
        ], { onConflict: 'key' })
        saveSuccess = true
      } catch (_) {}
    }

    setSaving(false)
    return { success: true, distributor_title: cleanTitle }
  }, [adminProfile])

  // Update full Admin Profile dynamically
  const updateAdminProfile = useCallback(async (newProfileData, adminKey = '') => {
    setSaving(true)
    const cleanTitle = cleanTerm(newProfileData.distributor_title || distributorTitle, DEFAULT_DISTRIBUTOR_TITLE)

    const merged = {
      ...adminProfile,
      ...newProfileData,
      distributor_title: cleanTitle,
      updated_at: new Date().toISOString()
    }

    setDistributorTitleState(cleanTitle)
    setAdminProfileState(merged)
    localStorage.setItem(STORAGE_TITLE_KEY, cleanTitle)
    localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(merged))

    window.dispatchEvent(new CustomEvent('branding-updated', {
      detail: { distributor_title: cleanTitle, admin_profile: merged }
    }))

    let saveSuccess = false
    const candidates = getApiBaseCandidates()
    const activeKey = adminKey || sessionStorage.getItem('admin_access_key') || localStorage.getItem('admin_access_key') || ''

    for (const base of candidates) {
      try {
        const res = await fetch(`${base}/api/settings/admin-profile`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-key': activeKey,
            'x-admin-api-key': activeKey
          },
          body: JSON.stringify(merged)
        })
        if (res.ok) {
          saveSuccess = true
          break
        }
      } catch (_) {}
    }

    if (!saveSuccess) {
      try {
        await supabase.from('app_settings').upsert([
          {
            key: 'admin_profile',
            value: merged,
            updated_at: new Date().toISOString(),
            updated_by: 'admin'
          },
          {
            key: 'distributor_title',
            value: cleanTitle,
            updated_at: new Date().toISOString(),
            updated_by: 'admin'
          }
        ], { onConflict: 'key' })
        saveSuccess = true
      } catch (_) {}
    }

    setSaving(false)
    return { success: true, profile: merged }
  }, [adminProfile, distributorTitle])

  // Reset to default "PepsiCo Distributor"
  const resetToDefault = useCallback(async (adminKey = '') => {
    return await updateDistributorTitle(DEFAULT_DISTRIBUTOR_TITLE, adminKey)
  }, [updateDistributorTitle])

  // Helper string replacer that replaces all occurrences of "PepsiCo Distributor" with configured term
  const replaceDistributorTerm = useCallback((text) => {
    if (!text || typeof text !== 'string') return text
    const cleanCurrent = cleanTerm(distributorTitle)
    if (cleanCurrent === DEFAULT_DISTRIBUTOR_TITLE) return text

    return text
      .replace(/Authorized PepsiCo Distributor/gi, `Authorized ${cleanCurrent}`)
      .replace(/Authorised PepsiCo Distributor/gi, `Authorised ${cleanCurrent}`)
      .replace(/PEPSICO DISTRIBUTOR/g, cleanCurrent.toUpperCase())
      .replace(/PepsiCo Distributor/g, cleanCurrent)
      .replace(/pepsico distributor/gi, cleanCurrent)
  }, [distributorTitle])

  const cleanCurrentTitle = cleanTerm(distributorTitle)

  const value = useMemo(() => ({
    distributorTitle: cleanCurrentTitle,
    distributorUpper: cleanCurrentTitle.toUpperCase(),
    distributorLower: cleanCurrentTitle.toLowerCase(),
    authorizedTitle: cleanCurrentTitle.toLowerCase().startsWith('authoriz') ? cleanCurrentTitle : `Authorized ${cleanCurrentTitle}`,
    adminProfile,
    loading,
    saving,
    refreshBranding,
    updateDistributorTitle,
    updateAdminProfile,
    resetToDefault,
    replaceDistributorTerm,
    defaultDistributorTitle: DEFAULT_DISTRIBUTOR_TITLE
  }), [
    cleanCurrentTitle,
    adminProfile,
    loading,
    saving,
    refreshBranding,
    updateDistributorTitle,
    updateAdminProfile,
    resetToDefault,
    replaceDistributorTerm
  ])

  return (
    <BrandingContext.Provider value={value}>
      {children}
    </BrandingContext.Provider>
  )
}

export function useBranding() {
  const ctx = useContext(BrandingContext)
  if (!ctx) {
    return {
      distributorTitle: DEFAULT_DISTRIBUTOR_TITLE,
      distributorUpper: DEFAULT_DISTRIBUTOR_TITLE.toUpperCase(),
      distributorLower: DEFAULT_DISTRIBUTOR_TITLE.toLowerCase(),
      authorizedTitle: `Authorized ${DEFAULT_DISTRIBUTOR_TITLE}`,
      adminProfile: DEFAULT_PROFILE,
      loading: false,
      saving: false,
      refreshBranding: () => {},
      updateDistributorTitle: async () => ({ success: true }),
      updateAdminProfile: async () => ({ success: true }),
      resetToDefault: async () => ({ success: true }),
      replaceDistributorTerm: (t) => t,
      defaultDistributorTitle: DEFAULT_DISTRIBUTOR_TITLE
    }
  }
  return ctx
}

export function useDistributorTerm() {
  const { distributorTitle } = useBranding()
  return distributorTitle
}
