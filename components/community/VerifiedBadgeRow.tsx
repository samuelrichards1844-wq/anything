"use client";

// Community settings → About → Verified badge (screen 53, backend migration 026).
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { callMoney } from "@/lib/money/db";
import { Sheet, useToast } from "@/components/ui";

type Status = {
  verified: boolean; verified_at: string | null; can_apply: boolean;
  request: { status: "pending" | "approved" | "declined"; reason: string | null; created_at: string } | null;
};

export default function VerifiedBadgeRow() {
  const toast = useToast();
  const [s, setS] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await callMoney<Status>(createClient(), "community_verification_status");
    if (r.ok) setS(r);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const pending = s?.request?.status === "pending";
  const declined = !s?.verified && s?.request?.status === "declined";
  const value = !s ? "…" : s.verified ? "Verified" : pending ? "Pending" : s.can_apply ? "Apply" : "Not yet";
  const sub = !s ? "" : s.verified ? "Applied through support" : pending ? "Our support team is reviewing it"
    : declined ? `Not approved: ${s.request?.reason ?? ""}` : "Shows members and visitors you're the real thing";
  const tappable = !!s && !s.verified && !pending && s.can_apply;

  return (
    <>
      <button type="button" className="c-item" style={{ width: "100%", textAlign: "left" }} disabled={!tappable} onClick={() => setOpen(true)}>
        <div className="c-grow"><div className="title">Verified badge</div><div className="sub">{sub}</div></div>
        <span className="c-small" style={{ color: s?.verified ? "var(--c-green)" : tappable ? "var(--c-green)" : undefined, fontWeight: tappable ? 600 : 400 }}>{value}</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="c-h2">Apply for the verified badge</div>
        <div className="c-small" style={{ margin: "4px 0 14px" }}>
          Tell our support team who you are: the street, estate, church, school or group, and how members know it&apos;s real. We may reach out before approving.
        </div>
        <div className="c-field"><label htmlFor="vn">About your community</label>
          <textarea id="vn" className="c-input" rows={5} maxLength={600} value={note} onChange={e => setNote(e.target.value)}
            placeholder="Allen Avenue Residents Association, Ikeja. 248 households, registered with the LGA in 2019…" /></div>
        <div className="c-field" style={{ marginTop: 10 }}><label htmlFor="vc">How we can reach you <span style={{ fontWeight: 400, color: "var(--c-text-3)" }}>(optional)</span></label>
          <input id="vc" className="c-input" maxLength={120} value={contact} onChange={e => setContact(e.target.value)} placeholder="Phone or email" /></div>
        <button type="button" className="c-btn block lg" style={{ marginTop: 14 }} disabled={busy || note.trim().length < 10} onClick={async () => {
          setBusy(true);
          const r = await callMoney(createClient(), "community_verification_apply", { p_note: note.trim(), p_contact: contact.trim() || null });
          setBusy(false);
          if (!r.ok) { toast.show(r.error); return; }
          toast.show("Sent to support. We'll let you know.");
          setOpen(false); await load();
        }}>{busy ? "Sending…" : "Send application"}</button>
      </Sheet>
      {toast.node}
    </>
  );
}
