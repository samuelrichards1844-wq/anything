"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Users, Clock, ArrowLeft, XCircle } from "lucide-react";
import SoundToggle from "./SoundToggle";

export interface ChallengePlayer {
  user_id:    string;
  status:     string;
  name:       string;
  avatarUrl:  string | null;
  final_score: number | null;
  final_rank:  number | null;
}

export interface ChallengeData {
  id:             string;
  game_type_id:   string;
  status:         string;
  game_state:     Record<string, unknown>;
  state_version:  number;
  config:         Record<string, unknown>;
  creator_id:     string;
  title:          string;
  expires_at:     string;
  started_at:     string | null;
  ended_at:       string | null;
  players:        ChallengePlayer[];
}

interface Props {
  challengeId: string;
  userId:      string;
  children: (
    challenge:  ChallengeData,
    myId:       string,
    onAction:   (type: string, payload?: Record<string, unknown>) => Promise<Record<string, unknown>>
  ) => React.ReactNode;
}

const STATUS_LABEL: Record<string, string> = {
  open:        "Waiting for players…",
  locked:      "Starting soon…",
  in_progress: "Game in progress",
  completed:   "Game over",
  cancelled:   "Cancelled",
  expired:     "Expired",
};

export default function GameShell({ challengeId, userId, children }: Props) {
  const router = useRouter();
  const sb     = createClient();

  const [challenge, setChallenge] = useState<ChallengeData | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState<string | null>(null);
  const [leaving,   setLeaving]   = useState(false);

  const fetchState = useCallback(async () => {
    const res = await fetch(`/api/games/${challengeId}/state`);
    if (!res.ok) {
      setError("Could not load game");
      return;
    }
    const data = await res.json();
    setChallenge(data);
    setLoading(false);
  }, [challengeId]);

  useEffect(() => { fetchState(); }, [fetchState]);

  // Realtime events → re-fetch state
  useEffect(() => {
    const channel = sb
      .channel(`game-shell-${challengeId}`)
      .on("postgres_changes", {
        event:  "*",
        schema: "public",
        table:  "game_events",
        filter: `challenge_id=eq.${challengeId}`,
      }, () => { fetchState(); })
      .on("postgres_changes", {
        event:  "UPDATE",
        schema: "public",
        table:  "game_challenges",
        filter: `id=eq.${challengeId}`,
      }, () => { fetchState(); })
      .subscribe();

    return () => { sb.removeChannel(channel); };
  }, [challengeId, fetchState, sb]);

  // Tick every 2s when game is in_progress (drives question timeout)
  useEffect(() => {
    if (!challenge || challenge.status !== "in_progress") return;
    const t = setInterval(async () => {
      await fetch(`/api/games/${challengeId}/tick`, { method: "POST" });
    }, 2000);
    return () => clearInterval(t);
  }, [challengeId, challenge?.status]);

  async function onAction(type: string, payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const res  = await fetch(`/api/games/${challengeId}/action`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ type, payload }),
    });
    const data = await res.json() as Record<string, unknown>;
    if (!res.ok) console.error("[GameShell] action error", data.error);
    await fetchState();
    return { ...data, _ok: res.ok };
  }

  async function handleLeave() {
    setLeaving(true);
    await fetch(`/api/games/${challengeId}/leave`, { method: "POST" });
    router.back();
  }

  if (loading) {
    return (
      <div style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-primary)" }}>
        <Loader2 size={32} color="#8B5CF6" style={{ animation: "spin 1s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error || !challenge) {
    return (
      <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "var(--bg-primary)", padding: 24 }}>
        <XCircle size={40} color="var(--text-muted)" strokeWidth={1.5} style={{ marginBottom: 14 }} />
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>{error ?? "Game not found"}</div>
        <button onClick={() => router.back()} style={{ padding: "10px 20px", borderRadius: 10, border: "none", background: "#8B5CF6", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
          Go Back
        </button>
      </div>
    );
  }

  const activePlayers = challenge.players.filter(p => p.status !== "left");
  const isOver        = ["completed", "cancelled", "expired"].includes(challenge.status);

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg-primary)", display: "flex", flexDirection: "column" }}>
      {/* ── Header ── */}
      <div style={{
        display: "flex", alignItems: "center", gap: 12,
        padding: "14px 16px", borderBottom: "1px solid var(--border-subtle)",
        background: "var(--bg-secondary)",
      }}>
        <button
          onClick={() => router.back()}
          style={{ width: 34, height: 34, borderRadius: 9, border: "none", background: "var(--bg-card)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
        >
          <ArrowLeft size={15} color="var(--text-primary)" strokeWidth={2} />
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {challenge.title}
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 8, marginTop: 1 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 3 }}>
              <Users size={10} strokeWidth={2} />
              {activePlayers.length} player{activePlayers.length !== 1 ? "s" : ""}
            </span>
            <span style={{ color: challenge.status === "in_progress" ? "#22C55E" : "var(--text-muted)" }}>
              {STATUS_LABEL[challenge.status]}
            </span>
          </div>
        </div>

        <SoundToggle />

        {!isOver && (
          <button
            onClick={handleLeave}
            disabled={leaving}
            style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid var(--border-subtle)", background: "transparent", color: "var(--text-muted)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
          >
            {leaving ? "…" : "Leave"}
          </button>
        )}
      </div>

      {/* ── Content ── */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        {children(challenge, userId, onAction)}
      </div>
    </div>
  );
}
