"use client";

// Celebrations beyond birthdays (screen 33, backend migration 025): the admin's New celebration
// form, and the tab that lists one type's open occasions with "Add yours".
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Baby, Cake, GraduationCap, Heart, Plus, Gem, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { callMoney } from "@/lib/money/db";
import { Avatar, BottomBar, Empty, Sheet, useToast } from "@/components/ui";
import { toneFor } from "@/lib/tone";
import { naira } from "@/lib/format";

export type CelebrationType = {
  id: string; kind: string; name: string; who_adds: "members" | "admins"; gifts: string[]; community_gift: number; can_add: boolean;
  open: { id: string; title: string; closes_on: string | null; beneficiary_id: string; username: string | null; full_name: string | null;
          avatar_url: string | null; raised: number; givers: number }[];
};

const KINDS = [
  { kind: "wedding", label: "Weddings", icon: Gem },
  { kind: "new_baby", label: "New babies", icon: Baby },
  { kind: "graduation", label: "Graduations", icon: GraduationCap },
  { kind: "anniversary", label: "Anniversaries", icon: Heart },
  { kind: "celebration", label: "Custom", icon: Plus },
] as const;
const GIFTS = [{ v: "cash", label: "Cash" }, { v: "gift_cards", label: "Gift cards" }, { v: "airtime", label: "Airtime or data" }];

export function NewCelebrationForm({ communityName, members, existing, current }: { communityName: string; members: number; existing: string[]; current?: CelebrationType }) {
  const router = useRouter();
  const toast = useToast();
  const [kind, setKind] = useState<string>(current?.kind ?? KINDS.find(k => !existing.includes(k.kind))?.kind ?? "celebration");
  const [name, setName] = useState(current?.name ?? "");
  const [named, setNamed] = useState(!!current);
  const [who, setWho] = useState<"members" | "admins">(current?.who_adds ?? "members");
  const [gifts, setGifts] = useState<string[]>(current?.gifts ?? ["cash", "gift_cards", "airtime"]);
  const [gift, setGift] = useState(current?.community_gift ? String(current.community_gift) : "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (named) return;
    const k = KINDS.find(x => x.kind === kind);
    setName(kind === "celebration" ? "" : `${communityName.split(" ").slice(0, 2).join(" ")} ${k?.label.toLowerCase()}`.slice(0, 40));
  }, [kind, communityName, named]);

  const tile = (active: boolean, disabled = false): React.CSSProperties => ({
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 84, padding: 10,
    borderRadius: 16, border: `1.5px solid ${active ? "var(--c-green)" : "var(--c-line)"}`, background: active ? "var(--c-mint)" : "#fff",
    color: disabled ? "var(--c-text-3)" : active ? "var(--c-green)" : "var(--c-text)", fontWeight: 600, fontSize: 14,
  });

  async function create() {
    setBusy(true);
    const r = await callMoney<{ type_id: string }>(createClient(), "celebration_type_save", {
      p_kind: kind, p_name: name.trim(), p_who_adds: who, p_gifts: gifts, p_community_gift: Number(gift || 0), p_id: current && current.kind === kind ? current.id : null,
    });
    setBusy(false);
    if (!r.ok) { toast.show(r.error); return; }
    router.replace(`/community/celebrations?view=type&t=${r.type_id}`);
    router.refresh();
  }

  return (
    <>
      <section className="c-card">
        <div className="c-strong" style={{ marginBottom: 10 }}>What are we celebrating?</div>
        <div className="c-grid3" style={{ gap: 8 }}>
          <div style={tile(false, true)}><Cake size={20} /><span>Birthdays</span><span className="c-tiny" style={{ marginTop: -4 }}>Already on</span></div>
          {KINDS.map(k => {
            const on = existing.includes(k.kind) && k.kind !== "celebration";
            return (
              <button key={k.kind} type="button" style={tile(kind === k.kind)} onClick={() => setKind(k.kind)} aria-pressed={kind === k.kind}>
                <k.icon size={20} /><span>{k.label}</span>{on && <span className="c-tiny" style={{ marginTop: -4 }}>On · edit</span>}
              </button>
            );
          })}
        </div>
        <div className="c-field" style={{ marginTop: 16 }}><label htmlFor="cn">Name members will see</label>
          <input id="cn" className="c-input" maxLength={40} value={name} placeholder="Promotions, house warmings…"
            onChange={e => { setName(e.target.value); setNamed(true); }} /></div>
      </section>

      <section className="c-card">
        <div className="c-strong" style={{ marginBottom: 10 }}>Who gets celebrated</div>
        <div className="c-grid2" style={{ gap: 8 }}>
          {([["members", "Members add their own"], ["admins", "Admins add them"]] as const).map(([v, label]) => (
            <button key={v} type="button" style={{ ...tile(who === v), minHeight: 48, flexDirection: "row" }} onClick={() => setWho(v)} aria-pressed={who === v}>{label}</button>
          ))}
        </div>
        <div className="c-strong" style={{ margin: "16px 0 6px" }}>Gifts members can send</div>
        {GIFTS.map(g => (
          <label key={g.v} className="c-row" style={{ gap: 10, padding: "6px 0", fontSize: 15 }}>
            <input type="checkbox" checked={gifts.includes(g.v)} style={{ width: 20, height: 20, accentColor: "var(--c-green)" }}
              onChange={e => setGifts(s => e.target.checked ? [...s, g.v] : s.filter(x => x !== g.v))} />
            {g.label}
          </label>
        ))}
        <div className="c-strong" style={{ margin: "14px 0 6px" }}>Gift from the community balance <span style={{ fontWeight: 400, color: "var(--c-text-3)" }}>(optional)</span></div>
        <div className="c-row" style={{ gap: 10 }}>
          <div className="c-input-wrap" style={{ width: 130 }}><span className="prefix">₦</span>
            <input className="c-input" style={{ paddingLeft: 28 }} inputMode="numeric" value={gift} placeholder="0"
              onChange={e => setGift(e.target.value.replace(/\D/g, "").slice(0, 7))} /></div>
          <span className="c-tiny">per person. Needs the same votes as a withdrawal.</span>
        </div>
      </section>

      <BottomBar>
        <div className="c-tiny" style={{ marginBottom: 8 }}>It appears as a new tab in the Celebrations room for all {members.toLocaleString()} members.</div>
        <button type="button" className="c-btn block lg" disabled={busy || name.trim().length < 2 || gifts.length === 0} onClick={create}>
          {busy ? "Saving…" : current ? "Save changes" : "Create celebration"}
        </button>
      </BottomBar>
      {toast.node}
    </>
  );
}

export function CelebrationTypeView({ type, staff, meId }: { type: CelebrationType; staff: boolean; meId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [closes, setCloses] = useState("");
  const [forWho, setForWho] = useState(meId);
  const [people, setPeople] = useState<{ id: string; username: string | null; full_name: string | null }[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!adding || !staff || people.length) return;
    (async () => {
      const sb = createClient();
      const { data: me } = await sb.from("profiles").select("community_id").eq("id", meId).single();
      const { data } = await sb.from("profiles").select("id,username,full_name").eq("community_id", me?.community_id).order("username").limit(500);
      setPeople(data || []);
    })();
  }, [adding, staff, people.length, meId]);

  const giftNote = [
    type.gifts.includes("cash") && "cash",
    type.gifts.includes("gift_cards") && "gift cards",
    type.gifts.includes("airtime") && "airtime",
  ].filter(Boolean).join(", ");

  return (
    <>
      <section className="c-card mint">
        <div className="c-strong">{type.name}</div>
        <div className="c-small" style={{ marginTop: 2 }}>
          {type.who_adds === "members" ? "Members add their own." : "Admins add them."} Gifts: {giftNote}.
          {type.community_gift > 0 && ` The community adds ${naira(type.community_gift)} each, after a vote.`}
        </div>
        <div className="c-row" style={{ gap: 8, marginTop: 12 }}>
          {type.can_add && <button type="button" className="c-btn sm" onClick={() => setAdding(true)}>{staff ? "Add one" : "Add yours"}</button>}
          {staff && <Link href={`/community/celebrations/new?edit=${type.kind}`} className="c-btn sm outline">Settings</Link>}
          {staff && <button type="button" className="c-btn sm link" onClick={async () => {
            const r = await callMoney(createClient(), "celebration_type_off", { p_id: type.id });
            if (!r.ok) { toast.show(r.error); return; }
            router.replace("/community/celebrations"); router.refresh();
          }}>Turn off</button>}
        </div>
      </section>

      {type.open.length === 0 ? (
        <div className="c-card"><Empty icon={<Gem size={20} />} title={`No ${type.name.toLowerCase()} right now`}
          body={type.can_add ? (staff ? "Add one and the community is told." : "Got one coming up? Add yours and your community can celebrate with you.") : "Your admins add these. They'll show here."} /></div>
      ) : (
        <section className="c-list">
          {type.open.map(o => (
            <Link key={o.id} href={`/community/celebrations/c/${o.id}`} className="c-item">
              <Avatar name={o.full_name} src={o.avatar_url} tone={toneFor(o.beneficiary_id)} />
              <div className="c-grow" style={{ minWidth: 0 }}>
                <div className="title c-ellipsis">{o.title}</div>
                <div className="sub">{naira(o.raised)} from {o.givers} {o.givers === 1 ? "person" : "people"}{o.closes_on ? ` · closes ${new Date(o.closes_on).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}</div>
              </div>
              <span className="c-btn sm outline">{o.beneficiary_id === meId ? "View" : "Gift"}</span>
            </Link>
          ))}
        </section>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)}>
        <div className="c-spread"><div className="c-h2">{staff ? `Add to ${type.name}` : "Add yours"}</div>
          <button type="button" className="c-icon-btn plain" aria-label="Close" onClick={() => setAdding(false)}><X size={18} /></button></div>
        <div className="c-col" style={{ gap: 12, marginTop: 12 }}>
          {staff && (
            <div className="c-field"><label htmlFor="cw">Who&apos;s being celebrated</label>
              <select id="cw" className="c-input" value={forWho} onChange={e => setForWho(e.target.value)}>
                <option value={meId}>Me</option>
                {people.filter(p => p.id !== meId).map(p => <option key={p.id} value={p.id}>@{p.username ?? p.full_name}</option>)}
              </select></div>
          )}
          <div className="c-field"><label htmlFor="ct">Title</label>
            <input id="ct" className="c-input" maxLength={80} value={title} onChange={e => setTitle(e.target.value)} placeholder="Bisi & Femi's wedding" /></div>
          <div className="c-field"><label htmlFor="cc">Gifts close on</label>
            <input id="cc" className="c-input" type="date" value={closes} onChange={e => setCloses(e.target.value)} />
            <span className="c-hint">Leave empty for two weeks from today.</span></div>
          <button type="button" className="c-btn block lg" disabled={busy} onClick={async () => {
            setBusy(true);
            const r = await callMoney<{ collection_id: string; community_gift: string }>(createClient(), "celebration_start", {
              p_type: type.id, p_title: title.trim(), p_beneficiary: staff ? forWho : null, p_closes_on: closes || null, p_description: null,
            });
            setBusy(false);
            if (!r.ok) { toast.show(r.error); return; }
            toast.show(r.community_gift === "voting" ? "Added. The community gift is up for a vote." : "Added. Your community has been told.");
            setAdding(false);
            router.push(`/community/celebrations/c/${r.collection_id}`);
          }}>{busy ? "Adding…" : "Add"}</button>
        </div>
      </Sheet>
      {toast.node}
    </>
  );
}
