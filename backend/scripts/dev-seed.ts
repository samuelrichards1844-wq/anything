// Local testing only: make the money screens usable before Paystack and NIN checks are wired up.
//   bun run seed:dev                 -> demo lender @adafunds with a live loan ad, and
//                                       ₦200,000 for every existing user (verified, so they can borrow)
//   bun run seed:dev 08031234567     -> the same, only for that phone
// Deposits go through wallet_deposit, so the ledger reconciles. Refuses to run against anything but a local database.
import { closePool, query } from "../src/lib/db";
import { normalizeNigerianPhone } from "../src/lib/validate";

const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url) || process.env.VERCEL) {
  console.error("[seed] refusing: DATABASE_URL is not a local database");
  process.exit(1);
}

const phone = process.argv[2] ? normalizeNigerianPhone(process.argv[2]) : null;

async function verify(id: string, name: string) {
  await query(`UPDATE profiles SET is_verified = true WHERE id = $1`, [id]);
  await query(
    `INSERT INTO saved_bank_accounts (user_id, bank_name, bank_code, account_number, account_name)
     SELECT $1, 'GTBank', '058', '0123456789', $2
      WHERE NOT EXISTS (SELECT 1 FROM saved_bank_accounts WHERE user_id = $1)`, [id, name]);
}

// Demo lender (Champion tier) with a funded ad.
const { rows: lender } = await query<{ id: string }>(
  `INSERT INTO users (phone, full_name, username, date_of_birth, onboarding_step)
   VALUES ('+2348099990001', 'Ada Funds Ltd', 'adafunds', '1985-06-01', 'done')
   ON CONFLICT (phone) DO UPDATE SET onboarding_step = 'done' RETURNING id`);
const lenderId = lender[0].id;
await query(`UPDATE profiles SET role = 'champion', account_health = 91 WHERE id = $1`, [lenderId]);
await verify(lenderId, "Ada Funds Ltd");
const { rows: hasAd } = await query(`SELECT 1 FROM loan_offers WHERE lender_id = $1 AND status = 'active'`, [lenderId]);
if (!hasAd.length) {
  await query(`SELECT wallet_deposit($1, 2000000, $2)`, [lenderId, `dev-seed:${lenderId}`]);
  await query(`SELECT set_config('request.user_id', $1, false)`, [lenderId]);
  const { rows } = await query(
    `SELECT loan_offer_create(10000, 300000, '[{"days":30,"rate":5},{"days":60,"rate":9},{"days":90,"rate":12}]'::jsonb,
                              1000000, 15, 0.5, 10, 'newcomer', 0, true) AS r`);
  await query(`SELECT set_config('request.user_id', '', false)`);
  console.log("[seed] lender ad:", rows[0].r);
}

// Test users: ₦200,000 (once, keyed by reference). Tiers come from activity, not from this script.
const { rows: users } = await query<{ id: string; phone: string; full_name: string | null }>(
  phone
    ? `SELECT id, phone, full_name FROM users WHERE phone = $1`
    : `SELECT id, phone, full_name FROM users WHERE id <> $1 AND phone NOT LIKE '+234809999%' AND deleted_at IS NULL`,
  [phone ?? lenderId]);
for (const u of users) {
  await verify(u.id, u.full_name ?? "Celeray member");
  const { rows } = await query(`SELECT wallet_deposit($1, 200000, $2) AS r`, [u.id, `dev-seed:${u.id}`]);
  console.log(`[seed] ${u.phone}:`, rows[0].r);
}
await closePool();
