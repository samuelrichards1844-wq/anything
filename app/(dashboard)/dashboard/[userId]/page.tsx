"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import {
  ArrowLeft, Gift, Cake, Heart,
  CheckCircle, Coins, TrendingUp, Users,
} from "lucide-react";

type Payout = {
  id: string;
  birthday_date: string;
  base_pool_amount: number;
  reputation_multiplier: number;
  reputation_bonus: number;
  voluntary_boosts: number;
  escrow_gifts: number;
  total_payout: number;
  contributors_count: number;
  defaulters_count: number;
  reserve_used: number;
  status: string;
};

type Contribution = {
  id: string;
  contributor_id: string;
  amount: number;
  type: string;
  gift_label?: string;
  created_at: string;
  profiles?: { full_name: string; role: string; tier: string; username?: string };
};

type Wish = {
  id: string;
  sender_id: string;
  message: string;
  created_at: string;
  profiles?: { full_name: string; username?: string; role: string };
};

const ROLE_COLORS: Record<string, string> = {
  newcomer:"#888", contributor:"#1A8FBF", reliable:"#22C55E", champion:"#D4A820", legend:"#8B5CF6",
};
const LABEL_COLORS: Record<string, string> = {
  Low:"#888", Fair:"#1A8FBF", Good:"#22C55E",
  Impressive:"#D4A820", High:"#F97316", Expensive:"#8B5CF6",
};

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits:2, maximumFractionDigits:2 });
}

export default function BirthdayDetailPage() {
  const { userId } = useParams<{ userId: string }>();
  const supabase   = createClient();
  const router     = useRouter();

  const [person,        setPerson]        = useState<any | null>(null);
  const [payout,        setPayout]        = useState<Payout | null>(null);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [wishes,        setWishes]        = useState<Wish[]>([]);
  const [progress,      setProgress]      = useState<any | null>(null);
  const [isOwn,         setIsOwn]         = useState(false);
  const [loading,       setLoading]       = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setIsOwn(user.id === userId);

      // Load person's profile
      const { data: p } = await supabase
        .from("profiles")
        .select("id, full_name, username, tier, role, date_of_birth, is_verified, cely_balance, community_id")
        .eq("id", userId)
        .single();
      if (p) setPerson(p);

      // Get contribution progress
      const { data: prog } = await supabase
        .rpc("get_birthday_contribution_progress", { p_recipient_id: userId });
      if (prog) setProgress(prog);

      // Get payout record if exists
      const today = new Date().toISOString().split("T")[0];
      const { data: pay } = await supabase
        .from("birthday_payouts")
        .select("*")
        .eq("recipient_id", userId)
        .eq("birthday_date", today)
        .maybeSingle();
      if (pay) setPayout(pay as Payout);

      // Get payout contributions (who contributed)
      if (pay) {
        const { data: contribs } = await supabase
          .from("payout_contributions")
          .select(`*, profiles!contributor_id(full_name, role, tier, username)`)
          .eq("payout_id", pay.id)
          .order("amount", { ascending: false });
        if (contribs) setContributions(contribs as Contribution[]);
      } else {
        // Fallback: get scheduled contributions
        const { data: scheduled } = await supabase
          .from("scheduled_contributions")
          .select(`
            id, contributor_id, amount, status, paid_at,
            profiles!contributor_id(full_name, role, tier, username)
          `)
          .eq("recipient_id", userId)
          .eq("due_date", today)
          .order("amount", { ascending: false });

        if (scheduled) {
          const mapped = scheduled.map((s: any) => ({
            id: s.id,
            contributor_id: s.contributor_id,
            amount: s.amount,
            type: "mandatory",
            created_at: s.paid_at || s.due_date,
            profiles: s.profiles,
          }));
          setContributions(mapped);
        }
      }

      // Get birthday wishes
      const { data: w } = await supabase
        .from("birthday_wishes")
        .select(`*, profiles!sender_id(full_name, username, role)`)
        .eq("recipient_id", userId)
        .eq("is_public", true)
        .order("created_at", { ascending: false });
      if (w) setWishes(w as Wish[]);

      setLoading(false);
    }
    load();
  }, [userId]);

  if (loading) return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"center", minHeight:400, flexDirection:"column", gap:12 }}>
      <Cake size={32} color="#D4A820" strokeWidth={1.5} />
      <div style={{ color:"rgba(255,255,255,0.4)", fontSize:14 }}>Loading birthday details…</div>
    </div>
  );

  if (!person) return (
    <div style={{ textAlign:"center", padding:"80px 20px", color:"rgba(255,255,255,0.4)" }}>
      User not found.
    </div>
  );

  const today = new Date();
  const dob = new Date(person.date_of_birth || "");
  const isBDay = today.getMonth() === dob.getMonth() && today.getDate() === dob.getDate();

  const goldText: React.CSSProperties = {
    background:"linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", backgroundClip:"text",
  };

  return (
    <div style={{ color:"white" }}>

      {/* Back */}
      <button
        onClick={() => router.back()}
        style={{ display:"flex", alignItems:"center", gap:6, background:"none", border:"none", color:"rgba(255,255,255,0.4)", cursor:"pointer", fontSize:13, fontWeight:600, marginBottom:24, padding:0 }}
      >
        <ArrowLeft size={16} strokeWidth={2} /> Back to birthdays
      </button>

      {/* Birthday banner */}
      {isBDay ? (
        <div style={{ background:"linear-gradient(135deg,#D4A820,#F0C93A)", borderRadius:20, padding:"28px", marginBottom:24, position:"relative", overflow:"hidden" }}>
          <div style={{ position:"absolute", top:-20, right:-20, width:150, height:150, borderRadius:"50%", background:"rgba(255,255,255,0.1)", pointerEvents:"none" }} />
          <div style={{ display:"flex", alignItems:"center", gap:14, position:"relative", zIndex:1 }}>
            <div style={{ width:64, height:64, borderRadius:"50%", background:"rgba(5,13,24,0.15)", display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:24, color:"#050D18" }}>
              {person.full_name?.[0]?.toUpperCase()}
            </div>
            <div>
              <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:24, color:"#050D18" }}>
                🎂 Happy Birthday, {person.full_name?.split(" ")[0]}!
              </div>
              <div style={{ fontSize:14, color:"rgba(5,13,24,0.7)" }}>
                {isOwn ? "Your community is celebrating you" : "Their community is celebrating them today"}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ marginBottom:24 }}>
          <h1 style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:"clamp(22px,4vw,30px)", color:"white", marginBottom:4 }}>
            <span style={goldText}>{person.full_name}</span>'s Birthday
          </h1>
          <p style={{ color:"rgba(255,255,255,0.4)", fontSize:14 }}>Contribution details and gifters wall.</p>
        </div>
      )}

      {/* Payout breakdown */}
      {progress && (
        <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"22px", marginBottom:20 }}>
          <div style={{ fontSize:12, fontWeight:700, color:"rgba(255,255,255,0.4)", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:16 }}>
            Contribution Pool Progress
          </div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
            <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:28, color:"#22C55E" }}>
              ₦{fmt(progress.received)}
            </div>
            <div style={{ textAlign:"right" }}>
              <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:18, color:"white" }}>
                ₦{fmt(progress.expected)}
              </div>
              <div style={{ fontSize:11, color:"rgba(255,255,255,0.35)" }}>total expected</div>
            </div>
          </div>
          <div style={{ height:12, background:"rgba(255,255,255,0.08)", borderRadius:99, overflow:"hidden", marginBottom:10 }}>
            <div style={{
              height:"100%", borderRadius:99,
              width:`${Math.min(progress.progress_pct, 100)}%`,
              background:"linear-gradient(90deg,#22C55E88,#22C55E)",
              transition:"width 1s",
            }} />
          </div>
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:12 }}>
            <span style={{ color:"rgba(255,255,255,0.45)" }}>{progress.progress_pct}% collected from {progress.community_size} community members</span>
            <span style={{ color: progress.remaining > 0 ? "#F97316" : "#22C55E", fontWeight:600 }}>
              {progress.remaining > 0 ? `₦${fmt(progress.remaining)} remaining` : "Fully funded ✓"}
            </span>
          </div>

          {/* Payout breakdown if completed */}
          {payout && (
            <div style={{ marginTop:16, paddingTop:16, borderTop:"1px solid rgba(255,255,255,0.06)" }}>
              <div style={{ fontSize:12, fontWeight:700, color:"rgba(255,255,255,0.4)", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:10 }}>Payout Breakdown</div>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
                {[
                  { label:"Base pool",         val:`₦${fmt(payout.base_pool_amount)}`,  color:"white"   },
                  { label:"Reputation bonus",   val:`+₦${fmt(payout.reputation_bonus)}`, color:"#22C55E" },
                  { label:"Voluntary boosts",   val:`+₦${fmt(payout.voluntary_boosts)}`, color:"#D4A820" },
                  { label:"Escrow gifts",       val:`+₦${fmt(payout.escrow_gifts)}`,     color:"#8B5CF6" },
                  { label:"Multiplier",         val:`×${payout.reputation_multiplier}`,  color:"#F0C93A" },
                  { label:"Total payout",       val:`₦${fmt(payout.total_payout)}`,      color:"#22C55E" },
                ].map(r => (
                  <div key={r.label} style={{ padding:"8px 10px", background:"rgba(255,255,255,0.03)", borderRadius:8 }}>
                    <div style={{ fontSize:11, color:"rgba(255,255,255,0.35)", marginBottom:2 }}>{r.label}</div>
                    <div style={{ fontSize:14, fontWeight:700, color:r.color }}>{r.val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Contributors / Gifters Wall */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(300px, 1fr))", gap:16 }}>

        {/* Who contributed */}
        <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"22px" }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:16 }}>
            <Gift size={16} color="#D4A820" strokeWidth={2} />
            <span style={{ fontSize:13, fontWeight:700, color:"rgba(255,255,255,0.4)", textTransform:"uppercase", letterSpacing:"0.08em" }}>
              Gifters Wall ({contributions.filter(c => c.type !== "defaulted").length})
            </span>
          </div>

          {contributions.length === 0 ? (
            <div style={{ textAlign:"center", padding:"28px 0" }}>
              <Gift size={32} color="rgba(255,255,255,0.1)" strokeWidth={1} style={{ marginBottom:8 }} />
              <div style={{ fontSize:13, color:"rgba(255,255,255,0.3)" }}>
                No contributions recorded yet.{isBDay ? " Check back as the day progresses." : ""}
              </div>
            </div>
          ) : (
            contributions.map((c, i) => {
              const roleColor = ROLE_COLORS[(c.profiles as any)?.role] || "#888";
              const isIn = ["mandatory","escrow","reserve"].includes(c.type);
              return (
                <div key={c.id} style={{ display:"flex", alignItems:"center", gap:12, padding:"11px 0", borderBottom: i < contributions.length-1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                  <div style={{ width:36, height:36, borderRadius:"50%", background:`${roleColor}22`, border:`1px solid ${roleColor}44`, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:14, color:roleColor, flexShrink:0 }}>
                    {(c.profiles as any)?.full_name?.[0]?.toUpperCase() || "?"}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13, fontWeight:600, color:"white", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      {(c.profiles as any)?.full_name || "Community member"}
                    </div>
                    <div style={{ display:"flex", alignItems:"center", gap:6, marginTop:2 }}>
                      <span style={{ fontSize:10, fontWeight:700, padding:"1px 6px", borderRadius:99, background:`${roleColor}18`, color:roleColor, border:`1px solid ${roleColor}33`, textTransform:"capitalize" }}>
                        {(c.profiles as any)?.role || "member"}
                      </span>
                      {c.gift_label && (
                        <span style={{ fontSize:10, fontWeight:700, padding:"1px 6px", borderRadius:99, background:`${LABEL_COLORS[c.gift_label] || "#888"}18`, color:LABEL_COLORS[c.gift_label] || "#888", border:`1px solid ${LABEL_COLORS[c.gift_label] || "#888"}33` }}>
                          {c.gift_label}
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ textAlign:"right", flexShrink:0 }}>
                    <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:14, color:"#22C55E" }}>
                      ₦{Number(c.amount).toLocaleString("en-NG")}
                    </div>
                    <div style={{ fontSize:10, color:"rgba(255,255,255,0.3)", textTransform:"capitalize" }}>{c.type}</div>
                  </div>
                </div>
              );
            })
          )}

          {/* Contribute button */}
          {!isOwn && (
            <Link
              href={`/dashboard/contribute?recipient=${userId}`}
              style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:8, marginTop:16, padding:"11px", borderRadius:12, background:"linear-gradient(135deg,#D4A820,#F0C93A)", color:"#050D18", textDecoration:"none", fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:14 }}
            >
              <Gift size={15} strokeWidth={2.5} /> Contribute now
            </Link>
          )}
        </div>

        {/* Birthday wishes */}
        <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"22px" }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:16 }}>
            <Heart size={16} color="#EF4444" strokeWidth={2} />
            <span style={{ fontSize:13, fontWeight:700, color:"rgba(255,255,255,0.4)", textTransform:"uppercase", letterSpacing:"0.08em" }}>
              Birthday Wishes ({wishes.length})
            </span>
          </div>

          {wishes.length === 0 ? (
            <div style={{ textAlign:"center", padding:"28px 0" }}>
              <Heart size={32} color="rgba(255,255,255,0.1)" strokeWidth={1} style={{ marginBottom:8 }} />
              <div style={{ fontSize:13, color:"rgba(255,255,255,0.3)" }}>No wishes yet. Be the first!</div>
            </div>
          ) : (
            wishes.map((w, i) => (
              <div key={w.id} style={{ padding:"12px 0", borderBottom: i < wishes.length-1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                  <div style={{ width:28, height:28, borderRadius:"50%", background:`${ROLE_COLORS[(w.profiles as any)?.role] || "#888"}22`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontFamily:"Syne, sans-serif", fontWeight:800, color:ROLE_COLORS[(w.profiles as any)?.role] || "#888" }}>
                    {(w.profiles as any)?.full_name?.[0]?.toUpperCase() || "?"}
                  </div>
                  <div>
                    <span style={{ fontSize:12, fontWeight:700, color:"white" }}>{(w.profiles as any)?.full_name}</span>
                    <span style={{ fontSize:11, color:"rgba(255,255,255,0.35)", marginLeft:6 }}>
                      {new Date(w.created_at).toLocaleDateString("en-NG", { day:"numeric", month:"short" })}
                    </span>
                  </div>
                </div>
                <p style={{ fontSize:13, color:"rgba(255,255,255,0.65)", lineHeight:1.6, margin:0, paddingLeft:36 }}>
                  "{w.message}"
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}