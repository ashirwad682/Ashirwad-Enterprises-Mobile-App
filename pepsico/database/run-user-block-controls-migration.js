#!/usr/bin/env node
import { createClient } from '@supabase/supabase-js'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { readFileSync } from 'fs'
import ws from 'ws'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const envPath = join(__dirname, '..', 'backend', '.env')

let envContent = ''
try {
  envContent = readFileSync(envPath, 'utf8')
} catch (err) {
  console.error('❌ Could not read .env file from backend directory')
  process.exit(1)
}

const env = {}
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)=(.*)$/)
  if (match) {
    env[match[1].trim()] = match[2].trim()
  }
})

const SUPABASE_URL = env.SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY not found in backend/.env')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
  realtime: { transport: ws }
})

async function runMigration() {
  console.log('🚀 Executing User Block Controls Migration...\n')

  // Try the Supabase admin SQL REST endpoint
  console.log('Trying POST /rest/v1/rpc/query (admin access)...')
  const sqlStatements = [
    `ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN DEFAULT false`,
    `ALTER TABLE public.users ADD COLUMN IF NOT EXISTS offers_blocked BOOLEAN DEFAULT false`,
    `ALTER TABLE public.users ADD COLUMN IF NOT EXISTS documents_not_submitted BOOLEAN DEFAULT false`
  ]

  let allOk = true
  for (const sql of sqlStatements) {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_SERVICE_ROLE_KEY,
          'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
        },
        body: JSON.stringify({ sql })
      })
      const text = await response.text()
      if (response.ok) {
        console.log(`✅ Ran: ${sql.substring(0, 60)}...`)
      } else {
        console.warn(`⚠️  RPC failed (${response.status}): ${text.substring(0, 120)}`)
        allOk = false
      }
    } catch (err) {
      console.warn(`⚠️  Error: ${err.message}`)
      allOk = false
    }
  }

  if (!allOk) {
    console.log('\n📋 Please run the following SQL manually in Supabase SQL Editor:')
    console.log('https://supabase.com/dashboard/project/kpnvvrmvwfztkfxdsrrb/sql\n')
    console.log(`ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN DEFAULT false;`)
    console.log(`ALTER TABLE public.users ADD COLUMN IF NOT EXISTS offers_blocked BOOLEAN DEFAULT false;`)
    console.log(`ALTER TABLE public.users ADD COLUMN IF NOT EXISTS documents_not_submitted BOOLEAN DEFAULT false;`)
    console.log('\nThen restart your backend server.')
  } else {
    console.log('\n✅ Migration complete!')
  }
}

runMigration()
