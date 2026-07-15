"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Gamepad2, Plus, ChevronRight, ArrowLeft, Trophy,
  Clock, Users, CheckCircle2, XCircle, Loader2,
  Shuffle, Grid3X3, Layers, HelpCircle, Crown, Spade, Dices,
} from "lucide-react";

interface Challenge {
  id:             string;
  title:          string;
  game_type_id:   string;
  status:         string;
  players_needed: number;
  created_at:     string;
  expires_at:     string;
  creator_id:     string;
  players:        Array<{ user_id: string; status: string; name: string; avatarUrl: string | null }>;
}

interface Profile {
  id:         string;
  full_name:  string;
  avatar_url: string | null;
}

const STATUS_LABEL: Record<string, string> = {
  open:        "Open",
  locked:      "Starting soon",
  in_progress: "In progress",
  completed:   "Finished",
  cancelled:   "Cancelled",
  expired:     "Expired",
};

const STATUS_COLOR: Record<string, string> = {
  open:        "#22C55E",
  locked:      "#D4A820",
  in_progress: "#1A8FBF",
  completed:   "var(--text-muted)",
  cancelled:   "var(--text-muted)",
  expired:     "var(--text-muted)",
};

interface GameType {
  id:          string;
  label:       string;
  description: string;
  Icon:        React.ComponentType<{ size?: number; strokeWidth?: number; color?: string }>;
  needsCategory: boolean;
}

const GAME_TYPES: GameType[] = [
  { id: "trivia_duel",  label: "Trivia Duel",   description: "Answer 10 questions. First to finish wins.",        Icon: HelpCircle,  needsCategory: true },
  { id: "anagrams",     label: "Anagrams",       description: "Build words from 7 letters. 60 seconds.",           Icon: Shuffle,     needsCategory: false },
  { id: "word_grid",    label: "Word Grid",      description: "Trace words on a 4×4 Boggle grid. 80 seconds.",     Icon: Grid3X3,     needsCategory: false },
  { id: "word_builder", label: "Word Builder",   description: "Snap letter tiles into words. 90 seconds.",         Icon: Layers,      needsCategory: false },
  { id: "chess",        label: "Chess",          description: "Classic chess. 5-minute clocks. 2 players.",        Icon: Crown,       needsCategory: false },
  { id: "whot",         label: "WHOT",           description: "Classic Naija card game. First to empty hand wins.",Icon: Spade,       needsCategory: false },
  { id: "ludo",         label: "Ludo",           description: "Race all four tokens home. Sixes set you free.",    Icon: Dices,       needsCategory: false },
];

const CATEGORIES = [
  "Naija Music", "Nollywood", "Football",
  "General Knowledge", "Proverbs & Culture",
];

function timeLeft(expiresAt: string): string {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "Expired";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function GameIcon({ typeId, size = 18 }: { typeId: string; size?: number }) {
  const gt = GAME_TYPES.find(g => g.id === typeId);
  if (!gt) return <Gamepad2 size={size} color="#8B5CF6" strokeWidth={1.8} />;
  const { Icon } = gt;
  return <Icon size={size} color="#8B5CF6" strokeWidth={1.8} />;
}

export default function GamesRoomPage() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const communityId  = searchParams.get("communityId");

  const sb = createClient();

  const [me,           setMe]          = useState<Profile | null>(null);
  const [open,         setOpen]        = useState<Challenge[]>([]);
  const [recent,       setRecent]      = useState<Challenge[]>([]);
  const [loading,      setLoading]     = useState(true);
  const [creating,     setCreating]    = useState(false);
  const [joiningId,    setJoiningId]   = useState<string | null>(null);
  const [showCreate,   setShowCreate]  = useState(false);
  const [memberCount,  setMemberCount] = useState<number>(99);
  const [newTitle,        setNewTitle]       = useState("");
  const [newGameType,     setNewGameType]    = useState("trivia_duel");
  const [newCategory,     setNewCategory]    = useState("General Knowledge");
  const [newDuration,     setNewDuration]    = useState(60);
  const [newPlayerCount,  setNewPlayerCount] = useState<number | "">(2);
  const [newRounds,       setNewRounds]      = useState<number | "">(1);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [ticker,          setTicker]         = useState(0);

  const selectedGame = GAME_TYPES.find(g => g.id === newGameType) ?? GAME_TYPES[0];

  const DURATION_OPTIONS = [
    { label: "30s",  value: 30  },
    { label: "45s",  value: 45  },
    { label: "60s",  value: 60  },
    { label: "90s",  value: 90  },
    { label: "2 min", value: 120 },
    { label: "3 min", value: 180 },
  ];

  const DEFAULT_DURATION: Record<string, number> = {
    anagrams: 60, word_grid: 80, word_builder: 90,
  };

  const fetchChallenges = useCallback(async () => {
    if (!communityId) return;
    const { data } = await sb
      .from("game_challenges")
      .select(`
        id, title, game_type_id, status, players_needed,
        created_at, expires_at, creator_id,
        game_challenge_players (user_id, status)
      `)
      .eq("community_id", communityId)
      .in("status", ["open", "locked", "in_progress", "completed", "cancelled"])
      .order("created_at", { ascending: false })
      .limit(30);

    if (!data) return;

    const allUserIds = [...new Set(
      data.flatMap((c: { game_challenge_players: Array<{ user_id: string }> }) =>
        c.game_challenge_players.map((p: { user_id: string }) => p.user_id)
      )
    )];

    const { data: profiles } = allUserIds.length
      ? await sb.from("profiles").select("id, full_name, avatar_url").in("id", allUserIds)
      : { data: [] };

    const profileMap = new Map(
      (profiles ?? []).map((p: Profile) => [p.id, p])
    );

    const enriched: Challenge[] = data.map((c: {
      id: string; title: string; game_type_id: string; status: string;
      players_needed: number; created_at: string; expires_at: string;
      creator_id: string;
      game_challenge_players: Array<{ user_id: string; status: string }>;
    }) => ({
      ...c,
      players: c.game_challenge_players.map(p => ({
        user_id:  p.user_id,
        status:   p.status,
        name:     profileMap.get(p.user_id)?.full_name ?? "Player",
        avatarUrl: profileMap.get(p.user_id)?.avatar_url ?? null,
      })),
    }));

    setOpen(enriched.filter(c => ["open", "locked", "in_progress"].includes(c.status)));
    setRecent(enriched.filter(c => ["completed", "cancelled", "expired"].includes(c.status)).slice(0, 10));
  }, [communityId, sb]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { router.replace("/login"); return; }
      const { data: prof } = await sb.from("profiles").select("id, full_name, avatar_url").eq("id", user.id).single();
      setMe(prof);
      await fetchChallenges();
      // Fetch community member count for max players cap
      if (communityId) {
        const { count } = await sb
          .from("community_members")
          .select("*", { count: "exact", head: true })
          .eq("community_id", communityId);
        if (count) setMemberCount(count);
      }
      setLoading(false);
    })();
  }, [fetchChallenges, router, sb, communityId]);

  useEffect(() => {
    const t = setInterval(() => setTicker(n => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!communityId) return;
    const channel = sb
      .channel(`games-room-${communityId}`)
      .on("postgres_changes", {
        event:  "*",
        schema: "public",
        table:  "game_challenges",
        filter: `community_id=eq.${communityId}`,
      }, () => { fetchChallenges(); })
      .subscribe();

    return () => { sb.removeChannel(channel); };
  }, [communityId, fetchChallenges, sb]);

  function resetCreateForm() {
    setNewTitle("");
    setNewGameType("trivia_duel");
    setNewDuration(60);
    setNewPlayerCount(2);
    setNewRounds(1);
    setNewCategory("General Knowledge");
  }

  async function handleCreate() {
    if (!communityId || !newTitle.trim()) return;
    setCreating(true);
    const playerCount = typeof newPlayerCount === "number" ? newPlayerCount : 2;
    const rounds      = typeof newRounds      === "number" ? newRounds      : 1;
    try {
      const config: Record<string, unknown> = { playerCount };
      if (selectedGame.needsCategory)  config.category        = newCategory;
      if (!selectedGame.needsCategory) config.durationSeconds = newDuration;
      if (!selectedGame.needsCategory) config.rounds          = Math.max(1, Math.min(10, rounds));

      const res = await fetch("/api/games/create", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          gameTypeId:  newGameType,
          communityId,
          title:       newTitle.trim(),
          config,
        }),
      });
      const json = await res.json();
      if (json.challengeId) {
        setShowCreate(false);
        resetCreateForm();
        router.push(`/dashboard/community/games/${json.challengeId}`);
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleJoin(challengeId: string) {
    setJoiningId(challengeId);
    try {
      const res = await fetch(`/api/games/${challengeId}/join`, { method: "POST" });
      if (res.ok) {
        router.push(`/dashboard/community/games/${challengeId}`);
      }
    } finally {
      setJoiningId(null);
    }
  }

  function isParticipant(c: Challenge) {
    return me ? c.players.some(p => p.user_id === me.id) : false;
  }

  const activePlayers = (c: Challenge) =>
    c.players.filter(p => p.status !== "left").length;

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg-primary)", display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <div style={{
        display: "flex", alignItems: "center", gap: 12,
        padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)",
        background: "var(--bg-secondary)",
      }}>
        <button
          onClick={() => router.back()}
          style={{ width: 36, height: 36, borderRadius: 10, border: "none", background: "var(--bg-card)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
        >
          <ArrowLeft size={16} color="var(--text-primary)" strokeWidth={2} />
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
          <Gamepad2 size={20} color="#8B5CF6" strokeWidth={1.8} />
          <span style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>Games Room</span>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "8px 14px", borderRadius: 10, border: "none",
            background: "#8B5CF6", color: "#fff",
            fontSize: 13, fontWeight: 700, cursor: "pointer",
          }}
        >
          <Plus size={14} strokeWidth={2.5} />
          New Game
        </button>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "20px 16px", maxWidth: 600, margin: "0 auto", width: "100%" }}>
        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 48 }}>
            <Loader2 size={28} color="#8B5CF6" style={{ animation: "spin 1s linear infinite" }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        ) : (
          <>
            {/* ── Live Challenges ── */}
            <div style={{ marginBottom: 28 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 12 }}>
                Live Now
              </div>
              {open.length === 0 ? (
                <div style={{ textAlign: "center", padding: "32px 0", color: "var(--text-muted)", fontSize: 13 }}>
                  No active challenges — start one!
                </div>
              ) : open.map(c => {
                const active  = activePlayers(c);
                const inGame  = isParticipant(c);
                const expired = new Date(c.expires_at) < new Date();
                const canJoin = c.status === "open" && !inGame && !expired;

                return (
                  <div
                    key={c.id}
                    style={{
                      background:   "var(--bg-secondary)",
                      border:       `1px solid ${inGame ? "rgba(139,92,246,0.35)" : "var(--border-subtle)"}`,
                      borderRadius: 14, padding: "14px 16px", marginBottom: 10,
                      cursor:       "pointer",
                    }}
                    onClick={() => router.push(`/dashboard/community/games/${c.id}`)}
                  >
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                      <div style={{ width: 38, height: 38, borderRadius: 10, background: "rgba(139,92,246,0.10)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        <GameIcon typeId={c.game_type_id} />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 2 }}>{c.title}</div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {GAME_TYPES.find(g => g.id === c.game_type_id)?.label ?? c.game_type_id}
                          </span>
                          <span style={{ fontSize: 11, color: STATUS_COLOR[c.status] ?? "var(--text-muted)", fontWeight: 700 }}>
                            {STATUS_LABEL[c.status]}
                          </span>
                          <span style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 3 }}>
                            <Users size={10} strokeWidth={2} />
                            {active}/{c.players_needed}
                          </span>
                          {c.status === "open" && !expired && (
                            <span style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 3 }}>
                              <Clock size={10} strokeWidth={2} />
                              {timeLeft(c.expires_at)}
                            </span>
                          )}
                        </div>
                      </div>

                      {inGame ? (
                        <button
                          onClick={e => { e.stopPropagation(); router.push(`/dashboard/community/games/${c.id}`); }}
                          style={{ padding: "7px 14px", borderRadius: 8, border: "none", background: "#8B5CF6", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", flexShrink: 0 }}
                        >
                          Resume
                        </button>
                      ) : canJoin ? (
                        <button
                          onClick={e => { e.stopPropagation(); handleJoin(c.id); }}
                          disabled={joiningId === c.id}
                          style={{ padding: "7px 14px", borderRadius: 8, border: "none", background: "#22C55E", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", flexShrink: 0, opacity: joiningId === c.id ? 0.6 : 1 }}
                        >
                          {joiningId === c.id ? "…" : "Join"}
                        </button>
                      ) : (
                        <ChevronRight size={14} color="var(--text-muted)" strokeWidth={2} style={{ flexShrink: 0, marginTop: 3 }} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── Recent Results ── */}
            {recent.length > 0 && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 12 }}>
                  Recent Results
                </div>
                {recent.map(c => (
                  <div
                    key={c.id}
                    style={{
                      background: "var(--bg-secondary)", border: "1px solid var(--border-subtle)",
                      borderRadius: 12, padding: "12px 14px", marginBottom: 8,
                      display: "flex", alignItems: "center", gap: 10, cursor: "pointer",
                      opacity: c.status === "cancelled" ? 0.55 : 1,
                    }}
                    onClick={() => router.push(`/dashboard/community/games/${c.id}`)}
                  >
                    {c.status === "completed"
                      ? <Trophy size={16} color="#D4A820" strokeWidth={1.8} style={{ flexShrink: 0 }} />
                      : <XCircle size={16} color="var(--text-muted)" strokeWidth={1.8} style={{ flexShrink: 0 }} />
                    }
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.title}</div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {GAME_TYPES.find(g => g.id === c.game_type_id)?.label ?? c.game_type_id} · {activePlayers(c)} players · {formatTime(c.created_at)}
                      </div>
                    </div>
                    <span style={{ fontSize: 11, color: STATUS_COLOR[c.status] ?? "var(--text-muted)", fontWeight: 600, flexShrink: 0 }}>
                      {STATUS_LABEL[c.status]}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Create Game Sheet ── */}
      {showCreate && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "flex-end", justifyContent: "center" }}
          onClick={() => setShowCreate(false)}
        >
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.65)", backdropFilter: "blur(6px)" }} />
          <div
            style={{
              position: "relative", zIndex: 1, width: "100%", maxWidth: 520,
              background: "var(--bg-secondary)", borderRadius: "20px 20px 0 0",
              padding: "24px 20px 32px", borderTop: "1px solid var(--border-subtle)",
              maxHeight: "80dvh", overflowY: "auto",
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)", marginBottom: 18, display: "flex", alignItems: "center", gap: 8 }}>
              <Gamepad2 size={18} color="#8B5CF6" strokeWidth={1.8} />
              New Game
            </div>

            {/* Game type picker */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
                Game Type
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {GAME_TYPES.map(gt => {
                  const selected = newGameType === gt.id;
                  return (
                    <button
                      key={gt.id}
                      onClick={() => {
                        setNewGameType(gt.id);
                        setNewDuration(DEFAULT_DURATION[gt.id] ?? 60);
                        setNewPlayerCount(gt.id === "chess" ? 2 : 2);
                        setNewRounds(1);
                      }}
                      style={{
                        display: "flex", alignItems: "center", gap: 12,
                        padding: "11px 13px", borderRadius: 12, border: "none", cursor: "pointer", textAlign: "left",
                        background: selected ? "rgba(139,92,246,0.12)" : "var(--bg-card)",
                        outline: selected ? "2px solid #8B5CF6" : "1px solid var(--border-subtle)",
                      }}
                    >
                      <div style={{ width: 34, height: 34, borderRadius: 9, background: selected ? "rgba(139,92,246,0.15)" : "var(--bg-secondary)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        <gt.Icon size={16} color={selected ? "#8B5CF6" : "var(--text-muted)"} strokeWidth={1.8} />
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: selected ? "var(--text-primary)" : "var(--text-secondary)" }}>{gt.label}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{gt.description}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Title */}
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 6 }}>
                Title
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder={`e.g. ${selectedGame.label} Showdown`}
                maxLength={60}
                style={{
                  width: "100%", boxSizing: "border-box",
                  padding: "11px 13px", borderRadius: 11,
                  background: "var(--bg-card)", border: "1px solid var(--border-default, var(--border-subtle))",
                  fontSize: 14, color: "var(--text-primary)", outline: "none",
                }}
              />
            </div>

            {/* Category (trivia only) */}
            {selectedGame.needsCategory && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
                  Category
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {CATEGORIES.map(cat => (
                    <button
                      key={cat}
                      onClick={() => setNewCategory(cat)}
                      style={{
                        padding: "7px 13px", borderRadius: 8, border: "none", cursor: "pointer",
                        fontSize: 12, fontWeight: 600,
                        background:  newCategory === cat ? "#8B5CF6"   : "var(--bg-card)",
                        color:       newCategory === cat ? "#fff"       : "var(--text-secondary)",
                        outline:     newCategory === cat ? "none"       : "1px solid var(--border-subtle)",
                      }}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Time limit (word games only) */}
            {!selectedGame.needsCategory && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
                  Time Limit
                  <span style={{ fontSize: 10, fontWeight: 400, marginLeft: 6, textTransform: "none", color: "var(--text-muted)" }}>
                    (default {DEFAULT_DURATION[newGameType] ?? 60}s)
                  </span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {DURATION_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => setNewDuration(opt.value)}
                      style={{
                        padding: "7px 13px", borderRadius: 8, border: "none", cursor: "pointer",
                        fontSize: 12, fontWeight: 600,
                        background:  newDuration === opt.value ? "#D4A820"   : "var(--bg-card)",
                        color:       newDuration === opt.value ? "#000"      : "var(--text-secondary)",
                        outline:     newDuration === opt.value ? "none"      : "1px solid var(--border-subtle)",
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Number of players */}
            <div style={{ marginBottom: 16, display: "flex", gap: 12 }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 6 }}>
                  Players <span style={{ fontWeight: 400, textTransform: "none" }}>(max {memberCount})</span>
                </label>
                <input
                  type="number"
                  min={2}
                  max={memberCount}
                  value={newPlayerCount}
                  onChange={e => {
                    const v = e.target.value === "" ? "" : Math.max(2, Math.min(memberCount, parseInt(e.target.value) || 2));
                    setNewPlayerCount(v);
                  }}
                  onBlur={e => {
                    const v = parseInt(e.target.value) || 2;
                    setNewPlayerCount(Math.max(2, Math.min(memberCount, v)));
                  }}
                  style={{
                    width: "100%", boxSizing: "border-box",
                    padding: "11px 13px", borderRadius: 11,
                    background: "var(--bg-card)", border: "1px solid var(--border-default, var(--border-subtle))",
                    fontSize: 16, fontWeight: 700, color: "var(--text-primary)", outline: "none",
                    fontVariantNumeric: "tabular-nums",
                  }}
                />
              </div>

              {/* Number of rounds (word games only) */}
              {!selectedGame.needsCategory && (
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 6 }}>
                    Rounds <span style={{ fontWeight: 400, textTransform: "none" }}>(1–10)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={newRounds}
                    onChange={e => {
                      const v = e.target.value === "" ? "" : Math.max(1, Math.min(10, parseInt(e.target.value) || 1));
                      setNewRounds(v);
                    }}
                    onBlur={e => {
                      const v = parseInt(e.target.value) || 1;
                      setNewRounds(Math.max(1, Math.min(10, v)));
                    }}
                    style={{
                      width: "100%", boxSizing: "border-box",
                      padding: "11px 13px", borderRadius: 11,
                      background: "var(--bg-card)", border: "1px solid var(--border-default, var(--border-subtle))",
                      fontSize: 16, fontWeight: 700, color: "var(--text-primary)", outline: "none",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  />
                </div>
              )}
            </div>

            <button
              onClick={handleCreate}
              disabled={creating || !newTitle.trim()}
              style={{
                width: "100%", padding: "13px", borderRadius: 12, border: "none",
                background: newTitle.trim() ? "#8B5CF6" : "var(--bg-card)",
                color: newTitle.trim() ? "#fff" : "var(--text-muted)",
                fontSize: 14, fontWeight: 800, cursor: newTitle.trim() ? "pointer" : "default",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              }}
            >
              {creating
                ? <><Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> Creating…</>
                : <><CheckCircle2 size={16} /> Start Challenge</>
              }
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
