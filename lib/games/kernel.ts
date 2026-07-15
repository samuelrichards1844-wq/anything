import { createClient } from "@supabase/supabase-js";
import { GameAction, GamePlayer, ActionResult, ActionError } from "./types";
import { getGame } from "./registry";

// Self-register all game definitions at boot
import "./definitions/trivia-duel";
import "./definitions/anagrams";
import "./definitions/word-grid";
import "./definitions/word-builder";
import "./definitions/chess";
import "./definitions/whot";
import "./definitions/ludo";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const MAX_CAS_RETRIES = 3;

export interface KernelResult {
  ok:          boolean;
  error?:      string;
  newStatus?:  string;
  results?:    unknown[];
  retries?:    number;
}

export async function processAction(
  challengeId: string,
  action:      GameAction
): Promise<KernelResult> {
  for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt++) {
    // 1. Fetch current challenge state
    const { data: challenge, error: fetchErr } = await supabaseAdmin
      .from("game_challenges")
      .select(`
        id, game_type_id, status, game_state, state_version, config,
        game_challenge_players (user_id, status, joined_at)
      `)
      .eq("id", challengeId)
      .single();

    if (fetchErr || !challenge) {
      return { ok: false, error: "Challenge not found" };
    }

    if (!["open", "locked", "in_progress"].includes(challenge.status)) {
      return { ok: false, error: `Challenge is ${challenge.status}` };
    }

    const def = getGame(challenge.game_type_id);
    if (!def) {
      return { ok: false, error: `Unknown game type: ${challenge.game_type_id}` };
    }

    // Build player list from joined rows
    const players: GamePlayer[] = (challenge.game_challenge_players ?? [])
      .filter((p: { status: string }) => p.status !== "left")
      .map((p: { user_id: string; joined_at: string; status: string }) => ({
        userId:    p.user_id,
        name:      "",
        avatarUrl: null,
        joinedAt:  p.joined_at,
        status:    p.status as GamePlayer["status"],
      }));

    // 2. Optional async validation (word games: dictionary + structural checks)
    if (def.asyncValidate) {
      const validation = await def.asyncValidate(
        challenge.game_state ?? {},
        action,
        players
      );
      if (!validation.ok) {
        return { ok: false, error: validation.reason };
      }
    }

    // 3. Process action through game definition (synchronous)
    const outcome = def.processAction(
      challenge.game_state ?? {},
      action,
      players
    ) as ActionResult<unknown> | ActionError;

    if (!outcome.ok) {
      return { ok: false, error: outcome.error };
    }

    // 4. CAS write via DB function
    const endedAt =
      outcome.status === "completed" || outcome.status === "cancelled"
        ? new Date().toISOString()
        : null;
    const startedAt = outcome.status === "in_progress" ? new Date().toISOString() : null;

    const { data: casOk, error: casErr } = await supabaseAdmin
      .rpc("cas_game_state", {
        p_challenge_id:  challengeId,
        p_expected_ver:  challenge.state_version,
        p_new_state:     outcome.newState,
        p_new_status:    outcome.status,
        p_started_at:    startedAt,
        p_ended_at:      endedAt,
      });

    if (casErr) {
      return { ok: false, error: casErr.message };
    }

    if (!casOk) {
      // Another write raced us — retry
      continue;
    }

    // 5. Persist events
    if (outcome.events.length > 0) {
      await supabaseAdmin.from("game_events").insert(
        outcome.events.map(ev => ({
          challenge_id: challengeId,
          user_id:      action.userId,
          event_type:   ev.eventType,
          payload:      ev.payload,
        }))
      );
    }

    // 6. Update player final scores if game completed
    if (outcome.status === "completed" && outcome.results?.length) {
      for (const r of outcome.results) {
        await supabaseAdmin
          .from("game_challenge_players")
          .update({ final_score: r.score, final_rank: r.rank })
          .eq("challenge_id", challengeId)
          .eq("user_id",      r.userId);
      }
    }

    return {
      ok:        true,
      newStatus: outcome.status,
      results:   outcome.results,
      retries:   attempt,
    };
  }

  return { ok: false, error: "Concurrent write conflict — please retry" };
}
