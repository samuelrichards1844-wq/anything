"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import s from "@/components/money/money.module.css";
import { createClient } from "@/lib/db/client";
import { initials, money, naira, newKey, shortDate } from "@/lib/money";

type Member = { user_id: string; slot: number | null; paid_count: number; profiles: { username: string | null } | null };
type Cycle = { cycle: number; due_date: string; recipient_id: string; status: string };
type Group = { id: string; name: string; amount: number; frequency: string; slots: number; status: string; current_cycle: number; first_due: string; created_by: string; join_mode: string };

export default function AjoGroupPage() {
  const { id } = useParams<{ id: string }>();
  const [g, setG] = useState<Group | null | undefined>(undefined);
  const [members, setMembers] = useState<Member[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [paid, setPaid] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});

  const load = useCallback(async () => {
    const db = createClient();
    const { data: { user } } = await db.auth.getUser();
    setMe(user?.id ?? null);
    const { data: grp } = await db.from("ajo_groups").select("*").eq("id", id).maybeSingle();
    setG(grp as Group | null);
    const [m, c] = await Promise.all([
      db.from("ajo_members").select("user_id, slot, paid_count, profiles(username)").eq("group_id", id).order("joined_at"),
      db.from("ajo_cycles").select("*").eq("group_id", id).order("cycle"),
    ]);
    const list = (m.data ?? []) as Member[];
    setMembers(list);
    setOrder(list.map((x) => x.user_id));
    setCycles((c.data ?? []) as Cycle[]);
    if (grp) {
      const { data: pc } = await db.from("ajo_contributions").select("user_id").eq("group_id", id).eq("cycle", (grp as Group).current_cycle);
      setPaid((pc ?? []).map((x: { user_id: string }) => x.user_id));
    }
  }, [id]);

  useEffect(() => {
    load();
    const db = createClient();
    const ch = db.channel(`ajo-${id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "ajo_contributions", filter: `group_id=eq.${id}` }, load).subscribe();
    return () => { db.removeChannel(ch); };
  }, [id, load]);

  async function act(fn: string, args: Record<string, unknown>, ok: string) {
    setBusy(true);
    setMsg({});
    const r = await money(fn, args);
    setBusy(false);
    if (!r.success) setMsg({ err: r.error });
    else { setMsg({ ok }); load(); }
  }

  if (g === undefined) return <div className={s.page}><div className={s.empty}>Loading…</div></div>;
  if (!g) return <div className={s.page}><div className={s.empty}>Group not found.</div></div>;

  const handle = (uid: string) => members.find((m) => m.user_id === uid)?.profiles?.username ?? "member";
  const inGroup = members.some((m) => m.user_id === me);
  const current = cycles.find((c) => c.cycle === g.current_cycle);
  const move = (i: number, d: number) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setOrder(next);
  };

  return (
    <div className={s.page}>
      <Link href="/dashboard/community/ajo" className={s.link}>← Ajo</Link>
      <h1 className={s.title}>{g.name}</h1>
      <p className={s.sub}>{naira(g.amount)} {g.frequency} · {g.slots} members · payout {naira(g.amount * g.slots)}</p>
      {msg.err && <div className={s.error}>{msg.err}</div>}
      {msg.ok && <div className={s.ok}>{msg.ok}</div>}

      {g.status === "running" && current && (
        <div className={s.card}>
          <span className={s.label}>Round {g.current_cycle} of {g.slots} · due {shortDate(current.due_date)}</span>
          <div className={s.row} style={{ marginTop: 8 }}>
            <div className={s.stack}><span className={s.small}>This round's payout goes to</span><span className={s.mid}>@{handle(current.recipient_id)}</span></div>
            <span className={s.small}>{paid.length} of {g.slots} paid</span>
          </div>
          <div className={s.bar}><div className={s.barFill} style={{ width: `${(paid.length / g.slots) * 100}%` }} /></div>
          {inGroup && (paid.includes(me ?? "") ? <span className={s.badge}>You've paid this round</span> : (
            <button className={s.btn} disabled={busy} onClick={() => act("ajo_pay", { p_group_id: id, p_key: newKey() }, "Paid. Thank you.")}>Pay {naira(g.amount)}</button>
          ))}
        </div>
      )}

      {g.status === "forming" && (
        <div className={s.card}>
          <span className={s.label}>{members.length} of {g.slots} joined</span>
          {!inGroup && g.join_mode === "any_member" && (
            <button className={s.btn} style={{ marginTop: 10 }} disabled={busy} onClick={() => act("ajo_join", { p_group_id: id }, "You joined the group")}>Join this group</button>
          )}
          {me === g.created_by && (
            <>
              <p className={s.note}>Arrange the payout order, then start. Everyone sees the order before the first contribution.</p>
              <div className={s.list}>
                {order.map((uid, i) => (
                  <div key={uid} className={s.listItem}>
                    <span>{i + 1}. @{handle(uid)}</span>
                    <span className={s.row} style={{ gap: 6 }}>
                      <button className={`${s.btn} ${s.btnGhost} ${s.btnSmall}`} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
                      <button className={`${s.btn} ${s.btnGhost} ${s.btnSmall}`} disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
                    </span>
                  </div>
                ))}
              </div>
              <button className={s.btn} style={{ marginTop: 10 }} disabled={busy || members.length < 2}
                onClick={() => act("ajo_start", { p_group_id: id, p_order: order }, "Group started")}>Start with {members.length} members</button>
            </>
          )}
        </div>
      )}

      <div className={s.card}>
        <span className={s.label}>{g.status === "forming" ? "Members" : "Payout schedule"}</span>
        <div className={s.list}>
          {g.status === "forming"
            ? members.map((m) => (
              <div key={m.user_id} className={s.listItem}><span className={s.row} style={{ gap: 8 }}><span className={s.avatar}>{initials(m.profiles?.username)}</span>@{m.profiles?.username}</span></div>
            ))
            : cycles.map((c) => (
              <div key={c.cycle} className={s.listItem}>
                <span>Round {c.cycle} · {shortDate(c.due_date)} · @{handle(c.recipient_id)}{c.recipient_id === me ? " (you)" : ""}</span>
                <b>{c.status === "paid_out" ? "Paid out" : c.cycle === g.current_cycle ? "Collecting" : ""}</b>
              </div>
            ))}
        </div>
      </div>
      <p className={s.note}>Missed payments add a 5% late fee after 3 days and lower your account health. Members who owe on a loan cannot join new groups.</p>
    </div>
  );
}
