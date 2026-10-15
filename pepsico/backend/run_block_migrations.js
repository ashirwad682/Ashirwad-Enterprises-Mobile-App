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

async function run() {
  const sql = `
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN DEFAULT false;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS offers_blocked BOOLEAN DEFAULT false;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS documents_not_submitted BOOLEAN DEFAULT false;
  `
  console.log('Running ALTER TABLE migration on users table...')
  
  // Try exec_sql
  const { data: d1, error: e1 } = await supabase.rpc('exec_sql', { sql: sql })
  if (!e1) {
    console.log('✅ Migration succeeded via exec_sql!')
    return
  }
  console.warn('exec_sql failed:', e1.message)

  // Try sql
  const { data: d2, error: e2 } = await supabase.rpc('sql', { query: sql })
  if (!e2) {
    console.log('✅ Migration succeeded via sql!')
    return
  }
  console.warn('sql failed:', e2.message)

  // Try direct fetch
  const response = await fetch(`${url}/rest/v1/rpc/sql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': key,
      'Authorization': `Bearer ${key}`
    },
    body: JSON.stringify({ query: sql })
  })

  if (response.ok) {
    console.log('✅ Migration succeeded via direct /rpc/sql HTTP call!')
  } else {
    const text = await response.text()
    console.error('❌ Direct HTTP call failed:', text)
  }
}

run()
