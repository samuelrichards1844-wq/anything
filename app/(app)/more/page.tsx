import Link from "next/link";
import {
  ArrowDownToLine, Bookmark, Cake, CreditCard, Gamepad2, HelpCircle, History, MessageCircle, Plus,
  QrCode, RefreshCw, Send, Settings, Sparkles, Ticket, TrendingUp, UserPlus, PartyPopper, Sparkle,
} from "lucide-react";
import { SubHeader } from "@/components/ui";

const GROUPS: { label: string; items: { href: string; label: string; Icon: typeof Send }[] }[] = [
  { label: "Money", items: [
    { href: "/wallet/add", label: "Add money", Icon: Plus },
    { href: "/wallet/send", label: "Send", Icon: Send },
    { href: "/wallet/withdraw", label: "Withdraw", Icon: ArrowDownToLine },
    { href: "/wallet/activity", label: "Activity", Icon: History },
    { href: "/market", label: "Market", Icon: TrendingUp },
    { href: "/community/ajo", label: "Ajo", Icon: RefreshCw },
  ] },
  { label: "Community", items: [
    { href: "/community/celebrations", label: "Celebrations", Icon: Cake },
    { href: "/community?tab=contributions", label: "Contributions", Icon: CreditCard },
    { href: "/community/games", label: "Games", Icon: Gamepad2 },
    { href: "/community/tickets", label: "Tickets", Icon: Ticket },
    { href: "/events/owambe", label: "Events", Icon: PartyPopper },
    { href: "/assistant", label: "Assistant", Icon: Sparkle },
    { href: "/chats", label: "Chats", Icon: MessageCircle },
    { href: "/profile/saved-birthdays", label: "Saved", Icon: Bookmark },
  ] },
  { label: "You", items: [
    { href: "/profile/points", label: "Points", Icon: Sparkles },
    { href: "/profile/invite", label: "Invite", Icon: UserPlus },
    { href: "/scan", label: "Scan", Icon: QrCode },
    { href: "/settings", label: "Settings", Icon: Settings },
    { href: "/help", label: "Help", Icon: HelpCircle },
  ] },
];

export default function MorePage() {
  return (
    <main className="c-screen no-nav">
      <SubHeader title="More" backHref="/home" />
      {GROUPS.map(g => (
        <section key={g.label} className="c-col" style={{ gap: 8 }}>
          <div className="c-section-label">{g.label}</div>
          <div className="c-card c-grid3" style={{ gap: 6 }}>
            {g.items.map(({ href, label, Icon }) => (
              <Link key={href} href={href} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "10px 4px" }}>
                <span className="c-icon-tile"><Icon size={19} /></span>
                <span style={{ fontSize: 12.5, fontWeight: 500 }}>{label}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
