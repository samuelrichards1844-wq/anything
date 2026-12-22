import Link from "next/link";
import { Cake, ChevronRight, Heart, HandCoins, Info, PartyPopper, Plus, Sparkles } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { currentEvent } from "@/lib/events";
import { Avatar, Empty, SubHeader } from "@/components/ui";
import { toneFor } from "@/lib/tone";
import { dateTile, dayMonthLong, daysUntilBirthday, handle, inDays, naira, turningAge } from "@/lib/format";
import SaveButton from "./SaveButton";
import RoomTabs from "@/components/community/RoomTabs";
import RoomChat from "@/components/community/RoomChat";
import BirthdayContributions from "./BirthdayContributions";
import SavedBirthdays from "./SavedBirthdays";
import BirthdayCalendar from "./BirthdayCalendar";
import { CelebrationTypeView, type CelebrationType } from "@/components/community/CelebrationTypes";

type Member = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; date_of_birth: string };

type View = "upcoming" | "contributions" | "saved" | "chat" | "type" | "calendar";

/**
 * Birthdays: one screen with Birthdays | Chat tabs, and Upcoming and Birthday
 * contributions views that load in place (?view=contributions, ?view=chat).
 */
export default async function BirthdaysPage({ searchParams }: { searchParams: Promise<{ view?: string; t?: string }> }) {
  const { view: v, t: typeId } = await searchParams;
  const view: View = v === "contributions" || v === "saved" || v === "chat" || v === "type" || v === "calendar" ? v : "upcoming";
  const { supabase, me, community } = await getMe();
  if (!me) return null;
  if (!community) {
    return (
      <main className="c-screen">
        <SubHeader title="Birthdays" backHref="/community?tab=contributions" />
        <Empty icon={<Cake size={20} />} title="Join a community first"
          body="Birthdays are celebrated with the people in your community."
          action={<Link href="/search?tab=communities" className="c-btn">Find your community</Link>} />
      </main>
    );
  }

  const tabs = (chatId: string) => (
    <RoomTabs tabs={[
      { label: "Birthdays", href: "/community/celebrations", active: view !== "chat" },
      { label: "Chat", href: `/community/celebrations?view=chat`, active: view === "chat" },
    ]} />
  );

  // Chat loads in place, under the same header and tabs.
  if (view === "chat") {
    const { data: ch } = await supabase.from("community_channels").select("id").eq("community_id", community.id).eq("type", "birthday").limit(1).maybeSingle();
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Birthdays" subtitle={community.name} backHref="/community?tab=contributions" />
        {ch ? <>{tabs(ch.id)}<RoomChat channelId={ch.id} embedded /></>
          : <Empty icon={<Cake size={20} />} title="No birthday chat yet" body="Your community's birthday chat will show here." />}
      </main>
    );
  }

  const year = new Date().getFullYear();
  const [membersRes, savedRes, channelRes] = await Promise.all([
    supabase.from("profiles").select("id,full_name,username,avatar_url,date_of_birth")
      .eq("community_id", community.id).not("date_of_birth", "is", null).limit(1000),
    supabase.from("saved_birthdays").select("saved_user_id").eq("user_id", me.id),
    supabase.from("community_channels").select("id").eq("community_id", community.id).eq("type", "birthday").limit(1).maybeSingle(),
  ]);
  const members = ((membersRes.data || []) as Member[])
    .map(m => ({ ...m, days: daysUntilBirthday(m.date_of_birth) ?? 999 }))
    .sort((a, b) => a.days - b.days);
  const saved = new Set((savedRes.data || []).map(r => r.saved_user_id as string));
  const others = members.filter(m => m.id !== me.id);
  const today = others.filter(m => m.days === 0);
  const upcoming = others.filter(m => m.days > 0 && m.days <= 60).slice(0, 12);

  // Gifts this quarter: what members collected for birthdays falling in it.
  const q = Math.floor(new Date().getMonth() / 3);
  const qStart = new Date(Date.UTC(year, q * 3, 1)).toISOString().slice(0, 10);
  const qEnd = new Date(Date.UTC(year, q * 3 + 3, 0)).toISOString().slice(0, 10);
  const ids = members.map(m => m.id);
  const { data: progress } = ids.length
    ? await supabase.from("birthday_progress").select("user_id,collected_amount,voluntary_gifts,birthday_date,birthday_year")
        .in("user_id", ids).eq("birthday_year", year)
    : { data: [] as { user_id: string; collected_amount: number; voluntary_gifts: number; birthday_date: string | null }[] };
  const prog = (progress || []) as { user_id: string; collected_amount: number | null; voluntary_gifts: number | null; birthday_date: string | null }[];
  const inQuarter = prog.filter(p => p.birthday_date && p.birthday_date >= qStart && p.birthday_date <= qEnd);
  const quarterTotal = inQuarter.reduce((s, p) => s + Number(p.collected_amount || 0) + Number(p.voluntary_gifts || 0), 0);
  const quarterBirthdays = members.filter(m => {
    const d = new Date(m.date_of_birth); return Math.floor(d.getUTCMonth() / 3) === q;
  }).length;
  const giftsFor = (id: string) => {
    const p = prog.find(x => x.user_id === id);
    return p ? Number(p.collected_amount || 0) + Number(p.voluntary_gifts || 0) : 0;
  };

  // Wishes for today's birthdays.
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const wishCounts: Record<string, number> = {};
  if (today.length) {
    const { data: w } = await supabase.from("birthday_wishes").select("recipient_id")
      .in("recipient_id", today.map(t => t.id)).gte("created_at", new Date(startOfDay.getTime() - 86_400_000).toISOString());
    for (const r of w || []) wishCounts[r.recipient_id as string] = (wishCounts[r.recipient_id as string] || 0) + 1;
  }

  // Celebration tabs an admin has turned on (weddings, new babies…), migration 025.
  const { data: ctData } = await supabase.rpc("celebration_types_mine");
  const ct = (ctData || {}) as { staff?: boolean; types?: CelebrationType[] };
  const ctypes = ct.types || [];
  const activeType = view === "type" ? ctypes.find(x => x.id === typeId) : undefined;

  const myDays = daysUntilBirthday(me.date_of_birth);
  const qLabel = ["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"][q];

  const season = currentEvent();
  return (
    <main className="c-screen">
      <SubHeader title="Birthdays" subtitle={community.name} backHref="/community?tab=contributions" />
      {channelRes.data && tabs(channelRes.data.id)}

      <div className="c-chips scroll">
        <Link href="/community/celebrations" replace scroll={false} className="c-chip" aria-pressed={view === "upcoming"}><Cake size={15} /> Upcoming</Link>
        <Link href="/community/celebrations?view=contributions" replace scroll={false} className="c-chip" aria-pressed={view === "contributions"}><HandCoins size={15} /> Birthday contributions</Link>
        <Link href="/community/celebrations?view=saved" replace scroll={false} className="c-chip" aria-pressed={view === "saved"}><Heart size={15} /> Saved</Link>
        {ctypes.map(x => (
          <Link key={x.id} href={`/community/celebrations?view=type&t=${x.id}`} replace scroll={false} className="c-chip" aria-pressed={activeType?.id === x.id}>
            <PartyPopper size={15} /> {x.name}{x.open.length ? ` · ${x.open.length}` : ""}
          </Link>
        ))}
        {ct.staff && <Link href="/community/celebrations/new" className="c-chip"><Plus size={15} /> New</Link>}
        {season && <Link href={`/events/${season.slug}`} className="c-chip"><Sparkles size={15} /> {season.name}</Link>}
      </div>

      {activeType && <CelebrationTypeView type={activeType} staff={!!ct.staff} meId={me.id} />}

      {view !== "type" && <section className="c-grid2">
        <Link href={me.date_of_birth ? `/community/celebrations/${me.id}` : "/profile/edit"} className="c-card dark">
          <div className="c-small">{myDays === 0 ? "Your birthday is" : "Your birthday in"}</div>
          <div className="c-display" style={{ fontSize: 30, color: "#fff" }}>
            {myDays === null ? "Add it" : myDays === 0 ? "Today" : `${myDays} day${myDays === 1 ? "" : "s"}`}
          </div>
          <div className="c-small">{me.date_of_birth ? dayMonthLong(me.date_of_birth) : "Set your birthday"}</div>
        </Link>
        <div className="c-card">
          <div className="c-small">Gifts this quarter</div>
          <div className="c-money" style={{ fontSize: 24 }}>{naira(quarterTotal)}</div>
          <div className="c-green-text c-small">{qLabel} · {quarterBirthdays} birthday{quarterBirthdays === 1 ? "" : "s"}</div>
        </div>
      </section>}

      {view === "calendar" && <BirthdayCalendar people={members.map(m => {
        const [, mm, dd] = m.date_of_birth.slice(0, 10).split("-").map(Number);
        return { id: m.id, name: m.full_name || m.username || "Member", handle: handle(m), avatar_url: m.avatar_url, month: mm, day: dd, me: m.id === me.id };
      })} />}
      {view === "contributions" && <BirthdayContributions supabase={supabase} me={me} community={community} />}
      {view === "saved" && <SavedBirthdays supabase={supabase} meId={me.id} />}

      {view === "upcoming" && <>
      {today.length > 0 && <>
        <div className="c-section-label">Today</div>
        {today.map(t => (
          <section key={t.id} className="c-card cream">
            <Link href={`/community/celebrations/${t.id}`} className="c-row" style={{ gap: 12 }}>
              <Avatar name={t.full_name} src={t.avatar_url} size="lg" tone="warm" />
              <div className="c-grow">
                <div className="c-h3">{handle(t)} turns {turningAge(t.date_of_birth)}</div>
                <div className="c-small">{wishCounts[t.id] || 0} wishes · {naira(giftsFor(t.id))} in gifts so far</div>
              </div>
            </Link>
            <div className="c-row" style={{ gap: 8, marginTop: 12 }}>
              <Link href={`/community/celebrations/${t.id}#gift`} className="c-btn dark" style={{ flex: 1 }}>Send a gift</Link>
              <Link href={`/community/celebrations/${t.id}#wish`} className="c-btn outline" style={{ flex: 1 }}>Write a wish</Link>
            </div>
          </section>
        ))}
      </>}

      <div id="birthdays" className="c-section-label c-spread">
        <span>Upcoming birthdays</span>
        <Link href="/community/celebrations?view=calendar" replace scroll={false} className="c-green-text" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 600 }}>Calendar view</Link>
      </div>
      {upcoming.length === 0 ? (
        <Empty icon={<Cake size={20} />} title="No birthdays in the next two months"
          body="When members add their birthdays, they show up here." />
      ) : (
        <section className="c-list">
          {upcoming.map(m => {
            const tile = dateTile(m.date_of_birth);
            const turning = turningAge(m.date_of_birth);
            const milestone = turning && turning % 5 === 0;
            return (
              <div key={m.id} className="c-item">
                <Link href={`/community/celebrations/${m.id}`} className="c-row c-grow" style={{ gap: 12 }}>
                <div style={{ width: 40, textAlign: "center", flexShrink: 0 }}>
                  <div className="c-h3" style={{ fontSize: 19 }}>{tile.day}</div>
                  <div className="c-tiny">{tile.month}</div>
                </div>
                <Avatar name={m.full_name} src={m.avatar_url} size="sm" tone={toneFor(m.id)} />
                <div className="c-grow">
                  <div className="title c-ellipsis">{handle(m)}</div>
                  <div className="sub">{inDays(m.days)[0].toUpperCase() + inDays(m.days).slice(1)}{milestone ? ` · turning ${turning}` : ""}</div>
                </div>
                </Link>
                <SaveButton meId={me.id} userId={m.id} saved={saved.has(m.id)} />
              </div>
            );
          })}
        </section>
      )}

      <Link href="/community/celebrations?view=saved" replace scroll={false} className="c-card c-row" style={{ gap: 12 }}>
        <span className="c-icon-tile"><Heart size={18} /></span>
        <div className="c-grow">
          <div className="c-h3">Saved birthdays</div>
          <div className="c-small">{saved.size ? `${saved.size} saved · we remind you before each one` : "Bookmark birthdays you never want to miss"}</div>
        </div>
        <ChevronRight size={18} />
      </Link>

      <div className="c-card c-row" style={{ alignItems: "flex-start", gap: 10 }}>
        <Info size={18} color="var(--c-green)" style={{ flexShrink: 0, marginTop: 2 }} />
        <div className="c-small">
          Every member's birthday shows up here on its own once they add their date. Gifts and contributions go to the birthday person. Weddings, new babies and other occasions get their own tab when an admin turns them on.
        </div>
      </div>
      </>}
    </main>
  );
}
