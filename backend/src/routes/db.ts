import { Router } from "express";
import { asCaller, runPlan, runRpc, toDbError, type Plan } from "../db/gateway";
import { resolveCaller } from "../lib/caller";
import { query, transaction } from "../lib/db";

// The data API the frontend client talks to. Errors come back in the body (status 200)
// in the same { data, error, count, status } shape the old client returned.
export const db = Router();

// Refused queries (bad column, permission denied) are logged in development so schema gaps show up.
const DEV_LOG = process.env.NODE_ENV !== "production";

db.post("/query", async (req, res) => {
  const caller = await resolveCaller(req);
  try {
    const plan = req.body as Plan;
    const result = await transaction(async (client) => {
      await asCaller(client, caller);
      return runPlan(client, plan, caller);
    });
    res.json(result);
  } catch (err) {
    const { status, ...error } = toDbError(err);
    if (status >= 500) console.error("[db] query failed", err);
    else if (DEV_LOG) console.warn(`[db] ${(req.body as Plan)?.op ?? "?"} ${(req.body as Plan)?.table ?? "?"} (${caller.kind}): ${error.message}`);
    res.json({ data: null, error, count: null, status });
  }
});

db.post("/rpc/:fn", async (req, res) => {
  const caller = await resolveCaller(req);
  try {
    const result = await transaction(async (client) => {
      await asCaller(client, caller);
      return runRpc(client, String(req.params.fn), (req.body?.args ?? {}) as Record<string, unknown>);
    });
    res.json(result);
  } catch (err) {
    const { status, ...error } = toDbError(err);
    if (status >= 500) console.error(`[db] rpc ${req.params.fn} failed`, err);
    else if (DEV_LOG) console.warn(`[db] rpc ${req.params.fn} (${caller.kind}): ${error.message}`);
    res.json({ data: null, error, count: null, status });
  }
});

const WATCHED = new Set(["community_messages", "direct_messages", "message_reactions", "poll_votes", "notifications",
  "profiles", "transactions", "birthday_progress", "game_challenges", "game_events", "game_challenge_players",
  "ajo_contributions", "collection_payments", "loan_events"]);
const PRIVATE_FEED = new Set(["direct_messages", "notifications", "transactions"]);
let pollsSincePrune = 0;

/**
 * Live updates. Body: { since: number | null, tables: string[] }. Returns the rows that
 * changed after `since`, read as the caller (so access rules apply), and the next cursor.
 */
db.post("/changes", async (req, res) => {
  const caller = await resolveCaller(req);
  if (caller.kind === "anon") {
    res.json({ cursor: null, changes: [] });
    return;
  }
  const tables = (Array.isArray(req.body?.tables) ? req.body.tables : []).map(String).filter((t: string) => WATCHED.has(t));
  const since = Number(req.body?.since);
  if (++pollsSincePrune >= 50) {
    pollsSincePrune = 0;
    await query(`DELETE FROM change_log WHERE created_at < now() - interval '15 minutes'`);
  }
  if (!Number.isFinite(since) || since <= 0 || !tables.length) {
    const { rows } = await query<{ id: string | null }>(`SELECT max(id)::text AS id FROM change_log`);
    res.json({ cursor: Number(rows[0].id ?? 0), changes: [] });
    return;
  }
  const { rows: log } = await query<{ id: string; table_name: string; op: string; pk: Record<string, unknown>; old_keys: Record<string, unknown> | null }>(
    `SELECT id::text, table_name, op, pk, old_keys FROM change_log
      WHERE id > $1 AND table_name = ANY($2) ORDER BY id LIMIT 500`,
    [since, tables],
  );
  const cursor = log.length ? Number(log[log.length - 1].id) : since;
  // Re-read inserted / updated rows as the caller; rows they cannot see drop out.
  const byTable = new Map<string, typeof log>();
  for (const c of log) if (c.op !== "DELETE") byTable.set(c.table_name, [...(byTable.get(c.table_name) ?? []), c]);
  const visible = new Map<string, Record<string, unknown>>();
  await transaction(async (client) => {
    await asCaller(client, caller);
    for (const [table, changes] of byTable) {
      const pkCols = Object.keys(changes[0].pk);
      const filters = pkCols.length === 1
        ? [{ col: pkCols[0], op: "in", value: [...new Set(changes.map((c) => String(c.pk[pkCols[0]])))] }]
        : [{ or: changes.map((c) => `and(${pkCols.map((k) => `${k}.eq.${c.pk[k]}`).join(",")})`).join(",") }];
      const result = await runPlan(client, { table, op: "select", select: "*", filters }, caller);
      for (const row of (result.data ?? []) as Record<string, unknown>[]) {
        visible.set(`${table}:${pkCols.map((k) => row[k]).join("|")}`, row);
      }
    }
  });
  const changes = log.flatMap((c) => {
    const key = `${c.table_name}:${Object.values(c.pk).join("|")}`;
    if (c.op === "DELETE") {
      // Deletes only reveal ids; for private tables, only to the people involved.
      const k = c.old_keys ?? {};
      if (PRIVATE_FEED.has(c.table_name) && caller.kind === "user" &&
          ![k.user_id, k.sender_id, k.receiver_id].includes(caller.userId)) return [];
      return [{ table: c.table_name, eventType: c.op, new: {}, old: { ...c.pk, ...(c.old_keys ?? {}) } }];
    }
    const row = visible.get(key);
    return row ? [{ table: c.table_name, eventType: c.op, new: row, old: c.op === "UPDATE" ? { ...c.pk } : {} }] : [];
  });
  res.json({ cursor, changes });
});
