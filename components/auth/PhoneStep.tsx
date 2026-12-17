"use client";

import { ChevronDown, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { formatLocalPhone, isValidLocalPhone, toE164 } from "./phone";
import { AppleMark, ErrorNote, GoogleMark, Header, s, Toast } from "./ui";

export type CodeSent = { phone: string; masked: string; resendIn: number; devCode?: string };

type OtpRequestResponse = { phone: string; resend_in: number; expires_in: number; dev_code?: string };

export async function requestCode(phone: string, purpose: "signup" | "login"): Promise<CodeSent> {
  const r = await api<OtpRequestResponse>("/auth/otp/request", { body: { phone, purpose } });
  return { phone, masked: r.phone, resendIn: r.resend_in, devCode: r.dev_code };
}

export function PhoneStep({
  purpose,
  initialPhone = "",
  onBack,
  onSent,
}: {
  purpose: "signup" | "login";
  initialPhone?: string;
  onBack: () => void;
  onSent: (sent: CodeSent) => void;
}) {
  const [phone, setPhone] = useState(initialPhone ? formatLocalPhone(initialPhone.replace(/^\+234/, "")) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const valid = isValidLocalPhone(phone);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      onSent(await requestCode(toE164(phone), purpose));
    } catch (err) {
      const e = err as ApiError;
      setError({ message: e.message, code: e.code });
    } finally {
      setBusy(false);
    }
  }

  const soon = (what: string) => setToast(`${what} sign-in is coming soon. Use your phone number for now.`);

  return (
    <>
      <Header onBack={onBack} />
      <h1 className={s.title}>{purpose === "signup" ? "Create your account" : "Welcome back"}</h1>
      <p className={s.lead}>{purpose === "signup" ? "We'll send a code to check it's you." : "Enter your phone number and we'll send you a code."}</p>

      <form onSubmit={submit} noValidate>
        <div className={s.field}>
          <label className={s.label} htmlFor="phone">
            Phone number
          </label>
          <div className={s.phoneRow}>
            <div className={s.country} aria-label="Country code: Nigeria, plus 234">
              NG +234 <ChevronDown size={16} aria-hidden="true" />
            </div>
            <input
              id="phone"
              className={s.input}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="803 123 4521"
              value={phone}
              onChange={(e) => {
                setPhone(formatLocalPhone(e.target.value));
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
              autoFocus
            />
          </div>
        </div>
        <ErrorNote message={error?.message} />
        {error?.code === "no_account" ? (
          <p className={s.hint} style={{ marginTop: -8, marginBottom: 16 }}>
            <Link className={s.link} href="/signup?step=phone">
              Create an account
            </Link>
          </p>
        ) : null}
        <button className={s.primary} type="submit" disabled={!valid || busy}>
          {busy ? "Sending…" : "Send code"}
        </button>
      </form>

      <div className={s.divider}>or continue with</div>
      <div className={s.stack}>
        <button type="button" className={s.secondary} onClick={() => soon("Google")}>
          <GoogleMark /> Google
        </button>
        <button type="button" className={s.dark} onClick={() => soon("Apple")}>
          <AppleMark /> Apple
        </button>
        <button type="button" className={s.secondary} onClick={() => soon("Email")}>
          <Mail size={18} aria-hidden="true" /> Email
        </button>
      </div>

      <div className={s.spacer} />
      {purpose === "signup" ? (
        <>
          <p className={s.legal}>
            By continuing you agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy policy</Link>.
            <br />
            You must be 18 or older.
          </p>
          <p className={s.footerLine}>
            Already have an account?{" "}
            <Link className={s.link} href="/login">
              Log in
            </Link>
          </p>
        </>
      ) : (
        <p className={s.footerLine}>
          New here?{" "}
          <Link className={s.link} href="/signup?step=phone">
            Create an account
          </Link>
        </p>
      )}
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}
