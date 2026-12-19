"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import s from "@/components/money/money.module.css";
import { createClient } from "@/lib/db/client";
import { money, naira, newKey, shortDate } from "@/lib/money";

type Collection = { id: string; title: string; kind: string; amount: number; allow_partial: boolean; target: number | null; closes_on: string | null; status: string; collection_payments: { user_id: string; amount: number }[] };
type Withdrawal = { id: string; amount: number; purpose: string; payee: string | null; status: string; open_until: string; requested_by: string; community_withdrawal_votes: { user_id: string; support: boolean; as_moderator: boolean }[] };

/** Community wallet and dues: an open record of the community's money for every member. */
export default function ContributionsPage() {
  const [community, setCommunity] = useState<{ id: string; name: string; wallet_balance: number; member_count: number } | null>(null);
  const [cols, setCols] = useState<Collection[]>([]);
  const [wds, setWds] = useState<Withdrawal[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [isMod, setIsMod] = useState(false);
  const [partial, setPartial] = useState<Record<string, string>>({});
  const [form, setForm] = useState<null | { kind: "collection" | "withdrawal"; title: string; amount: string; partial: boolean; closes: string; payee: string }>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});

  const load = useCallback(async () => {
    const db = createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return;
    setMe(user.id);
    const { data: m } = await db.from("community_members").select("community_id, role, is_mod, sub_communities(id, name, wallet_balance, member_count)").eq("user_id", user.id).maybeSingle();
    if (!m) return;
    setCommunity(m.sub_communities);
    setIsMod(m.is_mod || ["owner", "admin", "moderator"].includes(m.role));
    const [c, w] = await Promise.all([
      db.from("community_collections").select("*, collection_payments(user_id, amount)").eq("community_id", m.community_id).order("created_at", { ascending: false }),
      db.from("community_withdrawals").select("*, community_withdrawal_votes(user_id, support, as_moderator)").eq("community_id", m.community_id).order("created_at", { ascending: false }).limit(10),
    ]);
    setCols((c.data ?? []) as Collection[]);
    setWds((w.data ?? []) as Withdrawal[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(fn: string, args: Record<string, unknown>, ok: string) {
    setBusy(true);
    setMsg({});
    const r = await money(fn, args);
    setBusy(false);
    if (!r.success) setMsg({ err: r.error });
    else { setMsg({ ok: r.receipt_no ? `${ok} Receipt ${r.receipt_no}` : ok }); setForm(null); load(); }
  }

  if (!community) return <div className={s.page}><div className={s.empty}>Join a community to see its wallet and dues. <Link href="/dashboard/search?tab=communities" className={s.link}>Find a community</Link></div></div>;

  return (
    <div className={s.page}>
      <Link href="/dashboard/community" className={s.link}>← Community</Link>
      <h1 className={s.title}>Contributions</h1>
      <p className={s.sub}>{community.name}</p>
      {msg.err && <div className={s.error}>{msg.err}</div>}
      {msg.ok && <div className={s.ok}>{msg.ok}</div>}

      <div className={s.card}>
        <span className={s.label}>Community wallet · visible to all members</span>
        <div className={s.big}>{naira(community.wallet_balance)}</div>
        <p className={s.note}>Withdrawals need 4 members at Reliable tier or above, plus a moderator.</p>
        {isMod && !form && (
          <div className={s.btnRow}>
            <button className={`${s.btn} ${s.btnGhost}`} onClick={() => setForm({ kind: "collection", title: "", amount: "5000", partial: false, closes: "", payee: "" })}>New collection</button>
            <button className={`${s.btn} ${s.btnGhost}`} onClick={() => setForm({ kind: "withdrawal", title: "", amount: "", partial: false, closes: "", payee: "" })}>Request a withdrawal</button>
          </div>
        )}
      </div>

      {form && (
        <div className={s.card}>
          <span className={s.label}>{form.kind === "collection" ? "New collection" : "Withdrawal request"}</span>
          <div className={s.field} style={{ marginTop: 10 }}><span className={s.small}>{form.kind === "collection" ? "What it's for" : "Purpose"}</span><input className={s.input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={form.kind === "collection" ? "December security levy" : "Gate installation"} /></div>
          <div className={s.field}><span className={s.small}>{form.kind === "collection" ? "Amount each" : "Amount"}</span><input className={s.input} inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, "") })} /></div>
          {form.kind === "collection" ? (
            <>
              <div className={s.chips}>
                <button className={`${s.chip} ${!form.partial ? s.chipOn : ""}`} onClick={() => setForm({ ...form, partial: false })}>Full payment only</button>
                <button className={`${s.chip} ${form.partial ? s.chipOn : ""}`} onClick={() => setForm({ ...form, partial: true })}>Part payments allowed</button>
              </div>
              <div className={s.field}><span className={s.small}>Closes (optional)</span><input type="date" className={s.input} value={form.closes} onChange={(e) => setForm({ ...form, closes: e.target.value })} /></div>
            </>
          ) : (
            <div className={s.field}><span className={s.small}>Paid to</span><input className={s.input} value={form.payee} onChange={(e) => setForm({ ...form, payee: e.target.value })} placeholder="Gatefix Works · bank account ···· 2231" /></div>
          )}
          <div className={s.btnRow}>
            <button className={`${s.btn} ${s.btnGhost}`} onClick={() => setForm(null)}>Cancel</button>
            <button className={s.btn} disabled={busy || form.title.trim().length < 2 || !form.amount} onClick={() => form.kind === "collection"
              ? act("collection_create", { p_title: form.title, p_amount: Number(form.amount), p_allow_partial: form.partial, p_closes_on: form.closes || null }, "Collection opened. Members have been notified.")
              : act("community_withdrawal_request", { p_amount: Number(form.amount), p_purpose: form.title, p_payee: form.payee || null }, "Request posted for votes.")}>
              {form.kind === "collection" ? "Open collection" : "Post request"}
            </button>
          </div>
        </div>
      )}

      {wds.filter((w) => w.status === "open").map((w) => {
        const members = w.community_withdrawal_votes.filter((v) => v.support && !v.as_moderator).length;
        const mods = w.community_withdrawal_votes.filter((v) => v.support && v.as_moderator).length;
        const myVote = w.community_withdrawal_votes.find((v) => v.user_id === me);
        return (
          <div key={w.id} className={s.card}>
            <span className={s.label}>Withdrawal request · needs your vote · open until {shortDate(w.open_until)}</span>
            <div className={s.mid} style={{ marginTop: 6 }}>{naira(w.amount)} · {w.purpose}</div>
            {w.payee && <p className={s.small}>Paid to: {w.payee}</p>}
            <p className={s.small}>Members {members} of 4 · moderator {mods} of 1</p>
            {w.requested_by !== me && (
              <div className={s.btnRow} style={{ marginTop: 10 }}>
                <button className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={() => act("community_withdrawal_vote", { p_withdrawal_id: w.id, p_support: false }, "Objection recorded and shown to the community.")}>{myVote && !myVote.support ? "Objected" : "Object"}</button>
                <button className={s.btn} disabled={busy} onClick={() => act("community_withdrawal_vote", { p_withdrawal_id: w.id, p_support: true }, "Support recorded.")}>{myVote?.support ? "Supported" : "Support"}</button>
              </div>
            )}
          </div>
        );
      })}

      <div className={s.sectionTitle}>Open collections</div>
      {cols.filter((c) => c.status === "open").length === 0 && <div className={s.empty}>No open collections.</div>}
      {cols.filter((c) => c.status === "open").map((c) => {
        const mine = c.collection_payments.filter((p) => p.user_id === me).reduce((a, p) => a + Number(p.amount), 0);
        const total = c.collection_payments.reduce((a, p) => a + Number(p.amount), 0);
        const payers = new Set(c.collection_payments.filter((p) => true).map((p) => p.user_id)).size;
        const owe = c.amount - mine;
        return (
          <div key={c.id} className={s.card}>
            <div className={s.row}><b>{c.title}</b>{owe <= 0 ? <span className={s.badge}>You paid</span> : <span className={`${s.badge} ${s.badgeWarn}`}>You owe {naira(owe)}</span>}</div>
            <p className={s.small}>{naira(c.amount)} each · {c.allow_partial ? "part payments allowed" : "full payment only"}{c.closes_on ? ` · closes ${shortDate(c.closes_on)}` : ""}</p>
            <div className={s.bar}><div className={s.barFill} style={{ width: `${Math.min(100, (payers / Math.max(1, community.member_count)) * 100)}%` }} /></div>
            <p className={s.small}>{payers} of {community.member_count} members paid · {naira(total)} collected</p>
            {owe > 0 && (
              <div className={s.btnRow} style={{ marginTop: 10 }}>
                {c.allow_partial && (
                  <input className={s.input} style={{ flex: 1 }} inputMode="numeric" placeholder="Part amount" value={partial[c.id] ?? ""}
                    onChange={(e) => setPartial({ ...partial, [c.id]: e.target.value.replace(/\D/g, "") })} aria-label="Part payment amount" />
                )}
                <button className={s.btn} style={{ flex: 1 }} disabled={busy}
                  onClick={() => act("collection_pay", { p_collection_id: c.id, p_amount: partial[c.id] ? Number(partial[c.id]) : null, p_key: newKey() }, "Paid.")}>
                  {partial[c.id] ? `Pay ${naira(partial[c.id])}` : mine > 0 ? `Pay the rest · ${naira(owe)}` : `Pay ${naira(owe)}`}
                </button>
              </div>
            )}
          </div>
        );
      })}

      {wds.filter((w) => w.status !== "open").length > 0 && <div className={s.sectionTitle}>Past withdrawals</div>}
      {wds.filter((w) => w.status !== "open").map((w) => (
        <div key={w.id} className={s.card}><div className={s.row}><span>{w.purpose}</span><b>−{naira(w.amount)}</b></div><p className={s.small}>{w.status}</p></div>
      ))}
    </div>
  );
}
