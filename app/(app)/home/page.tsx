import Link from "next/link";
import {
  ArrowDownToLine, ArrowUpFromLine, Bell, LayoutGrid, PartyPopper,
  RefreshCw, ScanLine, Search, Send, UserPlus,
} from "lucide-react";
import { getMe } from "@/lib/data/me";
import BalanceCard from "@/components/money/BalanceCard";
import { Avatar } from "@/components/ui";
import { dayMonthLong, daysUntilBirthday, handle, naira, turningAge } from "@/lib/format";
import { asTier, tierName } from "@/lib/money/tiers";
import { HealthBar, healthBand } from "@/lib/money/health";
import PromoCarousel, { type Promo } from "./PromoCarousel";
import QuickActions from "@/components/home/QuickActions";
import StreakCard, { type StreakState } from "@/components/home/StreakCard";
import { currentEvent, eventState } from "@/lib/events";

export default async function HomePage() {
  const { supabase, me, community } = await getMe();
  if (!me) return null;

  const todayIso = new Date().toISOString().slice(0, 10);

  // This week in Lagos time (UTC+1), Monday first, for the streak card.
  const lagos = new Date(Date.now() + 3_600_000);
  const todayIndex = (lagos.getUTCDay() + 6) % 7;
  const monday = new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate() - todayIndex));
  const weekDays = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * 86_400_000).toISOString().slice(0, 10));

  const [membersRes, nextDueRes, unreadRes, checkinsRes] = await Promise.all([
    community
      ? supabase.from("profiles").select("id,full_name,username,date_of_birth").eq("community_id", community.id)
      : Promise.resolve({ data: [] as { id: string; full_name: string; username: string | null; date_of_birth: string | null }[] }),
    supabase.from("scheduled_contributions").select("amount,due_date,status")
      .eq("contributor_id", me.id).neq("status", "paid").gte("due_date", todayIso)
      .order("due_date", { ascending: true }).limit(1).maybeSingle(),
    supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("user_id", me.id).eq("is_read", false),
    supabase.from("daily_checkins").select("day").eq("user_id", me.id).gte("day", weekDays[0]).lte("day", weekDays[6]),
  ]);

  // Streak columns arrive with migration 008; until then the card stays hidden.
  const lagosToday = weekDays[todayIndex];
  const yesterday = new Date(new Date(lagosToday).getTime() - 86_400_000).toISOString().slice(0, 10);
  const streak: StreakState | null = checkinsRes.error || me.streak_current === undefined ? null : {
    current: me.streak_last_day && me.streak_last_day >= yesterday ? Number(me.streak_current) : 0,
    best: Number(me.streak_best || 0),
    week: weekDays.map(d => (checkinsRes.data || []).some(c => c.day === d)),
    todayIndex,
  };

  const members = (membersRes.data || []).filter(m => m.id !== me.id);
  const thisWeek = members
    .map(m => ({ m, d: daysUntilBirthday(m.date_of_birth) }))
    .filter((x): x is { m: typeof members[number]; d: number } => x.d !== null && x.d <= 6)
    .sort((a, b) => a.d - b.d);
  const first = thisWeek[0];

  const nextDue = nextDueRes.data as { amount: number; due_date: string } | null;
  const unread = unreadRes.count || 0;
  const tier = asTier(me.role);
  const level = me.is_verified ? 1 : 0;
  const myBirthdayIn = daysUntilBirthday(me.date_of_birth);

  const season = currentEvent();
  const promos: Promo[] = [
    ...(season ? [{ kind: "cream" as const, eyebrow: `Seasonal event · ${eventState(season).daysLeft} days left`, title: season.name, href: `/events/${season.slug}` }] : []),
    {
      kind: "green", eyebrow: "Invite & earn", title: "Bring your street onto Celeray and earn points for every member who joins",
      href: "/profile/invite",
    },
    {
      kind: "green", eyebrow: "Market", title: "Borrow and lend with people you can check, and see the full cost before you agree",
      href: "/market",
    },
    {
      kind: "green", eyebrow: "Celebrations", title: "Save the birthdays of the people you love and get a reminder before each day",
      href: "/community/celebrations?view=saved",
    },
  ];

  return (
    <main className="c-screen">
      <header className="c-home-head">
        <Link href="/profile" aria-label="Your profile" style={{ flexShrink: 0 }}>
          <Avatar name={me.username || me.full_name} src={me.avatar_url} tone="dark" tag={`L${level}`} />
        </Link>
        <Link href="/search" className="c-search">
          <Search size={17} /> <span>Search Celeray</span>
        </Link>
        <div className="c-hh-icons">
          <Link href="/scan" className="c-icon-btn plain c-hh-extra" aria-label="Scan"><ScanLine size={20} /></Link>
          <Link href="/profile/invite" className="c-icon-btn plain c-hh-extra" aria-label="Invite"><UserPlus size={20} /></Link>
          <Link href="/notifications" className="c-icon-btn plain" aria-label="Notifications">
            <Bell size={20} />
            {unread > 0 && <span className="c-dot-badge">{unread > 9 ? "9+" : unread}</span>}
          </Link>
        </div>
      </header>

      <BalanceCard
        amount={me.wallet_balance}
        variant="light"
        footnote={nextDue
          ? <>Next due <strong style={{ color: "var(--c-text)" }}>{naira(nextDue.amount)}</strong> on {dayMonthLong(nextDue.due_date)}</>
          : <>Nothing due right now</>}
      />

      <QuickActions />

      {streak && <StreakCard initial={streak} />}

      {first && first.d === 0 ? (
        <Link href={`/community/celebrations/${first.m.id}`} className="c-card cream c-row">
          <span className="c-icon-tile" style={{ background: "#fff", color: "var(--c-orange)", width: 48, height: 48 }}>
            <PartyPopper size={22} />
          </span>
          <div className="c-grow">
            <div className="c-eyebrow" style={{ color: "var(--c-brown)" }}>Birthday today</div>
            <div className="c-h3" style={{ fontSize: 16 }}>{handle(first.m)} turns {turningAge(first.m.date_of_birth)}</div>
            <div className="c-small" style={{ fontSize: 13 }}>Send a gift or write a wish in {community?.name}.</div>
          </div>
        </Link>
      ) : null}

      <PromoCarousel promos={promos} />

      <section className="c-grid2">
        <Link href="/community/celebrations" className="c-card">
          <div className="c-label" style={{ fontSize: 13 }}>Birthdays this week</div>
          <div className="c-money" style={{ fontSize: 26, margin: "10px 0 6px" }}>{thisWeek.length}</div>
          <div className="c-green-text c-ellipsis">
            {first ? `${handle(first.m)} ${first.d === 0 ? "today" : `in ${first.d} day${first.d === 1 ? "" : "s"}`}` : "None this week"}
          </div>
        </Link>
        <Link href="/profile" className="c-card">
          <div className="c-label" style={{ fontSize: 13 }}>Your points</div>
          <div className="c-money" style={{ fontSize: 26, margin: "10px 0 6px" }}>{me.cely_balance.toLocaleString()}</div>
          <div className="c-green-text">{tierName(tier)} tier</div>
        </Link>
        <Link href="/community/celebrations" className="c-card">
          <div className="c-label" style={{ fontSize: 13 }}>Your birthday</div>
          <div className="c-money" style={{ fontSize: 26, margin: "10px 0 6px" }}>
            {myBirthdayIn === null ? "—" : myBirthdayIn === 0 ? "Today" : `${myBirthdayIn} days`}
          </div>
          <div className="c-green-text">{me.date_of_birth ? dayMonthLong(me.date_of_birth) : "Add it in your profile"}</div>
        </Link>
        <Link href="/profile/health" className="c-card">
          <div className="c-label" style={{ fontSize: 13 }}>Account health</div>
          <div className="c-money" style={{ fontSize: 26, margin: "10px 0 8px" }}>{Math.round(me.account_health)}</div>
          <HealthBar value={me.account_health} />
          <div style={{ marginTop: 6, fontWeight: 600, fontSize: 13, color: healthBand(me.account_health).colour }}>{healthBand(me.account_health).word}</div>
        </Link>
      </section>

      <section className="c-card">
        <div className="c-spread">
          <h2 className="c-h3" style={{ fontSize: 16 }}>Market</h2>
          <Link href="/market" className="c-green-text">See all</Link>
        </div>
        <p className="c-small" style={{ fontSize: 13, marginTop: 8 }}>
          Borrow from lenders you can check: rating, completed loans and the full amount you repay, shown before you agree.
          Your ajo, dues and community record count toward your account health.
        </p>
        <Link href="/market" className="c-btn outline-green block" style={{ marginTop: 14 }}>Open Market</Link>
      </section>
    </main>
  );
}
