/** Engagement for a streak day: +0.5 each day, plus a bonus on milestone days. */
export function streakReward(day: number): { points: number; milestone: number | null } {
  const bonus: Record<number, number> = { 3: 2, 7: 5, 14: 10, 30: 20 };
  const milestone = bonus[day] ? day : day > 30 && day % 30 === 0 ? day : null;
  const extra = milestone ? (bonus[milestone] ?? 20) : 0;
  return { points: 0.5 + extra, milestone };
}

export const MILESTONES = [3, 7, 14, 30];
