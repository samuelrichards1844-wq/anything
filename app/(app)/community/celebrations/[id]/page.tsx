"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Empty, Skeleton, toneFor, useToast } from "@/components/ui";
import { dayMonthLong, daysUntilBirthday, handle, inDays, naira, turningAge } from "@/lib/format";

type P = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; date_of_birth: string | null; community_id: string | null };
type Wish = { id: string; message: string; created_at: string; sender_id: string; sender?: { full_name: string | null; username: string | null; avatar_url?: string | null } | null };

const AMOUNTS = [1000, 2000, 5000];

export default function BirthdayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const supabase = createClient();
  const toast = useToast();
  const [me, setMe] = useState<{ id: string; full_name: string | null; wallet_balance: number; is_verified: boolean } | null>(null);
  const [p, setP] = useState<P | null | undefined>(undefined);
  const [community, setCommunity] = useState<string>("");
  const [gifts, setGifts] = useState({ total: 0, people: 0 });
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [amount, setAmount] = useState<number | "other">(2000);
  const [other, setOther] = useState("");
  const [sending, setSending] = useState(false);
  const [wish, setWish] = useState("");
  const [posting, setPosting] = useState(false);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const year = new Date().getFullYear();
      const [{ data: mine }, { data: prof }] = await Promise.all([
        supabase.from("profiles").select("id,full_name,wallet_balance,is_verified").eq("id", user.id).single(),
        supabase.from("profiles").select("id,full_name,username,avatar_url,date_of_birth,community_id").eq("id", id).maybeSingle(),
      ]);
      setMe(mine ? { ...mine, wallet_balance: Number(mine.wallet_balance || 0), is_verified: !!mine.is_verified } : null);
      setP((prof as P) ?? null);
      if (!prof) return;
      const [{ data: c }, { data: bp }, { data: contribs }, { data: w }] = await Promise.all([
        prof.community_id ? supabase.from("sub_communities").select("name").eq("id", prof.community_id).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from("birthday_progress").select("collected_amount,voluntary_gifts").eq("user_id", id).eq("birthday_year", year).maybeSingle(),
        supabase.from("scheduled_contributions").select("contributor_id").eq("recipient_id", id).eq("status", "paid")
          .gte("due_date", `${year}-01-01`),
        supabase.from("birthday_wishes").select("id,message,created_at,sender_id,sender:sender_id(full_name,username,avatar_url)")
          .eq("recipient_id", id).eq("is_public", true).gte("created_at", `${year}-01-01`).order("created_at", { ascending: false }).limit(100),
      ]);
      setCommunity(c?.name ?? "");
      setGifts({
        total: Number(bp?.collected_amount || 0) + Number(bp?.voluntary_gifts || 0),
        people: new Set((contribs || []).map(r => r.contributor_id)).size,
      });
      setWishes((w || []) as unknown as Wish[]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (p && typeof window !== "undefined" && window.location.hash) {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: "smooth" });
    }
  }, [p]);

  const value = amount === "other" ? Number(other || 0) : amount;

  async function sendGift() {
    if (!me || !p) return;
    if (!me.is_verified) { toast.show("Verify your identity before sending gifts."); return; }
    if (value < 100) { toast.show("The smallest gift is ₦100."); return; }
    if (value > me.wallet_balance) { toast.show("Not enough in your wallet. Add money first."); return; }
    setSending(true);
    const res = await fetch("/api/contributions/submit", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient_id: p.id, amount: value, message: wish.trim() || undefined }),
    });
    const j = await res.json().catch(() => ({}));
    setSending(false);
    if (!res.ok) { toast.show(j.error || "Couldn't send the gift."); return; }
    setMe(m => m ? { ...m, wallet_balance: m.wallet_balance - value } : m);
    setGifts(g => ({ total: g.total + value, people: g.people + 1 }));
    toast.show(`${naira(value)} sent to ${handle(p)}`);
  }

  async function aiWish() {
    if (!p) return;
    setWriting(true);
    try {
      const res = await fetch("/api/ai/wish", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientName: p.full_name?.split(" ")[0] || p.username, senderName: me?.full_name?.split(" ")[0], communityName: community }),
      });
      if (!res.ok) { toast.show(res.status === 429 ? "You've used the AI a lot today. Try again later." : "The assistant is busy. Try again."); return; }
      setWish((await res.text()).trim());
    } finally { setWriting(false); }
  }

  async function postWish() {
    if (!p || !wish.trim()) return;
    setPosting(true);
    const res = await fetch("/api/birthday/wish", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient_id: p.id, message: wish.trim(), is_public: true }),
    });
    const j = await res.json().catch(() => ({}));
    setPosting(false);
    if (!res.ok) { toast.show(j.error || "Couldn't post your wish."); return; }
    const { data: { user } } = await supabase.auth.getUser();
    setWishes(prev => [{ id: j.data?.id ?? String(Date.now()), message: wish.trim(), created_at: new Date().toISOString(), sender_id: user?.id ?? "",
      sender: { full_name: me?.full_name ?? null, username: null } }, ...prev]);
    setWish("");
    toast.show("Wish posted");
  }

  if (p === undefined) return <main className="c-screen no-nav"><Skeleton h={220} /><Skeleton h={200} /></main>;
  if (p === null) return <main className="c-screen no-nav"><Empty title="Member not found" /></main>;

  const days = daysUntilBirthday(p.date_of_birth);
  const isMe = me?.id === p.id;
  const isToday = days === 0;
  const headline = isToday ? `${isMe ? "You turn" : `${handle(p)} turns`} ${turningAge(p.date_of_birth)} today`
    : `${isMe ? "Your" : `${handle(p)}'s`} birthday`;
  const shown = showAll ? wishes : wishes.slice(0, 3);

  return (
    <div style={{ minHeight: "100dvh" }}>
      <div style={{ background: "var(--c-orange)", height: 150, position: "relative", overflow: "hidden" }}>
        <Link href="/community/celebrations" aria-label="Back" className="c-icon-btn"
          style={{ position: "absolute", top: 16, left: 16, background: "rgba(255,255,255,.2)", color: "#fff" }}><ChevronLeft size={22} /></Link>
        {[[18, 60], [32, 300], [12, 220], [44, 120], [26, 380]].map(([t, l], i) => (
          <span key={i} style={{ position: "absolute", top: t, left: l, width: i % 2 ? 10 : 16, height: i % 2 ? 10 : 5,
            borderRadius: 6, background: "rgba(255,255,255,.25)", transform: `rotate(${i * 35}deg)` }} />
        ))}
      </div>
      <main className="c-screen no-nav" style={{ marginTop: -80, position: "relative" }}>
        <section className="c-card" style={{ textAlign: "center", paddingTop: 54, position: "relative", overflow: "visible" }}>
          <div style={{ position: "absolute", top: -42, left: "50%", transform: "translateX(-50%)", padding: 5, background: "#fff", borderRadius: "50%" }}>
            <Avatar name={p.full_name} src={p.avatar_url} size="xl" tone="warm" />
          </div>
          <div className="c-h2" style={{ fontSize: 22 }}>{headline}</div>
          <div className="c-small">{[community, p.date_of_birth && dayMonthLong(p.date_of_birth)].filter(Boolean).join(" · ")}
            {!isToday && days !== null && ` · ${inDays(days)}`}</div>
          <div className="c-grid2" style={{ marginTop: 14 }}>
            <div style={{ background: "var(--c-bg)", borderRadius: 14, padding: 12 }}>
              <div className="c-money" style={{ fontSize: 22 }}>{naira(gifts.total)}</div>
              <div className="c-tiny">in gifts{gifts.people ? ` from ${gifts.people} ${gifts.people === 1 ? "person" : "people"}` : ""}</div>
            </div>
            <div style={{ background: "var(--c-bg)", borderRadius: 14, padding: 12 }}>
              <div className="c-money" style={{ fontSize: 22 }}>{wishes.length}</div>
              <div className="c-tiny">wishes</div>
            </div>
          </div>
        </section>

        {!isMe && (
          <section className="c-card" id="gift">
            <div className="c-h3" style={{ marginBottom: 10 }}>Send a gift</div>
            <div className="c-small" style={{ marginBottom: 10 }}>Goes towards their birthday payout. Wallet: {naira(me?.wallet_balance ?? 0)}</div>
            <div className="c-grid3" style={{ gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
              {AMOUNTS.map(a => (
                <button key={a} type="button" className="c-chip green" aria-pressed={amount === a} style={{ justifyContent: "center" }}
                  onClick={() => setAmount(a)}>{naira(a)}</button>
              ))}
              <button type="button" className="c-chip green" aria-pressed={amount === "other"} style={{ justifyContent: "center" }}
                onClick={() => setAmount("other")}>Other</button>
            </div>
            {amount === "other" && (
              <div className="c-input-wrap" style={{ marginTop: 10 }}><span className="prefix">₦</span>
                <input className="c-input" style={{ paddingLeft: 30 }} inputMode="numeric" autoFocus value={other}
                  onChange={e => setOther(e.target.value.replace(/\D/g, ""))} placeholder="Amount" /></div>
            )}
            <button type="button" className="c-btn block" style={{ marginTop: 12 }} disabled={sending || value < 100} onClick={sendGift}>
              {sending ? "Sending…" : `Send ${naira(value)}`}
            </button>
            {me && me.wallet_balance < value && (
              <Link href="/wallet/add" className="c-btn link" style={{ marginTop: 8, fontSize: 13.5 }}>Add money to your wallet</Link>
            )}
          </section>
        )}

        <section className="c-card" id="wish">
          <div className="c-spread" style={{ marginBottom: 10 }}>
            <div className="c-h3">Wishes</div>
            {wishes.length > 3 && (
              <button type="button" className="c-btn link" style={{ fontSize: 14 }} onClick={() => setShowAll(v => !v)}>
                {showAll ? "Show less" : `All ${wishes.length}`}
              </button>
            )}
          </div>
          {wishes.length === 0 ? (
            <div className="c-small" style={{ marginBottom: 12 }}>{isMe ? "Wishes from your community appear here." : "Be the first to wish them well."}</div>
          ) : (
            <div className="c-col" style={{ gap: 10, marginBottom: 12 }}>
              {shown.map(w => (
                <div key={w.id} className="c-row" style={{ alignItems: "flex-start", gap: 10 }}>
                  <Avatar size="sm" name={w.sender?.full_name} src={w.sender?.avatar_url} tone={toneFor(w.sender_id)} />
                  <div className="c-grow" style={{ background: "var(--c-bg)", borderRadius: 14, padding: "8px 12px" }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{handle(w.sender ?? null)}</div>
                    <div style={{ fontSize: 14 }}>{w.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {!isMe && <>
            <textarea className="c-input" maxLength={500} value={wish} onChange={e => setWish(e.target.value)}
              placeholder={`Write a wish for ${handle(p)}`} />
            <div className="c-row" style={{ gap: 8, marginTop: 10 }}>
              <button type="button" className="c-btn outline-green" style={{ flex: 1 }} disabled={writing} onClick={aiWish}>
                <Sparkles size={16} /> {writing ? "Writing…" : "Write with AI"}
              </button>
              <button type="button" className="c-btn dark" style={{ flex: 1 }} disabled={posting || !wish.trim()} onClick={postWish}>
                {posting ? "Posting…" : "Post wish"}
              </button>
            </div>
          </>}
        </section>
      </main>
      {toast.node}
    </div>
  );
}
