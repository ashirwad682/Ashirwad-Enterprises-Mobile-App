#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const envPath = join(__dirname, '..', 'backend', '.env')

const envContent = readFileSync(envPath, 'utf8')
const env = {}
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)=(.*)$/)
  if (match) env[match[1].trim()] = match[2].trim()
})

import ws from 'ws'

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
  realtime: { transport: ws }
})

async function checkAndBackfill() {
  console.log('🔍 Checking user ashirwad682@gmail.com...')
  const { data: user } = await supabase.from('users').select('id, email, full_name').eq('email', 'ashirwad682@gmail.com').maybeSingle()
  if (!user) {
    console.error('User not found!')
    return
  }
  console.log('Found user:', user.id, user.full_name)

  const { data: wallet } = await supabase.from('wallets').select('*').eq('user_id', user.id).maybeSingle()
  console.log('Wallet state:', wallet)

  const { data: txs } = await supabase.from('wallet_transactions').select('*').eq('user_id', user.id)
  console.log('Existing transactions count:', txs?.length)
  console.log('Tx details:', txs)

  // Calculate sum of existing tx amounts
  let sum = 0
  txs.forEach(t => {
    if (t.type === 'credit') sum += Number(t.amount)
    if (t.type === 'debit') sum -= Number(t.amount)
  })

  console.log(`Calculated from txs: ₹${sum}, Current wallet balance: ₹${wallet.balance}`)
  const diff = Number(wallet.balance) - sum
  if (diff > 0) {
    console.log(`Unrecorded credit detected: ₹${diff}. Backfilling transaction...`)
    const { data: inserted, error: insErr } = await supabase.from('wallet_transactions').insert({
      user_id: user.id,
      type: 'credit',
      transaction_type: 'manual_credit',
      amount: diff,
      closing_balance: Number(wallet.balance),
      reason: `Wallet top-up via Razorpay (Instant Credit)`,
      status: 'completed',
      initiated_by: 'system'
    }).select().single()

    if (insErr) {
      console.error('Backfill error:', insErr.message)
    } else {
      console.log('✅ Backfill successful!', inserted)
    }
  } else {
    console.log('No unrecorded credit discrepancy found.')
  }
}

checkAndBackfill()
