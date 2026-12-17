import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { config } from "./config";

export function hmac(value: string): string {
  return createHmac("sha256", config.authSecret).update(value).digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function newOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}
