"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import GameShell, { type ChallengeData } from "@/components/games/GameShell";
import TriviaDuel from "@/components/games/trivia/TriviaDuel";
import AnagramsGame from "@/components/games/word/AnagramsGame";
import WordGridGame from "@/components/games/word/WordGridGame";
import WordBuilderGame from "@/components/games/word/WordBuilderGame";
import ChessGame from "@/components/games/chess/ChessGame";
import WhotGame from "@/components/games/whot/WhotGame";
import LudoGame from "@/components/games/ludo/LudoGame";
import { Skeleton } from "@/components/ui";

export default function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    createClient().auth.getUser().then(({ data: { user } }) => {
      if (!user) router.replace("/login"); else setUserId(user.id);
    });
  }, [router]);

  if (!userId) return <main className="c-screen no-nav"><Skeleton h={400} /></main>;

  // The game boards share the light theme of the legacy design tokens.
  return (
    <div data-theme="light" style={{ minHeight: "100dvh" }}>
      <GameShell challengeId={id} userId={userId}>
        {(challenge: ChallengeData, myId: string, onAction) => (
          <>
            {challenge.status === "locked" && myId === challenge.creator_id && (
              <div className="c-row" style={{ padding: "12px 16px", background: "var(--c-mint)", gap: 12 }}>
                <span className="c-grow c-small" style={{ color: "var(--c-ink)" }}>Everyone is in. Start when you&apos;re ready.</span>
                <button type="button" className="c-btn sm" disabled={starting} onClick={async () => {
                  setStarting(true);
                  await fetch(`/api/games/${id}/start`, { method: "POST" });
                  setStarting(false);
                }}><Play size={14} fill="#fff" strokeWidth={0} /> {starting ? "Starting…" : "Start game"}</button>
              </div>
            )}
            {challenge.game_type_id === "trivia_duel" && <TriviaDuel challenge={challenge} myId={myId} onAction={onAction} />}
            {challenge.game_type_id === "anagrams" && <AnagramsGame challenge={challenge} myId={myId} onAction={onAction} />}
            {challenge.game_type_id === "word_grid" && <WordGridGame challenge={challenge} myId={myId} onAction={onAction} />}
            {challenge.game_type_id === "word_builder" && <WordBuilderGame challenge={challenge} myId={myId} onAction={onAction} />}
            {challenge.game_type_id === "chess" && <ChessGame challenge={challenge} myId={myId} onAction={onAction} />}
            {challenge.game_type_id === "whot" && <WhotGame challenge={challenge} myId={myId} onAction={onAction} />}
            {challenge.game_type_id === "ludo" && <LudoGame challenge={challenge} myId={myId} onAction={onAction} />}
          </>
        )}
      </GameShell>
    </div>
  );
}
