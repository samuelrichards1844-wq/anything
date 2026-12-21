"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Avatar, Chips, Sheet } from "@/components/ui";
import { naira } from "@/lib/format";
import { COMMUNITY_KINDS, KIND_LABEL, PERSON_KINDS, type CollectionKind } from "@/lib/money/db";
import { useMoney } from "./useMoney";

const toNum = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
const fmt = (s: string) => { const n = toNum(s); return n ? n.toLocaleString("en-NG") : ""; };

/** Pay into a collection: the rest of what you owe, part of it, or any amount for open ones. */
export function PayCollection({ id, title, owed, allowPartial, open, person, label, block = true, walletBalance }: {
  id: string; title: string; owed: number | null; allowPartial: boolean; open: boolean;
  person?: string | null; label?: string; block?: boolean; walletBalance: number;
}) {
  const { run, busy, toast } = useMoney();
  const [sheet, setSheet] = useState(false);
  const [amount, setAmount] = useState(owed ? owed.toLocaleString("en-NG") : "");
  const [note, setNote] = useState("");
  const value = open || allowPartial ? toNum(amount) : (owed || 0);

  async function pay() {
    const res = await run("collection_pay", {
      p_collection_id: id, p_amount: open || allowPartial ? value : null, p_note: note.trim() || null,
    }, { success: person ? `Gift sent to ${person}` : "Paid. Your receipt is in the record." });
    if (res.ok) setSheet(false);
  }

  const quick = open ? [1000, 2000, 5000] : allowPartial && owed ? [Math.ceil(owed / 2 / 100) * 100, owed] : [];
  return (
    <>
      <button type="button" className={`c-btn${block ? " block" : " sm"}`} onClick={() => setSheet(true)}>
        {label || (open ? (person ? "Send a gift" : "Give") : `Pay ${naira(owed || 0)}`)}
      </button>
      <Sheet open={sheet} onClose={() => setSheet(false)}>
        <div className="c-h2">{person ? `A gift for ${person}` : title}</div>
        <div className="c-small" style={{ margin: "4px 0 14px" }}>
          {person ? `It goes straight to ${person}'s wallet.` : "It goes to the community wallet. Every member can see it."}
        </div>
        {open || allowPartial ? (
          <>
            <label className="c-label" htmlFor="pay-amt">Amount</label>
            <input id="pay-amt" className="c-input" inputMode="numeric" value={amount} placeholder="₦0"
              onChange={e => setAmount(fmt(e.target.value))} />
            {quick.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <Chips value={null} onChange={v => setAmount(Number(v).toLocaleString("en-NG"))}
                  options={quick.map(q => ({ value: String(q), label: naira(q) }))} />
              </div>
            )}
          </>
        ) : (
          <div className="c-card tight" style={{ background: "var(--c-bg)" }}>
            <div className="c-label">You pay</div>
            <div className="c-money" style={{ fontSize: 24 }}>{naira(owed || 0)}</div>
          </div>
        )}
        {person && (
          <>
            <label className="c-label" htmlFor="pay-note" style={{ marginTop: 14 }}>Message (optional)</label>
            <input id="pay-note" className="c-input" maxLength={280} value={note} onChange={e => setNote(e.target.value)}
              placeholder="Congratulations!" />
          </>
        )}
        <div className="c-small" style={{ margin: "12px 0" }}>
          Wallet: {naira(walletBalance)}{value > walletBalance ? " · add money first" : ""}
        </div>
        <button type="button" className="c-btn block" disabled={!value || busy !== null} onClick={pay}>
          {busy ? "Paying…" : `Pay ${naira(value)}`}
        </button>
      </Sheet>
      {toast}
    </>
  );
}

/** Admin: stop taking payments. */
export function CloseCollection({ id }: { id: string }) {
  const { run, busy, toast } = useMoney();
  const [sure, setSure] = useState(false);
  return (
    <>
      <button type="button" className="c-btn block danger" disabled={busy !== null}
        onClick={() => sure ? run("collection_close", { p_collection_id: id }, { success: "Closed" }) : setSure(true)}>
        {sure ? "Tap again to close it" : "Close this collection"}
      </button>
      {toast}
    </>
  );
}

type Member = { id: string; name: string; username: string | null; avatar_url: string | null };

/** Admin: start a collection. "community" pays the wallet; "person" celebrates a member. */
export function NewCollection({ mode, members = [], compact }: { mode: "community" | "person"; members?: Member[]; compact?: boolean }) {
  const router = useRouter();
  const { run, busy, toast } = useMoney();
  const [sheet, setSheet] = useState(false);
  const kinds = (mode === "community" ? COMMUNITY_KINDS : PERSON_KINDS) as readonly CollectionKind[];
  const [kind, setKind] = useState<CollectionKind>(kinds[0]);
  const [title, setTitle] = useState("");
  const [amountMode, setAmountMode] = useState<"fixed" | "any">(mode === "person" ? "any" : "fixed");
  const [amount, setAmount] = useState("");
  const [partial, setPartial] = useState(false);
  const [target, setTarget] = useState("");
  const [closes, setCloses] = useState("");
  const [who, setWho] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [desc, setDesc] = useState("");

  const person = members.find(m => m.id === who);
  const found = q.trim()
    ? members.filter(m => `${m.name} ${m.username || ""}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6)
    : [];

  async function create() {
    const res = await run<{ collection_id: string }>("collection_create", {
      p_title: title.trim() || (person ? `${KIND_LABEL[kind]} · ${person.username ? "@" + person.username : person.name}` : ""),
      p_kind: kind,
      p_amount: amountMode === "fixed" ? toNum(amount) : null,
      p_allow_partial: amountMode === "fixed" ? partial : true,
      p_target: toNum(target) || null,
      p_closes_on: closes || null,
      p_beneficiary: mode === "person" ? who : null,
      p_description: desc.trim() || null,
    }, { success: "Started. Every member has been told." });
    if (res.ok) {
      setSheet(false);
      router.push(mode === "person" ? `/community/celebrations/c/${res.collection_id}` : `/community/contributions/${res.collection_id}`);
    }
  }

  const ready = (mode === "community" ? title.trim().length >= 2 : !!who)
    && (amountMode === "any" || toNum(amount) >= 100);

  return (
    <>
      {compact
        ? <button type="button" className="c-icon-btn" aria-label={mode === "community" ? "New collection" : "New celebration"} onClick={() => setSheet(true)}><Plus size={20} /></button>
        : <button type="button" className="c-btn block outline" onClick={() => setSheet(true)}><Plus size={18} /> {mode === "community" ? "New collection" : "New celebration"}</button>}
      <Sheet open={sheet} onClose={() => setSheet(false)}>
        <div className="c-h2">{mode === "community" ? "New collection" : "New celebration"}</div>
        <div className="c-small" style={{ margin: "4px 0 14px" }}>
          {mode === "community"
            ? "Money goes to the community wallet. Spending it needs members' votes."
            : "Gifts go straight to the member's wallet. Birthdays are already automatic."}
        </div>

        <label className="c-label">{mode === "community" ? "What is it?" : "What are we celebrating?"}</label>
        <Chips value={kind} onChange={setKind} options={kinds.map(k => ({ value: k, label: KIND_LABEL[k] }))} />

        {mode === "person" && (
          <div style={{ marginTop: 14 }}>
            <label className="c-label" htmlFor="who">Who is it for?</label>
            {person ? (
              <div className="c-item" style={{ padding: "8px 0" }}>
                <Avatar name={person.username || person.name} src={person.avatar_url} size="sm" />
                <div className="c-grow"><div className="title">{person.name}</div>{person.username && <div className="sub">@{person.username}</div>}</div>
                <button type="button" className="c-btn sm outline" onClick={() => setWho(null)}>Change</button>
              </div>
            ) : (
              <>
                <input id="who" className="c-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Search members" />
                {found.map(m => (
                  <button key={m.id} type="button" className="c-item" onClick={() => { setWho(m.id); setQ(""); }}>
                    <Avatar name={m.username || m.name} src={m.avatar_url} size="sm" />
                    <div className="c-grow"><div className="title">{m.name}</div>{m.username && <div className="sub">@{m.username}</div>}</div>
                  </button>
                ))}
              </>
            )}
          </div>
        )}

        <label className="c-label" htmlFor="ttl" style={{ marginTop: 14 }}>Name members will see{mode === "person" ? " (optional)" : ""}</label>
        <input id="ttl" className="c-input" maxLength={80} value={title} onChange={e => setTitle(e.target.value)}
          placeholder={mode === "community" ? "December security levy" : "Tunde and Ada's wedding"} />

        <label className="c-label" style={{ marginTop: 14 }}>How much?</label>
        <Chips value={amountMode} onChange={setAmountMode} options={[
          { value: "fixed", label: "Same amount each" }, { value: "any", label: "Any amount" },
        ]} />
        {amountMode === "fixed" && (
          <>
            <input className="c-input" style={{ marginTop: 10 }} inputMode="numeric" value={amount} placeholder="₦5,000"
              onChange={e => setAmount(fmt(e.target.value))} aria-label="Amount each" />
            <label className="c-row" style={{ gap: 10, marginTop: 10, fontSize: 14 }}>
              <input type="checkbox" checked={partial} onChange={e => setPartial(e.target.checked)} /> Allow part payments
            </label>
          </>
        )}

        <div className="c-grid2" style={{ marginTop: 14 }}>
          <div>
            <label className="c-label" htmlFor="tgt">Target (optional)</label>
            <input id="tgt" className="c-input" inputMode="numeric" value={target} placeholder="₦2,000,000" onChange={e => setTarget(fmt(e.target.value))} />
          </div>
          <div>
            <label className="c-label" htmlFor="cls">Closes (optional)</label>
            <input id="cls" className="c-input" type="date" value={closes} min={new Date().toISOString().slice(0, 10)} onChange={e => setCloses(e.target.value)} />
          </div>
        </div>
        <label className="c-label" htmlFor="dsc" style={{ marginTop: 14 }}>Details (optional)</label>
        <textarea id="dsc" className="c-input" rows={2} maxLength={500} value={desc} onChange={e => setDesc(e.target.value)}
          placeholder={mode === "community" ? "What the money is for" : "A note for members"} />

        <button type="button" className="c-btn block" style={{ marginTop: 16 }} disabled={!ready || busy !== null} onClick={create}>
          {busy ? "Starting…" : mode === "community" ? "Start collection" : "Create celebration"}
        </button>
      </Sheet>
      {toast}
    </>
  );
}
