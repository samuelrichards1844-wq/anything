// Applies migration 004 to a stand-in of the Celeray Supabase schema and walks
// through every money flow, checking balances and that the ledger reconciles.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const migration = readFileSync(process.argv[2], "utf8");
// Optional: later migrations to apply on top, e.g. 005_health_rules.sql
const extras = process.argv.slice(3).map(p => readFileSync(p, "utf8"));
const db = new PGlite();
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

await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
  -- Supabase defaults: every role can use new tables and run new functions.
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
  CREATE PUBLICATION supabase_realtime;

  CREATE TABLE sub_communities (id uuid PRIMARY KEY, name text, mod_id uuid, member_count int DEFAULT 0);
  CREATE TABLE profiles (
    id uuid PRIMARY KEY, full_name text, username text, avatar_url text, role text DEFAULT 'newcomer',
    account_health int DEFAULT 50, wallet_balance numeric DEFAULT 0, balance_locked numeric DEFAULT 0,
    is_verified boolean DEFAULT false, is_admin boolean DEFAULT false, community_id uuid, created_at timestamptz DEFAULT now());
  CREATE TABLE notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, title text, message text,
    type text CHECK (type IN ('birthday','contribution','payment','community','health','role','gift','chat','system','reminder')),
    action_url text, metadata jsonb DEFAULT '{}', is_read boolean DEFAULT false, created_at timestamptz DEFAULT now());
  CREATE TABLE transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, type text NOT NULL
    CHECK (type IN ('credit','debit','contribution','withdrawal')), amount numeric, description text, reference text,
    status text, created_at timestamptz DEFAULT now());
  CREATE TABLE saved_bank_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, bank_name text);
  CREATE TABLE account_health_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, change_amount int, reason text, created_at timestamptz DEFAULT now());
  CREATE POLICY ahl_insert ON account_health_log FOR INSERT WITH CHECK (true);
  CREATE FUNCTION calculate_health_change(p_user_id uuid, p_reason text) RETURNS int LANGUAGE sql SECURITY DEFINER AS \$\$ SELECT 0 \$\$;
`);
await db.query(`INSERT INTO sub_communities VALUES ($1, 'Allen Avenue', $2, 8)`, [COMM, U.mod]);
const people = [
  [U.mod, "mod", "reliable", 50000, true], [U.a, "ada", "reliable", 50000, true], [U.b, "bisi", "reliable", 50000, true],
  [U.c, "chidi", "champion", 50000, true], [U.d, "dayo", "reliable", 50000, true], [U.admin, "staff", "newcomer", 0, true],
  [U.lender, "adafunds", "champion", 300000, true], [U.bor, "kunle", "contributor", 1000, true], [U.outsider, "out", "odogwu", 1000, true],
];
for (const [id, u, role, bal, ver] of people) {
  await db.query(`INSERT INTO profiles (id, full_name, username, role, wallet_balance, is_verified, is_admin, community_id)
                  VALUES ($1,$2,$2,$3,$4,$5,$6,$7)`, [id, u, role, bal, ver, id === U.admin, id === U.outsider ? null : COMM]);
}
await db.query(`INSERT INTO saved_bank_accounts (user_id, bank_name) VALUES ($1, 'GTB')`, [U.lender]);

// Apply twice: it must be safe to re-run.
await db.exec(migration);
await db.exec(migration);
for (const x of extras) { await db.exec(x); await db.exec(x); }
console.log("migration applied twice");

async function as(user, sql, params = []) {
  await db.exec(`RESET ROLE`);
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false)`, [user || ""]);
  await db.exec(`SET ROLE authenticated`);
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
ok(r.success === false, "must choose lender role first");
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
r = await call(U.bor, "loan_request", [offer, 80000, 60, "Business stock"]);
ok(r.success === false && r.error === "choose_role", "borrower must choose a role first");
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

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
