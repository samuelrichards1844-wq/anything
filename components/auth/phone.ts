/** "8031234521" -> "803 123 4521" while typing. Accepts a leading 0 (0803 123 4521). */
export function formatLocalPhone(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  const lead = d.startsWith("0") ? 4 : 3;
  const parts = [d.slice(0, lead), d.slice(lead, lead + 3), d.slice(lead + 3)].filter(Boolean);
  return parts.join(" ");
}

/** Same rule as the backend: Nigerian mobile, 10 digits after the country code. */
export function isValidLocalPhone(raw: string): boolean {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0")) d = d.slice(1);
  return /^[789][01]\d{8}$/.test(d);
}

export function toE164(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0")) d = d.slice(1);
  return `+234${d}`;
}
