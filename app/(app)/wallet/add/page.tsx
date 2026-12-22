"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CreditCard, Landmark, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { payWithPaystack, usePaystack } from "@/lib/paystack";
import { BottomBar, Note, Segmented, Skeleton, SubHeader, useToast } from "@/components/ui";
import { naira } from "@/lib/format";
import { BankTransferPanel } from "@/components/money/AccountNumber";

type Card = { id: string; card_type?: string | null; last4?: string | null; exp_month?: string | null; exp_year?: string | null; bank?: string | null; is_default?: boolean | null };
const QUICK = [5000, 10000, 20000, 50000];

export default function AddMoneyPage() {
  const supabase = createClient();
  const toast = useToast();
  const { ready, failed } = usePaystack();
  const [me, setMe] = useState<{ id: string; email: string; balance: number } | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [tab, setTab] = useState<"transfer" | "card">("transfer");
  const [method, setMethod] = useState<"new" | "saved">("new");
  const [cardId, setCardId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function refresh(uid: string) {
    const { data } = await supabase.from("profiles").select("wallet_balance").eq("id", uid).single();
    setMe(m => m ? { ...m, balance: Number(data?.wallet_balance || 0) } : m);
  }

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const [{ data: p }, { data: c }] = await Promise.all([
        supabase.from("profiles").select("wallet_balance").eq("id", user.id).single(),
        supabase.from("saved_cards").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      ]);
      setMe({ id: user.id, email: user.email || "", balance: Number(p?.wallet_balance || 0) });
      const list = (c || []) as Card[];
      setCards(list);
      if (list.length) { setMethod("saved"); setCardId((list.find(x => x.is_default) || list[0]).id); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = Number(amount || 0);

  async function pay() {
    if (!me) return;
    setError("");
    if (value < 100) { setError("The smallest top-up is ₦100."); return; }
    setBusy(true);
    try {
      let reference: string | null = null;
      if (method === "saved" && cardId) {
        const res = await fetch("/api/payments/charge-card", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ card_id: cardId, amount: value }),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) { setError(j.error || "Your card was declined. Try another way."); return; }
        reference = j.reference ?? null;
      } else {
        reference = await payWithPaystack({
          email: me.email, amount: value * 100, channels: ["card", "ussd", "bank_transfer"],
          metadata: { user_id: me.id, custom_fields: [{ display_name: "User ID", variable_name: "user_id", value: me.id }] },
        });
        if (!reference) return; // closed
      }
      if (reference) {
        await fetch("/api/payments/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference }) });
      }
      await refresh(me.id);
      setDone(value);
      setAmount("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment didn't open. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function addCard() {
    if (!me) return;
    setError("");
    try {
      const reference = await payWithPaystack({
        email: me.email, amount: 5000, channels: ["card"], label: "Add card", refPrefix: "card",
        metadata: { custom_fields: [{ display_name: "Purpose", variable_name: "purpose", value: "card_authorization" }] },
      });
      if (!reference) return;
      const res = await fetch("/api/payments/save-card", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference, user_id: me.id }),
      });
      const j = await res.json().catch(() => ({}));
      if (j.card) { setCards(c => [j.card, ...c]); setCardId(j.card.id); setMethod("saved"); toast.show("Card saved"); }
      else setError(j.error || "We couldn't save that card.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open card details.");
    }
  }

  async function removeCard(id: string) {
    await supabase.from("saved_cards").delete().eq("id", id);
    setCards(c => c.filter(x => x.id !== id));
    if (cardId === id) setCardId(null);
  }

  if (!me) return <main className="c-screen no-nav"><SubHeader title="Add money" backHref="/wallet" /><Skeleton h={160} /></main>;

  if (done !== null) {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Add money" backHref="/wallet" />
        <section className="c-card" style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 28 }}>
          <CheckCircle2 size={48} color="var(--c-green)" />
          <div className="c-h2">{naira(done)} on its way</div>
          <div className="c-small">Card payments land in seconds; bank transfers can take a few minutes. Balance now {naira(me.balance)}.</div>
        </section>
        <Link href="/wallet" className="c-btn block">Back to wallet</Link>
        <button type="button" className="c-btn block outline" onClick={() => setDone(null)}>Add more</button>
      </main>
    );
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Add money" subtitle={`Balance: ${naira(me.balance)}`} backHref="/wallet" />
      <Segmented value={tab} onChange={setTab} options={[{ value: "transfer", label: "Bank transfer" }, { value: "card", label: "Card" }]} />

      {tab === "transfer" ? (
        <BankTransferPanel onCheck={async () => {
          const j = await fetch("/api/wallet/account", { method: "POST" }).then(r => r.json()).catch(() => ({}));
          await refresh(me.id);
          return Number(j.credited || 0);
        }} />
      ) : <>

      <section className="c-card">
        <div className="c-label">Amount</div>
        <div className="c-row" style={{ gap: 6, marginTop: 4 }}>
          <span className="c-money" style={{ fontSize: 34, color: value ? "var(--c-text)" : "var(--c-text-3)" }}>₦</span>
          <input className="c-grow" inputMode="numeric" autoFocus value={amount ? Number(amount).toLocaleString() : ""} placeholder="0"
            onChange={e => setAmount(e.target.value.replace(/\D/g, "").slice(0, 8))}
            style={{ border: 0, outline: "none", background: "transparent", fontSize: 34, fontWeight: 700, fontFamily: "var(--font-grotesk)", width: "100%" }} />
        </div>
        <div style={{ height: 2, background: "var(--c-green)", margin: "6px 0 12px" }} />
        <div className="c-chips">
          {QUICK.map(q => <button key={q} type="button" className="c-chip" onClick={() => setAmount(String(q))}>{naira(q)}</button>)}
        </div>
      </section>

      <Segmented value={method} onChange={setMethod} options={[
        { value: "new", label: "New card or USSD" }, { value: "saved", label: `Saved cards${cards.length ? ` (${cards.length})` : ""}` },
      ]} />

      {method === "new" ? (
        <section className="c-list">
          <div className="c-item"><span className="c-icon-tile"><Landmark size={18} /></span>
            <div className="c-grow"><div className="title">Card or USSD</div><div className="sub">Paystack takes your card, or gives you a USSD code.</div></div></div>
        </section>
      ) : (
        <section className="c-list">
          {cards.map(c => (
            <label key={c.id} className="c-item" style={{ cursor: "pointer" }}>
              <input type="radio" name="card" checked={cardId === c.id} onChange={() => setCardId(c.id)} style={{ accentColor: "var(--c-green)", width: 18, height: 18 }} />
              <span className="c-icon-tile grey"><CreditCard size={18} /></span>
              <div className="c-grow">
                <div className="title">{(c.card_type || "Card").toUpperCase()} ···· {c.last4}</div>
                <div className="sub">{[c.bank, c.exp_month && `exp ${c.exp_month}/${String(c.exp_year).slice(-2)}`].filter(Boolean).join(" · ")}</div>
              </div>
              <button type="button" className="c-icon-btn plain" aria-label="Remove card" onClick={e => { e.preventDefault(); removeCard(c.id); }}><Trash2 size={17} /></button>
            </label>
          ))}
          <button type="button" className="c-item" onClick={addCard} disabled={!ready}>
            <span className="c-icon-tile"><Plus size={18} /></span>
            <div className="c-grow"><div className="title">Add a card</div><div className="sub">We charge ₦50 to check it&apos;s yours</div></div>
          </button>
        </section>
      )}

      {failed && <div className="c-hint err">Payments couldn&apos;t load. Check your connection or turn off ad blockers.</div>}
      {error && <div className="c-hint err" role="alert">{error}</div>}
      <Note>Money you add is available straight away to send, gift or contribute.</Note>

      <BottomBar>
        <button type="button" className="c-btn block lg" disabled={busy || value < 100 || (method === "new" && !ready) || (method === "saved" && !cardId)} onClick={pay}>
          {busy ? "Processing…" : value ? `Add ${naira(value)}` : "Add money"}
        </button>
      </BottomBar>
      </>}
      {toast.node}
    </main>
  );
}
