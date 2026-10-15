import fs from 'fs/promises'
import syncFs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import Handlebars from 'handlebars'
import nodemailer from 'nodemailer'
import { getBrandingSettings } from '../routes/settings.js'

export async function getEmailBrandingContext(extraContext = {}) {
  let branding = {
    distributorTitle: 'Distributor',
    distributorUpper: 'DISTRIBUTOR',
    authorizedTitle: 'Authorized Distributor',
    companyName: 'Ashirwad Enterprises',
    supportEmail: process.env.Email_User || 'ashirwadenterprisesbihar@gmail.com',
    supportPhone: '+91 6204938006'
  }
  try {
    const loaded = await getBrandingSettings()
    if (loaded) {
      const title = loaded.distributorTitle || loaded.distributor_title || 'Distributor'
      branding = {
        distributorTitle: title,
        distributorUpper: title.toUpperCase(),
        authorizedTitle: loaded.authorizedTitle || `Authorized ${title}`,
        companyName: loaded.ownerDetails?.name || loaded.company_name || 'Ashirwad Enterprises',
        supportEmail: loaded.ownerDetails?.email || loaded.email || process.env.Email_User || 'ashirwadenterprisesbihar@gmail.com',
        supportPhone: loaded.ownerDetails?.phone || loaded.phone || '+91 6204938006'
      }
    }
  } catch (_) {}

  return {
    ...branding,
    ...extraContext,
    supportEmail: extraContext.supportEmail || branding.supportEmail,
    supportPhone: extraContext.supportPhone || branding.supportPhone
  }
}

const templates = {}

async function loadTemplates() {
  try {
    const welcomeRaw = await fs.readFile(new URL('../email-templates/welcome.html', import.meta.url), 'utf8')
    templates.welcome = Handlebars.compile(welcomeRaw)
  } catch (e) {
    console.warn('Failed to load welcome template:', e?.message || e)
    templates.welcome = (ctx) => `<p>Welcome ${ctx.userName}</p>`
  }

  try {
    const resetRaw = await fs.readFile(new URL('../email-templates/delivery-reset-password.html', import.meta.url), 'utf8')
    templates.deliveryResetPassword = Handlebars.compile(resetRaw)
  } catch (e) {
    console.warn('Failed to load delivery reset password template:', e?.message || e)
    templates.deliveryResetPassword = (ctx) => `<p>Reset your password: <a href="${ctx.resetLink}">${ctx.resetLink}</a></p>`
  }

  try {
    const approvalRaw = await fs.readFile(new URL('../email-templates/approval.html', import.meta.url), 'utf8')
    templates.approval = Handlebars.compile(approvalRaw)
  } catch (e) {
    console.warn('Failed to load approval template:', e?.message || e)
    templates.approval = (ctx) => `<p>Your account ${ctx.userEmail} is approved</p>`
  }

  try {
    const partnerUpdateRaw = await fs.readFile(new URL('../email-templates/partner-update.html', import.meta.url), 'utf8')
    templates.partnerUpdate = Handlebars.compile(partnerUpdateRaw)
  } catch (e) {
    templates.partnerUpdate = (ctx) => `
      <p>Hello ${ctx.name || 'Partner'},</p>
      <p>Your delivery partner profile has been updated with the following details:</p>
      <ul>
        <li><strong>Name:</strong> ${ctx.name || '—'}</li>
        <li><strong>Email:</strong> ${ctx.email || '—'}</li>
        <li><strong>Mobile:</strong> ${ctx.mobile || '—'}</li>
        <li><strong>Assigned area:</strong> ${ctx.assigned_area || '—'}</li>
        <li><strong>Status:</strong> ${ctx.status || '—'}</li>
      </ul>
      <p>If you did not request these changes, please contact support.</p>
    `
  }

  try {
    const otpRaw = await fs.readFile(new URL('../email-templates/otp.html', import.meta.url), 'utf8')
    templates.otp = Handlebars.compile(otpRaw)
  } catch (e) {
    console.warn('Failed to load otp template:', e?.message || e)
    templates.otp = (ctx) => `<p>Your OTP is ${ctx.otp}</p>`
  }

  try {
    const orderConfirmRaw = await fs.readFile(new URL('../email-templates/order-confirmation.html', import.meta.url), 'utf8')
    templates.orderConfirmation = Handlebars.compile(orderConfirmRaw)
  } catch (e) {
    console.warn('Failed to load order confirmation template:', e?.message || e)
    templates.orderConfirmation = (ctx) => `<p>Your order ${ctx.orderId} has been placed</p>`
  }

  try {
    const orderRejectionRaw = await fs.readFile(new URL('../email-templates/order-rejection.html', import.meta.url), 'utf8')
    templates.orderRejection = Handlebars.compile(orderRejectionRaw)
  } catch (e) {
    console.warn('Failed to load order rejection template:', e?.message || e)
    templates.orderRejection = (ctx) => `<p>Your order ${ctx.orderId} has been cancelled</p>`
  }

  try {
    const deliveryOtpRaw = await fs.readFile(new URL('../email-templates/delivery-otp.html', import.meta.url), 'utf8')
    templates.deliveryOtp = Handlebars.compile(deliveryOtpRaw)
  } catch (e) {
    console.warn('Failed to load delivery OTP template:', e?.message || e)
    templates.deliveryOtp = (ctx) => `<p>Your delivery confirmation code is ${ctx.otp}</p>`
  }

  try {
    const earlyDeliveryRaw = await fs.readFile(new URL('../email-templates/early-delivery.html', import.meta.url), 'utf8')
    templates.earlyDelivery = Handlebars.compile(earlyDeliveryRaw)
  } catch (e) {
    console.warn('Failed to load early delivery template:', e?.message || e)
    templates.earlyDelivery = (ctx) => `<p>Your order ${ctx.orderReference} was delivered early.</p>`
  }

  try {
    const deliveredRaw = await fs.readFile(new URL('../email-templates/delivered.html', import.meta.url), 'utf8')
    templates.delivered = Handlebars.compile(deliveredRaw)
  } catch (e) {
    console.warn('Failed to load delivered template:', e?.message || e)
    templates.delivered = (ctx) => `<p>Your order ${ctx.orderReference} has been delivered.</p>`
  }

  try {
    const walletTopupRaw = await fs.readFile(new URL('../email-templates/wallet-topup.html', import.meta.url), 'utf8')
    templates.walletTopup = Handlebars.compile(walletTopupRaw)
  } catch (e) {
    console.warn('Failed to load wallet-topup template:', e?.message || e)
    templates.walletTopup = (ctx) => `<p>Your wallet has been topped up with ₹${ctx.amountFormatted}. Transaction ID: ${ctx.paymentId}</p>`
  }

  try {
    const paymentRefundRaw = await fs.readFile(new URL('../email-templates/payment-refund.html', import.meta.url), 'utf8')
    templates.paymentRefund = Handlebars.compile(paymentRefundRaw)
  } catch (e) {
    console.warn('Failed to load payment-refund template:', e?.message || e)
    templates.paymentRefund = (ctx) => `<p>Hello ${ctx.customerName}, your payment of ₹${ctx.amountFormatted} (ID: ${ctx.paymentId}) could not be used to create an order due to ${ctx.failureReason}. A refund of ₹${ctx.amountFormatted} has been initiated (Refund ID: ${ctx.refundId}).</p>`
  }

  try {
    const deactRaw = await fs.readFile(new URL('../email-templates/account-deactivation.html', import.meta.url), 'utf8')
    templates.accountDeactivation = Handlebars.compile(deactRaw)
  } catch (e) {
    console.warn('Failed to load account-deactivation template:', e?.message || e)
    templates.accountDeactivation = (ctx) => `<p>Hello ${ctx.userName}, your account (${ctx.userEmail}) has been deactivated on ${ctx.deactivationDate}. You can reactivate by logging in again at ${ctx.loginUrl}.</p>`
  }

  try {
    const secondaryRaw = await fs.readFile(new URL('../email-templates/secondary-email-linked.html', import.meta.url), 'utf8')
    templates.secondaryEmailLinked = Handlebars.compile(secondaryRaw)
  } catch (e) {
    console.warn('Failed to load secondary-email-linked template:', e?.message || e)
    templates.secondaryEmailLinked = (ctx) => `<p>Hello ${ctx.userName}, a secondary email (${ctx.secondaryEmail}) was linked to your account.</p>`
  }

  try {
    const approvalReqRaw = await fs.readFile(new URL('../email-templates/secondary-email-approval-request.html', import.meta.url), 'utf8')
    templates.secondaryEmailApprovalRequest = Handlebars.compile(approvalReqRaw)
  } catch (e) {
    console.warn('Failed to load secondary-email-approval-request template:', e?.message || e)
    templates.secondaryEmailApprovalRequest = (ctx) => `<p>Hello ${ctx.userName}, please approve secondary email (${ctx.secondaryEmail}) connection: <a href="${ctx.approveUrl}">Approve</a></p>`
  }
}

await loadTemplates()

let transporter = null

export function ensureTransporter() {
  if (transporter) return transporter
  const user = process.env.Email_User
  const pass = process.env.Email_Pass
  if (user && pass) {
    try {
      transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass }
      })
    } catch (e) {
      console.warn('Failed to create mail transporter:', e?.message || e)
      transporter = null
    }
  }
  return transporter
}

ensureTransporter()

export async function sendOtpEmail(to, otp) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping OTP send')
    return false
  }
  const ctx = await getEmailBrandingContext({ otp })
  const html = templates.otp(ctx)
  await t.sendMail({
    from: `"${ctx.companyName}" <${process.env.Email_User}>`,
    to,
    subject: `🔐 Email Verification Required - ${ctx.companyName}`,
    html
  })
  return true
}

export async function sendWelcomeEmail(to, userName) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping welcome email')
    return false
  }
  const ctx = await getEmailBrandingContext({ userName })
  const html = templates.welcome(ctx)
  await t.sendMail({
    from: `"${ctx.companyName}" <${process.env.Email_User}>`,
    to,
    subject: `🎉 Account Created — ${ctx.companyName}`,
    html
  })
  return true
}

export async function sendApprovalEmail(to, userName, userEmail) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping approval email')
    return false
  }
  const ctx = await getEmailBrandingContext({ userName, userEmail })
  const html = templates.approval(ctx)
  await t.sendMail({
    from: `"${ctx.companyName}" <${process.env.Email_User}>`,
    to,
    subject: '✅ Account Approved — You can place orders now',
    html
  })
  return true
}

export async function resolveUserDeliveryEmails(to, purpose = 'general') {
  if (!to) return []
  const primaryEmails = Array.isArray(to) ? to : String(to).split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  const allRecipients = new Set(primaryEmails)

  try {
    const isVercel = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production'
    const dataDir = isVercel ? path.join('/tmp', 'data') : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data')
    const settingsFile = path.join(dataDir, 'user_settings.json')

    if (syncFs.existsSync(settingsFile)) {
      const raw = syncFs.readFileSync(settingsFile, 'utf8')
      const allSettings = JSON.parse(raw || '{}')

      for (const primary of primaryEmails) {
        for (const [userId, userEntry] of Object.entries(allSettings)) {
          const entryEmail = String(userEntry.email || '').trim().toLowerCase()
          if (entryEmail === primary || userId === primary) {
            const conn = userEntry.connectedAccounts || {}
            const secList = Array.isArray(conn.secondaryEmails) ? conn.secondaryEmails : []

            // Include ONLY approved and verified secondary emails
            const approvedSecs = secList.filter(item => {
              if (typeof item === 'string') return true
              return item && item.verified && !item.pendingApproval
            }).map(item => (typeof item === 'string' ? item : item.email).trim().toLowerCase())

            if (approvedSecs.length > 0) {
              if (purpose === 'order_receipt' || purpose === 'invoice' || purpose === 'general') {
                if (conn.sendDuplicateReceipts !== false) {
                  approvedSecs.forEach(m => allRecipients.add(m))
                }
              } else if (purpose === 'dispatch_alert' || purpose === 'delivery_otp') {
                if (conn.sendDispatchAlerts !== false) {
                  approvedSecs.forEach(m => allRecipients.add(m))
                }
              } else if (purpose === 'recovery') {
                if (conn.allowRecovery === true) {
                  approvedSecs.forEach(m => allRecipients.add(m))
                }
              } else {
                approvedSecs.forEach(m => allRecipients.add(m))
              }
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('[Resolve Delivery Emails] Warning:', err?.message || err)
  }

  return Array.from(allRecipients)
}

export async function sendOrderConfirmationEmail(to, orderData) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping order confirmation email')
    return false
  }
  const recipients = await resolveUserDeliveryEmails(to, 'order_receipt')
  const ctx = await getEmailBrandingContext(orderData)
  const html = templates.orderConfirmation(ctx)
  await t.sendMail({
    from: `"${ctx.companyName}" <${process.env.Email_User}>`,
    to: recipients,
    subject: `🎉 Order Confirmed - ${orderData.orderId.slice(0, 8).toUpperCase()}`,
    html
  })
  return true
}

export async function sendOrderRejectionEmail(to, rejectionData) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping order rejection email')
    return false
  }
  const recipients = await resolveUserDeliveryEmails(to, 'order_receipt')
  const ctx = await getEmailBrandingContext(rejectionData)
  const html = templates.orderRejection(ctx)
  const orderRef = rejectionData.orderId || 'ORDER'
  const reasonText = rejectionData.rejectionReason ? ` [Reason: ${rejectionData.rejectionReason}]` : ''
  await t.sendMail({
    from: `"${ctx.companyName}" <${process.env.Email_User}>`,
    to: recipients,
    subject: `🛑 Order Cancelled - #${orderRef}${reasonText} | ${ctx.companyName}`,
    html
  })
  return true
}

export function isMailerConfigured() {
  return !!ensureTransporter()
}

export async function sendDeliveryOtpEmail(to, context = {}) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping delivery OTP email')
    return false
  }

  const recipients = await resolveUserDeliveryEmails(to, 'delivery_otp')
  const resolvedOrderRef = context.orderReference
    || (context.orderId ? context.orderId.toString().slice(0, 8).toUpperCase() : 'ORDER')

  const ctx = await getEmailBrandingContext({
    otp: context.otp || '000000',
    orderReference: resolvedOrderRef,
    partnerName: context.partnerName || `${context.distributorTitle || 'PepsiCo'} Delivery Partner`,
    customerName: context.customerName || 'Valued Customer',
    expiresAt: context.expiresAt || '5 minutes',
    ...context
  })

  const htmlRenderer = templates.deliveryOtp || ((p) => `<p>Your delivery confirmation code is ${p.otp}</p>`)
  const html = htmlRenderer(ctx)

  await t.sendMail({
    from: `"${ctx.companyName}" <${process.env.Email_User}>`,
    to: recipients,
    subject: `Delivery Confirmation Code - ${resolvedOrderRef}`,
    html
  })

  return true
}

export async function sendPartnerUpdateEmail(to, context = {}) {
  const t = ensureTransporter()
  if (!t) {
    console.error('❌ Email transporter NOT configured! Email NOT sent to', to)
    return false
  }

  const ctx = await getEmailBrandingContext({
    name: context.name,
    email: context.email,
    mobile: context.mobile,
    assigned_area: context.assigned_area,
    status: context.status,
    changes: context.changes || {},
    ...context
  })

  const htmlRenderer = templates.partnerUpdate || ((p) => `<p>Your account was updated.</p>`)
  const html = htmlRenderer(ctx)

  try {
    await t.sendMail({
      from: `"${ctx.companyName}" <${process.env.Email_User}>`,
      to,
      subject: 'Your Delivery Partner Profile Was Updated',
      html
    })
    return true
  } catch (err) {
    console.error('❌ [PARTNER UPDATE EMAIL] Failed to send:', err?.message || err)
    throw err
  }
}

export async function sendDeliveryResetPasswordEmail(to, resetLink) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping delivery reset password email')
    return false
  }
  const ctx = await getEmailBrandingContext({ resetLink })
  let html
  if (templates.deliveryResetPassword) {
    html = templates.deliveryResetPassword(ctx)
  } else {
    html = `<p>Reset your password: <a href="${resetLink}">${resetLink}</a></p>`
  }
  await t.sendMail({
    from: `"${ctx.companyName}" <${process.env.Email_User}>`,
    to,
    subject: 'Reset Your Delivery Partner Password',
    html
  })
  return true
}

export async function sendOrderDeliveredEmail(to, context = {}, billPdf = null) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('⚠️ Email transporter not configured; skipping delivered email')
    return false
  }
  
  const recipients = await resolveUserDeliveryEmails(to, 'dispatch_alert')
  const resolvedOrderRef = context.orderReference || 'ORDER'
  const ctx = await getEmailBrandingContext({
    orderReference: resolvedOrderRef,
    customerName: context.customerName || 'Valued Customer',
    deliveryAddress: context.deliveryAddress || 'your address',
    ...context
  })

  const htmlRenderer = templates.delivered || ((p) => `<p>Your order ${p.orderReference} has been delivered.</p>`)
  const html = htmlRenderer(ctx)
  
  const mailOptions = {
    from: `"${ctx.companyName}" <${process.env.Email_User}>`,
    to: recipients,
    subject: `Order Delivered Successfully - ${resolvedOrderRef}`,
    html
  }
  
  if (billPdf) {
    mailOptions.attachments = [
      {
        filename: `invoice-${resolvedOrderRef}.pdf`,
        content: billPdf,
        contentType: 'application/pdf'
      }
    ]
  }
  
  try {
    await t.sendMail(mailOptions)
    return true
  } catch (err) {
    console.error('❌ Failed to send delivery email:', err?.message || err)
    throw err
  }
}

export async function sendEarlyDeliveryEmail(to, context = {}) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('⚠️ Email transporter not configured; skipping early delivery email')
    return false
  }
  
  const resolvedOrderRef = context.orderReference || 'ORDER'
  const ctx = await getEmailBrandingContext({
    orderReference: resolvedOrderRef,
    customerName: context.customerName || 'Valued Customer',
    expectedBy: context.expectedBy || 'Scheduled date',
    deliveredAt: context.deliveredAt || 'Delivered',
    ...context
  })

  const htmlRenderer = templates.earlyDelivery || ((p) => `<p>Your order ${p.orderReference} was delivered early.</p>`)
  const html = htmlRenderer(ctx)
  
  try {
    await t.sendMail({
      from: `"${ctx.companyName}" <${process.env.Email_User}>`,
      to,
      subject: `Delivered Ahead of Schedule - ${resolvedOrderRef}`,
      html
    })
    return true
  } catch (err) {
    console.error('❌ Failed to send early delivery email:', err?.message || err)
    throw err
  }
}

export async function sendProductLaunchNotificationEmail(to, userName, product) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping launch notification email')
    return false
  }

  const ctx = await getEmailBrandingContext({ userName })
  const appUrl = process.env.CLIENT_URL || 'http://localhost:5173'
  const imgHtml = product.image_url 
    ? `<div style="text-align: center; margin: 20px 0;">
         <img src="${product.image_url}" alt="${product.name}" style="max-width: 200px; max-height: 200px; object-fit: contain; border-radius: 12px; border: 1px solid #ebd2aa; padding: 10px;" />
       </div>`
    : ''

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #ebd2aa; border-radius: 24px; background-color: #fff; box-shadow: 0 4px 12px rgba(0,0,0,0.03);">
      <div style="text-align: center; margin-bottom: 24px;">
        <span style="font-size: 40px;">🚀</span>
        <h2 style="color: #0f172a; font-weight: 900; margin: 10px 0 0 0; font-size: 24px; letter-spacing: -0.02em;">New Launch Available!</h2>
      </div>
      
      <p style="font-size: 15px; color: #475569; line-height: 1.6; margin: 0 0 16px 0;">
        Hello <strong>${userName}</strong>,
      </p>
      
      <p style="font-size: 15px; color: #475569; line-height: 1.6; margin: 0 0 20px 0;">
        You asked us to notify you when <strong>${product.name}</strong> becomes available. We are thrilled to tell you that it is now officially launched and open for orders!
      </p>

      ${imgHtml}

      <div style="background-color: #fdfbf7; border: 1px solid #ebd2aa; border-radius: 16px; padding: 18px; margin-bottom: 24px;">
        <h3 style="color: #d66022; font-size: 13px; font-weight: 800; text-transform: uppercase; margin: 0 0 12px 0; letter-spacing: 0.5px;">Product Details</h3>
        <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
          <tr style="border-bottom: 1px solid #f5ebd6;">
            <td style="padding: 8px 0; color: #64748b;">Product Name</td>
            <td style="padding: 8px 0; font-weight: 700; color: #0f172a; text-align: right;">${product.name}</td>
          </tr>
          <tr style="border-bottom: 1px solid #f5ebd6;">
            <td style="padding: 8px 0; color: #64748b;">B2B Price</td>
            <td style="padding: 8px 0; font-weight: 700; color: #0f172a; text-align: right;">₹${product.price} / unit</td>
          </tr>
          ${product.mrp ? `
          <tr style="border-bottom: 1px solid #f5ebd6;">
            <td style="padding: 8px 0; color: #64748b;">MRP</td>
            <td style="padding: 8px 0; font-weight: 700; color: #0f172a; text-align: right;">₹${product.mrp}</td>
          </tr>
          ` : ''}
          <tr>
            <td style="padding: 8px 0; color: #64748b;">Category</td>
            <td style="padding: 8px 0; font-weight: 700; color: #0f172a; text-align: right; text-transform: capitalize;">${product.category || 'Beverages'}</td>
          </tr>
        </table>
      </div>

      <div style="text-align: center; margin: 30px 0 10px 0;">
        <a href="${appUrl}/dashboard" style="display: inline-block; padding: 14px 32px; border-radius: 12px; background: linear-gradient(135deg, #f7a938 0%, #f0641c 100%); color: #ffffff; text-decoration: none; font-weight: 800; font-size: 15px; box-shadow: 0 4px 14px rgba(240, 100, 28, 0.25);">
          🛒 Order Now
        </a>
      </div>

      <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
      
      <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0; line-height: 1.5;">
        You are receiving this B2B alert because you registered for a launch notification at ${ctx.companyName} B2B Portal.<br/>
        &copy; ${new Date().getFullYear()} ${ctx.companyName}. All rights reserved.
      </p>
    </div>
  `

  try {
    await t.sendMail({
      from: `"${ctx.companyName}" <${process.env.Email_User}>`,
      to,
      subject: `🚀 Now Available: ${product.name}!`,
      html
    })
    return true
  } catch (err) {
    console.error(`❌ Failed to send launch email to ${to}:`, err.message)
    return false
  }
}

export async function sendWalletTopupEmail(to, { userName, amountFormatted, paymentId, orderId, newBalance, transactionDate, supportEmail }) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping wallet top-up email')
    return false
  }

  const recipients = await resolveUserDeliveryEmails(to, 'order_receipt')
  const ctx = await getEmailBrandingContext({
    userName: userName || 'Valued Customer',
    amountFormatted: amountFormatted || '0.00',
    paymentId: paymentId || '—',
    orderId: orderId || '—',
    newBalance: newBalance || '0.00',
    transactionDate: transactionDate || new Date().toLocaleString('en-IN'),
    supportEmail
  })

  const html = templates.walletTopup
    ? templates.walletTopup(ctx)
    : `<p>Hello ${ctx.userName}, ₹${ctx.amountFormatted} has been added to your wallet. Transaction ID: ${ctx.paymentId}. New Balance: ₹${ctx.newBalance}</p>`

  try {
    await t.sendMail({
      from: `"${ctx.companyName}" <${process.env.Email_User}>`,
      to: recipients,
      subject: `✅ Wallet Top-Up Successful — ₹${ctx.amountFormatted} Added | ${ctx.companyName}`,
      html
    })
    return true
  } catch (err) {
    console.error(`❌ Failed to send wallet top-up email to ${to}:`, err.message)
    return false
  }
}

export async function sendPaymentRefundEmail(to, {
  customerName, customerEmail, amountFormatted, paymentId, razorpayOrderId,
  transactionDate, failureReason, refundId, refundStatus, refundRecordId, supportEmail
}) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping payment refund email')
    return false
  }

  const recipients = await resolveUserDeliveryEmails(to, 'order_receipt')
  const ctx = await getEmailBrandingContext({
    customerName: customerName || 'Valued Customer',
    customerEmail: customerEmail || '—',
    amountFormatted: amountFormatted || '0.00',
    paymentId: paymentId || '—',
    razorpayOrderId: razorpayOrderId || '—',
    transactionDate: transactionDate || new Date().toLocaleString('en-IN'),
    failureReason: failureReason || 'INSUFFICIENT_STOCK',
    refundId: refundId || '—',
    refundStatus: refundStatus || 'Initiated',
    refundRecordId: refundRecordId || '—',
    supportEmail
  })

  const html = templates.paymentRefund
    ? templates.paymentRefund(ctx)
    : `<p>Hello ${ctx.customerName}, your payment of ₹${ctx.amountFormatted} (ID: ${ctx.paymentId}) could not be used to create an order due to ${ctx.failureReason}. A refund of ₹${ctx.amountFormatted} has been initiated (Refund ID: ${ctx.refundId}).</p>`

  try {
    await t.sendMail({
      from: `"${ctx.companyName}" <${process.env.Email_User}>`,
      to: recipients,
      subject: `⚠️ Payment Received — Refund Initiated | ₹${ctx.amountFormatted} | ${ctx.paymentId}`,
      html
    })
    return true
  } catch (err) {
    console.error(`❌ Failed to send payment refund email to ${to}:`, err.message)
    return false
  }
}

export async function sendOrderCancellationEmail(to, context = {}) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping order cancellation email')
    return false
  }

  const recipients = await resolveUserDeliveryEmails(to, 'order_receipt')
  const {
    orderId,
    customerName,
    amountFormatted,
    cancellationRef,
    paymentMethod,
    refundStatus,
    newBalance,
    reasonText,
    cancelledAt
  } = context

  const resolvedOrderId = orderId || 'ORDER'
  const resolvedCustomer = customerName || 'B2B Retailer'
  const resolvedAmount = amountFormatted || '0.00'
  const resolvedRef = cancellationRef || `CAN-${Math.floor(100000 + Math.random() * 900000)}`
  const resolvedPayment = paymentMethod || 'Prepaid (Online/Wallet)'
  const resolvedRefund = refundStatus || `₹${resolvedAmount} credited to B2B Wallet`
  const resolvedReason = reasonText || 'Requested by User, Cancelled by AI Chat Assistant'

  const ctx = await getEmailBrandingContext({
    userName: resolvedCustomer,
    orderId: resolvedOrderId,
    orderDate: cancelledAt || new Date().toLocaleDateString('en-IN'),
    totalAmount: resolvedAmount,
    rejectionReason: resolvedReason,
    cancelledByBadge: '🤖 Requested by User & Cancelled by AI Chat Assistant',
    dashboardUrl: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/dashboard`,
    ...context
  })

  const html = templates.orderRejection ? templates.orderRejection(ctx) : `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #ebd2aa; border-radius: 24px; background-color: #fff; box-shadow: 0 4px 12px rgba(0,0,0,0.03);">
      <div style="text-align: center; margin-bottom: 24px;">
        <span style="font-size: 44px;">🛑</span>
        <h2 style="color: #991b1b; font-weight: 900; margin: 10px 0 0 0; font-size: 24px; letter-spacing: -0.02em;">Order Cancellation Confirmed</h2>
        <span style="display: inline-block; padding: 4px 12px; margin-top: 8px; border-radius: 20px; background-color: #fee2e2; color: #991b1b; font-size: 12px; font-weight: 800; border: 1px solid #fca5a5;">
          🤖 Requested by User &amp; Cancelled by AI Chat Assistant
        </span>
      </div>
      
      <p style="font-size: 15px; color: #475569; line-height: 1.6; margin: 0 0 16px 0;">
        Hello <strong>${resolvedCustomer}</strong>,
      </p>
      
      <p style="font-size: 15px; color: #475569; line-height: 1.6; margin: 0 0 20px 0;">
        Your order cancellation request for Order <strong>#${resolvedOrderId}</strong> has been received and cancelled automatically by our AI Chat Assistant.
      </p>

      <div style="background-color: #fff7ed; border: 1px solid #ffedd5; border-radius: 16px; padding: 18px; margin-bottom: 24px;">
        <h3 style="color: #c2410c; font-size: 13px; font-weight: 800; text-transform: uppercase; margin: 0 0 12px 0; letter-spacing: 0.5px;">Cancellation Receipt Details</h3>
        <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
          <tr style="border-bottom: 1px solid #ffedd5;">
            <td style="padding: 8px 0; color: #64748b;">Order Reference</td>
            <td style="padding: 8px 0; font-weight: 700; color: #0f172a; text-align: right;">${resolvedOrderId}</td>
          </tr>
          <tr style="border-bottom: 1px solid #ffedd5;">
            <td style="padding: 8px 0; color: #64748b;">Cancellation Reference</td>
            <td style="padding: 8px 0; font-weight: 700; color: #c2410c; text-align: right;">${resolvedRef}</td>
          </tr>
          <tr style="border-bottom: 1px solid #ffedd5;">
            <td style="padding: 8px 0; color: #64748b;">Order Total Amount</td>
            <td style="padding: 8px 0; font-weight: 700; color: #0f172a; text-align: right;">₹${resolvedAmount}</td>
          </tr>
          <tr style="border-bottom: 1px solid #ffedd5;">
            <td style="padding: 8px 0; color: #64748b;">Payment Method</td>
            <td style="padding: 8px 0; font-weight: 700; color: #0f172a; text-align: right;">${resolvedPayment}</td>
          </tr>
          <tr style="border-bottom: 1px solid #ffedd5;">
            <td style="padding: 8px 0; color: #64748b;">Refund Settlement</td>
            <td style="padding: 8px 0; font-weight: 700; color: #059669; text-align: right;">${resolvedRefund}</td>
          </tr>
          ${newBalance ? `
          <tr style="border-bottom: 1px solid #ffedd5;">
            <td style="padding: 8px 0; color: #64748b;">Updated Wallet Balance</td>
            <td style="padding: 8px 0; font-weight: 800; color: #047857; text-align: right;">₹${newBalance}</td>
          </tr>
          ` : ''}
          <tr>
            <td style="padding: 8px 0; color: #64748b;">Cancellation Reason</td>
            <td style="padding: 8px 0; font-weight: 700; color: #991b1b; text-align: right;">${resolvedReason}</td>
          </tr>
        </table>
      </div>

      <div style="background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 14px; margin-bottom: 20px; font-size: 13px; color: #475569;">
        📌 <strong>Admin Portal Notification:</strong> Warehouse dispatch queue updated. Shipment halted successfully. Marked as <em>"${resolvedReason}"</em> in the Central Management Portal.
      </div>

      <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
      
      <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0; line-height: 1.5;">
        ${ctx.companyName} B2B Logistics Division.<br/>
        &copy; ${new Date().getFullYear()} ${ctx.companyName}. All rights reserved.
      </p>
    </div>
  `

  try {
    await t.sendMail({
      from: `"${ctx.companyName}" <${process.env.Email_User}>`,
      to: recipients,
      subject: `🛑 Order Cancelled & Refunded — #${resolvedOrderId} | ${ctx.companyName}`,
      html
    })
    return true
  } catch (err) {
    console.error(`❌ Failed to send cancellation email to ${to}:`, err.message)
    return false
  }
}

export async function sendAccountDeactivationEmail(to, context = {}) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping account deactivation email')
    return false
  }

  const {
    userName,
    userEmail,
    deactivationDate,
    requestId,
    deviceInfo,
    loginUrl,
    supportEmail,
    supportPhone
  } = context

  const resolvedEmail = to || userEmail
  if (!resolvedEmail) {
    console.warn('No destination email provided for deactivation email')
    return false
  }

  const resolvedName = userName || (resolvedEmail ? resolvedEmail.split('@')[0] : 'Distributor Partner')
  const resolvedDate = deactivationDate || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' })
  const resolvedReqId = requestId || `DEACT-${Math.floor(100000 + Math.random() * 900000)}`
  const resolvedLogin = loginUrl || `${process.env.FRONTEND_URL || 'http://localhost:5173'}/login`

  const ctx = await getEmailBrandingContext({
    userName: resolvedName,
    userEmail: resolvedEmail,
    deactivationDate: resolvedDate,
    requestId: resolvedReqId,
    deviceInfo: deviceInfo || 'Web Browser Session',
    loginUrl: resolvedLogin,
    currentYear: new Date().getFullYear(),
    supportEmail,
    supportPhone,
    ...context
  })

  const html = templates.accountDeactivation
    ? templates.accountDeactivation(ctx)
    : `<p>Hello ${ctx.userName}, your account (${ctx.userEmail}) has been deactivated on ${ctx.deactivationDate}. You can reactivate by logging in at ${ctx.loginUrl}.</p>`

  try {
    await t.sendMail({
      from: `"${ctx.companyName}" <${process.env.Email_User}>`,
      to: resolvedEmail,
      subject: `🔒 Account Access Deactivated — ${ctx.companyName}`,
      html
    })
    console.log(`✅ Account deactivation confirmation email successfully sent to ${resolvedEmail}`)
    return true
  } catch (err) {
    console.error(`❌ Failed to send account deactivation email to ${resolvedEmail}:`, err.message)
    return false
  }
}

export function normalizeDisplayIp(ip) {
  if (!ip) return '127.0.0.1 (Local Portal Session)'
  let cleaned = String(ip).trim()
  if (cleaned.startsWith('::ffff:')) {
    cleaned = cleaned.replace('::ffff:', '')
  }
  if (cleaned === '::1' || cleaned === '127.0.0.1' || cleaned === 'localhost') {
    return '127.0.0.1 (Local Portal Session)'
  }
  return cleaned
}

export async function sendSecondaryEmailLinkedEmail(to, context = {}) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping secondary email linked notice')
    return false
  }

  const {
    userName,
    primaryEmail,
    secondaryEmail,
    tag,
    connectedAt,
    ipAddress,
    supportEmail,
    supportPhone
  } = context

  const rawRecipients = Array.isArray(to) ? to : [to || primaryEmail].filter(Boolean)
  const recipients = [...new Set(rawRecipients.map(r => String(r).trim().toLowerCase()).filter(Boolean))]

  if (recipients.length === 0) {
    console.warn('No recipient emails provided for secondary email linked notice')
    return false
  }

  const resolvedPrimary = primaryEmail || recipients[0]
  const resolvedName = userName || resolvedPrimary.split('@')[0] || 'Distributor Partner'
  const resolvedDate = connectedAt || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' })

  const ctx = await getEmailBrandingContext({
    userName: resolvedName,
    primaryEmail: resolvedPrimary,
    secondaryEmail: secondaryEmail || 'Secondary Email',
    tag: tag || 'Personal Backup Gmail',
    connectedAt: resolvedDate,
    ipAddress: normalizeDisplayIp(ipAddress),
    supportEmail,
    supportPhone,
    ...context
  })

  const html = templates.secondaryEmailLinked
    ? templates.secondaryEmailLinked(ctx)
    : `<p>Hello ${ctx.userName}, a secondary email (${ctx.secondaryEmail}) was linked to your account.</p>`

  let allSent = true
  for (const targetTo of recipients) {
    try {
      await t.sendMail({
        from: `"${ctx.companyName}" <${process.env.Email_User}>`,
        to: targetTo,
        subject: `🛡️ Secondary Gmail Connected — Security Notice: ${ctx.companyName}`,
        html
      })
      console.log(`✅ Secondary email linked confirmation successfully dispatched to (${targetTo})`)
    } catch (err) {
      console.error(`❌ Failed to send secondary email linked notice to ${targetTo}:`, err.message)
      allSent = false
    }
  }
  return allSent
}

export async function sendSecondaryEmailApprovalRequestEmail(to, context = {}) {
  const t = ensureTransporter()
  if (!t) {
    console.warn('Email transporter not configured; skipping secondary email approval request')
    return false
  }

  const {
    userName,
    primaryEmail,
    secondaryEmail,
    tag,
    requestedAt,
    ipAddress,
    approveUrl,
    rejectUrl,
    supportEmail,
    supportPhone
  } = context

  const resolvedPrimary = to || primaryEmail
  if (!resolvedPrimary) {
    console.warn('No primary email provided for secondary email approval request')
    return false
  }

  const resolvedName = userName || resolvedPrimary.split('@')[0] || 'Distributor Partner'
  const resolvedDate = requestedAt || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' })

  const ctx = await getEmailBrandingContext({
    userName: resolvedName,
    primaryEmail: resolvedPrimary,
    secondaryEmail: secondaryEmail || 'Secondary Email',
    tag: tag || 'Personal Backup Gmail',
    requestedAt: resolvedDate,
    ipAddress: normalizeDisplayIp(ipAddress),
    approveUrl: approveUrl || 'http://localhost:5173/dashboard/settings#connected_accounts',
    rejectUrl: rejectUrl || 'http://localhost:5173/dashboard/settings#connected_accounts',
    supportEmail,
    supportPhone,
    ...context
  })

  const html = templates.secondaryEmailApprovalRequest
    ? templates.secondaryEmailApprovalRequest(ctx)
    : `<p>Hello ${ctx.userName}, please authorize connecting ${ctx.secondaryEmail}: <a href="${ctx.approveUrl}">Approve</a></p>`

  try {
    await t.sendMail({
      from: `"${ctx.companyName}" <${process.env.Email_User}>`,
      to: resolvedPrimary,
      subject: `🔐 Action Required: Approve Connecting ${ctx.secondaryEmail} — ${ctx.companyName}`,
      html
    })
    console.log(`✅ Secondary email approval request dispatched to Primary Email (${resolvedPrimary})`)
    return true
  } catch (err) {
    console.error(`❌ Failed to send secondary email approval request to ${resolvedPrimary}:`, err.message)
    return false
  }
}