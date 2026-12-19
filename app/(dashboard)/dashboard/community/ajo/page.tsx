"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import s from "@/components/money/money.module.css";
import { createClient } from "@/lib/db/client";
import { money, naira, shortDate } from "@/lib/money";

type Group = { id: string; name: string; amount: number; frequency: string; slots: number; status: string; current_cycle: number; first_due: string; ajo_members: { user_id: string }[] };

export default function AjoPage() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [form, setForm] = useState({ name: "", amount: "10000", frequency: "weekly", slots: "12", first: tomorrow, join: "any_member" });
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const db = createClient();
    const { data: { user } } = await db.auth.getUser();
    setMe(user?.id ?? null);
    const { data } = await db.from("ajo_groups").select("*, ajo_members(user_id)").order("created_at", { ascending: false });
    setGroups((data ?? []) as Group[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function create() {
    setBusy(true);
    setMsg({});
    const r = await money("ajo_create", { p_name: form.name, p_amount: Number(form.amount), p_frequency: form.frequency, p_slots: Number(form.slots), p_first_due: form.first, p_join_mode: form.join });
    setBusy(false);
    if (!r.success) return setMsg({ err: r.error });
    setShow(false);
    setMsg({ ok: "Group created. Share it with your community." });
    load();
  }

  const payout = Number(form.amount) * Number(form.slots);
  return (
    <div className={s.page}>
      <Link href="/dashboard/community" className={s.link}>← Community</Link>
      <div className={s.row}>
        <h1 className={s.title}>Ajo</h1>
        {!show && <button className={`${s.btn} ${s.btnSmall}`} onClick={() => setShow(true)}>New group</button>}
      </div>
      <p className={s.sub}>Rotating savings with your community. Everyone pays each round; one member takes the pot in turn.</p>
      {msg.err && <div className={s.error}>{msg.err}</div>}
      {msg.ok && <div className={s.ok}>{msg.ok}</div>}

      {show && (
        <div className={s.card}>
          <span className={s.label}>New ajo group</span>
          <div className={s.field} style={{ marginTop: 10 }}><span className={s.small}>Group name</span><input className={s.input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Big Ajo" /></div>
          <div className={s.row}>
            <div className={s.field} style={{ flex: 1 }}><span className={s.small}>Each member pays</span><input className={s.input} inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, "") })} /></div>
            <div className={s.field} style={{ flex: 1 }}><span className={s.small}>Members</span><input className={s.input} inputMode="numeric" value={form.slots} onChange={(e) => setForm({ ...form, slots: e.target.value.replace(/\D/g, "") })} /></div>
          </div>
          <span className={s.small}>How often</span>
          <div className={s.chips}>
            {["daily", "weekly", "monthly"].map((f) => <button key={f} className={`${s.chip} ${form.frequency === f ? s.chipOn : ""}`} onClick={() => setForm({ ...form, frequency: f })}>{f[0].toUpperCase() + f.slice(1)}</button>)}
          </div>
          <div className={s.field}><span className={s.small}>First due date · late fee after 3 days</span><input type="date" className={s.input} min={tomorrow} value={form.first} onChange={(e) => setForm({ ...form, first: e.target.value })} /></div>
          <span className={s.small}>Who can join</span>
          <div className={s.chips}>
            {[["any_member", "Any member"], ["invite", "By invite"]].map(([k, l]) => <button key={k} className={`${s.chip} ${form.join === k ? s.chipOn : ""}`} onClick={() => setForm({ ...form, join: k })}>{l}</button>)}
          </div>
          <p className={s.note}>You'll arrange the payout order once the group fills. Members see it before the first contribution.</p>
          <div className={s.row} style={{ marginBottom: 12 }}>
            <div className={s.stack}><span className={s.label}>Each payout</span><span className={s.big}>{naira(payout || 0)}</span></div>
            <span className={s.small}>{form.slots} payouts in total, less the 1% payout fee</span>
          </div>
          <div className={s.btnRow}>
            <button className={`${s.btn} ${s.btnGhost}`} onClick={() => setShow(false)}>Cancel</button>
            <button className={s.btn} disabled={busy || form.name.trim().length < 2} onClick={create}>Create group</button>
          </div>
        </div>
      )}

      {groups == null ? <div className={s.empty}>Loading…</div> : groups.length === 0 ? <div className={s.empty}>No ajo groups in your community yet.</div> : groups.map((g) => {
        const mine = g.ajo_members.some((m) => m.user_id === me);
        return (
          <Link key={g.id} href={`/dashboard/community/ajo/${g.id}`} className={s.card}>
            <div className={s.row}>
              <b>{g.name}</b>
              <span className={`${s.badge} ${g.status === "running" ? "" : s.badgeMuted}`}>{g.status === "forming" ? `${g.ajo_members.length} of ${g.slots} joined` : g.status === "running" ? `Round ${g.current_cycle} of ${g.slots}` : g.status}</span>
            </div>
            <p className={s.small} style={{ marginTop: 6 }}>{naira(g.amount)} {g.frequency} · payout {naira(g.amount * g.slots)} · starts {shortDate(g.first_due)}{mine ? " · you're in" : ""}</p>
          </Link>
        );
      })}
    </div>
  );
}
