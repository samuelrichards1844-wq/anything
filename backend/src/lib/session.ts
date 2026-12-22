import type { CookieOptions, NextFunction, Request, Response } from "express";
import { config, SESSION_COOKIE, SESSION_TTL_DAYS } from "./config";
import { hmac, newSessionToken } from "./crypto";
import { query } from "./db";
import { ApiError } from "./errors";

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: config.isProduction,
  sameSite: "lax",
  path: "/",
  domain: config.cookieDomain,
  maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
});

export function clientIp(req: Request): string | null {
  return req.ip ?? null;
}

export async function startSession(req: Request, res: Response, userId: string) {
  const token = newSessionToken();
  await query(
    `INSERT INTO sessions (user_id, token_hash, user_agent, ip, expires_at)
     VALUES ($1, $2, $3, $4, now() + make_interval(days => $5))`,
    [userId, hmac(`session:${token}`), req.get("user-agent")?.slice(0, 300) ?? null, clientIp(req), SESSION_TTL_DAYS],
  );
  res.cookie(SESSION_COOKIE, token, cookieOptions());
}

export async function endSession(req: Request, res: Response) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token === "string") {
    await query(`UPDATE sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL`, [hmac(`session:${token}`)]);
  }
  const { maxAge: _maxAge, ...clear } = cookieOptions();
  res.clearCookie(SESSION_COOKIE, clear);
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
      sessionId?: string;
    }
  }
}

/** Require a live session; sets req.userId. */
export async function requireSession(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string" || token.length < 20) {
    throw new ApiError(401, "unauthenticated", "Log in to continue.");
  }
  const { rows } = await query<{ user_id: string; id: string }>(
    `UPDATE sessions SET last_seen_at = now()
      WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
      RETURNING user_id, id`,
    [hmac(`session:${token}`)],
  );
  if (!rows[0]) throw new ApiError(401, "unauthenticated", "Your session has ended. Log in again.");
  req.userId = rows[0].user_id;
  req.sessionId = rows[0].id;
  next();
}
