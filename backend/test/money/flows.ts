// @ts-nocheck: the body below is Samuel's untyped test, kept as written.
// Samuel's money flow test (supabase/tests/004_money.test.mjs) run against the Celeray backend schema:
// every backend migration on a throwaway local database, members acting as celeray_authenticated.
// Run through test/money.test.ts (bun test), or directly: bun test/money/flows.ts
import { Client } from "pg";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const base = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(base)) { console.error("money flows: needs a local DATABASE_URL"); process.exit(1); }
const NAME = "celeray_money_test";
const url = base.replace(/\/[^/?]+(\?|$)/, `/${NAME}$1`);
const admin = new Client({ connectionString: base.replace(/\/[^/?]+(\?|$)/, "/postgres$1") });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`);
await admin.query(`CREATE DATABASE ${NAME}`);
await admin.end();
const mig = spawnSync("bun", [join(import.meta.dir, "..", "..", "scripts", "migrate.ts")], { env: { ...process.env, DATABASE_URL: url }, encoding: "utf8" });
if (mig.status !== 0) { console.error(mig.stdout, mig.stderr); process.exit(1); }

const pg = new Client({ connectionString: url });
await pg.connect();
const db = {
  query: (sql, params = []) => pg.query(sql, params),
  exec: (sql) => pg.query(sql),
};
// The ported migrations the original test received as "extras" (it checks them for markers).
const migDir = join(import.meta.dir, "..", "..", "migrations");
const extras = readdirSync(migDir).filter(f => f >= "011").map(f => readFileSync(join(migDir, f), "utf8"));
const OPEN = true; // migration 015 (open market) is applied
let failures = 0;
const ok = (cond, msg) => { if (!cond) { failures++; console.log("  FAIL", msg); } else console.log("  ok  ", msg); };

const U = {
  mod: "00000000-0000-0000-0000-000000000001", a: "00000000-0000-0000-0000-000000000002",
  b: "00000000-0000-0000-0000-000000000003", c: "00000000-0000-0000-0000-000000000004",
  d: "00000000-0000-0000-0000-000000000005", admin: "00000000-0000-0000-0000-000000000006",
  lender: "00000000-0000-0000-0000-000000000007", bor: "00000000-0000-0000-0000-000000000008",
  outsider: "00000000-0000-0000-0000-000000000009",
};
const COMM = "10000000-0000-0000-0000-000000000001";

const people = [
  [U.mod, "mod", "reliable", 50000], [U.a, "ada", "reliable", 50000], [U.b, "bisi", "reliable", 50000],
  [U.c, "chidi", "champion", 50000], [U.d, "dayo", "reliable", 50000], [U.admin, "staff", "newcomer", 0],
  [U.lender, "adafunds", "champion", 300000], [U.bor, "kunle", "contributor", 1000], [U.outsider, "out", "odogwu", 1000],
];
let n = 0;
for (const [id, u] of people) {
  n++;
  await db.query(`INSERT INTO users (id, phone, full_name, username, onboarding_step)
                  VALUES ($1, $2, $3, $3, 'done')`, [id, `+23480300000${String(n).padStart(2, "0")}`, u]);
}
await db.query(`INSERT INTO sub_communities (id, name, community_code, mod_id) VALUES ($1, 'Allen Avenue', 'ALLEN1', $2)`, [COMM, U.mod]);
for (const [id, , role, balance] of people) {
  const inComm = id !== U.outsider;
  await db.query(`UPDATE profiles SET role = $2, wallet_balance = $3, account_health = 50, is_verified = true, is_admin = $4, community_id = $5 WHERE id = $1`,
    [id, role, balance, id === U.admin, inComm ? COMM : null]);
  if (inComm) await db.query(`INSERT INTO community_members (user_id, community_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [id, COMM, id === U.mod ? "owner" : "member"]);
}
await db.query(`UPDATE sub_communities SET member_count = 8 WHERE id = $1`, [COMM]);
await db.query(`INSERT INTO saved_bank_accounts (user_id, bank_name, bank_code, account_number, account_name) VALUES ($1, 'GTB', '058', '0123456789', 'Ada Funds')`, [U.lender]);
if (!(await db.query(`SELECT 1 FROM community_channels WHERE community_id = $1 AND name = 'general'`, [COMM])).rowCount) {
  await db.query(`INSERT INTO community_channels (community_id, name, type, position) VALUES ($1, 'general', 'text', 0)`, [COMM]);
}
console.log("schema ready");

async function as(user, sql, params = []) {
  await db.exec(`RESET ROLE`);
  await db.query(`SELECT set_config('request.user_id', $1, false)`, [user || ""]);
  await db.exec(`SET ROLE celeray_authenticated`);
  try { return (await db.query(sql, params)).rows; }
  finally { await db.exec(`RESET ROLE`); }
}
const call = async (user, fn, args = []) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await as(user, `SELECT ${fn}(${ph}) AS r`, args);
  return rows[0].r;
};
const bal = async (id) => (await db.query(`SELECT wallet_balance::numeric w, balance_locked::numeric l FROM profiles WHERE id=$1`, [id])).rows[0];
const wallet = async (id) => Number((await bal(id)).w);
const sys = async (sql, p = []) => (await db.query(sql, p)).rows;

console.log("\nSecurity");
for (const [sql, label] of [
  [`SELECT post_journal('x', null, 'x', '[{"account":"user:${U.a}:available","amount":1000000},{"account":"platform:fees","amount":-1000000}]'::jsonb)`, "members can't post to the ledger"],
  [`SELECT apply_pot('${U.a}', 'available', 1000000)`, "members can't change a balance directly"],
  [`SELECT ajo_pay_for('${COMM}', '${U.b}')`, "members can't pay ajo for someone else"],
  [`SELECT money_daily_run(true)`, "members can't run the daily job"],
  [`INSERT INTO community_collections (community_id, title, kind, amount) VALUES ('${COMM}', 'x', 'levy', 100)`, "members can't insert collections"],
  [`SELECT * FROM loans`, "members can't read the loans table directly"],
  [`UPDATE loan_offers SET available_amount = 1`, "members can't edit offers"],
]) {
  let denied = false;
  try { await as(U.a, sql); } catch (e) { denied = /permission denied/i.test(e.message); if (!denied) console.log("   ", e.message); }
  ok(denied, label);
}

console.log("\nContributions: community collections");
let r = await call(U.a, "collection_create", ["Security levy", "levy", 5000, false, null, null, null, null]);
ok(r.success === false, "a member can't start a collection");
r = await call(U.mod, "collection_create", ["December security levy", "levy", 5000, false, null, null, null, null]);
ok(r.success, "the admin starts a ₦5,000 levy");
const levy = r.collection_id;
r = await call(U.a, "collection_pay", [levy, 2000, null, null]);
ok(r.success === false && /full payment/.test(r.error), "full-payment levy refuses a part payment");
r = await call(U.a, "collection_pay", [levy, null, null, null]);
ok(r.success && r.receipt_no, "Ada pays the levy and gets a receipt");
r = await call(U.a, "collection_pay", [levy, null, null, null]);
ok(r.success === false, "Ada can't pay the same levy twice");
r = await call(U.outsider, "collection_pay", [levy, null, null, null]);
ok(r.success === false, "someone outside the community can't pay");
let comm = (await sys(`SELECT wallet_balance FROM sub_communities WHERE id=$1`, [COMM]))[0];
ok(Number(comm.wallet_balance) === 5000, "community wallet holds ₦5,000");
ok(await wallet(U.a) === 45000, "Ada's wallet is ₦45,000");

r = await call(U.mod, "collection_create", ["Gate project", "project", 20000, true, 2000000, null, null, "New gate"]);
const gate = r.collection_id;
r = await call(U.b, "collection_pay", [gate, 8000, null, null]);
ok(r.success && Number(r.remaining) === 12000, "part payment on the gate project leaves ₦12,000");
r = await call(U.b, "collection_pay", [gate, 13000, null, null]);
ok(r.success === false, "can't overpay the project");
r = await call(U.b, "collection_pay", [gate, 60000, null, null]);
ok(r.success === false, "can't pay more than you have");

console.log("\nCelebrations: a collection that pays a member");
r = await call(U.mod, "collection_create", ["Ada's wedding", "wedding", null, true, null, null, U.a, null]);
ok(r.success, "the admin opens a wedding gift collection for Ada");
const wed = r.collection_id;
r = await call(U.mod, "collection_create", ["Bad", "levy", 1000, false, null, null, U.a, null]);
ok(r.success === false, "a levy can't pay a person");
r = await call(U.c, "collection_pay", [wed, 2500, "Congratulations!", null]);
ok(r.success, "Chidi gives ₦2,500");
ok(await wallet(U.a) === 47500, "Ada receives it straight away");
r = await call(U.a, "collection_pay", [wed, 1000, null, null]);
ok(r.success === false, "Ada can't gift herself");
const txTypes = (await sys(`SELECT type FROM transactions WHERE user_id=$1`, [U.a])).map(x => x.type);
ok(txTypes.includes("gift_received") && txTypes.includes("community_due"), "activity is logged (old type check dropped)");

console.log("\nContributions: voted withdrawal");
r = await call(U.mod, "community_withdrawal_request", [999999, "Too much", null]);
ok(r.success === false, "can't ask for more than the wallet holds");
r = await call(U.mod, "community_withdrawal_request", [10000, "Street light repairs", "Sparks Ltd"]);
ok(r.success && r.votes_needed === 4, "admin asks for ₦10,000; 4 votes needed");
const wd = r.withdrawal_id;
r = await call(U.mod, "community_withdrawal_vote", [wd, true]);
ok(r.success === false, "the requester can't vote");
r = await call(U.bor, "community_withdrawal_vote", [wd, true]);
ok(r.success === false, "a Contributor can't vote");
for (const u of [U.a, U.b, U.c, U.d]) await call(u, "community_withdrawal_vote", [wd, true]);
let w = (await sys(`SELECT status FROM community_withdrawals WHERE id=$1`, [wd]))[0];
ok(w.status === "open", "4 member votes but no moderator yet: still open");
const modBefore = await wallet(U.mod);
r = await call(U.admin, "community_withdrawal_vote", [wd, true]);
ok(r.success, "a Celeray admin signs as moderator");
w = (await sys(`SELECT status FROM community_withdrawals WHERE id=$1`, [wd]))[0];
ok(w.status === "approved", "approved");
ok(await wallet(U.mod) === modBefore + 10000, "money is in the requester's wallet");
comm = (await sys(`SELECT wallet_balance FROM sub_communities WHERE id=$1`, [COMM]))[0];
ok(Number(comm.wallet_balance) === 3000, "community wallet is ₦3,000");

console.log("\nAjo");
r = await call(U.a, "ajo_create", ["Big Ajo", 1000, "weekly", 3, new Date().toISOString().slice(0, 10), "any_member", 2, true]);
ok(r.success === false, "only admins start ajo groups");
r = await call(U.mod, "ajo_create", ["Big Ajo", 1000, "weekly", 3, new Date().toISOString().slice(0, 10), "any_member", 2, true]);
ok(r.success, "admin starts a 3-slot weekly ₦1,000 group");
const g = r.group_id;
ok((await call(U.a, "ajo_join", [g])).success, "Ada joins");
ok((await call(U.b, "ajo_join", [g])).success, "Bisi joins");
ok((await call(U.c, "ajo_join", [g])).success === false, "the group is full");
ok((await call(U.mod, "ajo_start", [g, `{${U.a},${U.b}}`])).success === false, "order must list everyone");
ok((await call(U.mod, "ajo_start", [g, `{${U.a},${U.b},${U.mod}}`])).success, "starts with order Ada, Bisi, admin");
const ada0 = await wallet(U.a);
for (const u of [U.a, U.b, U.mod]) await call(u, "ajo_pay", [g]);
ok(await wallet(U.a) === ada0 - 1000 + 2970, "Ada paid ₦1,000 and received ₦2,970 (1% fee)");
const cyc = (await sys(`SELECT current_cycle FROM ajo_groups WHERE id=$1`, [g]))[0];
ok(cyc.current_cycle === 2, "round 2 is open");
ok((await call(U.leaveTest ?? U.a, "ajo_leave", [g])).success === false, "can't leave a running group");

console.log("\nMarket");
r = await call(U.lender, "loan_offer_create", [5000, 100000, '[{"days":30,"rate":5},{"days":60,"rate":9}]', 200000, 15, 0.5, 10, "newcomer", 0, true]);
if (!OPEN) ok(r.success === false, "must choose lender role first");
else {
  ok(r.success, "anyone can post a loan ad, no lender role needed");
  ok((await call(U.lender, "loan_offer_set_status", [r.offer_id, "ended"])).success, "ending it unlocks the money");
  await sys("DELETE FROM loan_offers");
}
ok((await call(U.lender, "market_set_role", ["lender"])).success, "Ada Funds becomes a lender");
ok((await call(U.lender, "market_set_role", ["borrower"])).success === false, "role can't be changed by the member");
r = await call(U.lender, "loan_offer_create", [5000, 100000, '[{"days":30,"rate":15}]', 200000, 15, 0.5, 10, "newcomer", 0, true]);
ok(r.success === false, "rate above the cap is refused");
r = await call(U.lender, "loan_offer_create", [5000, 100000, '[{"days":30,"rate":5},{"days":60,"rate":9}]', 900000, 15, 0.5, 10, "newcomer", 0, true]);
ok(r.success === false && /Not enough/.test(r.error), "can't lock more than the wallet");
ok((await sys(`SELECT count(*)::int n FROM loan_offers`))[0].n === 0, "the failed ad left nothing behind");
r = await call(U.lender, "loan_offer_create", [5000, 100000, '[{"days":30,"rate":5},{"days":60,"rate":9}]', 200000, 15, 0.5, 10, "newcomer", 0, true]);
ok(r.success, "ad posted with ₦200,000 locked");
const offer = r.offer_id;
let lb = await bal(U.lender);
ok(Number(lb.w) === 100000 && Number(lb.l) === 200000, "lender: ₦100,000 available, ₦200,000 locked");

const offers = await as(U.bor, `SELECT id, lender_handle, available_amount FROM market_offers`);
ok(offers.length === 1 && offers[0].lender_handle === "adafunds", "the borrower sees the offer");
const q = await call(U.bor, "loan_quote", [offer, 80000, 60]);
ok(q.success && Number(q.total) === 87560 && q.instalments === 4, `quote: ₦87,560 in 4 payments (${q.total})`);
if (!OPEN) { r = await call(U.bor, "loan_request", [offer, 80000, 60, "Business stock"]); ok(r.success === false && r.error === "choose_role", "borrower must choose a role first"); }
await call(U.bor, "market_set_role", ["borrower"]);
r = await call(U.bor, "loan_request", [offer, 200000, 60, null]);
ok(r.success === false, "can't ask above the ad's range");
r = await call(U.bor, "loan_request", [offer, 80000, 60, "Business stock"]);
ok(r.success && r.status === "requested", "Kunle requests ₦80,000 for 60 days");
const loan = r.loan_id;
r = await call(U.bor, "loan_request", [offer, 10000, 30, null]);
ok(r.success === false, "no second request on the same offer while one waits");
ok((await call(U.bor, "loan_respond", [loan, true])).success === false, "the borrower can't approve their own request");
const rec = await call(U.lender, "loan_borrower_record", [loan]);
ok(rec.success && rec.username === "kunle" && !("full_name" in rec), "lender sees the record without the real name");
ok((await call(U.outsider, "loan_borrower_record", [loan])).success === false, "others can't see the record");
ok((await call(U.lender, "loan_respond", [loan, true])).success, "lender approves");
ok((await call(U.bor, "loan_sign", [loan])).success, "borrower signs");
ok(await wallet(U.bor) === 81000, "₦80,000 is in Kunle's wallet");
lb = await bal(U.lender);
ok(Number(lb.l) === 120000, "lender's locked pot fell to ₦120,000");
const inst = await sys(`SELECT n, due_date, amount FROM loan_instalments WHERE loan_id=$1 ORDER BY n`, [loan]);
ok(inst.length === 4 && inst.reduce((s, i) => s + Number(i.amount), 0) === 87560, "4 instalments add up to ₦87,560");
const mine = await as(U.bor, `SELECT my_side, next_due_amount, payoff_today, other_handle FROM my_loans`);
ok(mine.length === 1 && mine[0].my_side === "borrower" && Number(mine[0].next_due_amount) === 21890, `my_loans: next ₦21,890 (${mine[0].next_due_amount})`);
ok(Number(mine[0].payoff_today) < 87560, `pay-off today is cheaper (${mine[0].payoff_today})`);

await db.query(`UPDATE profiles SET wallet_balance = wallet_balance + 20000 WHERE id=$1`, [U.bor]); // top-up
r = await call(U.bor, "loan_repay", [loan, "next", null]);
ok(r.success && Number(r.paid) === 21890, "pays the next instalment");
const lenderAfter1 = await wallet(U.lender);
ok(lenderAfter1 > 100000 && lenderAfter1 < 100000 + 21890, `lender gets it less their fee (${lenderAfter1 - 100000})`);
r = await call(U.bor, "loan_repay", [loan, "payoff", null]);
ok(r.success && Number(r.saved) > 0, `pays off early and saves ₦${r.saved}`);
const done = (await sys(`SELECT status, repaid, total_due FROM loans WHERE id=$1`, [loan]))[0];
ok(done.status === "repaid", "loan is repaid");
const instAfter = await sys(`SELECT sum(amount) a, sum(paid) p, bool_and(paid_at IS NOT NULL) all_paid FROM loan_instalments WHERE loan_id=$1`, [loan]);
ok(Number(instAfter[0].a) === Number(instAfter[0].p) && instAfter[0].all_paid && Number(instAfter[0].p) === Number(done.repaid), "instalments match what was repaid");
ok((await call(U.bor, "loan_rate", [loan, 5, "{Fair terms,Flexible}", "Great"])).success, "borrower rates the lender");
const off2 = await as(U.bor, `SELECT lender_rating, lender_loans, lender_completed_pct FROM market_offers`);
ok(Number(off2[0].lender_rating) === 5 && off2[0].lender_completed_pct === 100, "the offer shows the rating and completion");
const health = (await sys(`SELECT account_health FROM profiles WHERE id=$1`, [U.bor]))[0].account_health;
ok(health === 52, "health went up 2 for repaying on time");

console.log("\nExpiry, ending an ad, daily run");
r = await call(U.bor, "loan_request", [offer, 10000, 30, null]);
const l2 = r.loan_id;
await db.query(`UPDATE loans SET respond_by = now() - interval '1 minute' WHERE id=$1`, [l2]);
const availBefore = Number((await sys(`SELECT available_amount FROM loan_offers WHERE id=$1`, [offer]))[0].available_amount);
ok((await call(U.lender, "loan_respond", [l2, true])).success === false, "a stale request can't be approved");
const availAfter = Number((await sys(`SELECT available_amount FROM loan_offers WHERE id=$1`, [offer]))[0].available_amount);
ok(availAfter === availBefore + 10000, "its money went back to the ad");

r = await call(U.bor, "loan_request", [offer, 20000, 30, null]);
const l3 = r.loan_id;
await call(U.lender, "loan_respond", [l3, true]);
await call(U.bor, "loan_sign", [l3]);
await db.query(`UPDATE loan_instalments SET due_date = CURRENT_DATE - 10 WHERE loan_id=$1`, [l3]);
await db.query(`UPDATE profiles SET wallet_balance = 0 WHERE id=$1`, [U.bor]);
await db.exec(`RESET ROLE`);
const run = (await sys(`SELECT money_daily_run(true) r`))[0].r;
ok(run.overdue === 1, "daily run marks the unpaid loan overdue");
const od = (await sys(`SELECT status, late_fees FROM loans WHERE id=$1`, [l3]))[0];
ok(od.status === "overdue" && Number(od.late_fees) > 0, `late fee added (₦${od.late_fees})`);
r = await call(U.bor, "loan_request", [offer, 5000, 30, null]);
ok(r.success === false && /overdue/.test(r.error), "can't borrow while overdue");
await db.query(`UPDATE profiles SET wallet_balance = 50000 WHERE id=$1`, [U.bor]);
const run2 = (await sys(`SELECT money_daily_run(true) r`))[0].r;
ok(run2.loan_payments === 1, "next run takes the payment from the wallet");
const again = (await sys(`SELECT money_daily_run() r`))[0].r;
ok(again.skipped === true, "a second call the same day does nothing");
const od2 = (await sys(`SELECT status FROM loans WHERE id=$1`, [l3]))[0];
ok(od2.status === "repaid", "overdue loan is cleared");
ok((await sys(`SELECT loan_restricted FROM profiles WHERE id=$1`, [U.bor]))[0].loan_restricted === false, "borrowing is unpaused");

r = await call(U.bor, "loan_request", [offer, 20000, 60, null]);
const l4 = r.loan_id;
await call(U.lender, "loan_respond", [l4, true]);
await call(U.bor, "loan_sign", [l4]);
await db.query(`UPDATE loan_instalments SET due_date = CURRENT_DATE - 10 WHERE loan_id=$1 AND n = 1`, [l4]);
await db.query(`UPDATE profiles SET wallet_balance = 0 WHERE id=$1`, [U.bor]);
await sys(`SELECT money_daily_run(true)`);
ok((await sys(`SELECT status FROM loans WHERE id=$1`, [l4]))[0].status === "overdue", "first payment missed: overdue");
await db.query(`UPDATE profiles SET wallet_balance = 50000 WHERE id=$1`, [U.bor]);
r = await call(U.bor, "loan_repay", [l4, "next", null]);
ok(r.success, `pays the missed instalment and late fee (₦${r.paid})`);
const l4s = (await sys(`SELECT status FROM loans WHERE id=$1`, [l4]))[0].status;
ok(l4s === "active", `back on track (${l4s})`);
ok((await sys(`SELECT loan_restricted FROM profiles WHERE id=$1`, [U.bor]))[0].loan_restricted === false, "borrowing resumes");
await call(U.bor, "loan_repay", [l4, "payoff", null]);

ok((await call(U.lender, "loan_offer_set_status", [offer, "ended"])).success, "lender ends the ad");
lb = await bal(U.lender);
ok(Number(lb.l) === 0, "nothing left locked");

if (extras.some(x => x.includes("loan_ask_create"))) {
  console.log("\nLoan requests");
  const C = U.c, O = U.outsider;
  await db.query(`INSERT INTO saved_bank_accounts (user_id, bank_name, bank_code, account_number, account_name) VALUES ($1,'GTB','058','0123456789','Test'),($2,'GTB','058','0123456789','Test')`, [C, O]);
  await call(C, "market_set_role", ["lender"]); await call(O, "market_set_role", ["lender"]);
  const cBefore = await bal(C), lBefore = await bal(U.lender), bBefore = await wallet(U.bor);

  let a = await call(U.bor, "loan_ask_create", [30000, 30, 15, 5, "Business stock", "Restock before Christmas", "community"]);
  ok(a.success, "borrower posts a request (community only)");
  const ask1 = a.ask_id;
  ok((await call(U.bor, "loan_ask_create", [10000, 30, 0, null, "Rent", null, "everyone"])).success === false, "only one open request at a time");
  if (!OPEN) ok((await call(U.lender, "loan_ask_create", [10000, 30, 0, null, "Rent", null, "everyone"])).success === false, "lenders can't post requests");
  else {
    const la = await call(U.lender, "loan_ask_create", [10000, 30, 0, null, "Rent", null, "everyone"]);
    ok(la.success, "a lender can also post a loan request");
    ok((await call(U.lender, "loan_ask_cancel", [la.ask_id])).success, "and cancel it");
    const fresh = "00000000-0000-0000-0000-0000000000aa";
    await sys("INSERT INTO users (id, phone, full_name, username) VALUES ($1, '+2348030000099', 'New Member', 'newbie')", [fresh]);
    const fr = await call(fresh, "loan_ask_create", [10000, 30, 0, null, "Rent", null, "everyone"]);
    ok(fr.success === false && fr.error !== "choose_role" && /Verify/.test(fr.error), "a member who never chose a role isn't asked to (" + fr.error + ")");
  }
  ok((await call(U.bor, "loan_ask_cancel", [ask1])).success && (await call(U.bor, "loan_ask_create", [30000, 30, 15, 5, "Business stock", null, "community"])).success,
     "cancel and post again");
  const ask = (await sys(`SELECT id FROM loan_asks WHERE borrower_id=$1 AND status='open'`, [U.bor]))[0].id;
  ok((await call(U.bor, "loan_ask_create", [10000, 30, 0, 50, "Rent", null, "everyone"])).success === false, "rate above the cap is refused");

  ok((await call(C, "loan_bid_create", [ask, 30000, 6, null, 0.5, 10])).success === false, "offer above the borrower's highest rate is refused");
  ok((await call(C, "loan_bid_create", [ask, 40000, 4, null, 0.5, 10])).success === false, "offer above the amount asked is refused");
  let b = await call(C, "loan_bid_create", [ask, 30000, 4.5, "Can pay out today", 0.5, 10]);
  ok(b.success, "lender Chidi offers ₦30,000 at 4.5%");
  const bidC = b.bid_id;
  ok(Number((await bal(C)).l) === Number(cBefore.l) + 30000, "the offer locks Chidi's ₦30,000");
  ok((await call(C, "loan_bid_create", [ask, 20000, 4, null, 0.5, 10])).success === false, "one open offer per lender per request");
  ok((await call(O, "loan_bid_create", [ask, 20000, 4, null, 0.5, 10])).success === false, "lenders outside the community can't offer on a community-only request");
  b = await call(U.lender, "loan_bid_create", [ask, 25000, 4, null, 0.5, 10]);
  ok(b.success, "Ada Funds offers ₦25,000 at 4%");
  const bidL = b.bid_id;

  const seen = await as(U.lender, `SELECT id, offers, best_rate, my_bid_rate, borrower_handle FROM market_asks WHERE id = $1`, [ask]);
  ok(seen.length === 1 && seen[0].offers === 2 && Number(seen[0].best_rate) === 4 && Number(seen[0].my_bid_rate) === 4, "lender sees the request with 2 offers, best 4%");
  ok((await as(O, `SELECT id FROM market_asks WHERE id = $1`, [ask])).length === 0, "outside lender doesn't see it");
  ok((await as(U.bor, `SELECT id FROM loan_ask_offers WHERE ask_id = $1`, [ask])).length === 2, "borrower sees both offers");
  ok((await as(C, `SELECT id FROM loan_ask_offers WHERE ask_id = $1`, [ask])).length === 1, "a lender sees only their own offer");
  let denied = false; try { await as(U.bor, `SELECT * FROM loan_bids`); } catch (e) { denied = /permission denied/i.test(e.message); }
  ok(denied, "the raw tables are closed");
  ok((await call(C, "loan_ask_borrower", [ask])).success && (await call(O, "loan_ask_borrower", [ask])).success === false, "borrower record only for lenders who can see the request");

  ok((await call(C, "loan_bid_accept", [bidL])).success === false, "only the borrower can accept");
  const acc = await call(U.bor, "loan_bid_accept", [bidL]);
  ok(acc.success, "borrower accepts Ada Funds' offer");
  const ln = (await sys(`SELECT status, principal, rate, offer_id, request_id, total_due FROM loans WHERE id=$1`, [acc.loan_id]))[0];
  ok(ln.status === "approved" && Number(ln.principal) === 25000 && ln.offer_id === null && ln.request_id === ask, "it becomes an approved loan from the request");
  ok(Number((await bal(C)).l) === Number(cBefore.l), "Chidi's offer is declined and his money unlocked");
  ok((await sys(`SELECT status FROM loan_asks WHERE id=$1`, [ask]))[0].status === "funded", "the request is funded");
  ok((await call(U.bor, "loan_sign", [acc.loan_id])).success, "borrower signs");
  ok(await wallet(U.bor) === bBefore + 25000, "₦25,000 is paid into the borrower's wallet");
  ok(Number((await bal(U.lender)).l) === Number(lBefore.l), "the lender's locked money went to the borrower");
  ok((await call(U.bor, "loan_repay", [acc.loan_id, "payoff", null])).success, "borrower pays it off");

  // Cancel after accepting, before signing: the lender's money comes back.
  await call(U.bor, "loan_ask_create", [10000, 14, 0, null, "Medical", null, "everyone"]);
  const ask2 = (await sys(`SELECT id FROM loan_asks WHERE borrower_id=$1 AND status='open'`, [U.bor]))[0].id;
  ok((await call(O, "loan_bid_create", [ask2, 10000, 3, null, 0.5, 10])).success === false, "an offer needs the money in the wallet");
  await db.query(`UPDATE profiles SET wallet_balance = 50000 WHERE id=$1`, [O]);
  const ob = await call(O, "loan_bid_create", [ask2, 10000, 3, null, 0.5, 10]);
  ok(ob.success, "a lender anywhere can offer on an open request");
  const bid2 = (await sys(`SELECT id FROM loan_bids WHERE ask_id=$1`, [ask2]))[0].id;
  const oLocked = Number((await bal(O)).l);
  const acc2 = await call(U.bor, "loan_bid_accept", [bid2]);
  ok((await call(U.bor, "loan_cancel", [acc2.loan_id])).success, "borrower cancels before signing");
  ok(Number((await bal(O)).l) === oLocked - 10000, "the lender's money is unlocked");

  // Expiry after 7 days.
  await call(U.bor, "loan_ask_create", [10000, 14, 0, null, "Rent", null, "everyone"]);
  const ask3 = (await sys(`SELECT id FROM loan_asks WHERE borrower_id=$1 AND status='open'`, [U.bor]))[0].id;
  await call(C, "loan_bid_create", [ask3, 10000, 3, null, 0.5, 10]);
  ok(Number((await bal(C)).l) === Number(cBefore.l) + 10000, "offer locks ₦10,000");
  await db.query(`UPDATE loan_asks SET expires_at = now() - interval '1 minute' WHERE id=$1`, [ask3]);
  ok((await sys(`SELECT loan_asks_expire() n`))[0].n === 1, "the daily run closes the expired request");
  ok(Number((await bal(C)).l) === Number(cBefore.l), "and hands the offer's money back");
  ok((await as(C, `SELECT id FROM market_asks WHERE id=$1 AND status='open'`, [ask3])).length === 0, "it's no longer listed as open");
}

if (extras.some(x => x.includes("community_room_summaries"))) {
  console.log("\nRoom summaries");
  const ch = (await sys(`SELECT id FROM community_channels WHERE community_id=$1 AND name='general'`, [COMM]))[0].id;
  await db.query(`INSERT INTO community_messages (community_id, channel_id, user_id, author_name, content, type, created_at) VALUES
    ($4,$1,$2,'ada','hi','text', now() - interval '2 min'), ($4,$1,$2,'ada','second','text', now() - interval '1 min'), ($4,$1,$3,'bisi','mine','text', now())`, [ch, U.a, U.b, COMM]);
  const s = await as(U.b, `SELECT * FROM community_room_summaries($1)`, [COMM]);
  const g = s.find(x => x.room_id === ch);
  ok(g && g.last_content === "mine" && g.unread === 2, "last message and unread count (others' messages only) in one call");
  await db.query(`INSERT INTO community_channel_reads (channel_id, user_id, last_read_at) VALUES ($1,$2, now() - interval '90 seconds')`, [ch, U.b]);
  const s2 = (await as(U.b, `SELECT * FROM community_room_summaries($1)`, [COMM])).find(x => x.room_id === ch);
  ok(s2.unread === 1, "read marker counts only newer messages");
}

console.log("\nLedger reconciles with cached balances");
const recon = await sys(`
  SELECT p.id, p.username,
         coalesce((SELECT sum(amount) FROM ledger_entries e WHERE e.account = 'user:' || p.id || ':locked'), 0) AS led_locked,
         p.balance_locked
    FROM profiles p`);
ok(recon.every(x => Number(x.led_locked) === Number(x.balance_locked)), "every locked pot matches the ledger");
const commLed = (await sys(`SELECT coalesce(sum(amount),0) s FROM ledger_entries WHERE account = 'community:${COMM}'`))[0].s;
comm = (await sys(`SELECT wallet_balance FROM sub_communities WHERE id=$1`, [COMM]))[0];
ok(Number(commLed) === Number(comm.wallet_balance), "community wallet matches the ledger");
const tot = (await sys(`SELECT sum(amount) s FROM ledger_entries`))[0].s;
ok(Number(tot) === 0, "the whole ledger sums to zero");
const unbalanced = await sys(`SELECT journal_id FROM ledger_entries GROUP BY journal_id HAVING sum(amount) <> 0`);
ok(unbalanced.length === 0, "every journal balances");

if (extras.length) {
  console.log("\nAccount health (005)");
  const log = async (u) => (await sys(`SELECT change_amount d, reason FROM account_health_log WHERE user_id=$1 ORDER BY created_at`, [u]));
  const keys = async (prefix) => (await sys(`SELECT key, delta FROM health_events WHERE key LIKE $1`, [prefix + "%"]));
  ok((await keys("dues:" + levy + ":" + U.a)).some(k => k.delta === 2), "paying a levy in full on time adds 2");
  ok((await keys("dues:" + gate)).length === 0, "projects don't change health");
  ok((await keys("ajo:")).filter(k => k.delta === 2).length >= 3, "on-time ajo rounds add 2 each");
  // A levy that closed yesterday: members who joined before it and didn't pay lose 10, once.
  await sys(`UPDATE profiles SET created_at = now() - interval '30 days'`);
  const late = (await sys(`INSERT INTO community_collections (community_id, title, kind, amount, closes_on, created_at)
     VALUES ($1, 'January dues', 'dues', 1000, current_date - 1, now() - interval '10 days') RETURNING id`, [COMM]))[0].id;
  const before = (await sys(`SELECT account_health h FROM profiles WHERE id=$1`, [U.c]))[0].h;
  const hr = (await sys(`SELECT health_daily_run() r`))[0].r;
  ok(hr.success && hr.dues_missed > 0, "the daily check finds unpaid dues");
  const after = (await sys(`SELECT account_health h FROM profiles WHERE id=$1`, [U.c]))[0].h;
  ok(after === Math.max(0, before - 10), "an unpaid member loses 10");
  const hr2 = (await sys(`SELECT health_daily_run() r`))[0].r;
  ok(hr2.dues_missed === 0, "a second run doesn't take points again");
  let r2 = await call(U.c, "collection_pay", [late, null, null, null]);
  ok((await keys("dues:" + late + ":" + U.c))[0].delta === -10, "paying after being marked missed doesn't also count as late");
  ok((await log(U.c)).some(x => /not paid by its closing date/.test(x.reason)), "the reason is written to the health log");
  for (const [sql, label] of [
    [`SELECT calculate_health_change('${U.a}', 'voluntary_gift_sent')`, "members can't raise their own health"],
    [`SELECT health_once('x', '${U.a}', 50, 'x')`, "members can't apply health changes"],
    [`SELECT health_daily_run()`, "members can't run the health check"],
  ]) {
    let denied = false;
    try { await as(U.a, sql); } catch (e) { denied = /permission denied/i.test(e.message); if (!denied) console.log("   ", e.message); }
    ok(denied, label);
  }
}

if (extras.some(x => x.includes("celebration_room_for"))) {
  console.log("celebration rooms");
  const rooms = (await db.query(`SELECT ch.name, ch.type, ch.position, c.title, c.kind FROM community_channels ch JOIN community_collections c ON c.id = ch.collection_id`)).rows;
  ok(rooms.length > 0 && rooms.every(r => r.type === "celebration" && r.name === r.title), "every celebration has a room named after it: " + rooms.map(r => r.name).join(", "));
  ok(rooms.every(r => !["dues","levy","project","custom"].includes(r.kind)), "dues, levies and projects get no room");
  const nr = await call(U.mod, "collection_create", ["Bisi's new baby", "new_baby", 2000, false, null, null, U.b, null]);
  const room = (await db.query(`SELECT type, position FROM community_channels WHERE collection_id = $1`, [nr.collection_id])).rows;
  ok(room.length === 1 && room[0].position > 0, "a new celebration gets its room straight away");
  let denied = false; try { await as(U.a, `SELECT celebration_room_for(gen_random_uuid())`); } catch (e) { denied = /permission denied/i.test(e.message); }
  ok(denied, "members cannot call celebration_room_for directly");
}

if (extras.some(x => x.includes("wallet_deposit"))) {
  console.log("money safety (008)");
  const denied = async (user, sql, params = []) => {
    try { await as(user, sql, params); return false; } catch (e) { return /permission denied|only be set once/i.test(e.message) || (console.log("   ", e.message), false); }
  };
  // Members can't touch balances, scores or admin rights.
  ok(await denied(U.a, `UPDATE profiles SET wallet_balance = 9999999 WHERE id = $1`, [U.a]), "a member can't set their own balance");
  ok(await denied(U.a, `UPDATE profiles SET is_admin = true WHERE id = $1`, [U.a]), "a member can't make themselves admin");
  ok(await denied(U.a, `UPDATE profiles SET account_health = 100 WHERE id = $1`, [U.a]), "a member can't set their own health");
  ok(await denied(U.a, `UPDATE profiles SET is_verified = true WHERE id = $1`, [U.a]), "a member can't mark themselves verified");
  await as(U.a, `UPDATE profiles SET bio = 'hi', full_name = 'Ada A' WHERE id = $1`, [U.a]);
  ok((await sys(`SELECT bio FROM profiles WHERE id = $1`, [U.a]))[0].bio === "hi", "a member can still edit their own details");
  await as(U.a, `UPDATE profiles SET date_of_birth = '1990-05-05' WHERE id = $1`, [U.a]);
  ok(await denied(U.a, `UPDATE profiles SET date_of_birth = '1990-12-25' WHERE id = $1`, [U.a]), "a birthday can't be changed once set");
  ok(await denied(U.a, `INSERT INTO transactions (user_id, type, amount) VALUES ($1, 'top_up', 1000)`, [U.a]), "a member can't write their own history");
  ok(await denied(U.a, `SELECT wallet_deposit($1, 1000, 'x')`, [U.a]), "a member can't credit their own wallet");

  // Deposits: once per reference, however many times it is reported.
  const before = await wallet(U.d);
  const d1 = (await sys(`SELECT wallet_deposit($1, 2500.50, 'ref-1') r`, [U.d]))[0].r;
  const d2 = (await sys(`SELECT wallet_deposit($1, 2500.50, 'ref-1') r`, [U.d]))[0].r;
  ok(d1.credited === true && d2.credited === false, "a payment reported twice is credited once");
  ok(Math.abs((await wallet(U.d)) - before - 2500.5) < 0.001, "kobo are kept: +₦2,500.50");
  await sys(`INSERT INTO transactions (user_id, type, amount, paystack_reference, status) VALUES ($1, 'top_up', 700, 'legacy-ref', 'completed')`, [U.d]);
  const d3 = (await sys(`SELECT wallet_deposit($1, 700, 'legacy-ref') r`, [U.d]))[0].r;
  ok(d3.credited === false, "a payment credited by the old code isn't credited again");

  // Withdrawals.
  await sys(`UPDATE profiles SET wallet_balance = 10000 WHERE id = $1`, [U.b]);
  const w1 = (await sys(`SELECT wallet_withdraw_start($1, 8000, 'WD-1', 'to GTB') r`, [U.b]))[0].r;
  const w2 = (await sys(`SELECT wallet_withdraw_start($1, 8000, 'WD-2', 'to GTB') r`, [U.b]))[0].r;
  ok(w1.success && !w2.success && /available balance/.test(w2.error), "a second withdrawal can't spend the same money");
  ok((await wallet(U.b)) === 2000, "the wallet drops when the withdrawal starts");
  const f1 = (await sys(`SELECT wallet_withdraw_settle('WD-1', 'failed') r`))[0].r;
  const f2 = (await sys(`SELECT wallet_withdraw_settle('WD-1', 'reversed') r`))[0].r;
  ok(f1.changed === true && f2.changed === false && (await wallet(U.b)) === 10000, "a failed withdrawal is refunded once");
  await sys(`SELECT wallet_withdraw_start($1, 3000, 'WD-3', 'to GTB')`, [U.b]);
  const c1 = (await sys(`SELECT wallet_withdraw_settle('WD-3', 'completed') r`))[0].r;
  const c2 = (await sys(`SELECT wallet_withdraw_settle('WD-3', 'failed') r`))[0].r;
  ok(c1.changed && (await wallet(U.b)) === 10000 && c2.changed, "a completed withdrawal that the bank later reverses goes back to the wallet");
  await sys(`UPDATE platform_settings SET value = 3000 WHERE key = 'withdraw_daily_limit'`);
  const lim = (await sys(`SELECT wallet_withdraw_start($1, 4000, 'WD-4', 'to GTB') r`, [U.b]))[0].r;
  ok(!lim.success && /a day/.test(lim.error), "the daily withdrawal limit applies: " + lim.error);
  await sys(`UPDATE platform_settings SET value = 500000 WHERE key = 'withdraw_daily_limit'`);
  const legacy = (await sys(`INSERT INTO transactions (user_id, type, amount, paystack_reference, status) VALUES ($1, 'withdrawal', 1500, 'WD-OLD', 'pending') RETURNING id`, [U.c]));
  const wb = await wallet(U.c);
  await sys(`SELECT wallet_withdraw_settle('WD-OLD', 'failed')`);
  ok(legacy.length === 1 && (await wallet(U.c)) === wb + 1500, "an old-style withdrawal that fails is refunded too");

  // Transfers.
  await sys(`UPDATE profiles SET wallet_balance = 5000 WHERE id = $1`, [U.a]);
  const ab = await wallet(U.b);
  const t1 = (await sys(`SELECT wallet_transfer($1, $2, 3000, 'lunch', 'TX-1') r`, [U.a, U.b]))[0].r;
  const t2 = (await sys(`SELECT wallet_transfer($1, $2, 3000, 'lunch', 'TX-2') r`, [U.a, U.b]))[0].r;
  ok(t1.success && !t2.success, "a transfer can't spend money twice");
  ok((await wallet(U.a)) === 2000 && (await wallet(U.b)) === ab + 3000, "the transfer moves the money");
  const t3 = (await sys(`SELECT wallet_transfer($1, $2, 100, null, 'TX-1') r`, [U.a, U.b]))[0].r;
  ok((await wallet(U.a)) === 2000, "the same transfer reference doesn't move money twice");
  ok(!(await sys(`SELECT wallet_transfer($1, $1, 100, null, 'TX-3') r`, [U.a]))[0].r.success, "you can't send to yourself");

  // Every journal still balances.
  const unbalanced = await sys(`SELECT journal_id FROM ledger_entries GROUP BY journal_id HAVING sum(amount) <> 0`);
  ok(unbalanced.length === 0, "every ledger journal balances");

  // Streaks.
  console.log("daily streaks");
  const s1 = await call(U.a, "streak_check_in");
  const s2 = await call(U.a, "streak_check_in");
  ok(s1.new_today === true && s2.new_today === false && s1.current === 1, "the first open of the day counts once");
  ok(Array.isArray(s1.week) && s1.week.length === 7 && s1.week[s1.today_index] === true, "this week's days come back with today ticked");
  await sys(`DELETE FROM daily_checkins WHERE user_id = $1`, [U.c]);
  await sys(`UPDATE profiles SET streak_current = 4, streak_best = 6, streak_last_day = lagos_today() - 1 WHERE id = $1`, [U.c]);
  const s3 = await call(U.c, "streak_check_in");
  ok(s3.current === 5 && s3.best === 6, "checking in the next day continues the streak");
  await sys(`DELETE FROM daily_checkins WHERE user_id = $1`, [U.d]);
  await sys(`UPDATE profiles SET streak_current = 9, streak_best = 9, streak_last_day = lagos_today() - 3 WHERE id = $1`, [U.d]);
  const s4 = await call(U.d, "streak_check_in");
  ok(s4.current === 1 && s4.best === 9, "missing a day starts again, the best is kept");
  ok(await denied(U.a, `INSERT INTO daily_checkins (user_id, day) VALUES ($1, lagos_today() - 1)`, [U.a]), "members can't add past days themselves");
}

// ── Celeray additions (backend migrations 017+) ─────────────────────────────────
console.log("\ntransaction PIN (017)");
{
  const P = U.d, Q = U.b;
  const denied = async (user, sql, params = []) => { try { await as(user, sql, params); return false; } catch (e) { return /permission denied/i.test(e.message); } };
  ok((await call(P, "pin_status")).has_pin === false, "no PIN to start with");
  ok((await call(P, "pin_set", ["1234", null])).success === false, "an easy PIN is refused");
  ok((await call(P, "pin_set", ["4827", null])).success, "a member sets a PIN");
  ok((await call(P, "pin_set", ["5931", "0000"])).success === false, "changing it needs the current PIN");
  const send = (ref) => sys(`SELECT wallet_transfer($1, $2, 500, null, $3) AS r`, [P, Q, ref]).then(r => r[0].r);
  ok((await send("pin-t1")).error === "Enter your transaction PIN", "sending without a fresh PIN check is refused");
  ok((await call(P, "pin_verify", ["1111"])).error?.startsWith("Wrong PIN. 3 tries left"), "a wrong PIN counts down (the wrong current PIN counted too)");
  ok((await call(P, "pin_verify", ["4827"])).success, "the right PIN opens a short window");
  ok((await send("pin-t2")).success, "the next send goes through");
  ok((await send("pin-t3")).error === "Enter your transaction PIN", "and uses the window up");
  const wd = await sys(`SELECT wallet_withdraw_start($1, 1000, 'pin-w1', 'test') AS r`, [P]);
  ok(wd[0].r.error === "Enter your transaction PIN", "withdrawing needs the PIN too");
  for (let i = 0; i < 5; i++) await call(P, "pin_verify", ["0001"]);
  ok((await call(P, "pin_verify", ["4827"])).error?.startsWith("Too many wrong tries"), "five wrong tries lock it, even for the right PIN");
  ok(await denied(P, `SELECT pin_consume_for($1)`, [P]), "members can't open the window themselves");
  ok(await denied(P, `SELECT * FROM user_pins`), "PIN hashes are not readable");
}

console.log("\nloan terms in chat (019)");
{
  const L = U.lender, B = U.a;
  await sys(`SELECT wallet_deposit($1, 100000, 'terms-topup')`, [L]);
  let r = await call(L, "loan_offer_create", [5000, 50000, '[{"days":60,"rate":9}]', 60000, 15, 0.5, 10, "newcomer", 0, true]);
  ok(r.success, "lender posts an ad paid every 15 days");
  const ad = r.offer_id;
  r = await call(B, "loan_request", [ad, 20000, 60, "Stock"]);
  ok(r.success, "borrower requests ₦20,000 for 60 days");
  const loan = r.loan_id;
  ok((await call(B, "loan_terms_propose", [loan, 30, null])).success === false, "only the lender can suggest terms");
  ok((await call(L, "loan_terms_propose", [loan, 15, null])).error === "That's the plan they already have", "the same plan is refused");
  r = await call(L, "loan_terms_propose", [loan, 30, "Monthly suits your customers"]);
  ok(r.success, "lender suggests 2 payments every 30 days");
  const first = r.proposal_id;
  r = await call(L, "loan_terms_propose", [loan, 0, null]);
  ok(r.success, "a new suggestion replaces the old one");
  ok((await call(B, "loan_terms_respond", [first, true])).success === false, "the replaced suggestion can't be accepted");
  const seen = await as(B, `SELECT status FROM loan_proposals WHERE loan_id = $1 ORDER BY created_at`, [loan]);
  ok(seen.length === 2 && seen[0].status === "replaced" && seen[1].status === "pending", "the borrower sees both, one open");
  ok((await as(U.c, `SELECT 1 FROM loan_proposals WHERE loan_id = $1`, [loan])).length === 0, "others can't see them");
  const before = (await sys(`SELECT total_due FROM loans WHERE id = $1`, [loan]))[0].total_due;
  r = await call(B, "loan_terms_respond", [r.proposal_id, true]);
  ok(r.success && r.status === "approved", "accepting approves the request");
  const after = (await sys(`SELECT status, repayment_every, total_due, sign_by FROM loans WHERE id = $1`, [loan]))[0];
  ok(after.status === "approved" && after.repayment_every === 0 && Number(after.total_due) === Number(before) && after.sign_by,
     "the plan changes, the total doesn't, and the signing clock starts");
  ok((await call(B, "loan_sign", [loan])).success, "the borrower signs");
  ok((await sys(`SELECT count(*)::int n FROM loan_instalments WHERE loan_id = $1`, [loan]))[0].n === 1, "one payment on the schedule");

  r = await call(U.b, "loan_request", [ad, 10000, 60, null]);
  const loan2 = r.loan_id;
  r = await call(L, "loan_terms_propose", [loan2, 30, null]);
  ok((await call(U.b, "loan_terms_respond", [r.proposal_id, false])).success, "a borrower can decline");
  ok((await sys(`SELECT status, repayment_every FROM loans WHERE id = $1`, [loan2]))[0].status === "requested", "and the request keeps waiting on the old plan");
  r = await call(L, "loan_terms_propose", [loan2, 30, null]);
  await call(L, "loan_respond", [loan2, false]);
  ok((await sys(`SELECT status FROM loan_proposals WHERE id = $1`, [r.proposal_id]))[0].status === "expired", "answering the request closes an open suggestion");
}

console.log("\nsaved birthdays and reminders (020)");
{
  const me = U.c;
  const today = (await sys(`SELECT lagos_today()::text d`))[0].d;
  const inDays = async (n) => (await sys(`SELECT extract(month FROM lagos_today() + $1::int)::int m, extract(day FROM lagos_today() + $1::int)::int d`, [n]))[0];
  const soon = await inDays(3), now = await inDays(0);
  await as(me, `INSERT INTO loved_ones (user_id, name, relationship, birth_month, birth_day, birth_year, remind_days) VALUES ($1, 'Mum', 'parent', $2, $3, 1960, 3)`, [me, soon.m, soon.d]);
  await as(me, `INSERT INTO loved_ones (user_id, name, relationship, birth_month, birth_day) VALUES ($1, 'Emeka', 'sibling', $2, $3)`, [me, now.m, now.d]);
  ok((await as(me, `SELECT name FROM loved_ones`)).length === 2, "a member saves loved ones outside Celeray");
  ok((await as(U.a, `SELECT name FROM loved_ones`)).length === 0, "nobody else can see them");
  let denied = false;
  try { await as(U.a, `INSERT INTO loved_ones (user_id, name, relationship, birth_month, birth_day) VALUES ($1, 'x', 'friend', 1, 1)`, [me]); } catch { denied = true; }
  ok(denied, "and nobody can add to someone else's list");
  denied = false;
  try { await as(me, `INSERT INTO loved_ones (user_id, name, relationship, birth_month, birth_day) VALUES ($1, 'x', 'friend', 2, 31)`, [me]); } catch { denied = true; }
  ok(denied, "impossible dates are refused");
  ok((await sys(`SELECT next_birthday(2, 29, '2027-03-01')::text d`))[0].d === "2028-02-29", "29 February comes round in a leap year");
  ok((await sys(`SELECT next_birthday(2, 29, '2026-03-01')::text d`))[0].d === "2027-02-28", "and on 28 February otherwise");
  const before = (await sys(`SELECT count(*)::int n FROM notifications WHERE user_id = $1 AND type = 'birthday'`, [me]))[0].n;
  const r1 = (await sys(`SELECT birthday_reminders_run() r`))[0].r;
  const r2 = (await sys(`SELECT birthday_reminders_run() r`))[0].r;
  const notes = await sys(`SELECT title, message FROM notifications WHERE user_id = $1 AND type = 'birthday' ORDER BY created_at DESC LIMIT 2`, [me]);
  ok(r1.sent >= 2 && r2.sent === 0, `reminders go out once (${r1.sent}, then ${r2.sent})`);
  ok(notes.some(n => n.title === "Mum's birthday is in 3 days" && n.message.includes("turning")), "a reminder before, with the age");
  ok(notes.some(n => n.title === "It's Emeka's birthday today"), "and one on the day");
  ok((await sys(`SELECT count(*)::int n FROM notifications WHERE user_id = $1 AND type = 'birthday'`, [me]))[0].n - before === r1.sent, "one notification each");
  ok(await (async () => { try { await as(me, `SELECT birthday_reminders_run()`); return false; } catch { return true; } })(), "members can't run the reminders");
  void today;
}

console.log("\nannouncements (021)");
{
  ok((await call(U.a, "announcement_post", ["Hi", "x", false, null, false])).success === false, "members can't post announcements");
  let r = await call(U.mod, "announcement_post", ["End-of-year meeting: Saturday 4pm", "At the community hall.", true, null, true]);
  ok(r.success, "the admin posts a pinned event");
  const ev = r.post_id;
  r = await call(U.mod, "announcement_post", ["Water off Thursday", "Store some water.", false, null, false]);
  const plain = r.post_id;
  ok((await sys(`SELECT count(*)::int n FROM notifications WHERE title LIKE 'Allen Avenue: End-of-year%'`))[0].n >= 6, "members are notified");
  await call(U.a, "announcement_seen", [[ev, plain]]);
  await call(U.a, "announcement_seen", [[ev]]);
  await call(U.b, "announcement_seen", [[ev]]);
  ok((await call(U.a, "announcement_attend", [ev, true])).attending === 1, "a member will attend");
  ok((await call(U.a, "announcement_attend", [plain, true])).success === false, "only events take attendance");
  ok((await call(U.b, "announcement_comment", [ev, "Will there be a live link?"])).success, "anyone in the community can comment");
  ok((await call(U.outsider, "announcement_comment", [ev, "hi"])).success === false, "outsiders can't");
  const feed = await call(U.a, "announcement_feed", [30]);
  const top = feed.posts[0];
  ok(feed.can_post === false && top.id === ev && top.pinned, "the pinned post comes first");
  ok(Number(top.seen) === 2 && Number(top.attending) === 1 && top.i_attend && Number(top.comment_count) === 1 && top.comments.length === 1,
     "seen, attending and comments are counted");
  ok(top.author.staff === "admin", "the author shows as admin");
  ok((await call(U.mod, "announcement_feed", [30])).can_post, "the admin can post");
  ok((await call(U.outsider, "announcement_feed", [30])).success === false, "outsiders get no feed");
  ok((await as(U.a, `SELECT id FROM announcement_posts`)).length === 2, "members can read their community's posts");
  ok((await as(U.outsider, `SELECT id FROM announcement_posts`)).length === 0, "others can't");
  let blocked = false; try { await as(U.a, `INSERT INTO announcement_views (post_id, user_id) VALUES ($1, $2)`, [ev, U.b]); } catch { blocked = true; }
  ok(blocked, "nobody can mark posts seen for someone else");
  ok((await call(U.a, "announcement_manage", [plain, "pin"])).success === false, "members can't pin");
  ok((await call(U.mod, "announcement_manage", [plain, "pin"])).success, "the admin pins another post");
  ok((await sys(`SELECT count(*)::int n FROM announcement_posts WHERE pinned`))[0].n === 1, "one pinned post at a time");
  await sys(`UPDATE community_members SET is_mod = true WHERE user_id = $1`, [U.d]);
  ok((await call(U.d, "announcement_post", ["Gate closes at 10pm", "", false, null, false])).success, "a moderator can post too");
}

console.log("\ngame tournaments (022)");
{
  const soon = (await sys(`SELECT (now() + interval '1 hour') t`))[0].t;
  ok((await call(U.a, "tournament_create", ["whot", "WHOT night", soon, 3, 64, 2000])).success === false, "members can't run tournaments");
  let r = await call(U.mod, "tournament_create", ["whot", "WHOT night", soon, 3, 3, 2000]);
  ok(r.success, "the admin schedules one");
  const tid = r.tournament_id;
  for (const p of [U.a, U.b, U.c]) await call(p, "tournament_join", [tid, true]);
  ok((await call(U.d, "tournament_join", [tid, true])).error === "This tournament is full", "it fills up");
  ok((await call(U.outsider, "tournament_join", [tid, true])).success === false, "outsiders can't join");
  ok((await call(U.c, "tournament_join", [tid, false])).success, "you can leave before it starts");
  await call(U.d, "tournament_join", [tid, true]);
  let lobby = await call(U.a, "games_lobby");
  ok(lobby.tournament?.id === tid && Number(lobby.tournament.players) === 3 && lobby.tournament.joined && !lobby.tournament.live, "the lobby shows it");
  // Start it now and play three games.
  await sys(`UPDATE game_tournaments SET starts_at = now() - interval '1 hour', ends_at = now() + interval '1 hour' WHERE id = $1`, [tid]);
  const game = async (type, ranks) => {
    const id = (await sys(`INSERT INTO game_challenges (game_type_id, community_id, creator_id, title, players_needed, status, started_at, ended_at, expires_at)
                           VALUES ($1, $2, $3, 'g', 2, 'completed', now() - interval '20 minutes', now() - interval '10 minutes', now()) RETURNING id`, [type, COMM, ranks[0]]))[0].id;
    for (let i = 0; i < ranks.length; i++) await sys(`INSERT INTO game_challenge_players (challenge_id, user_id, status, final_rank) VALUES ($1, $2, 'joined', $3)`, [id, ranks[i], i + 1]);
  };
  await game("whot", [U.a, U.b]);
  await game("whot", [U.a, U.d]);
  await game("whot", [U.b, U.c]);     // only one entrant: doesn't count
  await game("ludo", [U.d, U.a]);     // wrong game
  const st = (await call(U.b, "tournament_standings", [tid])).standings;
  ok(st[0].user_id === U.a && st[0].points === 6 && st[1].points === 1 && st.length === 3, "standings count only entrants' WHOT games");
  ok((await call(U.c, "tournament_join", [tid, true])).error === "This tournament is full", "the cap still holds once it's started");
  ok((await call(U.a, "tournament_join", [tid, false])).success === false, "but nobody leaves once it's started");
  lobby = await call(U.b, "games_lobby");
  ok(lobby.leaders[0].user_id === U.a && lobby.me && Number(lobby.playing.whot ?? 0) === 0, "this month's leaders include all games");
  let denied = false; try { await as(U.a, `SELECT tournaments_finish_due()`); } catch { denied = true; }
  ok(denied, "members can't close tournaments");
  await sys(`UPDATE game_tournaments SET ends_at = now() - interval '1 minute' WHERE id = $1`, [tid]);
  const pts0 = Number((await sys(`SELECT cely_balance FROM profiles WHERE id = $1`, [U.a]))[0].cely_balance ?? 0);
  r = (await sys(`SELECT tournaments_finish_due() r`))[0].r;
  const t = (await sys(`SELECT status, winner_id FROM game_tournaments WHERE id = $1`, [tid]))[0];
  ok(r.finished === 1 && t.status === "finished" && t.winner_id === U.a, "it closes with a winner");
  ok(Number((await sys(`SELECT cely_balance FROM profiles WHERE id = $1`, [U.a]))[0].cely_balance) === pts0 + 2000, "who gets the prize in points");
  ok((await sys(`SELECT tournaments_finish_due() r`))[0].r.finished === 0, "and only once");
  ok((await sys(`SELECT final_rank FROM game_tournament_players WHERE tournament_id = $1 AND user_id = $2`, [tid, U.a]))[0].final_rank === 1, "ranks are kept");
}

console.log("\ninvite rewards (024)");
{
  const NEW1 = "00000000-0000-0000-0000-0000000000a1", NEW2 = "00000000-0000-0000-0000-0000000000a2";
  for (const [id, u, ph] of [[NEW1, "invitee1", "+2348039999001"], [NEW2, "invitee2", "+2348039999002"]]) {
    await sys(`INSERT INTO users (id, phone, full_name, username, onboarding_step) VALUES ($1, $2, $3, $3, 'done')`, [id, ph, u]);
  }
  const s0 = await call(U.a, "invite_summary");
  ok(/^[A-Z]{1,8}-[A-Z2-9]{4}$/.test(s0.code) && s0.invited === 0, "every member has a code");
  ok((await call(U.a, "invite_summary")).code === s0.code, "and it doesn't change");
  ok((await call(NEW1, "invite_claim", [s0.code.toLowerCase()])).success, "a new member can use it, any case");
  ok((await call(NEW1, "invite_claim", [s0.code])).success === false, "only once");
  ok((await call(NEW2, "invite_claim", [(await call(NEW2, "invite_summary")).code])).success === false, "not your own");
  ok((await call(NEW2, "invite_claim", ["NOPE-0000"])).success === false, "not a made-up one");
  ok((await call(U.b, "invite_claim", [s0.code])).success === false, "not by members older than 14 days");
  let s = await call(U.a, "invite_summary");
  ok(s.invited === 1 && s.verified === 0 && s.invites[0].done === false, "it shows as pending");
  const pts0 = Number((await sys(`SELECT cely_balance FROM profiles WHERE id = $1`, [U.a]))[0].cely_balance ?? 0);
  await sys(`UPDATE profiles SET is_verified = true WHERE id = $1`, [NEW1]);
  await sys(`UPDATE profiles SET is_verified = false WHERE id = $1`, [NEW1]);
  await sys(`UPDATE profiles SET is_verified = true WHERE id = $1`, [NEW1]);
  s = await call(U.a, "invite_summary");
  ok(s.verified === 1 && s.points === 300 && s.invites[0].done, "reaching Level 1 pays the inviter");
  ok(Number((await sys(`SELECT cely_balance FROM profiles WHERE id = $1`, [U.a]))[0].cely_balance) === pts0 + 300, "once, in points");
  let denied = false; try { await as(NEW1, `SELECT * FROM invite_rewards`); } catch { denied = true; }
  ok(denied, "the rewards table is private");
}

console.log("\ncelebration types (025)");
{
  ok((await call(U.a, "celebration_type_save", ["wedding", "Weddings", "members", ["cash"], 0, null])).success === false, "members can't set them up");
  ok((await call(U.mod, "celebration_type_save", ["wedding", "Allen Avenue weddings", "members", [], 0, null])).success === false, "at least one kind of gift");
  let r = await call(U.mod, "celebration_type_save", ["wedding", "Allen Avenue weddings", "members", ["cash", "airtime"], 5000, null]);
  ok(r.success, "an admin turns on weddings");
  const wed = r.type_id;
  ok((await call(U.mod, "celebration_type_save", ["wedding", "Weddings", "members", ["cash"], 5000, null])).type_id === wed, "saving the same kind again edits it");
  r = await call(U.mod, "celebration_type_save", ["graduation", "Graduations", "admins", ["cash"], 5000, null]);
  const grad = r.type_id;
  ok((await call(U.outsider, "celebration_types_mine")).types.length === 0, "outsiders see none");
  const mine = await call(U.b, "celebration_types_mine");
  ok(mine.types.length === 2 && mine.types.find(x => x.id === grad).can_add === false && mine.types.find(x => x.id === wed).can_add, "members see who can add");

  ok((await call(U.b, "celebration_start", [grad, "", null, null, null])).success === false, "admins-only types refuse members");
  ok((await call(U.b, "celebration_start", [wed, "", U.c, null, null])).success === false, "members add only their own");
  await sys(`UPDATE community_withdrawals SET status = 'cancelled' WHERE community_id = $1 AND status = 'open'`, [COMM]);
  await sys(`UPDATE sub_communities SET wallet_balance = 0 WHERE id = $1`, [COMM]);
  r = await call(U.b, "celebration_start", [wed, "Bisi & Femi's wedding", null, null, null]);
  ok(r.success && r.community_gift === "low_balance", "a member adds their wedding; the gift waits for money");
  ok((await call(U.b, "celebration_start", [wed, "again", null, null, null])).success === false, "one open at a time per person");
  const cid = r.collection_id;
  ok((await call(U.c, "collection_pay", [cid, 2000, "Congrats!", null])).success, "members send cash gifts");
  ok((await call(U.a, "celebration_types_mine")).types.find(x => x.id === wed).open[0].raised == 2000, "the tab shows what's raised");

  // With money in the community wallet the gift goes to a vote and pays the person celebrated.
  await sys(`SELECT post_journal('test_fund', 'tf:' || gen_random_uuid(), 'fund', jsonb_build_array(
               jsonb_build_object('account', 'user:' || $1 || ':available', 'amount', -20000),
               jsonb_build_object('account', 'community:' || $2, 'amount', 20000)))`, [U.lender, COMM]);
  r = await call(U.mod, "celebration_start", [grad, "Dayo graduates", U.d, null, null]);
  ok(r.success && r.community_gift === "voting", "an admin adds a graduation; the community gift goes to a vote");
  const w = (await sys(`SELECT * FROM community_withdrawals WHERE collection_id = $1`, [r.collection_id]))[0];
  ok(w.pay_to === U.d && w.requested_by === U.mod, "it will pay Dayo");
  const d0 = Number((await sys(`SELECT wallet_balance FROM profiles WHERE id = $1`, [U.d]))[0].wallet_balance);
  for (const v of [U.a, U.b, U.c, U.lender, U.d]) await call(v, "community_withdrawal_vote", [w.id, true]);
  const w2 = (await sys(`SELECT status FROM community_withdrawals WHERE id = $1`, [w.id]))[0];
  if (w2.status !== "approved") {
    // A moderator's vote is needed too: the requester is the mod, so a platform admin signs.
    await call(U.admin, "community_withdrawal_vote", [w.id, true]);
  }
  const w3 = (await sys(`SELECT status FROM community_withdrawals WHERE id = $1`, [w.id]))[0];
  ok(w3.status === "approved", "votes approve it");
  ok(Number((await sys(`SELECT wallet_balance FROM profiles WHERE id = $1`, [U.d]))[0].wallet_balance) === d0 + 5000, "the gift lands in Dayo's wallet, not the admin's");
  ok((await call(U.mod, "celebration_type_off", [grad])).success && (await call(U.a, "celebration_types_mine")).types.length === 1, "admins can turn one off");
}

console.log("\ncommunity verification (026)");
{
  ok((await call(U.a, "community_verification_apply", ["We are the Allen Avenue residents association"])).success === false, "members can't apply");
  ok((await call(U.mod, "community_verification_apply", ["short"])).success === false, "it needs a real note");
  ok((await call(U.mod, "community_verification_apply", ["We are the Allen Avenue residents association, 248 households", "chair@allen.ng"])).success, "the admin applies");
  ok((await call(U.mod, "community_verification_apply", ["We are the Allen Avenue residents association"])).success === false, "once at a time");
  ok((await call(U.a, "community_verification_status")).request.status === "pending", "members see it's pending");
  ok((await call(U.mod, "admin_community_verifications")).success === false, "only Celeray admins review");
  const reqs = (await call(U.admin, "admin_community_verifications")).requests;
  ok(reqs.length === 1 && reqs[0].community === "Allen Avenue", "Celeray admins see the queue");
  ok((await call(U.admin, "admin_community_verify", [reqs[0].id, false, ""])).success === false, "declining needs a reason");
  ok((await call(U.admin, "admin_community_verify", [reqs[0].id, true, null])).success, "approved");
  const st = await call(U.b, "community_verification_status");
  ok(st.verified && st.request.status === "approved", "the badge is on");
  ok((await call(U.mod, "community_verification_apply", ["We are the Allen Avenue residents association"])).error === "Your community is already verified", "no reapplying once verified");
}

console.log("\nloan chat (027)");
{
  const L = (await sys(`SELECT id, lender_id, borrower_id, status FROM loans ORDER BY created_at LIMIT 1`))[0];
  const third = [U.a, U.b, U.c, U.d].find(u => u !== L.lender_id && u !== L.borrower_id);
  const setStatus = s => sys(`UPDATE loans SET status = $2 WHERE id = $1`, [L.id, s]);
  const orig = L.status;
  await setStatus("active");
  ok((await call(L.borrower_id, "loan_message_send", [L.id, "I'll pay the first part on Friday"])).success, "the borrower writes while the loan runs");
  ok((await call(L.lender_id, "loan_message_send", [L.id, "Okay, thanks"])).success, "the lender replies");
  ok((await call(third, "loan_message_send", [L.id, "hi"])).success === false, "nobody else can write");
  ok((await as(third, `SELECT * FROM loan_messages WHERE loan_id = $1`, [L.id])).length === 0, "nobody else can read");
  ok((await as(U.admin, `SELECT * FROM loan_messages WHERE loan_id = $1`, [L.id])).length === 2, "support can read for disputes");
  ok((await call(L.lender_id, "loan_message_send", [L.id, "   "])).success === false, "no empty messages");
  await setStatus("overdue");
  ok((await call(L.lender_id, "loan_message_send", [L.id, "It's overdue"])).success, "it stays open while overdue");
  await setStatus("repaid");
  const r = await call(L.borrower_id, "loan_message_send", [L.id, "Done!"]);
  ok(r.success === false && /closed/.test(r.error), "it closes when the loan is repaid");
  ok((await as(L.borrower_id, `SELECT * FROM loan_messages WHERE loan_id = $1`, [L.id])).length === 3, "and stays readable");
  for (const s of ["declined", "expired", "cancelled"]) {
    await setStatus(s);
    ok((await call(L.lender_id, "loan_message_send", [L.id, "x"])).success === false, `closed when ${s}`);
  }
  let denied = false; try { await as(L.lender_id, `INSERT INTO loan_messages (loan_id, sender_id, body) VALUES ($1, $2, 'sneaky')`, [L.id, L.lender_id]); } catch { denied = true; }
  ok(denied, "messages only go in through the function");
  await setStatus(orig);
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
