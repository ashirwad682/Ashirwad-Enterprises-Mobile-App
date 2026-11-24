import React, { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import BrandLoadingOverlay from './BrandLoadingOverlay'

import { validateUserSession } from '../lib/sessionTelemetry'

export default function ProtectedRoute({ children }) {
  const [checking, setChecking] = useState(true)
  const [user, setUser] = useState(null)

  useEffect(() => {
    let mounted = true

    const verifyAuth = async () => {
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession()
        if (sessionError || !session?.user) {
          if (mounted) {
            setUser(null)
            setChecking(false)
          }
          return
        }

        // Validate active user token with backend
        const { data: { user: verifiedUser }, error: userError } = await supabase.auth.getUser()
        if (mounted) {
          if (!userError && verifiedUser) {
            // Check backend single-session status
            const val = await validateUserSession(verifiedUser.id)
            if (val && val.valid === false) {
              await supabase.auth.signOut()
              localStorage.removeItem('user_profile')
              localStorage.removeItem('pep_session_id')
              sessionStorage.setItem('session_revoked_notice', val.reason || 'Logged out due to new login on another device')
              setUser(null)
              setChecking(false)
              return
            }
            setUser(verifiedUser)
          } else {
            setUser(null)
          }
          setChecking(false)
        }
      } catch (err) {
        console.error('Auth verification error in ProtectedRoute:', err)
        if (mounted) {
          setUser(null)
          setChecking(false)
        }
      }
    }

    verifyAuth()

    // Periodically check every 25 seconds if this session was superseded by another login
    const interval = setInterval(async () => {
      if (!mounted) return
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user?.id) {
        const val = await validateUserSession(session.user.id)
        if (val && val.valid === false) {
          await supabase.auth.signOut()
          localStorage.removeItem('user_profile')
          localStorage.removeItem('pep_session_id')
          sessionStorage.setItem('session_revoked_notice', val.reason || 'Logged out due to new login on another device')
          if (mounted) setUser(null)
        }
      }
    }, 25000)

    // Listen for real-time auth state changes.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return

      const isRevoked =
        event === 'SIGNED_OUT' ||
        event === 'USER_DELETED' ||
        event === 'TOKEN_REFRESHED' && !session

      if (isRevoked || !session?.user) {
        setUser(null)
        localStorage.removeItem('user_profile')
        setChecking(false)
      } else if (session?.user) {
        setUser(session.user)
        setChecking(false)
      }
    })

    return () => {
      mounted = false
      clearInterval(interval)
      subscription?.unsubscribe()
    }
  }, [])

  if (checking) return <BrandLoadingOverlay message="Authenticating secure access…" />
  if (!user) return <Navigate to="/login" replace />
  return children
}

