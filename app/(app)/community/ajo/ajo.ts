export type AjoGroup = {
  id: string; community_id: string; name: string; amount: number; frequency: "daily" | "weekly" | "monthly";
  slots: number; join_mode: "any_member" | "invite"; first_due: string; late_fee_days: number; late_fee_pct: number;
  status: "forming" | "running" | "completed" | "cancelled"; current_cycle: number; created_by: string; created_at: string;
};

export const AJO_EVERY: Record<AjoGroup["frequency"], string> = { daily: "daily", weekly: "weekly", monthly: "monthly" };
export const AJO_UNIT: Record<AjoGroup["frequency"], [string, string]> = {
  daily: ["day", "days"], weekly: ["week", "weeks"], monthly: ["month", "months"],
};
