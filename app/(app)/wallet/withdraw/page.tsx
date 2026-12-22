"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, Landmark, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BottomBar, Note, Sheet, Skeleton, SubHeader, useToast } from "@/components/ui";
import PinSheet from "@/components/money/PinSheet";
import { naira } from "@/lib/format";

type Bank = { id: string; bank_name: string; bank_code?: string | null; account_number: string; account_name: string; is_default?: boolean | null; verified_at?: string | null };
type BankOption = { name: string; code: string };
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export default function WithdrawPage() {
  const supabase = createClient();
  const toast = useToast();
  const [me, setMe] = useState<{ id: string; balance: number; locked: number; verified: boolean } | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [bankId, setBankId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [nb, setNb] = useState({ bank_code: "", account_number: "", account_name: "", own: false, looking: false, err: "", busy: false });
  const [bankOptions, setBankOptions] = useState<BankOption[] | null>(null);
  const [notice, setNotice] = useState("");
  const requestId = useRef(newId());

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

  // Check the form, then ask for the transaction PIN; the withdrawal runs once it's verified.
  function ask() {
    if (!me || !bank) return;
    setError("");
    if (value < 100) { setError("The smallest withdrawal is ₦100."); return; }
    if (value > me.balance) { setError("That's more than your available balance."); return; }
    setPinOpen(true);
  }

  async function withdraw() {
    if (!me || !bank) return;
    setPinOpen(false);
    setBusy(true);
    const res = await fetch("/api/payments/withdraw", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: value, bank_account_id: bank.id, request_id: requestId.current }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(j.error || "Withdrawal failed. Try again.");
      // A refused transfer is refunded, so the next tap is a new withdrawal.
      if (res.status === 502) requestId.current = newId();
      return;
    }
    requestId.current = newId();
    setNotice(j.confirming ? "We're confirming the transfer with the bank. You'll get a notification when it lands." : "");
    setMe(m => m ? { ...m, balance: m.balance - value } : m);
    setDone(value);
    setAmount("");
  }

  async function openAdd() {
    setAdding(true);
    if (!bankOptions?.length) {
      setBankOptions(null);
      const j = await fetch("/api/payments/banks").then(r => r.json()).catch(() => ({ data: [] }));
      setBankOptions(j.data || []);
    }
  }

  // Look the account up with the bank as soon as the number is complete.
  async function lookup(bank_code: string, account_number: string) {
    setNb(v => ({ ...v, bank_code, account_number, account_name: "", own: false, err: "" }));
    if (!bank_code || account_number.length !== 10) return;
    setNb(v => ({ ...v, looking: true }));
    const res = await fetch("/api/profile/bank-accounts", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bank_code, account_number }),
    });
    const j = await res.json().catch(() => ({}));
    setNb(v => v.bank_code !== bank_code || v.account_number !== account_number ? v
      : { ...v, looking: false, account_name: j.account_name || "", own: !!j.own, err: res.ok ? "" : j.error || "We couldn't check that account." });
  }

  async function saveBank() {
    setNb(v => ({ ...v, busy: true, err: "" }));
    const res = await fetch("/api/profile/bank-accounts", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bank_code: nb.bank_code, account_number: nb.account_number, confirm: true }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.data) { setNb(v => ({ ...v, busy: false, err: j.error || "Couldn't save the account." })); return; }
    setBanks(b => [j.data as Bank, ...b]);
    setBankId(j.data.id);
    setNb({ bank_code: "", account_number: "", account_name: "", own: false, looking: false, err: "", busy: false });
    setAdding(false);
    toast.show(j.held ? "Account saved. It can receive money in 24 hours" : "Bank account saved");
  }

  async function removeBank(id: string) {
    const res = await fetch("/api/profile/bank-accounts", {
      method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
    });
    if (!res.ok) { toast.show("Couldn't remove that account"); return; }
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
          <div className="c-small">To {bank?.bank_name} ···· {bank?.account_number.slice(-4)}. {notice || "Most withdrawals arrive within minutes."}</div>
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
            <div className="c-grow"><div className="title">{b.bank_name} ···· {b.account_number.slice(-4)}</div>
              <div className="sub">{b.verified_at ? b.account_name : "Remove and add again to confirm it with your bank"}</div></div>
            <button type="button" className="c-icon-btn plain" aria-label="Remove account" onClick={e => { e.preventDefault(); removeBank(b.id); }}><Trash2 size={17} /></button>
          </label>
        ))}
        <button type="button" className="c-item" onClick={openAdd}>
          <span className="c-icon-tile"><Plus size={18} /></span>
          <div className="c-grow"><div className="title">Add a bank account</div><div className="sub">In your own name. We confirm it with your bank</div></div>
        </button>
      </section>

      {me.locked > 0 && <Note>{naira(me.locked)} is held for your birthday payout and can&apos;t be withdrawn until it&apos;s released.</Note>}
      {error && <div className="c-hint err" role="alert">{error}</div>}

      <BottomBar>
        <button type="button" className="c-btn block lg" disabled={busy || !bank || value < 100 || value > me.balance} onClick={ask}>
          {busy ? "Sending…" : value ? `Withdraw ${naira(value)} with PIN` : "Withdraw with PIN"}
        </button>
      </BottomBar>
      <PinSheet open={pinOpen} onClose={() => setPinOpen(false)} onVerified={withdraw}
        title={bank ? `Withdraw ${naira(value)} to ${bank.bank_name} ···· ${bank.account_number.slice(-4)}` : "Withdraw"} />

      <Sheet open={adding} onClose={() => !nb.busy && setAdding(false)}>
        <div className="c-h2" style={{ marginBottom: 14 }}>Add a bank account</div>
        <div className="c-col" style={{ gap: 14 }}>
          <div className="c-field"><label htmlFor="bn">Bank</label>
            <select id="bn" className="c-input" value={nb.bank_code} onChange={e => lookup(e.target.value, nb.account_number)}>
              <option value="">{bankOptions === null ? "Loading banks…" : bankOptions.length ? "Choose your bank" : "Couldn't load banks"}</option>
              {(bankOptions || []).map(o => <option key={o.code} value={o.code}>{o.name}</option>)}
            </select></div>
          <div className="c-field"><label htmlFor="an">Account number</label>
            <input id="an" className="c-input" inputMode="numeric" maxLength={10} value={nb.account_number} placeholder="10 digits"
              onChange={e => lookup(nb.bank_code, e.target.value.replace(/\D/g, "").slice(0, 10))} /></div>
          {bankOptions?.length === 0 && (
            <div className="c-hint err">We couldn&apos;t load the list of banks. <button type="button" className="c-green-text" onClick={openAdd}>Try again</button></div>
          )}
          {nb.looking && <div className="c-small">Checking with the bank…</div>}
          {nb.account_name && (
            <div className="c-row" style={{ gap: 10, background: nb.own ? "var(--c-green-50, #E8F5EE)" : "#FFF4E5", borderRadius: 12, padding: "10px 12px" }}>
              <BadgeCheck size={18} color={nb.own ? "var(--c-green)" : "var(--c-orange)"} />
              <div className="c-grow">
                <div className="c-strong">{nb.account_name}</div>
                <div className="c-tiny">{nb.own ? "Name confirmed by the bank" : "This doesn't look like your name. You can only withdraw to your own account."}</div>
              </div>
            </div>
          )}
          {nb.err && <div className="c-hint err">{nb.err}</div>}
          <button type="button" className="c-btn block" disabled={nb.busy || nb.looking || !nb.account_name || !nb.own} onClick={saveBank}>
            {nb.busy ? "Saving…" : "Save account"}
          </button>
        </div>
      </Sheet>
      {toast.node}
    </main>
  );
}
