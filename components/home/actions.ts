import {
  ArrowDownToLine, ArrowUpFromLine, Bookmark, Cake, CreditCard, Gamepad2, HelpCircle, History,
  MessageCircle, PartyPopper, Plus, QrCode, RefreshCw, Send, Settings, Sparkle, Sparkles, Ticket, TrendingUp, UserPlus,
} from "lucide-react";

export type Item = { href: string; label: string; Icon: typeof Send };

export const PRIMARY: Item[] = [
  { href: "/market", label: "Borrow", Icon: ArrowDownToLine },
  { href: "/market?side=lend", label: "Lend", Icon: ArrowUpFromLine },
  { href: "/community/ajo", label: "Ajo", Icon: RefreshCw },
  { href: "/wallet/send", label: "Send", Icon: Send },
];

/** Everything else, grouped. Also used by the /more page for old links. */
export const MORE_GROUPS: { label: string; items: Item[] }[] = [
  { label: "Money", items: [
    { href: "/wallet/add", label: "Add money", Icon: Plus },
    { href: "/wallet/withdraw", label: "Withdraw", Icon: ArrowDownToLine },
    { href: "/wallet/activity", label: "Activity", Icon: History },
    { href: "/market", label: "Market", Icon: TrendingUp },
  ] },
  { label: "Community", items: [
    { href: "/community/celebrations", label: "Birthdays", Icon: Cake },
    { href: "/community?tab=contributions", label: "Contributions", Icon: CreditCard },
    { href: "/community/games", label: "Games", Icon: Gamepad2 },
    { href: "/community/tickets", label: "Tickets", Icon: Ticket },
    { href: "/events/owambe", label: "Events", Icon: PartyPopper },
    { href: "/assistant", label: "Assistant", Icon: Sparkle },
    { href: "/chats", label: "Chats", Icon: MessageCircle },
    { href: "/community/celebrations?view=saved", label: "Saved", Icon: Bookmark },
  ] },
  { label: "You", items: [
    { href: "/profile/points", label: "Points", Icon: Sparkles },
    { href: "/profile/invite", label: "Invite", Icon: UserPlus },
    { href: "/scan", label: "Scan", Icon: QrCode },
    { href: "/settings", label: "Settings", Icon: Settings },
    { href: "/help", label: "Help", Icon: HelpCircle },
  ] },
];
