"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, BottomBar, Skeleton, SubHeader, toneFor } from "@/components/ui";
import PinSheet from "@/components/money/PinSheet";
import { handle, naira } from "@/lib/format";

type Person = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; is_verified?: boolean };

const newRequestId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export default function SendPage() {
  return <Suspense fallback={null}><SendScreen /></Suspense>;
}

function SendScreen() {
  const supabase = createClient();
  const params = useSearchParams();
  const requestId = useRef(newRequestId());
  const [me, setMe] = useState<{ id: string; balance: number } | null>(null);
  const [recent, setRecent] = useState<Person[]>([]);
  const [username, setUsername] = useState(params.get("to") || "");
  const [to, setTo] = useState<Person | null>(null);
  const [lookup, setLookup] = useState<"idle" | "finding" | "none">("idle");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const [{ data: p }, { data: tx }] = await Promise.all([
        supabase.from("profiles").select("wallet_balance").eq("id", user.id).single(),
        supabase.from("transactions").select("recipient_id").eq("user_id", user.id).eq("type", "transfer_out")
          .not("recipient_id", "is", null).order("created_at", { ascending: false }).limit(20),
      ]);
      setMe({ id: user.id, balance: Number(p?.wallet_balance || 0) });
      const ids = [...new Set((tx || []).map(t => t.recipient_id as string))].slice(0, 6);
      if (ids.length) {
        const { data: ppl } = await supabase.from("profiles").select("id,full_name,username,avatar_url").in("id", ids);
        setRecent(ids.map(i => (ppl || []).find(x => x.id === i)).filter(Boolean) as Person[]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const u = username.trim().replace(/^@/, "").toLowerCase();
    if (to && to.username === u) return;
    setTo(null);
    if (u.length < 3) { setLookup("idle"); return; }
    setLookup("finding");
    timer.current = setTimeout(async () => {
      const res = await fetch(`/api/search/user?username=${encodeURIComponent(u)}`);
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.profile && j.profile.id !== me?.id) { setTo(j.profile); setLookup("idle"); }
      else setLookup("none");
    }, 400);
    return () => { if (timer.current) clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username, me?.id]);

  const value = Number(amount || 0);

  // Check the form, then ask for the transaction PIN; the transfer runs once it's verified.
  function ask() {
    if (!me || !to) return;
    setError("");
    if (value < 100) { setError("The smallest transfer is ₦100."); return; }
    if (value > me.balance) { setError("Not enough in your wallet."); return; }
    setPinOpen(true);
  }

  async function send() {
    if (!me || !to) return;
    setPinOpen(false);
    setBusy(true);
    const res = await fetch("/api/payments/transfer", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient_id: to.id, amount: value, note: note.trim() || undefined, request_id: requestId.current }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(j.error || "Transfer failed. Try again."); return; }
    setMe(m => m ? { ...m, balance: m.balance - value } : m);
    requestId.current = newRequestId();
    setDone(value);
  }

  if (!me) return <main className="c-screen no-nav"><SubHeader title="Send money" backHref="/wallet" /><Skeleton h={160} /></main>;

  if (done !== null && to) {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Send money" backHref="/wallet" />
        <section className="c-card" style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 28 }}>
          <CheckCircle2 size={48} color="var(--c-green)" />
          <div className="c-h2">{naira(done)} sent</div>
          <div className="c-small">{handle(to)} has it in their wallet now.</div>
        </section>
        <Link href={`/chats/${to.id}`} className="c-btn block">Message {handle(to)}</Link>
        <Link href="/wallet" className="c-btn block outline">Back to wallet</Link>
      </main>
    );
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Send money" subtitle={`Available: ${naira(me.balance)}`} backHref="/wallet" />

      <div className="c-field"><label htmlFor="to">To a Celeray username</label>
        <div className="c-input-wrap"><span className="prefix">@</span>
          <input id="to" className={`c-input${to ? " ok" : ""}`} style={{ paddingLeft: 30 }} autoCapitalize="none" autoFocus={!username}
            value={username.replace(/^@/, "")} onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))} placeholder="username" /></div>
        {lookup === "finding" && <span className="c-hint">Looking…</span>}
        {lookup === "none" && <span className="c-hint err">No member with that username.</span>}
      </div>

      {to ? (
        <div className="c-card tight c-row">
          <Avatar name={to.full_name} src={to.avatar_url} tone={toneFor(to.id)} />
          <div className="c-grow">
            <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>{to.full_name}{to.is_verified && <BadgeCheck size={15} color="var(--c-green)" />}</div>
            <div className="c-small">{handle(to)}</div>
          </div>
        </div>
      ) : recent.length > 0 && (
        <div className="c-row" style={{ gap: 14, overflowX: "auto" }}>
          {recent.map(r => (
            <button key={r.id} type="button" onClick={() => { setTo(r); setUsername(r.username || ""); }}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, width: 60 }}>
              <Avatar name={r.full_name} src={r.avatar_url} tone={toneFor(r.id)} />
              <span className="c-tiny c-ellipsis" style={{ width: 60 }}>{handle(r)}</span>
            </button>
          ))}
        </div>
      )}

      <section className="c-card">
        <div className="c-label">Amount</div>
        <div className="c-row" style={{ gap: 6, marginTop: 4 }}>
          <span className="c-money" style={{ fontSize: 34, color: value ? "var(--c-text)" : "var(--c-text-3)" }}>₦</span>
          <input className="c-grow" inputMode="numeric" value={amount ? Number(amount).toLocaleString() : ""} placeholder="0"
            onChange={e => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))}
            style={{ border: 0, outline: "none", background: "transparent", fontSize: 34, fontWeight: 700, fontFamily: "var(--font-grotesk)", width: "100%" }} />
        </div>
        <div style={{ height: 2, background: value > me.balance ? "var(--c-red)" : "var(--c-green)", margin: "6px 0 0" }} />
      </section>

      <div className="c-field"><label htmlFor="nt">Note <span className="c-hint" style={{ fontWeight: 400 }}>(optional)</span></label>
        <input id="nt" className="c-input" maxLength={120} value={note} onChange={e => setNote(e.target.value)} placeholder="Happy birthday!" /></div>
      <div className="c-tiny">₦0 fee between Celeray members.</div>
      {error && <div className="c-hint err" role="alert">{error}</div>}

      <BottomBar>
        <button type="button" className="c-btn block lg" disabled={busy || !to || value < 100 || value > me.balance} onClick={ask}>
          {busy ? "Sending…" : value && to ? `Send ${naira(value)} with PIN` : "Send with PIN"}
        </button>
      </BottomBar>
      <PinSheet open={pinOpen} onClose={() => setPinOpen(false)} onVerified={send}
        title={to ? `Send ${naira(value)} to ${handle(to)}` : "Send money"} />
    </main>
  );
}
