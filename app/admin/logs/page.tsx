"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/loading/Spinner";

type Log = {
  id: string;
  admin_id: string;
  action: string;
  target_type?: string;
  details?: string;
  created_at: string;
};

export default function AdminLogs() {
  const supabase = createClient();
  const [logs,    setLogs]    = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("admin_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (data) setLogs(data as Log[]);
      setLoading(false);
    }
    load();
  }, []);

  return (
    <div style={{ color: "white" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 4 }}>Activity Log</h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>Full audit trail of all admin actions</p>
      </div>

      {loading ? (
        <div style={{ padding: "60px", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
          <Spinner size={16} />
          <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading logs…</div>
        </div>
      ) : logs.length === 0 ? (
        <div style={{ textAlign: "center", padding: "80px 20px" }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>📋</div>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "white", marginBottom: 8 }}>No activity yet</div>
          <div style={{ fontSize: 14, color: "rgba(255,255,255,0.4)" }}>Admin actions will appear here as you manage the platform.</div>
        </div>
      ) : (
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
          {logs.map((log, i) => (
            <div
              key={log.id}
              style={{
                display: "flex", alignItems: "center", gap: 14, padding: "14px 18px",
                borderBottom: i < logs.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                transition: "background 0.15s",
              }}
              onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
              onMouseOut={e => e.currentTarget.style.background = "transparent"}
            >
              <div style={{ width: 36, height: 36, borderRadius: "50%", background: "rgba(239,68,68,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, flexShrink: 0 }}>📋</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "white", marginBottom: 2 }}>{log.action}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>
                  {log.target_type && `${log.target_type} · `}
                  {log.details && `${log.details} · `}
                  Admin: {log.admin_id?.slice(0, 8)}…
                </div>
              </div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", flexShrink: 0 }}>
                {new Date(log.created_at).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}