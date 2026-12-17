import { Router } from "express";
import { query, transaction } from "../lib/db";
import { ApiError } from "../lib/errors";
import { requireSession } from "../lib/session";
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
    const { rows } = await db.query<{ id: string; join_mode: string; is_suggested: boolean }>(
      inviteCode
        ? `SELECT id, join_mode, is_suggested FROM communities WHERE invite_code = $1 FOR UPDATE`
        : `SELECT id, join_mode, is_suggested FROM communities WHERE id::text = $1 FOR UPDATE`,
      [inviteCode || communityId],
    );
    const community = rows[0];
    if (!community) {
      throw new ApiError(404, "community_not_found", inviteCode ? "We couldn't find a community with that code." : "Community not found.");
    }
    if (!inviteCode && community.join_mode === "invite") {
      throw new ApiError(403, "invite_only", "This community is invite only. Ask an admin for the code.");
    }
    // A valid invite code admits you straight away; otherwise approval communities need a request.
    const status = inviteCode || community.join_mode === "open" ? "active" : "pending";
    const inserted = await db.query(
      `INSERT INTO community_memberships (user_id, community_id, status) VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO NOTHING`,
      [req.userId, community.id, status],
    );
    if (!inserted.rowCount) {
      throw new ApiError(409, "already_in_community", "You already belong to a community. Leave it first to join another.");
    }
    if (status === "active") {
      await db.query(`UPDATE communities SET member_count = member_count + 1 WHERE id = $1`, [community.id]);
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
