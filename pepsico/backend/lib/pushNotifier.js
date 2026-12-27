import webpush from 'web-push'
import { createClient } from '@supabase/supabase-js'
import ws from 'ws'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// 1) Initialize VAPID Keys
let vapidPublicKey = process.env.VAPID_PUBLIC_KEY
let vapidPrivateKey = process.env.VAPID_PRIVATE_KEY

const keysPath = path.join(__dirname, '..', 'vapid_keys.json')

if (!vapidPublicKey || !vapidPrivateKey) {
  try {
    if (fs.existsSync(keysPath)) {
      const savedKeys = JSON.parse(fs.readFileSync(keysPath, 'utf8'))
      vapidPublicKey = savedKeys.publicKey
      vapidPrivateKey = savedKeys.privateKey
      console.log('[PUSH] Loaded persistent VAPID keys from vapid_keys.json')
    } else {
      const keys = webpush.generateVAPIDKeys()
      vapidPublicKey = keys.publicKey
      vapidPrivateKey = keys.privateKey
      fs.writeFileSync(keysPath, JSON.stringify(keys, null, 2), 'utf8')
      console.log('[PUSH] Generated new VAPID keys and saved to vapid_keys.json')
    }
  } catch (err) {
    console.error('[PUSH] Failed to manage VAPID keys file:', err.message)
    // Fallback: generate in-memory keys
    const keys = webpush.generateVAPIDKeys()
    vapidPublicKey = keys.publicKey
    vapidPrivateKey = keys.privateKey
  }
}

webpush.setVapidDetails(
  'mailto:support@ashirwadenterprises.com',
  vapidPublicKey,
  vapidPrivateKey
)

export { vapidPublicKey }

// Helper function to extract directory path
function dirname(file) {
  return path.dirname(file)
}

// 2) Initialize Supabase Client for Realtime (using Service Role Key for full DB read)
const envPath = path.join(__dirname, '..', '.env')
let envContent = ''
try {
  envContent = fs.readFileSync(envPath, 'utf8')
} catch (err) {
  console.warn('[PUSH] Could not read .env file for push notifier')
}

const env = {}
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)=(.*)$/)
  if (match) {
    env[match[1].trim()] = match[2].trim()
  }
})

const SUPABASE_URL = process.env.SUPABASE_URL || env.SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY

let supabaseRealtime = null
if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
  supabaseRealtime = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    realtime: { transport: ws }
  })
}

// 3) Helper: Categorize Notification based on message text
export function categorizeNotification(message) {
  if (typeof message !== 'string') return 'promotional'
  const msg = message.toLowerCase()

  // Order Updates
  if (
    msg.includes('order approved') ||
    msg.includes('delivery partner assigned') ||
    msg.includes('order id:') ||
    msg.includes('order status') ||
    msg.includes('order placed') ||
    msg.includes('order rejected') ||
    msg.includes('order shipped') ||
    msg.includes('out for delivery') ||
    msg.includes('order delivered') ||
    msg.includes('pickup approval') ||
    msg.includes('express delivery')
  ) {
    return 'order_updates'
  }

  // Payment Updates
  if (
    msg.includes('payment successful') ||
    msg.includes('payment failed') ||
    msg.includes('refund') ||
    msg.includes('transaction')
  ) {
    return 'payment_updates'
  }

  // Salary Updates
  if (msg.includes('salary')) {
    return 'salary_updates'
  }

  // Profile Updates
  if (
    msg.includes('verification') ||
    msg.includes('verified') ||
    msg.includes('bank account') ||
    msg.includes('account has been approved') ||
    msg.includes('revoked')
  ) {
    return 'profile_updates'
  }

  return 'promotional'
}

// 4) Helper: Map Category & Message to Push Meta (Title, clickAction)
export async function getPushMeta(userId, category, message) {
  const msg = message.toLowerCase()
  let title = 'New Notification'
  let clickAction = '/dashboard/notifications'

  // Determine dashboard prefix based on user role (manager vs delivery partner vs standard user)
  if (supabaseRealtime) {
    try {
      const { data: isManager } = await supabaseRealtime
        .from('managers')
        .select('id')
        .eq('id', userId)
        .maybeSingle()

      if (isManager) {
        clickAction = '/manager-dashboard'
        return { title: 'Manager Update', clickAction }
      }

      const { data: isDP } = await supabaseRealtime
        .from('delivery_partners')
        .select('id')
        .eq('id', userId)
        .maybeSingle()

      if (isDP) {
        clickAction = '/delivery-dashboard'
        return { title: 'Delivery Partner Update', clickAction }
      }
    } catch (_) {
      // ignore
    }
  }

  // Standard user navigation mapping
  if (category === 'order_updates') {
    clickAction = '/dashboard/orders'
    if (msg.includes('ready for pickup') || msg.includes('packed')) title = '📦 Order Ready for Pickup'
    else if (msg.includes('approved')) title = 'Order Approved'
    else if (msg.includes('assigned') || msg.includes('delivery partner')) title = 'Delivery Agent Assigned'
    else if (msg.includes('shipped') || msg.includes('dispatched')) title = 'Order Shipped'
    else if (msg.includes('out for delivery')) title = 'Order Out for Delivery'
    else if (msg.includes('delivered')) title = 'Order Delivered'
    else if (msg.includes('placed')) title = 'Order Placed'
    else if (msg.includes('rejected')) title = 'Order Rejected'
    else title = 'Order Update'
  } else if (category === 'payment_updates') {
    clickAction = '/dashboard/orders'
    if (msg.includes('success')) title = 'Payment Successful'
    else if (msg.includes('failed')) title = 'Payment Failed'
    else if (msg.includes('refund')) title = 'Refund Update'
    else title = 'Payment Update'
  } else if (category === 'salary_updates') {
    clickAction = '/dashboard/profile'
    if (msg.includes('paid')) title = 'Salary Paid'
    else title = 'Salary Initiated'
  } else if (category === 'profile_updates') {
    clickAction = '/dashboard/profile'
    if (msg.includes('approved') || msg.includes('verified')) title = 'Verification Approved'
    else if (msg.includes('rejected') || msg.includes('revoked')) title = 'Verification Rejected'
    else title = 'Profile Verification Update'
  } else if (category === 'promotional') {
    clickAction = '/dashboard/products'
    if (msg.includes('stock')) title = 'Stock Restocked'
    else title = 'Special Offer'
  }

  return { title, clickAction }
}

// 5) Dispatch Push Notification to all active user subscriptions
export async function sendPushNotificationToUser(userId, noteRecord) {
  if (!supabaseRealtime) return

  const message = noteRecord.message || ''
  const noteId = noteRecord.id

  try {
    // A) Get User Settings
    const { data: settings } = await supabaseRealtime
      .from('notification_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()

    const isEnabled = settings ? Boolean(settings.enabled) : true
    if (!isEnabled) {
      console.log(`[PUSH] User ${userId} has push notifications disabled.`)
      return
    }

    const category = categorizeNotification(message)
    const categoryPrefs = settings?.categories || {}
    const isCategoryEnabled = categoryPrefs[category] !== false // Default true if not defined

    if (!isCategoryEnabled) {
      console.log(`[PUSH] User ${userId} has category ${category} disabled.`)
      return
    }

    // B) Fetch Subscriptions
    const { data: subscriptions, error: subsErr } = await supabaseRealtime
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', userId)

    if (subsErr) throw subsErr
    if (!subscriptions || subscriptions.length === 0) {
      console.log(`[PUSH] No active push subscriptions found for user ${userId}.`)
      return
    }

    // C) Format Payload
    const { title, clickAction } = await getPushMeta(userId, category, message)
    
    // Clean message of markdown
    const cleanBody = message.replace(/\*\*(.*?)\*\*/g, '$1')

    const payload = {
      title,
      body: cleanBody,
      data: {
        notificationId: noteId,
        clickAction
      }
    }

    console.log(`[PUSH] Sending push notification to ${subscriptions.length} devices of user ${userId}`)

    // D) Send Notifications (Web Push & Mobile Expo Push)
    const expoTokens = []
    for (const subRow of subscriptions) {
      try {
        const subObject = typeof subRow.subscription === 'string'
          ? JSON.parse(subRow.subscription)
          : subRow.subscription

        if (subObject?.expoPushToken) {
          expoTokens.push({ rowId: subRow.id, token: subObject.expoPushToken })
          continue
        }

        await webpush.sendNotification(subObject, JSON.stringify(payload))
      } catch (err) {
        // Handle subscription expiration (410 Gone / 404 Not Found)
        if (err.statusCode === 410 || err.statusCode === 404) {
          console.log(`[PUSH] Subscription is gone/expired (Status ${err.statusCode}). Deleting subscription row...`)
          await supabaseRealtime
            .from('push_subscriptions')
            .delete()
            .eq('id', subRow.id)
            .catch(delErr => console.error('[PUSH] Failed to delete expired subscription:', delErr.message))
        } else {
          console.error('[PUSH] Failed to deliver push notification:', err.message || err)
        }
      }
    }

    if (expoTokens.length > 0) {
      try {
        const messages = expoTokens.map(({ token }) => ({
          to: token,
          sound: 'default',
          title: payload.title,
          body: payload.body,
          data: payload.data,
          channelId: 'ashirwad_alerts',
          priority: 'high',
        }))
        const expoRes = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-Encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(messages),
        })
        const expoJson = await expoRes.json().catch(() => null)
        const tickets = Array.isArray(expoJson?.data) ? expoJson.data : []
        for (let i = 0; i < tickets.length; i++) {
          if (tickets[i]?.status === 'error' && tickets[i]?.details?.error === 'DeviceNotRegistered') {
            await supabaseRealtime
              .from('push_subscriptions')
              .delete()
              .eq('id', expoTokens[i].rowId)
              .catch(() => {})
          }
        }
      } catch (expoErr) {
        console.error('[PUSH] Expo mobile push error:', expoErr.message || expoErr)
      }
    }
  } catch (err) {
    console.error('[PUSH] Error in push notification delivery workflow:', err.message || err)
  }
}

// 6) Initialize Real-time Listener on notifications Table
export function initRealtimeListener() {
  if (!supabaseRealtime) {
    console.warn('[PUSH] Realtime listener skipped: Supabase URL or Service Key missing.')
    return
  }

  console.log('[PUSH] Starting PostgreSQL Realtime listener on public.notifications table...')

  supabaseRealtime
    .channel('public:notifications')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications' },
      async (payload) => {
        const newRecord = payload.new
        console.log('[PUSH] New database notification detected:', newRecord)
        if (newRecord && newRecord.user_id) {
          await sendPushNotificationToUser(newRecord.user_id, newRecord)
        }
      }
    )
    .subscribe((status) => {
      console.log(`[PUSH] Postgres Realtime channel status: ${status}`)
    })
}
