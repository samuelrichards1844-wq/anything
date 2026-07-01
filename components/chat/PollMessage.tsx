"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface PollMessageProps {
  messageId: string;
  content: string;
  currentUserId: string;
  isMe: boolean;
}

export default function PollMessage({ messageId, content, currentUserId, isMe }: PollMessageProps) {
  const sb = createClient();
  const [votes, setVotes] = useState<{ user_id: string; option_index: number }[]>([]);
  const [myVote, setMyVote] = useState<number | null>(null);
  const [voting, setVoting] = useState(false);

  let poll: { question: string; options: string[] } = { question: "", options: [] };
  try { poll = JSON.parse(content); } catch {}

  function loadVotes() {
    sb.from("poll_votes").select("user_id, option_index").eq("message_id", messageId)
      .then(({ data }) => {
        if (!data) return;
        setVotes(data);
        const mine = data.find(v => v.user_id === currentUserId);
        setMyVote(mine?.option_index ?? null);
      });
  }

  useEffect(() => {
    loadVotes();
    const ch = sb.channel(`poll-${messageId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "poll_votes", filter: `message_id=eq.${messageId}` }, loadVotes)
      .subscribe();
    return () => { ch.unsubscribe(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageId]);

  async function vote(idx: number) {
    if (voting) return;
    setVoting(true);
    if (myVote === idx) {
      await sb.from("poll_votes").delete().eq("message_id", messageId).eq("user_id", currentUserId);
    } else {
      await sb.from("poll_votes").upsert({ message_id: messageId, user_id: currentUserId, option_index: idx }, { onConflict: "message_id,user_id" });
    }
    setVoting(false);
  }

  const totalVotes = votes.length;
  const accent = isMe ? "#050D18" : "#D4A820";

  return (
    <div style={{ minWidth: 200, maxWidth: 260 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: accent, opacity: 0.65, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>
        📊 Poll
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, color: isMe ? "#050D18" : "var(--text-primary)", marginBottom: 10, lineHeight: 1.4 }}>
        {poll.question}
      </div>
      {poll.options.map((opt, idx) => {
        const count = votes.filter(v => v.option_index === idx).length;
        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
        const voted = myVote === idx;
        return (
          <button
            key={idx}
            onClick={() => vote(idx)}
            style={{
              display: "block", width: "100%", marginBottom: 7,
              padding: "8px 12px", borderRadius: 10, textAlign: "left",
              border: voted ? `1.5px solid ${isMe ? "rgba(5,13,24,0.5)" : "#D4A820"}` : `1px solid ${isMe ? "rgba(5,13,24,0.25)" : "rgba(255,255,255,0.18)"}`,
              background: voted ? (isMe ? "rgba(5,13,24,0.15)" : "rgba(212,168,32,0.15)") : "transparent",
              cursor: "pointer", position: "relative", overflow: "hidden",
              boxSizing: "border-box",
            }}
          >
            <div style={{ position: "absolute", inset: 0, width: `${pct}%`, background: isMe ? "rgba(5,13,24,0.07)" : "rgba(212,168,32,0.1)", transition: "width 0.35s ease" }} />
            <div style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 13, color: isMe ? "#050D18" : "var(--text-primary)", fontWeight: voted ? 700 : 500 }}>{opt}</span>
              <span style={{ fontSize: 11, color: accent, fontWeight: 700, opacity: 0.8, flexShrink: 0 }}>{pct}%</span>
            </div>
          </button>
        );
      })}
      <div style={{ fontSize: 10, color: accent, opacity: 0.55, marginTop: 2 }}>
        {totalVotes} {totalVotes === 1 ? "vote" : "votes"}
      </div>
    </div>
  );
}
