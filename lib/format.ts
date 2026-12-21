// Shared formatting for every Celeray 2.0 screen.

const NAIRA = "\u20A6";

/** ₦248,500 — whole naira, no kobo. */
export function naira(amount: number | null | undefined): string {
  const n = Math.round(Number(amount) || 0);
  const sign = n < 0 ? "\u2212" : "";
  return `${sign}${NAIRA}${Math.abs(n).toLocaleString("en-NG")}`;
}

/** Signed amount for activity rows: +₦6,270 / −₦10,000. */
export function nairaSigned(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return `${n >= 0 ? "+" : "\u2212"}${NAIRA}${Math.abs(n).toLocaleString("en-NG")}`;
}

/** Splits ₦248,500.00 into whole and kobo parts for the big balance figures. */
export function nairaParts(amount: number | null | undefined): { whole: string; kobo: string } {
  const n = Number(amount) || 0;
  const whole = Math.floor(Math.abs(n));
  const kobo = Math.round((Math.abs(n) - whole) * 100).toString().padStart(2, "0");
  return { whole: `${n < 0 ? "\u2212" : ""}${NAIRA}${whole.toLocaleString("en-NG")}`, kobo: `.${kobo}` };
}

/** ₦1.04M, ₦380k, ₦10k — compact amounts for ranges and stats. */
export function nairaShort(amount: number): string {
  const n = Math.abs(Number(amount) || 0);
  if (n >= 1_000_000) return `${NAIRA}${trim(n / 1_000_000)}M`;
  if (n >= 1_000) return `${NAIRA}${trim(n / 1_000)}k`;
  return `${NAIRA}${n}`;
}
function trim(v: number): string {
  return (Math.round(v * 100) / 100).toString();
}

/** "AA" from "Allen Avenue Residents", "TB" from "tunde.b". */
export function initials(name: string | null | undefined): string {
  const clean = (name || "?").replace(/^@/, "").trim();
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

/** @username, falling back to a first name when no username is set. */
export function handle(p: { username?: string | null; full_name?: string | null } | null | undefined): string {
  if (!p) return "@member";
  if (p.username) return `@${p.username.replace(/^@/, "")}`;
  const first = (p.full_name || "member").split(" ")[0].toLowerCase();
  return `@${first}`;
}

/** Days until the next occurrence of a birthday (0 = today), or null. */
export function daysUntilBirthday(dob: string | null | undefined, from = new Date()): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let next = new Date(today.getFullYear(), d.getUTCMonth(), d.getUTCDate());
  if (next < today) next = new Date(today.getFullYear() + 1, d.getUTCMonth(), d.getUTCDate());
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

/** Age they turn on their next birthday. */
export function turningAge(dob: string | null | undefined, from = new Date()): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  const days = daysUntilBirthday(dob, from) ?? 0;
  const next = new Date(from.getTime() + days * 86_400_000);
  return next.getFullYear() - d.getUTCFullYear();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "14 March" */
export function dayMonthLong(dob: string | Date): string {
  const d = new Date(dob);
  return `${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]}`;
}
/** { day: "17", month: "Dec" } for date tiles. */
export function dateTile(dob: string | Date): { day: string; month: string } {
  const d = new Date(dob);
  return { day: String(d.getUTCDate()), month: MONTHS[d.getUTCMonth()] };
}

/** "11:42", "Yesterday", "Mon", "12 Dec" — chat and activity times. */
export function shortTime(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "";
  const d = new Date(iso);
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  const diff = (now.getTime() - d.getTime()) / 86_400_000;
  if (diff < 7) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "Today, 9:12", "Yesterday, 18:40", "12 Dec, 14:05" — wallet activity. */
export function activityTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const t = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `Today, ${t}`;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${t}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${t}`;
}

/** "in 2 days", "today", "tomorrow" */
export function inDays(n: number): string {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  return `in ${n} days`;
}
