// Local testing only: make the money screens usable before verification flows exist.
//   bun run seed:dev                 -> demo lender @adafunds with a live loan ad, and
//                                       every existing user set to level 1 with ₦200,000
//   bun run seed:dev 08031234567     -> the same, only for that phone
// Refuses to run against anything but a local database.
import { closePool, query } from "../src/lib/db";
import { normalizeNigerianPhone } from "../src/lib/validate";

const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url) || process.env.VERCEL) {
  console.error("[seed] refusing: DATABASE_URL is not a local database");
  process.exit(1);
}

const phone = process.argv[2] ? normalizeNigerianPhone(process.argv[2]) : null;

// Demo lender with level 3 and a funded ad.
const { rows: lender } = await query<{ id: string }>(
  `INSERT INTO users (phone, full_name, username, date_of_birth, onboarding_step, kyc_level, market_role)
   VALUES ('+2348099990001', 'Ada Funds Ltd', 'adafunds', '1985-06-01', 'done', 3, 'lender')
   ON CONFLICT (phone) DO UPDATE SET kyc_level = 3, market_role = 'lender' RETURNING id`);
const lenderId = lender[0].id;
await query(`UPDATE profiles SET role = 'champion', account_health = 91 WHERE id = $1`, [lenderId]);
const { rows: hasAd } = await query(`SELECT 1 FROM loan_offers WHERE lender_id = $1 AND status = 'active'`, [lenderId]);
if (!hasAd.length) {
  await query(`SELECT credit_wallet($1, 2000000)`, [lenderId]);
  await query(`SELECT set_config('request.user_id', $1, false)`, [lenderId]);
  const { rows } = await query(
    `SELECT loan_offer_create(10000, 300000, '[{"days":30,"rate":5},{"days":60,"rate":9},{"days":90,"rate":12}]'::jsonb, 1040000, 15, 'approval', 1, 0) AS r`);
  console.log("[seed] lender ad:", rows[0].r);
}

// Test users: level 1, ₦200,000 in Available (once).
const { rows: users } = await query<{ id: string; phone: string }>(
  phone ? `SELECT id, phone FROM users WHERE phone = $1` : `SELECT id, phone FROM users WHERE id <> $1 AND phone NOT LIKE '+234809999%'`,
  [phone ?? lenderId]);
for (const u of users) {
  await query(`UPDATE users SET kyc_level = greatest(kyc_level, 1) WHERE id = $1`, [u.id]);
  await query(`SELECT credit_wallet_from($1, 200000, 'external:bank', $2)`, [u.id, `dev-seed:${u.id}`]);
  console.log(`[seed] ${u.phone}: level 1, ₦200,000 added (first run only)`);
}
await closePool();
