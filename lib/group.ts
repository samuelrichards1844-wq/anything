/**
 * Groups a newest-first list by day for history screens:
 * Today, Yesterday, Earlier this week, Earlier in <month>, then one group per month.
 */
export function groupByDay<T>(items: T[], at: (t: T) => string, now = new Date()): { label: string; items: T[] }[] {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOf(now);
  const groups: { label: string; items: T[] }[] = [];
  for (const item of items) {
    const d = new Date(at(item));
    const days = Math.round((today - startOf(d)) / 86_400_000);
    const sameMonth = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    const month = d.toLocaleDateString("en-GB", { month: "long" });
    const label =
      days <= 0 ? "Today" :
      days === 1 ? "Yesterday" :
      days < 7 ? "Earlier this week" :
      sameMonth ? `Earlier in ${month}` :
      d.getFullYear() === now.getFullYear() ? month : `${month} ${d.getFullYear()}`;
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

/** Time of day for rows inside a day group: "14:05". */
export const timeOfDay = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
