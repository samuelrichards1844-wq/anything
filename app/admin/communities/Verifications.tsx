"use client";

// Admin → Communities: verification applications waiting for a decision (backend migration 026).
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { callMoney } from "@/lib/money/db";

type Req = { id: string; community: string; type: string | null; members: number | null; note: string; contact: string | null; created_at: string; by: string | null };

export default function Verifications() {
  const [list, setList] = useState<Req[] | null>(null);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const r = await callMoney<{ requests: Req[] }>(createClient(), "admin_community_verifications");
    setList(r.ok ? r.requests : []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function decide(id: string, approve: boolean) {
    const reason = approve ? null : window.prompt("Why isn't it approved? The community admin will see this.");
    if (!approve && !reason) return;
    const r = await callMoney(createClient(), "admin_community_verify", { p_request: id, p_approve: approve, p_reason: reason });
    setMsg(r.ok ? (approve ? "Verified." : "Declined.") : r.error);
    await load();
  }

  if (!list || list.length === 0) return null;
  return (
    <section style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: 16, marginBottom: 20 }}>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Verification requests · {list.length}</div>
      {msg && <div style={{ fontSize: 13, color: "#86efac", marginBottom: 6 }}>{msg}</div>}
      {list.map(r => (
        <div key={r.id} style={{ borderTop: "1px solid rgba(255,255,255,0.08)", padding: "12px 0" }}>
          <div style={{ fontWeight: 600 }}>{r.community} <span style={{ color: "rgba(255,255,255,0.45)", fontWeight: 400 }}>· {r.type ?? "community"} · {r.members ?? 0} members</span></div>
          <div style={{ fontSize: 14, margin: "4px 0", whiteSpace: "pre-wrap", color: "rgba(255,255,255,0.85)" }}>{r.note}</div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)" }}>{r.by ?? "admin"}{r.contact ? ` · ${r.contact}` : ""} · {new Date(r.created_at).toLocaleString("en-GB")}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button type="button" onClick={() => decide(r.id, true)} style={{ background: "#16a34a", color: "white", border: 0, borderRadius: 8, padding: "6px 14px", fontWeight: 600, cursor: "pointer" }}>Verify</button>
            <button type="button" onClick={() => decide(r.id, false)} style={{ background: "transparent", color: "#fca5a5", border: "1px solid rgba(252,165,165,0.4)", borderRadius: 8, padding: "6px 14px", fontWeight: 600, cursor: "pointer" }}>Decline</button>
          </div>
        </div>
      ))}
    </section>
  );
}
