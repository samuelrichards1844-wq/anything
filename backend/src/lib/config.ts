function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

export const config = {
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get authSecret() {
    const secret = required("AUTH_SECRET");
    if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
    return secret;
  },
  otpProvider: (process.env.OTP_PROVIDER ?? "dev") as "dev",
  frontendOrigins: (process.env.FRONTEND_ORIGINS ?? "http://localhost:3000")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  isProduction: process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production",
  port: Number(process.env.PORT ?? 4000),
  /** Shared secret for server-to-server calls (Next API routes, cron). Unset = no service access. */
  get serviceKey() {
    const key = process.env.SERVICE_KEY;
    return key && key.length >= 32 ? key : undefined;
  },
};

export const SESSION_COOKIE = "celeray_session";
export const SESSION_TTL_DAYS = 30;
export const OTP_TTL_MINUTES = 10;
export const OTP_RESEND_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_PER_PHONE_PER_HOUR = 5;
// Off (0) by default: behind the frontend's /backend rewrite every request may share one IP.
// Turn on once req.ip is confirmed to be the real client address in production.
export const OTP_MAX_PER_IP_PER_HOUR = Number(process.env.OTP_MAX_PER_IP_PER_HOUR ?? 0);
