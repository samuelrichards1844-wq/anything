"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CheckCircle2, Target, Coins, BarChart2, Trophy, Lock, Flame, ShieldCheck, User, CreditCard, MessageCircle, Cake, Calendar, Award, Gift, Star, Sparkles, Gem, Crown, Users, BookOpen, Shield, Vote, type LucideIcon } from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";

type Profile = {
  id: string;
  full_name: string;
  role: string;
  tier: string;
  cely_balance: number;
  engagement_score: number;
  is_verified: boolean;
};

type Task = {
  id: string;
  category: string;
  title: string;
  description: string;
  reward_cely: number;
  reward_es: number;
  difficulty: "easy" | "medium" | "hard" | "odogwu";
  role_required: string;
  progress: number;
  target: number;
  completed: boolean;
  icon: string;
};

const ROLE_ORDER = ["newcomer", "contributor", "reliable", "champion", "odogwu"];
const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const DIFF_COLORS: Record<string, string> = {
  easy: "#22C55E", medium: "#D4A820", hard: "#F97316", odogwu: "#8B5CF6",
};

const ALL_TASKS: Task[] = [
  // Onboarding
  { id: "t01", category: "Onboarding",    icon: "🔐", title: "Complete identity verification",       description: "Upload your BVN or government-issued ID to verify your identity. This is required for birthday payouts and unlocks the Early Adopter badge.", reward_cely: 800,  reward_es: 5,  difficulty: "easy",   role_required: "newcomer",    progress: 0, target: 1,  completed: false },
  { id: "t02", category: "Onboarding",    icon: "👤", title: "Complete your profile",                description: "Add a username, bio, and at least one social handle to your profile.",                                                                         reward_cely: 200,  reward_es: 3,  difficulty: "easy",   role_required: "newcomer",    progress: 0, target: 1,  completed: false },
  { id: "t03", category: "Onboarding",    icon: "💳", title: "Make your first wallet top-up",        description: "Fund your Celeray wallet with any amount. Your wallet must be loaded before you can contribute for others.",                                   reward_cely: 150,  reward_es: 2,  difficulty: "easy",   role_required: "newcomer",    progress: 0, target: 1,  completed: false },
  { id: "t04", category: "Onboarding",    icon: "💬", title: "Send your first message in chat",      description: "Post a message in any community channel. Quality messages flagged by mods earn bonus Engagement Score.",                                        reward_cely: 100,  reward_es: 5,  difficulty: "easy",   role_required: "newcomer",    progress: 0, target: 1,  completed: false },
  // Contributions
  { id: "t05", category: "Contributions", icon: "🎂", title: "Make your first birthday contribution",description: "Contribute for any community member's birthday. Every on-time contribution earns $CELY and improves your Account Health Score.",              reward_cely: 500,  reward_es: 8,  difficulty: "easy",   role_required: "newcomer",    progress: 0, target: 1,  completed: false },
  { id: "t06", category: "Contributions", icon: "📅", title: "Contribute on time for 3 consecutive birthdays", description: "Make three birthday contributions on or before the due date without missing any. Builds your payment consistency score.",              reward_cely: 750,  reward_es: 12, difficulty: "medium", role_required: "newcomer",    progress: 0, target: 3,  completed: false },
  { id: "t07", category: "Contributions", icon: "🏅", title: "Perfect quarter — zero missed payments",description: "Complete a full quarter (3 months) with zero missed contribution deadlines. Requires consistent wallet funding.",                              reward_cely: 2000, reward_es: 20, difficulty: "hard",   role_required: "contributor", progress: 0, target: 1,  completed: false },
  { id: "t08", category: "Contributions", icon: "🔥", title: "Two perfect consecutive quarters",     description: "Back-to-back quarters with zero missed payments. One of the most reliable indicators of a Champion-worthy member.",                              reward_cely: 5000, reward_es: 35, difficulty: "hard",   role_required: "reliable",    progress: 0, target: 2,  completed: false },
  // Gifting
  { id: "t09", category: "Gifting",       icon: "🎁", title: "Send your first gift",                 description: "Send a voluntary gift to any community member's birthday at any amount tier (Low and above).",                                                 reward_cely: 200,  reward_es: 4,  difficulty: "easy",   role_required: "newcomer",    progress: 0, target: 1,  completed: false },
  { id: "t10", category: "Gifting",       icon: "⭐", title: "Gift 5 people at Fair level or above", description: "Send at least 5 voluntary gifts at Fair level (₦1,000+) or higher to different community members.",                                          reward_cely: 500,  reward_es: 8,  difficulty: "easy",   role_required: "newcomer",    progress: 0, target: 5,  completed: false },
  { id: "t11", category: "Gifting",       icon: "✨", title: "Gift 5 people at Impressive level",    description: "Send at least 5 voluntary gifts at Impressive level (₦5,000+) to different community members.",                                               reward_cely: 1500, reward_es: 15, difficulty: "medium", role_required: "contributor", progress: 0, target: 5,  completed: false },
  { id: "t12", category: "Gifting",       icon: "💎", title: "Send a High-level gift",               description: "Send a voluntary gift of ₦10,000 or more to a community member. Counts toward Champion milestone.",                                           reward_cely: 2500, reward_es: 20, difficulty: "hard",   role_required: "reliable",    progress: 0, target: 1,  completed: false },
  { id: "t13", category: "Gifting",       icon: "👑", title: "Send an Expensive gift",               description: "Send a voluntary gift of ₦25,000 or more. Restricted to Champion and Legend roles. Maximum reputation boost.",                                reward_cely: 5000, reward_es: 30, difficulty: "odogwu", role_required: "champion",    progress: 0, target: 1,  completed: false },
  { id: "t14", category: "Gifting",       icon: "🎯", title: "Be first contributor for 3 birthdays", description: "Be the very first person to make a contribution for 3 different birthdays. Early contributors set the tone for the community.",                 reward_cely: 1000, reward_es: 12, difficulty: "medium", role_required: "contributor", progress: 0, target: 3,  completed: false },
  // Community
  { id: "t15", category: "Community",    icon: "🤝", title: "Refer your first verified friend",      description: "Invite a friend who signs up and completes identity verification. Referral code tracked automatically.",                                       reward_cely: 1000, reward_es: 10, difficulty: "easy",   role_required: "newcomer",    progress: 0, target: 1,  completed: false },
  { id: "t16", category: "Community",    icon: "👥", title: "Refer 5 verified friends",              description: "Successfully refer five friends who verify their identity. Each referral earns you $CELY and pushes this task forward.",                        reward_cely: 5000, reward_es: 25, difficulty: "medium", role_required: "newcomer",    progress: 0, target: 5,  completed: false },
  { id: "t17", category: "Community",    icon: "💬", title: "Have 10 messages flagged as quality",   description: "Post 10 messages that are flagged by moderators as genuinely helpful or relevant. Spam doesn't count.",                                        reward_cely: 800,  reward_es: 20, difficulty: "medium", role_required: "contributor", progress: 0, target: 10, completed: false },
  { id: "t18", category: "Community",    icon: "🧑‍🏫", title: "Help a Newcomer in #help-desk",        description: "Post a helpful, mod-approved response to a Newcomer's question in the #help-desk channel.",                                                    reward_cely: 500,  reward_es: 10, difficulty: "medium", role_required: "reliable",    progress: 0, target: 1,  completed: false },
  // Milestones
  { id: "t19", category: "Milestones",   icon: "🏆", title: "Reach Contributor role",               description: "Maintain a clean payment record for 3 months and complete your profile. First major role upgrade.",                                            reward_cely: 1000, reward_es: 0,  difficulty: "medium", role_required: "newcomer",    progress: 0, target: 1,  completed: false },
  { id: "t20", category: "Milestones",   icon: "🛡️", title: "Reach Reliable role",                  description: "6 months of clean payments, zero missed contributions, and 5 tasks completed.",                                                                 reward_cely: 2500, reward_es: 0,  difficulty: "hard",   role_required: "contributor", progress: 0, target: 1,  completed: false },
  { id: "t21", category: "Milestones",   icon: "💰", title: "Accumulate 10,000 $CELY",              description: "Earn a total of 10,000 $CELY through any combination of tasks, contributions, referrals, and community engagement.",                            reward_cely: 1000, reward_es: 15, difficulty: "medium", role_required: "newcomer",    progress: 0, target: 10000, completed: false },
  { id: "t22", category: "Milestones",   icon: "🌟", title: "Accumulate 50,000 $CELY",              description: "Reach a total of 50,000 $CELY earned. Only achievable through sustained, high-quality community participation.",                                 reward_cely: 5000, reward_es: 30, difficulty: "odogwu", role_required: "reliable",    progress: 0, target: 50000, completed: false },
  // $CELY
  { id: "t23", category: "$CELY",        icon: "🪙", title: "Stake $CELY for reputation boost",     description: "Stake any amount of $CELY to participate in governance and earn additional community rewards.",                                    reward_cely: 300,  reward_es: 5,  difficulty: "easy",   role_required: "contributor", progress: 0, target: 1,  completed: false },
  { id: "t24", category: "$CELY",        icon: "🗳️", title: "Cast your first governance vote",       description: "Vote on a community proposal using $CELY. Governance activates at TGE and is available to all token holders.",                                  reward_cely: 200,  reward_es: 8,  difficulty: "easy",   role_required: "contributor", progress: 0, target: 1,  completed: false },
  // Engagement
  { id: "t25", category: "Engagement",  icon: "🔥", title: "Stay active 7 days in a row",           description: "Be active on the app every day for 7 consecutive days. Any engagement — messages, contributions, or reactions — counts toward your streak.",   reward_cely: 600,  reward_es: 15, difficulty: "medium", role_required: "newcomer",    progress: 0, target: 7,  completed: false },
];

const TASK_ICON_MAP: Record<string, LucideIcon> = {
  "🔐": ShieldCheck, "👤": User,      "💳": CreditCard,    "💬": MessageCircle,
  "🎂": Cake,        "📅": Calendar,  "🏅": Award,         "🔥": Flame,
  "🎁": Gift,        "⭐": Star,      "✨": Sparkles,       "💎": Gem,
  "👑": Crown,       "🎯": Target,    "🤝": Users,         "👥": Users,
  "🧑‍🏫": BookOpen,  "🏆": Trophy,   "🛡️": Shield,        "💰": Coins,
  "🌟": Star,        "🪙": Coins,    "🗳️": Vote,
};

const CATEGORIES = ["All", ...Array.from(new Set(ALL_TASKS.map(t => t.category)))];

function calcStreak(dates: string[]): number {
  if (!dates.length) return 0;
  const today     = new Date().toISOString().split("T")[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
  if (dates[0] !== today && dates[0] !== yesterday) return 0;
  let streak = 1;
  for (let i = 1; i < dates.length; i++) {
    const prev = new Date(dates[i - 1]);
    const curr = new Date(dates[i]);
    prev.setDate(prev.getDate() - 1);
    if (prev.toISOString().split("T")[0] === dates[i]) streak++;
    else break;
  }
  return streak;
}

export default function TasksPage() {
  const supabase = createClient();
  const [profile,     setProfile]     = useState<Profile | null>(null);
  const [tasks,       setTasks]       = useState<Task[]>(ALL_TASKS);
  const [activeTab,   setActiveTab]   = useState("All");
  const [filterDiff,  setFilterDiff]  = useState("all");
  const [showDone,    setShowDone]    = useState(false);
  const [claiming,    setClaiming]    = useState<string | null>(null);
  const [claimedIds,  setClaimedIds]  = useState<Set<string>>(new Set());
  const [toast,       setToast]       = useState("");
  const [loginStreak, setLoginStreak] = useState(0);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const [profileRes, claimedRes, txRes, msgCountRes, snapRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).single(),
        supabase.from("transactions")
          .select("note")
          .eq("user_id", user.id)
          .eq("type", "task_reward"),
        supabase.from("transactions")
          .select("type, amount, recipient_id")
          .eq("user_id", user.id)
          .in("type", ["wallet_topup", "credit", "contribution", "gift_sent"]),
        supabase.from("community_messages")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id),
        supabase.from("daily_activity_snapshots")
          .select("activity_date")
          .eq("user_id", user.id)
          .eq("was_active", true)
          .order("activity_date", { ascending: false })
          .limit(60),
      ]);

      const activeDates: string[] = (snapRes.data || []).map((r: any) => r.activity_date as string);
      const streak = calcStreak(activeDates);
      setLoginStreak(streak);

      if (profileRes.data) {
        const prof = profileRes.data as Profile;
        setProfile(prof);

        const claimed = new Set<string>(
          (claimedRes.data || []).map((t: any) => t.note as string).filter(Boolean)
        );
        setClaimedIds(claimed);

        const txData = txRes.data || [];
        const hasTopup      = txData.some(t => t.type === "wallet_topup" || t.type === "credit");
        const contributions = txData.filter(t => t.type === "contribution");
        const gifts         = txData.filter(t => t.type === "gift_sent");
        const msgCount      = msgCountRes.count || 0;

        const distinctGiftRecipients = (minAmount: number) =>
          new Set(gifts.filter(g => Number(g.amount) >= minAmount).map(g => g.recipient_id).filter(Boolean)).size;

        setTasks(prev => prev.map(t => {
          if (t.id === "t01") return { ...t, completed: !!prof.is_verified, progress: prof.is_verified ? 1 : 0 };
          if (t.id === "t02") return { ...t, completed: !!prof.full_name, progress: prof.full_name ? 1 : 0 };
          if (t.id === "t03") return { ...t, completed: hasTopup, progress: hasTopup ? 1 : 0 };
          if (t.id === "t04") return { ...t, completed: msgCount > 0, progress: Math.min(msgCount, 1) };
          if (t.id === "t05") return { ...t, completed: contributions.length > 0, progress: Math.min(contributions.length, 1) };
          if (t.id === "t06") return { ...t, completed: contributions.length >= 3, progress: Math.min(contributions.length, 3) };
          if (t.id === "t09") return { ...t, completed: gifts.length > 0, progress: Math.min(gifts.length, 1) };
          if (t.id === "t10") { const d = distinctGiftRecipients(1000);  return { ...t, completed: d >= 5,  progress: Math.min(d, 5) }; }
          if (t.id === "t11") { const d = distinctGiftRecipients(5000);  return { ...t, completed: d >= 5,  progress: Math.min(d, 5) }; }
          if (t.id === "t12") { const d = distinctGiftRecipients(10000); return { ...t, completed: d >= 1,  progress: d >= 1 ? 1 : 0 }; }
          if (t.id === "t13") { const d = distinctGiftRecipients(25000); return { ...t, completed: d >= 1,  progress: d >= 1 ? 1 : 0 }; }
          if (t.id === "t19") return { ...t, completed: ROLE_ORDER.indexOf(prof.role) >= 1, progress: ROLE_ORDER.indexOf(prof.role) >= 1 ? 1 : 0 };
          if (t.id === "t20") return { ...t, completed: ROLE_ORDER.indexOf(prof.role) >= 2, progress: ROLE_ORDER.indexOf(prof.role) >= 2 ? 1 : 0 };
          if (t.id === "t21") return { ...t, progress: Math.min(prof.cely_balance || 0, 10000), completed: (prof.cely_balance || 0) >= 10000 };
          if (t.id === "t22") return { ...t, progress: Math.min(prof.cely_balance || 0, 50000), completed: (prof.cely_balance || 0) >= 50000 };
          if (t.id === "t25") return { ...t, progress: Math.min(streak, 7), completed: streak >= 7 };
          return t;
        }));
      }
    }
    load();
  }, []);

  async function claimTask(task: Task) {
    if (!profile || claiming || !task.completed || claimedIds.has(task.id)) return;
    setClaiming(task.id);

    try {
      const res = await fetch("/api/tasks/claim", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ taskId: task.id }),
      });

      const data = await res.json();

      if (!res.ok) {
        setToast(data.error || "Claim failed");
        setTimeout(() => setToast(""), 4000);
        setClaiming(null);
        return;
      }

      setProfile(p => p ? {
        ...p,
        cely_balance:     data.newCelyBalance,
        engagement_score: data.newEngagementScore,
      } : p);
      setClaimedIds(prev => new Set([...prev, task.id]));
      setToast(`+${task.reward_cely.toLocaleString()} $CELY claimed!${task.reward_es > 0 ? ` +${task.reward_es} Engagement Score` : ""}`);
      setTimeout(() => setToast(""), 4000);
    } finally {
      setClaiming(null);
    }
  }

  const roleIdx = ROLE_ORDER.indexOf(profile?.role || "newcomer");

  function canAccess(task: Task): boolean {
    return ROLE_ORDER.indexOf(task.role_required) <= roleIdx;
  }

  const filtered = tasks.filter(t => {
    if (activeTab !== "All" && t.category !== activeTab) return false;
    if (filterDiff !== "all" && t.difficulty !== filterDiff) return false;
    if (!showDone && (t.completed && claimedIds.has(t.id))) return false;
    return true;
  });

  const totalCompleted  = tasks.filter(t => t.completed).length;
  const totalClaimed    = claimedIds.size;
  const totalAvailable  = tasks.filter(t => canAccess(t)).length;
  const totalCelyFromTasks = Array.from(claimedIds).reduce((sum, id) => {
    const t = tasks.find(x => x.id === id);
    return sum + (t?.reward_cely || 0);
  }, 0);

  const goldText: React.CSSProperties = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    backgroundClip: "text",
  };

  const BADGE: React.CSSProperties = {
    display: "inline-flex", alignItems: "center", gap: 4,
    padding: "2px 9px", borderRadius: 99, fontSize: 10,
    fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em",
  };

  return (
    <TwoTonePage
      pageTitle="Tasks"
      hero={
        <>
          <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 24, color: "var(--hero-text)", margin: "0 0 4px" }}>
            Tasks <span style={{ color: "#F0C93A" }}>&</span> Achievements
          </h1>
          <p style={{ fontSize: 13, color: "var(--hero-muted)", margin: "0 0 20px" }}>
            Earn $CELY, boost your score, and climb the role ladder.
          </p>
          <div style={{ display: "flex", gap: 10 }}>
            {[
              { val: totalCompleted, label: "Done",  color: "#22C55E" },
              { val: totalAvailable, label: "Open",  color: "#1A8FBF" },
              { val: totalCelyFromTasks.toLocaleString(), label: "$CELY", color: "#F0C93A" },
            ].map(s => (
              <div key={s.label} style={{ flex: 1, background: "var(--hero-pill-bg)", border: "1px solid var(--hero-border)", borderRadius: 14, padding: "12px 10px", textAlign: "center" }}>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: s.color }}>{s.val}</div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "var(--hero-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </>
      }
    >
      <div style={{ padding: "0 18px" }}>

      {/* TOAST */}
      {toast && (
        <div style={{ marginBottom: 20, padding: "14px 18px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 12, fontSize: 13, color: "#86EFAC", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 18 }}>✅</span>
          <span>{toast}</span>
        </div>
      )}

      {/* STATS */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 24 }}>
        {[
          { Icon: BarChart2,    label: "Engagement Score",  val: (() => { const n = profile?.engagement_score || 0; return n < 1000 ? String(n) : ((n/1000)%1===0?(n/1000).toFixed(0):(n/1000).toFixed(1))+"k"; })(),  color: "#8B5CF6" },
          { Icon: Trophy,       label: "Tasks claimed",     val: totalClaimed,                                     color: "#D4A820" },
          { Icon: Flame,        label: "Active day streak", val: `${loginStreak}d`,                                color: loginStreak >= 7 ? "#F0C93A" : loginStreak >= 3 ? "#F97316" : "#EF4444" },
          { Icon: Lock,         label: "Locked tasks",      val: tasks.length - totalAvailable,                    color: "var(--icon-muted)" },
        ].map(s => (
          <div key={s.label} style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, padding: "16px", boxShadow: "var(--shadow-card)" }}>
            <s.Icon size={22} color={s.color} strokeWidth={1.8} style={{ marginBottom: 8 }} />
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: s.color, marginBottom: 2 }}>{s.val}</div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* ROLE PROGRESS */}
      {profile && (
        <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "20px 22px", marginBottom: 24, boxShadow: "var(--shadow-card)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
            Role Ladder — Your Progress
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {ROLE_ORDER.map((r, i) => {
              const isCurrent = r === profile.role;
              const isDone    = i < roleIdx;
              const color     = ROLE_COLORS[r];
              return (
                <div key={r} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "6px 14px", borderRadius: 99,
                    background: isCurrent ? `${color}18` : isDone ? `${color}0D` : "var(--bg-card)",
                    border: `1px solid ${isCurrent ? color + "44" : isDone ? color + "22" : "var(--border-default)"}`,
                  }}>
                    <div style={{ width: 7, height: 7, borderRadius: "50%", background: isDone || isCurrent ? color : "var(--border-strong)" }} />
                    <span style={{ fontSize: 12, fontWeight: isCurrent ? 700 : 500, color: isCurrent ? color : isDone ? color + "AA" : "var(--text-muted)", textTransform: "capitalize" }}>
                      {r}
                    </span>
                    {isCurrent && <span style={{ fontSize: 10, color, fontWeight: 700 }}>← you</span>}
                    {isDone    && <span style={{ fontSize: 11, color }}>✓</span>}
                  </div>
                  {i < ROLE_ORDER.length - 1 && (
                    <div style={{ width: 24, height: 1, background: i < roleIdx ? ROLE_COLORS[ROLE_ORDER[i]] + "44" : "var(--border-default)" }} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FILTERS */}
      <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        {/* Category tabs */}
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", background: "var(--bg-card)", padding: 4, borderRadius: 12 }}>
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveTab(cat)}
              style={{
                padding: "7px 14px", borderRadius: 9, border: "none", cursor: "pointer",
                fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 12, fontWeight: 600, transition: "all 0.2s",
                background: activeTab === cat ? "rgba(212,168,32,0.12)" : "transparent",
                color: activeTab === cat ? "#F0C93A" : "var(--text-muted)",
                outline: activeTab === cat ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
              }}
            >
              {cat}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {/* Difficulty filter */}
          <div style={{ display: "flex", gap: 4 }}>
            {["all","easy","medium","hard","odogwu"].map(d => (
              <button
                key={d}
                onClick={() => setFilterDiff(d)}
                style={{
                  padding: "5px 10px", borderRadius: 8, border: "none", cursor: "pointer",
                  fontSize: 11, fontWeight: 700, textTransform: "capitalize", transition: "all 0.2s",
                  background: filterDiff === d ? `${d === "all" ? "rgba(212,168,32" : DIFF_COLORS[d]?.slice(0,-2) || "rgba(212,168,32"},0.12)` : "var(--bg-card)",
                  color: filterDiff === d ? (d === "all" ? "var(--text-primary)" : DIFF_COLORS[d]) : "var(--text-muted)",
                  outline: filterDiff === d ? `1px solid ${d === "all" ? "var(--border-strong)" : (DIFF_COLORS[d] || "#D4A820") + "44"}` : "1px solid var(--border-subtle)",
                }}
              >
                {d === "all" ? "All" : d}
              </button>
            ))}
          </div>

          {/* Toggle completed */}
          <button
            onClick={() => setShowDone(s => !s)}
            style={{
              padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer",
              fontSize: 11, fontWeight: 700, transition: "all 0.2s",
              background: showDone ? "rgba(34,197,94,0.12)" : "var(--bg-card)",
              color: showDone ? "#22C55E" : "var(--text-muted)",
              outline: showDone ? "1px solid rgba(34,197,94,0.25)" : "1px solid var(--border-subtle)",
            }}
          >
            {showDone ? "✓ Showing done" : "Show done"}
          </button>
        </div>
      </div>

      {/* TASK GRID */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 14 }}>
        {filtered.map(task => {
          const accessible  = canAccess(task);
          const claimed     = claimedIds.has(task.id);
          const isClaiming  = claiming === task.id;
          const pct         = task.target > 1 ? Math.min((task.progress / task.target) * 100, 100) : task.completed ? 100 : 0;
          const diffColor   = DIFF_COLORS[task.difficulty];
          const reqColor    = ROLE_COLORS[task.role_required];

          return (
            <div
              key={task.id}
              style={{
                background: claimed ? "rgba(34,197,94,0.04)" : task.completed ? "rgba(212,168,32,0.05)" : accessible ? "var(--bg-secondary)" : "var(--bg-card)",
                border: `1px solid ${claimed ? "rgba(34,197,94,0.2)" : task.completed ? "rgba(212,168,32,0.2)" : accessible ? "var(--border-default)" : "var(--border-subtle)"}`,
                borderRadius: 16, padding: "18px 20px",
                boxShadow: accessible ? "var(--shadow-card)" : "none",
                opacity: accessible ? 1 : 0.5,
                transition: "all 0.2s", position: "relative",
              }}
            >
              {/* Lock overlay */}
              {!accessible && (
                <div style={{ position: "absolute", top: 12, right: 12 }}>
                  <Lock size={16} color="var(--icon-muted)" strokeWidth={1.8} />
                </div>
              )}

              {/* Header */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
                <div style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 10, background: `${diffColor}18`, border: `1px solid ${diffColor}33`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {(() => { const I = TASK_ICON_MAP[task.icon] ?? Target; return <I size={18} color={diffColor} strokeWidth={1.8} />; })()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: claimed ? "#86EFAC" : task.completed ? "#F0C93A" : "var(--text-primary)", marginBottom: 4, lineHeight: 1.3 }}>
                    {claimed && "✓ "}{task.title}
                  </div>
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                    {/* Difficulty */}
                    <span style={{ ...BADGE, background: `${diffColor}18`, color: diffColor, border: `1px solid ${diffColor}33` }}>
                      {task.difficulty}
                    </span>
                    {/* Role required */}
                    {task.role_required !== "newcomer" && (
                      <span style={{ ...BADGE, background: `${reqColor}18`, color: reqColor, border: `1px solid ${reqColor}33` }}>
                        {task.role_required}+
                      </span>
                    )}
                    {/* Category */}
                    <span style={{ ...BADGE, background: "var(--bg-card-hover)", color: "var(--text-muted)", border: "1px solid var(--border-default)" }}>
                      {task.category}
                    </span>
                  </div>
                </div>
              </div>

              {/* Description */}
              <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 14 }}>
                {task.description}
              </p>

              {/* Progress bar (only for multi-step tasks) */}
              {task.target > 1 && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-label)", marginBottom: 5 }}>
                    <span>Progress</span>
                    <span>{task.progress.toLocaleString()} / {task.target.toLocaleString()}</span>
                  </div>
                  <div style={{ height: 6, background: "var(--border-strong)", borderRadius: 99, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${pct}%`, background: `linear-gradient(90deg,${diffColor}88,${diffColor})`, borderRadius: 99, transition: "width 1s" }} />
                  </div>
                </div>
              )}

              {/* Rewards */}
              <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                <div style={{ flex: 1, padding: "8px 10px", background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 10, textAlign: "center" }}>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "#F0C93A" }}>
                    +{task.reward_cely.toLocaleString()}
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em" }}>$CELY</div>
                </div>
                {task.reward_es > 0 && (
                  <div style={{ flex: 1, padding: "8px 10px", background: "rgba(26,143,191,0.08)", border: "1px solid rgba(26,143,191,0.15)", borderRadius: 10, textAlign: "center" }}>
                    <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "#1A8FBF" }}>
                      +{task.reward_es}
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Eng. Score</div>
                  </div>
                )}
              </div>

              {/* CTA */}
              {!accessible ? (
                <div style={{ padding: "10px", borderRadius: 10, background: "var(--bg-card-hover)", border: "1px solid var(--border-default)", fontSize: 12, color: "var(--text-secondary)", textAlign: "center" }}>
                  Requires <span style={{ color: reqColor, fontWeight: 700, textTransform: "capitalize" }}>{task.role_required}</span> role
                </div>
              ) : claimed ? (
                <div style={{ padding: "10px", borderRadius: 10, background: "rgba(34,197,94,0.1)", outline: "1px solid rgba(34,197,94,0.2)", fontSize: 13, color: "#86EFAC", textAlign: "center", fontWeight: 700 }}>
                  ✓ Reward claimed
                </div>
              ) : task.completed ? (
                <button
                  onClick={() => claimTask(task)}
                  disabled={!!claiming}
                  style={{
                    width: "100%", padding: "11px", borderRadius: 10, border: "none", cursor: "pointer",
                    background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                    fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14,
                    opacity: claiming ? 0.7 : 1, transition: "all 0.2s",
                  }}
                >
                  {isClaiming ? "Claiming…" : `Claim +${task.reward_cely.toLocaleString()} $CELY →`}
                </button>
              ) : (
                <div style={{ padding: "10px", borderRadius: 10, background: "var(--bg-card-hover)", border: "1px solid var(--border-default)", fontSize: 12, color: "var(--text-secondary)", textAlign: "center" }}>
                  {task.target === 1 ? "In progress…" : `${task.progress} of ${task.target} completed`}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div style={{ textAlign: "center", padding: "60px 20px" }}>
          <Target size={48} color="var(--icon-muted)" strokeWidth={1} style={{ marginBottom: 12 }} />
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)", marginBottom: 8 }}>No tasks found</div>
          <div style={{ fontSize: 14, color: "var(--text-secondary)" }}>Try a different filter or show completed tasks.</div>
        </div>
      )}

      </div>
    </TwoTonePage>
  );
}