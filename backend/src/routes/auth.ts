import { Router } from "express";
import { query } from "../lib/db";
import { ApiError } from "../lib/errors";
import { issueOtp, verifyOtp, type OtpPurpose } from "../lib/otp";
import { clientIp, endSession, startSession } from "../lib/session";
import { loadMe } from "../lib/users";
import { maskPhone, normalizeNigerianPhone, normalizeUsername, oneOf } from "../lib/validate";

export const auth = Router();

/** Step 1: send a 6-digit code. purpose=signup creates the account on verify; login needs an existing one. */
auth.post("/otp/request", async (req, res) => {
  const phone = normalizeNigerianPhone(req.body?.phone);
  const purpose = oneOf<OtpPurpose>(req.body?.purpose ?? "signup", ["signup", "login"], "invalid_purpose", "Unknown purpose.");

  if (purpose === "login") {
    const { rowCount } = await query(`SELECT 1 FROM users WHERE phone = $1`, [phone]);
    if (!rowCount) {
      throw new ApiError(404, "no_account", "There's no account with this number. Create one instead.");
    }
  }

  const { resendIn, expiresIn, devCode } = await issueOtp(phone, purpose, clientIp(req));
  res.json({
    phone: maskPhone(phone),
    resend_in: resendIn,
    expires_in: expiresIn,
    // Only present while OTP_PROVIDER=dev (no SMS provider yet).
    ...(devCode ? { dev_code: devCode } : {}),
  });
});

/** Step 2: check the code, create the account if needed, start a session. */
auth.post("/otp/verify", async (req, res) => {
  const phone = normalizeNigerianPhone(req.body?.phone);
  const code = String(req.body?.code ?? "").trim();
  const purpose = await verifyOtp(phone, code);

  const { rows } = await query<{ id: string; created: boolean }>(
    `INSERT INTO users (phone, phone_verified_at, terms_accepted_at)
     VALUES ($1, now(), CASE WHEN $2 = 'signup' THEN now() END)
     ON CONFLICT (phone) DO UPDATE SET phone_verified_at = now(), updated_at = now()
     RETURNING id, (xmax = 0) AS created`,
    [phone, purpose],
  );
  if (purpose === "login" && rows[0].created) {
    // Account vanished between request and verify; don't silently create one from the login screen.
    await query(`DELETE FROM users WHERE id = $1`, [rows[0].id]);
    throw new ApiError(404, "no_account", "There's no account with this number. Create one instead.");
  }

  await startSession(req, res, rows[0].id);
  const me = await loadMe(rows[0].id);
  res.json({ ...me, is_new: rows[0].created });
});

auth.post("/logout", async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
});

auth.get("/username-available", async (req, res) => {
  try {
    const username = normalizeUsername(req.query.username);
    const { rowCount } = await query(`SELECT 1 FROM users WHERE username = $1`, [username]);
    res.json({ username, available: !rowCount, message: rowCount ? "This username is taken" : "This username is available" });
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) {
      res.json({ available: false, message: err.message });
      return;
    }
    throw err;
  }
});
