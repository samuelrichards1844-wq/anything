// Helpers for the 2.0 money screens.
import { createClient } from "@/lib/db/client";

export const naira = (n: number | string | null | undefined) =>
  `₦${Number(n ?? 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;

export const shortDate = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-NG", { day: "numeric", month: "short" }) : "";

export const initials = (handle?: string | null) => (handle ?? "?").replace(/^@/, "").slice(0, 2).toUpperCase();

export type MoneyResult = { success: boolean; error?: string; [k: string]: any };

/** Call a money function; returns { success, error } with network / database errors folded in. */
export async function money(fn: string, args: Record<string, unknown>): Promise<MoneyResult> {
  const { data, error } = await createClient().rpc(fn, args);
  if (error) return { success: false, error: error.message };
  return (data ?? { success: false, error: "No response" }) as MoneyResult;
}

/** A fresh idempotency key per button press, so a double tap or retry cannot pay twice. */
export const newKey = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export type Offer = {
  id: string; min_amount: number; max_amount: number; terms: { days: number; rate: number }[];
  repayment_every: number; available_amount: number; min_kyc_level: number; min_health: number; min_role: string;
  max_active_loans: number; mode: "instant" | "approval"; status: string; is_mine: boolean;
  lender_handle: string; lender_role: string; lender_health: number; lender_loans_funded: number; lender_completion_pct: number | null;
};

export type MyLoan = {
  id: string; number: number; principal: number; days: number; rate: number; interest: number; borrower_fee: number;
  total_due: number; repaid: number; late_fees: number; purpose: string | null; status: string; respond_by: string | null;
  sign_by: string | null; disbursed_at: string | null; created_at: string; my_side: "borrower" | "lender";
  other_handle: string; other_role: string; other_health: number; borrower_kyc_level: number | null;
  borrower_loans_repaid: number | null; borrower_ajo_payments: number | null; next_due_date: string | null; next_due_amount: number | null;
};

export const LOAN_STATUS: Record<string, { label: string; tone: "ok" | "warn" | "bad" | "muted" }> = {
  requested: { label: "Waiting for lender", tone: "warn" },
  approved: { label: "Sign to receive", tone: "warn" },
  active: { label: "On track", tone: "ok" },
  overdue: { label: "Overdue", tone: "bad" },
  repaid: { label: "Repaid", tone: "muted" },
  defaulted: { label: "Defaulted", tone: "bad" },
  declined: { label: "Declined", tone: "muted" },
  expired: { label: "Expired", tone: "muted" },
  cancelled: { label: "Cancelled", tone: "muted" },
};

export const TIERS = ["newcomer", "contributor", "reliable", "champion", "odogwu"] as const;
export const tierName = (t: string | null | undefined) => (t ? (t === "legend" ? "Legend" : t[0].toUpperCase() + t.slice(1)) : "Newcomer");

export type TierProgress = {
  tier: string; next_tier: string | null; health: number; limit: number; next_limit?: number;
  checks: { label: string; met: boolean; have: number }[];
};
