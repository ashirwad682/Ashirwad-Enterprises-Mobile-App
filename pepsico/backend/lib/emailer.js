import fs from 'fs/promises'
import syncFs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import dns from 'dns'
import Handlebars from 'handlebars'
import nodemailer from 'nodemailer'
import { getBrandingSettings } from '../routes/settings.js'
import { resolveFrontendBase, resolveServerBase } from './urlResolver.js'

// Force IPv4 first to eliminate EHOSTUNREACH on Node 18+ / macOS
if (dns && dns.setDefaultResultOrder) {
  try {
    dns.setDefaultResultOrder('ipv4first')
  } catch (_) {}
}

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

  try {
    const delOtpRaw = await fs.readFile(new URL('../email-templates/account-deletion-otp.html', import.meta.url), 'utf8')
    templates.accountDeletionOtp = Handlebars.compile(delOtpRaw)
  } catch (e) {
    console.warn('Failed to load account-deletion-otp template:', e?.message || e)
    templates.accountDeletionOtp = (ctx) => `<p>Hello ${ctx.userName}, your Permanent Account Deletion OTP is <strong>${ctx.otp}</strong>. It expires in ${ctx.expiresMinutes || 10} minutes.</p>`
  }

  try {
    const delConfRaw = await fs.readFile(new URL('../email-templates/account-deletion-confirmed.html', import.meta.url), 'utf8')
    templates.accountDeletionConfirmed = Handlebars.compile(delConfRaw)
  } catch (e) {
    console.warn('Failed to load account-deletion-confirmed template:', e?.message || e)
    templates.accountDeletionConfirmed = (ctx) => `<p>Dear ${ctx.userName}, thank you for partnering with Ashirwad Enterprises. Your account (${ctx.userEmail}) has been permanently deleted on ${ctx.deletionDateTime} (${ctx.timeRegion}) from ${ctx.deviceDetails} (IP: ${ctx.ipAddress}, Location: ${ctx.locationDetails}).</p>`
  }
}

await loadTemplates()

let transporter = null

export function ensureTransporter() {
  if (transporter) return transporter
  const user = (process.env.Email_User || 'ashirwadenterprisesbihar@gmail.com').trim()
  const pass = (process.env.Email_Pass || 'glzfgzocywamfwlx').replace(/\s+/g, '')
  if (user && pass) {
    try {
      transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        family: 4, // Explicitly force IPv4 to prevent IPv6 EHOSTUNREACH
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: { user, pass },
        tls: {
          rejectUnauthorized: false
        }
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

export async function sendAdmin2FaOtpEmail(to, otp, { expiresMinutes = 5, ip = '', userAgent = '' } = {}) {
  const t = ensureTransporter()
  const customHtml = `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin 2FA Verification Code</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #fdfbf7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fdfbf7; padding: 30px 10px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" style="max-width: 580px; background: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 35px rgba(180,83,9,0.08); border: 1px solid #ebd2aa;">
            <tr>
              <td style="background: linear-gradient(135deg, #ff671f 0%, #ea580c 50%, #c2410c 100%); padding: 32px 24px; text-align: center;">
                <div style="font-size: 22px; font-weight: 900; color: #ffffff; letter-spacing: 0.5px; text-transform: uppercase;">ASHIRWAD ENTERPRISES</div>
                <div style="font-size: 11px; font-weight: 700; color: #fef08a; letter-spacing: 2px; text-transform: uppercase; margin-top: 4px;">Executive Administration 2FA Gateway</div>
              </td>
            </tr>
            <tr>
              <td style="height: 4px; background: linear-gradient(90deg, #ea580c 0%, #f59e0b 50%, #ea580c 100%);">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding: 32px 28px;">
                <span style="display: inline-block; background: #fff7ed; color: #c2410c; font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 4px 12px; border-radius: 99px; margin-bottom: 12px; border: 1px solid #ffedd5;">🛡️ CONFIDENTIAL ADMIN AUTHENTICATION</span>
                <h1 style="color: #0f172a; margin: 0 0 10px 0; font-size: 20px; font-weight: 800;">Two-Factor Authentication Required</h1>
                <p style="color: #475569; font-size: 14.5px; line-height: 1.6; margin: 0 0 20px 0;">
                  An administrative sign-in was initiated for the <strong>Ashirwad Enterprises</strong> portal. Please enter the one-time verification code below to authorize access to the Admin Dashboard:
                </p>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #faf8f5; border: 2px dashed #ebd2aa; border-radius: 16px; margin: 20px 0;">
                  <tr>
                    <td align="center" style="padding: 24px 16px;">
                      <div style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 8px;">Your Single-Use Admin Code</div>
                      <div style="font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 900; letter-spacing: 10px; color: #ea580c; margin: 4px 0;">${otp}</div>
                      <div style="font-size: 12px; font-weight: 700; color: #b45309; margin-top: 6px;">⏳ Valid for ${expiresMinutes} minutes &bull; Strictly Confidential</div>
                    </td>
                  </tr>
                </table>

                ${ip || userAgent ? `
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #faf8f5; border: 1px solid #ebd2aa; border-radius: 12px; margin-bottom: 20px; font-size: 12px;">
                  ${ip ? `
                  <tr>
                    <td style="padding: 10px 14px; border-bottom: 1px solid #edf2f7; color: #64748b;">Request IP Address:</td>
                    <td style="padding: 10px 14px; border-bottom: 1px solid #edf2f7; font-weight: 700; text-align: right; color: #0f172a; font-family: monospace;">${ip}</td>
                  </tr>
                  ` : ''}
                  ${userAgent ? `
                  <tr>
                    <td style="padding: 10px 14px; color: #64748b;">Origin Browser/Device:</td>
                    <td style="padding: 10px 14px; font-weight: 600; text-align: right; color: #334155; word-break: break-all;">${userAgent}</td>
                  </tr>
                  ` : ''}
                </table>
                ` : ''}

                <div style="background: #fff1f2; border: 1px solid #fecdd3; border-radius: 10px; padding: 12px 14px; margin-bottom: 20px; font-size: 12px; color: #9f1239; line-height: 1.5;">
                  🔒 <strong>Security Warning:</strong> If you did not attempt to sign in to the Admin Dashboard, someone may have obtained your access key. Please change your administrative credentials immediately.
                </div>

                <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; margin: 16px 0 0 0;">
                  Ashirwad Enterprises Central Distribution Hub &bull; Operations &amp; Admin Security Gateway
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #faf8f5; border-top: 1px solid #ebd2aa; padding: 20px; text-align: center; font-size: 11px; color: #94a3b8; line-height: 1.5;">
                Ashirwad Enterprises Central Distribution Hub &bull; Anisabad Bypass Road, Patna, Bihar<br />
                Confidential Administrative Security Dispatch
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;

  if (!t) {
    console.warn('Email transporter not configured; skipping admin 2FA email send');
    return false;
  }

  const senderUser = (process.env.Email_User || 'ashirwadenterprisesbihar@gmail.com').trim();
  const senderPass = (process.env.Email_Pass || 'glzfgzocywamfwlx').replace(/\s+/g, '');

  try {
    await t.sendMail({
      from: `"Ashirwad Admin Security" <${senderUser}>`,
      to,
      subject: `🔐 [Security Alert] Admin 2FA Verification Code: ${otp}`,
      html: customHtml
    });
    console.log(`✅ [ADMIN 2FA EMAIL SUCCESS] Primary dispatch to ${to} completed.`);
    return true;
  } catch (err) {
    console.warn('Failed primary admin 2FA OTP email dispatch (port 465):', err?.message || err);
    // Deployment-resilient fallback: Port 587 STARTTLS for cloud hosts blocking port 465
    if (senderUser && senderPass) {
      try {
        const fallbackTransporter587 = nodemailer.createTransport({
          host: 'smtp.gmail.com',
          port: 587,
          secure: false,
          family: 4,
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
          auth: { user: senderUser, pass: senderPass },
          tls: { rejectUnauthorized: false }
        });
        await fallbackTransporter587.sendMail({
          from: `"Ashirwad Admin Security" <${senderUser}>`,
          to,
          subject: `🔐 [Security Alert] Admin 2FA Verification Code: ${otp}`,
          html: customHtml
        });
        console.log(`✅ [ADMIN 2FA EMAIL FALLBACK SUCCESS] Secondary dispatch to ${to} on port 587 completed.`);
        return true;
      } catch (err587) {
        console.error('Failed secondary admin 2FA OTP email dispatch (port 587):', err587?.message || err587);
      }
    }
    return false;
  }
}

export async function sendManager2FaOtpEmail(to, otp, { managerName = 'Manager', isFirstTime = false, expiresMinutes = 5, ip = '', userAgent = '' } = {}) {
  const t = ensureTransporter()
  const customHtml = `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Manager 2FA Verification Code</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #fdfbf7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fdfbf7; padding: 30px 10px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" style="max-width: 580px; background: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 35px rgba(180,83,9,0.08); border: 1px solid #ebd2aa;">
            <tr>
              <td style="background: linear-gradient(135deg, #ff671f 0%, #ea580c 50%, #c2410c 100%); padding: 32px 24px; text-align: center;">
                <div style="font-size: 22px; font-weight: 900; color: #ffffff; letter-spacing: 0.5px; text-transform: uppercase;">ASHIRWAD ENTERPRISES</div>
                <div style="font-size: 11px; font-weight: 700; color: #fef08a; letter-spacing: 2px; text-transform: uppercase; margin-top: 4px;">Operations Manager 2FA Gateway</div>
              </td>
            </tr>
            <tr>
              <td style="height: 4px; background: linear-gradient(90deg, #ea580c 0%, #f59e0b 50%, #ea580c 100%);">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding: 32px 28px;">
                <span style="display: inline-block; background: #fff7ed; color: #c2410c; font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 4px 12px; border-radius: 99px; margin-bottom: 12px; border: 1px solid #ffedd5;">💼 OPERATIONS MANAGER 2FA</span>
                <h1 style="color: #0f172a; margin: 0 0 10px 0; font-size: 20px; font-weight: 800;">
                  ${isFirstTime ? 'Verify Personal Backup Email' : 'Manager Two-Factor Authentication'}
                </h1>
                <p style="color: #475569; font-size: 14.5px; line-height: 1.6; margin: 0 0 8px 0;">
                  Hello <strong>${managerName}</strong>,
                </p>
                <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
                  ${isFirstTime
                    ? 'You are registering this personal email address to secure your Operations Manager account. Please verify this code to complete registration and access the Manager Dashboard:'
                    : 'A sign-in request was received for your Operations Manager account. Please enter the one-time verification code below to authorize access to the Manager Dashboard:'
                  }
                </p>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #faf8f5; border: 2px dashed #ebd2aa; border-radius: 16px; margin: 20px 0;">
                  <tr>
                    <td align="center" style="padding: 24px 16px;">
                      <div style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 8px;">Your 6-Digit Manager Code</div>
                      <div style="font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 900; letter-spacing: 10px; color: #ea580c; margin: 4px 0;">${otp}</div>
                      <div style="font-size: 12px; font-weight: 700; color: #b45309; margin-top: 6px;">⏳ Valid for ${expiresMinutes} minutes &bull; Strictly Confidential</div>
                    </td>
                  </tr>
                </table>

                ${ip || userAgent ? `
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #faf8f5; border: 1px solid #ebd2aa; border-radius: 12px; margin-bottom: 20px; font-size: 12px;">
                  ${ip ? `
                  <tr>
                    <td style="padding: 10px 14px; border-bottom: 1px solid #edf2f7; color: #64748b;">Sign-in IP:</td>
                    <td style="padding: 10px 14px; border-bottom: 1px solid #edf2f7; font-weight: 700; text-align: right; color: #0f172a; font-family: monospace;">${ip}</td>
                  </tr>
                  ` : ''}
                  ${userAgent ? `
                  <tr>
                    <td style="padding: 10px 14px; color: #64748b;">Sign-in Device:</td>
                    <td style="padding: 10px 14px; font-weight: 600; text-align: right; color: #334155; word-break: break-all;">${userAgent}</td>
                  </tr>
                  ` : ''}
                </table>
                ` : ''}

                <div style="background: #fffbeb; border: 1px solid #fed7aa; border-radius: 10px; padding: 12px 14px; margin-bottom: 20px; font-size: 12px; color: #92400e; line-height: 1.5;">
                  🔒 <strong>Security Notice:</strong> If you did not attempt to sign in to the Manager Dashboard, please contact the administrative team at Ashirwad Enterprises immediately.
                </div>

                <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; margin: 16px 0 0 0;">
                  Ashirwad Enterprises Central Distribution Hub &bull; Operations &amp; Management Security
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #faf8f5; border-top: 1px solid #ebd2aa; padding: 20px; text-align: center; font-size: 11px; color: #94a3b8; line-height: 1.5;">
                Ashirwad Enterprises Central Distribution Hub &bull; Anisabad Bypass Road, Patna, Bihar<br />
                Operations Management Security Dispatch
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;

  if (!t) {
    console.warn('Email transporter not configured; skipping manager 2FA email send');
    return false;
  }

  try {
    await t.sendMail({
      from: `"Ashirwad Manager Security" <${process.env.Email_User || 'ashirwadenterprisesbihar@gmail.com'}>`,
      to,
      subject: `🔐 [Manager 2FA] Verification Code: ${otp} — Ashirwad Enterprises`,
      html: customHtml
    });
    return true;
  } catch (err) {
    console.error('Failed to send manager 2FA OTP email:', err?.message || err);
    return false;
  }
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
  const appUrl = resolveFrontendBase()
  const imgHtml = product.image_url 
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0;">
         <tr>
           <td align="center">
             <img src="${product.image_url}" alt="${product.name}" style="max-width: 220px; max-height: 220px; object-fit: contain; border-radius: 14px; border: 1px solid #e2e8f0; padding: 12px; background: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.04);" />
           </td>
         </tr>
       </table>`
    : ''

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>New Product Launch: ${product.name}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #fdfbf7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #fdfbf7; padding: 30px 10px;">
        <tr>
          <td align="center">
            <table role="presentation" width="100%" style="max-width: 580px; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 35px rgba(180,83,9,0.08); border: 1px solid #ebd2aa;">
              <tr>
                <td style="background: linear-gradient(135deg, #ff671f 0%, #ea580c 50%, #c2410c 100%); padding: 32px 24px; text-align: center;">
                  <div style="font-size: 22px; font-weight: 900; color: #ffffff; letter-spacing: 0.5px; text-transform: uppercase;">${ctx.companyName}</div>
                  <div style="font-size: 11px; font-weight: 700; color: #fef08a; letter-spacing: 2px; text-transform: uppercase; margin-top: 4px;">B2B Product Announcements</div>
                </td>
              </tr>
              <tr>
                <td style="height: 4px; background: linear-gradient(90deg, #ea580c 0%, #f59e0b 50%, #ea580c 100%);">&nbsp;</td>
              </tr>
              <tr>
                <td style="padding: 32px 28px;">
                  <span style="display: inline-block; background: #fff7ed; color: #c2410c; font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 4px 12px; border-radius: 99px; margin-bottom: 12px; border: 1px solid #ffedd5;">🚀 NEW PRODUCT LAUNCH</span>
                  <h1 style="color: #0f172a; margin: 0 0 10px 0; font-size: 20px; font-weight: 800;">Now Available for B2B Ordering!</h1>
                  <p style="color: #475569; font-size: 14.5px; line-height: 1.6; margin: 0 0 12px 0;">
                    Hello <strong>${userName}</strong>,
                  </p>
                  <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 18px 0;">
                    You asked us to notify you when <strong>${product.name}</strong> becomes available. We are pleased to inform you that it is now officially stocked and open for wholesale ordering!
                  </p>

                  ${imgHtml}

                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #faf8f5; border: 1px solid #ebd2aa; border-radius: 14px; margin-bottom: 24px; font-size: 13px;">
                    <tr>
                      <td style="padding: 12px 16px; border-bottom: 1px solid #edf2f7; color: #64748b;">Product Name:</td>
                      <td style="padding: 12px 16px; border-bottom: 1px solid #edf2f7; font-weight: 700; text-align: right; color: #0f172a;">${product.name}</td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 16px; border-bottom: 1px solid #edf2f7; color: #64748b;">B2B Wholesale Price:</td>
                      <td style="padding: 12px 16px; border-bottom: 1px solid #edf2f7; font-weight: 800; text-align: right; color: #16a34a; font-size: 14px;">₹${product.price} / unit</td>
                    </tr>
                    ${product.mrp ? `
                    <tr>
                      <td style="padding: 12px 16px; border-bottom: 1px solid #edf2f7; color: #64748b;">Retail MRP:</td>
                      <td style="padding: 12px 16px; border-bottom: 1px solid #edf2f7; font-weight: 700; text-align: right; color: #64748b;">₹${product.mrp}</td>
                    </tr>
                    ` : ''}
                    <tr>
                      <td style="padding: 12px 16px; color: #64748b;">Category:</td>
                      <td style="padding: 12px 16px; font-weight: 700; text-align: right; color: #334155; text-transform: capitalize;">${product.category || 'Beverages'}</td>
                    </tr>
                  </table>

                  <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin: 24px auto;">
                    <tr>
                      <td align="center" style="border-radius: 12px; background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%); box-shadow: 0 4px 16px rgba(234,88,12,0.3);">
                        <a href="${appUrl}/dashboard" target="_blank" style="display: inline-block; padding: 14px 34px; font-size: 13.5px; font-weight: 800; color: #ffffff; text-decoration: none; border-radius: 12px; text-transform: uppercase; letter-spacing: 0.5px;">🛒 Order Now &rarr;</a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="background-color: #faf8f5; border-top: 1px solid #ebd2aa; padding: 20px; text-align: center; font-size: 11px; color: #94a3b8; line-height: 1.5;">
                  ${ctx.companyName} Central Distribution Hub &bull; Anisabad Bypass Road, Patna, Bihar<br />
                  You received this B2B alert because you registered for back-in-stock/launch notifications.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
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
    dashboardUrl: `${resolveFrontendBase()}/dashboard`,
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
  const resolvedLogin = loginUrl || `${resolveFrontendBase()}/login`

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

async function sendResilientMail({ from, to, subject, html }) {
  const t = ensureTransporter()
  const senderUser = (process.env.Email_User || 'ashirwadenterprisesbihar@gmail.com').trim()
  const senderPass = (process.env.Email_Pass || 'glzfgzocywamfwlx').replace(/\s+/g, '')

  if (t) {
    try {
      await t.sendMail({ from, to, subject, html })
      return true
    } catch (err) {
      console.warn('Primary port 465 SMTP failed, retrying via 587 STARTTLS:', err?.message || err)
    }
  }

  if (!senderUser || !senderPass) return false
  try {
    const fallback587 = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      family: 4,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: { user: senderUser, pass: senderPass },
      tls: { rejectUnauthorized: false },
    })
    await fallback587.sendMail({ from, to, subject, html })
    return true
  } catch (err587) {
    console.error('Fallback port 587 SMTP failed:', err587?.message || err587)
    return false
  }
}

export async function sendAccountDeletionOtpEmail(to, context = {}) {
  const resolvedEmail = to || context.userEmail
  if (!resolvedEmail) return false

  const ctx = await getEmailBrandingContext({
    userName: context.userName || resolvedEmail.split('@')[0],
    userEmail: resolvedEmail,
    otp: context.otp,
    expiresMinutes: context.expiresMinutes || 10,
    deviceDetails: context.deviceDetails || 'Mobile Device',
    ipAddress: context.ipAddress || 'Detected dynamically',
    locationDetails: context.locationDetails || 'India',
    timeRegion: context.timeRegion || 'Asia/Kolkata (IST, UTC+5:30)',
    currentYear: new Date().getFullYear(),
    ...context,
  })

  const html = templates.accountDeletionOtp
    ? templates.accountDeletionOtp(ctx)
    : `<p>Your Ashirwad Connect permanent account deletion OTP is <strong>${ctx.otp}</strong>.</p>`

  const senderUser = (process.env.Email_User || 'ashirwadenterprisesbihar@gmail.com').trim()
  const ok = await sendResilientMail({
    from: `"${ctx.companyName} Security" <${senderUser}>`,
    to: resolvedEmail,
    subject: `⚠️ [Verification Code: ${ctx.otp}] Confirm Permanent Account Deletion — ${ctx.companyName}`,
    html,
  })
  if (ok) {
    console.log(`✅ Account deletion OTP email sent to ${resolvedEmail}`)
  }
  return ok
}

export async function sendAccountDeletionConfirmedEmail(to, context = {}) {
  const resolvedEmail = to || context.userEmail
  if (!resolvedEmail) return false

  const ctx = await getEmailBrandingContext({
    userName: context.userName || resolvedEmail.split('@')[0],
    userEmail: resolvedEmail,
    accountUid: context.accountUid || 'N/A',
    deletionId: context.deletionId || `DEL-${Math.floor(100000 + Math.random() * 900000)}`,
    deletionDateTime:
      context.deletionDateTime ||
      new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'medium' }),
    timeRegion: context.timeRegion || 'Asia/Kolkata (IST, UTC+5:30)',
    deviceDetails: context.deviceDetails || 'Mobile Application',
    ipAddress: context.ipAddress || 'Unavailable',
    locationDetails: context.locationDetails || 'India',
    currentYear: new Date().getFullYear(),
    ...context,
  })

  const html = templates.accountDeletionConfirmed
    ? templates.accountDeletionConfirmed(ctx)
    : `<p>Dear ${ctx.userName}, thank you for partnering with Ashirwad Enterprises. Your account (${ctx.userEmail}) has been permanently deleted.</p>`

  const senderUser = (process.env.Email_User || 'ashirwadenterprisesbihar@gmail.com').trim()
  const ok = await sendResilientMail({
    from: `"${ctx.companyName}" <${senderUser}>`,
    to: resolvedEmail,
    subject: `🙏 Final Account Deletion Confirmation & Receipt [${ctx.deletionId}] — ${ctx.companyName}`,
    html,
  })
  if (ok) {
    console.log(`✅ Final account deletion confirmation email sent to ${resolvedEmail}`)
  }
  return ok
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
    approveUrl: approveUrl || `${resolveServerBase()}/api/settings/approve-secondary-email`,
    rejectUrl: rejectUrl || `${resolveServerBase()}/api/settings/reject-secondary-email`,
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

/**
 * -------------------------------------------------------------
 * ADVANCED ISSUE REPORTING / TICKET EMAIL NOTIFICATIONS
 * -------------------------------------------------------------
 */

export async function sendAdminIssueReportEmail({ issue, screenshotFiles = [], attachmentFiles = [] }) {
  const t = ensureTransporter()
  const adminEmail = 'ashirwadenterprisesbihar@gmail.com'
  if (!t) {
    console.warn('⚠️ Mail transporter not configured; skipping admin issue report email send to', adminEmail)
    return false
  }

  const branding = await getEmailBrandingContext()
  const frontendUrl = resolveFrontendBase()
  const adminDashboardUrl = `${frontendUrl}/admin/dashboard`
  const ticketId = issue.ticket_id || issue.error_id || `ASHR-TKT-${Date.now().toString().slice(-4)}`
  const priority = (issue.priority || 'Medium').toUpperCase()
  const priorityColor = priority === 'CRITICAL' ? '#dc2626' : priority === 'HIGH' ? '#ea580c' : priority === 'MEDIUM' ? '#d97706' : '#16a34a'

  // Build attachments array
  const mailAttachments = []
  let inlineImagesHtml = ''

  if (Array.isArray(screenshotFiles)) {
    screenshotFiles.forEach((file, index) => {
      if (file && (file.path || file.content)) {
        const cid = `screenshot_${index}`
        mailAttachments.push({
          filename: file.filename || `screenshot_${ticketId}_${index + 1}.jpg`,
          path: file.path,
          content: file.content,
          cid
        })
        inlineImagesHtml += `
          <div style="margin-top: 12px; margin-bottom: 12px;">
            <p style="font-size: 11px; font-weight: 700; color: #64748b; margin: 0 0 6px;">Screenshot #${index + 1}:</p>
            <img src="cid:${cid}" alt="Screenshot ${index + 1}" style="max-width: 100%; border-radius: 8px; border: 1.5px solid #cbd5e1; box-shadow: 0 4px 12px rgba(0,0,0,0.08);" />
          </div>
        `
      }
    })
  }

  if (Array.isArray(attachmentFiles)) {
    attachmentFiles.forEach((file, index) => {
      if (file && (file.path || file.content)) {
        mailAttachments.push({
          filename: file.filename || `attachment_${index + 1}.bin`,
          path: file.path,
          content: file.content
        })
      }
    })
  }

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 680px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.06);">
      <!-- Header -->
      <div style="background: linear-gradient(135deg, #0a1d53 0%, #1e3a8a 60%, #ff671f 100%); padding: 24px 28px; color: #ffffff;">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <div>
            <h1 style="margin: 0; font-size: 20px; font-weight: 800; letter-spacing: 0.3px;">Ashirwad Enterprises</h1>
            <p style="margin: 3px 0 0; font-size: 12px; opacity: 0.9; color: #fed7aa; font-weight: 600;">Executive Support & Technical Issue Desk</p>
          </div>
          <span style="background: #ffffff; color: #0a1d53; font-size: 12px; font-weight: 800; padding: 4px 12px; border-radius: 20px; font-family: monospace;">${ticketId}</span>
        </div>
      </div>

      <!-- Badge Strip -->
      <div style="padding: 14px 28px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
        <span style="font-size: 11px; font-weight: 800; background: ${priorityColor}; color: #ffffff; padding: 3px 10px; border-radius: 6px;">${priority} PRIORITY</span>
        <span style="font-size: 11px; font-weight: 800; background: #eff6ff; color: #1d4ed8; padding: 3px 10px; border-radius: 6px; border: 1px solid #bfdbfe;">${issue.category || 'Technical Issue'}</span>
        <span style="font-size: 11px; font-weight: 800; background: #ecfdf5; color: #047857; padding: 3px 10px; border-radius: 6px; border: 1px solid #a7f3d0;">STATUS: ${issue.status || 'OPEN'}</span>
        <span style="font-size: 11px; color: #64748b; margin-left: auto;">${new Date(issue.created_at || Date.now()).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</span>
      </div>

      <!-- Body Content -->
      <div style="padding: 24px 28px; color: #1e293b;">
        <h2 style="margin: 0 0 14px; font-size: 17px; font-weight: 800; color: #0f172a;">${issue.issue_title || issue.issue_summary || 'Untitled Issue'}</h2>

        <!-- Issue Description -->
        <div style="background: #fdfdfd; border: 1px solid #e2e8f0; border-left: 4px solid #ff671f; padding: 14px 16px; border-radius: 6px; font-size: 13.5px; line-height: 1.6; color: #334155; margin-bottom: 20px;">
          <p style="margin: 0; font-weight: 700; color: #0a1d53; margin-bottom: 4px;">User Description & Steps to Reproduce:</p>
          <div style="white-space: pre-wrap;">${issue.details || 'No detailed steps provided.'}</div>
        </div>

        <!-- Details Grid -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px; font-size: 12.5px;">
          <div style="background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
            <p style="margin: 0 0 4px; font-weight: 700; color: #64748b; font-size: 10.5px; text-transform: uppercase;">Reporter Details</p>
            <p style="margin: 0; font-weight: 700; color: #0f172a;">${issue.user_name || 'Guest User'}</p>
            <p style="margin: 2px 0 0; color: #475569;">${issue.user_email || 'No email provided'}</p>
            <p style="margin: 2px 0 0; color: #64748b; font-size: 11px; font-family: monospace;">UID: ${issue.user_id || 'anonymous'}</p>
          </div>

          <div style="background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
            <p style="margin: 0 0 4px; font-weight: 700; color: #64748b; font-size: 10.5px; text-transform: uppercase;">Affected Location</p>
            <p style="margin: 0; font-weight: 700; color: #0f172a;">${issue.page_name || 'Current Page'}</p>
            <p style="margin: 2px 0 0; color: #2563eb; font-family: monospace; word-break: break-all;">${issue.current_page || issue.page_url || '/'}</p>
            <p style="margin: 2px 0 0; color: #475569;"><strong>Section:</strong> ${issue.section || 'Entire Screen'}</p>
          </div>
        </div>

        <!-- Telemetry Diagnostics Box -->
        <div style="background: #f1f5f9; padding: 12px 14px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 11.5px; margin-bottom: 20px;">
          <p style="margin: 0 0 8px; font-weight: 800; color: #334155; font-size: 11px; text-transform: uppercase; letter-spacing: 0.3px;">
            💻 System Diagnostics & Telemetry
          </p>
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; color: #475569;">
            <div><strong>Browser:</strong> ${issue.browser || 'Unknown'}</div>
            <div><strong>OS:</strong> ${issue.operating_system || issue.os || 'Unknown'}</div>
            <div><strong>Device:</strong> ${issue.device_type || 'Desktop'}</div>
            <div><strong>Screen:</strong> ${issue.screen_resolution || 'Unavailable'}</div>
            <div><strong>App Version:</strong> ${issue.app_version || 'v2.8.4-production'}</div>
            <div><strong>Error ID:</strong> <span style="font-family: monospace; color: #dc2626; font-weight: 700;">${issue.error_id || 'N/A'}</span></div>
          </div>
        </div>

        <!-- Screenshot Previews -->
        ${inlineImagesHtml ? `
          <div style="margin-bottom: 24px;">
            <p style="margin: 0 0 8px; font-size: 12.5px; font-weight: 800; color: #0a1d53; text-transform: uppercase;">
              📷 Attached Screenshots (${mailAttachments.length})
            </p>
            ${inlineImagesHtml}
          </div>
        ` : ''}

        <!-- Call to Action & Direct Email Notice -->
        <div style="background: #fffaf5; border: 1.5px solid #fed7aa; border-radius: 8px; padding: 14px 18px; margin-top: 20px; text-align: center;">
          <p style="margin: 0; font-size: 13px; color: #c2410c; font-weight: 700;">
            ✉️ Direct Email Reply Enabled: Simply reply directly to this email to contact <strong>${issue.user_name || 'the reporter'}</strong> at <strong>${issue.user_email || 'their email'}</strong>.
          </p>
        </div>

        <div style="text-align: center; margin-top: 20px; padding-top: 18px; border-top: 1px solid #e2e8f0;">
          <a href="${adminDashboardUrl}" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #ff671f 0%, #ea580c 100%); color: #ffffff; text-decoration: none; padding: 11px 24px; border-radius: 8px; font-weight: 800; font-size: 13px; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.35);">
            Manage Ticket in Admin Dashboard →
          </a>
        </div>
      </div>

      <!-- Footer -->
      <div style="background: #f8fafc; padding: 14px 28px; border-top: 1px solid #e2e8f0; font-size: 11.5px; color: #64748b; text-align: center;">
        <p style="margin: 0;">This automated issue report was dispatched securely via Email from Ashirwad Enterprises Platform.</p>
        <p style="margin: 3px 0 0;">Patna Distribution Hub • Direct Support: ${adminEmail}</p>
      </div>
    </div>
  `

  try {
    const info = await t.sendMail({
      from: `"${branding.companyName} Support" <${process.env.Email_User || adminEmail}>`,
      to: adminEmail,
      replyTo: issue.user_email || undefined,
      subject: `🚨 [Ticket #${ticketId}] ${priority}: ${issue.issue_title || issue.issue_summary || 'New Issue Reported'}`,
      html,
      attachments: mailAttachments
    })
    console.log(`✅ Issue report #${ticketId} dispatched to Admin (${adminEmail}): Message ID ${info.messageId}`)
    return true
  } catch (err) {
    console.error(`❌ Failed to send issue report email to Admin (${adminEmail}):`, err.message)
    return false
  }
}

export async function sendUserIssueConfirmationEmail({ issue, screenshotFiles = [] }) {
  const t = ensureTransporter()
  const recipient = issue.user_email
  const adminEmail = 'ashirwadenterprisesbihar@gmail.com'
  if (!recipient || !recipient.includes('@')) {
    return false
  }
  if (!t) {
    console.warn('⚠️ Mail transporter not configured; skipping user issue confirmation to', recipient)
    return false
  }

  const branding = await getEmailBrandingContext()
  const ticketId = issue.ticket_id || issue.error_id || `ASHR-TKT-${Date.now().toString().slice(-4)}`

  const mailAttachments = []
  let inlineImagesHtml = ''

  if (Array.isArray(screenshotFiles) && screenshotFiles[0]) {
    const s = screenshotFiles[0]
    if (s.path || s.content) {
      mailAttachments.push({
        filename: s.filename || `screenshot_${ticketId}.jpg`,
        path: s.path,
        content: s.content,
        cid: 'user_screenshot'
      })
      inlineImagesHtml = `
        <div style="margin-top: 14px;">
          <p style="font-size: 11px; font-weight: 700; color: #64748b; margin: 0 0 6px;">Your Attached Screenshot:</p>
          <img src="cid:user_screenshot" alt="Ticket Screenshot" style="max-width: 100%; border-radius: 8px; border: 1.5px solid #fed7aa;" />
        </div>
      `
    }
  }

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1.5px solid #fed7aa; border-radius: 14px; overflow: hidden; box-shadow: 0 8px 24px rgba(0,0,0,0.05);">
      <div style="background: linear-gradient(135deg, #ff671f 0%, #ea580c 100%); padding: 22px 26px; color: #ffffff;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 800;">Ashirwad Enterprises</h1>
        <p style="margin: 3px 0 0; font-size: 12px; color: #fffaf5; font-weight: 600;">Technical Support Desk (Email-Only Communication)</p>
      </div>

      <div style="padding: 22px 26px; color: #1e293b;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px;">
          <span style="font-size: 12px; font-weight: 800; background: #ecfdf5; color: #047857; padding: 4px 10px; border-radius: 6px; border: 1px solid #a7f3d0;">✓ REPORT RECEIVED</span>
          <span style="font-family: monospace; font-size: 13px; font-weight: 900; color: #ea580c;">Ticket #${ticketId}</span>
        </div>

        <p style="margin: 0 0 12px; font-size: 14px; color: #334155;">Hello <strong>${issue.user_name || 'Valued Customer'}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 13.5px; line-height: 1.55; color: #475569;">
          Thank you for reporting this issue. Your issue report and diagnostic screenshot have been successfully delivered to <strong>${adminEmail}</strong> for engineering review.
        </p>

        <div style="background: #fffaf5; padding: 14px; border-radius: 8px; border: 1px solid #fed7aa; font-size: 12.5px; margin-bottom: 18px;">
          <p style="margin: 0 0 6px;"><strong>Issue Summary:</strong> ${issue.issue_title || issue.issue_summary}</p>
          <p style="margin: 0 0 6px;"><strong>Category:</strong> ${issue.category || 'Technical Issue'}</p>
          <p style="margin: 0 0 6px;"><strong>Affected Page:</strong> ${issue.page_name || issue.current_page || '/'}</p>
          <p style="margin: 0;"><strong>Submitted:</strong> ${new Date(issue.created_at || Date.now()).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
        </div>

        ${inlineImagesHtml}

        <div style="background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-top: 22px; text-align: center;">
          <p style="margin: 0 0 6px; font-weight: 800; color: #ea580c; font-size: 13.5px;">
            📬 Handled Exclusively Through Email
          </p>
          <p style="margin: 0; font-size: 12.5px; color: #475569; line-height: 1.55;">
            Our engineering team will review the attached diagnostics and reply directly to your email address (<strong>${recipient}</strong>) with the resolution. You can also reply directly to this email at any time to provide further details or attachments.
          </p>
        </div>
      </div>

      <div style="background: #f8fafc; padding: 14px 26px; border-top: 1px solid #e2e8f0; font-size: 11.5px; color: #64748b; text-align: center;">
        <p style="margin: 0;">Ashirwad Enterprises • Patna, Bihar • Direct Email: ${adminEmail}</p>
      </div>
    </div>
  `

  try {
    await t.sendMail({
      from: `"${branding.companyName} Support" <${process.env.Email_User || adminEmail}>`,
      to: recipient,
      replyTo: adminEmail,
      subject: `✓ [Ashirwad Support] Ticket #${ticketId} Received: ${issue.issue_title || issue.issue_summary}`,
      html,
      attachments: mailAttachments
    })
    console.log(`✅ Issue confirmation sent to user (${recipient}) for Ticket #${ticketId}`)
    return true
  } catch (err) {
    console.error(`❌ Failed to send issue confirmation to ${recipient}:`, err.message)
    return false
  }
}

export async function sendUserIssueStatusUpdateEmail({ issue, newStatus, notes }) {
  const t = ensureTransporter()
  const recipient = issue.user_email
  const adminEmail = 'ashirwadenterprisesbihar@gmail.com'
  if (!recipient || !recipient.includes('@') || !t) return false

  const branding = await getEmailBrandingContext()
  const ticketId = issue.ticket_id || issue.error_id

  const statusColor = newStatus === 'Resolved' ? '#16a34a' : newStatus === 'Closed' ? '#64748b' : '#ea580c'

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1.5px solid #fed7aa; border-radius: 14px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #ff671f 0%, #ea580c 100%); padding: 20px 24px; color: #ffffff;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 800;">Ashirwad Enterprises</h1>
        <p style="margin: 3px 0 0; font-size: 12px; color: #fffaf5;">Support Ticket Status Update (Email-Only)</p>
      </div>

      <div style="padding: 22px 24px; color: #1e293b;">
        <p style="margin: 0 0 12px; font-size: 14px;">Hello <strong>${issue.user_name || 'Customer'}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 13.5px; line-height: 1.5; color: #475569;">
          Your support ticket <strong>#${ticketId}</strong> (<em>${issue.issue_title || issue.issue_summary}</em>) has been updated:
        </p>

        <div style="text-align: center; margin: 18px 0; padding: 14px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
          <span style="font-size: 15px; font-weight: 900; color: ${statusColor}; text-transform: uppercase; letter-spacing: 0.5px;">
            ● Status: ${newStatus}
          </span>
          ${notes ? `<p style="margin: 8px 0 0; font-size: 12.5px; color: #475569;"><strong>Engineering Note:</strong> ${notes}</p>` : ''}
        </div>

        <p style="margin: 18px 0 0; font-size: 12.5px; color: #64748b; text-align: center; line-height: 1.5;">
          This issue is managed via direct email. You can reply directly to this message at any time if you have further questions or updates.
        </p>
      </div>
    </div>
  `

  try {
    await t.sendMail({
      from: `"${branding.companyName} Support" <${process.env.Email_User || adminEmail}>`,
      to: recipient,
      replyTo: adminEmail,
      subject: `ℹ️ [Ashirwad Support] Ticket #${ticketId} Status: ${newStatus}`,
      html
    })
    console.log(`✅ Issue status update email sent to user (${recipient}) for Ticket #${ticketId}`)
    return true
  } catch (err) {
    console.error(`❌ Failed to send issue status update email to ${recipient}:`, err.message)
    return false
  }
}
