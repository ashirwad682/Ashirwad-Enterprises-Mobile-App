import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { adminLoginInitiate, adminVerify2FaOtp, adminResend2FaOtp, adminVerifySession } from '../api/client'

export const AdminAuthContext = createContext(null)

const STORAGE_KEY = 'admin_access_key'

export function AdminAuthProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [adminKey, setAdminKey] = useState('')
  const [loading, setLoading] = useState(true)
  const [adminEmail, setAdminEmail] = useState('ashirwadenterprisesbihar@gmail.com')

  // Verify stored session on mount against server-side 2FA verification
  useEffect(() => {
    let isMounted = true
    const checkActiveSession = async () => {
      const storedKey = sessionStorage.getItem(STORAGE_KEY)
      if (storedKey) {
        try {
          const check = await adminVerifySession(storedKey)
          if (isMounted) {
            if (check && check.valid) {
              setAdminKey(storedKey)
              setIsAuthenticated(true)
              if (check.email) setAdminEmail(check.email)
            } else {
              sessionStorage.removeItem(STORAGE_KEY)
              setAdminKey('')
              setIsAuthenticated(false)
            }
          }
        } catch (_) {
          if (isMounted) {
            sessionStorage.removeItem(STORAGE_KEY)
            setAdminKey('')
            setIsAuthenticated(false)
          }
        }
      }
      if (isMounted) {
        setLoading(false)
      }
    }

    checkActiveSession()
    return () => { isMounted = false }
  }, [])

  // Step 1: Initiate login with administrative key -> dispatches 2FA OTP
  const initiateLogin = useCallback(async (accessKey) => {
    const data = await adminLoginInitiate(accessKey)
    if (data.email) setAdminEmail(data.email)
    return data
  }, [])

  // Step 2: Verify 6-digit OTP code -> issues signed session token
  const complete2FaLogin = useCallback(async (tempToken, otp) => {
    const data = await adminVerify2FaOtp(tempToken, otp)
    if (data.token) {
      setAdminKey(data.token)
      setIsAuthenticated(true)
      sessionStorage.setItem(STORAGE_KEY, data.token)
    }
    return data
  }, [])

  // Resend 6-digit OTP code
  const resend2Fa = useCallback(async (tempToken) => {
    return await adminResend2FaOtp(tempToken)
  }, [])

  // Logout admin session
  const logout = useCallback(() => {
    setIsAuthenticated(false)
    setAdminKey('')
    sessionStorage.removeItem(STORAGE_KEY)
  }, [])

  return (
    <AdminAuthContext.Provider value={{
      isAuthenticated,
      loading,
      adminKey,
      adminEmail,
      initiateLogin,
      complete2FaLogin,
      verify2Fa: complete2FaLogin,
      resend2Fa,
      logout
    }}>
      {children}
    </AdminAuthContext.Provider>
  )
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext)
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider')
  return ctx
}
