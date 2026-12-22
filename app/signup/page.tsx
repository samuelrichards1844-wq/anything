"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, type Me } from "@/lib/api";
import { createClient } from "@/lib/db/client";
import { markSessionOpen } from "@/lib/session";
import AuthScreen from "@/components/auth/AuthScreen";
import { CodeField, PhoneField, usePhoneCode } from "@/components/auth/PhoneCode";

function ageOn(dob: string): number {
  const d = new Date(dob), now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) a--;
  return a;
}

export default function SignupPage() {
  const router = useRouter();
  const f = usePhoneCode("signup");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [agree, setAgree] = useState(false);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [userNote, setUserNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [dob, setDob] = useState("");
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Arriving from log in with sign-up unfinished: go straight to the details step.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("step") === "about") setStep(3);
    // An invite link (/signup?ref=CHIDI-7Q2K) is remembered until sign-up finishes.
    const ref = (q.get("ref") || "").trim().toUpperCase();
    if (/^[A-Z]{1,8}-[A-Z0-9]{4}$/.test(ref)) localStorage.setItem("celeray_ref", ref);
    setInvite(localStorage.getItem("celeray_ref") || "");
  }, []);

  // Live username check.
  useEffect(() => {
    if (step !== 3 || username.length < 3) { setUserNote(null); return; }
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; message: string }>(`/auth/username-available?username=${encodeURIComponent(username)}`);
        setUserNote({ ok: r.available, text: r.message });
      } catch { setUserNote(null); }
    }, 350);
    return () => clearTimeout(t);
  }, [username, step]);

  async function sendCode() {
    if (!agree) { f.setError("Please agree to the Terms and Privacy policy."); return; }
    if (await f.send()) setStep(2);
  }

  async function confirm() {
    const me = await f.verify<Me & { is_new: boolean }>();
    if (!me) return;
    markSessionOpen();
    if (me.user.onboarding_step === "profile") { setStep(3); return; }
    router.replace("/home");
    router.refresh();
  }

  async function create() {
    setError("");
    const user = username.trim().replace(/^@/, "").toLowerCase();
    if (fullName.trim().split(/\s+/).length < 2) { setError("Enter your first and last name."); return; }
    if (!/^[a-z0-9_.]{3,20}$/.test(user)) { setError("Usernames are 3 to 20 letters, numbers, dots or underscores."); return; }
    if (!dob) { setError("Enter your date of birth."); return; }
    if (ageOn(dob) < 18) { setError("You must be 18 or older to use Celeray."); return; }
    setBusy(true);
    try {
      await api("/me/profile", { method: "PUT", body: { full_name: fullName.trim(), username: user, date_of_birth: dob } });
      // There is no role to pick any more: anyone can borrow and lend. Communities are joined from the app.
      await api("/me/market-role", { method: "PUT", body: { role: null } });
      if (invite.trim()) {
        // A wrong code shouldn't stop sign-up; it can be entered again from Invite and earn.
        await createClient().rpc("invite_claim", { p_code: invite.trim() }).then(() => {}, () => {});
        localStorage.removeItem("celeray_ref");
      }
      router.replace("/home");
      router.refresh();
    } catch (e) {
      setBusy(false);
      setError(e instanceof ApiError ? e.message : "Could not save your details. Try again.");
    }
  }

  const login = <span>Already have an account? <Link href="/login" style={{ color: "var(--c-green)", fontWeight: 600 }}>Log in</Link></span>;

  if (step === 3) {
    return (
      <AuthScreen title="Tell us about you" subtitle="Your username is what other members see." footer={login}>
        <Progress step={3} />
        <div className="c-field"><label htmlFor="fn">Full name</label>
          <input id="fn" className="c-input" autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="As on your ID" />
          <span className="c-hint">Kept private. Only used to verify you.</span></div>
        <div className="c-field"><label htmlFor="un">Username</label>
          <div className="c-input-wrap"><span className="prefix">@</span>
            <input id="un" className="c-input" style={{ paddingLeft: 30 }} autoCapitalize="none" value={username}
              onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))} placeholder="chidi.okeke" /></div>
          {userNote && <span className={`c-hint ${userNote.ok ? "ok" : "err"}`}>{userNote.text}</span>}</div>
        <div className="c-field"><label htmlFor="db">Date of birth</label>
          <input id="db" className="c-input" type="date" value={dob} onChange={e => setDob(e.target.value)} />
          <span className="c-hint">Your community celebrates you on this day. It can only be set once.</span></div>
        <div className="c-field"><label htmlFor="ic">Invite code <span style={{ fontWeight: 400, color: "var(--c-text-3)" }}>(optional)</span></label>
          <input id="ic" className="c-input" autoCapitalize="characters" maxLength={13} value={invite}
            onChange={e => setInvite(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} placeholder="CHIDI-7Q2K" /></div>
        {error && <div className="c-hint err" role="alert">{error}</div>}
        <button type="button" className="c-btn block lg" onClick={create} disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
      </AuthScreen>
    );
  }

  if (step === 2 && f.sent) {
    return (
      <AuthScreen title="Verify your number" footer={login}
        subtitle={<>We sent a 6-digit code to <b style={{ color: "var(--c-text)" }}>{f.sent.phone}</b>.</>}>
        <Progress step={2} />
        <CodeField value={f.code} onChange={f.setCode} onEnter={confirm} devCode={f.sent.dev_code} />
        {f.error && <div className="c-hint err" role="alert">{f.error}</div>}
        <button type="button" className="c-btn block lg" onClick={confirm} disabled={f.busy}>{f.busy ? "Checking…" : "Verify"}</button>
        <div className="c-spread">
          <button type="button" className="c-btn link" style={{ fontSize: 13.5 }} onClick={() => { f.setSent(null); setStep(1); }}>Change number</button>
          <button type="button" className="c-btn link" style={{ fontSize: 13.5 }} disabled={f.cooldown > 0 || f.busy} onClick={f.send}>
            {f.cooldown > 0 ? `Resend in 0:${String(f.cooldown).padStart(2, "0")}` : "Resend code"}
          </button>
        </div>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Create your account" subtitle="Join your community on Celeray." backHref="/splash"
      footer={<>
        <span>By continuing you agree to the <Link href="/terms" style={{ color: "var(--c-green)", fontWeight: 600 }}>Terms</Link> and{" "}
          <Link href="/privacy" style={{ color: "var(--c-green)", fontWeight: 600 }}>Privacy policy</Link>. You must be 18 or older.</span>
        {login}
      </>}>
      <Progress step={1} />
      <PhoneField value={f.phone} onChange={f.setPhone} onEnter={sendCode} />
      <label className="c-row" style={{ gap: 10, fontSize: 13.5 }}>
        <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--c-green)" }} />
        I agree to the Terms and Privacy policy
      </label>
      {f.error && <div className="c-hint err" role="alert">{f.error}</div>}
      <button type="button" className="c-btn block lg" onClick={sendCode} disabled={f.busy}>{f.busy ? "Sending…" : "Send code"}</button>
    </AuthScreen>
  );
}

function Progress({ step }: { step: 1 | 2 | 3 }) {
  return (
    <div className="c-row" style={{ gap: 6, marginTop: -8 }}>
      {[1, 2, 3].map(s => (
        <span key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: s <= step ? "var(--c-green)" : "#DADDD6" }} />
      ))}
    </div>
  );
}
