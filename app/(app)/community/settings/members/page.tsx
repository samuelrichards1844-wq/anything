"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, ShieldAlert, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Chips, Empty, Sheet, Skeleton, SubHeader, toneFor, useToast } from "@/components/ui";
import { naira } from "@/lib/format";
import { tierName } from "@/lib/money/tiers";

type M = {
  user_id: string; full_name: string; username: string | null; role: string; account_health: number; avatar_url: string | null;
  is_verified: boolean; contributions_made: number; contributions_missed: number; joined_at: string; total_contributed: number;
  birthday_eligible: boolean;
};
type Flag = { reason: string; created_at: string };
type Sort = "name" | "health" | "missed" | "joined";

export default function MembersPage() {
  const supabase = createClient();
  const toast = useToast();
  const [state, setState] = useState<"loading" | "denied" | "ok">("loading");
  const [myId, setMyId] = useState("");
  const [members, setMembers] = useState<M[]>([]);
  const [flags, setFlags] = useState<Record<string, Flag>>({});
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [open, setOpen] = useState<M | null>(null);
  const [history, setHistory] = useState<{ made: { name: string; amount: number; date: string }[]; missed: { name: string; date: string }[] } | null>(null);
  const [reason, setReason] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setMyId(user.id);
      const { data: prof } = await supabase.from("profiles").select("community_id").eq("id", user.id).single();
      const { data: comm } = prof?.community_id
        ? await supabase.from("sub_communities").select("id").eq("id", prof.community_id).eq("mod_id", user.id).maybeSingle()
        : { data: null };
      if (!comm) { setState("denied"); return; }
      const [{ data: cm }, { data: fl }] = await Promise.all([
        supabase.from("community_members")
          .select("user_id, contributions_made, contributions_missed, joined_at, profiles(full_name, username, role, account_health, is_verified, avatar_url, total_contributed, birthday_eligible)")
          .eq("community_id", comm.id),
        supabase.from("mod_flags").select("user_id, reason, created_at").eq("community_id", comm.id),
      ]);
      type Row = { user_id: string; contributions_made: number | null; contributions_missed: number | null; joined_at: string | null;
        profiles: { full_name: string | null; username: string | null; role: string | null; account_health: number | null; is_verified: boolean | null;
          avatar_url: string | null; total_contributed: number | null; birthday_eligible: boolean | null } | null };
      setMembers(((cm || []) as unknown as Row[]).map(r => ({
        user_id: r.user_id, full_name: r.profiles?.full_name ?? "Member", username: r.profiles?.username ?? null,
        role: r.profiles?.role ?? "newcomer", account_health: r.profiles?.account_health ?? 0, avatar_url: r.profiles?.avatar_url ?? null,
        is_verified: !!r.profiles?.is_verified, contributions_made: r.contributions_made ?? 0, contributions_missed: r.contributions_missed ?? 0,
        joined_at: r.joined_at ?? "", total_contributed: Number(r.profiles?.total_contributed ?? 0), birthday_eligible: r.profiles?.birthday_eligible ?? true,
      })));
      setFlags(Object.fromEntries((fl || []).map(f => [f.user_id, { reason: f.reason, created_at: f.created_at }])));
      setState("ok");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return members
      .filter(m => !term || m.full_name.toLowerCase().includes(term) || (m.username || "").includes(term))
      .sort((a, b) => sort === "health" ? b.account_health - a.account_health
        : sort === "missed" ? b.contributions_missed - a.contributions_missed
        : sort === "joined" ? new Date(b.joined_at).getTime() - new Date(a.joined_at).getTime()
        : a.full_name.localeCompare(b.full_name));
  }, [members, q, sort]);

  async function openMember(m: M) {
    setOpen(m); setHistory(null); setReason(""); setConfirmRemove(false);
    const { data: rows } = await supabase.from("scheduled_contributions").select("amount, paid_at, due_date, status, recipient_id")
      .eq("contributor_id", m.user_id).in("status", ["paid", "defaulted"]).order("due_date", { ascending: false }).limit(40);
    const ids = [...new Set((rows || []).map(r => r.recipient_id))];
    const { data: names } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
    const nm = Object.fromEntries((names || []).map(n => [n.id, n.full_name]));
    setHistory({
      made: (rows || []).filter(r => r.status === "paid").map(r => ({ name: nm[r.recipient_id] ?? "Member", amount: Number(r.amount), date: r.paid_at ?? r.due_date })),
      missed: (rows || []).filter(r => r.status === "defaulted").map(r => ({ name: nm[r.recipient_id] ?? "Member", date: r.due_date })),
    });
  }

  async function flag(m: M) {
    if (!reason.trim()) { toast.show("Say why you're suspending their payout."); return; }
    setBusy(true);
    const res = await fetch("/api/mod/flag", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: m.user_id, reason: reason.trim() }) });
    setBusy(false);
    if (!res.ok) { toast.show((await res.json().catch(() => ({}))).error || "Couldn't suspend"); return; }
    setFlags(f => ({ ...f, [m.user_id]: { reason: reason.trim(), created_at: new Date().toISOString() } }));
    setMembers(ms => ms.map(x => x.user_id === m.user_id ? { ...x, birthday_eligible: false } : x));
    toast.show("Birthday payout suspended");
  }

  async function unflag(m: M) {
    setBusy(true);
    const res = await fetch("/api/mod/flag", { method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: m.user_id }) });
    setBusy(false);
    if (!res.ok) { toast.show("Couldn't restore"); return; }
    setFlags(f => { const n = { ...f }; delete n[m.user_id]; return n; });
    setMembers(ms => ms.map(x => x.user_id === m.user_id ? { ...x, birthday_eligible: true } : x));
    toast.show("Birthday payout restored");
  }

  async function remove(m: M) {
    setBusy(true);
    const res = await fetch("/api/community/remove-member", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: m.user_id }) });
    setBusy(false);
    if (!res.ok) { toast.show((await res.json().catch(() => ({}))).error || "Couldn't remove"); return; }
    setMembers(ms => ms.filter(x => x.user_id !== m.user_id));
    setOpen(null);
    toast.show("Member removed");
  }

  if (state === "loading") return <main className="c-screen no-nav"><SubHeader title="Members" backHref="/community/settings" /><Skeleton h={60} /><Skeleton h={300} /></main>;
  if (state === "denied") {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Members" backHref="/community/settings" />
        <Empty icon={<Users size={20} />} title="Admins only" body="Only your community admin can manage members." />
      </main>
    );
  }

  const avg = members.length ? Math.round(members.reduce((s, m) => s + m.account_health, 0) / members.length) : 0;

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Members" subtitle={`${members.length} members · average health ${avg}`} backHref="/community/settings" />
      <label className="c-search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search members" /></label>
      <Chips scroll value={sort} onChange={setSort} options={[
        { value: "name", label: "A–Z" }, { value: "health", label: "Health" }, { value: "missed", label: "Most missed" }, { value: "joined", label: "Newest" },
      ]} />
      <section className="c-list">
        {list.map(m => (
          <button key={m.user_id} type="button" className="c-item" onClick={() => openMember(m)}>
            <Avatar name={m.full_name} src={m.avatar_url} tone={toneFor(m.user_id)} />
            <div className="c-grow">
              <div className="title c-ellipsis">{m.full_name}{m.user_id === myId ? " (you)" : ""}</div>
              <div className="sub">{tierName(m.role)} · {m.contributions_made} paid{m.contributions_missed ? ` · ${m.contributions_missed} missed` : ""}</div>
            </div>
            <div className="meta">
              <span style={{ fontWeight: 700, fontSize: 14, color: m.account_health >= 75 ? "var(--c-green)" : m.account_health >= 50 ? "var(--c-orange)" : "var(--c-red)" }}>{m.account_health}</span>
              {flags[m.user_id] && <span className="c-pill red">Suspended</span>}
            </div>
          </button>
        ))}
      </section>

      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && <>
          <div className="c-row" style={{ gap: 12, marginBottom: 12 }}>
            <Avatar name={open.full_name} src={open.avatar_url} size="lg" tone={toneFor(open.user_id)} />
            <div className="c-grow">
              <div className="c-h2">{open.full_name}</div>
              <div className="c-small">{tierName(open.role)} · health {open.account_health}{open.is_verified ? " · verified" : ""}</div>
            </div>
          </div>
          <div className="c-grid3" style={{ marginBottom: 12 }}>
            <div className="c-card tight" style={{ background: "var(--c-bg)" }}><div className="c-h3">{open.contributions_made}</div><div className="c-tiny">Paid</div></div>
            <div className="c-card tight" style={{ background: "var(--c-bg)" }}><div className="c-h3">{open.contributions_missed}</div><div className="c-tiny">Missed</div></div>
            <div className="c-card tight" style={{ background: "var(--c-bg)" }}><div className="c-h3" style={{ fontSize: 14 }}>{naira(open.total_contributed)}</div><div className="c-tiny">Given</div></div>
          </div>
          {history === null ? <Skeleton h={60} /> : (history.missed.length > 0 || history.made.length > 0) && (
            <div className="c-list" style={{ background: "var(--c-bg)", marginBottom: 12, maxHeight: 180, overflowY: "auto" }}>
              {history.missed.map((h, i) => <div key={`m${i}`} className="c-item"><div className="c-grow"><div className="title">Missed · {h.name}</div><div className="sub">Due {new Date(h.date).toLocaleDateString("en-GB")}</div></div></div>)}
              {history.made.slice(0, 10).map((h, i) => <div key={`p${i}`} className="c-item"><div className="c-grow"><div className="title">{h.name}</div><div className="sub">{new Date(h.date).toLocaleDateString("en-GB")}</div></div><b>{naira(h.amount)}</b></div>)}
            </div>
          )}
          <Link href={`/u/${open.user_id}`} className="c-btn block outline" style={{ marginBottom: 10 }}>View profile</Link>
          {open.user_id !== myId && <>
            {flags[open.user_id] ? (
              <div className="c-col" style={{ marginBottom: 10 }}>
                <div className="c-note"><ShieldAlert size={16} /><div>Birthday payout suspended: {flags[open.user_id].reason}</div></div>
                <button type="button" className="c-btn block" disabled={busy} onClick={() => unflag(open)}>Restore birthday payout</button>
              </div>
            ) : (
              <div className="c-col" style={{ marginBottom: 10, gap: 8 }}>
                <input className="c-input" value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason to suspend their birthday payout" />
                <button type="button" className="c-btn block outline" disabled={busy} onClick={() => flag(open)}>Suspend birthday payout</button>
              </div>
            )}
            {confirmRemove
              ? <button type="button" className="c-btn block danger" disabled={busy} onClick={() => remove(open)}>Yes, remove {open.full_name.split(" ")[0]}</button>
              : <button type="button" className="c-btn block link" style={{ color: "var(--c-red)" }} onClick={() => setConfirmRemove(true)}>Remove from community</button>}
          </>}
        </>}
      </Sheet>
      {toast.node}
    </main>
  );
}
