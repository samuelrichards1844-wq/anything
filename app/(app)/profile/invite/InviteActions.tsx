"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Share2, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { callMoney } from "@/lib/money/db";
import { Avatar, Empty, Sheet, Skeleton, SubHeader, toneFor, useToast } from "@/components/ui";

type Invite = { id: string; username: string | null; full_name: string | null; avatar_url: string | null; done: boolean; points: number | null };
type Summary = { code: string; reward: number; can_claim: boolean; invited: number; verified: number; points: number; invites: Invite[] };

export default function InviteScreen() {
  const toast = useToast();
  const [s, setS] = useState<Summary | null>(null);
  const [terms, setTerms] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claim, setClaim] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await callMoney<Summary>(createClient(), "invite_summary");
    if (r.ok) setS(r); else toast.show(r.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void load(); }, [load]);

  function share() {
    if (!s) return;
    const url = `${window.location.origin}/signup?ref=${encodeURIComponent(s.code)}`;
    const text = `Join me on Celeray, where communities celebrate birthdays and save together. Use my code ${s.code}.`;
    if (navigator.share) navigator.share({ title: "Join me on Celeray", text, url }).catch(() => {});
    else navigator.clipboard?.writeText(`${text} ${url}`).then(() => toast.show("Invite link copied"));
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Invite and earn" backHref="/profile" />
      <section className="c-card green">
        <div className="c-h2" style={{ color: "#fff" }}>Bring your people onto Celeray</div>
        <div className="c-small" style={{ marginTop: 4 }}>
          Earn {s ? s.reward.toLocaleString() : "…"} points for every friend who signs up and reaches Level 1.
        </div>
        <div className="c-row" style={{ background: "rgba(255,255,255,.14)", borderRadius: 14, padding: "6px 6px 6px 16px", marginTop: 14 }}>
          <span className="c-grow" style={{ fontWeight: 700, letterSpacing: ".06em", color: "#fff", fontSize: 17 }}>{s?.code ?? "……"}</span>
          <button type="button" className="c-btn sm" style={{ background: "#fff", color: "var(--c-green)" }} disabled={!s}
            onClick={() => s && navigator.clipboard?.writeText(s.code).then(() => toast.show("Code copied"))}>
            <Copy size={14} /> Copy
          </button>
        </div>
        <button type="button" className="c-btn block dark" style={{ marginTop: 10 }} disabled={!s} onClick={share}><Share2 size={17} /> Share invite link</button>
      </section>

      <section className="c-grid3">
        {[["Invited", s?.invited], ["Reached Level 1", s?.verified], ["Points earned", s?.points]].map(([label, v], i) => (
          <div key={label as string} className="c-card tight">
            <div className="c-money" style={{ fontSize: 22, color: i === 2 ? "var(--c-green)" : undefined }}>{v === undefined ? "–" : Number(v).toLocaleString()}</div>
            <div className="c-tiny">{label}</div>
          </div>
        ))}
      </section>

      <div className="c-section-label">Your invites</div>
      {!s ? <Skeleton h={140} /> : s.invites.length === 0 ? (
        <div className="c-card"><Empty icon={<UserPlus size={20} />} title="No invites yet" body="Share your link. Friends who sign up with it show here." /></div>
      ) : (
        <section className="c-list">
          {s.invites.map(p => (
            <div key={p.id} className="c-item">
              <Avatar name={p.username || p.full_name} src={p.avatar_url} tone={toneFor(p.id)} />
              <div className="c-grow">
                <div className="title">@{p.username ?? "member"}</div>
                <div className="sub">{p.done ? `Reached Level 1 · +${p.points} points` : "Signed up · needs Level 1"}</div>
              </div>
              <span className="c-strong" style={{ fontSize: 13.5, color: p.done ? "var(--c-green)" : "var(--c-amber, #A0522D)" }}>{p.done ? "Done" : "Pending"}</span>
            </div>
          ))}
        </section>
      )}

      <div className="c-row" style={{ justifyContent: "center", gap: 18 }}>
        {s?.can_claim && <button type="button" className="c-btn link" onClick={() => setClaimOpen(true)}>Got an invite code?</button>}
        <button type="button" className="c-btn link" onClick={() => setTerms(true)}>Invite terms</button>
      </div>

      <Sheet open={terms} onClose={() => setTerms(false)}>
        <div className="c-h2" style={{ marginBottom: 10 }}>Invite terms</div>
        <ul className="c-small" style={{ paddingLeft: 18, lineHeight: 1.6, color: "var(--c-text)" }}>
          <li>You earn {s?.reward ?? 300} points when someone who used your code reaches Level 1 (verified).</li>
          <li>A code has to be used within 14 days of the new member signing up, and only one code per member.</li>
          <li>Points are for rewards in Celeray. They are never wallet money and can&apos;t be withdrawn.</li>
          <li>Fake or duplicate accounts don&apos;t count, and their points can be taken back.</li>
        </ul>
      </Sheet>

      <Sheet open={claimOpen} onClose={() => setClaimOpen(false)}>
        <div className="c-h2">Enter an invite code</div>
        <div className="c-small" style={{ margin: "4px 0 12px" }}>The friend who invited you earns points when you reach Level 1.</div>
        <input className="c-input" autoCapitalize="characters" maxLength={13} value={claim} placeholder="CHIDI-7Q2K"
          onChange={e => setClaim(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} />
        <button type="button" className="c-btn block lg" style={{ marginTop: 12 }} disabled={busy || claim.length < 6} onClick={async () => {
          setBusy(true);
          const r = await callMoney<{ inviter: string }>(createClient(), "invite_claim", { p_code: claim });
          setBusy(false);
          if (!r.ok) { toast.show(r.error); return; }
          toast.show(`Thanks! @${r.inviter} invited you.`);
          setClaimOpen(false); await load();
        }}>{busy ? "Checking…" : "Use code"}</button>
      </Sheet>
      {toast.node}
    </main>
  );
}
