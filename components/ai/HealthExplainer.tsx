"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";

interface HealthExplainerProps {
  userId: string;
  accountHealth: number;
}

export default function HealthExplainer({ accountHealth }: HealthExplainerProps) {
  const [explanation, setExplanation] = useState<string | null>(null);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState("");

  async function explain() {
    if (explanation) { setExplanation(null); return; }
    setLoading(true);
    setError("");
    try {
      const res  = await fetch("/api/ai/explain", { method: "POST" });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Something went wrong."); }
      else          { setExplanation(data.explanation); }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ marginTop: 14 }}>
      <button
        onClick={explain}
        disabled={loading}
        type="button"
        style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          padding: "7px 14px", borderRadius: 10,
          background: "rgba(34,197,94,0.08)",
          border: "1px solid rgba(34,197,94,0.22)",
          color: "#22C55E", fontSize: 12, fontWeight: 700,
          cursor: loading ? "not-allowed" : "pointer",
          opacity: loading ? 0.7 : 1, transition: "all 0.18s",
        }}
      >
        {loading
          ? <><Spinner size={13} color="#22C55E" /> Analysing…</>
          : <><Sparkles size={13} strokeWidth={2} /> {explanation ? "Hide explanation" : "Explain my score"}</>
        }
      </button>

      {error && (
        <div style={{ marginTop: 8, fontSize: 12, color: "#FCA5A5" }}>{error}</div>
      )}

      {explanation && (
        <div style={{
          marginTop: 10, padding: "12px 14px",
          background: "rgba(34,197,94,0.06)",
          border: "1px solid rgba(34,197,94,0.18)",
          borderRadius: 12, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 6, fontSize: 10, fontWeight: 700, color: "#22C55E", textTransform: "uppercase", letterSpacing: "0.07em" }}>
            <Sparkles size={10} strokeWidth={2} /> AI Analysis
          </div>
          {explanation}
        </div>
      )}
    </div>
  );
}
