import { createClient } from '@supabase/supabase-js'
import { createLocalSupabaseAdapter } from './localAuthAdapter'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || 'https://kpnvvrmvwfztkfxdsrrb.supabase.co').trim()
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtwbnZ2cm12d2Z6dGtmeGRzcnJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjYzNzI2NzQsImV4cCI6MjA4MTk0ODY3NH0.HPoPHFReZRvQ05RZJa9Rc2CGq6cgrCSinMsJU_Sl2jk').trim()

// Mode detection:
// In production builds (import.meta.env.PROD === true), local auth is strictly disabled.
// In development, VITE_AUTH_MODE defaults to 'local' to circumvent cloud egress quota errors.
// Developers can explicitly test production Supabase by setting VITE_AUTH_MODE=production.
const configuredAuthMode = (import.meta.env.VITE_AUTH_MODE || '').toLowerCase().trim()
export const isLocalAuthActive = import.meta.env.DEV && configuredAuthMode !== 'production'

function isPendingMobileOAuthCallback() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  const path = window.location.pathname || ''
  if (path === '/mobile-auth' || path === '/auth/callback') return true
  const hasMobileCookie = /(?:^|;\s*)ashirwad_mobile_oauth=/.test(document.cookie || '')
  if (!hasMobileCookie) return false
  const search = window.location.search || ''
  const hash = window.location.hash || ''
  return (
    search.includes('code=') ||
    search.includes('error=') ||
    hash.includes('access_token=') ||
    hash.includes('error=')
  )
}

function initSupabase() {
  if (isLocalAuthActive) {
    console.info(
      '%c[Ashirwad Local Dev Auth] Local development authentication adapter active (replaces quota-restricted cloud Supabase). Set VITE_AUTH_MODE=production in .env.development to switch back.',
      'color: #ea580c; font-weight: bold;'
    )
    return createLocalSupabaseAdapter()
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: !isPendingMobileOAuthCallback()
    }
  })
}

export const supabase = initSupabase()
