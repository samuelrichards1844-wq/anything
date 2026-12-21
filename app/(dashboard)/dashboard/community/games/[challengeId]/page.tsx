"use client";

import { use, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import GameShell, { ChallengeData } from "@/components/games/GameShell";
import TriviaDuel from "@/components/games/trivia/TriviaDuel";
import AnagramsGame from "@/components/games/word/AnagramsGame";
import WordGridGame from "@/components/games/word/WordGridGame";
import WordBuilderGame from "@/components/games/word/WordBuilderGame";
import ChessGame from "@/components/games/chess/ChessGame";
import WhotGame from "@/components/games/whot/WhotGame";
import LudoGame from "@/components/games/ludo/LudoGame";
import { Loader2, Play } from "lucide-react";

interface Props {
  params: Promise<{ challengeId: string }>;
}

export default function GamePlayPage({ params }: Props) {
  const { challengeId } = use(params);
  const router          = useRouter();
  const sb              = createClient();

  const [userId,   setUserId]   = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    sb.auth.getUser().then(({ data: { user } }) => {
      if (!user) { router.replace("/login"); return; }
      setUserId(user.id);
    });
  }, [sb, router]);

  if (!userId) {
    return (
      <div style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-primary)" }}>
        <Loader2 size={28} color="#8B5CF6" style={{ animation: "spin 1s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <GameShell challengeId={challengeId} userId={userId}>
      {(challenge: ChallengeData, myId: string, onAction) => {
        const canStart = challenge.status === "locked" && myId === challenge.creator_id;

        return (
          <>
            {/* Start banner for creator when challenge is locked */}
            {canStart && (
              <div style={{
                padding: "14px 16px", borderBottom: "1px solid var(--border-subtle)",
                background: "rgba(34,197,94,0.06)",
                display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
              }}>
                <span style={{ fontSize: 13, color: "var(--text-muted)", flex: 1 }}>
                  Everyone is in — start when ready!
                </span>
                <button
                  onClick={async () => {
                    setStarting(true);
                    await fetch(`/api/games/${challengeId}/start`, { method: "POST" });
                    setStarting(false);
                  }}
                  disabled={starting}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "9px 18px", borderRadius: 10, border: "none",
                    background: "#22C55E", color: "#fff",
                    fontSize: 13, fontWeight: 800, cursor: "pointer",
                    flexShrink: 0, opacity: starting ? 0.6 : 1,
                  }}
                >
                  {starting
                    ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />
                    : <Play size={14} fill="#fff" strokeWidth={0} />
                  }
                  {starting ? "Starting…" : "Start Game"}
                </button>
              </div>
            )}

            {challenge.game_type_id === "trivia_duel" && (
              <TriviaDuel challenge={challenge} myId={myId} onAction={onAction} />
            )}
            {challenge.game_type_id === "anagrams" && (
              <AnagramsGame challenge={challenge} myId={myId} onAction={onAction} />
            )}
            {challenge.game_type_id === "word_grid" && (
              <WordGridGame challenge={challenge} myId={myId} onAction={onAction} />
            )}
            {challenge.game_type_id === "word_builder" && (
              <WordBuilderGame challenge={challenge} myId={myId} onAction={onAction} />
            )}
            {challenge.game_type_id === "chess" && (
              <ChessGame challenge={challenge} myId={myId} onAction={onAction} />
            )}
            {challenge.game_type_id === "whot" && (
              <WhotGame challenge={challenge} myId={myId} onAction={onAction} />
            )}
            {challenge.game_type_id === "ludo" && (
              <LudoGame challenge={challenge} myId={myId} onAction={onAction} />
            )}
          </>
        );
      }}
    </GameShell>
  );
}
