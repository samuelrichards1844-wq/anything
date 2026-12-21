"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { markSessionOpen } from "@/lib/session";
import AuthScreen, { PasswordInput } from "@/components/auth/AuthScreen";

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = createClient();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function save() {
    setError("");
    if (a.length < 8) { setError("Use at least 8 characters."); return; }
    if (a !== b) { setError("The passwords don't match."); return; }
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password: a });
    setBusy(false);
    if (err) { setError(err.message.includes("session") ? "This reset link has expired. Ask for a new one from the login screen." : err.message); return; }
    markSessionOpen();
    setDone(true);
    setTimeout(() => router.replace("/home"), 1500);
  }

  return (
    <AuthScreen title="Set a new password" subtitle="Choose a password you don't use anywhere else." backHref="/login">
      <div className="c-field"><label htmlFor="p1">New password</label>
        <PasswordInput id="p1" value={a} onChange={setA} show={show} onToggle={() => setShow(v => !v)} autoComplete="new-password" /></div>
      <div className="c-field"><label htmlFor="p2">Confirm password</label>
        <PasswordInput id="p2" value={b} onChange={setB} show={show} onToggle={() => setShow(v => !v)} autoComplete="new-password" onEnter={save} /></div>
      {error && <div className="c-hint err" role="alert">{error}</div>}
      {done && <div className="c-hint ok">Password updated. Taking you home…</div>}
      <button type="button" className="c-btn block lg" onClick={save} disabled={busy || done}>{busy ? "Saving…" : "Save password"}</button>
    </AuthScreen>
  );
}
