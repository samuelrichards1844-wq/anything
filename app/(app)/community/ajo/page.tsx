import Link from "next/link";
import { Info, Plus, Users } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Empty, ProgressBar, SubHeader } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { isMissing } from "@/lib/money/db";
import { AJO_EVERY, type AjoGroup } from "./ajo";

export default async function AjoPage() {
  const { supabase, me, community } = await getMe();
  if (!me) return null;
  if (!community) {
    return (
      <main className="c-screen">
        <SubHeader title="# Ajo" backHref="/community" />
        <Empty icon={<Users size={20} />} title="Join a community first" body="Ajo groups are formed inside your community."
          action={<Link href="/search?tab=communities" className="c-btn">Find your community</Link>} />
      </main>
    );
  }

  const { data, error } = await supabase.from("ajo_groups").select("*").eq("community_id", community.id)
    .in("status", ["forming", "running", "completed"]).order("created_at", { ascending: false }).limit(50);
  const header = (
    <SubHeader title="# Ajo" subtitle={community.name} backHref="/community"
      action={community.isAdmin && !isMissing(error)
        ? <Link href="/community/ajo/new" className="c-btn sm"><Plus size={16} /> New group</Link> : undefined} />
  );
  if (isMissing(error)) return <main className="c-screen">{header}<NotReady what="Ajo" /></main>;

  const groups = (data || []) as AjoGroup[];
  const ids = groups.map(g => g.id);
  const [memRes, cycRes, paidRes] = ids.length ? await Promise.all([
    supabase.from("ajo_members").select("group_id,user_id,slot,auto_debit").in("group_id", ids),
    supabase.from("ajo_cycles").select("group_id,cycle,due_date,recipient_id,status").in("group_id", ids),
    supabase.from("ajo_contributions").select("group_id,cycle,user_id,amount").in("group_id", ids).eq("user_id", me.id),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const members = (memRes.data || []) as { group_id: string; user_id: string; slot: number | null; auto_debit: boolean }[];
  const cycles = (cycRes.data || []) as { group_id: string; cycle: number; due_date: string; recipient_id: string; status: string }[];
  const myPaid = (paidRes.data || []) as { group_id: string; cycle: number; amount: number }[];

  const count = (gid: string) => members.filter(m => m.group_id === gid).length;
  const myGroups = groups.filter(g => g.status === "running" && members.some(m => m.group_id === g.id && m.user_id === me.id));
  // "Your next contribution": the soonest round you still owe.
  const nextDue = myGroups
    .map(g => {
      const c = cycles.find(x => x.group_id === g.id && x.cycle === g.current_cycle);
      const paid = myPaid.some(p => p.group_id === g.id && p.cycle === g.current_cycle);
      const mySlot = members.find(m => m.group_id === g.id && m.user_id === me.id);
      const myCycle = cycles.find(x => x.group_id === g.id && x.recipient_id === me.id);
      const saved = myPaid.filter(p => p.group_id === g.id).reduce((s, p) => s + Number(p.amount), 0);
      return { g, c, paid, auto: mySlot?.auto_debit ?? true, myCycle, saved };
    })
    .filter(x => x.c)
    .sort((a, b) => (a.paid === b.paid ? (a.c!.due_date > b.c!.due_date ? 1 : -1) : a.paid ? 1 : -1))[0];
  const fmtDay = (d: string) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const fmtMonth = (d: string) => new Date(d).toLocaleDateString("en-GB", { month: "short" });

  return (
    <main className="c-screen">
      {header}

      {nextDue && (
        <Link href={`/community/ajo/${nextDue.g.id}`} className="c-card green">
          <div className="c-small">{nextDue.paid ? "You've paid this round" : "Your next contribution"}</div>
          <div className="c-money" style={{ fontSize: 30, margin: "6px 0 4px" }}>{naira(nextDue.g.amount)}</div>
          <div className="c-small">{fmtDay(nextDue.c!.due_date)} · {nextDue.g.name} · auto-debit {nextDue.auto ? "on" : "off"}</div>
          <hr className="c-divider" style={{ borderColor: "rgba(255,255,255,.18)", margin: "12px 0" }} />
          <div className="c-spread c-small">
            <span>Saved so far <strong style={{ color: "#fff" }}>{naira(nextDue.saved)}</strong></span>
            {nextDue.myCycle && <span>Your payout <strong style={{ color: "#fff" }}>{fmtMonth(nextDue.myCycle.due_date)} · slot {nextDue.myCycle.cycle}</strong></span>}
          </div>
        </Link>
      )}

      <div className="c-section-label">Groups in this community</div>
      {groups.length === 0 ? (
        <div className="c-card">
          <Empty icon={<Users size={20} />} title="No ajo groups yet"
            body={community.isAdmin ? "Start one: set the amount, how often, and how many slots. Members join, then you set the payout order."
              : "When your admins start an ajo group, you can join a slot here."}
            action={community.isAdmin ? <Link href="/community/ajo/new" className="c-btn">Start a group</Link> : undefined} />
        </div>
      ) : groups.map(g => {
        const n = count(g.id);
        const inIt = members.some(m => m.group_id === g.id && m.user_id === me.id);
        const c = cycles.find(x => x.group_id === g.id && x.cycle === g.current_cycle);
        const pill = inIt ? <span className="c-pill">You&apos;re in</span>
          : g.status === "forming" ? (n < g.slots ? <span className="c-pill cream">Open · {g.slots - n} slot{g.slots - n === 1 ? "" : "s"} left</span> : <span className="c-pill grey">Full</span>)
          : g.status === "completed" ? <span className="c-pill grey">Completed</span> : <span className="c-pill grey">Running</span>;
        return (
          <Link key={g.id} href={`/community/ajo/${g.id}`} className="c-card">
            <div className="c-spread" style={{ alignItems: "flex-start" }}>
              <div className="c-h3" style={{ fontSize: 16 }}>{g.name}</div>{pill}
            </div>
            <div className="c-small" style={{ margin: "2px 0 12px" }}>
              {naira(g.amount)} {AJO_EVERY[g.frequency]} · {g.status === "forming" ? `${g.slots} slots` : `${g.slots} members`} · {naira(g.amount * g.slots)} per payout
            </div>
            <ProgressBar pct={g.status === "forming" ? (n / g.slots) * 100 : g.status === "completed" ? 100 : ((g.current_cycle - 1) / g.slots) * 100} />
            <div className="c-spread c-small" style={{ marginTop: 8 }}>
              <span>{g.status === "forming" ? `${n} of ${g.slots} slots filled` : g.status === "completed" ? `All ${g.slots} rounds paid out` : `Round ${g.current_cycle} of ${g.slots}`}</span>
              <span>{g.status === "forming" ? `Starts ${fmtDay(g.first_due)}` : c ? `Next due ${fmtDay(c.due_date)}` : ""}</span>
            </div>
          </Link>
        );
      })}

      <div className="c-row" style={{ alignItems: "flex-start", gap: 10, padding: "0 4px" }}>
        <Info size={17} color="var(--c-text-2)" style={{ flexShrink: 0, marginTop: 2 }} />
        <div className="c-small">
          Only admins can start a group, and the creator sets the payout order. A small fee is taken from each payout. You can&apos;t leave a group once it starts, until your contributions are settled.
        </div>
      </div>
    </main>
  );
}
