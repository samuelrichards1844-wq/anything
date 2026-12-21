// How each legacy transaction type reads in the 2.0 wallet.

export type Txn = {
  id: string;
  type: string;
  amount: number;
  description?: string | null;
  direction?: "credit" | "debit" | null;
  created_at: string;
  recipient_id?: string | null;
};

const LABEL: Record<string, string> = {
  credit: "Added money",
  top_up: "Added money",
  manual_top_up: "Added money · bank transfer",
  deposit: "Added money",
  contribution: "Birthday contribution",
  birthday_contribution_received: "Birthday fund credit",
  birthday_payout_unlocked: "Birthday payout",
  transfer_sent: "Sent money",
  transfer_received: "Money received",
  gift_sent: "Celebration gift sent",
  gift_received: "Celebration gift received",
  debit: "Withdrawal",
  withdrawal: "Withdrawal",
  withdrawal_refund: "Withdrawal refunded",
  task_reward: "Points reward",
};

const INCOMING = new Set([
  "credit", "top_up", "manual_top_up", "deposit", "gift_received",
  "birthday_payout_unlocked", "birthday_contribution_received",
  "transfer_received", "withdrawal_refund",
]);

/** Point rewards are not money: they stay out of naira activity. */
export const POINTS_ONLY = new Set(["task_reward", "cely_earned"]);

export function isIncoming(t: Pick<Txn, "type" | "direction">): boolean {
  if (t.direction === "credit") return true;
  if (t.direction === "debit") return false;
  return INCOMING.has(t.type);
}

export function txnTitle(t: Txn): string {
  const base = LABEL[t.type] || (t.type || "Transaction").replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase());
  // Contributions and gifts name the person in their description, e.g. "Contribution for Tunde (…)"
  const who = t.description?.match(/(?:for|to|from) ([^(·,]+)/i)?.[1]?.trim();
  if (who && (t.type === "contribution" || t.type.startsWith("gift") || t.type.startsWith("transfer"))) {
    return `${base} · ${who}`;
  }
  return base;
}

/** Signed naira value for display: incoming positive, outgoing negative. */
export function signedAmount(t: Txn): number {
  const a = Math.abs(Number(t.amount) || 0);
  return isIncoming(t) ? a : -a;
}
