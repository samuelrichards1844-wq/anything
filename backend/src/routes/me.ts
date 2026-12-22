import { Router } from "express";
import { query, transaction } from "../lib/db";
import { ApiError } from "../lib/errors";
import { endSession, requireSession } from "../lib/session";
import { loadMe } from "../lib/users";
import { normalizeFullName, normalizeUsername, oneOf, validateDateOfBirth } from "../lib/validate";

export const me = Router();
me.use(requireSession);

me.get("/", async (req, res) => {
  const data = await loadMe(req.userId!);
  if (!data) throw new ApiError(401, "unauthenticated", "Log in to continue.");
  res.json(data);
});

/** Sign-up step 3: name (as on BVN), date of birth, username, birthday visibility. */
me.put("/profile", async (req, res) => {
  const fullName = normalizeFullName(req.body?.full_name);
  const dob = validateDateOfBirth(req.body?.date_of_birth);
  const username = normalizeUsername(req.body?.username);
  const visibility = oneOf(
    req.body?.birthday_visibility ?? "communities",
    ["everyone", "communities", "only_me"] as const,
    "invalid_visibility",
    "Choose who can see your birthday.",
  );

  try {
    const { rowCount } = await query(
      `UPDATE users
          SET full_name = $2, date_of_birth = $3, username = $4, birthday_visibility = $5,
              onboarding_step = 'community', updated_at = now()
        WHERE id = $1 AND onboarding_step = 'profile'`,
      [req.userId, fullName, dob, username, visibility],
    );
    if (!rowCount) {
      throw new ApiError(409, "profile_locked", "Your details are already saved. Contact support to change your name or date of birth.");
    }
  } catch (err: any) {
    if (err?.code === "23505") throw new ApiError(409, "username_taken", "This username is taken");
    throw err;
  }
  res.json(await loadMe(req.userId!));
});

/** Sign-up step 4 (optional). */
me.post("/community/skip", async (req, res) => {
  await query(
    `UPDATE users SET onboarding_step = 'market_role', updated_at = now() WHERE id = $1 AND onboarding_step = 'community'`,
    [req.userId],
  );
  res.json(await loadMe(req.userId!));
});

/** Join by invite code or by picking a suggested community. Open communities join at once; others create a request. */
me.post("/community", async (req, res) => {
  const inviteCode = typeof req.body?.invite_code === "string" ? req.body.invite_code.trim().toUpperCase() : "";
  const communityId = typeof req.body?.community_id === "string" ? req.body.community_id : "";
  if (!inviteCode && !communityId) throw new ApiError(400, "missing_community", "Enter an invite code.");

  await transaction(async (db) => {
    const { rows } = await db.query<{ id: string; join_mode: string }>(
      inviteCode
        ? `SELECT id, join_mode FROM sub_communities WHERE upper(community_code) = $1 AND is_active FOR UPDATE`
        : `SELECT id, join_mode FROM sub_communities WHERE id::text = $1 AND is_active FOR UPDATE`,
      [inviteCode || communityId],
    );
    const community = rows[0];
    if (!community) {
      throw new ApiError(404, "community_not_found", inviteCode ? "We couldn't find a community with that code." : "Community not found.");
    }
    if (!inviteCode && community.join_mode === "invite") {
      throw new ApiError(403, "invite_only", "This community is invite only. Ask an admin for the code.");
    }
    const { rows: current } = await db.query(`SELECT 1 FROM community_members WHERE user_id = $1`, [req.userId]);
    const { rows: pending } = await db.query(
      `SELECT 1 FROM community_join_requests WHERE user_id = $1 AND status = 'pending'`, [req.userId]);
    if (current.length || pending.length) {
      throw new ApiError(409, "already_in_community", "You already belong to a community. Leave it first to join another.");
    }
    // A valid invite code admits you straight away; approval communities get a join request for the mods.
    if (inviteCode || community.join_mode === "open") {
      const { rows: joined } = await db.query<{ r: { success: boolean; error?: string } }>(
        `SELECT add_member_to_community($1, $2) AS r`, [req.userId, community.id]);
      if (!joined[0].r.success) throw new ApiError(409, "join_failed", joined[0].r.error ?? "Could not join this community.");
    } else {
      await db.query(
        `INSERT INTO community_join_requests (community_id, user_id, status) VALUES ($1, $2, 'pending')
         ON CONFLICT (community_id, user_id) DO UPDATE SET status = 'pending', updated_at = now()`,
        [community.id, req.userId],
      );
    }
    await db.query(
      `UPDATE users SET onboarding_step = 'market_role', updated_at = now() WHERE id = $1 AND onboarding_step = 'community'`,
      [req.userId],
    );
  });
  res.json(await loadMe(req.userId!));
});

/** Market role screen. role=null skips it for now (the close button). */
me.put("/market-role", async (req, res) => {
  const raw = req.body?.role ?? null;
  const role = raw === null ? null : oneOf(raw, ["borrower", "lender", "business_lender"] as const, "invalid_role", "Choose a role.");
  if (role) {
    // "Changing your role later can only be done through support."
    const { rowCount } = await query(
      `UPDATE users SET market_role = $2, updated_at = now() WHERE id = $1 AND market_role IS NULL`,
      [req.userId, role],
    );
    if (!rowCount) {
      const { rows } = await query<{ market_role: string | null }>(`SELECT market_role FROM users WHERE id = $1`, [req.userId]);
      if (rows[0]?.market_role && rows[0].market_role !== role) {
        throw new ApiError(409, "role_locked", "Your role is already set. Changing it goes through support.");
      }
    }
  }
  await query(
    `UPDATE users SET onboarding_step = 'done', updated_at = now() WHERE id = $1 AND onboarding_step IN ('market_role', 'community')`,
    [req.userId],
  );
  res.json(await loadMe(req.userId!));
});

/** Delete the account: needs an empty wallet. Anonymises it, ends every session, frees the phone number. */
me.post("/delete", async (req, res) => {
  if (req.body?.confirmation !== "DELETE MY ACCOUNT") {
    throw new ApiError(400, "confirmation_mismatch", "Type DELETE MY ACCOUNT to confirm.");
  }
  await transaction(async (db) => {
    const { rows } = await db.query<{ wallet_balance: string | null }>(
      `SELECT wallet_balance FROM profiles WHERE id = $1 FOR UPDATE`, [req.userId]);
    const balance = Number(rows[0]?.wallet_balance ?? 0);
    if (balance > 0) {
      throw new ApiError(409, "wallet_not_empty",
        `Please withdraw your wallet balance of ₦${balance.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} before deleting your account.`);
    }
    // The users -> profiles sync trigger carries these into profiles.
    await db.query(
      `UPDATE users SET phone = NULL, full_name = 'Deleted User', username = 'deleted_' || left(id::text, 8),
              date_of_birth = NULL, deleted_at = now(), updated_at = now()
        WHERE id = $1`, [req.userId]);
    await db.query(`UPDATE profiles SET avatar_url = NULL, deleted_at = now() WHERE id = $1`, [req.userId]);
    await db.query(`UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [req.userId]);
  });
  await endSession(req, res);
  res.json({ success: true });
});
