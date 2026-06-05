"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeft, MessageCircle, UserCheck, Cake,
  Coins, Activity, Heart, Gift,
} from "lucide-react";

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", legend: "#8B5CF6",
};
const ROLE_ICONS: Record<string, string> = {
  newcomer: "🏷️", contributor: "⚡", reliable: "🛡️", champion: "🏆", legend: "👑",
};
const ROLE_MULT: Record<string, string> = {
  newcomer: "×1.00", contributor: "×1.05",
  reliable: "×1.10", champion: "×1.20", legend: "×1.40",
};
const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const TIER_EMOJIS: Record<string, string> = {
  starter: "🌱", standard: "⭐", premium: "💎", elite: "👑",
};

const DEMO_USERS: Record<string, any> = {
  "demo-1": { id: "demo-1", full_name: "Kingsley Eze", username: "kingsley_e", role: "champion", tier: "elite", cely_balance: 42800, account_health_score: 94, engagement_score: 87, is_verified: true, bio: "Crypto investor and community builder. Web3 since 2019. 👑", date_of_birth: "1993-11-14", followers_count: 312, following_count: 89 },
  "demo-2": { id: "demo-2", full_name: "Emeka Nwosu", username: "emeka_n", role: "reliable", tier: "premium", cely_balance: 28400, account_health_score: 88, engagement_score: 72, is_verified: true, bio: "Software engineer at a Lagos fintech. Dad. Lover of fried plantain 🌍", date_of_birth: "1990-06-22", followers_count: 204, following_count: 61 },
  "demo-3": { id: "demo-3", full_name: "Adaeze Okonkwo", username: "adaeze_o", role: "contributor", tier: "standard", cely_balance: 15600, account_health_score: 81, engagement_score: 55, is_verified: true, bio: "HR professional. Abuja. Told my whole office about Celeray 😂", date_of_birth: "1996-03-08", followers_count: 176, following_count: 143 },
  "demo-4": { id: "demo-4", full_name: "Fatima Bello", username: "fatima_b", role: "newcomer", tier: "starter", cely_balance: 5200, account_health_score: 72, engagement_score: 22, is_verified: false, bio: "Student at UniAbuja. Starting small but building up 🌱", date_of_birth: "2001-09-30", followers_count: 43, following_count: 112 },
  "demo-5": { id: "demo-5", full_name: "Tolu Adeyemi", username: "tolu_a", role: "newcomer", tier: "standard", cely_balance: 7100, account_health_score: 78, engagement_score: 35, is_verified: true, bio: "Full-stack dev. Lagos. I audit tokenomics for fun 🚀", date_of_birth: "1995-07-04", followers_count: 98, following_count: 77 },
};

function daysUntil(dob?: string): number | null {
  if (!dob) return null;
  const today = new Date();
  const b = new Date(dob);
  const next = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

export default function UserProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const router     = useRouter();
  const supabase   = createClient();

  const [user,      setUser]      = useState<any | null>(null);
  const [me,        setMe]        = useState<any | null>(null);
  const [following, setFollowing] = useState(false);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (authUser) {
        const { data: myProf } = await supabase.from("profiles").select("id,role").eq("id", authUser.id).single();
        if (myProf) setMe(myProf);
      }

      if (userId.startsWith("demo-")) {
        setUser(DEMO_USERS[userId] || null);
        setLoading(false);
        return;
      }

      const { data: prof } = await supabase.from("profiles").select("*").eq("id", userId).single();
      if (prof) {
        setUser(prof);
        if (authUser) {
          const { data: f } = await supabase.from("follows").select("id")
            .eq("follower_id", authUser.id).eq("following_id", userId).maybeSingle();
          setFollowing(!!f);
        }
      }
      setLoading(false);
    }
    load();
  }, [userId]);

  async function toggleFollow() {
    if (!me || userId.startsWith("demo-")) { setFollowing(f => !f); return; }
    if (following) {
      await supabase.from("follows").delete().eq("follower_id", me.id).eq("following_id", userId);
    } else {
      await supabase.from("follows").insert({ follower_id: me.id, following_id: userId });
    }
    setFollowing(f => !f);
  }

  if (loading) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400, flexDirection: "column", gap: 14 }}>
      <div style={{ width: 48, height: 48, borderRadius: "50%", background: "rgba(212,168,32,0.12)", border: "2px solid rgba(212,168,32,0.2)" }} />
      <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 13 }}>Loading profile…</div>
    </div>
  );

  if (!user) return (
    <div style={{ textAlign: "center", padding: "80px 20px", color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
      User not found.
    </div>
  );

  const roleColor = ROLE_COLORS[user.role] || "#888";
  const tierColor = TIER_COLORS[user.tier] || "#D4A820";
  const days = daysUntil(user.date_of_birth);
  const isOwn = me?.id === userId;

  return (
    <div style={{ color: "white", maxWidth: 580, margin: "0 auto" }}>
      <style>{`@keyframes fadein { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }`}</style>

      {/* Back */}
      <button
        onClick={() => router.back()}
        style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: "rgba(255,255,255,0.4)", cursor: "pointer", fontSize: 13, fontWeight: 600, marginBottom: 20, padding: 0 }}
      >
        <ArrowLeft size={15} strokeWidth={2} /> Back
      </button>

      <div style={{ animation: "fadein 0.3s ease" }}>

        {/* Banner + avatar */}
        <div style={{ height: 110, borderRadius: "16px 16px 0 0", background: `linear-gradient(135deg, ${roleColor}33, ${tierColor}22, #050D18)`, position: "relative" }} />

        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderTop: "none", borderRadius: "0 0 16px 16px", padding: "0 24px 28px" }}>
          {/* Avatar row */}
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: -52, marginBottom: 18 }}>
            <div style={{ position: "relative" }}>
              <div style={{ width: 96, height: 96, borderRadius: "50%", background: `linear-gradient(135deg, ${roleColor}, ${roleColor}66)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 38, color: "white", border: "4px solid #050D18", boxShadow: `0 0 28px ${roleColor}33` }}>
                {user.full_name?.[0]?.toUpperCase()}
              </div>
              {user.is_verified && (
                <div style={{ position: "absolute", bottom: 4, right: 4, width: 24, height: 24, borderRadius: "50%", background: "#D4A820", border: "2px solid #050D18", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "#050D18", fontWeight: 800 }}>✓</div>
              )}
            </div>

            {!isOwn && (
              <div style={{ display: "flex", gap: 8, paddingBottom: 8 }}>
                <button
                  onClick={() => router.push(`/dashboard/chat?user=${userId}`)}
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 18px", borderRadius: 10, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 13 }}
                >
                  <MessageCircle size={14} strokeWidth={2} /> Message
                </button>
                <button
                  onClick={toggleFollow}
                  style={{ padding: "9px 16px", borderRadius: 10, border: "none", cursor: "pointer", background: following ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.1)", color: following ? "rgba(255,255,255,0.55)" : "white", outline: "1px solid rgba(255,255,255,0.12)", fontFamily: "DM Sans, sans-serif", fontWeight: 600, fontSize: 13, transition: "all 0.2s" }}
                >
                  {following ? "Following" : "Follow"}
                </button>
              </div>
            )}
          </div>

          {/* Name */}
          <h1 style={{ fontFamily: "DM Sans, sans-serif", fontWeight: 800, fontSize: 22, color: "white", margin: "0 0 3px" }}>
            {user.full_name}
            {user.is_verified && <span style={{ marginLeft: 8, fontSize: 13, color: "#F0C93A" }}>✓</span>}
          </h1>
          {user.username && <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)", marginBottom: 14 }}>@{user.username}</div>}

          {/* Badges */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
            <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 12px", borderRadius: 99, background: `${roleColor}18`, color: roleColor, border: `1px solid ${roleColor}44`, textTransform: "capitalize" }}>
              {ROLE_ICONS[user.role]} {user.role}
            </span>
            <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 12px", borderRadius: 99, background: `${tierColor}18`, color: tierColor, border: `1px solid ${tierColor}44`, textTransform: "capitalize" }}>
              {TIER_EMOJIS[user.tier]} {user.tier}
            </span>
            {user.is_verified && (
              <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 12px", borderRadius: 99, background: "rgba(212,168,32,0.1)", color: "#F0C93A", border: "1px solid rgba(212,168,32,0.2)" }}>
                ⭐ Early Adopter · 1.5×
              </span>
            )}
          </div>

          {/* Bio */}
          {user.bio && (
            <p style={{ fontSize: 14, color: "rgba(255,255,255,0.6)", lineHeight: 1.75, marginBottom: 18 }}>{user.bio}</p>
          )}

          {/* Followers */}
          <div style={{ display: "flex", gap: 28, marginBottom: 20 }}>
            <div>
              <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white" }}>{(user.followers_count || 0).toLocaleString()}</span>
              <span style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", marginLeft: 6 }}>Followers</span>
            </div>
            <div>
              <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white" }}>{(user.following_count || 0).toLocaleString()}</span>
              <span style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", marginLeft: 6 }}>Following</span>
            </div>
          </div>

          <div style={{ height: 1, background: "rgba(255,255,255,0.06)", marginBottom: 20 }} />

          {/* Birthday */}
          {days !== null && (
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", background: days <= 30 ? "rgba(212,168,32,0.08)" : "rgba(255,255,255,0.03)", border: `1px solid ${days <= 30 ? "rgba(212,168,32,0.2)" : "rgba(255,255,255,0.06)"}`, borderRadius: 12, marginBottom: 20 }}>
              <Cake size={20} color={days <= 30 ? "#F0C93A" : "rgba(255,255,255,0.4)"} strokeWidth={1.8} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: days === 0 ? "#F0C93A" : "white" }}>
                  {days === 0 ? "Birthday is TODAY! 🎉" : `Birthday in ${days} day${days === 1 ? "" : "s"}`}
                </div>
                {user.date_of_birth && (
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>
                    {new Date(user.date_of_birth).toLocaleDateString("en-NG", { day: "numeric", month: "long" })}
                  </div>
                )}
              </div>
              {!isOwn && (
                <button
                  onClick={() => router.push(`/dashboard/contribute?recipient=${userId}`)}
                  style={{ padding: "6px 14px", borderRadius: 8, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 12 }}
                >
                  <Gift size={12} style={{ display: "inline", marginRight: 4 }} strokeWidth={2.5} />
                  Contribute
                </button>
              )}
            </div>
          )}

          {/* Stats 2×2 */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
            {[
              { label: "Multiplier",  val: ROLE_MULT[user.role] || "×1.00",                           color: roleColor,  Icon: UserCheck  },
              { label: "$CELY",       val: (user.cely_balance || 0).toLocaleString(),                  color: "#F0C93A",  Icon: Coins      },
              { label: "Acct Health", val: `${user.account_health_score || 0}/100`,                    color: "#22C55E",  Icon: Heart      },
              { label: "Engagement",  val: `${user.engagement_score || 0}/100`,                        color: "#1A8FBF",  Icon: Activity   },
            ].map(({ label, val, color, Icon }) => (
              <div key={label} style={{ padding: "14px 16px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 7 }}>
                  <Icon size={13} color={color} strokeWidth={2} />
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</span>
                </div>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color }}>{val}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
