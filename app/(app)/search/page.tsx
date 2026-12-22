"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BadgeCheck, Search, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { invalidateProfileCache } from "@/lib/profile-cache";
import { Avatar, Empty, Segmented, Skeleton, SubHeader, toneFor, useToast } from "@/components/ui";
import { handle } from "@/lib/format";
import { tierName } from "@/lib/money/tiers";

type Person = {
  id: string; full_name: string | null; username: string | null; role: string | null;
  avatar_url: string | null; is_verified?: boolean; communityLabel?: string; communityPill?: "same" | "other" | "none";
};
type Comm = { id: string; name: string; community_code: string | null; member_count: number | null; description?: string | null; verified_at?: string | null };
type Tab = "people" | "communities";

export default function SearchPage() {
  return <Suspense fallback={null}><SearchScreen /></Suspense>;
}

function SearchScreen() {
  const supabase = createClient();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(params.get("tab") === "communities" ? "communities" : "people");
  const [q, setQ] = useState("");
  const [me, setMe] = useState<{ id: string; community_id: string | null } | null>(null);
  const [suggested, setSuggested] = useState<Person[] | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [comms, setComms] = useState<Comm[] | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: p } = await supabase.from("profiles").select("id,community_id").eq("id", user.id).single();
      setMe(p ? { id: p.id, community_id: p.community_id } : { id: user.id, community_id: null });
      // Suggestions: the most active members of your own community first.
      let sq = supabase.from("profiles").select("id,full_name,username,role,avatar_url,is_verified")
        .neq("id", user.id).order("engagement_score", { ascending: false }).limit(12);
      if (p?.community_id) sq = sq.eq("community_id", p.community_id);
      const { data } = await sq;
      setSuggested((data || []) as Person[]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const term = q.trim();
    if (tab === "people") {
      if (term.length < 2) { setPeople(null); return; }
      timer.current = setTimeout(async () => {
        const res = await fetch(`/api/search/people?q=${encodeURIComponent(term)}`);
        const j = await res.json().catch(() => ({}));
        setPeople(res.ok ? (j.results || []) : []);
      }, 300);
    } else {
      timer.current = setTimeout(async () => {
        let cq = supabase.from("sub_communities").select("*")
          .eq("is_active", true).order("member_count", { ascending: false }).limit(20);
        const safe = term.replace(/[,%()]/g, "");
        if (safe) cq = cq.or(`name.ilike.%${safe}%,community_code.ilike.%${safe}%`);
        const { data } = await cq;
        setComms((data || []) as Comm[]);
      }, term ? 300 : 0);
    }
    return () => { if (timer.current) clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tab]);

  async function join(c: Comm) {
    if (!me || !c.community_code) return;
    if (me.community_id) { toast.show("You're already in a community. You can be in one at a time."); return; }
    setJoining(c.id);
    const res = await fetch("/api/community/assign", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: me.id, code: c.community_code }),
    });
    setJoining(null);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      toast.show(j?.error || "Couldn't join. Please try again.");
      return;
    }
    await supabase.from("notifications").insert({
      user_id: me.id, type: "success", title: "Welcome to your community",
      message: "You've joined. Your birthday contribution schedule is ready on the Community tab.",
    });
    invalidateProfileCache();
    router.push("/community");
    router.refresh();
  }

  const list = tab === "people" ? (q.trim().length >= 2 ? people : suggested) : comms;

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Search" backHref="/home" />

      <label className="c-search">
        <Search size={18} />
        <input autoFocus value={q} onChange={e => setQ(e.target.value)}
          placeholder={tab === "people" ? "Name or @username" : "Community name or code"} />
      </label>

      <Segmented value={tab} onChange={v => { setTab(v); }} options={[
        { value: "people", label: "People" }, { value: "communities", label: "Communities" },
      ]} />

      {tab === "people" && q.trim().length < 2 && suggested && suggested.length > 0 && (
        <div className="c-section-label">{me?.community_id ? "From your community" : "Suggested"}</div>
      )}

      {list === null ? (
        <><Skeleton h={64} /><Skeleton h={64} /><Skeleton h={64} /></>
      ) : list.length === 0 ? (
        <Empty icon={tab === "people" ? <Search size={20} /> : <Users size={20} />}
          title={q.trim() ? "No matches" : tab === "people" ? "Find people" : "No communities yet"}
          body={tab === "people" ? "Search by name or @username." : "Ask your admin for your community code."} />
      ) : tab === "people" ? (
        <section className="c-list">
          {(list as Person[]).map(p => (
            <Link key={p.id} href={`/u/${p.id}`} className="c-item">
              <Avatar name={p.full_name} src={p.avatar_url} tone={toneFor(p.id)} />
              <div className="c-grow">
                <div className="title c-ellipsis" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  {p.full_name || "Member"}
                  {p.is_verified && <BadgeCheck size={15} color="var(--c-green)" />}
                </div>
                <div className="sub">{handle(p)} · {tierName(p.role || "newcomer")}</div>
              </div>
              {p.communityPill === "same" && <span className="c-pill">Your community</span>}
            </Link>
          ))}
        </section>
      ) : (
        <section className="c-list">
          {(list as Comm[]).map(c => {
            const mine = me?.community_id === c.id;
            return (
              <div key={c.id} className="c-item">
                <Avatar name={c.name} square />
                <div className="c-grow">
                  <div className="title c-ellipsis" style={{ display: "flex", alignItems: "center", gap: 4 }}>{c.name}{c.verified_at && <BadgeCheck size={15} color="#fff" fill="var(--c-green)" aria-label="Verified community" />}</div>
                  <div className="sub">{(c.member_count ?? 0).toLocaleString()} members{c.community_code ? ` · ${c.community_code}` : ""}</div>
                </div>
                {mine ? <span className="c-pill">Joined</span> : (
                  <button type="button" className="c-btn sm" disabled={!!joining || !!me?.community_id} onClick={() => join(c)}>
                    {joining === c.id ? "Joining…" : "Join"}
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}
      {toast.node}
    </main>
  );
}
