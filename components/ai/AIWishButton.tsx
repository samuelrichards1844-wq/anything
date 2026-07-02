"use client";

import { useState } from "react";
import { Wand2 } from "lucide-react";

interface AIWishButtonProps {
  recipientName: string;
  senderName?: string;
  communityName?: string;
  onWish: (text: string) => void;
}

export default function AIWishButton({
  recipientName,
  senderName,
  communityName,
  onWish,
}: AIWishButtonProps) {
  const [loading,   setLoading]   = useState(false);
  const [streaming, setStreaming] = useState("");
  const [error,     setError]     = useState("");

  async function generate() {
    setLoading(true);
    setStreaming("");
    setError("");

    try {
      const res = await fetch("/api/ai/wish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientName, senderName, communityName }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Something went wrong.");
        return;
      }

      const reader  = res.body?.getReader();
      const decoder = new TextDecoder();
      let full = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          full += decoder.decode(value, { stream: true });
          setStreaming(full);
        }
      }

      onWish(full.slice(0, 200));
      setStreaming("");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ marginBottom: 8 }}>
      <button
        onClick={generate}
        disabled={loading}
        type="button"
        style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          padding: "7px 14px", borderRadius: 10,
          background: loading ? "var(--bg-card)" : "rgba(212,168,32,0.10)",
          border: "1px solid rgba(212,168,32,0.28)",
          color: "#F0C93A", fontSize: 12, fontWeight: 700,
          cursor: loading ? "not-allowed" : "pointer",
          opacity: loading ? 0.7 : 1, transition: "all 0.18s",
        }}
      >
        <Wand2 size={13} strokeWidth={2} />
        {loading ? "Writing…" : "Write with AI"}
      </button>

      {error && (
        <div style={{ marginTop: 6, fontSize: 12, color: "#FCA5A5" }}>{error}</div>
      )}

      {loading && streaming && (
        <div style={{
          marginTop: 8, padding: "10px 13px",
          background: "rgba(212,168,32,0.05)",
          border: "1px solid rgba(212,168,32,0.18)",
          borderRadius: 10, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6,
        }}>
          {streaming}
          <span style={{ display: "inline-block", width: 6, height: 13, background: "#D4A820", marginLeft: 2, borderRadius: 1, animation: "wish-blink 0.7s step-end infinite" }} />
          <style>{`@keyframes wish-blink { 0%,100%{opacity:1} 50%{opacity:0} }`}</style>
        </div>
      )}
    </div>
  );
}
