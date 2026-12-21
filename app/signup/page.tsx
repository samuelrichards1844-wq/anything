"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import AuthScreen, { PasswordInput } from "@/components/auth/AuthScreen";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ageOn(dob: string): number {
  const d = new Date(dob), now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) a--;
  return a;
}

export default function SignupPage() {
  const supabase = createClient();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [dob, setDob] = useState("");
  const [phone, setPhone] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function next() {
    setError("");
    if (!EMAIL_RE.test(email.trim())) { setError("Enter a valid email address."); return; }
    if (password.length < 8) { setError("Use at least 8 characters for your password."); return; }
    if (!agree) { setError("Please agree to the Terms and Privacy policy."); return; }
    setStep(2);
  }

  async function create() {
    setError("");
    const user = username.trim().replace(/^@/, "").toLowerCase();
    if (fullName.trim().split(/\s+/).length < 2) { setError("Enter your first and last name."); return; }
    if (!/^[a-z0-9_.]{3,20}$/.test(user)) { setError("Usernames are 3 to 20 letters, numbers, dots or underscores."); return; }
    if (!dob) { setError("Enter your date of birth."); return; }
    if (ageOn(dob) < 18) { setError("You must be 18 or older to use Celeray."); return; }
    setBusy(true);
    const { error: err } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/confirm`,
        data: { full_name: fullName.trim(), username: user, phone: phone.trim() || null, date_of_birth: dob },
      },
    });
    setBusy(false);
    if (err) {
      const m = err.message.toLowerCase();
      setError(m.includes("database") || m.includes("duplicate") ? "That username may be taken. Try another."
        : m.includes("registered") ? "An account with this email already exists. Log in instead." : err.message);
      return;
    }
    setStep(3);
  }

  async function resend() {
    const { error: err } = await supabase.auth.resend({
      type: "signup", email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    setNote(err ? { ok: false, text: err.message } : { ok: true, text: "Sent again. Check your inbox and spam." });
    if (!err) setCooldown(60);
  }

  const terms = (
    <span>Already have an account? <Link href="/login" style={{ color: "var(--c-green)", fontWeight: 600 }}>Log in</Link></span>
  );

  if (step === 3) {
    return (
      <AuthScreen title="Check your email" backHref="/login"
        subtitle={<>We sent a link to <b style={{ color: "var(--c-text)" }}>{email}</b>. Tap it to activate your account.</>}
        footer={terms}>
        <div className="c-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
          <span className="c-icon-tile" style={{ width: 56, height: 56, borderRadius: 18 }}><MailCheck size={26} /></span>
          <div className="c-small">The link opens Celeray and signs you in. If you can&apos;t see it within two minutes, check spam.</div>
        </div>
        {note && <div className={`c-hint ${note.ok ? "ok" : "err"}`}>{note.text}</div>}
        <button type="button" className="c-btn block outline" disabled={cooldown > 0} onClick={resend}>
          {cooldown > 0 ? `Resend in 0:${String(cooldown).padStart(2, "0")}` : "Resend email"}
        </button>
      </AuthScreen>
    );
  }

  if (step === 2) {
    return (
      <AuthScreen title="Tell us about you" subtitle="Your username is what other members see." footer={terms}>
        <Progress step={2} />
        <div className="c-field"><label htmlFor="fn">Full name</label>
          <input id="fn" className="c-input" autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="As on your ID" />
          <span className="c-hint">Kept private. Only used to verify you.</span></div>
        <div className="c-field"><label htmlFor="un">Username</label>
          <div className="c-input-wrap"><span className="prefix">@</span>
            <input id="un" className="c-input" style={{ paddingLeft: 30 }} autoCapitalize="none" value={username}
              onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))} placeholder="chidi.okeke" /></div></div>
        <div className="c-field"><label htmlFor="db">Date of birth</label>
          <input id="db" className="c-input" type="date" value={dob} onChange={e => setDob(e.target.value)} />
          <span className="c-hint">Your community celebrates you on this day. It can only be set once.</span></div>
        <div className="c-field"><label htmlFor="ph">Phone <span className="c-hint" style={{ fontWeight: 400 }}>(optional)</span></label>
          <input id="ph" className="c-input" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0803 123 4521" /></div>
        {error && <div className="c-hint err" role="alert">{error}</div>}
        <div className="c-row">
          <button type="button" className="c-btn lg outline" onClick={() => setStep(1)}>Back</button>
          <button type="button" className="c-btn lg c-grow" onClick={create} disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
        </div>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Create your account" subtitle="Join your community on Celeray." backHref="/splash"
      footer={<>
        <span>By continuing you agree to the <Link href="/terms" style={{ color: "var(--c-green)", fontWeight: 600 }}>Terms</Link> and{" "}
          <Link href="/privacy" style={{ color: "var(--c-green)", fontWeight: 600 }}>Privacy policy</Link>. You must be 18 or older.</span>
        {terms}
      </>}>
      <Progress step={1} />
      <div className="c-field"><label htmlFor="em">Email</label>
        <input id="em" className="c-input" type="email" inputMode="email" autoComplete="email" value={email}
          onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></div>
      <div className="c-field"><label htmlFor="pw">Password</label>
        <PasswordInput id="pw" value={password} onChange={setPassword} show={show} onToggle={() => setShow(v => !v)}
          autoComplete="new-password" onEnter={next} />
        <span className="c-hint">At least 8 characters.</span></div>
      <label className="c-row" style={{ gap: 10, fontSize: 13.5 }}>
        <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--c-green)" }} />
        I agree to the Terms and Privacy policy
      </label>
      {error && <div className="c-hint err" role="alert">{error}</div>}
      <button type="button" className="c-btn block lg" onClick={next}>Continue</button>
    </AuthScreen>
  );
}

function Progress({ step }: { step: 1 | 2 }) {
  return (
    <div className="c-row" style={{ gap: 6, marginTop: -8 }}>
      {[1, 2].map(s => (
        <span key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: s <= step ? "var(--c-green)" : "#DADDD6" }} />
      ))}
    </div>
  );
}
