import type { Request } from "express";
import type { Caller } from "../db/gateway";
import { config, SESSION_COOKIE } from "./config";
import { hmac } from "./crypto";
import { query } from "./db";
import { timingSafeEqual } from "node:crypto";

function serviceKeyMatches(given: string): boolean {
  const key = config.serviceKey;
  if (!key) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Who is calling: server code with the service key, a signed-in user (session cookie),
 * or an anonymous visitor.
 */
export async function resolveCaller(req: Request): Promise<Caller> {
  const service = req.get("x-service-key");
  if (service) {
    if (serviceKeyMatches(service)) return { kind: "service" };
    return { kind: "anon" };
  }
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token === "string" && token.length >= 20) {
    const { rows } = await query<{ user_id: string }>(
      `SELECT user_id FROM sessions WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()`,
      [hmac(`session:${token}`)],
    );
    if (rows[0]) return { kind: "user", userId: rows[0].user_id };
  }
  return { kind: "anon" };
}
