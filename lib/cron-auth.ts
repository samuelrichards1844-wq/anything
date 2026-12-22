import type { NextRequest } from "next/server";

/**
 * Scheduled jobs. When CRON_SECRET is set (recommended), Vercel sends it as a
 * Bearer token and nothing else is accepted. Without it we fall back to Vercel's
 * x-vercel-cron header, which anyone can fake: set CRON_SECRET in Vercel.
 */
export function isCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (secret) return req.headers.get("authorization") === `Bearer ${secret}`;
  console.warn("[cron] CRON_SECRET is not set; trusting the x-vercel-cron header");
  return req.headers.get("x-vercel-cron") === "1";
}
