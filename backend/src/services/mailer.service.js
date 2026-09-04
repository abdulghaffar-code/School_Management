const nodemailer = require("nodemailer");
const { env } = require("../config/env");

function isMailerConfigured() {
  return !!(env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS);
}

let transporter = null;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      // nodemailer's defaults (~2 min) let one unreachable SMTP host hang
      // a request for as long as whatever awaits sendWelcomeEmail — cap it
      // at 15s so a blocked/filtered outbound connection (common on free
      // PaaS tiers) fails fast instead of stalling account creation.
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 15_000,
    });
  }
  return transporter;
}

/**
 * Sends a new account's login credentials by email — the real counterpart
 * to the frontend's CredentialsModal, which used to unconditionally claim
 * "an email has been sent" while never actually sending one. Leads with a
 * one-click magic-login link (see auth.service.js#createLoginInviteToken —
 * lands on /welcome, then /change-password) and keeps the temporary
 * password below it as a fallback for after that link's 7-day expiry.
 * No-ops with a console warning when SMTP isn't configured (same
 * optional-integration treatment as SMS_API_KEY/WHATSAPP_API_TOKEN
 * elsewhere in this codebase) and never throws — a failed or unconfigured
 * send must never block account creation, which has already committed by
 * the time this runs. The console warning still logs the link so it's
 * usable in dev before any real SMTP provider is configured.
 */
async function sendWelcomeEmail({ to, name, roleName, password, loginUrl }) {
  if (!isMailerConfigured()) {
    console.warn(`[mailer] SMTP not configured — skipping welcome email to ${to}. Login link: ${loginUrl}`);
    return { sent: false };
  }
  try {
    await getTransporter().sendMail({
      from: `"${env.SMTP_FROM_NAME || "EWE School"}" <${env.SMTP_FROM_EMAIL || env.SMTP_USER}>`,
      to,
      subject: "Your EWE School login credentials",
      text: `Hi ${name},\n\nYour ${roleName} account has been created.\n\nClick here to log in: ${loginUrl}\n\nThis link works once and expires in 7 days. After logging in you can set a new password, or keep the temporary one below.\n\nEmail: ${to}\nTemporary password: ${password}`,
      html: `<p>Hi ${name},</p><p>Your ${roleName} account has been created.</p><p><a href="${loginUrl}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">Log In</a></p><p>This link works once and expires in 7 days. After logging in you can set a new password, or keep the temporary one below.</p><p>Email: ${to}<br>Temporary password: ${password}</p>`,
    });
    return { sent: true };
  } catch (err) {
    console.warn(`[mailer] Failed to send welcome email to ${to}:`, err.message);
    return { sent: false };
  }
}

module.exports = { sendWelcomeEmail, isMailerConfigured };
