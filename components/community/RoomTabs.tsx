import Link from "next/link";

/** The two-tab switch on room screens: the room's own view and its Chat. */
export default function RoomTabs({ tabs, style }: {
  tabs: { label: string; href: string; active?: boolean }[]; style?: React.CSSProperties;
}) {
  return (
    <nav className="c-seg" style={style}>
      {tabs.map(t => (
        <Link key={t.label} href={t.href} replace scroll={false} aria-current={t.active ? "page" : undefined}>{t.label}</Link>
      ))}
    </nav>
  );
}

/** What a room is called in 2.0. The birthday room's old name (often "Contributions") is replaced. */
export function roomName(ch: { type?: string; name?: string | null } | null | undefined): string {
  if (!ch) return "Room";
  if (ch.type === "birthday") return "Birthday chat";
  return ch.name || "Room";
}

/** Rooms whose channel type has its own main view next to the chat. */
export function roomTabsFor(type: string | undefined, channelId: string, collectionId?: string | null) {
  const chat = `/community/room/${channelId}`;
  if (type === "birthday") return [{ label: "Birthdays", href: "/community/celebrations" }, { label: "Chat", href: chat, active: true }];
  if (type === "celebration" && collectionId) return [{ label: "Celebration", href: `/community/celebrations/c/${collectionId}` }, { label: "Chat", href: chat, active: true }];
  if (type === "announcement") return [{ label: "Posts", href: "/community/announcements" }, { label: "Chat", href: chat, active: true }];
  if (type === "games") return [{ label: "Lobby", href: "/community/games" }, { label: "Chat", href: chat, active: true }];
  return null;
}
