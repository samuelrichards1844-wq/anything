// Tier ladder shared by Market limits, profile and account health.

export const TIERS = ["newcomer", "contributor", "reliable", "champion", "odogwu"] as const;
export type Tier = (typeof TIERS)[number];

/** Largest loan a borrower can request at each tier. */
export const TIER_LIMIT: Record<Tier | "business", number> = {
  newcomer: 50_000, contributor: 150_000, reliable: 300_000,
  champion: 450_000, odogwu: 1_000_000, business: 5_000_000,
};

export function asTier(role: string | null | undefined): Tier {
  const r = (role || "").toLowerCase();
  return (TIERS as readonly string[]).includes(r) ? (r as Tier) : "newcomer";
}

export function tierName(t: string): string {
  return t ? t[0].toUpperCase() + t.slice(1) : "Newcomer";
}

export function nextTier(t: Tier): Tier | null {
  const i = TIERS.indexOf(t);
  return i >= 0 && i < TIERS.length - 1 ? TIERS[i + 1] : null;
}
