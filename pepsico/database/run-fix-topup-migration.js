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
  console.error('❌ Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY not found in backend/.env')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
  realtime: { transport: ws }
})

async function runMigration() {
  console.log('🚀 Executing Fix Wallet Top-Up Migration...\n')
  const sqlPath = join(__dirname, 'FIX_WALLET_TOPUP_TRANSACTIONS.sql')
  const sql = readFileSync(sqlPath, 'utf8')

  try {
    const { data: data1, error: error1 } = await supabase.rpc('exec_sql', { sql })
    if (!error1) {
      console.log('✅ Migration executed successfully via exec_sql!')
      console.log(data1)
      return
    }

    const response2 = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
      },
      body: JSON.stringify({ sql })
    })

    if (response2.ok) {
      console.log('✅ Migration executed successfully via HTTP RPC /exec_sql!')
      return
    }

    // Direct check of wallet_transactions table
    console.log('Testing direct insert to wallet_transactions...')
    const testTx = {
      user_id: '00000000-0000-0000-0000-000000000000',
      type: 'credit',
      transaction_type: 'topup',
      amount: 1.00,
      closing_balance: 1.00,
      reason: 'Schema Test',
      status: 'completed',
      initiated_by: 'system'
    }

    const { error: insertErr } = await supabase.from('wallet_transactions').insert(testTx)
    if (insertErr) {
      console.warn('⚠️ Test insert result:', insertErr.message)
    } else {
      console.log('✅ Topup transaction insertion works directly!')
      await supabase.from('wallet_transactions').delete().eq('reason', 'Schema Test')
    }

  } catch (err) {
    console.error('❌ Migration Error:', err.message)
  }
}

runMigration()
