"use client";

import { useEffect, useState } from "react";
import { Ticket } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Chips, Empty, Skeleton, SubHeader, useToast } from "@/components/ui";
import { shortTime } from "@/lib/format";

type T = { case_id: string; subject: string; status: string; created_at: string };
const CATS = ["Repairs", "Security", "Report a member", "Request", "Payments", "Other"] as const;
type Cat = (typeof CATS)[number];
const STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "cream" }, in_progress: { label: "In progress", cls: "" }, in_review: { label: "In review", cls: "" },
  resolved: { label: "Resolved", cls: "grey" }, closed: { label: "Closed", cls: "grey" },
};

export default function TicketsPage() {
  const supabase = createClient();
  const toast = useToast();
  const [communityId, setCommunityId] = useState<string | null>(null);
  const [tickets, setTickets] = useState<T[] | null>(null);
  const [cat, setCat] = useState<Cat>("Repairs");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: p } = await supabase.from("profiles").select("community_id").eq("id", user.id).single();
      setCommunityId(p?.community_id ?? null);
      const res = await fetch("/api/community/tickets");
      const j = await res.json().catch(() => ({ tickets: [] }));
      setTickets(j.tickets || []);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit() {
    const body = text.trim();
    if (body.length < 5) { toast.show("Describe the issue in a few words."); return; }
    setBusy(true);
    const subject = `${cat}: ${body.split(/\n/)[0].slice(0, 60)}`;
    const res = await fetch("/api/community/tickets", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, description: body, community_id: communityId }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { toast.show(j.error || "Couldn't raise the ticket."); return; }
    setTickets(prev => [{ case_id: j.case_id, subject, status: "open", created_at: j.created_at ?? new Date().toISOString() }, ...(prev || [])]);
    setText("");
    toast.show(`Ticket ${j.case_id} raised`);
  }

  return (
    <main className="c-screen">
      <SubHeader title="# Tickets" subtitle="Goes to your admins and moderators" backHref="/community" />

      <section className="c-card c-col">
        <div className="c-h3">Raise a ticket</div>
        <Chips value={cat} onChange={setCat} variant="green" options={CATS.map(c => ({ value: c, label: c }))} />
        <textarea className="c-input" value={text} maxLength={1000} onChange={e => setText(e.target.value)} placeholder="What's the issue?" />
        <button type="button" className="c-btn block" disabled={busy} onClick={submit}>{busy ? "Submitting…" : "Submit ticket"}</button>
      </section>

      <div className="c-section-label">Your tickets</div>
      {tickets === null ? <><Skeleton h={64} /><Skeleton h={64} /></> : tickets.length === 0 ? (
        <Empty icon={<Ticket size={20} />} title="No tickets yet" body="Broken streetlight, a noisy generator, a payment problem: raise it here." />
      ) : (
        <section className="c-list">
          {tickets.map(t => {
            const s = STATUS[t.status] || { label: t.status, cls: "grey" };
            return (
              <div key={t.case_id} className="c-item" style={{ alignItems: "flex-start" }}>
                <div className="c-grow">
                  <div className="c-tiny">#{t.case_id}</div>
                  <div className="title">{t.subject}</div>
                  <div className="sub">Raised {shortTime(t.created_at)}</div>
                </div>
                <span className={`c-pill ${s.cls}`}>{s.label}</span>
              </div>
            );
          })}
        </section>
      )}
      {toast.node}
    </main>
  );
}
