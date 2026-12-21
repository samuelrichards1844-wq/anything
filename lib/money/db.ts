// Calls the money functions in supabase/migrations/004_money_community_market.sql.
// Every one returns { success, error?, ... }; this turns that into one shape and
// recognises when the migration hasn't been run yet.

type Rpc = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

export type MoneyResult<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: string; notReady?: boolean };

export const NOT_READY = "This part of Celeray is still being switched on. Please try again soon.";

/** True when a table, view or function from migration 004 doesn't exist yet. */
export function isMissing(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return ["42P01", "42883", "PGRST202", "PGRST205", "PGRST200"].includes(err.code || "")
    || /does not exist|schema cache|could not find the function/i.test(err.message || "");
}

export async function callMoney<T = Record<string, unknown>>(
  sb: Rpc, fn: string, args: Record<string, unknown> = {},
): Promise<MoneyResult<T>> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    if (isMissing(error)) return { ok: false, error: NOT_READY, notReady: true };
    return { ok: false, error: "Something went wrong. Please try again." };
  }
  const d = (data || {}) as { success?: boolean; error?: string } & T;
  if (d.success === false) return { ok: false, error: d.error || "That didn't work. Please try again." };
  return { ok: true, ...(d as T) };
}

/** Kinds of collection and how they read. Person kinds pay a member, the rest the community. */
export const COMMUNITY_KINDS = ["dues", "levy", "project", "custom"] as const;
export const PERSON_KINDS = ["wedding", "new_baby", "graduation", "anniversary", "support", "celebration"] as const;
export type CollectionKind = (typeof COMMUNITY_KINDS)[number] | (typeof PERSON_KINDS)[number];

export const KIND_LABEL: Record<CollectionKind, string> = {
  dues: "Dues", levy: "Levy", project: "Project", custom: "Collection",
  wedding: "Wedding", new_baby: "New baby", graduation: "Graduation", anniversary: "Anniversary",
  support: "Support", celebration: "Celebration",
};

export type Collection = {
  id: string; community_id: string; title: string; description: string | null; kind: CollectionKind;
  amount: number | null; allow_partial: boolean; target: number | null; closes_on: string | null;
  beneficiary_id: string | null; status: "open" | "closed"; created_by: string | null; created_at: string;
};

export type Withdrawal = {
  id: string; community_id: string; amount: number; purpose: string; payee: string | null; requested_by: string | null;
  votes_needed: number; status: "open" | "approved" | "rejected" | "expired" | "cancelled"; open_until: string;
  decided_at: string | null; created_at: string;
};

/** Sums payments into per-collection totals, per-member totals and payer counts. */
export function tally(payments: { collection_id: string; user_id: string; amount: number }[], me: string) {
  const total: Record<string, number> = {};
  const mine: Record<string, number> = {};
  const payers: Record<string, Set<string>> = {};
  for (const p of payments) {
    const a = Number(p.amount) || 0;
    total[p.collection_id] = (total[p.collection_id] || 0) + a;
    if (p.user_id === me) mine[p.collection_id] = (mine[p.collection_id] || 0) + a;
    (payers[p.collection_id] ||= new Set()).add(p.user_id);
  }
  return { total, mine, payerCount: (id: string) => payers[id]?.size || 0 };
}
