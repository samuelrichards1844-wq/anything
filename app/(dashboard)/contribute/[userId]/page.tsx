"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import RoleBadge from "@/components/RoleBadge";
import HealthScoreWidget from "@/components/HealthScoreWidget";
import { ArrowLeft, CheckCircle, AlertCircle } from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";
import Link from "next/link";

interface RecipientProfile {
  id: string;
  full_name: string;
  role: string;
  account_health: number;
  date_of_birth: string;
  community_id: string;
  is_verified: boolean;
}

interface Progress {
  birthday_date: string | null;
  is_active: boolean;
  collected_amount: number;
  target_amount: number;
  voluntary_gifts: number;
}

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const bd = new Date(dateStr);
  const now = new Date();
  const diff = Math.ceil((new Date(bd.getFullYear(), bd.getMonth(), bd.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
  return diff;
}

export default function ContributePage() {
  const params   = useParams();
  const router   = useRouter();
  const supabase = createClient();
  const userId   = params.userId as string;

  const [recipient,  setRecipient]  = useState<RecipientProfile | null>(null);
  const [progress,   setProgress]   = useState<Progress | null>(null);
  const [myBalance,  setMyBalance]  = useState(0);
  const [loading,    setLoading]    = useState(true);
  const [amount,     setAmount]     = useState("");
  const [message,    setMessage]    = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result,     setResult]     = useState<{ success: boolean; txn_id?: string; error?: string } | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/"); return; }

      const [{ data: recData }, { data: myData }, { data: prog }] = await Promise.all([
        supabase.from("profiles")
          .select("id,full_name,role,account_health,date_of_birth,community_id,is_verified")
          .eq("id", userId)
          .single(),
        supabase.from("profiles").select("wallet_balance").eq("id", user.id).single(),
        supabase.from("birthday_progress")
          .select("birthday_date,is_active,collected_amount,target_amount,voluntary_gifts")
          .eq("user_id", userId)
          .eq("birthday_year", new Date().getFullYear())
          .maybeSingle(),
      ]);

      setRecipient(recData as RecipientProfile);
      setMyBalance(Number(myData?.wallet_balance || 0));
      setProgress(prog as Progress | null);
      setLoading(false);
    }
    load();
  }, [userId]);

  const parsedAmount  = parseFloat(amount) || 0;
  const surcharge     = parsedAmount > 0 ? Math.round(parsedAmount * 0.04 * 100) / 100 : 0;
  const totalCharged  = parsedAmount + surcharge;
  const isInsufficient = totalCharged > myBalance;
  const daysLeft      = daysUntil(progress?.birthday_date || null);
  const isHighStanding = (recipient?.account_health || 0) >= 95;

  async function handleSubmit() {
    if (!parsedAmount || parsedAmount < 100) return;
    setSubmitting(true);
    setResult(null);

    try {
      const res  = await fetch("/api/contribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient_id: userId, amount: parsedAmount, message: message || undefined }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setResult({ success: true, txn_id: data.txn_id });
        setMyBalance(b => b - data.total_charged);
        setAmount("");
        setMessage("");
      } else {
        setResult({ success: false, error: data.error || "Something went wrong" });
      }
    } catch (e: any) {
      setResult({ success: false, error: String(e) });
    } finally {
      setSubmitting(false);
    }
  }

  const INPUT: React.CSSProperties = {
    width: "100%", padding: "13px 16px", borderRadius: 12,
    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
    fontSize: 16, color: "var(--text-primary, white)", outline: "none",
    fontFamily: "DM Sans, sans-serif", boxSizing: "border-box",
  };
  const LABEL: React.CSSProperties = {
    fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.45)",
    display: "block", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.08em",
  };

  if (loading) return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 400, flexDirection: "column", gap: 10 }}>
      <Spinner size={28} />
      <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "DM Sans, sans-serif" }}>Loading…</div>
    </div>
  );

  if (!recipient) return (
    <div style={{ textAlign: "center", padding: 60, color: "rgba(255,255,255,0.35)" }}>
      Member not found.
    </div>
  );

  if (!progress?.is_active) return (
    <div style={{ maxWidth: 500, margin: "0 auto", textAlign: "center", padding: 60 }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>🔒</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary, white)", marginBottom: 8, fontFamily: "Syne, sans-serif" }}>
        Window Not Open
      </div>
      <div style={{ color: "rgba(255,255,255,0.4)", marginBottom: 24, fontSize: 14 }}>
        {recipient.full_name}&apos;s birthday contribution window is not currently open.
        {daysLeft !== null && daysLeft > 0 && ` It opens in ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`}
      </div>
      <Link href="/community/birthdays" style={{ color: "#D4A820", textDecoration: "none", fontWeight: 700 }}>
        ← View all birthdays
      </Link>
    </div>
  );

  return (
    <div style={{ maxWidth: 540, margin: "0 auto", color: "var(--text-primary, white)" }}>
      <style>{`
        [data-theme="light"] .contrib-card { background: rgba(0,0,0,0.02) !important; border-color: rgba(13,22,48,0.08) !important; }
        [data-theme="light"] .contrib-input { background: rgba(0,0,0,0.04) !important; border-color: rgba(13,22,48,0.1) !important; }
        @media (max-width: 768px) { input, textarea { font-size: 16px !important; } }
      `}</style>

      {/* Back */}
      <Link href="/community/birthdays" style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        fontSize: 13, color: "rgba(255,255,255,0.45)", textDecoration: "none",
        marginBottom: 20, fontWeight: 600,
      }}>
        <ArrowLeft size={14} />
      </Link>

      {/* Recipient card */}
      <div className="contrib-card" style={{
        background: isHighStanding ? "rgba(212,168,32,0.05)" : "rgba(255,255,255,0.03)",
        border: isHighStanding ? "1px solid rgba(212,168,32,0.3)" : "1px solid rgba(255,255,255,0.07)",
        borderRadius: 20, padding: "24px", marginBottom: 20,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 16 }}>
          {/* Avatar */}
          <div style={{
            width: 60, height: 60, borderRadius: "50%", flexShrink: 0,
            background: "linear-gradient(135deg,#D4A820,#F0C93A)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 24, color: "#0A1628",
          }}>
            {recipient.full_name[0]?.toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 800, fontFamily: "Syne, sans-serif", color: "var(--text-primary, white)", marginBottom: 4 }}>
              {recipient.full_name}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <RoleBadge role={recipient.role} size="sm" />
              {isHighStanding && (
                <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 99,
                  background: "rgba(212,168,32,0.15)", color: "#F0C93A",
                  border: "1px solid rgba(212,168,32,0.3)", fontWeight: 700 }}>
                  ⭐ High Standing Member
                </span>
              )}
            </div>
          </div>
          <HealthScoreWidget score={recipient.account_health || 60} size={72} />
        </div>

        {/* Progress summary */}
        <div style={{ background: "rgba(255,255,255,0.03)", borderRadius: 12, padding: "14px 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, fontSize: 12 }}>
            <span style={{ color: "rgba(255,255,255,0.4)" }}>
              🎂 {daysLeft === 0 ? "Birthday Today!" : `Birthday in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`}
            </span>
            <span style={{ color: "#22C55E", fontWeight: 700 }}>
              ₦{Number(progress.collected_amount + (progress.voluntary_gifts || 0)).toLocaleString("en-NG")} raised
            </span>
          </div>
          <div style={{ height: 6, background: "rgba(255,255,255,0.06)", borderRadius: 99, overflow: "hidden" }}>
            <div style={{
              height: "100%",
              width: progress.target_amount > 0
                ? `${Math.min(100, ((progress.collected_amount + (progress.voluntary_gifts || 0)) / progress.target_amount) * 100)}%`
                : "0%",
              background: isHighStanding ? "linear-gradient(90deg,#D4A820,#F0C93A)" : "linear-gradient(90deg,#1A8FBF,#22C55E)",
              borderRadius: 99, transition: "width 1s",
            }} />
          </div>
        </div>
      </div>

      {/* Contribution form */}
      <div className="contrib-card" style={{
        background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
        borderRadius: 20, padding: "24px",
      }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary, white)", marginBottom: 20, fontFamily: "Syne, sans-serif" }}>
          🎁 Send your contribution
        </div>

        {result?.success ? (
          <div style={{ textAlign: "center", padding: "20px 0" }}>
            <CheckCircle size={48} color="#22C55E" style={{ marginBottom: 12 }} />
            <div style={{ fontSize: 18, fontWeight: 800, color: "#22C55E", fontFamily: "Syne, sans-serif", marginBottom: 8 }}>
              Contribution sent!
            </div>
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", marginBottom: 4 }}>
              Ref: <span style={{ color: "#F0C93A", fontFamily: "monospace" }}>{result.txn_id}</span>
            </div>
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)", marginBottom: 20 }}>
              Your wallet has been debited ₦{(parsedAmount + surcharge).toLocaleString("en-NG")} (₦{parsedAmount.toLocaleString("en-NG")} contribution + ₦{surcharge.toLocaleString("en-NG")} surcharge).
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <button onClick={() => setResult(null)} style={{
                padding: "10px 20px", borderRadius: 10, border: "none", cursor: "pointer",
                background: "rgba(255,255,255,0.08)", color: "var(--text-primary, white)",
                fontWeight: 600, fontSize: 13, fontFamily: "DM Sans, sans-serif",
              }}>
                Contribute Again
              </button>
              <Link href="/community/birthdays" style={{
                padding: "10px 20px", borderRadius: 10, textDecoration: "none",
                background: "rgba(212,168,32,0.12)", color: "#F0C93A",
                border: "1px solid rgba(212,168,32,0.25)", fontWeight: 600, fontSize: 13,
                fontFamily: "DM Sans, sans-serif", display: "inline-block",
              }}>
                View Birthdays
              </Link>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {/* Amount */}
            <div>
              <label style={LABEL}>Contribution Amount (₦)</label>
              <div style={{ position: "relative" }}>
                <span style={{
                  position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)",
                  color: "rgba(255,255,255,0.4)", fontWeight: 700, pointerEvents: "none",
                }}>₦</span>
                <input
                  className="contrib-input"
                  type="number"
                  min={100}
                  step={50}
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder="1,000"
                  style={{ ...INPUT, paddingLeft: 30 }}
                />
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.3)", marginTop: 4 }}>
                Minimum ₦100
              </div>
            </div>

            {/* Surcharge breakdown */}
            {parsedAmount > 0 && (
              <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, padding: "14px 16px" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 10 }}>
                  Payment Breakdown
                </div>
                {[
                  { label: `${recipient.full_name} receives`,  val: `₦${parsedAmount.toLocaleString("en-NG")}`,   color: "#22C55E" },
                  { label: "Community reserve (4% surcharge)", val: `₦${surcharge.toLocaleString("en-NG")}`,     color: "#D4A820" },
                  { label: "Total you pay",                    val: `₦${totalCharged.toLocaleString("en-NG")}`, color: "var(--text-primary, white)" },
                ].map(r => (
                  <div key={r.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 0", fontSize: 13 }}>
                    <span style={{ color: "rgba(255,255,255,0.5)" }}>{r.label}</span>
                    <span style={{ fontWeight: 700, color: r.color, fontFamily: "Syne, sans-serif" }}>{r.val}</span>
                  </div>
                ))}
                {isInsufficient && (
                  <div style={{ marginTop: 10, fontSize: 12, color: "#FCA5A5", display: "flex", alignItems: "center", gap: 6 }}>
                    <AlertCircle size={12} /> Insufficient balance. Your wallet has ₦{myBalance.toLocaleString("en-NG")}.
                  </div>
                )}
              </div>
            )}

            {/* Message */}
            <div>
              <label style={LABEL}>Birthday Message (optional)</label>
              <textarea
                className="contrib-input"
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder={`Say something nice to ${recipient.full_name.split(" ")[0]}…`}
                maxLength={200}
                rows={3}
                style={{ ...INPUT, resize: "vertical" } as React.CSSProperties}
              />
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.25)", textAlign: "right", marginTop: 4 }}>{message.length}/200</div>
            </div>

            {/* Wallet balance */}
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textAlign: "right" }}>
              Wallet balance: <span style={{ color: myBalance > totalCharged ? "#22C55E" : "#F97316", fontWeight: 700 }}>
                ₦{myBalance.toLocaleString("en-NG")}
              </span>
            </div>

            {result?.error && (
              <div style={{ padding: "12px 16px", borderRadius: 10, background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", fontSize: 13, color: "#FCA5A5", display: "flex", gap: 8, alignItems: "center" }}>
                <AlertCircle size={14} /> {result.error}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting || parsedAmount < 100 || isInsufficient}
              style={{
                padding: "14px", borderRadius: 12, border: "none", cursor: submitting || parsedAmount < 100 || isInsufficient ? "not-allowed" : "pointer",
                background: parsedAmount >= 100 && !isInsufficient ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.08)",
                color: parsedAmount >= 100 && !isInsufficient ? "#0A1628" : "rgba(255,255,255,0.3)",
                fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15,
                transition: "all 0.2s", opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? "Processing…" : parsedAmount >= 100 ? `Contribute ₦${totalCharged.toLocaleString("en-NG")} →` : "Enter an amount to continue"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
