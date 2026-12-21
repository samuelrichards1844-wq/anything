"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Eye, EyeOff, Landmark, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { invalidateProfileCache } from "@/lib/profile-cache";
import { Note, Sheet, Skeleton, SubHeader, useToast } from "@/components/ui";
import { naira } from "@/lib/format";

type State = { verified: boolean; verifiedName: string | null; dob: string | null; bank: boolean; phone: boolean };

export default function VerificationPage() {
  const supabase = createClient();
  const toast = useToast();
  const [s, setS] = useState<State | null>(null);
  const [open, setOpen] = useState(false);
  const [nin, setNin] = useState("");
  const [showNin, setShowNin] = useState(false);
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const [{ data: p }, { data: banks }] = await Promise.all([
        supabase.from("profiles").select("is_verified,verified_name,date_of_birth,phone,full_name").eq("id", user.id).single(),
        supabase.from("saved_bank_accounts").select("id").eq("user_id", user.id).limit(1),
      ]);
      setS({
        verified: !!p?.is_verified, verifiedName: p?.verified_name ?? null, dob: p?.date_of_birth ?? null,
        bank: (banks || []).length > 0, phone: !!p?.phone,
      });
      setName(p?.full_name || "");
      setDob(p?.date_of_birth ? String(p.date_of_birth).slice(0, 10) : "");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit() {
    setError("");
    if (!/^\d{11}$/.test(nin)) { setError("Your NIN is 11 digits."); return; }
    if (name.trim().split(/\s+/).length < 2) { setError("Enter your first and last name as on your NIN."); return; }
    if (!dob) { setError("Enter your date of birth."); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/kyc/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nin, full_name: name, dob }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || "Verification failed. Please try again."); return; }
      invalidateProfileCache();
      setS(prev => prev ? { ...prev, verified: true, verifiedName: data.verified_name || name } : prev);
      setOpen(false); setNin("");
      toast.show("Identity verified");
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!s) {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Verification centre" backHref="/profile" />
        <Skeleton h={110} /><Skeleton h={300} />
      </main>
    );
  }

  const level = s.verified ? (s.bank ? 2 : 1) : 0;
  const levels = [
    { n: 0, title: "Basic", icon: <UserCheck size={18} />, done: true,
      body: "Email confirmed. Chat, celebrate birthdays and join your community.", limit: "No borrowing yet" },
    { n: 1, title: "Identity", icon: <ShieldCheck size={18} />, done: s.verified,
      body: s.verified ? `Verified as ${s.verifiedName ?? "you"}.` : "Verify your NIN to contribute to birthdays and send gifts, and later to borrow and lend.",
      limit: `Borrow up to ${naira(50_000)}`,
      action: !s.verified ? <button type="button" className="c-btn sm" onClick={() => setOpen(true)}>Verify NIN</button> : null },
    { n: 2, title: "Bank account", icon: <Landmark size={18} />, done: s.verified && s.bank,
      body: s.bank ? "A bank account in your name is linked for payouts." : "Link a bank account in your name for withdrawals and loan payouts.",
      limit: "Withdraw and receive loans",
      action: !s.bank ? <Link href="/wallet/withdraw" className="c-btn sm outline">Add bank</Link> : null },
    { n: 3, title: "Trusted", icon: <Lock size={18} />, done: false,
      body: "Address and a guarantor from your community. Unlocks the highest limits.", limit: "Coming soon" },
  ];

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Verification centre" backHref="/profile" />

      <section className="c-card green">
        <div className="c-label">Your level</div>
        <div className="c-display" style={{ fontSize: 30 }}>Level {level}</div>
        <div className="c-small">{level === 0
          ? "Verify your identity to start borrowing and lending."
          : level === 1 ? "Link a bank account to receive payouts." : "You can borrow, lend and withdraw."}</div>
      </section>

      <section className="c-list">
        {levels.map(l => (
          <div key={l.n} className="c-item" style={{ alignItems: "flex-start" }}>
            <span className={`c-icon-tile${l.done ? "" : " grey"}`}>{l.icon}</span>
            <div className="c-grow">
              <div className="c-spread">
                <div className="title">Level {l.n} · {l.title}</div>
                {l.done ? <CheckCircle2 size={18} color="var(--c-green)" /> : <Circle size={18} color="var(--c-text-3)" />}
              </div>
              <div className="sub">{l.body}</div>
              <div className="c-tiny" style={{ marginTop: 4, fontWeight: 600 }}>{l.limit}</div>
              {l.action && <div style={{ marginTop: 10 }}>{l.action}</div>}
            </div>
          </div>
        ))}
      </section>

      <Note icon={<Lock size={16} />}>Your NIN is checked with the national database and never shown to other members.</Note>

      <Sheet open={open} onClose={() => !busy && setOpen(false)}>
        <div className="c-h2">Verify your identity</div>
        <div className="c-small" style={{ marginBottom: 14 }}>Use the details exactly as they appear on your NIN slip.</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="c-field"><label htmlFor="nin">NIN</label>
            <div className="c-input-wrap">
              <input id="nin" className="c-input" inputMode="numeric" maxLength={11} type={showNin ? "text" : "password"}
                value={nin} onChange={e => setNin(e.target.value.replace(/\D/g, ""))} style={{ paddingRight: 44 }} />
              <button type="button" className="c-icon-btn plain" style={{ position: "absolute", right: 4 }}
                aria-label={showNin ? "Hide NIN" : "Show NIN"} onClick={() => setShowNin(v => !v)}>
                {showNin ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div></div>
          <div className="c-field"><label htmlFor="fn">Full name</label>
            <input id="fn" className="c-input" value={name} onChange={e => setName(e.target.value)} /></div>
          <div className="c-field"><label htmlFor="db">Date of birth</label>
            <input id="db" className="c-input" type="date" value={dob} onChange={e => setDob(e.target.value)} /></div>
          {error && <div className="c-hint err" role="alert">{error}</div>}
          <button type="button" className="c-btn block" onClick={submit} disabled={busy}>
            {busy ? "Checking…" : "Verify"}
          </button>
        </div>
      </Sheet>
      {toast.node}
    </main>
  );
}
