"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/loading/Spinner";

type Flag = {
  id: string;
  reporter_id: string;
  target_id: string;
  reason: string;
  status: string;
  notes?: string;
  created_at: string;
};

export default function AdminFlags() {
  const supabase = createClient();
  const [flags,   setFlags]   = useState<Flag[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from("flags").select("*").order("created_at", { ascending: false });
      if (data) setFlags(data as Flag[]);
      setLoading(false);
    }
    load();
  }, []);

  async function updateStatus(id: string, status: string) {
    await supabase.from("flags").update({ status }).eq("id", id);
    setFlags(prev => prev.map(f => f.id === id ? { ...f, status } : f));
  }

  const STATUS_COLORS: Record<string, string> = {
    open: "#F97316", reviewed: "#1A8FBF", resolved: "#22C55E", dismissed: "#888",
  };

  return (
    <div style={{ color: "white" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 4 }}>Flags & Reports</h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
          {flags.filter(f => f.status === "open").length} open · {flags.length} total
        </p>
      </div>

      {/* Status summary */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 24 }}>
        {["open","reviewed","resolved","dismissed"].map(s => (
          <div key={s} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "14px 16px" }}>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 24, color: STATUS_COLORS[s], marginBottom: 2 }}>
              {flags.filter(f => f.status === s).length}
            </div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "capitalize" }}>{s}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div style={{ padding: "60px", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
          <Spinner size={16} />
          <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading flags…</div>
        </div>
      ) : flags.length === 0 ? (
        <div style={{ textAlign: "center", padding: "80px 20px" }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🎉</div>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "white", marginBottom: 8 }}>No flags yet</div>
          <div style={{ fontSize: 14, color: "rgba(255,255,255,0.4)" }}>The community is clean. No reports have been filed.</div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {flags.map(f => (
            <div key={f.id} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "18px 20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 10px", borderRadius: 99, background: `${STATUS_COLORS[f.status]}18`, color: STATUS_COLORS[f.status], border: `1px solid ${STATUS_COLORS[f.status]}33`, textTransform: "capitalize" }}>
                      {f.status}
                    </span>
                    <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>
                      {new Date(f.created_at).toLocaleDateString("en-NG")}
                    </span>
                  </div>
                  <div style={{ fontSize: 14, color: "white", fontWeight: 600, marginBottom: 4 }}>{f.reason}</div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                    Reporter: {f.reporter_id.slice(0, 8)}… → Target: {f.target_id.slice(0, 8)}…
                  </div>
                  {f.notes && <div style={{ marginTop: 6, fontSize: 12, color: "rgba(255,255,255,0.5)", fontStyle: "italic" }}>{f.notes}</div>}
                </div>
                <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                  {f.status === "open" && (
                    <>
                      <button onClick={() => updateStatus(f.id, "reviewed")} style={{ padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer", background: "rgba(26,143,191,0.1)", outline: "1px solid rgba(26,143,191,0.25)", color: "#60C4E8", fontSize: 12, fontWeight: 700 }}>Review</button>
                      <button onClick={() => updateStatus(f.id, "resolved")} style={{ padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer", background: "rgba(34,197,94,0.1)", outline: "1px solid rgba(34,197,94,0.25)", color: "#86EFAC", fontSize: 12, fontWeight: 700 }}>Resolve</button>
                      <button onClick={() => updateStatus(f.id, "dismissed")} style={{ padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer", background: "rgba(255,255,255,0.05)", outline: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.4)", fontSize: 12, fontWeight: 700 }}>Dismiss</button>
                    </>
                  )}
                  {f.status === "reviewed" && (
                    <button onClick={() => updateStatus(f.id, "resolved")} style={{ padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer", background: "rgba(34,197,94,0.1)", outline: "1px solid rgba(34,197,94,0.25)", color: "#86EFAC", fontSize: 12, fontWeight: 700 }}>Mark resolved</button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}