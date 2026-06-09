"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import {
  Gift, User, Wallet, MessageSquare,
  CheckCircle, AlertCircle,
  ArrowRight, Calendar, Search, Cake
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";

type Recipient = {
  id: string;
  full_name: string;
  username?: string;
  tier: string;
  role: string;
  wallet_address?: string;
  wallet_balance?: number;
  total_received?: number;
  date_of_birth?: string;
  community_id?: string;
  is_verified: boolean;
};

const CURRENCIES = [
  { id:"ngn",  label:"NGN",   symbol:"₦",     color:"#22C55E" },
  { id:"cely", label:"$CELY", symbol:"CELY",  color:"#D4A820" },
  { id:"usdt", label:"USDT",  symbol:"$",     color:"#26A17B" },
];

function daysUntil(dob?: string): number | null {
  if (!dob) return null;
  const today = new Date();
  const b = new Date(dob);
  const next = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function isBirthdayToday(dob?: string): boolean {
  if (!dob) return false;
  const t = new Date(), b = new Date(dob);
  return t.getMonth() === b.getMonth() && t.getDate() === b.getDate();
}

function isInContributionWindow(dob?: string): boolean {
  const d = daysUntil(dob);
  if (d === null) return false;
  return d <= 3 || d === 0;
}

export default function ContributePage() {
  const supabase     = useSearchParams();
  const searchParams = useSearchParams();
  const router       = useRouter();
  const sb           = createClient();

  const [me,          setMe]          = useState<any | null>(null);
  const [recipient,   setRecipient]   = useState<Recipient | null>(null);
  const [username,    setUsername]    = useState(searchParams.get("username") || "");
  const [walletAddr,  setWalletAddr]  = useState("");
  const [amount,      setAmount]      = useState("");
  const [message,     setMessage]     = useState("");
  const [currency,    setCurrency]    = useState("ngn");
  const [isManual,    setIsManual]    = useState(false);
  const [searching,   setSearching]   = useState(false);
  const [searchErr,   setSearchErr]   = useState("");
  const [submitting,  setSubmitting]  = useState(false);
  const [success,     setSuccess]     = useState(false);
  const [error,       setError]       = useState("");
  const [txResult,    setTxResult]    = useState<{ transaction_id?: string; total_charged?: number; surcharge?: number } | null>(null);

  const preId = searchParams.get("recipient");

  useEffect(() => {
    async function load() {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      const { data } = await sb.from("profiles").select("*").eq("id", user.id).single();
      if (data) setMe(data);

      // Pre-fill from query param
      if (preId) {
        const { data: rec } = await sb
          .from("profiles")
          .select("id, full_name, username, tier, role, wallet_address, wallet_balance, total_received, date_of_birth, community_id, is_verified")
          .eq("id", preId)
          .single();
        if (rec) {
          setRecipient(rec as Recipient);
          setWalletAddr(rec.wallet_address || "");
          setUsername(rec.username || "");
        }
      }
    }
    load();
  }, []);

  async function lookupRecipient() {
    if (!username.trim()) return;
    setSearching(true);
    setSearchErr("");
    setRecipient(null);

    const q = username.trim().replace("@", "");
    const { data, error } = await sb
      .from("profiles")
      .select("id, full_name, username, tier, role, wallet_address, wallet_balance, total_received, date_of_birth, community_id, is_verified")
      .eq("username", q)
      .single();

    if (error || !data) {
      setSearchErr(`No user found with username @${q}`);
      setSearching(false);
      return;
    }

    const found = data as Recipient;

    // Verify same community
    if (me?.community_id && found.community_id !== me.community_id) {
      setSearchErr(`@${q} is not in your community. Contributions are only between community members.`);
      setSearching(false);
      return;
    }

    setRecipient(found);
    setWalletAddr(found.wallet_address || "");
    setSearching(false);
  }

  async function handleSubmit() {
    if (!me || !recipient || !amount) return;
    setSubmitting(true);
    setError("");

    const amt = Number(amount);
    if (amt <= 0) { setError("Amount must be greater than 0."); setSubmitting(false); return; }

    // Verify wallet address matches recipient (for NGN)
    if (currency === "ngn" && recipient.wallet_address && walletAddr && walletAddr !== recipient.wallet_address) {
      setError("The wallet address does not match this user's registered address.");
      setSubmitting(false);
      return;
    }

    // NGN contributions go through the atomic DB function via API
    if (currency === "ngn") {
      const res = await fetch("/api/contributions/submit", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ recipient_id: recipient.id, amount: amt, message: message.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Contribution failed. Please try again.");
        setSubmitting(false);
        return;
      }
      setTxResult({ transaction_id: data.transaction_id, total_charged: data.total_charged, surcharge: data.surcharge });
      setMe((prev: any) => prev ? { ...prev, wallet_balance: Math.max((prev.wallet_balance || 0) - data.total_charged, 0) } : prev);
    } else {
      // Non-NGN: simple direct DB write (demo path)
      await sb.from("transactions").insert({
        user_id: me.id, type: "contribution",
        amount: amt, cely_amount: 50,
        description: `Birthday contribution for ${recipient.full_name}`,
        status: "completed",
      });
    }

    setSubmitting(false);
    setSuccess(true);
  }

  const days       = recipient ? daysUntil(recipient.date_of_birth) : null;
  const isBDay     = recipient ? isBirthdayToday(recipient.date_of_birth) : false;
  const inWindow   = recipient ? isInContributionWindow(recipient.date_of_birth) : false;
  const tierMin    = { starter:1000, standard:5000, premium:10000, elite:25000 }[(me?.tier || "starter") as "starter" | "standard" | "premium" | "elite"] || 1000;
  const tierMax    = { starter:4999, standard:9999, premium:24999, elite:99999 }[(me?.tier || "starter") as "starter" | "standard" | "premium" | "elite"] || 4999;

  const goldText: React.CSSProperties = {
    background:"linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", backgroundClip:"text",
  };
  const INPUT: React.CSSProperties = {
    width:"100%", padding:"13px 16px",
    background:"var(--bg-input)", border:"1px solid var(--border-strong)",
    borderRadius:12, fontSize:15, color:"var(--text-primary)", outline:"none",
    fontFamily:"DM Sans, sans-serif", transition:"border-color 0.2s",
  };
  const LABEL: React.CSSProperties = {
    fontSize:12, fontWeight:700, color:"var(--text-muted)",
    display:"block", marginBottom:8, textTransform:"uppercase", letterSpacing:"0.08em",
  };

  return (
    <div style={{ color:"var(--text-primary)" }}>
      <div style={{ marginBottom:28 }}>
        <h1 style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:"clamp(22px,4vw,32px)", color:"var(--text-primary)", marginBottom:6 }}>
          <span style={goldText}>Contribute</span> for a Birthday
        </h1>
        <p style={{ color:"var(--text-muted)", fontSize:14 }}>
          Send a birthday contribution to a community member. Both wallet address and username are required for verification.
        </p>
      </div>

      {success ? (
        <div style={{ maxWidth:520, background:"rgba(34,197,94,0.06)", border:"1px solid rgba(34,197,94,0.2)", borderRadius:20, padding:"48px 32px", textAlign:"center" }}>
          <CheckCircle size={56} color="#22C55E" strokeWidth={1.5} style={{ marginBottom:16 }} />
          <h2 style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:24, color:"var(--text-primary)", marginBottom:8 }}>Contribution sent!</h2>
          <p style={{ color:"var(--text-muted)", fontSize:15, lineHeight:1.7, marginBottom:8 }}>
            ₦{Number(amount).toLocaleString("en-NG")} contributed for {recipient?.full_name}&apos;s birthday.
            {txResult?.total_charged && (
              <> Total charged: ₦{Number(txResult.total_charged).toLocaleString("en-NG")} <span style={{ color:"var(--text-disabled)", fontSize:12 }}>(incl. 4% reserve)</span></>
            )}
          </p>
          {txResult?.transaction_id && (
            <p style={{ color:"var(--text-disabled)", fontSize:12, marginBottom:8, fontFamily:"monospace" }}>
              Ref: {txResult.transaction_id}
            </p>
          )}
          <p style={{ color:"#F0C93A", fontSize:13, fontWeight:700, marginBottom:28 }}>+100 $CELY earned</p>
          <div style={{ display:"flex", gap:10, justifyContent:"center" }}>
            <Link href="/dashboard/birthdays" style={{ padding:"11px 24px", borderRadius:12, background:"linear-gradient(135deg,#D4A820,#F0C93A)", color:"#050D18", fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:14, textDecoration:"none" }}>
              View birthdays
            </Link>
            <button onClick={() => { setSuccess(false); setTxResult(null); setAmount(""); setMessage(""); }} style={{ padding:"11px 24px", borderRadius:12, background:"var(--bg-card)", outline:"1px solid var(--border-strong)", color:"var(--text-secondary)", fontSize:14, fontWeight:600, border:"none", cursor:"pointer" }}>
              Contribute again
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(300px, 1fr))", gap:20 }}>

          {/* Left — Form */}
          <div style={{ background:"var(--bg-card)", border:"1px solid var(--border-default)", borderRadius:16, padding:"28px" }}>

            {error && (
              <div style={{ marginBottom:16, padding:"12px 16px", background:"rgba(239,68,68,0.1)", border:"1px solid rgba(239,68,68,0.25)", borderRadius:10, fontSize:13, color:"#FCA5A5", display:"flex", gap:8, alignItems:"flex-start" }}>
                <AlertCircle size={15} style={{ flexShrink:0, marginTop:1 }} />
                {error}
              </div>
            )}

            {/* Username lookup */}
            <div style={{ marginBottom:18 }}>
              <label style={LABEL}>Username <span style={{ color:"#EF4444" }}>*</span></label>
              <div style={{ display:"flex", gap:8 }}>
                <div style={{ position:"relative", flex:1 }}>
                  <span style={{ position:"absolute", left:14, top:"50%", transform:"translateY(-50%)", color:"var(--text-disabled)", fontSize:15, pointerEvents:"none" }}>@</span>
                  <input
                    style={{ ...INPUT, paddingLeft:28 }}
                    type="text"
                    placeholder="community_username"
                    value={username}
                    onChange={e => { setUsername(e.target.value.replace("@","")); setRecipient(null); setSearchErr(""); }}
                    onKeyDown={e => e.key === "Enter" && lookupRecipient()}
                  />
                </div>
                <button
                  onClick={lookupRecipient}
                  disabled={searching || !username.trim()}
                  style={{ padding:"0 16px", borderRadius:12, border:"none", cursor:"pointer", background:"rgba(212,168,32,0.12)", outline:"1px solid rgba(212,168,32,0.25)", color:"#F0C93A", transition:"all 0.2s", flexShrink:0 }}
                >
                  {searching ? <Spinner size={16} color="#F0C93A" /> : <Search size={16} />}
                </button>
              </div>
              {searchErr && <div style={{ fontSize:12, color:"#EF4444", marginTop:6 }}>{searchErr}</div>}
            </div>

            {/* Wallet address */}
            <div style={{ marginBottom:18 }}>
              <label style={LABEL}>Wallet address <span style={{ color:"#EF4444" }}>*</span></label>
              <input
                style={INPUT}
                type="text"
                placeholder="Recipient's Celeray wallet address"
                value={walletAddr}
                onChange={e => setWalletAddr(e.target.value)}
              />
              <div style={{ fontSize:11, color:"var(--text-disabled)", marginTop:5 }}>
                This must match the wallet address registered on the recipient's profile.
              </div>
            </div>

            {/* Currency */}
            <div style={{ marginBottom:18 }}>
              <label style={LABEL}>Currency</label>
              <div style={{ display:"flex", gap:8 }}>
                {CURRENCIES.map(c => (
                  <button
                    key={c.id}
                    onClick={() => setCurrency(c.id)}
                    style={{
                      flex:1, padding:"10px 8px", borderRadius:10, border:"none", cursor:"pointer",
                      background: currency === c.id ? `${c.color}18` : "var(--bg-card)",
                      outline: `2px solid ${currency === c.id ? c.color : "var(--border-default)"}`,
                      transition:"all 0.2s",
                    }}
                  >
                    <div style={{ fontSize:13, fontWeight:700, color: currency === c.id ? c.color : "white" }}>{c.label}</div>
                    {currency === c.id && me && (
                      <div style={{ fontSize:10, color: `${c.color}99`, marginTop:2 }}>
                        {c.id === "ngn" ? `₦${(me.wallet_balance||0).toLocaleString("en-NG")}` :
                         c.id === "cely" ? `${(me.cely_balance||0).toLocaleString()} $CELY` : "0.00"}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Amount */}
            <div style={{ marginBottom:18 }}>
              <label style={LABEL}>Amount</label>
              <div style={{ position:"relative" }}>
                <span style={{ position:"absolute", left:14, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)", fontSize:15, pointerEvents:"none" }}>
                  {CURRENCIES.find(c => c.id === currency)?.symbol}
                </span>
                <input
                  style={{ ...INPUT, paddingLeft:currency === "cely" ? 60 : 28 }}
                  type="number"
                  placeholder={`${tierMin.toLocaleString()} – ${tierMax.toLocaleString()}`}
                  value={amount}
                  min={tierMin}
                  onChange={e => setAmount(e.target.value)}
                />
              </div>

              {/* Quick amounts */}
              <div style={{ display:"flex", gap:6, marginTop:8, flexWrap:"wrap" }}>
                {[tierMin, Math.round((tierMin+tierMax)/2), tierMax].map(n => (
                  <button key={n} onClick={() => setAmount(n.toString())} style={{
                    padding:"4px 10px", borderRadius:8, border:"none", cursor:"pointer", fontSize:11, fontWeight:700,
                    background: amount === n.toString() ? "rgba(212,168,32,0.12)" : "var(--bg-card)",
                    color: amount === n.toString() ? "#F0C93A" : "var(--text-muted)",
                    outline: amount === n.toString() ? "1px solid rgba(212,168,32,0.25)" : "1px solid var(--border-default)",
                  }}>
                    {currency === "ngn" ? "₦" : ""}{n.toLocaleString("en-NG")}
                  </button>
                ))}
              </div>

              {me && (
                <div style={{ fontSize:11, color:"var(--text-disabled)", marginTop:6 }}>
                  Your {me.tier} tier range: ₦{tierMin.toLocaleString("en-NG")} – ₦{tierMax.toLocaleString("en-NG")} per birthday
                </div>
              )}
            </div>

            {/* Message */}
            <div style={{ marginBottom:20 }}>
              <label style={LABEL}>Birthday message (optional)</label>
              <textarea
                style={{ ...INPUT, minHeight:80, resize:"vertical" } as React.CSSProperties}
                placeholder={`Write a birthday message for ${recipient?.full_name?.split(" ")[0] || "them"}…`}
                value={message}
                onChange={e => setMessage(e.target.value)}
                maxLength={200}
              />
              <div style={{ fontSize:11, color:"var(--text-disabled)", textAlign:"right", marginTop:3 }}>{message.length}/200</div>
            </div>

            {/* Manual toggle */}
            <div style={{ marginBottom:20, padding:"12px 14px", background:"var(--bg-card)", border:"1px solid var(--border-default)", borderRadius:12, display:"flex", alignItems:"center", justifyContent:"space-between" }}>
              <div>
                <div style={{ fontSize:13, fontWeight:600, color:"var(--text-primary)" }}>Manual payment</div>
                <div style={{ fontSize:11, color:"var(--text-label)" }}>Pay outside the platform and record here</div>
              </div>
              <div
                onClick={() => setIsManual(m => !m)}
                style={{ width:40, height:22, borderRadius:99, cursor:"pointer", background: isManual ? "linear-gradient(90deg,#D4A82088,#D4A820)" : "var(--bg-input)", position:"relative", transition:"all 0.3s" }}
              >
                <div style={{ position:"absolute", top:3, width:16, height:16, borderRadius:"50%", background:"white", left: isManual ? 21 : 3, transition:"left 0.3s" }} />
              </div>
            </div>

            {/* Surcharge breakdown — shown when NGN and amount entered */}
            {currency === "ngn" && amount && Number(amount) > 0 && (
              <div style={{ marginBottom:16, padding:"12px 14px", background:"rgba(212,168,32,0.06)", border:"1px solid rgba(212,168,32,0.15)", borderRadius:10, fontSize:13 }}>
                <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}>
                  <span style={{ color:"var(--text-muted)" }}>Contribution</span>
                  <span style={{ color:"var(--text-primary)", fontWeight:600 }}>₦{Number(amount).toLocaleString("en-NG")}</span>
                </div>
                <div style={{ display:"flex", justifyContent:"space-between", marginBottom:8 }}>
                  <span style={{ color:"var(--text-muted)" }}>4% community reserve</span>
                  <span style={{ color:"#D4A820", fontWeight:600 }}>₦{(Number(amount) * 0.04).toLocaleString("en-NG", { minimumFractionDigits:2, maximumFractionDigits:2 })}</span>
                </div>
                <div style={{ borderTop:"1px solid rgba(212,168,32,0.2)", paddingTop:8, display:"flex", justifyContent:"space-between" }}>
                  <span style={{ color:"var(--text-primary)", fontWeight:700 }}>Total charged</span>
                  <span style={{ color:"var(--text-primary)", fontWeight:800, fontFamily:"Syne, sans-serif" }}>₦{(Number(amount) * 1.04).toLocaleString("en-NG", { minimumFractionDigits:2, maximumFractionDigits:2 })}</span>
                </div>
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting || !recipient || !walletAddr || !amount || Number(amount) <= 0}
              style={{
                width:"100%", padding:"14px", borderRadius:12, border:"none",
                background: recipient && walletAddr && amount && Number(amount) > 0
                  ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card)",
                color: recipient && walletAddr && amount && Number(amount) > 0 ? "#050D18" : "var(--text-disabled)",
                fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:15,
                cursor: submitting ? "not-allowed" : "pointer",
                display:"flex", alignItems:"center", justifyContent:"center", gap:8,
              }}
            >
              {submitting
                ? <><Spinner size={16} color="#050D18" /> Processing…</>
                : <><Gift size={16} strokeWidth={2.5} /> {isManual ? "Record contribution" : "Send contribution"}</>}
            </button>
          </div>

          {/* Right — Recipient preview */}
          <div>
            {!recipient ? (
              <div style={{ background:"var(--bg-card)", border:"1px dashed var(--border-strong)", borderRadius:16, padding:"40px 24px", textAlign:"center" }}>
                <User size={40} color="var(--icon-faint)" strokeWidth={1} style={{ marginBottom:12 }} />
                <div style={{ fontSize:14, color:"var(--text-disabled)", lineHeight:1.7 }}>
                  Enter a username above and click search to find a community member to contribute for.
                </div>
              </div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:14 }}>

                {/* Recipient card */}
                <div style={{
                  background: isBDay ? "rgba(212,168,32,0.08)" : "var(--bg-card)",
                  border: `1px solid ${isBDay ? "rgba(212,168,32,0.3)" : inWindow ? "rgba(249,115,22,0.2)" : "var(--border-default)"}`,
                  borderRadius:16, padding:"22px",
                }}>
                  {isBDay && (
                    <div style={{ fontSize:12, fontWeight:700, color:"#F0C93A", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12, display:"flex", alignItems:"center", gap:6 }}>
                      <Cake size={14} strokeWidth={2.5} />
                      BIRTHDAY TODAY — Contributions active
                    </div>
                  )}
                  {inWindow && !isBDay && (
                    <div style={{ fontSize:12, fontWeight:700, color:"#F97316", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12, display:"flex", alignItems:"center", gap:6 }}>
                      <Calendar size={14} strokeWidth={2.5} />
                      Birthday in {days} days — Contribution window open
                    </div>
                  )}

                  <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:16 }}>
                    <div style={{ width:52, height:52, borderRadius:"50%", background:`linear-gradient(135deg,${({ newcomer:"#888",contributor:"#1A8FBF",reliable:"#22C55E",champion:"#D4A820",odogwu:"#8B5CF6" } as any)[recipient.role] || "#888"},rgba(0,0,0,0.3))`, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:20, color:"var(--text-primary)", flexShrink:0 }}>
                      {recipient.full_name?.[0]?.toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:18, color:"var(--text-primary)", marginBottom:2 }}>
                        {recipient.full_name}
                        {recipient.is_verified && <span style={{ marginLeft:6, fontSize:12, color:"#F0C93A" }}>✓</span>}
                      </div>
                      <div style={{ fontSize:13, color:"var(--text-muted)" }}>@{recipient.username || "no handle"}</div>
                    </div>
                  </div>

                  {[
                    { label:"Tier",     val:`${({ starter:"🌱",standard:"⭐",premium:"💎",elite:"👑" } as any)[recipient.tier]} ${recipient.tier}`, capitalize:true },
                    { label:"Role",     val:recipient.role, capitalize:true },
                    { label:"Birthday", val: days === 0 ? "Today 🎉" : days !== null ? `${days} days away` : "Not set" },
                    { label:"Community", val: recipient.community_id ? "Same community ✓" : "Different community ✗" },
                  ].map(r => (
                    <div key={r.label} style={{ display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid var(--border-subtle)", fontSize:13 }}>
                      <span style={{ color:"var(--text-muted)" }}>{r.label}</span>
                      <span style={{ color:"var(--text-primary)", fontWeight:600, textTransform: r.capitalize ? "capitalize" : "none" }}>{r.val}</span>
                    </div>
                  ))}

                  {!inWindow && !isBDay && (
                    <div style={{ marginTop:12, padding:"10px 12px", background:"var(--bg-card)", borderRadius:10, fontSize:12, color:"var(--text-muted)", lineHeight:1.6 }}>
                      The contribution window opens 3 days before this person's birthday. You can still send a voluntary gift at any time.
                    </div>
                  )}
                </div>

                {/* Summary box */}
                {amount && Number(amount) > 0 && (
                  <div style={{ background:"rgba(212,168,32,0.06)", border:"1px solid rgba(212,168,32,0.15)", borderRadius:16, padding:"18px" }}>
                    <div style={{ fontSize:12, fontWeight:700, color:"#D4A820", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:12 }}>Contribution summary</div>
                    {[
                      { label:"Amount",    val:`${CURRENCIES.find(c=>c.id===currency)?.symbol}${Number(amount).toLocaleString("en-NG")} ${currency !== "ngn" ? currency.toUpperCase() : ""}`.trim() },
                      { label:"For",       val:recipient.full_name },
                      { label:"Type",      val: isManual ? "Manual (external payment)" : "Automatic (wallet debit)" },
                      { label:"$CELY",     val:"+100 $CELY reward" },
                    ].map(r => (
                      <div key={r.label} style={{ display:"flex", justifyContent:"space-between", fontSize:13, marginBottom:6 }}>
                        <span style={{ color:"var(--text-muted)" }}>{r.label}</span>
                        <span style={{ color:"var(--text-primary)", fontWeight:600 }}>{r.val}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}