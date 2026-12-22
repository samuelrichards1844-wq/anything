// Account health: one 0–100 trust score, shown the same way everywhere.

export function healthBand(h: number) {
  if (h >= 80) return { word: "Very good", colour: "var(--c-green)" };
  if (h >= 65) return { word: "Good", colour: "var(--c-green)" };
  if (h >= 45) return { word: "Fair", colour: "#D97706" };
  return { word: "Low", colour: "var(--c-red)" };
}

/** Older log rows store a code; newer ones store a sentence. */
const CODES: Record<string, string> = {
  contribution_3plus_days_early: "Birthday contribution, 3+ days early",
  contribution_1_2_days_early: "Birthday contribution, a day or two early",
  contribution_on_due_date: "Birthday contribution on the day",
  contribution_after_due_date: "Birthday contribution after the day",
  above_community_average: "Gave more than the community average",
  voluntary_gift_sent: "Sent a celebration gift",
  "30_day_clean_record": "30 days with a clean record",
  missed_contribution: "Missed a birthday contribution",
  wallet_unfunded_on_due_date: "Wallet was empty on a due date",
  "30_day_inactivity": "No activity for 30 days",
  left_and_rejoined_community: "Left and rejoined a community",
};

export function healthReason(reason: string | null | undefined): string {
  if (!reason) return "Account health change";
  return CODES[reason] ?? reason.charAt(0).toUpperCase() + reason.slice(1);
}

/** A thin bar coloured by band. Server-safe. */
export function HealthBar({ value, height = 6 }: { value: number; height?: number }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div role="meter" aria-label="Account health" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}
      style={{ height, borderRadius: 99, background: "var(--c-bg)", overflow: "hidden" }}>
      <div style={{ width: `${v}%`, height: "100%", borderRadius: 99, background: healthBand(v).colour }} />
    </div>
  );
}

export const HEALTH_RULES: { what: string; up?: string; down?: string }[] = [
  { what: "Birthday contributions", up: "+2 to +5 on time or early", down: "−15 if missed" },
  { what: "Ajo rounds", up: "+2 paid by the due date", down: "−3 late, −10 if still unpaid after 7 days" },
  { what: "Dues and levies", up: "+2 paid in full in time", down: "−3 late, −10 if unpaid at closing" },
  { what: "Loans", up: "+2 repaid on time", down: "−5 when a payment goes overdue" },
  { what: "Celebration gifts", up: "+5" },
  { what: "Staying active", down: "−10 after 30 days without activity" },
];
