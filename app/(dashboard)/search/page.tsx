"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Search, UserPlus, UserCheck, MessageSquare,
  Shield, Star, Gem, Crown, Cake, Users,
  CheckCircle, TrendingUp,
} from "lucide-react";
import Link from "next/link";

type UserResult = {
  id: string;
  full_name: string;
  username?: string;
  email: string;
  role: string;
  tier: string;
  cely_balance: number;
  account_health_score: number;
  engagement_score: number;
  is_verified: boolean;
  bio?: string;
  date_of_birth?: string;
  followers_count: number;
  following_count: number;
};

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", legend: "#8B5CF6",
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
      background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
      borderRadius: 16, padding: "20px", transition: "all 0.2s",
    }}
      onMouseOver={e => e.currentTarget.style.borderColor = "rgba(212,168,32,0.2)"}
      onMouseOut={e => e.currentTarget.style.borderColor = "rgba(255,255,255,0.07)"}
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
            <div style={{ position: "absolute", bottom: -1, right: -1, width: 18, height: 18, borderRadius: "50%", background: "#D4A820", border: "2px solid #050D18", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#050D18", fontWeight: 800 }}>✓</div>
          )}
        </div>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
            <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: "white" }}>
              {user.full_name}
            </span>
            {user.is_verified && (
              <CheckCircle size={13} color="#D4A820" strokeWidth={2.5} />
            )}
          </div>

          {user.username && (
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)", marginBottom: 6 }}>@{user.username}</div>
          )}

          {/* Badges */}
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: `${roleColor}18`, color: roleColor, border: `1px solid ${roleColor}33`, textTransform: "capitalize" }}>
              {user.role}
            </span>
            <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: `${tierColor}18`, color: tierColor, border: `1px solid ${tierColor}33`, textTransform: "capitalize" }}>
              {user.tier}
            </span>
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
              background: following ? "rgba(255,255,255,0.07)" : "linear-gradient(135deg,#D4A820,#F0C93A)",
              color: following ? "rgba(255,255,255,0.6)" : "#050D18",
              outline: following ? "1px solid rgba(255,255,255,0.12)" : "none",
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
        <p style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", lineHeight: 1.6, marginBottom: 14, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const }}>
          {user.bio}
        </p>
      )}

      {/* Stats row */}
      <div style={{ display: "flex", gap: 16, marginBottom: 14 }}>
        {[
          { label: "Followers", val: (user.followers_count || 0).toLocaleString() },
          { label: "Following",  val: (user.following_count || 0).toLocaleString() },
          { label: "$CELY",      val: (user.cely_balance || 0).toLocaleString(), color: "#F0C93A" },
          { label: "Health",     val: `${user.account_health_score || 0}`, color: "#22C55E" },
        ].map(s => (
          <div key={s.label}>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: s.color || "white" }}>{s.val}</div>
            <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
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
            background: "rgba(255,255,255,0.04)", outline: "1px solid rgba(255,255,255,0.08)",
            color: "rgba(255,255,255,0.6)", fontSize: 13, fontWeight: 600, transition: "all 0.2s",
          }}
          onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.08)"}
          onMouseOut={e => e.currentTarget.style.background = "rgba(255,255,255,0.04)"}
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

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUser({ id: user.id });

      // Load suggested users (most active, not yourself)
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, username, role, tier, cely_balance, account_health_score, engagement_score, is_verified, bio, date_of_birth, followers_count, following_count")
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
    setLoading(true);
    setSearched(true);

    const isEmail = q.includes("@") && q.includes(".");

    let profileQuery = supabase
      .from("user_search")
      .select("id, full_name, username, role, tier, cely_balance, account_health_score, engagement_score, is_verified, bio, date_of_birth, followers_count, following_count, email")
      .neq("id", currentUser?.id || "")
      .limit(20);

    if (isEmail) {
      // Search by email
      profileQuery = profileQuery.ilike("email", `%${q}%`);
    } else {
      // Search by name or username
      profileQuery = profileQuery.or(
        `username.ilike.%${q}%,full_name.ilike.%${q}%`
      );
    }

    if (filterTier !== "all") profileQuery = profileQuery.eq("tier", filterTier);
    if (filterRole !== "all") profileQuery = profileQuery.eq("role", filterRole);

    const { data, error } = await profileQuery;

    if (error) {
      console.error("Search error:", error);
      // Fallback: search profiles table directly (without email)
      const { data: fallback } = await supabase
        .from("profiles")
        .select("id, full_name, username, role, tier, cely_balance, account_health_score, engagement_score, is_verified, bio, date_of_birth, followers_count, following_count")
        .neq("id", currentUser?.id || "")
        .or(`username.ilike.%${q}%,full_name.ilike.%${q}%`)
        .limit(20);
      if (fallback) setResults(fallback as UserResult[]);
    } else {
      setResults((data || []) as UserResult[]);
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
    <div style={{ color: "white" }}>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(22px,4vw,32px)", color: "white", marginBottom: 6 }}>
          <span style={goldText}>Find</span> People
        </h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
          Search for community members by name, username, or email address.
        </p>
      </div>

      {/* Search bar */}
      <div style={{
        background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: 16, padding: "20px", marginBottom: 20,
      }}>
        <div style={{ position: "relative", marginBottom: 16 }}>
          <Search size={18} color="rgba(255,255,255,0.3)" style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
          <input
            style={{
              width: "100%", padding: "14px 16px 14px 46px",
              background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: 12, fontSize: 16, color: "white", outline: "none",
              fontFamily: "DM Sans, sans-serif", transition: "border-color 0.2s",
            }}
            placeholder="Search by name, @username, or email address…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus
            onFocus={e => e.target.style.borderColor = "#D4A820"}
            onBlur={e => e.target.style.borderColor = "rgba(255,255,255,0.1)"}
          />
          {loading && (
            <div style={{ position: "absolute", right: 16, top: "50%", transform: "translateY(-50%)", width: 18, height: 18, borderRadius: "50%", border: "2px solid rgba(212,168,32,0.3)", borderTopColor: "#D4A820", animation: "spin 0.8s linear infinite" }} />
          )}
        </div>

        {/* Filters */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", alignSelf: "center", marginRight: 4, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>Tier</span>
            {["all","starter","standard","premium","elite"].map(t => (
              <button key={t} onClick={() => setFilterTier(t)} style={{
                padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer",
                fontSize: 11, fontWeight: 700, textTransform: "capitalize", transition: "all 0.2s",
                background: filterTier === t ? "rgba(212,168,32,0.12)" : "rgba(255,255,255,0.04)",
                color: filterTier === t ? "#F0C93A" : "rgba(255,255,255,0.4)",
                outline: filterTier === t ? "1px solid rgba(212,168,32,0.25)" : "1px solid rgba(255,255,255,0.07)",
              }}>
                {t === "all" ? "All" : t}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", alignSelf: "center", marginRight: 4, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>Role</span>
            {["all","newcomer","contributor","reliable","champion","legend"].map(r => (
              <button key={r} onClick={() => setFilterRole(r)} style={{
                padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer",
                fontSize: 11, fontWeight: 700, textTransform: "capitalize", transition: "all 0.2s",
                background: filterRole === r ? `${ROLE_COLORS[r] || "rgba(212,168,32"}18` : "rgba(255,255,255,0.04)",
                color: filterRole === r ? (ROLE_COLORS[r] || "#F0C93A") : "rgba(255,255,255,0.4)",
                outline: filterRole === r ? `1px solid ${(ROLE_COLORS[r] || "#D4A820") + "44"}` : "1px solid rgba(255,255,255,0.07)",
              }}>
                {r === "all" ? "All" : r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Section label */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
          {query.trim()
            ? searched
              ? `${results.length} result${results.length !== 1 ? "s" : ""} for "${query}"`
              : "Searching…"
            : "Suggested — Most Active Members"}
        </div>
        {!query.trim() && (
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.3)" }}>
            {suggested.length} members shown
          </div>
        )}
      </div>

      {/* Results */}
      {searched && !loading && results.length === 0 && query.trim() ? (
        <div style={{ textAlign: "center", padding: "60px 20px", background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 16 }}>
          <Search size={40} color="rgba(255,255,255,0.1)" strokeWidth={1} style={{ marginBottom: 12 }} />
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white", marginBottom: 8 }}>
            No users found
          </div>
          <div style={{ fontSize: 14, color: "rgba(255,255,255,0.4)", lineHeight: 1.7, maxWidth: 360, margin: "0 auto" }}>
            No members match <strong>"{query}"</strong>. Try a different name, username, or email address.
          </div>
          <div style={{ marginTop: 16, fontSize: 13, color: "rgba(255,255,255,0.3)", lineHeight: 1.7 }}>
            If you're looking for someone who hasn't joined yet, invite them via your referral link.
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 14 }}>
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
          <Users size={40} color="rgba(255,255,255,0.1)" strokeWidth={1} style={{ marginBottom: 12 }} />
          <div style={{ fontSize: 16, color: "rgba(255,255,255,0.3)" }}>
            No other members yet. Invite your friends to join the testnet.
          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}