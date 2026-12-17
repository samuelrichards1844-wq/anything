import {
  config,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_PER_IP_PER_HOUR,
  OTP_MAX_PER_PHONE_PER_HOUR,
  OTP_RESEND_SECONDS,
  OTP_TTL_MINUTES,
} from "./config";
import { hmac, newOtpCode, safeEqualHex } from "./crypto";
import { query } from "./db";
import { ApiError } from "./errors";

export type OtpPurpose = "signup" | "login";

const codeHash = (phone: string, code: string) => hmac(`otp:${phone}:${code}`);

/** Deliver a code. Only the dev provider exists for now: it logs the code and the API returns it. */
async function deliver(phone: string, code: string): Promise<{ devCode?: string }> {
  switch (config.otpProvider) {
    case "dev":
    default:
      console.log(`[otp:dev] code for ${phone}: ${code}`);
      return { devCode: code };
  }
}

export async function issueOtp(phone: string, purpose: OtpPurpose, ip: string | null) {
  const { rows: recent } = await query<{ created_at: Date; phone_count: string; ip_count: string }>(
    `SELECT
       (SELECT max(created_at) FROM otp_challenges WHERE phone = $1) AS created_at,
       (SELECT count(*) FROM otp_challenges WHERE phone = $1 AND created_at > now() - interval '1 hour') AS phone_count,
       (SELECT count(*) FROM otp_challenges WHERE ip = $2 AND created_at > now() - interval '1 hour') AS ip_count`,
    [phone, ip],
  );
  const last = recent[0];
  if (last.created_at) {
    const waited = (Date.now() - new Date(last.created_at).getTime()) / 1000;
    if (waited < OTP_RESEND_SECONDS) {
      const retryIn = Math.ceil(OTP_RESEND_SECONDS - waited);
      throw new ApiError(429, "otp_cooldown", `Wait ${retryIn}s before asking for another code.`, { retry_in: retryIn });
    }
  }
  if (Number(last.phone_count) >= OTP_MAX_PER_PHONE_PER_HOUR || (ip && OTP_MAX_PER_IP_PER_HOUR > 0 && Number(last.ip_count) >= OTP_MAX_PER_IP_PER_HOUR)) {
    throw new ApiError(429, "otp_limit", "Too many codes requested. Try again in an hour.");
  }

  const code = newOtpCode();
  // A new code replaces any earlier one for this number.
  await query(`UPDATE otp_challenges SET consumed_at = now() WHERE phone = $1 AND consumed_at IS NULL`, [phone]);
  await query(
    `INSERT INTO otp_challenges (phone, purpose, code_hash, ip, expires_at)
     VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
    [phone, purpose, codeHash(phone, code), ip, OTP_TTL_MINUTES],
  );
  const { devCode } = await deliver(phone, code);
  return { resendIn: OTP_RESEND_SECONDS, expiresIn: OTP_TTL_MINUTES * 60, devCode };
}

/** Check a code against the newest open challenge. Returns the challenge's purpose. */
export async function verifyOtp(phone: string, code: string): Promise<OtpPurpose> {
  if (!/^\d{6}$/.test(code)) throw new ApiError(400, "invalid_code", "Enter the 6-digit code.");

  const { rows } = await query<{ id: string; code_hash: string; attempts: number; expired: boolean; purpose: OtpPurpose }>(
    `SELECT id, code_hash, attempts, purpose, expires_at < now() AS expired
       FROM otp_challenges
      WHERE phone = $1 AND consumed_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1`,
    [phone],
  );
  const challenge = rows[0];
  if (!challenge || challenge.expired) {
    throw new ApiError(400, "code_expired", "This code has expired. Ask for a new one.");
  }
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    throw new ApiError(429, "too_many_attempts", "Too many wrong tries. Ask for a new code.");
  }
  if (!safeEqualHex(challenge.code_hash, codeHash(phone, code))) {
    const { rows: updated } = await query<{ attempts: number }>(
      `UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts`,
      [challenge.id],
    );
    const left = OTP_MAX_ATTEMPTS - updated[0].attempts;
    throw new ApiError(400, "wrong_code", left > 0 ? `That code is wrong. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong tries. Ask for a new code.", { attempts_left: left });
  }
  // Consume atomically so the same code can't be used twice.
  const { rowCount } = await query(
    `UPDATE otp_challenges SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL`,
    [challenge.id],
  );
  if (rowCount !== 1) throw new ApiError(400, "code_expired", "This code has already been used. Ask for a new one.");
  return challenge.purpose;
}
