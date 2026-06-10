"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Search, UserPlus, UserCheck, MessageSquare,
  Shield, Star, Gem, Crown, Cake, Users,
  CheckCircle, TrendingUp, Building2,
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";
import Link from "next/link";

type UserResult = {
  id: string;
  full_name: string;
  username?: string;
  email: string;
  role: string;
  tier: string;
  cely_balance: number;
  account_health: number;
  engagement_score: number;
  is_verified: boolean;
  bio?: string;
  date_of_birth?: string;
  followers_count: number;
  following_count: number;
  community_id?: string;
  community_label?: string;
  community_pill?: "same" | "other" | "none";
};

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const TIER_ICONS: Record<string, React.ElementType> = {
  starter: Star, standard: Star, premium: Gem, elite: Crown,
};

function daysUntil(dob?: string): number | null {
  if (!dob) return null;
  const today = new Date();
  const b = new Date(dob);
  const next = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function UserCard({
  user, currentUserId, onFollowChange,
}: {
  user: UserResult;
  currentUserId: string;
  onFollowChange: (userId: string, following: boolean) => void;
}) {
  const supabase = createClient();
  
  const [following,  setFollowing]  = useState(false);
  const [fLoading,   setFLoading]   = useState(false);
  const [checked,    setChecked]    = useState(false);

  const roleColor = ROLE_COLORS[user.role] || "#888";
  const tierColor = TIER_COLORS[user.tier] || "#D4A820";
  const days      = daysUntil(user.date_of_birth);
  const [activeSection, setActiveSection] = useState<"people"|"communities">("people");




  useEffect(() => {
    async function checkFollow() {
      const { data } = await supabase
        .from("follows")
        .select("id")
        .eq("follower_id", currentUserId)
        .eq("following_id", user.id)
        .maybeSingle();
      setFollowing(!!data);
      setChecked(true);
    }
    if (currentUserId !== user.id) checkFollow();
  }, [user.id, currentUserId]);

  async function toggleFollow() {
    if (!checked || fLoading || currentUserId === user.id) return;
    setFLoading(true);

    if (following) {
      await supabase.from("follows")
        .delete()
        .eq("follower_id", currentUserId)
        .eq("following_id", user.id);

      // Decrement counts
      await supabase.from("profiles").update({
        followers_count: Math.max((user.followers_count || 1) - 1, 0),
      }).eq("id", user.id);

      try {
        await supabase.rpc("decrement_following", { user_id: currentUserId });
      } catch {}

      setFollowing(false);
      onFollowChange(user.id, false);
    } else {
      await supabase.from("follows").insert({
        follower_id: currentUserId,
        following_id: user.id,
      });

      await supabase.from("profiles").update({
        followers_count: (user.followers_count || 0) + 1,
      }).eq("id", user.id);

      setFollowing(true);
      onFollowChange(user.id, true);
    }
    setFLoading(false);
  }

  return (
    <div style={{
      background: "var(--bg-card)", border: "1px solid var(--border-subtle)",
      borderRadius: 16, padding: "20px", transition: "all 0.2s",
    }}
      onMouseOver={e => e.currentTarget.style.borderColor = "rgba(212,168,32,0.2)"}
      onMouseOut={e => e.currentTarget.style.borderColor = "var(--border-subtle)"}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 14 }}>
        {/* Avatar */}
        <div style={{
          width: 52, height: 52, borderRadius: "50%", flexShrink: 0,
          background: `linear-gradient(135deg,${roleColor},${roleColor}66)`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "white",
          border: `2px solid ${roleColor}44`, position: "relative",
        }}>
          {user.full_name?.[0]?.toUpperCase()}
          {user.is_verified && (
            <div style={{ position: "absolute", bottom: -1, right: -1, width: 18, height: 18, borderRadius: "50%", background: "#D4A820", border: "2px solid var(--page-bg)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#050D18", fontWeight: 800 }}>✓</div>
          )}
        </div>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
            <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)" }}>
              {user.full_name}
            </span>
            {user.is_verified && (
              <CheckCircle size={13} color="#D4A820" strokeWidth={2.5} />
            )}
          </div>

          {user.username && (
            <div style={{ fontSize: 13, color: "var(--text-label)", marginBottom: 6 }}>@{user.username}</div>
          )}

          {/* Badges */}
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: `${roleColor}18`, color: roleColor, border: `1px solid ${roleColor}33`, textTransform: "capitalize" }}>
              {user.role}
            </span>
            <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: `${tierColor}18`, color: tierColor, border: `1px solid ${tierColor}33`, textTransform: "capitalize" }}>
              {user.tier}
            </span>
            {user.community_pill === "same" && (
              <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: "rgba(34,197,94,0.12)", color: "#22C55E", border: "1px solid rgba(34,197,94,0.25)" }}>
                ● Your community
              </span>
            )}
            {user.community_pill === "other" && user.community_label && (
              <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: "rgba(26,143,191,0.12)", color: "#60C4E8", border: "1px solid rgba(26,143,191,0.25)", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                🏘 {user.community_label}
              </span>
            )}
            {user.community_pill === "none" && (
              <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: "rgba(136,136,136,0.12)", color: "#888", border: "1px solid rgba(136,136,136,0.2)" }}>
                No community
              </span>
            )}
            {days !== null && days <= 14 && (
              <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: "rgba(212,168,32,0.12)", color: "#F0C93A", border: "1px solid rgba(212,168,32,0.25)", display: "flex", alignItems: "center", gap: 3 }}>
                <Cake size={9} strokeWidth={2.5} />
                Birthday in {days === 0 ? "Today!" : `${days}d`}
              </span>
            )}
          </div>
        </div>

        {/* Follow button */}
        {currentUserId !== user.id && (
          <button
            onClick={toggleFollow}
            disabled={fLoading || !checked}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 16px", borderRadius: 10, border: "none", cursor: "pointer",
              fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 13,
              background: following ? "var(--bg-card-hover)" : "linear-gradient(135deg,#D4A820,#F0C93A)",
              color: following ? "var(--text-secondary)" : "#050D18",
              outline: following ? "1px solid var(--border-default)" : "none",
              transition: "all 0.2s", flexShrink: 0,
              opacity: !checked ? 0.5 : 1,
            }}
          >
            {following
              ? <><UserCheck size={13} strokeWidth={2.5} /> Following</>
              : <><UserPlus size={13} strokeWidth={2.5} /> Follow</>}
          </button>
        )}
      </div>

      {/* Bio */}
      {user.bio && (
        <p style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 14, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const }}>
          {user.bio}
        </p>
      )}

      {/* Stats row */}
      <div style={{ display: "flex", gap: 16, marginBottom: 14 }}>
        {[
          { label: "Followers", val: (user.followers_count || 0).toLocaleString() },
          { label: "Following",  val: (user.following_count || 0).toLocaleString() },
          { label: "$CELY",      val: (user.cely_balance || 0).toLocaleString(), color: "#F0C93A" },
          { label: "Health",     val: `${user.account_health || 0}`, color: "#22C55E" },
        ].map(s => (
          <div key={s.label}>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: s.color || "var(--text-primary)" }}>{s.val}</div>
            <div style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Action buttons */}
      <div style={{ display: "flex", gap: 8 }}>
        <Link
          href={`/dashboard/chat?user=${user.id}`}
          style={{
            flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            padding: "9px", borderRadius: 10, textDecoration: "none",
            background: "var(--bg-card)", outline: "1px solid var(--border-subtle)",
            color: "var(--text-secondary)", fontSize: 13, fontWeight: 600, transition: "all 0.2s",
          }}
          onMouseOver={e => e.currentTarget.style.background = "var(--bg-card-hover)"}
          onMouseOut={e => e.currentTarget.style.background = "var(--bg-card)"}
        >
          <MessageSquare size={14} strokeWidth={2} />
          Message
        </Link>
        {days !== null && (
          <button style={{
            flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            padding: "9px", borderRadius: 10, border: "none", cursor: "pointer",
            background: "rgba(212,168,32,0.08)", outline: "1px solid rgba(212,168,32,0.15)",
            color: "#D4A820", fontSize: 13, fontWeight: 600, transition: "all 0.2s",
          }}>
            <Cake size={14} strokeWidth={2} />
            {days === 0 ? "Gift today!" : `Gift · ${days}d`}
          </button>
        )}
      </div>
    </div>
  );
}

function CommunityDiscovery({
  currentUser, userTier,
}: {
  currentUser: { id: string } | null;
  userTier?: string;
}) {
  const supabase = createClient();
  const [communities, setCommunities] = useState<any[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [joining,     setJoining]     = useState<string | null>(null);
  const [joined,      setJoined]      = useState<Set<string>>(new Set());
  const [filterTier,  setFilterTier]  = useState(userTier || "all");
  const [searchQuery,  setSearchQuery]  = useState("");

  useEffect(() => {
    async function load() {
      let q = supabase
  .from("sub_communities")
  .select("*")
  .eq("is_active", true)
  .order("member_count", { ascending: false });

      if (filterTier !== "all") q = q.eq("tier", filterTier);
      if (searchQuery.trim()) q = q.or(`name.ilike.%${searchQuery.trim()}%,community_code.ilike.%${searchQuery.trim()}%`);

      const { data } = await q.limit(20);
      if (data) setCommunities(data);
      setLoading(false);
    }
    load();
  }, [filterTier, searchQuery]);

  async function joinCommunity(communityId: string, tier: string, communityCode: string) {
    if (!currentUser) return;
    setJoining(communityId);

    // Check if user already has a community
    const { data: profile } = await supabase
      .from("profiles")
      .select("community_id, tier, is_verified")
      .eq("id", currentUser.id)
      .single();

    if (!profile?.is_verified) {
      alert("You need to verify your identity before joining a community.");
      setJoining(null);
      return;
    }
    if (profile?.community_id) {
      alert("You are already in a community. You can only be in one community at a time.");
      setJoining(null);
      return;
    }
    if (profile?.tier !== tier) {
      alert(`This is a ${tier} tier community. Your account is on the ${profile.tier} tier. Please join a ${profile.tier} tier community.`);
      setJoining(null);
      return;
    }

    const res = await fetch("/api/community/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: currentUser.id, code: communityCode }),
    });

    if (res.ok) {
      setJoined(prev => new Set([...prev, communityId]));
      await supabase.from("notifications").insert({
        user_id: currentUser.id,
        title:   "Welcome to your community! 🎉",
        message: `You've been placed in a ${tier} tier community. Your contribution schedule has been generated. Check the Birthdays page to see upcoming birthdays.`,
        type:    "success",
      });
    } else {
      const body = await res.json().catch(() => ({}));
      alert(body?.error || "Failed to join community. Please try again.");
    }

    setJoining(null);
  }

  const TIER_COLORS: Record<string, string> = {
    starter:"#1A8FBF", standard:"#D4A820", premium:"#8B5CF6", elite:"#EF4444",
  };

  return (
    <div>
      {/* Community search */}
      <div style={{ position:"relative", marginBottom:14 }}>
        <Search size={15} color="var(--icon-muted)" style={{ position:"absolute", left:13, top:"50%", transform:"translateY(-50%)", pointerEvents:"none" }} />
        <input
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search by name or community code…"
          style={{
            width:"100%", boxSizing:"border-box",
            paddingLeft:38, paddingRight:14, paddingTop:10, paddingBottom:10,
            borderRadius:12, border:"1px solid var(--border-input)",
            background:"var(--bg-input)", color:"var(--text-primary)", fontSize:13,
            outline:"none", fontFamily:"DM Sans, sans-serif",
          }}
        />
      </div>

      {/* Tier filter */}
      <div style={{ display:"flex", gap:6, marginBottom:20, flexWrap:"wrap" }}>
        {["all","starter","standard","premium","elite"].map(t => (
          <button key={t} onClick={() => setFilterTier(t)} style={{
            padding:"6px 14px", borderRadius:99, border:"none", cursor:"pointer",
            fontSize:11, fontWeight:700, textTransform:"capitalize", transition:"all 0.2s",
            background: filterTier === t ? `${TIER_COLORS[t] || "rgba(212,168,32"}18` : "var(--bg-card)",
            color: filterTier === t ? (TIER_COLORS[t] || "#F0C93A") : "var(--text-label)",
            outline: filterTier === t ? `1px solid ${(TIER_COLORS[t] || "#D4A820")+"44"}` : "1px solid var(--border-subtle)",
          }}>
            {t === "all" ? "All tiers" : t}
            {t === userTier && " (your tier)"}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ textAlign:"center", padding:"40px", color:"var(--text-muted)" }}>
          Loading communities…
        </div>
      ) : communities.length === 0 ? (
        <div style={{ textAlign:"center", padding:"60px 20px" }}>
          <Users size={40} color="var(--icon-faint)" strokeWidth={1} style={{ marginBottom:12 }} />
          <div style={{ fontSize:16, color:"var(--text-muted)", marginBottom:6 }}>No open communities found</div>
          <div style={{ fontSize:13, color:"var(--text-muted)", lineHeight:1.7 }}>
            A new community will be created automatically when you complete identity verification.
          </div>
        </div>
      ) : (
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(280px, 1fr))", gap:14 }}>
          {communities.map(c => {
            const tierColor  = TIER_COLORS[c.tier] || "#D4A820";
            const spotsLeft  = (c.max_members || 30) - (c.member_count || 0);
            const isUserTier = c.tier === userTier;
            const hasJoined  = joined.has(c.id);

            return (
              <div key={c.id} style={{
                background: isUserTier ? `${tierColor}08` : "var(--bg-card)",
                border: `1px solid ${isUserTier ? tierColor+"33" : "var(--border-subtle)"}`,
                borderRadius:16, padding:"20px", position:"relative",
              }}>
                {isUserTier && (
                  <div style={{ position:"absolute", top:-9, left:16, padding:"2px 12px", borderRadius:99, background:`linear-gradient(135deg,${tierColor},${tierColor}CC)`, fontSize:9, fontWeight:800, color:"#050D18", textTransform:"uppercase", letterSpacing:"0.1em" }}>
                    Matches your tier
                  </div>
                )}

                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
                  <div>
                    <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:16, color:"var(--text-primary)", marginBottom:3, textTransform:"capitalize" }}>{c.name}</div>
                    <span style={{ fontSize:11, fontWeight:700, padding:"2px 9px", borderRadius:99, background:`${tierColor}18`, color:tierColor, border:`1px solid ${tierColor}33`, textTransform:"capitalize" }}>
                      {c.tier} Tier
                    </span>
                  </div>
                  <div style={{ textAlign:"right" }}>
                    <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:22, color:spotsLeft <= 5 ? "#F97316" : "#22C55E" }}>
                      {spotsLeft}
                    </div>
                    <div style={{ fontSize:10, color:"var(--text-muted)", textTransform:"uppercase", letterSpacing:"0.05em" }}>spots left</div>
                  </div>
                </div>

                {/* Progress bar */}
                <div style={{ marginBottom:14 }}>
                  <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, color:"var(--text-label)", marginBottom:5 }}>
                    <span>{c.member_count || 0} members</span>
                    <span>{c.max_members || 30} max</span>
                  </div>
                  <div style={{ height:5, background:"var(--border-subtle)", borderRadius:99, overflow:"hidden" }}>
                    <div style={{ height:"100%", width:`${((c.member_count || 0) / (c.max_members || 30)) * 100}%`, background:`linear-gradient(90deg,${tierColor}88,${tierColor})`, borderRadius:99 }} />
                  </div>
                </div>

                {[
                  { label:"Contribution per birthday", val: { starter:"₦1,000–₦4,999", standard:"₦5,000–₦9,999", premium:"₦10,000–₦24,999", elite:"₦25,000+" }[c.tier as string] || "—" },
                  { label:"Reserve fund",              val:"4% withheld" },
                  { label:"Community health",          val: c.reserve_balance > 0 ? "Healthy ✓" : "New community" },
                ].map(r => (
                  <div key={r.label} style={{ display:"flex", justifyContent:"space-between", fontSize:12, padding:"6px 0", borderBottom:"1px solid var(--border-subtle)" }}>
                    <span style={{ color:"var(--text-label)" }}>{r.label}</span>
                    <span style={{ color:"var(--text-primary)", fontWeight:600 }}>{r.val}</span>
                  </div>
                ))}

                <button
                  onClick={() => joinCommunity(c.id, c.tier, c.community_code)}
                  disabled={!!joining || hasJoined || spotsLeft === 0}
                  style={{
                    marginTop:14, width:"100%", padding:"10px", borderRadius:10, border:"none",
                    background: hasJoined ? "rgba(34,197,94,0.12)" : spotsLeft === 0 ? "var(--bg-card)" : isUserTier ? `linear-gradient(135deg,${tierColor},${tierColor}CC)` : "var(--bg-card-hover)",
                    color: hasJoined ? "#22C55E" : spotsLeft === 0 ? "var(--text-disabled)" : isUserTier ? "#050D18" : "var(--text-secondary)",
                    fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:13,
                    cursor: hasJoined || spotsLeft === 0 ? "default" : "pointer",
                    display:"flex", alignItems:"center", justifyContent:"center", gap:6,
                  }}
                >
                  {joining === c.id ? <><Spinner size={14} color={isUserTier ? "#050D18" : "#D4A820"} /> Joining…</> :
                   hasJoined ? <><CheckCircle size={14} strokeWidth={2.5} /> Joined!</> :
                   spotsLeft === 0 ? "Community full" :
                   <><Users size={14} strokeWidth={2.5} /> Join this community</>}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  const supabase      = createClient();
  const [query,       setQuery]       = useState("");
  const [results,     setResults]     = useState<UserResult[]>([]);
  const [suggested,   setSuggested]   = useState<UserResult[]>([]);
  const [loading,     setLoading]     = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id: string } | null>(null);
  const [filterTier,  setFilterTier]  = useState("all");
  const [filterRole,  setFilterRole]  = useState("all");
  const [searched,    setSearched]    = useState(false);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const [activeSection, setActiveSection] = useState<"people" | "communities">("people");
  
  
const [userTier, setUserTier] = useState<string>("starter");
  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUser({ id: user.id });
      if (user) {
  const { data: profile } = await supabase
    .from("profiles")
    .select("tier")
    .eq("id", user.id)
    .single();

  if (profile?.tier) {
    setUserTier(profile.tier);
  }
}
      // Load suggested users (most active, not yourself)
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, username, role, tier, cely_balance, account_health, engagement_score, is_verified, bio, date_of_birth, followers_count, following_count")
        .neq("id", user?.id || "")
        .order("engagement_score", { ascending: false })
        .limit(12);

      if (data) setSuggested(data as UserResult[]);
    }
    load();
  }, []);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!query.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }

    debounceRef.current = setTimeout(() => {
      performSearch(query.trim());
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, filterTier, filterRole]);

  async function performSearch(q: string) {
    if (q.length < 2) { setResults([]); setSearched(false); return; }
    setLoading(true);
    setSearched(true);

    try {
      const res = await fetch(`/api/search/people?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const { results: apiResults } = await res.json();
        let filtered = (apiResults || []) as UserResult[];
        if (filterTier !== "all") filtered = filtered.filter(u => u.tier === filterTier);
        if (filterRole !== "all") filtered = filtered.filter(u => u.role === filterRole);
        setResults(filtered);
      } else {
        // Fallback: search profiles directly
        const { data } = await supabase
          .from("profiles")
          .select("id, full_name, username, role, tier, cely_balance, account_health, engagement_score, is_verified, bio, date_of_birth, followers_count, following_count")
          .neq("id", currentUser?.id || "")
          .or(`username.ilike.%${q}%,full_name.ilike.%${q}%`)
          .limit(30);
        if (data) setResults(data as UserResult[]);
      }
    } catch {
      setResults([]);
    }

    setLoading(false);
  }

  function handleFollowChange(userId: string, nowFollowing: boolean) {
    // Update follower counts in local state
    const update = (list: UserResult[]) =>
      list.map(u => u.id === userId
        ? { ...u, followers_count: nowFollowing ? (u.followers_count || 0) + 1 : Math.max((u.followers_count || 1) - 1, 0) }
        : u
      );
    setResults(update);
    setSuggested(update);
  }

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const displayList = query.trim() ? results : suggested;

  return (
    <div style={{ color: "var(--text-primary)" }}>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(22px,4vw,32px)", color: "var(--text-primary)", marginBottom: 6 }}>
          <span style={goldText}>Find</span> People
        </h1>
        <p style={{ color: "var(--text-label)", fontSize: 14 }}>
          Search for community members by name, username, or email address.
        </p>
      </div>
      {/* Section tabs */}
<div style={{ display: "flex", gap: 4, marginBottom: 20, background: "var(--bg-secondary)", padding: 4, borderRadius: 12, width: "fit-content" }}>
  {([
    { id: "people",      label: "Find People",       icon: Users     },
    { id: "communities", label: "Find Communities",  icon: Building2 },
  ] as { id: string; label: string; icon: React.ElementType }[]).map(t => (
    <button
      key={t.id}
      onClick={() => setActiveSection(t.id as "people" | "communities")}
      style={{
        display: "flex", alignItems: "center", gap: 6,
        padding: "8px 18px", borderRadius: 9, border: "none", cursor: "pointer",
        fontFamily: "DM Sans, sans-serif", fontSize: 13, fontWeight: 600,
        background: activeSection === t.id ? "rgba(212,168,32,0.12)" : "transparent",
        color:      activeSection === t.id ? "#F0C93A" : "var(--text-label)",
        outline:    activeSection === t.id ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
        transition: "all 0.2s",
      }}
    >
      <t.icon size={14} strokeWidth={2} />
      {t.label}
    </button>
  ))}
</div>

      {/* Search bar */}
      <div style={{
        background: "var(--bg-card)", border: "1px solid var(--border-subtle)",
        borderRadius: 16, padding: "20px", marginBottom: 20,
      }}>
        <div style={{ position: "relative", marginBottom: 16 }}>
          <Search size={18} color="var(--icon-muted)" style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
          <input
            style={{
              width: "100%", padding: "14px 16px 14px 46px",
              background: "var(--bg-input)", border: "1px solid var(--border-input)",
              borderRadius: 12, fontSize: 16, color: "var(--text-primary)", outline: "none",
              fontFamily: "DM Sans, sans-serif", transition: "border-color 0.2s",
            }}
            placeholder="Search by name, @username, or email address…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus
            onFocus={e => e.target.style.borderColor = "#D4A820"}
            onBlur={e => e.target.style.borderColor = "var(--border-input)"}
          />
          {loading && (
            <div style={{ position: "absolute", right: 16, top: "50%", transform: "translateY(-50%)" }}>
              <Spinner size={18} />
            </div>
          )}
        </div>

        {/* Filters */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, color: "var(--text-muted)", alignSelf: "center", marginRight: 4, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>Tier</span>
            {["all","starter","standard","premium","elite"].map(t => (
              <button key={t} onClick={() => setFilterTier(t)} style={{
                padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer",
                fontSize: 11, fontWeight: 700, textTransform: "capitalize", transition: "all 0.2s",
                background: filterTier === t ? "rgba(212,168,32,0.12)" : "var(--bg-card)",
                color: filterTier === t ? "#F0C93A" : "var(--text-label)",
                outline: filterTier === t ? "1px solid rgba(212,168,32,0.25)" : "1px solid var(--border-subtle)",
              }}>
                {t === "all" ? "All" : t}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, color: "var(--text-muted)", alignSelf: "center", marginRight: 4, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>Role</span>
            {["all","newcomer","contributor","reliable","champion","odogwu"].map(r => (
              <button key={r} onClick={() => setFilterRole(r)} style={{
                padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer",
                fontSize: 11, fontWeight: 700, textTransform: "capitalize", transition: "all 0.2s",
                background: filterRole === r ? `${ROLE_COLORS[r] || "rgba(212,168,32"}18` : "var(--bg-card)",
                color: filterRole === r ? (ROLE_COLORS[r] || "#F0C93A") : "var(--text-label)",
                outline: filterRole === r ? `1px solid ${(ROLE_COLORS[r] || "#D4A820") + "44"}` : "1px solid var(--border-subtle)",
              }}>
                {r === "all" ? "All" : r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Section label */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
          {query.trim()
            ? searched
              ? `${results.length} result${results.length !== 1 ? "s" : ""} for "${query}"`
              : "Searching…"
            : "Suggested — Most Active Members"}
        </div>
        {!query.trim() && (
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            {suggested.length} members shown
          </div>
        )}
      </div>

      {/* Results */}
{activeSection === "communities" ? (
  <CommunityDiscovery
    currentUser={currentUser}
    userTier={userTier}
  />
) : searched && !loading && results.length === 0 && query.trim() ? (
  <div style={{
    textAlign: "center",
    padding: "60px 20px",
    background: "var(--bg-secondary)",
    border: "1px solid var(--border-subtle)",
    borderRadius: 16
  }}>
    <Search
      size={40}
      color="var(--icon-faint)"
      strokeWidth={1}
      style={{ marginBottom: 12 }}
    />

    <div style={{
      fontFamily: "Syne, sans-serif",
      fontWeight: 800,
      fontSize: 18,
      color: "var(--text-primary)",
      marginBottom: 8
    }}>
      No users found
    </div>

    <div style={{
      fontSize: 14,
      color: "var(--text-label)",
      lineHeight: 1.7,
      maxWidth: 360,
      margin: "0 auto"
    }}>
      No members match <strong>"{query}"</strong>.
    </div>
  </div>
) : (
  <div style={{
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
    gap: 14
  }}>
    {displayList.map(user => (
      <UserCard
        key={user.id}
        user={user}
        currentUserId={currentUser?.id || ""}
        onFollowChange={handleFollowChange}
      />
    ))}
  </div>
)}

      {!query.trim() && suggested.length === 0 && (
        <div style={{ textAlign: "center", padding: "60px 20px" }}>
          <Users size={40} color="var(--icon-faint)" strokeWidth={1} style={{ marginBottom: 12 }} />
          <div style={{ fontSize: 16, color: "var(--text-muted)" }}>
            No other members yet. Invite your friends to join the testnet.
          </div>
        </div>
      )}

    </div>
  );
}