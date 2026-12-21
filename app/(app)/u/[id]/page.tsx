"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Ban, Cake, Flag, MapPin, MessageCircle, MoreHorizontal, Send, UserPlus, UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Empty, HealthRing, ListItem, Sheet, Skeleton, SubHeader, toneFor, useToast } from "@/components/ui";
import { dayMonthLong, daysUntilBirthday, handle, inDays, naira } from "@/lib/format";
import { TIER_LIMIT, asTier, tierName } from "@/lib/money/tiers";

type P = {
  id: string; full_name: string | null; username: string | null; role: string | null; avatar_url: string | null;
  account_health: number | null; is_verified: boolean | null; bio: string | null; date_of_birth: string | null;
  created_at: string; community_id: string | null; location: string | null;
  followers_count: number | null; following_count: number | null;
};

const REPORT_REASONS = ["Harassment", "Spam", "Fake account", "Scam or fraud", "Inappropriate content", "Other"];

export default function PublicProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const supabase = createClient();
  const router = useRouter();
  const toast = useToast();
  const [p, setP] = useState<P | null | undefined>(undefined);
  const [myId, setMyId] = useState<string | null>(null);
  const [sameCommunity, setSameCommunity] = useState(false);
  const [community, setCommunity] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.id === id) { router.replace("/profile"); return; }
      setMyId(user?.id ?? null);
      const [{ data }, { data: mine }, { data: f }] = await Promise.all([
        supabase.from("profiles")
          .select("id,full_name,username,role,avatar_url,account_health,is_verified,bio,date_of_birth,created_at,community_id,location,followers_count,following_count")
          .eq("id", id).maybeSingle(),
        user ? supabase.from("profiles").select("community_id").eq("id", user.id).single() : Promise.resolve({ data: null }),
        user ? supabase.from("follows").select("id").eq("follower_id", user.id).eq("following_id", id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      setP((data as P) ?? null);
      setFollowing(!!f);
      if (data?.community_id) {
        setSameCommunity(mine?.community_id === data.community_id);
        const { data: c } = await supabase.from("sub_communities").select("name").eq("id", data.community_id).maybeSingle();
        setCommunity(c?.name ?? null);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function toggleFollow() {
    if (!myId) return;
    setFollowBusy(true);
    const res = await fetch("/api/social/follow", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ following_id: id, action: following ? "unfollow" : "follow" }),
    });
    setFollowBusy(false);
    if (!res.ok) { toast.show("Couldn't update. Try again."); return; }
    const j = await res.json().catch(() => ({}));
    setFollowing(v => !v);
    setP(prev => prev ? { ...prev, followers_count: j.followers_count ?? prev.followers_count } : prev);
  }

  async function block() {
    if (!myId) return;
    setMenu(false);
    await supabase.from("flags").insert({ reporter_id: myId, target_id: id, reason: "block", status: "active", notes: null });
    toast.show("Blocked. They can no longer reach you.");
  }

  async function sendReport() {
    if (!myId || !reason) return;
    await supabase.from("flags").insert({ reporter_id: myId, target_id: id, reason, status: "pending", notes: note.trim() || null });
    setReport(false); setReason(null); setNote("");
    toast.show("Report sent. Our team will review it.");
  }

  if (p === undefined) {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Profile" />
        <Skeleton h={200} /><Skeleton h={120} />
      </main>
    );
  }
  if (p === null) {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Profile" />
        <Empty title="Member not found" body="This account may have been deleted." />
      </main>
    );
  }

  const tier = asTier(p.role);
  const bdays = daysUntilBirthday(p.date_of_birth);
  const health = Math.round(p.account_health ?? 0);

  return (
    <main className="c-screen no-nav">
      <SubHeader title={p.full_name || "Profile"}
        action={<button type="button" className="c-icon-btn" aria-label="More" onClick={() => setMenu(true)}><MoreHorizontal size={19} /></button>} />

      <section className="c-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
        <Avatar name={p.full_name} src={p.avatar_url} size="xl" tone={toneFor(p.id)} />
        <div>
          <div className="c-h2" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {p.full_name || "Member"}
            {p.is_verified && <BadgeCheck size={18} color="var(--c-green)" aria-label="Verified" />}
          </div>
          <div className="c-small">{handle(p)}</div>
        </div>
        <div className="c-row" style={{ gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
          <span className="c-pill">{tierName(tier)}</span>
          {community && <span className="c-pill cream">{sameCommunity ? "Your community" : community}</span>}
        </div>
        {p.bio && <div className="c-small" style={{ maxWidth: 320 }}>{p.bio}</div>}
        <div className="c-row c-small" style={{ gap: 14 }}>
          <span><b>{(p.followers_count ?? 0).toLocaleString()}</b> followers</span>
          <span><b>{(p.following_count ?? 0).toLocaleString()}</b> following</span>
        </div>
        <div className="c-row" style={{ gap: 8, width: "100%" }}>
          <Link href={`/chats/${p.id}`} className="c-btn" style={{ flex: 1 }}><MessageCircle size={17} /> Message</Link>
          <button type="button" className={`c-btn ${following ? "outline" : "outline-green"}`} style={{ flex: 1 }}
            onClick={toggleFollow} disabled={followBusy}>
            {following ? <><UserCheck size={17} /> Following</> : <><UserPlus size={17} /> Follow</>}
          </button>
        </div>
      </section>

      <section className="c-card">
        <div className="c-row" style={{ gap: 14 }}>
          <HealthRing value={health} size={64} stroke={7} />
          <div className="c-grow">
            <div className="c-h3">Account health {health}</div>
            <div className="c-small">{tierName(tier)} tier · borrows up to {naira(TIER_LIMIT[tier])}</div>
            <div className="c-tiny" style={{ marginTop: 4 }}>
              Member since {new Date(p.created_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}
            </div>
          </div>
        </div>
      </section>

      <section className="c-list">
        {p.date_of_birth && (
          <ListItem leading={<span className="c-icon-tile" style={{ background: "var(--c-cream)", color: "var(--c-brown)" }}><Cake size={18} /></span>}
            title={`Birthday · ${dayMonthLong(p.date_of_birth)}`}
            sub={bdays === 0 ? "It's their birthday today" : bdays !== null ? `Coming up ${inDays(bdays)}` : undefined} />
        )}
        {p.location && <ListItem leading={<span className="c-icon-tile grey"><MapPin size={18} /></span>} title={p.location} />}
        {p.username && (
          <ListItem href={`/wallet/send?to=${encodeURIComponent(p.username)}`} chevron
            leading={<span className="c-icon-tile"><Send size={18} /></span>} title="Send money" sub="Straight to their Celeray wallet" />
        )}
      </section>

      <Sheet open={menu} onClose={() => setMenu(false)}>
        <div className="c-list">
          <ListItem onClick={() => { setMenu(false); setReport(true); }}
            leading={<span className="c-icon-tile grey"><Flag size={18} /></span>} title="Report" sub="Tell us what's wrong" />
          <ListItem onClick={block} leading={<span className="c-icon-tile grey" style={{ color: "var(--c-red)" }}><Ban size={18} /></span>}
            title="Block" sub="Stop them messaging you" />
        </div>
      </Sheet>

      <Sheet open={report} onClose={() => setReport(false)}>
        <div className="c-h2" style={{ marginBottom: 12 }}>Report {p.full_name?.split(" ")[0] || "member"}</div>
        <div className="c-chips" style={{ marginBottom: 12 }}>
          {REPORT_REASONS.map(r => (
            <button key={r} type="button" className="c-chip" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>
          ))}
        </div>
        <textarea className="c-input" placeholder="Add details (optional)" value={note} onChange={e => setNote(e.target.value)} />
        <button type="button" className="c-btn block" style={{ marginTop: 12 }} disabled={!reason} onClick={sendReport}>Send report</button>
      </Sheet>
      {toast.node}
    </main>
  );
}
