// Server-side Paystack calls. Amounts to and from Paystack are in kobo.

const API = "https://api.paystack.co";

async function call<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; data: T | null; message: string }> {
  try {
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, "Content-Type": "application/json", ...(init?.headers || {}) },
      cache: "no-store",
    });
    const j = await res.json().catch(() => ({}));
    return { ok: !!j.status, data: (j.data ?? null) as T | null, message: j.message || "" };
  } catch {
    return { ok: false, data: null, message: "network" };
  }
}

export type Bank = { name: string; code: string };
let banks: { at: number; list: Bank[] } | null = null;

/** Nigerian banks that can receive transfers, cached for a day. */
export async function listBanks(): Promise<Bank[]> {
  if (banks && Date.now() - banks.at < 86_400_000) return banks.list;
  const r = await call<{ name: string; code: string; active?: boolean; is_deleted?: boolean }[]>("/bank?country=nigeria&perPage=200");
  if (!r.ok || !r.data) return banks?.list ?? [];
  const list = r.data.filter(b => b.active !== false && !b.is_deleted).map(b => ({ name: b.name, code: b.code }))
    .sort((a, b) => a.name.localeCompare(b.name));
  banks = { at: Date.now(), list };
  return list;
}

/** The name the bank holds for an account, or null if the bank doesn't recognise it. */
export async function resolveAccount(accountNumber: string, bankCode: string): Promise<string | null> {
  const r = await call<{ account_name: string }>(
    `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`);
  return r.ok && r.data?.account_name ? r.data.account_name : null;
}

export async function createRecipient(name: string, accountNumber: string, bankCode: string): Promise<string | null> {
  const r = await call<{ recipient_code: string }>("/transferrecipient", {
    method: "POST",
    body: JSON.stringify({ type: "nuban", name, account_number: accountNumber, bank_code: bankCode, currency: "NGN" }),
  });
  return r.ok ? r.data?.recipient_code ?? null : null;
}

/**
 * Starts a transfer. "started": Paystack accepted it (the webhook reports the end).
 * "refused": Paystack said no, so nothing left the balance. "unknown": we couldn't tell.
 */
export async function startTransfer(recipient: string, amountKobo: number, reference: string):
  Promise<{ result: "started" | "refused" | "unknown"; message: string }> {
  const r = await call<{ status: string }>("/transfer", {
    method: "POST",
    body: JSON.stringify({ source: "balance", amount: amountKobo, recipient, reference, reason: "Celeray wallet withdrawal" }),
  });
  if (r.message === "network") return { result: "unknown", message: r.message };
  if (!r.ok) return { result: "refused", message: r.message };
  // "otp" means transfer OTP is switched on in Paystack: the API can't finish it.
  if (r.data?.status === "otp") return { result: "refused", message: "Transfer OTP is on in Paystack" };
  return { result: "started", message: r.data?.status || "" };
}

export type Charge = { reference: string; amount: number; status: string; metadata?: unknown };

export async function verifyCharge(reference: string): Promise<Charge | null> {
  const r = await call<Charge>(`/transaction/verify/${encodeURIComponent(reference)}`);
  return r.ok && r.data ? r.data : null;
}

/** Paystack metadata can arrive as an object or a JSON string. */
export function metaOf(charge: { metadata?: unknown }): Record<string, unknown> {
  const m = charge.metadata;
  if (m && typeof m === "object") return m as Record<string, unknown>;
  if (typeof m === "string" && m.trim().startsWith("{")) { try { return JSON.parse(m); } catch { /* ignore */ } }
  return {};
}

/** The member a wallet top-up belongs to; null for card checks and anything else. */
export function topUpOwner(charge: { metadata?: unknown }): string | null {
  const m = metaOf(charge);
  const fields = Array.isArray(m.custom_fields) ? (m.custom_fields as { variable_name?: string; value?: unknown }[]) : [];
  if (fields.some(f => f.variable_name === "purpose" && f.value === "card_authorization") || m.purpose === "card_authorization") return null;
  const id = m.user_id ?? m.userId;
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/** Names match when they share at least two words (order and middle names don't matter). */
export function namesMatch(a: string, b: string): boolean {
  const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(w => w.length > 1));
  const A = words(a), B = words(b);
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared >= Math.min(2, A.size, B.size) && shared > 0;
}

// ── Personal account number (Paystack dedicated virtual account) ──────────────────────────────

export type DedicatedAccount = {
  account_number: string; account_name: string; bank: { name: string; slug: string };
  customer?: { customer_code?: string };
};

/** Members sign up by phone, so their Paystack customer gets a stable address that is only an id. */
export const customerEmail = (userId: string) => `${userId}@members.celeray.app`;

export async function createCustomer(o: { userId: string; firstName: string; lastName: string; phone: string | null }):
  Promise<{ code: string | null; message: string }> {
  const r = await call<{ customer_code: string }>("/customer", {
    method: "POST",
    body: JSON.stringify({ email: customerEmail(o.userId), first_name: o.firstName, last_name: o.lastName,
      phone: o.phone || undefined, metadata: { user_id: o.userId } }),
  });
  return { code: r.ok ? r.data?.customer_code ?? null : null, message: r.message };
}

/** Test keys only offer "test-bank"; live keys use PAYSTACK_DVA_BANK (wema-bank, titan-paystack…). */
export function dvaBank(): string {
  const live = (process.env.PAYSTACK_SECRET_KEY || "").startsWith("sk_live_");
  return live ? (process.env.PAYSTACK_DVA_BANK || "wema-bank") : "test-bank";
}

export async function createDedicatedAccount(customerCode: string): Promise<{ account: DedicatedAccount | null; message: string }> {
  const r = await call<DedicatedAccount>("/dedicated_account", {
    method: "POST", body: JSON.stringify({ customer: customerCode, preferred_bank: dvaBank() }),
  });
  return { account: r.ok ? r.data : null, message: r.message };
}

export type CustomerCharge = { reference: string; amount: number; status: string; channel: string; paid_at?: string };

/** Recent successful transfers into a member's account (for local testing, where webhooks can't reach us). */
export async function customerTransfersIn(customerId: number | string): Promise<CustomerCharge[]> {
  const r = await call<CustomerCharge[]>(`/transaction?customer=${encodeURIComponent(String(customerId))}&status=success&perPage=50`);
  return (r.data || []).filter(c => c.channel === "dedicated_nuban");
}

export async function customerId(customerCode: string): Promise<number | null> {
  const r = await call<{ id: number }>(`/customer/${encodeURIComponent(customerCode)}`);
  return r.ok && r.data ? r.data.id : null;
}
