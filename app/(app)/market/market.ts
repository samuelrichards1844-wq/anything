// Shapes of the Market read models (views market_offers and my_loans in migration 004).

export type OfferRow = {
  id: string; lender_id: string; min_amount: number; max_amount: number; terms: { days: number; rate: number }[];
  repayment_every: number; late_fee_pct_day: number; late_fee_cap_pct: number; available_amount: number; total_amount: number;
  min_role: string; min_health: number; no_overdue: boolean; status: "active" | "paused" | "ended"; created_at: string;
  is_mine: boolean; lender_handle: string | null; lender_avatar: string | null; lender_tier: string | null; lender_health: number | null;
  lender_is_business: boolean; lender_loans: number; lender_completed_pct: number | null; lender_rating: number | null;
  lender_ratings: number; lender_reply_mins: number | null;
};

export type LoanRow = {
  id: string; number: number; offer_id: string | null; request_id?: string | null; principal: number; days: number; rate: number; repayment_every: number;
  interest: number; borrower_fee: number; lender_fee: number; total_due: number; repaid: number; late_fees: number;
  late_fee_pct_day: number; late_fee_cap_pct: number; purpose: string | null;
  status: "requested" | "approved" | "active" | "repaid" | "overdue" | "defaulted" | "declined" | "expired" | "cancelled";
  paid_early: boolean; respond_by: string | null; approved_at: string | null; sign_by: string | null; signed_at: string | null;
  disbursed_at: string | null; closed_at: string | null; created_at: string;
  my_side: "borrower" | "lender"; other_id: string; other_handle: string | null; other_tier: string | null; other_health: number | null;
  next_due_date: string | null; next_due_amount: number | null; instalments: number; instalments_paid: number;
  payoff_today: number | null; rated: boolean; disputed: boolean;
};

export const LENGTHS = [7, 14, 30, 60, 90] as const;

export function everyLabel(every: number, days?: number): string {
  if (!every || (days && every >= days)) return "One payment";
  return every === 30 ? "Monthly" : `Every ${every} days`;
}

/** Same split as loan_schedule() in SQL, for showing a schedule before asking the database. */
export function schedule(total: number, days: number, every: number, start = new Date()) {
  const n = !every || every >= days ? 1 : Math.ceil(days / every);
  const each = Math.round((total / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + (i === n - 1 ? days : every * (i + 1)));
    return { n: i + 1, due: d, amount: i === n - 1 ? Math.round((total - each * (n - 1)) * 100) / 100 : each };
  });
}

/** Platform fee on interest (%), half from each side. Mirrors platform_settings. */
export const PLATFORM_FEE_PCT = 10;

export function quote(amount: number, rate: number, days: number, every: number) {
  const interest = Math.round(amount * rate) / 100;
  const fee = Math.round(interest * PLATFORM_FEE_PCT / 2) / 100;
  const total = amount + interest + fee;
  return { interest, fee, total, schedule: schedule(total, days, every) };
}

export const STATUS_PILL: Record<LoanRow["status"], { label: string; cls: string }> = {
  requested: { label: "Pending", cls: "cream" }, approved: { label: "Sign now", cls: "cream" },
  active: { label: "On track", cls: "" }, overdue: { label: "Overdue", cls: "red" }, defaulted: { label: "Defaulted", cls: "red" },
  repaid: { label: "Completed", cls: "grey" }, declined: { label: "Declined", cls: "grey" }, expired: { label: "Expired", cls: "grey" },
  cancelled: { label: "Cancelled", cls: "grey" },
};

export const shortDate = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const longDate = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

// ── Loan requests (migration 007: views market_asks and loan_ask_offers) ──

export type AskRow = {
  id: string; number: number; amount: number; days: number; repayment_every: number; max_rate: number | null;
  purpose_category: string; purpose: string | null; visibility: "everyone" | "community";
  status: "open" | "funded" | "cancelled" | "expired"; expires_at: string; loan_id: string | null; created_at: string;
  is_mine: boolean; borrower_handle: string | null; borrower_avatar: string | null; borrower_tier: string | null;
  borrower_health: number | null; borrower_community: string | null; same_community: boolean;
  borrower_repaid: number; borrower_on_time_pct: number | null; offers: number; best_rate: number | null;
  my_bid_id: string | null; my_bid_status: AskOfferRow["status"] | null; my_bid_amount: number | null; my_bid_rate: number | null;
};

export type AskOfferRow = {
  id: string; ask_id: string; amount: number; rate: number; late_fee_pct_day: number; late_fee_cap_pct: number;
  note: string | null; status: "pending" | "accepted" | "declined" | "withdrawn" | "expired"; decided_at: string | null; created_at: string;
  is_mine: boolean; days: number; repayment_every: number; ask_number: number;
  lender_handle: string | null; lender_avatar: string | null; lender_tier: string | null; lender_is_business: boolean;
  lender_loans: number; lender_completed_pct: number | null; lender_rating: number | null; lender_ratings: number;
};

export const ASK_PURPOSES = ["Business stock", "School fees", "Rent", "Medical", "Emergency", "Other"] as const;

/** Highest flat rate for a loan length: platform_settings.loan_rate_cap_pct_30d, per 30 days. */
export const RATE_CAP_30 = 10;
export const rateCap = (days: number) => RATE_CAP_30 * Math.max(1, days / 30);

export function timeLeft(until: string): string {
  const ms = new Date(until).getTime() - Date.now();
  if (ms <= 0) return "Closed";
  const h = Math.floor(ms / 3600000);
  if (h >= 24) { const d = Math.floor(h / 24); return `${d} day${d === 1 ? "" : "s"} left`; }
  if (h >= 1) return `${h} hour${h === 1 ? "" : "s"} left`;
  return `${Math.max(1, Math.floor(ms / 60000))} min left`;
}

export const OFFER_PILL: Record<AskOfferRow["status"], { label: string; cls: string }> = {
  pending: { label: "Waiting", cls: "cream" }, accepted: { label: "Accepted", cls: "" }, declined: { label: "Not picked", cls: "grey" },
  withdrawn: { label: "Withdrawn", cls: "grey" }, expired: { label: "Expired", cls: "grey" },
};
