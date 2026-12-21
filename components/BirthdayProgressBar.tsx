"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

interface Props {
  userId: string;          // birthday person's id
  userName?: string;
  userHealth?: number;     // to show high-standing perks
  compact?: boolean;       // narrower layout for lists
  viewerVerified?: boolean; // when false, replace contribute button with verify prompt
}

interface Progress {
  target_amount:    number;
  collected_amount: number;
  voluntary_gifts:  number;
  percentage:       number;
  is_active:        boolean;
  window_opens_at:  string | null;
  birthday_date:    string | null;
}

export default function BirthdayProgressBar({ userId, userName, userHealth = 0, compact = false, viewerVerified = true }: Props) {
  const supabase                  = createClient();
  const [progress, setProgress]   = useState<Progress | null>(null);
  const [loading, setLoading]     = useState(true);

  const isHighStanding = userHealth >= 95;
  const barColor       = isHighStanding ? "linear-gradient(90deg,#D4A820,#F0C93A)" : "linear-gradient(90deg,#1A8FBF,#22C55E)";

  async function fetchProgress() {
    const { data } = await supabase
      .from("birthday_progress")
      .select("target_amount,collected_amount,voluntary_gifts,is_active,window_opens_at,birthday_date")
      .eq("user_id", userId)
      .eq("birthday_year", new Date().getFullYear())
      .maybeSingle();

    if (data) {
      const total = (data.collected_amount || 0) + (data.voluntary_gifts || 0);
      const pct   = data.target_amount > 0 ? Math.min(100, (total / data.target_amount) * 100) : 0;
      setProgress({ ...data, percentage: Math.round(pct * 10) / 10 });
    } else {
      setProgress(null);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchProgress();

    const channel = supabase
      .channel(`birthday_progress_${userId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "birthday_progress",
        filter: `user_id=eq.${userId}`,
      }, fetchProgress)
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId]);

  if (loading || !progress?.is_active) return null;

  const daysLeft = progress.birthday_date
    ? Math.max(0, Math.ceil((new Date(progress.birthday_date).getTime() - Date.now()) / 86400000))
    : null;

  const total = (progress.collected_amount || 0) + (progress.voluntary_gifts || 0);

  return (
    <div style={{
      borderRadius: compact ? 12 : 16,
      border: isHighStanding ? "1px solid rgba(212,168,32,0.5)" : "1px solid var(--border-default)",
      background: isHighStanding ? "rgba(212,168,32,0.06)" : "var(--bg-card)",
      padding: compact ? "14px 16px" : "20px 22px",
      position: "relative", overflow: "hidden",
    }}>
      {isHighStanding && (
        <div style={{
          position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
          background: "linear-gradient(135deg, rgba(212,168,32,0.04) 0%, transparent 60%)",
          pointerEvents: "none",
        }} />
      )}

      <div style={{ position: "relative", zIndex: 1 }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: compact ? 14 : 15, fontWeight: 700, color: "var(--text-primary, white)", fontFamily: "system-ui, -apple-system, sans-serif" }}>
                🎂 {userName ? `${userName}'s Birthday` : "Birthday"} Payout
              </span>
              {isHighStanding && (
                <span style={{
                  fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                  background: "rgba(212,168,32,0.15)", color: "#F0C93A",
                  border: "1px solid rgba(212,168,32,0.35)",
                }}>
                  ⭐ High Standing Member
                </span>
              )}
            </div>
            {daysLeft !== null && (
              <div style={{ fontSize: 12, color: daysLeft === 0 ? "#F0C93A" : "var(--text-muted)", marginTop: 3 }}>
                {daysLeft === 0 ? "🎉 Today!" : `In ${daysLeft} day${daysLeft === 1 ? "" : "s"}`}
              </div>
            )}
          </div>

          {viewerVerified ? (
            <Link
              href={`/dashboard/contribute?recipient_id=${userId}`}
              style={{
                display: "inline-flex", alignItems: "center", gap: 6,
                padding: "8px 14px", borderRadius: 99, textDecoration: "none",
                background: isHighStanding ? "rgba(212,168,32,0.15)" : "var(--bg-card-hover)",
                border: isHighStanding ? "1px solid rgba(212,168,32,0.35)" : "1px solid var(--border-default)",
                color: isHighStanding ? "#F0C93A" : "var(--text-primary, white)",
                fontSize: 12, fontWeight: 700, fontFamily: "system-ui, -apple-system, sans-serif",
                whiteSpace: "nowrap",
              }}
            >
              🎁 Contribute
            </Link>
          ) : (
            <Link
              href="/dashboard/profile?tab=Verification"
              style={{
                display: "inline-flex", alignItems: "center", gap: 6,
                padding: "8px 14px", borderRadius: 99, textDecoration: "none",
                background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.2)",
                color: "#D4A820", fontSize: 12, fontWeight: 700, fontFamily: "system-ui, -apple-system, sans-serif",
                whiteSpace: "nowrap",
              }}
            >
              🛡️ Verify to contribute
            </Link>
          )}
        </div>

        {/* Progress bar */}
        <div style={{ marginBottom: 10 }}>
          <div style={{ height: compact ? 8 : 10, background: "var(--border-strong)", borderRadius: 99, overflow: "hidden" }}>
            <div style={{
              height: "100%",
              width: `${progress.percentage}%`,
              background: barColor,
              borderRadius: 99,
              transition: "width 1s ease",
              boxShadow: isHighStanding ? "0 0 12px rgba(212,168,32,0.4)" : "none",
            }} />
          </div>
        </div>

        {/* Stats row */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div style={{ display: "flex", gap: compact ? 12 : 20, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Collected</div>
              <div style={{ fontSize: compact ? 13 : 15, fontWeight: 700, color: "#22C55E", fontFamily: "system-ui, -apple-system, sans-serif" }}>
                ₦{total.toLocaleString("en-NG")}
              </div>
            </div>
            {progress.voluntary_gifts > 0 && (
              <div>
                <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Gifts</div>
                <div style={{ fontSize: compact ? 13 : 15, fontWeight: 700, color: "#D4A820", fontFamily: "system-ui, -apple-system, sans-serif" }}>
                  ₦{Number(progress.voluntary_gifts).toLocaleString("en-NG")}
                </div>
              </div>
            )}
            <div>
              <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Target</div>
              <div style={{ fontSize: compact ? 13 : 15, fontWeight: 700, color: "var(--text-primary, white)", fontFamily: "system-ui, -apple-system, sans-serif" }}>
                ₦{Number(progress.target_amount).toLocaleString("en-NG")}
              </div>
            </div>
          </div>
          <div style={{
            fontSize: compact ? 16 : 20, fontWeight: 800, color: isHighStanding ? "#F0C93A" : "#1A8FBF",
            fontFamily: "system-ui, -apple-system, sans-serif",
          }}>
            {progress.percentage}%
          </div>
        </div>
      </div>
    </div>
  );
}
