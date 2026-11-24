/**
 * Test Frontend Local Auth Adapter
 */

// Mock browser localStorage
const store = new Map()
global.localStorage = {
  getItem: (k) => store.get(k) || null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
}
global.window = {}

import { createLocalSupabaseAdapter, DEV_TEST_ACCOUNTS } from '../frontend/src/lib/localAuthAdapter.js'

async function testFrontendAdapter() {
  console.log('====================================================')
  console.log('🧪 TESTING FRONTEND LOCAL AUTH ADAPTER')
  console.log('====================================================\n')

  let passed = 0
  let failed = 0

  function assert(condition, testName, detail = '') {
    if (condition) {
      console.log(`✅ PASS: ${testName}`)
      passed++
    } else {
      console.error(`❌ FAIL: ${testName} - ${detail}`)
      failed++
    }
  }

  const client = createLocalSupabaseAdapter()

  // 1. Initially no session
  const initialSession = await client.auth.getSession()
  assert(initialSession.data.session === null, 'Initial session is null')

  // 2. Login with wrong password
  const failedLogin = await client.auth.signInWithPassword({
    email: DEV_TEST_ACCOUNTS.user.email,
    password: 'WrongPassword'
  })
  assert(failedLogin.error !== null && failedLogin.data.session === null, 'Login rejects wrong password')

  // 3. Login with valid user credentials
  let authEventEmitted = null
  client.auth.onAuthStateChange((event, session) => {
    authEventEmitted = event
  })

  const successLogin = await client.auth.signInWithPassword({
    email: DEV_TEST_ACCOUNTS.user.email,
    password: DEV_TEST_ACCOUNTS.user.password
  })
  assert(
    successLogin.error === null && successLogin.data.session !== null && successLogin.data.user.id === 'dev-user-001',
    'Login succeeds with test user credentials'
  )
  assert(authEventEmitted === 'SIGNED_IN', 'onAuthStateChange listener received SIGNED_IN event')

  // 4. Session persistence via getSession and getUser
  const persistedSession = await client.auth.getSession()
  assert(persistedSession.data.session?.user?.id === 'dev-user-001', 'Session persists in localStorage')

  const userRes = await client.auth.getUser()
  assert(userRes.data.user?.id === 'dev-user-001', 'getUser() returns authenticated test user')

  // 5. Test signOut with scope: 'others' preserves session
  await client.auth.signOut({ scope: 'others' })
  const preservedSession = await client.auth.getSession()
  assert(preservedSession.data.session !== null, 'signOut({ scope: "others" }) preserves active session')

  // 6. Test querying user profile via client.from('users')
  const profileQuery = await client
    .from('users')
    .select('full_name, profile_photo_url, is_premium')
    .eq('id', 'dev-user-001')
    .maybeSingle()

  assert(
    profileQuery.data?.full_name?.includes('Ashirwad Test Retailer') && profileQuery.data?.is_premium === true,
    'client.from("users") returns verified test retailer profile with premium flag'
  )

  // 7. Full signOut clears session
  await client.auth.signOut()
  const finalSession = await client.auth.getSession()
  assert(finalSession.data.session === null, 'Full signOut clears active session')
  assert(authEventEmitted === 'SIGNED_OUT', 'onAuthStateChange listener received SIGNED_OUT event')

  console.log('\n====================================================')
  console.log(`📊 ADAPTER RESULTS: ${passed} PASSED, ${failed} FAILED`)
  console.log('====================================================\n')

  if (failed > 0) process.exit(1)
}

testFrontendAdapter().catch(e => {
  console.error(e)
  process.exit(1)
})

