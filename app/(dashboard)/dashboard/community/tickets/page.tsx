"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Ticket, ChevronLeft, CheckCircle, Clock, Copy } from "lucide-react";

const STATUS_COLOR: Record<string, string> = {
  open:       "#F97316",
  in_review:  "#1A8FBF",
  resolved:   "#22C55E",
  closed:     "var(--text-muted)",
};

const STATUS_LABEL: Record<string, string> = {
  open:       "Open",
  in_review:  "In Review",
  resolved:   "Resolved",
  closed:     "Closed",
};

type PastTicket = { case_id: string; subject: string; status: string; created_at: string };

export default function TicketsPage() {
  const router   = useRouter();
  const supabase = createClient();

  const [communityId, setCommunityId] = useState<string | null>(null);
  const [subject,     setSubject]     = useState("");
  const [description, setDesc]        = useState("");
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState("");
  const [done,        setDone]        = useState<{ case_id: string } | null>(null);
  const [copied,      setCopied]      = useState(false);
  const [past,        setPast]        = useState<PastTicket[]>([]);
  const [pastLoading, setPastLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: prof } = await supabase.from("profiles").select("community_id").eq("id", user.id).single();
      if (prof?.community_id) setCommunityId(prof.community_id);
      const res = await fetch("/api/community/tickets");
      if (res.ok) {
        const json = await res.json();
        setPast(json.tickets || []);
      }
      setPastLoading(false);
    }
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!subject.trim()) { setError("Please enter a subject."); return; }
    if (description.trim().length < 20) { setError("Description must be at least 20 characters."); return; }
    setLoading(true);
    const res = await fetch("/api/community/tickets", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ subject, description, community_id: communityId }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) { setError(data.error || "Failed to submit. Please try again."); return; }
    setDone({ case_id: data.case_id });
    setPast(prev => [{ case_id: data.case_id, subject, status: "open", created_at: new Date().toISOString() }, ...prev]);
  }

  function copyId(id: string) {
    navigator.clipboard.writeText(id).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const INPUT: React.CSSProperties = {
    width: "100%", boxSizing: "border-box",
    padding: "12px 14px", borderRadius: 12,
    background: "var(--bg-input)", border: "1px solid var(--border-input)",
    color: "var(--text-primary)", fontSize: 14, outline: "none",
    fontFamily: "system-ui, -apple-system, sans-serif", transition: "border-color 0.2s",
  };

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg-primary)", fontFamily: "system-ui, -apple-system, sans-serif", paddingBottom: 80 }}>
      <style>{`input:focus,textarea:focus{border-color:#F97316!important}`}</style>

      {/* Header */}
      <div style={{ padding: "18px 18px 14px", display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid var(--border-subtle)" }}>
        <button onClick={() => router.back()} style={{ background: "none", border: "none", cursor: "pointer", padding: 4, color: "var(--text-muted)" }}>
          <ChevronLeft size={20} strokeWidth={2} />
        </button>
        <div style={{ width: 34, height: 34, borderRadius: 10, background: "rgba(249,115,22,0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Ticket size={17} color="#F97316" strokeWidth={2} />
        </div>
        <div>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)" }}>Support Tickets</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Create a case — get a case ID to track it</div>
        </div>
      </div>

      <div style={{ padding: "20px 18px", display: "flex", flexDirection: "column", gap: 20, maxWidth: 560 }}>

        {/* Success state */}
        {done ? (
          <div style={{ background: "rgba(34,197,94,0.07)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 18, padding: "28px 20px", textAlign: "center" }}>
            <div style={{ width: 56, height: 56, borderRadius: "50%", background: "rgba(34,197,94,0.12)", border: "2px solid #22C55E", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
              <CheckCircle size={28} color="#22C55E" strokeWidth={2} />
            </div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 8 }}>
              Case submitted
            </div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 20, lineHeight: 1.7 }}>
              Your case ID is below. Save it to follow up on your ticket.
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "12px 18px", background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 12 }}>
              <span style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 20, color: "#F97316", letterSpacing: "0.1em" }}>{done.case_id}</span>
              <button
                onClick={() => copyId(done.case_id)}
                style={{ background: "none", border: "none", cursor: "pointer", color: copied ? "#22C55E" : "var(--text-muted)", padding: 2, display: "flex" }}
              >
                {copied ? <CheckCircle size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={2} />}
              </button>
            </div>
            <button
              onClick={() => { setDone(null); setSubject(""); setDesc(""); }}
              style={{ display: "block", margin: "20px auto 0", background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#F97316", fontWeight: 600, textDecoration: "underline" }}
            >
              Submit another case
            </button>
          </div>
        ) : (
          /* New ticket form */
          <form onSubmit={handleSubmit} style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 18, padding: "22px 18px", display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)" }}>New case</div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", display: "block", marginBottom: 7, textTransform: "uppercase", letterSpacing: "0.07em" }}>
                Subject
              </label>
              <input
                style={INPUT}
                type="text"
                placeholder="Brief summary of your issue"
                value={subject}
                onChange={e => setSubject(e.target.value)}
                maxLength={120}
              />
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", display: "block", marginBottom: 7, textTransform: "uppercase", letterSpacing: "0.07em" }}>
                Description
              </label>
              <textarea
                style={{ ...INPUT, minHeight: 120, resize: "vertical" as const }}
                placeholder="Describe your issue in detail. Include any relevant dates, amounts, or member names."
                value={description}
                onChange={e => setDesc(e.target.value)}
                maxLength={2000}
              />
              <div style={{ fontSize: 11, color: "var(--text-disabled)", marginTop: 4, textAlign: "right" }}>{description.length}/2000</div>
            </div>

            {error && (
              <div style={{ padding: "11px 14px", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                padding: "13px", borderRadius: 12, border: "none", cursor: loading ? "not-allowed" : "pointer",
                background: loading ? "rgba(249,115,22,0.3)" : "linear-gradient(135deg,#F97316,#FB923C)",
                color: loading ? "rgba(5,13,24,0.5)" : "#050D18",
                fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15,
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? "Submitting…" : "Submit case →"}
            </button>
          </form>
        )}

        {/* Past tickets */}
        {(pastLoading || past.length > 0) && (
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Your cases</div>
            {pastLoading ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Loading…</div>
            ) : past.map(t => (
              <div key={t.case_id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 12, marginBottom: 8 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: STATUS_COLOR[t.status] || "#888", flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.subject}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 3 }}>
                    <span style={{ fontFamily: "monospace", fontSize: 11, color: "#F97316", fontWeight: 700 }}>{t.case_id}</span>
                    <span style={{ fontSize: 10, color: "var(--text-disabled)", display: "flex", alignItems: "center", gap: 3 }}>
                      <Clock size={10} strokeWidth={2} />
                      {new Date(t.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                  </div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: STATUS_COLOR[t.status] || "#888", flexShrink: 0 }}>
                  {STATUS_LABEL[t.status] || t.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
