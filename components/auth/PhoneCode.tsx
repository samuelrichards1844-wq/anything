"use client";

// Phone number and 6-digit code steps, shared by log in and sign up (backend/ phone OTP).
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { formatLocalPhone, isValidLocalPhone, toE164 } from "@/components/auth/phone";

type Sent = { phone: string; resend_in: number; dev_code?: string };

export function usePhoneCode(purpose: "signup" | "login") {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<Sent | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send() {
    setError("");
    if (!isValidLocalPhone(phone)) { setError("Enter a valid Nigerian mobile number, like 803 123 4521."); return false; }
    setBusy(true);
    try {
      const r = await api<Sent>("/auth/otp/request", { body: { phone: toE164(phone), purpose } });
      setSent(r); setCooldown(r.resend_in ?? 60); setCode("");
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not send the code. Try again.");
      return false;
    } finally { setBusy(false); }
  }

  async function verify<T = any>(): Promise<T | null> {
    setError("");
    if (!/^\d{6}$/.test(code)) { setError("Enter the 6-digit code."); return null; }
    setBusy(true);
    try {
      return await api<T>("/auth/otp/verify", { body: { phone: toE164(phone), code } });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not check the code. Try again.");
      return null;
    } finally { setBusy(false); }
  }

  return { phone, setPhone, code, setCode, sent, setSent, cooldown, busy, error, setError, send, verify };
}

export function PhoneField({ value, onChange, onEnter }: { value: string; onChange: (v: string) => void; onEnter?: () => void }) {
  return (
    <div className="c-field"><label htmlFor="ph">Phone number</label>
      <div className="c-input-wrap"><span className="prefix">+234</span>
        <input id="ph" className="c-input" style={{ paddingLeft: 58 }} type="tel" inputMode="numeric" autoComplete="tel-national"
          value={value} onChange={e => onChange(formatLocalPhone(e.target.value))} placeholder="803 123 4521"
          onKeyDown={e => { if (e.key === "Enter") onEnter?.(); }} /></div>
    </div>
  );
}

export function CodeField({ value, onChange, onEnter, devCode }: { value: string; onChange: (v: string) => void; onEnter?: () => void; devCode?: string }) {
  return (
    <div className="c-field"><label htmlFor="otp">6-digit code</label>
      <input id="otp" className="c-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
        style={{ letterSpacing: 8, fontSize: 22, textAlign: "center", fontWeight: 700 }}
        value={value} onChange={e => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="••••••"
        onKeyDown={e => { if (e.key === "Enter") onEnter?.(); }} />
      {devCode && <span className="c-hint">Test mode, no SMS sent. Your code is <b>{devCode}</b>.</span>}
    </div>
  );
}
