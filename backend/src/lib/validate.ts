import { badRequest } from "./errors";

/** Normalise a Nigerian mobile number to E.164 (+234XXXXXXXXXX). */
export function normalizeNigerianPhone(input: unknown): string {
  if (typeof input !== "string") throw badRequest("invalid_phone", "Enter your phone number.");
  let digits = input.replace(/[\s()-]/g, "");
  if (digits.startsWith("+234")) digits = digits.slice(4);
  else if (digits.startsWith("234") && digits.length === 13) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!/^[789][01]\d{8}$/.test(digits)) {
    throw badRequest("invalid_phone", "Enter a valid Nigerian mobile number, like 803 123 4521.");
  }
  return `+234${digits}`;
}

export function maskPhone(e164: string): string {
  // +2348031234521 -> +234 803 *** 4521
  const local = e164.slice(4);
  return `+234 ${local.slice(0, 3)} *** ${local.slice(-4)}`;
}

export function normalizeFullName(input: unknown): string {
  if (typeof input !== "string") throw badRequest("invalid_name", "Enter your full name.");
  const name = input.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) {
    throw badRequest("invalid_name", "Your name should be between 2 and 80 characters.");
  }
  if (!/^[\p{L}][\p{L}\p{M}'’.\- ]*$/u.test(name)) {
    throw badRequest("invalid_name", "Use letters only, as on your BVN.");
  }
  if (name.split(" ").length < 2) {
    throw badRequest("invalid_name", "Enter your first and last name, as on your BVN.");
  }
  return name;
}

const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "support", "help", "celeray", "takers", "system", "root",
  "moderator", "mod", "staff", "official", "security", "billing", "payments", "wallet",
  "market", "community", "me", "you", "null", "undefined", "api", "www",
]);

export function normalizeUsername(input: unknown): string {
  if (typeof input !== "string") throw badRequest("invalid_username", "Choose a username.");
  const username = input.trim().replace(/^@/, "").toLowerCase();
  if (username.length < 3 || username.length > 20) {
    throw badRequest("invalid_username", "Usernames are 3 to 20 characters.");
  }
  if (!/^[a-z0-9._]+$/.test(username)) {
    throw badRequest("invalid_username", "Use letters, numbers, dots and underscores only.");
  }
  if (/^[._]|[._]$/.test(username) || /\.\./.test(username)) {
    throw badRequest("invalid_username", "Usernames can't start or end with a dot or underscore, or have two dots in a row.");
  }
  if (RESERVED_USERNAMES.has(username)) {
    throw badRequest("username_taken", "This username isn't available.");
  }
  return username;
}

/** Validate an ISO date (YYYY-MM-DD) for someone aged 18 to 120. */
export function validateDateOfBirth(input: unknown, now = new Date()): string {
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    throw badRequest("invalid_dob", "Enter your date of birth.");
  }
  const [y, m, d] = input.split("-").map(Number);
  const dob = new Date(Date.UTC(y, m - 1, d));
  if (dob.getUTCFullYear() !== y || dob.getUTCMonth() !== m - 1 || dob.getUTCDate() !== d) {
    throw badRequest("invalid_dob", "Enter a real date.");
  }
  let age = now.getUTCFullYear() - y;
  const beforeBirthday =
    now.getUTCMonth() < m - 1 || (now.getUTCMonth() === m - 1 && now.getUTCDate() < d);
  if (beforeBirthday) age -= 1;
  if (age < 18) throw badRequest("too_young", "You must be 18 or older to use Celeray.");
  if (age > 120) throw badRequest("invalid_dob", "Check the year of your date of birth.");
  return input;
}

export function oneOf<T extends string>(input: unknown, allowed: readonly T[], code: string, message: string): T {
  if (typeof input !== "string" || !(allowed as readonly string[]).includes(input)) {
    throw badRequest(code, message);
  }
  return input as T;
}
