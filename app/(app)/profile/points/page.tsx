"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Chips, ProgressBar, Skeleton, SubHeader, useToast } from "@/components/ui";
import { TIERS, asTier } from "@/lib/money/tiers";

// Tasks the app can check. Rewards match /api/tasks/claim.
type Task = { id: string; cat: string; title: string; body: string; points: number; target: number; progress: number };
const BASE: Omit<Task, "progress">[] = [
  { id: "t01", cat: "Getting started", title: "Verify your identity", body: "Needed for birthday contributions and payouts.", points: 800, target: 1 },
  { id: "t02", cat: "Getting started", title: "Complete your profile", body: "Add your name, username and photo.", points: 200, target: 1 },
  { id: "t03", cat: "Getting started", title: "Add money for the first time", body: "Fund your wallet with any amount.", points: 150, target: 1 },
  { id: "t04", cat: "Getting started", title: "Send your first message", body: "Say hello in any community room.", points: 100, target: 1 },
  { id: "t05", cat: "Contributions", title: "Make your first birthday contribution", body: "Every on-time contribution also lifts your account health.", points: 500, target: 1 },
  { id: "t06", cat: "Contributions", title: "Contribute to 3 birthdays", body: "Three contributions without missing one.", points: 750, target: 3 },
  { id: "t09", cat: "Gifts", title: "Send your first gift", body: "A gift to any member's birthday.", points: 200, target: 1 },
  { id: "t10", cat: "Gifts", title: "Gift 5 people ₦1,000 or more", body: "Five different members.", points: 500, target: 5 },
  { id: "t11", cat: "Gifts", title: "Gift 5 people ₦5,000 or more", body: "Five different members.", points: 1500, target: 5 },
  { id: "t12", cat: "Gifts", title: "Send a gift of ₦10,000 or more", body: "One generous gift.", points: 2500, target: 1 },
  { id: "t13", cat: "Gifts", title: "Send a gift of ₦25,000 or more", body: "For Champions and above.", points: 5000, target: 1 },
  { id: "t19", cat: "Milestones", title: "Reach Contributor", body: "Three months of clean contributions.", points: 1000, target: 1 },
  { id: "t20", cat: "Milestones", title: "Reach Reliable", body: "Six months, zero missed contributions.", points: 2500, target: 1 },
  { id: "t21", cat: "Milestones", title: "Earn 10,000 points", body: "From any mix of tasks and activity.", points: 1000, target: 10000 },
  { id: "t22", cat: "Milestones", title: "Earn 50,000 points", body: "Sustained, high-quality participation.", points: 5000, target: 50000 },
  { id: "t25", cat: "Activity", title: "Be active 7 days in a row", body: "Any activity counts.", points: 600, target: 7 },
];

/** Days in a row with activity, ending today (or yesterday if today has none yet). */
function streakOf(dates: string[]): number {
  const active = new Set(dates);
  const day = new Date();
  const key = () => day.toISOString().slice(0, 10);
  if (!active.has(key())) day.setDate(day.getDate() - 1);
  let n = 0;
  while (active.has(key())) { n++; day.setDate(day.getDate() - 1); }
  return n;
}

export default function PointsPage() {
  const supabase = createClient();
  const toast = useToast();
  const [balance, setBalance] = useState<number | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [claimed, setClaimed] = useState<Set<string>>(new Set());
  const [cat, setCat] = useState("All");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const [{ data: p }, { data: cl }, { data: tx }, msgs, { data: snaps }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).single(),
        supabase.from("transactions").select("note").eq("user_id", user.id).eq("type", "task_reward"),
        supabase.from("transactions").select("type,amount,recipient_id").eq("user_id", user.id).in("type", ["wallet_topup", "credit", "contribution", "gift_sent"]),
        supabase.from("community_messages").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        supabase.from("daily_activity_snapshots").select("activity_date").eq("user_id", user.id).eq("was_active", true).order("activity_date", { ascending: false }).limit(60),
      ]);
      if (!p) return;
      setBalance(Number(p.cely_balance || 0));
      setClaimed(new Set((cl || []).map(r => r.note as string).filter(Boolean)));
      const t = tx || [];
      const topup = t.some(x => x.type === "wallet_topup" || x.type === "credit");
      const contribs = t.filter(x => x.type === "contribution").length;
      const gifts = t.filter(x => x.type === "gift_sent");
      const distinct = (min: number) => new Set(gifts.filter(g => Number(g.amount) >= min).map(g => g.recipient_id).filter(Boolean)).size;
      const tier = TIERS.indexOf(asTier(p.role));
      const streak = streakOf((snaps || []).map(s => s.activity_date as string));
      const prog: Record<string, number> = {
        t01: p.is_verified ? 1 : 0, t02: p.full_name && p.username ? 1 : 0, t03: topup ? 1 : 0, t04: Math.min(msgs.count || 0, 1),
        t05: Math.min(contribs, 1), t06: Math.min(contribs, 3), t09: Math.min(gifts.length, 1),
        t10: Math.min(distinct(1000), 5), t11: Math.min(distinct(5000), 5), t12: distinct(10000) ? 1 : 0, t13: distinct(25000) ? 1 : 0,
        t19: tier >= 1 ? 1 : 0, t20: tier >= 2 ? 1 : 0, t21: Math.min(Number(p.cely_balance || 0), 10000), t22: Math.min(Number(p.cely_balance || 0), 50000),
        t25: Math.min(streak, 7),
      };
      setTasks(BASE.map(b => ({ ...b, progress: prog[b.id] ?? 0 })));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function claim(t: Task) {
    setBusy(t.id);
    const res = await fetch("/api/tasks/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId: t.id }) });
    const j = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) { toast.show(j.error || "Couldn't claim"); return; }
    setClaimed(c => new Set([...c, t.id]));
    if (typeof j.newCelyBalance === "number") setBalance(j.newCelyBalance);
    toast.show(`+${t.points.toLocaleString()} points`);
  }

  const cats = useMemo(() => ["All", ...new Set(BASE.map(b => b.cat))], []);
  const shown = tasks
    .filter(t => cat === "All" || t.cat === cat)
    .sort((a, b) => Number(claimed.has(a.id)) - Number(claimed.has(b.id)) || Number(b.progress >= b.target) - Number(a.progress >= a.target));

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Points" backHref="/profile" />
      <section className="c-card green">
        <div className="c-small">Your points</div>
        <div className="c-display" style={{ fontSize: 34, color: "#fff" }}>{balance === null ? "…" : Math.floor(balance).toLocaleString()}</div>
        <div className="c-small">Earn points for contributing, gifting and taking part. Points are for standing and rewards, never cash.</div>
      </section>
      <Chips scroll value={cat} onChange={setCat} options={cats.map(c => ({ value: c, label: c }))} />
      {tasks.length === 0 ? <><Skeleton h={70} /><Skeleton h={70} /></> : (
        <section className="c-list">
          {shown.map(t => {
            const done = t.progress >= t.target;
            const got = claimed.has(t.id);
            return (
              <div key={t.id} className="c-item" style={{ alignItems: "flex-start", opacity: got ? 0.6 : 1 }}>
                <span className={`c-icon-tile${done ? "" : " grey"}`}>{got ? <CheckCircle2 size={18} /> : <Sparkles size={18} />}</span>
                <div className="c-grow">
                  <div className="title">{t.title}</div>
                  <div className="sub">{t.body}</div>
                  {t.target > 1 && !got && (
                    <div style={{ marginTop: 6 }}>
                      <ProgressBar pct={(t.progress / t.target) * 100} />
                      <div className="c-tiny" style={{ marginTop: 3 }}>{t.progress.toLocaleString()} of {t.target.toLocaleString()}</div>
                    </div>
                  )}
                </div>
                {got ? <span className="c-pill grey">Claimed</span>
                  : done ? <button type="button" className="c-btn sm" disabled={busy === t.id} onClick={() => claim(t)}>+{t.points.toLocaleString()}</button>
                  : <span className="c-pill outline">+{t.points.toLocaleString()}</span>}
              </div>
            );
          })}
        </section>
      )}
      {toast.node}
    </main>
  );
}
