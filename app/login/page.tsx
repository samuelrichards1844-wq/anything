"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { markSessionOpen } from "@/lib/session";
import AuthScreen, { PasswordInput } from "@/components/auth/AuthScreen";
import { Sheet } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [forgot, setForgot] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function login() {
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    setBusy(true); setError(""); setUnconfirmed(false); setNote(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setBusy(false);
      const m = err.message.toLowerCase();
      if (m.includes("not confirmed")) { setUnconfirmed(true); setError("Confirm your email first. Check your inbox."); }
      else setError(m.includes("invalid") ? "That email and password don't match." : err.message);
      return;
    }
    markSessionOpen();
    router.replace("/home");
    router.refresh();
  }

  async function resend() {
    const { error: err } = await supabase.auth.resend({
      type: "signup", email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    setNote(err ? { ok: false, text: err.message } : { ok: true, text: "Confirmation email sent. Check your inbox and spam." });
    if (!err) setCooldown(60);
  }

  async function sendReset() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setNote({ ok: false, text: "Enter the email you signed up with." }); return; }
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/confirm?type=recovery`,
    });
    setNote(err ? { ok: false, text: err.message } : { ok: true, text: "We sent a reset link to your email." });
    if (!err) { setCooldown(60); setForgot(false); }
  }

  return (
    <AuthScreen
      title="Welcome back"
      subtitle="Log in to your Celeray account."
      backHref="/splash"
      footer={<>
        <span>New to Celeray? <Link href="/signup" style={{ color: "var(--c-green)", fontWeight: 600 }}>Create an account</Link></span>
      </>}
    >
      <div className="c-field"><label htmlFor="em">Email</label>
        <input id="em" className="c-input" type="email" inputMode="email" autoComplete="email" value={email}
          onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></div>
      <div className="c-field">
        <div className="c-spread"><label htmlFor="pw" style={{ fontWeight: 600, fontSize: 13.5 }}>Password</label>
          <button type="button" className="c-btn link" style={{ fontSize: 13 }} onClick={() => { setNote(null); setForgot(true); }}>Forgot password?</button></div>
        <PasswordInput id="pw" value={password} onChange={setPassword} show={show} onToggle={() => setShow(v => !v)}
          autoComplete="current-password" onEnter={login} />
      </div>

      {error && <div className="c-hint err" role="alert">{error}</div>}
      {unconfirmed && (
        <button type="button" className="c-btn link" style={{ alignSelf: "flex-start", fontSize: 13.5 }} disabled={cooldown > 0} onClick={resend}>
          {cooldown > 0 ? `Resend in 0:${String(cooldown).padStart(2, "0")}` : "Resend confirmation email"}
        </button>
      )}
      {note && !forgot && <div className={`c-hint ${note.ok ? "ok" : "err"}`}>{note.text}</div>}

      <button type="button" className="c-btn block lg" onClick={login} disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>

      <Sheet open={forgot} onClose={() => setForgot(false)}>
        <div className="c-h2">Reset your password</div>
        <div className="c-small" style={{ margin: "4px 0 14px" }}>We&apos;ll email you a link to set a new one.</div>
        <div className="c-col">
          <input className="c-input" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
          {note && <div className={`c-hint ${note.ok ? "ok" : "err"}`}>{note.text}</div>}
          <button type="button" className="c-btn block" disabled={cooldown > 0} onClick={sendReset}>
            {cooldown > 0 ? `Try again in ${cooldown}s` : "Send reset link"}
          </button>
        </div>
      </Sheet>
    </AuthScreen>
  );
}
