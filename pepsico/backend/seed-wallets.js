import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'

const envContent = readFileSync('.env', 'utf8')
const env = {}
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)=(.*)$/)
  if (match) { env[match[1].trim()] = match[2].trim() }
})

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)

const users = [
  { id: 'd75742a9-ab01-434f-ae7e-ed664f39966d', name: 'User 1' },
  { id: '3d85319d-1ec5-48fa-8797-cfe7771b2a84', name: 'User 2' },
  { id: '2837a688-d10c-4478-84a9-ab2722e6b9cd', name: 'User 3' },
  { id: '368aa464-d76c-4877-a2dd-5cc72ac4af59', name: 'User 4' },
  { id: '970b3556-0b06-4d8f-9855-59f686084d46', name: 'User 5' }
]

async function seed() {
  console.log('Seeding wallets...')
  
  // Clear wallet_transactions first
  await supabase.from('wallet_transactions').delete().neq('id', '00000000-0000-0000-0000-000000000000')

  const transactions = [
    // User 1
    { user_id: users[0].id, type: 'credit', transaction_type: 'manual_credit', amount: 5000, closing_balance: 5000, reason: 'Credited via Admin Panel', status: 'completed', initiated_by: 'admin', created_at: '2026-07-12T10:00:00Z' },
    { user_id: users[0].id, type: 'debit', transaction_type: 'purchase', amount: 1200, closing_balance: 3800, reason: 'Used for Order #ORD12903', status: 'completed', initiated_by: 'system', created_at: '2026-07-13T12:00:00Z' },
    { user_id: users[0].id, type: 'credit', transaction_type: 'cashback', amount: 100, closing_balance: 3900, reason: 'Cashback for Order #ORD12903', status: 'completed', initiated_by: 'system', created_at: '2026-07-13T12:01:00Z' },
    { user_id: users[0].id, type: 'debit', transaction_type: 'purchase', amount: 800, closing_balance: 3100, reason: 'Used for Order #ORD13421', status: 'completed', initiated_by: 'system', created_at: '2026-07-14T15:00:00Z' },
    
    // User 2
    { user_id: users[1].id, type: 'credit', transaction_type: 'manual_credit', amount: 10000, closing_balance: 10000, reason: 'Credited via Admin Panel', status: 'completed', initiated_by: 'admin', created_at: '2026-07-11T09:00:00Z' },
    { user_id: users[1].id, type: 'debit', transaction_type: 'purchase', amount: 3500, closing_balance: 6500, reason: 'Used for Order #ORD10243', status: 'completed', initiated_by: 'system', created_at: '2026-07-12T11:00:00Z' },
    { user_id: users[1].id, type: 'credit', transaction_type: 'refund', amount: 1500, closing_balance: 8000, reason: 'Refund for Order #ORD10243 items', status: 'completed', initiated_by: 'admin', created_at: '2026-07-12T14:30:00Z' },
    { user_id: users[1].id, type: 'credit', transaction_type: 'cashback', amount: 250, closing_balance: 8250, reason: 'Loyalty Cashback Promo', status: 'completed', initiated_by: 'system', created_at: '2026-07-13T09:00:00Z' },

    // User 3
    { user_id: users[2].id, type: 'credit', transaction_type: 'manual_credit', amount: 2000, closing_balance: 2000, reason: 'Initial Wallet Recharge', status: 'completed', initiated_by: 'admin', created_at: '2026-07-14T16:00:00Z' },
    { user_id: users[2].id, type: 'debit', transaction_type: 'purchase', amount: 500, closing_balance: 1500, reason: 'Used for Order #ORD16521', status: 'completed', initiated_by: 'system', created_at: '2026-07-15T11:00:00Z' },

    // User 4
    { user_id: users[3].id, type: 'credit', transaction_type: 'manual_credit', amount: 1500, closing_balance: 1500, reason: 'Recharged via UPI Gateway', status: 'completed', initiated_by: 'system', created_at: '2026-07-14T18:00:00Z' },
    { user_id: users[3].id, type: 'credit', transaction_type: 'cashback', amount: 50, closing_balance: 1550, reason: 'Signup Bonus Cashback', status: 'completed', initiated_by: 'system', created_at: '2026-07-14T18:05:00Z' },

    // User 5
    { user_id: users[4].id, type: 'credit', transaction_type: 'manual_credit', amount: 4000, closing_balance: 4000, reason: 'Initial Deposit', status: 'completed', initiated_by: 'admin', created_at: '2026-07-14T17:40:00Z' },
    { user_id: users[4].id, type: 'debit', transaction_type: 'purchase', amount: 1500, closing_balance: 2500, reason: 'Used for Order #ORD17412', status: 'completed', initiated_by: 'system', created_at: '2026-07-15T09:30:00Z' },
    { user_id: users[4].id, type: 'credit', transaction_type: 'refund', amount: 500, closing_balance: 3000, reason: 'Refund for Order #ORD17412 items', status: 'completed', initiated_by: 'admin', created_at: '2026-07-15T16:00:00Z' }
  ]

  const { error: txErr } = await supabase.from('wallet_transactions').insert(transactions)
  if (txErr) {
    console.error('Failed to insert transactions:', txErr.message)
    return
  }
  console.log('Inserted wallet transactions successfully!')

  // Update wallets
  const walletUpdates = [
    { user_id: users[0].id, balance: 3100, total_cashback: 100, total_refunds: 0, total_spent: 2000 },
    { user_id: users[1].id, balance: 8250, total_cashback: 250, total_refunds: 1500, total_spent: 3500 },
    { user_id: users[2].id, balance: 1500, total_cashback: 0, total_refunds: 0, total_spent: 500 },
    { user_id: users[3].id, balance: 1550, total_cashback: 50, total_refunds: 0, total_spent: 0 },
    { user_id: users[4].id, balance: 3000, total_cashback: 0, total_refunds: 500, total_spent: 1500 }
  ]

  for (const w of walletUpdates) {
    const { error: wErr } = await supabase
      .from('wallets')
      .upsert({
        user_id: w.user_id,
        balance: w.balance,
        total_cashback: w.total_cashback,
        total_refunds: w.total_refunds,
        total_spent: w.total_spent,
        last_transaction_date: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })

    if (wErr) {
      console.error(`Failed to update wallet for ${w.user_id}:`, wErr.message)
    }
  }
  console.log('Updated wallets successfully!')
}

seed()
