import fs from 'fs'
import { createClient } from '@supabase/supabase-js'

const envContent = fs.readFileSync('/Users/ashirwadk/pep/pepsico/backend/.env', 'utf-8')
const env = {}
envContent.split('\n').forEach(line => {
  const parts = line.split('=')
  if (parts.length >= 2) {
    env[parts[0].trim()] = parts.slice(1).join('=').trim()
  }
})

const url = env.SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY

const supabase = createClient(url, key)

async function check() {
  try {
    const { data, error } = await supabase.from('user_verification_documents').select('*').limit(1)
    if (error) throw error
    console.log('user_verification_documents keys:', Object.keys(data[0] || {}))
    console.log('user_verification_documents row details:', data[0])
  } catch (err) {
    console.error('Error checking user_verification_documents:', err.message || err)
  }
}

check()
