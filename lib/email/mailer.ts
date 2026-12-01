import nodemailer from 'nodemailer'
import type { Transporter } from 'nodemailer'

let cachedTransporter: Transporter | null = null

function getSmtpConfig() {
  const host = process.env.SMTP_HOST || process.env.MAIL_HOST || ''
  const port = Number(process.env.SMTP_PORT || process.env.MAIL_PORT || 465)
  const secureEnv = (process.env.SMTP_SECURE || process.env.MAIL_ENCRYPTION || '').toLowerCase()
  const secure = secureEnv === 'ssl' || secureEnv === 'true' || port === 465
  const user = process.env.SMTP_USER || process.env.MAIL_USERNAME || ''
  const pass = process.env.SMTP_PASS || process.env.MAIL_PASSWORD || ''
  const fromAddress = process.env.EMAIL_FROM || process.env.MAIL_FROM_ADDRESS || user || 'dashboard@haimotion.com'
  const fromName = process.env.EMAIL_FROM_NAME || process.env.MAIL_FROM_NAME || 'HaiMotion Dashboard'

  return {
    host,
    port,
    secure,
    user,
    pass,
    from: fromAddress.includes('<') ? fromAddress : `"${fromName}" <${fromAddress}>`,
  }
}

function getTransporter(): Transporter | null {
  if (cachedTransporter) return cachedTransporter

  const cfg = getSmtpConfig()
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return null
  }

  cachedTransporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
  })

  return cachedTransporter
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string | string[]
  subject: string
  html: string
  text?: string
}): Promise<{ success: boolean; error?: string }> {
  try {
    const transporter = getTransporter()
    if (!transporter) {
      return { success: false, error: 'SMTP is not configured' }
    }

    const cfg = getSmtpConfig()
    await transporter.sendMail({
      from: cfg.from,
      to: Array.isArray(to) ? to.join(', ') : to,
      subject,
      text: text || html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
      html,
    })

    return { success: true }
  } catch (error: any) {
    console.error('[Email] Failed to send email:', error?.message || error)
    return { success: false, error: error?.message || 'Failed to send email' }
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export function buildNotificationEmailHtml({
  title,
  body,
  link,
  recipientName,
}: {
  title: string
  body: string
  link?: string
  recipientName?: string
}): string {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.BETTER_AUTH_URL ||
    'https://haisys.haimotion.com'
  ).replace(/\/+$/, '')

  const fullLink = link
    ? link.startsWith('http://') || link.startsWith('https://')
      ? link
      : `${baseUrl}${link.startsWith('/') ? link : `/${link}`}`
    : baseUrl

  const safeTitle = escapeHtml(title)
  const safeBody = escapeHtml(body).replace(/\n/g, '<br />')
  const safeName = recipientName ? escapeHtml(recipientName) : 'Tim HaiMotion'

  return `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#0f1115;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0f1115;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#181a20;border:1px solid #272a34;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #272a34;background:linear-gradient(135deg,#1e2028 0%,#181a20 100%);">
              <div style="font-size:16px;font-weight:700;color:#ffffff;letter-spacing:0.2px;">
                HaiMotion <span style="color:#f97316;">Dashboard</span>
              </div>
              <div style="font-size:12px;color:#a1a1aa;margin-top:4px;">Notifikasi Sistem ERP</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 12px;font-size:13px;color:#a1a1aa;">Halo <strong style="color:#ffffff;">${safeName}</strong>,</p>
              <h1 style="margin:0 0 14px;font-size:18px;line-height:1.4;font-weight:700;color:#ffffff;">${safeTitle}</h1>
              <div style="margin:0 0 24px;padding:16px;border-radius:12px;background-color:#111318;border:1px solid #272a34;font-size:14px;line-height:1.6;color:#e4e4e7;">
                ${safeBody}
              </div>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="border-radius:10px;background-color:#f97316;">
                    <a href="${escapeHtml(fullLink)}" target="_blank" style="display:inline-block;padding:12px 22px;font-size:13px;font-weight:600;color:#ffffff;text-decoration:none;">
                      Buka di HaiMotion Dashboard
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;border-top:1px solid #272a34;background-color:#13151a;font-size:11px;color:#71717a;">
              Email ini dikirim otomatis oleh HaiMotion Dashboard. Anda dapat mengatur email notifikasi melalui menu Account Settings.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim()
}
