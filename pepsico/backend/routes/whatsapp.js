// ============================================================================
// Ashirwad Enterprises - WhatsApp Business Gateway API Router
// ============================================================================

import express from 'express'
import {
  getWhatsAppSettings,
  updateWhatsAppSettings,
  verifyWhatsAppConnection,
  sendWhatsAppMessage,
  sendWhatsAppOTP,
  verifyWhatsAppOTP,
  getWhatsAppAuditLogs,
  retryWhatsAppMessage
} from '../services/whatsappService.js'

export default function createWhatsAppRouter(supabase) {
  const router = express.Router()

  // 1. GET Settings (Masked credentials for UI)
  router.get('/settings', async (req, res) => {
    try {
      const settings = await getWhatsAppSettings(supabase)
      res.json(settings)
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  // 2. POST Settings (Update configuration)
  router.post('/settings', async (req, res) => {
    try {
      const updated = await updateWhatsAppSettings(req.body, supabase)
      res.json({
        success: true,
        message: 'WhatsApp Business Gateway settings saved successfully.',
        settings: updated
      })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  // 3. Verify Connection (Live Meta Graph API test)
  router.post('/verify-connection', async (req, res) => {
    try {
      const result = await verifyWhatsAppConnection(req.body)
      res.json(result)
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 4. Send Test WhatsApp Message
  router.post('/send-test', async (req, res) => {
    try {
      const { phone, message } = req.body || {}
      if (!phone) return res.status(400).json({ error: 'Recipient phone number is required' })

      const textBody = message || `👋 *Hello from Ashirwad Enterprises!*

This is a test notification from your WhatsApp Business Gateway.

Integration Status: ACTIVE ✅
Timestamp: ${new Date().toLocaleString('en-IN')}`

      const result = await sendWhatsAppMessage({
        to: phone,
        messageType: 'test',
        textBody,
        supabase
      })

      res.json(result)
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 5. GET Audit Logs
  router.get('/logs', async (req, res) => {
    try {
      const limit = parseInt(req.query.limit || '50', 10)
      const offset = parseInt(req.query.offset || '0', 10)
      const messageType = req.query.message_type || null
      const status = req.query.status || null

      const data = await getWhatsAppAuditLogs({ limit, offset, messageType, status, supabase })
      res.json(data)
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  // 6. Retry Failed Message
  router.post('/retry/:id', async (req, res) => {
    try {
      const result = await retryWhatsAppMessage(req.params.id, supabase)
      res.json(result)
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 7. Send OTP via WhatsApp
  router.post('/send-otp', async (req, res) => {
    try {
      const { phone } = req.body || {}
      if (!phone) return res.status(400).json({ error: 'Phone number is required' })

      const result = await sendWhatsAppOTP({ phone, supabase })
      res.json(result)
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 8. Verify OTP
  router.post('/verify-otp', (req, res) => {
    try {
      const { phone, otp } = req.body || {}
      const result = verifyWhatsAppOTP({ phone, otp })
      if (result.success) {
        res.json(result)
      } else {
        res.status(400).json(result)
      }
    } catch (err) {
      res.status(500).json({ success: false, error: err.message })
    }
  })

  // 8b. Request WhatsApp OTP for Contact Number Update
  router.post('/request-phone-update-otp', async (req, res) => {
    try {
      const { phone, userId } = req.body || {}
      const cleanPhone = String(phone || '').replace(/\D/g, '')
      if (cleanPhone.length !== 10) {
        return res.status(400).json({ success: false, error: 'Please enter a valid 10-digit mobile number' })
      }

      console.log(`[WHATSAPP OTP] Requesting Phone Update OTP for ${cleanPhone} (User: ${userId || 'N/A'})`)
      const result = await sendWhatsAppOTP({ phone: cleanPhone, expiryMinutes: 10, supabase })

      res.json({
        success: true,
        message: `WhatsApp OTP verification code sent to +91 ${cleanPhone.slice(0, 5)} ${cleanPhone.slice(5)}`,
        phone: cleanPhone,
        expiresInSeconds: 600,
        providerStatus: result.status
      })
    } catch (err) {
      console.error('[WHATSAPP OTP] Error sending phone update OTP:', err)
      res.status(500).json({ success: false, error: err.message || 'Failed to dispatch WhatsApp OTP' })
    }
  })

  // 8c. Verify WhatsApp OTP & Update Contact Number in Database
  router.post('/verify-phone-update-otp', async (req, res) => {
    try {
      const { phone, otp, userId } = req.body || {}
      const cleanPhone = String(phone || '').replace(/\D/g, '')
      const cleanOtp = String(otp || '').trim()

      if (!cleanPhone || cleanPhone.length !== 10) {
        return res.status(400).json({ success: false, error: 'Valid 10-digit phone number is required' })
      }

      if (!cleanOtp || cleanOtp.length !== 6) {
        return res.status(400).json({ success: false, error: 'Please enter the 6-digit WhatsApp OTP verification code' })
      }

      // 1. Verify OTP cryptographic hash
      const verification = verifyWhatsAppOTP({ phone: cleanPhone, otp: cleanOtp })
      if (!verification.success) {
        return res.status(400).json({ success: false, error: verification.error || 'Invalid or expired WhatsApp OTP' })
      }

      // 2. If valid and userId is provided, update database
      if (userId) {
        const { error: dbError } = await supabase
          .from('users')
          .update({ phone: cleanPhone, updated_at: new Date().toISOString() })
          .eq('id', userId)

        if (dbError) {
          console.error('[WHATSAPP OTP] Database update error:', dbError)
          throw new Error('Failed to update phone number in database: ' + dbError.message)
        }
      }

      console.log(`[WHATSAPP OTP] Phone number successfully verified and updated: +91 ${cleanPhone} for user ${userId}`)

      res.json({
        success: true,
        verified: true,
        phone: cleanPhone,
        message: 'Contact number verified and updated successfully via WhatsApp OTP!'
      })
    } catch (err) {
      console.error('[WHATSAPP OTP] Error verifying phone update OTP:', err)
      res.status(500).json({ success: false, error: err.message || 'Verification failed' })
    }
  })

  // 9. Meta Webhook Verification (GET)
  router.get('/webhook', (req, res) => {
    const mode = req.query['hub.mode']
    const token = req.query['hub.verify_token']
    const challenge = req.query['hub.challenge']

    const settings = req.app.get('whatsappSettings') || {}
    const expectedToken = settings.webhook_verify_token || 'ashirwad_pepsico_verify_token_2026'

    if (mode === 'subscribe' && token === expectedToken) {
      console.log('[WHATSAPP WEBHOOK] Verified successfully with Meta.')
      res.status(200).send(challenge)
    } else {
      res.sendStatus(403)
    }
  })

  // 10. Meta Webhook Incoming Events (POST)
  router.post('/webhook', (req, res) => {
    try {
      const body = req.body
      if (body.object) {
        if (body.entry && body.entry[0]?.changes && body.entry[0].changes[0]?.value?.statuses) {
          const statusObj = body.entry[0].changes[0].value.statuses[0]
          console.log(`[WHATSAPP WEBHOOK] Status update for message ${statusObj.id}: ${statusObj.status}`)
        }
        res.status(200).send('EVENT_RECEIVED')
      } else {
        res.sendStatus(404)
      }
    } catch (err) {
      console.error('[WHATSAPP WEBHOOK] Error processing event:', err.message)
      res.status(500).send(err.message)
    }
  })

  return router
}
