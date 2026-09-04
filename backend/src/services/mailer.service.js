const { env } = require("../config/env");

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

function isMailerConfigured() {
  return !!env.BREVO_API_KEY;
}

/**
 * Sends a new account's login credentials by email — the real counterpart
 * to the frontend's CredentialsModal, which used to unconditionally claim
 * "an email has been sent" while never actually sending one. Leads with a
 * one-click magic-login link (see auth.service.js#createLoginInviteToken —
 * lands on /welcome, then /change-password) and keeps the temporary
 * password below it as a fallback for after that link's 7-day expiry.
 * No-ops with a console warning when Brevo isn't configured (same
 * optional-integration treatment as SMS_API_KEY/WHATSAPP_API_TOKEN
 * elsewhere in this codebase) and never throws — a failed or unconfigured
 * send must never block account creation, which has already committed by
 * the time this runs (see student.service.js / teacher.service.js, which
 * both fire this off without awaiting it for the same reason). The
 * console warning still logs the link so it's usable in dev before Brevo
 * is configured.
 *
 * Sent via Brevo's HTTPS transactional-email API rather than SMTP — see
 * env.js's BREVO_API_KEY comment for why plain SMTP doesn't work
 * reliably from a Render-hosted backend.
 */
async function sendWelcomeEmail({ to, name, roleName, password, loginUrl }) {
  if (!isMailerConfigured()) {
    console.warn(`[mailer] Brevo not configured — skipping welcome email to ${to}. Login link: ${loginUrl}`);
    return { sent: false };
  }
  try {
    const res = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: { name: env.SMTP_FROM_NAME || "EWE School", email: env.SMTP_FROM_EMAIL },
        to: [{ email: to, name }],
        subject: "Your EWE School login credentials",
        textContent: `Hi ${name},\n\nYour ${roleName} account has been created.\n\nClick here to log in: ${loginUrl}\n\nThis link works once and expires in 7 days. After logging in you can set a new password, or keep the temporary one below.\n\nEmail: ${to}\nTemporary password: ${password}`,
        htmlContent: `<p>Hi ${name},</p><p>Your ${roleName} account has been created.</p><p><a href="${loginUrl}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">Log In</a></p><p>This link works once and expires in 7 days. After logging in you can set a new password, or keep the temporary one below.</p><p>Email: ${to}<br>Temporary password: ${password}</p>`,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Brevo API ${res.status}: ${body}`);
    }
    return { sent: true };
  } catch (err) {
    console.warn(`[mailer] Failed to send welcome email to ${to}:`, err.message);
    return { sent: false };
  }
}

module.exports = { sendWelcomeEmail, isMailerConfigured };
