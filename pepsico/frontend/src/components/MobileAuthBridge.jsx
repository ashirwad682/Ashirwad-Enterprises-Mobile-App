import React, { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

const MOBILE_OAUTH_COOKIE = 'ashirwad_mobile_oauth'
const ALLOWED_MOBILE_SCHEMES = ['ashirwad://', 'com.ashirwadenterprises.user://']

function isAllowedMobileRedirect(url) {
  if (!url || typeof url !== 'string') return false
  return ALLOWED_MOBILE_SCHEMES.some((prefix) => url.startsWith(prefix))
}

function getMobileCookie() {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)ashirwad_mobile_oauth=([^;]+)/)
  if (!match) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return null
  }
}

function setMobileCookie(redirectUri) {
  if (typeof document === 'undefined') return
  const safeUri = isAllowedMobileRedirect(redirectUri) ? redirectUri : 'ashirwad://auth/callback'
  document.cookie = `${MOBILE_OAUTH_COOKIE}=${encodeURIComponent(safeUri)}; path=/; max-age=600; SameSite=Lax`
  try {
    sessionStorage.setItem(MOBILE_OAUTH_COOKIE, safeUri)
    localStorage.setItem(MOBILE_OAUTH_COOKIE, JSON.stringify({ uri: safeUri, ts: Date.now() }))
  } catch (_) {}
}

export function clearMobileOAuthFlag() {
  if (typeof document === 'undefined') return
  document.cookie = `${MOBILE_OAUTH_COOKIE}=; path=/; max-age=0; SameSite=Lax`
  try {
    sessionStorage.removeItem(MOBILE_OAUTH_COOKIE)
    localStorage.removeItem(MOBILE_OAUTH_COOKIE)
  } catch (_) {}
}

export function getActiveMobileRedirectUri() {
  if (typeof window === 'undefined') return null
  const cookieVal = getMobileCookie()
  if (cookieVal && isAllowedMobileRedirect(cookieVal)) return cookieVal

  try {
    const sessVal = sessionStorage.getItem(MOBILE_OAUTH_COOKIE)
    if (sessVal && isAllowedMobileRedirect(sessVal)) return sessVal

    const rawLocal = localStorage.getItem(MOBILE_OAUTH_COOKIE)
    if (rawLocal) {
      const parsed = JSON.parse(rawLocal)
      if (parsed?.uri && isAllowedMobileRedirect(parsed.uri) && Date.now() - (parsed.ts || 0) < 10 * 60 * 1000) {
        return parsed.uri
      }
      localStorage.removeItem(MOBILE_OAUTH_COOKIE)
    }
  } catch (_) {}

  return null
}

function buildAppCallbackUrl(baseUri, search, hash) {
  const cleanBase = baseUri.split('?')[0].split('#')[0]
  return `${cleanBase}${search || ''}${hash || ''}`
}

export default function MobileAuthBridge() {
  const location = useLocation()
  const [appReturnUrl, setAppReturnUrl] = useState(null)
  const [statusMessage, setStatusMessage] = useState('Returning to Ashirwad Connect...')

  useEffect(() => {
    if (typeof window === 'undefined') return

    const params = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(window.location.hash ? window.location.hash.slice(1) : '')

    // 1. Mobile app initiating OAuth via website bridge (/mobile-auth?redirect=ashirwad://auth/callback&oauth_url=...)
    if (location.pathname === '/mobile-auth') {
      const targetScheme = params.get('redirect') || 'ashirwad://auth/callback'
      const safeScheme = isAllowedMobileRedirect(targetScheme) ? targetScheme : 'ashirwad://auth/callback'
      const oauthUrl = params.get('oauth_url')

      setMobileCookie(safeScheme)
      setStatusMessage('Opening Google Sign-In...')

      if (oauthUrl && /^https:\/\/[a-z0-9.-]+\.supabase\.co\//i.test(oauthUrl)) {
        window.location.replace(oauthUrl)
        return
      }

      supabase.auth
        .signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
            queryParams: {
              prompt: 'select_account',
              access_type: 'offline',
            },
          },
        })
        .catch(() => {
          clearMobileOAuthFlag()
          window.location.replace(`${safeScheme}?error=oauth_init_failed`)
        })
      return
    }

    // 2. OAuth callback returning to website (/auth/callback or Site URL '/' fallback while mobile flag active)
    const hasOAuthPayload =
      params.has('code') ||
      params.has('error') ||
      hashParams.has('access_token') ||
      hashParams.has('error')

    const pendingMobileUri = getActiveMobileRedirectUri()
    const isCallbackRoute = location.pathname === '/auth/callback'

    if ((pendingMobileUri && hasOAuthPayload) || (isCallbackRoute && hasOAuthPayload)) {
      const targetBase = pendingMobileUri || 'ashirwad://auth/callback'
      const deepLink = buildAppCallbackUrl(targetBase, window.location.search, window.location.hash)

      clearMobileOAuthFlag()
      setAppReturnUrl(deepLink)
      setStatusMessage(
        params.has('error') || hashParams.has('error')
          ? 'Sign-in cancelled. Returning to Ashirwad Connect...'
          : 'Google sign-in verified. Opening Ashirwad Connect...'
      )

      window.location.replace(deepLink)
    }
  }, [location.pathname, location.search, location.hash])

  if (!appReturnUrl && location.pathname !== '/mobile-auth' && location.pathname !== '/auth/callback') {
    return null
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: 'rgba(11, 17, 32, 0.94)',
        color: '#ffffff',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          maxWidth: 380,
          width: '100%',
          background: 'rgba(30, 41, 59, 0.92)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          borderRadius: 20,
          padding: 28,
          textAlign: 'center',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
        }}
      >
        <h2 style={{ margin: '0 0 10px', fontSize: 19, fontWeight: 800 }}>
          Ashirwad Connect
        </h2>
        <p style={{ margin: '0 0 20px', fontSize: 14, color: '#cbd5e1', lineHeight: 1.5 }}>
          {statusMessage}
        </p>
        {appReturnUrl && (
          <a
            href={appReturnUrl}
            style={{
              display: 'inline-block',
              background: '#ea580c',
              color: '#ffffff',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: 14,
              padding: '12px 22px',
              borderRadius: 12,
            }}
          >
            Return to Mobile App
          </a>
        )}
      </div>
    </div>
  )
}
