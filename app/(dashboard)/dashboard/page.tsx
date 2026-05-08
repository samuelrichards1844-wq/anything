"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  Cake, Wallet, Coins, TrendingUp, Gift,
  ArrowRight, Bell, CheckCircle, Users,
  Heart, ChevronRight, Zap, Calendar,
} from "lucide-react";

type Profile = {
  id: string;
  full_name: string;
  tier: string;
  role: string;
  cely_balance: number;
  wallet_balance: number;
  account_health_score: number;
  engagement_score: number;
  date_of_birth: string;
  is_verified: boolean;
  community_id?: string;
  quarterly_spend?: number;
  quarterly_min_met?: boolean;
  total_contributed?: number;
  total_received?: number;
};

type Transaction = {
  id: string;
  type: string;
  amount: number;
  cely_amount: number;
  description: string;
  created_at: string;
};

type ContributionProgress = {
  expected: number;
  received: number;
  progress_pct: number;
  community_size: number;
  remaining: number;
};

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", legend: "#8B5CF6",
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

function isBirthdayToday(dob?: string): boolean {
  if (!dob) return false;
  const today = new Date();
  const birth = new Date(dob);
  return today.getMonth() === birth.getMonth() &&
         today.getDate()  === birth.getDate();
}
function CommunityCodeDisplay({ communityId }: { communityId: string }) {
  const supabase = createClient();
  const [code,   setCode]   = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    supabase.from("sub_communities")
      .select("community_code, name")
      .eq("id", communityId)
      .single()
      .then(({ data }) => { if (data) setCode(data.community_code); });
  }, [communityId]);

  function copyCode() {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (!code) return null;

  return (
    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
      <div style={{ padding:"6px 14px", borderRadius:8, background:"rgba(255,255,255,0.06)", fontFamily:"monospace", fontSize:15, fontWeight:700, color:"#60C4E8", letterSpacing:"0.08em" }}>
        {code}
      </div>
      <button onClick={copyCode} style={{ padding:"6px 12px", borderRadius:8, border:"none", cursor:"pointer", background: copied ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.06)", color: copied ? "#22C55E" : "rgba(255,255,255,0.6)", fontSize:12, fontWeight:600, display:"flex", alignItems:"center", gap:4 }}>
        {copied ? <><CheckCircle size={12} /> Copied!</> : "Copy"}
      </button>
    </div>
  );
}

function daysUntilBirthday(dob?: string): number {
  if (!dob) return 365;
  const today = new Date();
  const birth = new Date(dob);
  const next  = new Date(today.getFullYear(), birth.getMonth(), birth.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function getQuarterlyMax(tier: string): number {
  return { starter:35000, standard:75000, premium:180000, elite:999999 }[tier] || 35000;
}
function getQuarterlyMin(tier: string): number {
  return { starter:12000, standard:40000, premium:80000, elite:180000 }[tier] || 12000;
}

export default function DashboardPage() {
  const supabase = createClient();
  const [profile,    setProfile]    = useState<Profile | null>(null);
  const [txns,       setTxns]       = useState<Transaction[]>([]);
  const [progress,   setProgress]   = useState<ContributionProgress | null>(null);
  const [upcomingContribs, setUpcomingContribs] = useState<any[]>([]);
  const [loading,    setLoading]    = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: prof } = await supabase
        .from("profiles").select("*").eq("id", user.id).single();
      if (prof) setProfile(prof as Profile);

      const { data: t } = await supabase
        .from("transactions").select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }).limit(5);
      if (t) setTxns(t as Transaction[]);

      // Get birthday contribution progress if it's their birthday
      if (prof && isBirthdayToday(prof.date_of_birth)) {
        const { data: prog } = await supabase
          .rpc("get_birthday_contribution_progress", { p_recipient_id: user.id });
        if (prog) setProgress(prog as ContributionProgress);
      }

      // Get upcoming contributions due in next 7 days
      const nextWeek = new Date();
      nextWeek.setDate(nextWeek.getDate() + 7);
      const { data: upcoming } = await supabase
        .from("scheduled_contributions")
        .select(`*, profiles!recipient_id(full_name, date_of_birth, tier)`)
        .eq("contributor_id", user.id)
        .eq("status", "pending")
        .lte("due_date", nextWeek.toISOString().split("T")[0])
        .order("due_date", { ascending: true });
      if (upcoming) setUpcomingContribs(upcoming);

      setLoading(false);
    }
    load();
  }, []);

  if (loading) return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"center", minHeight:400, flexDirection:"column", gap:16 }}>
      <Cake size={32} color="#D4A820" strokeWidth={1.5} />
      <div style={{ color:"rgba(255,255,255,0.4)", fontSize:14 }}>Loading your dashboard…</div>
    </div>
  );

  if (!profile) return null;

  const isBirthday = isBirthdayToday(profile.date_of_birth);
  const daysLeft   = daysUntilBirthday(profile.date_of_birth);
  const role       = profile.role || "newcomer";
  const tier       = profile.tier || "standard";
  const firstName  = profile.full_name?.split(" ")[0] || "there";
  const qSpend     = profile.quarterly_spend || 0;

  const goldText: React.CSSProperties = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    backgroundClip: "text",
  };

  const TX_ICONS: Record<string, React.ElementType> = {
    credit: Wallet, debit: ArrowRight, contribution: Cake,
    gift_sent: Gift, gift_received: Gift, cely_earned: Coins,
  };
  const TX_COLORS: Record<string, string> = {
    credit:"#22C55E", debit:"#EF4444", contribution:"#D4A820",
    gift_sent:"#8B5CF6", gift_received:"#22C55E", cely_earned:"#F0C93A",
  };

  return (
    <div style={{ color:"white" }}>

      {/* ── BIRTHDAY BANNER ── */}
      {isBirthday && (
        <div style={{
          background: "linear-gradient(135deg,#D4A820,#F0C93A)",
          borderRadius: 20, padding: "28px", marginBottom: 24,
          position: "relative", overflow: "hidden",
        }}>
          <div style={{ position:"absolute", top:-30, right:-30, width:180, height:180, borderRadius:"50%", background:"rgba(255,255,255,0.1)", pointerEvents:"none" }} />
          <div style={{ position:"absolute", bottom:-20, left:-10, width:120, height:120, borderRadius:"50%", background:"rgba(255,255,255,0.08)", pointerEvents:"none" }} />
          <div style={{ position:"relative", zIndex:1 }}>
            <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:12 }}>
              <Cake size={36} color="#050D18" strokeWidth={2} />
              <div>
                <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:26, color:"#050D18" }}>
                  Happy Birthday, {firstName}! 🎉
                </div>
                <div style={{ fontSize:14, color:"rgba(5,13,24,0.7)" }}>
                  Your community is celebrating you today
                </div>
              </div>
            </div>

            {progress && (
              <div style={{ background:"rgba(5,13,24,0.12)", borderRadius:14, padding:"16px 18px" }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
                  <span style={{ fontSize:13, fontWeight:700, color:"#050D18" }}>
                    Birthday payout pool
                  </span>
                  <span style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:18, color:"#050D18" }}>
                    ₦{fmt(progress.received)} / ₦{fmt(progress.expected)}
                  </span>
                </div>
                <div style={{ height:10, background:"rgba(5,13,24,0.15)", borderRadius:99, overflow:"hidden", marginBottom:8 }}>
                  <div style={{ height:"100%", borderRadius:99, background:"rgba(5,13,24,0.6)", width:`${Math.min(progress.progress_pct, 100)}%`, transition:"width 1s" }} />
                </div>
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, color:"rgba(5,13,24,0.7)" }}>
                  <span>{progress.progress_pct}% collected from {progress.community_size} members</span>
                  <span>₦{fmt(progress.remaining)} remaining</span>
                </div>
                <Link
                  href={`/dashboard/birthdays/${profile.id}`}
                  style={{
                    display:"inline-flex", alignItems:"center", gap:6, marginTop:12,
                    padding:"8px 16px", borderRadius:99, background:"rgba(5,13,24,0.15)",
                    color:"#050D18", textDecoration:"none", fontSize:13, fontWeight:700,
                  }}
                >
                  <Users size={14} strokeWidth={2.5} />
                  See who contributed
                  <ArrowRight size={13} strokeWidth={2.5} />
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── HEADER ── */}
      {!isBirthday && (
        <div style={{ marginBottom:28 }}>
          <h1 style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:"clamp(22px,4vw,34px)", color:"white", marginBottom:6 }}>
            Welcome back, <span style={goldText}>{firstName}</span> 👋
          </h1>
          <p style={{ color:"rgba(255,255,255,0.4)", fontSize:14 }}>Here's your Celeray overview.</p>
        </div>
      )}

      {/* ── VERIFICATION ALERT ── */}
      {!profile.is_verified && (
        <div style={{ marginBottom:20, padding:"14px 18px", background:"rgba(212,168,32,0.08)", border:"1px solid rgba(212,168,32,0.25)", borderRadius:12, display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:12 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <Zap size={18} color="#F0C93A" strokeWidth={2} />
            <div>
              <div style={{ fontSize:13, fontWeight:700, color:"#F0C93A" }}>Verify your identity — earn 800 $CELY</div>
              <div style={{ fontSize:12, color:"rgba(255,255,255,0.45)" }}>Required to join a community and receive birthday payouts.</div>
            </div>
          </div>
          <Link href="/dashboard/profile" style={{ padding:"8px 16px", borderRadius:8, background:"linear-gradient(135deg,#D4A820,#F0C93A)", color:"#050D18", fontSize:13, fontWeight:700, textDecoration:"none" }}>
            Verify now →
          </Link>
        </div>
      )}

      {/* ── NO COMMUNITY ALERT ── */}
      {profile.is_verified && !profile.community_id && (
        <div style={{ marginBottom:20, padding:"14px 18px", background:"rgba(26,143,191,0.08)", border:"1px solid rgba(26,143,191,0.25)", borderRadius:12, display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:12 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <Users size={18} color="#60C4E8" strokeWidth={2} />
            <div>
              <div style={{ fontSize:13, fontWeight:700, color:"#60C4E8" }}>You haven't joined a community yet</div>
              <div style={{ fontSize:12, color:"rgba(255,255,255,0.45)" }}>Join a community to start contributing and receiving birthday payouts.</div>
            </div>
          </div>
          <Link href="/dashboard/search?tab=communities" style={{ padding:"8px 16px", borderRadius:8, background:"rgba(26,143,191,0.2)", outline:"1px solid rgba(26,143,191,0.4)", color:"#60C4E8", fontSize:13, fontWeight:700, textDecoration:"none" }}>
            Find a community →
          </Link>
        </div>
      )}

      {/* ── STAT CARDS ── */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(200px, 1fr))", gap:14, marginBottom:20 }}>

        {/* Birthday countdown */}
        <div style={{
          background: daysLeft <= 30 ? "rgba(212,168,32,0.08)" : "rgba(255,255,255,0.03)",
          border: `1px solid ${daysLeft <= 30 ? "rgba(212,168,32,0.25)" : "rgba(255,255,255,0.07)"}`,
          borderRadius:16, padding:"20px",
        }}>
          <Cake size={20} color={daysLeft <= 7 ? "#D4A820" : "rgba(255,255,255,0.4)"} strokeWidth={1.8} style={{ marginBottom:10 }} />
          <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:28, color: daysLeft === 0 ? "#F0C93A" : "white", marginBottom:2 }}>
            {daysLeft === 0 ? "TODAY! 🎉" : `${daysLeft}d`}
          </div>
          <div style={{ fontSize:11, fontWeight:700, color:"rgba(255,255,255,0.5)", marginBottom:2, textTransform:"uppercase", letterSpacing:"0.05em" }}>Your Birthday</div>
          <div style={{ fontSize:11, color:"rgba(255,255,255,0.3)" }}>{daysLeft === 0 ? "Your payout is processing!" : `${daysLeft} days until your payout`}</div>
        </div>

        {/* Wallet */}
        <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"20px" }}>
          <Wallet size={20} color="#22C55E" strokeWidth={1.8} style={{ marginBottom:10 }} />
          <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:26, color:"white", marginBottom:2 }}>
            ₦{fmt(profile.wallet_balance || 0)}
          </div>
          <div style={{ fontSize:11, fontWeight:700, color:"rgba(255,255,255,0.5)", marginBottom:4, textTransform:"uppercase", letterSpacing:"0.05em" }}>Wallet Balance</div>
          <Link href="/dashboard/wallet" style={{ fontSize:12, color:"#D4A820", textDecoration:"none", fontWeight:600, display:"inline-flex", alignItems:"center", gap:4 }}>
            Manage <ArrowRight size={11} strokeWidth={2.5} />
          </Link>
        </div>

        {/* $CELY */}
        <div style={{ background:"rgba(212,168,32,0.06)", border:"1px solid rgba(212,168,32,0.15)", borderRadius:16, padding:"20px" }}>
          <Coins size={20} color="#F0C93A" strokeWidth={1.8} style={{ marginBottom:10 }} />
          <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:26, color:"#F0C93A", marginBottom:2 }}>
            {(profile.cely_balance || 0).toLocaleString()}
          </div>
          <div style={{ fontSize:11, fontWeight:700, color:"rgba(255,255,255,0.5)", marginBottom:2, textTransform:"uppercase", letterSpacing:"0.05em" }}>$CELY Balance</div>
          <div style={{ fontSize:11, color:"rgba(255,255,255,0.3)" }}>Testnet · Converts at TGE</div>
        </div>

        {/* Quarterly spend */}
        <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"20px" }}>
          <TrendingUp size={20} color="#8B5CF6" strokeWidth={1.8} style={{ marginBottom:10 }} />
          <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:22, color:"white", marginBottom:2 }}>
            ₦{(qSpend).toLocaleString("en-NG")}
          </div>
          <div style={{ fontSize:11, fontWeight:700, color:"rgba(255,255,255,0.5)", marginBottom:6, textTransform:"uppercase", letterSpacing:"0.05em" }}>
            This Quarter · {Math.round((qSpend / getQuarterlyMax(tier)) * 100)}% of max
          </div>
          <div style={{ height:4, background:"rgba(255,255,255,0.08)", borderRadius:99, overflow:"hidden" }}>
            <div style={{ height:"100%", width:`${Math.min((qSpend/getQuarterlyMax(tier))*100,100)}%`, background:"linear-gradient(90deg,#8B5CF688,#8B5CF6)", borderRadius:99 }} />
          </div>
        </div>
      </div>

      {/* ── UPCOMING CONTRIBUTIONS DUE ── */}
      {upcomingContribs.length > 0 && (
        <div style={{ background:"rgba(212,168,32,0.05)", border:"1px solid rgba(212,168,32,0.15)", borderRadius:16, padding:"20px", marginBottom:20 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <Bell size={16} color="#D4A820" strokeWidth={2} />
              <span style={{ fontSize:13, fontWeight:700, color:"#F0C93A" }}>
                Contributions due this week ({upcomingContribs.length})
              </span>
            </div>
            <Link href="/dashboard/birthdays" style={{ fontSize:12, color:"#D4A820", textDecoration:"none", fontWeight:600 }}>
              View all
            </Link>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {upcomingContribs.slice(0, 3).map((c: any) => {
              const daysToGo = Math.ceil((new Date(c.due_date).getTime() - Date.now()) / 86400000);
              const recipient = c.profiles;
              return (
                <div key={c.id} style={{ display:"flex", alignItems:"center", gap:12, padding:"10px 12px", background:"rgba(255,255,255,0.03)", borderRadius:10 }}>
                  <div style={{ width:32, height:32, borderRadius:"50%", background:"rgba(212,168,32,0.15)", display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:13, color:"#D4A820", flexShrink:0 }}>
                    {recipient?.full_name?.[0]?.toUpperCase() || "?"}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13, fontWeight:600, color:"white" }}>{recipient?.full_name || "Community member"}</div>
                    <div style={{ fontSize:11, color:"rgba(255,255,255,0.4)" }}>
                      Due {daysToGo === 0 ? "today" : daysToGo === 1 ? "tomorrow" : `in ${daysToGo} days`}
                    </div>
                  </div>
                  <div style={{ textAlign:"right", flexShrink:0 }}>
                    <div style={{ fontSize:13, fontWeight:700, color:"#22C55E" }}>₦{Number(c.amount).toLocaleString("en-NG")}</div>
                    <div style={{ fontSize:10, color: daysToGo <= 1 ? "#EF4444" : "rgba(255,255,255,0.3)", fontWeight:600 }}>
                      {daysToGo <= 1 ? "URGENT" : c.due_date}
                    </div>
                  </div>
                  <Link href={`/dashboard/contribute?recipient=${c.recipient_id}`} style={{ padding:"6px 12px", borderRadius:8, background:"linear-gradient(135deg,#D4A820,#F0C93A)", color:"#050D18", textDecoration:"none", fontSize:12, fontWeight:700, flexShrink:0 }}>
                    Pay
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}
      

      {/* ── MIDDLE ROW ── */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(300px, 1fr))", gap:14, marginBottom:20 }}>

        {/* Role */}
        <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"20px" }}>
          <div style={{ fontSize:12, fontWeight:700, color:"rgba(255,255,255,0.4)", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:14 }}>Role & Reputation</div>
          <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:14 }}>
            <div style={{ width:44, height:44, borderRadius:"50%", background:`linear-gradient(135deg,${ROLE_COLORS[role]},${ROLE_COLORS[role]}66)`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:20, border:`2px solid ${ROLE_COLORS[role]}44` }}>
              {role === "newcomer" ? "🏷️" : role === "contributor" ? "⚡" : role === "reliable" ? "🛡️" : role === "champion" ? "🏆" : "👑"}
            </div>
            <div>
              <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:18, color:ROLE_COLORS[role], textTransform:"capitalize" }}>{role}</div>
              <div style={{ fontSize:13, color:"rgba(255,255,255,0.45)" }}>Payout multiplier: <span style={{ color:ROLE_COLORS[role], fontWeight:700 }}>{ROLE_MULT[role]}</span></div>
            </div>
          </div>
          {[
            { label:"Account Health", val: profile.account_health_score || 0, color:"#22C55E" },
            { label:"Engagement",     val: profile.engagement_score || 0,     color:"#1A8FBF" },
          ].map(s => (
            <div key={s.label} style={{ marginBottom:10 }}>
              <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:5 }}>
                <span style={{ color:"rgba(255,255,255,0.45)" }}>{s.label}</span>
                <span style={{ color:s.color, fontWeight:700 }}>{s.val}/100</span>
              </div>
              <div style={{ height:5, background:"rgba(255,255,255,0.08)", borderRadius:99, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${s.val}%`, background:`linear-gradient(90deg,${s.color}88,${s.color})`, borderRadius:99 }} />
              </div>
            </div>
          ))}
        </div>

        {/* Quick actions */}
        {/* Community code banner */}
        
{profile.community_id && (
  <div style={{ marginBottom:16, padding:"14px 18px", background:"rgba(26,143,191,0.06)", border:"1px solid rgba(26,143,191,0.15)", borderRadius:12, display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:12 }}>
    <div style={{ display:"flex", alignItems:"center", gap:10 }}>
      <Users size={16} color="#60C4E8" strokeWidth={2} />
      <div>
        <div style={{ fontSize:13, fontWeight:700, color:"white" }}>Your community code</div>
        <div style={{ fontSize:12, color:"rgba(255,255,255,0.4)" }}>Share this with friends to invite them to your community</div>
      </div>
    </div>
    <CommunityCodeDisplay communityId={profile.community_id} />
  </div>
)}
        <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"20px" }}>
          <div style={{ fontSize:12, fontWeight:700, color:"rgba(255,255,255,0.4)", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:14 }}>Quick Actions</div>
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {[
              { href:"/dashboard/contribute",  Icon:Gift,     color:"#D4A820", label:"Contribute for a birthday", desc:"Pay for a community member" },
              { href:"/dashboard/birthdays",   Icon:Cake,     color:"#F97316", label:"View upcoming birthdays",   desc:"See who's celebrating soon" },
              { href:"/dashboard/wallet",      Icon:Wallet,   color:"#22C55E", label:"Top up wallet",             desc:"Fund your contributions" },
              { href:"/dashboard/search?tab=communities", Icon:Users, color:"#1A8FBF", label:"Find a community",   desc:"Browse and join communities" },
              { href:"/dashboard/tasks",       Icon:CheckCircle, color:"#8B5CF6", label:"Complete tasks",         desc:"Earn $CELY and level up" },
            ].map(a => (
              <Link key={a.href} href={a.href} style={{ display:"flex", alignItems:"center", gap:12, padding:"10px 12px", background:"rgba(255,255,255,0.02)", border:"1px solid rgba(255,255,255,0.06)", borderRadius:10, textDecoration:"none", transition:"all 0.2s" }}
                onMouseOver={e => { e.currentTarget.style.borderColor=`${a.color}33`; e.currentTarget.style.background=`${a.color}0A`; }}
                onMouseOut={e => { e.currentTarget.style.borderColor="rgba(255,255,255,0.06)"; e.currentTarget.style.background="rgba(255,255,255,0.02)"; }}
              >
                <a.Icon size={18} color={a.color} strokeWidth={1.8} style={{ flexShrink:0 }} />
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:13, fontWeight:600, color:"white" }}>{a.label}</div>
                  <div style={{ fontSize:11, color:"rgba(255,255,255,0.35)" }}>{a.desc}</div>
                </div>
                <ChevronRight size={14} color="rgba(255,255,255,0.2)" strokeWidth={2} />
              </Link>
            ))}
          </div>
        </div>

        {/* Recent transactions */}
        <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"20px" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
            <div style={{ fontSize:12, fontWeight:700, color:"rgba(255,255,255,0.4)", textTransform:"uppercase", letterSpacing:"0.08em" }}>Recent Activity</div>
            <Link href="/dashboard/wallet" style={{ fontSize:12, color:"#D4A820", textDecoration:"none", fontWeight:600 }}>View all</Link>
          </div>
          {txns.length === 0 ? (
            <div style={{ textAlign:"center", padding:"28px 0" }}>
              <Wallet size={32} color="rgba(255,255,255,0.1)" strokeWidth={1} style={{ marginBottom:8 }} />
              <div style={{ fontSize:13, color:"rgba(255,255,255,0.3)" }}>No transactions yet</div>
            </div>
          ) : txns.map((t, i) => {
            const TxIcon = TX_ICONS[t.type] || Wallet;
            const isIn = ["credit","gift_received"].includes(t.type);
            return (
              <div key={t.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderBottom: i < txns.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                <div style={{ width:32, height:32, borderRadius:"50%", background:`${TX_COLORS[t.type] || "#888"}18`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                  <TxIcon size={14} color={TX_COLORS[t.type] || "#888"} strokeWidth={2} />
                </div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:13, fontWeight:600, color:"white", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t.description || t.type}</div>
                  <div style={{ fontSize:11, color:"rgba(255,255,255,0.35)" }}>{new Date(t.created_at).toLocaleDateString("en-NG", { day:"numeric", month:"short" })}</div>
                </div>
                <div style={{ textAlign:"right", flexShrink:0 }}>
                  <div style={{ fontSize:13, fontWeight:700, color: isIn ? "#22C55E" : "#EF4444" }}>
                    {isIn ? "+" : "-"}₦{fmt(t.amount)}
                  </div>
                  {t.cely_amount > 0 && <div style={{ fontSize:11, color:"#F0C93A" }}>+{t.cely_amount} $CELY</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}