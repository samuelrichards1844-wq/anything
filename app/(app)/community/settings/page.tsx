"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Copy, Hash, LogOut, Share2, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { invalidateProfileCache } from "@/lib/profile-cache";
import VerifiedBadgeRow from "@/components/community/VerifiedBadgeRow";
import { Avatar, KV, ListItem, ProgressBar, Sheet, Skeleton, SubHeader, toneFor, useToast } from "@/components/ui";
import { daysUntilBirthday, handle, inDays, naira } from "@/lib/format";

type Comm = {
  id: string; name: string; member_count: number | null; community_code: string | null; type?: string | null; tier?: string | null;
  mod_id: string | null; min_contribution_amount: number | null; minimum_label: string | null; min_months_until_birthday: number | null;
};
type Bday = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; days: number; collected: number; contributors: number };
type Payout = { id: string; full_name: string | null; balance_locked: number; birthday_date: string };

export default function CommunitySettingsPage() {
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const [me, setMe] = useState<{ id: string; is_admin: boolean } | null>(null);
  const [c, setC] = useState<Comm | null | undefined>(undefined);
  const [channels, setChannels] = useState<{ id: string; name: string; type: string }[]>([]);
  const [bdays, setBdays] = useState<Bday[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [report, setReport] = useState<{ paid: number; paidSum: number; missed: number; payouts: number } | null>(null);
  const [rules, setRules] = useState({ min: "", label: "", months: 3 });
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);

  const isMod = !!(me && c && c.mod_id === me.id);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: prof } = await supabase.from("profiles").select("id,is_admin,community_id").eq("id", user.id).single();
      setMe({ id: user.id, is_admin: !!prof?.is_admin });
      if (!prof?.community_id) { setC(null); return; }
      const [{ data: comm }, { data: ch }] = await Promise.all([
        supabase.from("sub_communities").select("*").eq("id", prof.community_id).single(),
        supabase.from("community_channels").select("id,name,type").eq("community_id", prof.community_id).order("position"),
      ]);
      const cc = comm as Comm | null;
      setC(cc);
      setChannels(ch || []);
      if (!cc) return;
      setRules({ min: cc.min_contribution_amount ? String(cc.min_contribution_amount) : "", label: cc.minimum_label || "Suggested minimum", months: cc.min_months_until_birthday ?? 3 });
      if (cc.mod_id !== user.id) return;

      // Admin view: birthdays in the next 90 days with their progress, this year's numbers.
      const year = new Date().getFullYear();
      const { data: mem } = await supabase.from("profiles").select("id,full_name,username,avatar_url,date_of_birth").eq("community_id", cc.id).limit(1000);
      const members = mem || [];
      const ids = members.map(m => m.id);
      const soon = members
        .map(m => ({ ...m, days: daysUntilBirthday(m.date_of_birth) ?? 999 }))
        .filter(m => m.days <= 90).sort((a, b) => a.days - b.days).slice(0, 15);
      const [{ data: prog }, paidRes, missedRes, payoutRes] = await Promise.all([
        soon.length ? supabase.from("birthday_progress").select("user_id,collected_amount,contributor_count").in("user_id", soon.map(s => s.id)).eq("birthday_year", year)
          : Promise.resolve({ data: [] as { user_id: string; collected_amount: number; contributor_count: number }[] }),
        supabase.from("scheduled_contributions").select("amount").eq("community_id", cc.id).eq("status", "paid").gte("paid_at", `${year}-01-01`),
        supabase.from("scheduled_contributions").select("id", { count: "exact", head: true }).eq("community_id", cc.id).eq("status", "defaulted").gte("due_date", `${year}-01-01`),
        ids.length ? supabase.from("birthday_progress").select("user_id", { count: "exact", head: true }).in("user_id", ids).eq("birthday_year", year).eq("payout_processed", true)
          : Promise.resolve({ count: 0 }),
      ]);
      const pm = Object.fromEntries((prog || []).map(p => [p.user_id, p]));
      setBdays(soon.map(s => ({ ...s, collected: Number(pm[s.id]?.collected_amount || 0), contributors: Number(pm[s.id]?.contributor_count || 0) })));
      const paid = paidRes.data || [];
      setReport({ paid: paid.length, paidSum: paid.reduce((t, r) => t + Number(r.amount || 0), 0), missed: missedRes.count ?? 0, payouts: payoutRes.count ?? 0 });

      if (prof.is_admin && ids.length) {
        const today = new Date().toISOString().slice(0, 10);
        const { data: due } = await supabase.from("birthday_progress").select("user_id,birthday_date")
          .eq("payout_processed", false).lte("birthday_date", today).in("user_id", ids);
        if (due?.length) {
          const { data: locked } = await supabase.from("profiles").select("id,full_name,balance_locked")
            .in("id", due.map(d => d.user_id)).gt("balance_locked", 0);
          const dm = Object.fromEntries(due.map(d => [d.user_id, d.birthday_date]));
          setPayouts((locked || []).map(l => ({ id: l.id, full_name: l.full_name, balance_locked: Number(l.balance_locked), birthday_date: dm[l.id] })));
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveRules() {
    const min = Number(rules.min || 0);
    setSaving(true);
    const res = await fetch("/api/community/settings", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ min_contribution_amount: min, minimum_label: rules.label, min_months_until_birthday: rules.months }),
    });
    const j = await res.json().catch(() => ({}));
    setSaving(false);
    toast.show(res.ok ? "Birthday rules saved" : j.error || "Couldn't save");
  }

  async function remind(b: Bday) {
    setBusy(`r${b.id}`);
    const res = await fetch("/api/community/remind", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipient_id: b.id }),
    });
    setBusy(null);
    toast.show(res.ok ? `Reminder sent for ${handle(b)}` : "Couldn't send the reminder");
  }

  async function release(action: "release_one" | "unlock_payouts", userId?: string) {
    setBusy(userId ? `p${userId}` : "all");
    const res = await fetch("/api/payout/trigger", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userId ? { action, user_id: userId } : { action }),
    });
    setBusy(null);
    if (!res.ok) { toast.show("Payout failed. Try again."); return; }
    setPayouts(prev => userId ? prev.filter(p => p.id !== userId) : []);
    toast.show("Payout released");
  }

  async function leave() {
    setBusy("leave");
    const res = await fetch("/api/community/leave", { method: "POST" });
    const j = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) { toast.show(j.error || "You can't leave right now."); setLeaveOpen(false); return; }
    invalidateProfileCache();
    router.replace("/onboarding");
  }

  function copyCode() {
    if (!c?.community_code) return;
    navigator.clipboard?.writeText(c.community_code).then(() => toast.show("Invite code copied"));
  }
  function share() {
    if (!c?.community_code) return;
    const text = `Join ${c.name} on Celeray with code ${c.community_code}`;
    if (navigator.share) navigator.share({ text, url: window.location.origin + "/signup" }).catch(() => {});
    else navigator.clipboard?.writeText(`${text}: ${window.location.origin}/signup`).then(() => toast.show("Invite copied"));
  }

  if (c === undefined) {
    return <main className="c-screen no-nav"><SubHeader title="Community settings" backHref="/community" /><Skeleton h={160} /><Skeleton h={200} /></main>;
  }
  if (c === null) {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Community settings" backHref="/community" />
        <div className="c-card c-col" style={{ alignItems: "flex-start" }}>
          <div className="c-h3">You&apos;re not in a community yet</div>
          <Link href="/search?tab=communities" className="c-btn">Find your community</Link>
        </div>
      </main>
    );
  }

  const ROOM_LABEL: Record<string, string> = { text: "Chat", birthday: "Celebrations", announcement: "Admins post", games: "Games" };

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Community settings" subtitle={`${c.name}${isMod ? " · admin view" : ""}`} backHref="/community" />

      {isMod && payouts.length > 0 && (
        <section className="c-card cream">
          <div className="c-row" style={{ gap: 12 }}>
            <div className="c-display" style={{ fontSize: 30, color: "var(--c-orange)" }}>{payouts.length}</div>
            <div className="c-grow">
              <div className="c-h3">Birthday payouts waiting</div>
              <div className="c-small">Their birthday has passed and the money is still locked.</div>
            </div>
            <button type="button" className="c-btn sm dark" disabled={busy === "all"} onClick={() => release("unlock_payouts")}>Release all</button>
          </div>
          <div className="c-list" style={{ marginTop: 12 }}>
            {payouts.map(p => (
              <div key={p.id} className="c-item">
                <div className="c-grow"><div className="title">{p.full_name}</div><div className="sub">{naira(p.balance_locked)} locked</div></div>
                <button type="button" className="c-btn sm" disabled={busy === `p${p.id}`} onClick={() => release("release_one", p.id)}>Release</button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="c-section-label">About</div>
      <section className="c-list">
        <div className="c-item" style={{ display: "block" }}><KV k="Name" v={c.name} /></div>
        {c.type && <div className="c-item" style={{ display: "block" }}><KV k="Type" v={c.type[0].toUpperCase() + c.type.slice(1)} /></div>}
        <VerifiedBadgeRow />
        <div className="c-item" style={{ display: "block" }}><KV k="Members" v={(c.member_count ?? 0).toLocaleString()} /></div>
      </section>

      <div className="c-section-label">Joining</div>
      <section className="c-list">
        <div className="c-item">
          <div className="c-grow"><div className="title">Invite code</div><div className="sub">New members enter this when they join</div></div>
          <span style={{ fontWeight: 700, letterSpacing: ".04em" }}>{c.community_code || "—"}</span>
          <button type="button" className="c-icon-btn plain" aria-label="Copy code" onClick={copyCode}><Copy size={18} /></button>
        </div>
        <ListItem onClick={share} leading={<span className="c-icon-tile"><Share2 size={18} /></span>} title="Share an invite" chevron />
        {isMod && <ListItem href="/community/settings/members" leading={<span className="c-icon-tile"><Users size={18} /></span>}
          title="Members" sub="Health, contributions, remove or suspend" chevron />}
      </section>

      {isMod && <>
        <div className="c-section-label">Birthday contributions</div>
        <section className="c-card c-col" style={{ gap: 14 }}>
          <div className="c-field"><label htmlFor="mn">Minimum per birthday</label>
            <div className="c-input-wrap"><span className="prefix">₦</span>
              <input id="mn" className="c-input" style={{ paddingLeft: 30 }} inputMode="numeric" value={rules.min}
                onChange={e => setRules(r => ({ ...r, min: e.target.value.replace(/\D/g, "") }))} placeholder="0 for no minimum" /></div></div>
          <div className="c-field"><label htmlFor="lb">Label members see</label>
            <input id="lb" className="c-input" value={rules.label} onChange={e => setRules(r => ({ ...r, label: e.target.value }))} /></div>
          <div className="c-field"><label>Notice before a birthday counts</label>
            <div className="c-chips">
              {[2, 3, 4, 5, 6].map(m => (
                <button key={m} type="button" className="c-chip green" aria-pressed={rules.months === m}
                  onClick={() => setRules(r => ({ ...r, months: m }))}>{m} months</button>
              ))}
            </div>
            <span className="c-hint">New members whose birthday is sooner than this wait until next year for a payout.</span></div>
          <button type="button" className="c-btn block" disabled={saving} onClick={saveRules}>{saving ? "Saving…" : "Save rules"}</button>
        </section>

        <div className="c-section-label">Coming up · next 90 days</div>
        <section className="c-list">
          {bdays.length === 0 && <div className="c-item"><span className="c-small">No birthdays in the next 90 days.</span></div>}
          {bdays.map(b => (
            <div key={b.id} className="c-item" style={{ alignItems: "flex-start" }}>
              <Avatar size="sm" name={b.full_name} src={b.avatar_url} tone={toneFor(b.id)} />
              <div className="c-grow">
                <div className="title">{handle(b)}</div>
                <div className="sub">{b.days === 0 ? "Today" : inDays(b.days)} · {naira(b.collected)} from {b.contributors}</div>
                <div style={{ marginTop: 6 }}><ProgressBar pct={Math.min(100, (b.contributors / Math.max(1, (c.member_count ?? 1) - 1)) * 100)} /></div>
              </div>
              <button type="button" className="c-btn sm outline" disabled={busy === `r${b.id}`} onClick={() => remind(b)}>
                <Bell size={14} /> Remind
              </button>
            </div>
          ))}
        </section>

        {report && <>
          <div className="c-section-label">This year</div>
          <section className="c-grid2">
            <div className="c-card tight"><div className="c-tiny">Contributions paid</div><div className="c-h3">{report.paid.toLocaleString()}</div><div className="c-tiny">{naira(report.paidSum)}</div></div>
            <div className="c-card tight"><div className="c-tiny">Missed</div><div className="c-h3" style={{ color: report.missed ? "var(--c-red)" : undefined }}>{report.missed}</div><div className="c-tiny">contributions</div></div>
            <div className="c-card tight"><div className="c-tiny">Payouts made</div><div className="c-h3">{report.payouts}</div><div className="c-tiny">birthdays</div></div>
            <Link href="/community/settings/members" className="c-card tight"><div className="c-tiny">Members</div><div className="c-h3">{(c.member_count ?? 0).toLocaleString()}</div><div className="c-tiny c-green-text">Manage</div></Link>
          </section>
        </>}
      </>}

      <div className="c-section-label">Rooms</div>
      <section className="c-list">
        {channels.map(ch => (
          <ListItem key={ch.id} href={ch.type === "birthday" ? "/community/celebrations" : `/community/room/${ch.id}`} chevron
            leading={<span className="c-icon-tile"><Hash size={18} /></span>} title={ch.name} sub={ROOM_LABEL[ch.type] || "Chat"} />
        ))}
      </section>

      {!isMod && (
        <button type="button" className="c-btn block danger" onClick={() => setLeaveOpen(true)}>
          <LogOut size={17} /> Leave community
        </button>
      )}

      <Sheet open={leaveOpen} onClose={() => setLeaveOpen(false)}>
        <div className="c-h2">Leave {c.name}?</div>
        <div className="c-small" style={{ margin: "6px 0 14px" }}>
          You&apos;ll stop seeing its rooms and birthdays. Contributions you already made stay on record.
        </div>
        <button type="button" className="c-btn block danger" disabled={busy === "leave"} onClick={leave}>{busy === "leave" ? "Leaving…" : "Leave community"}</button>
      </Sheet>
      {toast.node}
    </main>
  );
}
