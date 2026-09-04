const { z } = require("zod");

// Loaded once, validated once, at process boot. Fail fast rather than
// letting a missing/malformed env var surface as a confusing runtime error
// deep inside a request handler.
const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Comma-separated — this dev environment's frontend flips between :3000
  // (root `npm run dev`) and :3001 (`next dev -p 3001` run standalone), so
  // both are allowed rather than hardcoding one and breaking on the other.
  CORS_ORIGIN: z.string().min(1).default("http://localhost:3000,http://localhost:3001"),
  // The single canonical frontend origin used to build links embedded in
  // outgoing emails (e.g. the welcome email's magic-login link) — distinct
  // from CORS_ORIGIN, which is a list of origins allowed to call the API,
  // not "the one place a human clicking a link should land".
  FRONTEND_URL: z.string().min(1).default("http://localhost:3000"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  JWT_ACCESS_SECRET: z.string().min(16, "JWT_ACCESS_SECRET must be at least 16 characters"),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().min(1).default("30d"),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  OTP_EXPIRES_IN_MINUTES: z.coerce.number().int().positive().default(10),

  SEED_SUPER_ADMIN_EMAIL: z.string().email().optional(),
  SEED_SUPER_ADMIN_PASSWORD: z.string().min(8).optional(),

  MAX_FILE_SIZE: z.coerce.number().int().positive().default(5242880),

  // File storage — Cloudinary. There's no local disk fallback: Vercel's
  // filesystem is ephemeral/read-only, so uploads must go somewhere
  // durable off-box. See src/config/cloudinary.js.
  CLOUDINARY_CLOUD_NAME: z.string().min(1, "CLOUDINARY_CLOUD_NAME is required"),
  CLOUDINARY_API_KEY: z.string().min(1, "CLOUDINARY_API_KEY is required"),
  CLOUDINARY_API_SECRET: z.string().min(1, "CLOUDINARY_API_SECRET is required"),

  SMS_API_KEY: z.string().optional(),
  WHATSAPP_API_TOKEN: z.string().optional(),

  // Optional, same as the SMS/WhatsApp integrations above — onboarding
  // emails simply aren't sent (a console warning, never a crash) until
  // this is filled in. See mailer.service.js.
  //
  // Sent over Brevo's HTTPS API rather than raw SMTP: outbound SMTP
  // (ports 25/465/587) is unreliable-to-blocked from free-tier PaaS
  // hosts like Render, which made every welcome email hang until
  // nodemailer's ~2min connection timeout and then fail anyway. An HTTP
  // API call doesn't have that problem. Brevo specifically (over
  // Resend/SendGrid) because its free tier can send to *any* recipient
  // once the sender address is verified — no purchased/verified domain
  // required, which Resend's free tier does require.
  BREVO_API_KEY: z.string().optional(),
  SMTP_FROM_EMAIL: z.string().optional(),
  SMTP_FROM_NAME: z.string().optional(),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment configuration:");
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
  }
  return parsed.data;
}

module.exports = { env: loadEnv() };
