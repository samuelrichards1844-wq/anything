"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { markSessionOpen } from "@/lib/session";
import AuthScreen from "@/components/auth/AuthScreen";
import { CodeField, PhoneField, usePhoneCode } from "@/components/auth/PhoneCode";
import type { Me } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const f = usePhoneCode("login");

  async function confirm() {
    const me = await f.verify<Me>();
    if (!me) return;
    markSessionOpen();
    // Someone who stopped half way through sign-up finishes it first.
    router.replace(me.user.onboarding_step === "profile" ? "/signup?step=about" : "/home");
    router.refresh();
  }

  const footer = <span>New to Celeray? <Link href="/signup" style={{ color: "var(--c-green)", fontWeight: 600 }}>Create an account</Link></span>;

  if (f.sent) {
    return (
      <AuthScreen title="Enter your code" backHref="/login" footer={footer}
        subtitle={<>We sent a 6-digit code to <b style={{ color: "var(--c-text)" }}>{f.sent.phone}</b>.</>}>
        <CodeField value={f.code} onChange={f.setCode} onEnter={confirm} devCode={f.sent.dev_code} />
        {f.error && <div className="c-hint err" role="alert">{f.error}</div>}
        <button type="button" className="c-btn block lg" onClick={confirm} disabled={f.busy}>{f.busy ? "Checking…" : "Log in"}</button>
        <div className="c-spread">
          <button type="button" className="c-btn link" style={{ fontSize: 13.5 }} onClick={() => f.setSent(null)}>Change number</button>
          <button type="button" className="c-btn link" style={{ fontSize: 13.5 }} disabled={f.cooldown > 0 || f.busy} onClick={f.send}>
            {f.cooldown > 0 ? `Resend in 0:${String(f.cooldown).padStart(2, "0")}` : "Resend code"}
          </button>
        </div>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Welcome back" subtitle="Log in with your phone number." backHref="/splash" footer={footer}>
      <PhoneField value={f.phone} onChange={f.setPhone} onEnter={f.send} />
      {f.error && <div className="c-hint err" role="alert">{f.error}</div>}
      <button type="button" className="c-btn block lg" onClick={f.send} disabled={f.busy}>{f.busy ? "Sending…" : "Send code"}</button>
    </AuthScreen>
  );
}
