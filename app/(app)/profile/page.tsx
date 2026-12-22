import Link from "next/link";
import {
  BadgeCheck, Cake, ChevronRight, FileText, Gift, HeartPulse, HelpCircle, Pencil, Settings, ShieldCheck, Sparkles,
} from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Avatar, HealthRing, ListItem, ProgressBar, SubHeader } from "@/components/ui";
import { daysUntilBirthday, dayMonthLong, handle, inDays, naira } from "@/lib/format";
import { TIERS, TIER_LIMIT, asTier, nextTier, tierName } from "@/lib/money/tiers";
import LogoutButton from "./LogoutButton";

export default async function ProfilePage() {
  const { me, community } = await getMe();
  if (!me) return null;

  const tier = asTier(me.role);
  const next = nextTier(tier);
  const step = TIERS.indexOf(tier);
  const health = Math.round(me.account_health ?? 0);
  const bdays = daysUntilBirthday(me.date_of_birth);
  const since = new Date(me.created_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
  // Engagement (activity) and health (trust and money) are judged differently, so both show.
  const engagement = me.engagement_score;
  const engagementText = engagement < 1000 ? (Math.floor(engagement * 10) / 10).toLocaleString()
    : `${(Math.floor(engagement / 100) / 10).toLocaleString()}k`;

  const menu = [
    { href: "/profile/edit", icon: <Pencil size={18} />, title: "Edit profile", sub: "Name, photo, birthday and address" },
    { href: "/profile/verification", icon: <ShieldCheck size={18} />, title: "Verification centre",
      sub: me.is_verified ? "Level 1 · identity verified" : "Level 0 · verify to borrow and withdraw" },
    { href: "/settings", icon: <Settings size={18} />, title: "Settings", sub: "Notifications, security and automation" },
    { href: "/community/celebrations?view=saved", icon: <Cake size={18} />, title: "Saved birthdays", sub: "People you never want to miss" },
    { href: "/profile/health", icon: <HeartPulse size={18} />, title: "Account health", sub: `${health} · what changed it and why` },
    { href: "/profile/points", icon: <Sparkles size={18} />, title: "Points", sub: "Tasks you can complete for points" },
    { href: "/profile/invite", icon: <Gift size={18} />, title: "Invite and earn", sub: "Bring your people onto Celeray" },
    { href: "/help", icon: <HelpCircle size={18} />, title: "Help and support", sub: "Guides and answers" },
    { href: "/terms", icon: <FileText size={18} />, title: "Terms and privacy", sub: "How Celeray works with your data" },
  ];

  return (
    <main className="c-screen">
      <SubHeader title="Profile" backHref="/home"
        action={<Link href="/settings" className="c-icon-btn" aria-label="Settings"><Settings size={19} /></Link>} />

      <section className="c-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
        <Avatar name={me.full_name} src={me.avatar_url} size="xl" />
        <div>
          <div className="c-h2" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {me.full_name || "Your name"}
            {me.is_verified && <BadgeCheck size={18} color="var(--c-green)" aria-label="Verified" />}
          </div>
          <div className="c-small">{handle(me)} · Member since {since}</div>
        </div>
        <div className="c-row" style={{ gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
          <span className="c-pill">{tierName(tier)}</span>
          <span className="c-pill grey">Level {step + 1}</span>
          {community && <span className="c-pill cream">{community.isAdmin ? "Admin · " : ""}{community.name}</span>}
        </div>
        <Link href="/profile/edit" className="c-btn sm outline" style={{ marginTop: 4 }}>
          <Pencil size={15} /> Edit profile
        </Link>
      </section>

      <section className="c-grid3">
        <Link href="/profile/health" className="c-card tight" style={{ textAlign: "center" }}>
          <div className="c-h3">{health}</div>
          <div className="c-tiny">Account health</div>
        </Link>
        <div className="c-card tight" style={{ textAlign: "center" }} title="Engagement grows as you chat, wish, contribute and check in each day">
          <div className="c-h3">{engagementText}</div>
          <div className="c-tiny">Engagement</div>
        </div>
        <Link href="/profile/points" className="c-card tight" style={{ textAlign: "center" }}>
          <div className="c-h3">{Math.floor(me.cely_balance ?? 0).toLocaleString()}</div>
          <div className="c-tiny">Points</div>
        </Link>
      </section>

      <section className="c-card">
        <div className="c-row" style={{ gap: 14 }}>
          <Link href="/profile/health" aria-label="Account health"><HealthRing value={health} size={72} stroke={8} /></Link>
          <div className="c-grow">
            <div className="c-h3">{tierName(tier)} borrower</div>
            <div className="c-small">Borrow up to {naira(TIER_LIMIT[tier])} on the Market</div>
            {next && (
              <div className="c-small" style={{ marginTop: 4 }}>
                Next: <b>{tierName(next)}</b> · up to {naira(TIER_LIMIT[next])}
              </div>
            )}
          </div>
        </div>
        <div style={{ marginTop: 14 }}>
          <ProgressBar pct={((step + 1) / TIERS.length) * 100} />
          <div className="c-spread c-tiny" style={{ marginTop: 6 }}>
            {TIERS.map(t => (
              <span key={t} style={{ fontWeight: t === tier ? 700 : 400, color: t === tier ? "var(--c-green)" : undefined }}>
                {tierName(t)}
              </span>
            ))}
          </div>
        </div>
        <div className="c-small" style={{ marginTop: 12 }}>
          Repay on time, contribute to birthdays and stay active in your community to move up.
        </div>
      </section>

      {me.date_of_birth && bdays !== null && (
        <Link href="/profile/edit" className="c-card cream c-row" style={{ gap: 12 }}>
          <span className="c-icon-tile" style={{ background: "#fff" }}><Sparkles size={18} /></span>
          <div className="c-grow">
            <div className="c-h3">Your birthday · {dayMonthLong(me.date_of_birth)}</div>
            <div className="c-small">{bdays === 0 ? "It is today. Happy birthday!" : `Coming up ${inDays(bdays)}`}</div>
          </div>
          <ChevronRight size={18} />
        </Link>
      )}

      <section className="c-list">
        {menu.map(m => (
          <ListItem key={m.href} href={m.href} chevron
            leading={<span className="c-icon-tile">{m.icon}</span>}
            title={m.title} sub={m.sub} />
        ))}
      </section>

      <LogoutButton />
    </main>
  );
}
