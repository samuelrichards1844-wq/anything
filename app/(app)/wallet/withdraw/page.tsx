"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Landmark, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BottomBar, Note, Sheet, Skeleton, SubHeader, useToast } from "@/components/ui";
import { naira } from "@/lib/format";

type Bank = { id: string; bank_name: string; bank_code?: string | null; account_number: string; account_name: string; is_default?: boolean | null };

export default function WithdrawPage() {
  const supabase = createClient();
  const toast = useToast();
  const [me, setMe] = useState<{ id: string; balance: number; locked: number; verified: boolean } | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [bankId, setBankId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [nb, setNb] = useState({ bank_name: "", account_number: "", account_name: "", err: "", busy: false });

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const [{ data: p }, res] = await Promise.all([
        supabase.from("profiles").select("wallet_balance,balance_locked,is_verified").eq("id", user.id).single(),
        fetch("/api/profile/bank-accounts").then(r => r.json()).catch(() => ({ data: [] })),
      ]);
      setMe({ id: user.id, balance: Number(p?.wallet_balance || 0), locked: Number(p?.balance_locked || 0), verified: !!p?.is_verified });
      const list = (res.data || []) as Bank[];
      setBanks(list);
      if (list.length) setBankId((list.find(b => b.is_default) || list[0]).id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = Number(amount || 0);
  const bank = banks.find(b => b.id === bankId);

  async function withdraw() {
    if (!me || !bank) return;
    setError("");
    if (value < 100) { setError("The smallest withdrawal is ₦100."); return; }
    if (value > me.balance) { setError("That's more than your available balance."); return; }
    setBusy(true);
    const res = await fetch("/api/payments/withdraw", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: value, bank_name: bank.bank_name, account_number: bank.account_number, account_name: bank.account_name }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(j.error || "Withdrawal failed. Try again."); return; }
    setMe(m => m ? { ...m, balance: m.balance - value } : m);
    setDone(value);
    setAmount("");
  }

  async function saveBank() {
    if (!nb.bank_name.trim() || !/^\d{10}$/.test(nb.account_number) || !nb.account_name.trim()) {
      setNb(v => ({ ...v, err: "Enter the bank, a 10-digit account number and the account name." })); return;
    }
    setNb(v => ({ ...v, busy: true, err: "" }));
    const res = await fetch("/api/profile/bank-accounts", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bank_name: nb.bank_name.trim(), bank_code: "", account_number: nb.account_number, account_name: nb.account_name.trim() }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.data) { setNb(v => ({ ...v, busy: false, err: j.error || "Couldn't save the account." })); return; }
    setBanks(b => [j.data as Bank, ...b]);
    setBankId(j.data.id);
    setNb({ bank_name: "", account_number: "", account_name: "", err: "", busy: false });
    setAdding(false);
    toast.show("Bank account saved");
  }

  async function removeBank(id: string) {
    await supabase.from("saved_bank_accounts").delete().eq("id", id);
    setBanks(b => b.filter(x => x.id !== id));
    if (bankId === id) setBankId(null);
  }

  if (!me) return <main className="c-screen no-nav"><SubHeader title="Withdraw" backHref="/wallet" /><Skeleton h={160} /></main>;

  if (done !== null) {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Withdraw" backHref="/wallet" />
        <section className="c-card" style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 28 }}>
          <CheckCircle2 size={48} color="var(--c-green)" />
          <div className="c-h2">{naira(done)} is on its way</div>
          <div className="c-small">To {bank?.bank_name} ···· {bank?.account_number.slice(-4)}. Most withdrawals arrive within a few hours.</div>
        </section>
        <Link href="/wallet" className="c-btn block">Back to wallet</Link>
      </main>
    );
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Withdraw" subtitle={`Available: ${naira(me.balance)}`} backHref="/wallet" />

      {!me.verified && (
        <Link href="/profile/verification" className="c-banner cream" style={{ display: "block" }}>
          You haven&apos;t verified your identity yet. It keeps your money safe if your account is ever misused. <b>Verify now</b>
        </Link>
      )}

      <section className="c-card">
        <div className="c-label">Amount</div>
        <div className="c-row" style={{ gap: 6, marginTop: 4 }}>
          <span className="c-money" style={{ fontSize: 34, color: value ? "var(--c-text)" : "var(--c-text-3)" }}>₦</span>
          <input className="c-grow" inputMode="numeric" autoFocus value={amount ? Number(amount).toLocaleString() : ""} placeholder="0"
            onChange={e => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))}
            style={{ border: 0, outline: "none", background: "transparent", fontSize: 34, fontWeight: 700, fontFamily: "var(--font-grotesk)", width: "100%" }} />
        </div>
        <div style={{ height: 2, background: value > me.balance ? "var(--c-red)" : "var(--c-green)", margin: "6px 0 12px" }} />
        <div className="c-chips">
          {[10000, 50000].filter(q => q <= me.balance).map(q => <button key={q} type="button" className="c-chip" onClick={() => setAmount(String(q))}>{naira(q)}</button>)}
          {me.balance > 0 && <button type="button" className="c-chip" onClick={() => setAmount(String(Math.floor(me.balance)))}>All</button>}
        </div>
      </section>

      <div className="c-section-label">To</div>
      <section className="c-list">
        {banks.map(b => (
          <label key={b.id} className="c-item" style={{ cursor: "pointer" }}>
            <input type="radio" name="bank" checked={bankId === b.id} onChange={() => setBankId(b.id)} style={{ accentColor: "var(--c-green)", width: 18, height: 18 }} />
            <span className="c-icon-tile"><Landmark size={18} /></span>
            <div className="c-grow"><div className="title">{b.bank_name} ···· {b.account_number.slice(-4)}</div><div className="sub">{b.account_name}</div></div>
            <button type="button" className="c-icon-btn plain" aria-label="Remove account" onClick={e => { e.preventDefault(); removeBank(b.id); }}><Trash2 size={17} /></button>
          </label>
        ))}
        <button type="button" className="c-item" onClick={() => setAdding(true)}>
          <span className="c-icon-tile"><Plus size={18} /></span>
          <div className="c-grow"><div className="title">Add a bank account</div><div className="sub">It must be in your own name</div></div>
        </button>
      </section>

      {me.locked > 0 && <Note>{naira(me.locked)} is held for your birthday payout and can&apos;t be withdrawn until it&apos;s released.</Note>}
      {error && <div className="c-hint err" role="alert">{error}</div>}

      <BottomBar>
        <button type="button" className="c-btn block lg" disabled={busy || !bank || value < 100 || value > me.balance} onClick={withdraw}>
          {busy ? "Sending…" : value ? `Withdraw ${naira(value)}` : "Withdraw"}
        </button>
      </BottomBar>

      <Sheet open={adding} onClose={() => !nb.busy && setAdding(false)}>
        <div className="c-h2" style={{ marginBottom: 14 }}>Add a bank account</div>
        <div className="c-col" style={{ gap: 14 }}>
          <div className="c-field"><label htmlFor="bn">Bank</label>
            <input id="bn" className="c-input" value={nb.bank_name} onChange={e => setNb(v => ({ ...v, bank_name: e.target.value }))} placeholder="e.g. GTBank" /></div>
          <div className="c-field"><label htmlFor="an">Account number</label>
            <input id="an" className="c-input" inputMode="numeric" maxLength={10} value={nb.account_number}
              onChange={e => setNb(v => ({ ...v, account_number: e.target.value.replace(/\D/g, "") }))} /></div>
          <div className="c-field"><label htmlFor="am">Account name</label>
            <input id="am" className="c-input" value={nb.account_name} onChange={e => setNb(v => ({ ...v, account_name: e.target.value }))} /></div>
          {nb.err && <div className="c-hint err">{nb.err}</div>}
          <button type="button" className="c-btn block" disabled={nb.busy} onClick={saveBank}>{nb.busy ? "Saving…" : "Save account"}</button>
        </div>
      </Sheet>
      {toast.node}
    </main>
  );
}
