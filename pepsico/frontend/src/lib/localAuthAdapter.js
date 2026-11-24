/**
 * Local Development Authentication Adapter
 * 
 * Provides secure, self-contained authentication and data mocking for local testing
 * when the cloud Supabase project is unreachable or quota-restricted.
 * 
 * SECURITY:
 * This module is strictly active ONLY when import.meta.env.DEV is true.
 * In production builds, this entire file is bypassed / tree-shaken.
 */

export const DEV_TEST_ACCOUNTS = {
  admin: {
    role: 'admin',
    name: 'Ashirwad Master Admin',
    email: 'admin@ashirwad.local',
    accessKey: 'Qk3uX9n7r2sP5w8yZa1cV4eB6mJ0tDs',
    loginUrl: '/admin/login',
    dashboardUrl: '/admin/dashboard',
    description: 'Full platform administrative access'
  },
  manager: {
    role: 'manager',
    name: 'Test Operational Manager',
    email: 'manager.test@ashirwad.local',
    aliasEmail: 'manager@ashirwad.local',
    password: 'ManagerPassword@123',
    loginUrl: '/manager-login',
    dashboardUrl: '/manager-dashboard',
    token: 'dev-manager-token-001',
    description: 'Warehouse & operations managerial oversight'
  },
  user: {
    role: 'user',
    name: 'Ashirwad Test Retailer',
    email: 'user.test@ashirwad.local',
    aliasEmail: 'user@ashirwad.local',
    password: 'TestPassword@123',
    loginUrl: '/login',
    dashboardUrl: '/dashboard',
    description: 'B2B Retail partner with verified premium tier'
  },
  delivery: {
    role: 'delivery_partner',
    name: 'Test Delivery Partner',
    email: 'delivery.test@ashirwad.local',
    aliasEmail: 'delivery@ashirwad.local',
    password: 'DeliveryPassword@123',
    loginUrl: '/delivery-login',
    dashboardUrl: '/delivery-dashboard',
    partnerId: 'dp-test-001',
    description: 'Active fleet driver for North Sector'
  },
  warehouse: {
    role: 'warehouse',
    name: 'Central Distribution Hub',
    username: 'warehouse.test',
    aliasUsername: 'Central Distribution Hub',
    password: 'WarehousePassword@123',
    loginUrl: '/warehouse-login',
    dashboardUrl: '/warehouse-dashboard',
    warehouseId: 'wh-test-001',
    description: 'Central regional distribution facility'
  }
}

const LOCAL_SESSION_KEY = 'ashirwad_local_auth_session'
const LOCAL_USERS_KEY = 'ashirwad_local_registered_users'

function getStoredLocalSession() {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed?.expires_at && parsed.expires_at < Date.now() / 1000) {
      localStorage.removeItem(LOCAL_SESSION_KEY)
      return null
    }
    return parsed
  } catch (_) {
    return null
  }
}

function setStoredLocalSession(session) {
  if (typeof window === 'undefined') return
  try {
    if (session) {
      localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session))
    } else {
      localStorage.removeItem(LOCAL_SESSION_KEY)
    }
  } catch (_) {}
}

function getStoredLocalUsers() {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch (_) {
    return []
  }
}

function saveStoredLocalUser(newUser) {
  if (typeof window === 'undefined') return
  try {
    const users = getStoredLocalUsers()
    const existingIdx = users.findIndex(u => u.email.toLowerCase() === newUser.email.toLowerCase())
    if (existingIdx >= 0) {
      users[existingIdx] = { ...users[existingIdx], ...newUser }
    } else {
      users.push(newUser)
    }
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users))
  } catch (_) {}
}

export function createLocalSupabaseAdapter() {
  const listeners = new Set()

  function notifyAuthChange(event, session) {
    listeners.forEach((callback) => {
      try {
        callback(event, session)
      } catch (err) {
        console.warn('[LocalAuthAdapter] Listener callback error:', err)
      }
    })
  }

  function createTestUserSession(userEmail, fullName = 'Ashirwad Test Retailer') {
    const userId = 'dev-user-001'
    const now = Math.floor(Date.now() / 1000)
    const session = {
      access_token: 'local-dev-jwt-token-' + userId,
      token_type: 'bearer',
      expires_in: 86400 * 7,
      expires_at: now + 86400 * 7,
      refresh_token: 'local-dev-refresh-token-' + userId,
      user: {
        id: userId,
        aud: 'authenticated',
        role: 'authenticated',
        email: userEmail,
        email_confirmed_at: '2026-01-01T00:00:00Z',
        phone: '9876543219',
        confirmed_at: '2026-01-01T00:00:00Z',
        last_sign_in_at: new Date().toISOString(),
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: {
          full_name: fullName,
          role: 'retailer',
          business_name: 'Ashirwad Dev Retail Store'
        }
      }
    }

    const profileData = {
      id: userId,
      full_name: `${fullName} [PREMIUM]`,
      email: userEmail,
      phone: '9876543219',
      business_name: 'Ashirwad Dev Retail Store',
      is_premium: true,
      is_verified: true,
      profile_photo_url: '',
      profile_photo_path: '',
      kyc_status: 'verified',
      gst_number: '10ABCDE1234F1Z5',
      address: 'Shop No. 12, Ashirwad Market, Main Road, Patna, Bihar',
      created_at: '2026-01-01T00:00:00Z'
    }

    try {
      localStorage.setItem('user_profile', JSON.stringify(profileData))
      localStorage.setItem('pep_session_id', 'local-dev-session-' + userId)
    } catch (_) {}

    return session
  }

  const auth = {
    async getSession() {
      const session = getStoredLocalSession()
      return { data: { session }, error: null }
    },

    async getUser() {
      const session = getStoredLocalSession()
      return {
        data: { user: session?.user || null },
        error: session?.user ? null : null
      }
    },

    async refreshSession() {
      const session = getStoredLocalSession()
      return { data: { session, user: session?.user || null }, error: null }
    },

    async signInWithPassword({ email, password }) {
      const cleanEmail = String(email || '').trim().toLowerCase()
      const cleanPassword = String(password || '').trim()

      if (!cleanEmail || !cleanPassword) {
        return { data: { user: null, session: null }, error: { message: 'Email and password required' } }
      }

      // 1. Check default test retailer account
      const testUser = DEV_TEST_ACCOUNTS.user
      const isDefaultTestUser =
        cleanEmail === testUser.email.toLowerCase() ||
        cleanEmail === testUser.aliasEmail.toLowerCase()

      if (isDefaultTestUser) {
        if (cleanPassword !== testUser.password) {
          return {
            data: { user: null, session: null },
            error: { message: 'Invalid login credentials' }
          }
        }

        const session = createTestUserSession(testUser.email, testUser.name)
        setStoredLocalSession(session)
        notifyAuthChange('SIGNED_IN', session)
        return { data: { user: session.user, session }, error: null }
      }

      // 2. Check local registered users (from /register in dev)
      const registeredUsers = getStoredLocalUsers()
      const matched = registeredUsers.find(u => u.email.toLowerCase() === cleanEmail)
      if (matched) {
        if (matched.password !== cleanPassword) {
          return {
            data: { user: null, session: null },
            error: { message: 'Invalid login credentials' }
          }
        }

        const session = createTestUserSession(matched.email, matched.fullName || matched.email)
        setStoredLocalSession(session)
        notifyAuthChange('SIGNED_IN', session)
        return { data: { user: session.user, session }, error: null }
      }

      return {
        data: { user: null, session: null },
        error: { message: 'Invalid login credentials' }
      }
    },

    async signUp({ email, password, options }) {
      const cleanEmail = String(email || '').trim().toLowerCase()
      const cleanPassword = String(password || '').trim()
      const fullName = options?.data?.full_name || cleanEmail.split('@')[0] || 'User'

      saveStoredLocalUser({ email: cleanEmail, password: cleanPassword, fullName })
      const session = createTestUserSession(cleanEmail, fullName)
      setStoredLocalSession(session)
      notifyAuthChange('SIGNED_IN', session)
      return { data: { user: session.user, session }, error: null }
    },

    async signOut(options) {
      if (options?.scope === 'others') {
        // In Supabase Auth, { scope: 'others' } invalidates other device sessions
        // while preserving the active current session.
        return { error: null }
      }
      setStoredLocalSession(null)
      try {
        localStorage.removeItem('user_profile')
        localStorage.removeItem('pep_session_id')
      } catch (_) {}
      notifyAuthChange('SIGNED_OUT', null)
      return { error: null }
    },

    onAuthStateChange(callback) {
      listeners.add(callback)
      // Immediately notify current state
      const session = getStoredLocalSession()
      try {
        callback(session ? 'INITIAL_SESSION' : 'INITIAL_SESSION', session)
      } catch (_) {}

      return {
        data: {
          subscription: {
            unsubscribe: () => {
              listeners.delete(callback)
            }
          }
        }
      }
    },

    async resetPasswordForEmail(email) {
      const cleanEmail = String(email || '').trim().toLowerCase()
      console.log(`[LocalAuthAdapter] Simulating password reset email sent to: ${cleanEmail}`)
      return { data: {}, error: null }
    },

    async updateUser(updates) {
      const session = getStoredLocalSession()
      if (!session) return { data: { user: null }, error: { message: 'No active session' } }
      if (updates?.data) {
        session.user.user_metadata = { ...session.user.user_metadata, ...updates.data }
        setStoredLocalSession(session)
      }
      return { data: { user: session.user }, error: null }
    }
  }

  // Chainable query builder for tables (e.g. users profile lookup)
  function createQueryBuilder(table) {
    let filterCol = null
    let filterVal = null

    const builder = {
      select() { return builder },
      insert() { return builder },
      update(vals) {
        if (table === 'users' && vals) {
          try {
            const raw = localStorage.getItem('user_profile')
            if (raw) {
              const current = JSON.parse(raw)
              localStorage.setItem('user_profile', JSON.stringify({ ...current, ...vals }))
            }
          } catch (_) {}
        }
        return builder
      },
      delete() { return builder },
      eq(col, val) {
        filterCol = col
        filterVal = val
        return builder
      },
      neq() { return builder },
      in() { return builder },
      order() { return builder },
      limit() { return builder },
      range() { return builder },
      filter() { return builder },
      match() { return builder },

      async maybeSingle() {
        if (table === 'users') {
          try {
            const raw = localStorage.getItem('user_profile')
            if (raw) return { data: JSON.parse(raw), error: null }
          } catch (_) {}
          return {
            data: {
              id: filterVal || 'dev-user-001',
              full_name: 'Ashirwad Test Retailer [PREMIUM]',
              email: 'user.test@ashirwad.local',
              is_premium: true,
              profile_photo_url: '',
              profile_photo_path: ''
            },
            error: null
          }
        }
        return { data: null, error: null }
      },

      async single() {
        return this.maybeSingle()
      },

      // Make builder awaitable directly: const { data } = await supabase.from('users').select(...)
      then(resolve) {
        if (table === 'users') {
          return this.maybeSingle().then(resolve)
        }
        return Promise.resolve({ data: [], error: null }).then(resolve)
      }
    }

    return builder
  }

  const storage = {
    from() {
      return {
        getPublicUrl(path) {
          return { data: { publicUrl: path ? (path.startsWith('http') ? path : `/uploads/${path}`) : '' } }
        },
        async upload(path) {
          return { data: { path }, error: null }
        },
        async remove(paths) {
          return { data: paths, error: null }
        }
      }
    }
  }

  return {
    auth,
    from(table) {
      return createQueryBuilder(table)
    },
    storage,
    channel() {
      return {
        on() { return this },
        subscribe(cb) {
          if (cb) cb('SUBSCRIBED')
          return this
        },
        unsubscribe() { return this }
      }
    },
    removeChannel() {
      return Promise.resolve()
    },
    rpc() {
      return Promise.resolve({ data: null, error: null })
    }
  }
}

