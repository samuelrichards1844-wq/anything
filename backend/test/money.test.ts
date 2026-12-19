// 2.0 money modules end to end through the gateway: loans, ajo, dues, ledger.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { app } from "../src/app";
import { SESSION_COOKIE } from "../src/lib/config";
import { hmac } from "../src/lib/crypto";
import { closePool, query } from "../src/lib/db";

let server: Server;
let base = "";
const sfx = String(Date.now()).slice(-6);
const U: Record<string, { id: string; token: string }> = {};
let communityId = "";

async function makeUser(key: string, n: number, extra: { role?: string; tier?: string }) {
  const { rows } = await query<{ id: string }>(
    `INSERT INTO users (phone, full_name, username, date_of_birth, onboarding_step, market_role)
     VALUES ($1, $2, $3, '1990-01-15', 'done', $4) RETURNING id`,
    [`+234814${sfx}${n}`, `${key} Person`, `${key}${sfx}`, extra.role ?? null]);
  if (extra.tier) await query(`UPDATE profiles SET role = $2 WHERE id = $1`, [rows[0].id, extra.tier]);
  const token = `money-${key}-${sfx}-padding-padding-padding`;
  await query(`INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 day')`, [rows[0].id, hmac(`session:${token}`)]);
  U[key] = { id: rows[0].id, token };
}

async function call(who: string, path: string, body: unknown) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (who === "service") headers["x-service-key"] = process.env.SERVICE_KEY!;
  else headers.cookie = `${SESSION_COOKIE}=${U[who].token}`;
  const r = await fetch(base + path, { method: "POST", headers, body: JSON.stringify(body) });
  return (await r.json()) as { data: any; error: any; count: number | null };
}
const rpc = (who: string, fn: string, args: Record<string, unknown>) => call(who, `/db/rpc/${fn}`, { args });
const select = (who: string, table: string, extra: Record<string, unknown> = {}) => call(who, "/db/query", { table, op: "select", ...extra });
const balance = async (key: string) =>
  (await query<{ a: string; l: string }>(`SELECT wallet_balance a, balance_locked l FROM profiles WHERE id = $1`, [U[key].id])).rows[0];

beforeAll(async () => {
  await new Promise<void>((r) => { server = app.listen(0, () => r()); });
  const a = server.address();
  base = `http://127.0.0.1:${typeof a === "object" && a ? a.port : 0}`;
  await makeUser("lender", 1, { role: "lender" });
  await makeUser("borrower", 2, { role: "borrower" });
  await makeUser("mod", 3, { tier: "reliable" });
  for (let i = 4; i <= 8; i++) await makeUser(`m${i}`, i, { tier: "reliable" });
  const { rows } = await query<{ id: string }>(
    `INSERT INTO sub_communities (name, community_code, join_mode) VALUES ($1, $2, 'open') RETURNING id`, [`Money St ${sfx}`, `MNY${sfx}`]);
  communityId = rows[0].id;
  for (const k of ["borrower", "mod", "m4", "m5", "m6", "m7", "m8"]) {
    await rpc("service", "add_member_to_community", { p_user_id: U[k].id, p_community_id: communityId, p_role: k === "mod" ? "admin" : "member" });
  }
  for (const k of Object.keys(U)) await rpc("service", "credit_wallet", { p_user_id: U[k].id, p_amount: 500000 });
});

afterAll(async () => {
  const ids = Object.values(U).map((u) => u.id);
  // The ledger is append-only; tests leave their rows (amounts net to zero per journal).
  await query(`ALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_append_only`);
  await query(`ALTER TABLE ledger_journals DISABLE TRIGGER ledger_journals_append_only`);
  await query(`DELETE FROM ledger_entries WHERE journal_id IN (SELECT journal_id FROM ledger_entries WHERE user_id = ANY($1))`, [ids]);
  await query(`DELETE FROM ledger_journals j WHERE NOT EXISTS (SELECT 1 FROM ledger_entries e WHERE e.journal_id = j.id)`);
  await query(`ALTER TABLE ledger_entries ENABLE TRIGGER ledger_entries_append_only`);
  await query(`ALTER TABLE ledger_journals ENABLE TRIGGER ledger_journals_append_only`);
  await query(`DELETE FROM loans WHERE lender_id = ANY($1) OR borrower_id = ANY($1)`, [ids]);
  await query(`DELETE FROM loan_offers WHERE lender_id = ANY($1)`, [ids]);
  await query(`DELETE FROM ajo_groups WHERE community_id = $1`, [communityId]);
  await query(`DELETE FROM users WHERE id = ANY($1)`, [ids]);
  await query(`DELETE FROM sub_communities WHERE id = $1`, [communityId]);
  server.close();
  await closePool();
});

describe("loan market", () => {
  let offerId = "";
  let loanId = "";

  test("borrowers cannot post ads; rate cap is enforced", async () => {
    const terms = [{ days: 30, rate: 5 }, { days: 60, rate: 9 }];
    const no = await rpc("borrower", "loan_offer_create", { p_min: 10000, p_max: 100000, p_terms: terms, p_total: 200000 });
    expect(no.data.success).toBe(false);
    const greedy = await rpc("lender", "loan_offer_create", { p_min: 10000, p_max: 100000, p_terms: [{ days: 30, rate: 25 }], p_total: 200000 });
    expect(greedy.data.error).toContain("at most");
    const ok = await rpc("lender", "loan_offer_create", { p_min: 10000, p_max: 100000, p_terms: terms, p_total: 200000, p_repayment_every: 30 });
    expect(ok.data.success).toBe(true);
    offerId = ok.data.offer_id;
    expect(await balance("lender")).toEqual({ a: "300000.00", l: "200000.00" });
  });

  test("offers are anonymous and the borrower sees a full quote", async () => {
    const offers = await select("borrower", "market_offers", { select: "*", filters: [{ col: "id", op: "eq", value: offerId }] });
    expect(offers.data[0].lender_handle).toBe(`lender${sfx}`);
    expect(offers.data[0]).not.toHaveProperty("lender_id");
    const direct = await select("borrower", "loan_offers");
    expect(direct.error?.code).toBe("42501");
    const q = await rpc("borrower", "loan_quote", { p_offer_id: offerId, p_amount: 80000, p_days: 60 });
    expect(q.data.interest).toBe(7200);
    expect(q.data.instalments).toBe(2);
    expect(q.data.total).toBe(80000 + 7200 + 360);
  });

  test("request, approve, sign, pay out, repay", async () => {
    const big = await rpc("borrower", "loan_request", { p_offer_id: offerId, p_amount: 90000, p_days: 60 });
    expect(big.data.error).toContain("Newcomer"); // Newcomer tier limit ₦50,000
    const req = await rpc("borrower", "loan_request", { p_offer_id: offerId, p_amount: 40000, p_days: 60, p_purpose: "Business stock" });
    expect(req.data.status).toBe("requested");
    loanId = req.data.loan_id;
    const stranger = await rpc("borrower", "loan_respond", { p_loan_id: loanId, p_accept: true });
    expect(stranger.data.success).toBe(false);
    const seen = await select("lender", "my_loans", { select: "number, other_handle, borrower_loans_repaid, purpose", filters: [{ col: "id", op: "eq", value: loanId }], single: "single" });
    expect(seen.data.other_handle).toBe(`borrower${sfx}`);
    expect(seen.data.purpose).toBe("Business stock");
    expect((await rpc("lender", "loan_respond", { p_loan_id: loanId, p_accept: true })).data.success).toBe(true);
    expect((await rpc("borrower", "loan_sign", { p_loan_id: loanId })).data.success).toBe(true);
    expect((await balance("borrower")).a).toBe("540000.00");
    expect((await balance("lender")).l).toBe("160000.00");
    const sched = await select("borrower", "loan_instalments", { filters: [{ col: "loan_id", op: "eq", value: loanId }], order: [{ col: "n" }] });
    expect(sched.data).toHaveLength(2);

    const total = 40000 + 3600 + 180;
    const r1 = await rpc("borrower", "loan_repay", { p_loan_id: loanId, p_amount: 10000, p_key: `rep-${sfx}` });
    const dup = await rpc("borrower", "loan_repay", { p_loan_id: loanId, p_amount: 10000, p_key: `rep-${sfx}` });
    expect(r1.data.success).toBe(true);
    expect(dup.data.duplicate).toBe(true);
    const r2 = await rpc("borrower", "loan_repay", { p_loan_id: loanId });
    expect(r2.data.left).toBe(0);
    const loan = await select("borrower", "my_loans", { select: "status, repaid", filters: [{ col: "id", op: "eq", value: loanId }], single: "single" });
    expect(loan.data).toEqual({ status: "repaid", repaid: total });
    // Lender got principal + interest minus their half of the platform fee.
    expect(Number((await balance("lender")).a)).toBeCloseTo(300000 + total - 360, 2);
  });

  test("the tier sets the limit, and progress shows what's left", async () => {
    const prog = await rpc("borrower", "get_tier_progress", {});
    expect(prog.data.tier).toBe("newcomer");
    expect(prog.data.next_tier).toBe("contributor");
    expect(prog.data.limit).toBe(50000);
    expect(prog.data.checks.length).toBeGreaterThanOrEqual(4);
    await query(`UPDATE profiles SET role = 'reliable' WHERE id = $1`, [U.borrower.id]);
    const r = await rpc("borrower", "loan_request", { p_offer_id: offerId, p_amount: 90000, p_days: 60 });
    expect(r.data.status).toBe("requested"); // Reliable: up to ₦300,000
    expect((await rpc("borrower", "loan_cancel", { p_loan_id: r.data.loan_id })).data.success).toBe(true);
    // Health below 50 moves a member down one tier on the nightly review.
    await query(`UPDATE profiles SET account_health = 40 WHERE id = $1`, [U.borrower.id]);
    expect((await rpc("service", "check_role_upgrade", { p_user_id: U.borrower.id })).data).toBe("contributor");
  });

  test("ending an ad unlocks the unused money", async () => {
    await rpc("lender", "loan_offer_set_status", { p_offer_id: offerId, p_status: "ended" });
    expect((await balance("lender")).l).toBe("0.00");
  });
});

describe("ajo", () => {
  test("create, join, start, pay a round, payout", async () => {
    const first = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const g = await rpc("mod", "ajo_create", { p_name: "Big Ajo", p_amount: 10000, p_frequency: "weekly", p_slots: 3, p_first_due: first });
    expect(g.data.success).toBe(true);
    const id = g.data.group_id;
    expect((await rpc("m4", "ajo_join", { p_group_id: id })).data.success).toBe(true);
    expect((await rpc("m5", "ajo_join", { p_group_id: id })).data.success).toBe(true);
    expect((await rpc("m6", "ajo_join", { p_group_id: id })).data.error).toBe("This group is full");
    const notOwner = await rpc("m4", "ajo_start", { p_group_id: id, p_order: [U.m4.id, U.mod.id, U.m5.id] });
    expect(notOwner.data.success).toBe(false);
    expect((await rpc("mod", "ajo_start", { p_group_id: id, p_order: [U.m4.id, U.mod.id, U.m5.id] })).data.success).toBe(true);
    for (const k of ["mod", "m4", "m5"]) expect((await rpc(k, "ajo_pay", { p_group_id: id })).data.success).toBe(true);
    // m4 receives 30,000 less 1% fee, after paying 10,000 in.
    expect(Number((await balance("m4")).a)).toBe(500000 - 10000 + 29700);
    const grp = await select("m4", "ajo_groups", { select: "current_cycle, status, ajo_members(user_id, slot)", filters: [{ col: "id", op: "eq", value: id }], single: "single" });
    expect(grp.data.current_cycle).toBe(2);
    expect(grp.data.ajo_members).toHaveLength(3);
  });
});

describe("dues and community wallet", () => {
  test("collections, receipts and a withdrawal with votes", async () => {
    const notMod = await rpc("m4", "collection_create", { p_title: "Security levy", p_amount: 5000 });
    expect(notMod.data.success).toBe(false);
    const c = await rpc("mod", "collection_create", { p_title: "Security levy", p_amount: 5000 });
    expect(c.data.success).toBe(true);
    const partial = await rpc("m4", "collection_pay", { p_collection_id: c.data.collection_id, p_amount: 2000 });
    expect(partial.data.error).toContain("full payment");
    for (const k of ["m4", "m5", "m6", "m7", "m8"]) {
      const p = await rpc(k, "collection_pay", { p_collection_id: c.data.collection_id });
      expect(p.data.receipt_no).toMatch(/^RCPT-/);
    }
    const wallet = await select("m4", "sub_communities", { select: "wallet_balance", filters: [{ col: "id", op: "eq", value: communityId }], single: "single" });
    expect(wallet.data.wallet_balance).toBe(25000);
    const w = await rpc("mod", "community_withdrawal_request", { p_amount: 20000, p_purpose: "Gate repairs" });
    expect(w.data.success).toBe(true);
    for (const k of ["m4", "m5", "m6", "m7"]) await rpc(k, "community_withdrawal_vote", { p_withdrawal_id: w.data.withdrawal_id, p_support: true });
    // Still needs a moderator: the requester cannot vote.
    expect((await rpc("mod", "community_withdrawal_vote", { p_withdrawal_id: w.data.withdrawal_id, p_support: true })).data.success).toBe(false);
    const st = await select("m4", "community_withdrawals", { select: "status", filters: [{ col: "id", op: "eq", value: w.data.withdrawal_id }], single: "single" });
    expect(st.data.status).toBe("open");
  });
});

describe("ledger", () => {
  test("every journal balances and cached balances match the entries", async () => {
    const { rows: unbalanced } = await query(`SELECT journal_id FROM ledger_entries GROUP BY journal_id HAVING sum(amount) <> 0`);
    expect(unbalanced).toHaveLength(0);
    const ids = Object.values(U).map((u) => u.id);
    const { rows } = await query<{ id: string; cached: string; ledger: string }>(
      `SELECT p.id, p.wallet_balance::text cached,
              coalesce((SELECT sum(amount) FROM ledger_entries e WHERE e.account = 'user:' || p.id || ':available'), 0)::numeric(14,2)::text ledger
         FROM profiles p WHERE p.id = ANY($1)`, [ids]);
    for (const r of rows) expect(r.ledger).toBe(r.cached);
    const tamper = await query(`UPDATE ledger_entries SET amount = amount WHERE false`).then(() => "ok", (e) => e.message);
    expect(tamper).toBe("ok");
    const blocked = await query(`DELETE FROM ledger_entries WHERE id = (SELECT max(id) FROM ledger_entries)`).then(() => "ok", (e) => e.message);
    expect(blocked).toContain("append-only");
  });
});
