import Link from "next/link";
import {
  BadgeCheck, Cake, ChevronRight, CreditCard, Eye, Gamepad2, Megaphone,
  MessageSquare, MessageSquareText, RefreshCw, Settings, Ticket, Users,
} from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Avatar, Empty } from "@/components/ui";
import { daysUntilBirthday, handle, naira, shortTime, turningAge } from "@/lib/format";
import { isMissing } from "@/lib/money/db";
import RoomTabs from "@/components/community/RoomTabs";
import ContributionsTab, { type TabAjo, type TabCollection } from "./ContributionsTab";

type Channel = { id: string; name: string; type: string; position: number; description?: string | null };
type Room = {
  key: string; href: string; name: string; Icon: typeof MessageSquare;
  preview: string; time?: string; unread?: number;
};

const ROOM_ICON: Record<string, typeof MessageSquare> = {
  text: MessageSquare, announcement: Megaphone, birthday: Cake, games: Gamepad2,
};

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const showMoney = tab === "contributions";
  const { supabase, me, community } = await getMe();

  if (!me || !community) {
    return (
      <main className="c-screen">
        <h1 className="c-h1">Community</h1>
        <div className="c-card">
          <Empty
            icon={<Users size={20} />}
            title="Join your community"
            body="Rooms, celebrations, ajo and dues all live inside a community. Join with an invite code from your street, church, school or workplace."
            action={<Link href="/community/join" className="c-btn">Find a community</Link>}
          />
        </div>
      </main>
    );
  }

  const cid = community.id;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const today = new Date().toISOString().slice(0, 10);

  const [chansRes, membersRes, dmUnreadRes] = await Promise.all([
    supabase.from("community_channels").select("*").eq("community_id", cid).order("position"),
    supabase.from("profiles").select("id,full_name,username,avatar_url,date_of_birth").eq("community_id", cid),
    supabase.from("direct_messages").select("id", { count: "exact", head: true })
      .eq("receiver_id", me.id).eq("is_read", false),
  ]);

  const channels = (chansRes.data || []) as Channel[];
  const members = (membersRes.data || []) as { id: string; full_name: string; username: string | null; avatar_url: string | null; date_of_birth: string | null }[];
  const memberIds = members.map(m => m.id);

  // Latest message, read marker and unread count per room.
  const chanIds = channels.map(c => c.id);
  const [readsRes, poolRes, collRes, ajoRes, wdRes] = await Promise.all([
    chanIds.length
      ? supabase.from("community_channel_reads").select("channel_id,last_read_at").eq("user_id", me.id).in("channel_id", chanIds)
      : Promise.resolve({ data: [] as { channel_id: string; last_read_at: string }[] }),
    memberIds.length
      ? supabase.from("transactions").select("amount").eq("type", "contribution").in("user_id", memberIds).gte("created_at", monthStart)
      : Promise.resolve({ data: [] as { amount: number }[] }),
    supabase.from("community_collections").select("id,title,kind,amount,beneficiary_id,closes_on,created_at")
      .eq("community_id", cid).eq("status", "open").or(`closes_on.is.null,closes_on.gte.${today}`)
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("ajo_groups").select("id,name,status,current_cycle,slots,amount,frequency,created_at")
      .eq("community_id", cid).in("status", ["running", "forming"]).order("created_at", { ascending: false }).limit(20),
    supabase.from("community_withdrawals").select("id", { count: "exact", head: true }).eq("community_id", cid).eq("status", "open"),
  ]);
  // Migration 004 adds the community wallet; until then the card shows the birthday pool.
  const walletReady = !isMissing(collRes.error);
  const communityWallet = community.wallet_balance;
  const collections = (collRes.data || []) as TabCollection[];
  const ajoGroups = (ajoRes.data || []) as (TabAjo & { created_at: string })[];
  const collIds = collections.map(c => c.id);
  const [myPayRes, myAjoRes] = await Promise.all([
    collIds.length
      ? supabase.from("collection_payments").select("collection_id,amount").eq("user_id", me.id).in("collection_id", collIds)
      : Promise.resolve({ data: [] as { collection_id: string; amount: number }[] }),
    ajoGroups.length
      ? supabase.from("ajo_members").select("group_id").eq("user_id", me.id).in("group_id", ajoGroups.map(g => g.id))
      : Promise.resolve({ data: [] as { group_id: string }[] }),
  ]);
  const myPaid: Record<string, number> = {};
  for (const p of myPayRes.data || []) myPaid[p.collection_id] = (myPaid[p.collection_id] || 0) + Number(p.amount);
  const myAjo = (myAjoRes.data || []).map(r => r.group_id);
  // Things waiting on this member: fixed-amount collections not yet paid in full, plus votes.
  const dueCount = collections.filter(c => c.amount && c.beneficiary_id !== me.id && (myPaid[c.id] || 0) < Number(c.amount)).length;
  const openWithdrawals = wdRes.count || 0;
  const readMap = Object.fromEntries((readsRes.data || []).map(r => [r.channel_id, r.last_read_at]));

  const perChannel = await Promise.all(channels.map(async ch => {
    const [last, unread] = await Promise.all([
      supabase.from("community_messages").select("author_name,content,created_at,type")
        .eq("channel_id", ch.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("community_messages").select("id", { count: "exact", head: true })
        .eq("channel_id", ch.id).neq("user_id", me.id).gt("created_at", readMap[ch.id] || "1970-01-01T00:00:00Z"),
    ]);
    return { ch, last: last.data, unread: unread.count || 0 };
  }));

  // Birthdays today, for the celebration banner.
  const birthdaysToday = members.filter(m => daysUntilBirthday(m.date_of_birth) === 0);
  const star = birthdaysToday[0];
  let starWishes = 0;
  if (star) {
    const { count } = await supabase.from("birthday_wishes").select("id", { count: "exact", head: true })
      .eq("recipient_id", star.id).gte("created_at", `${today}T00:00:00Z`);
    starWishes = count || 0;
  }

  const poolThisMonth = (poolRes.data || []).reduce((s, t) => s + Number(t.amount || 0), 0);

  const rooms: Room[] = perChannel.filter(({ ch }) => ch.type !== "birthday").map(({ ch, last, unread }) => {
    const href =
      ch.type === "birthday" ? "/community/celebrations" :
      ch.type === "games" ? "/community/games" :
      `/community/room/${ch.id}`;
    const who = last?.author_name ? `@${(last.author_name as string).split(" ")[0].toLowerCase()}: ` : "";
    let preview = last ? `${who}${last.type === "voice" ? "Voice note" : (last.content || "")}` : (ch.description || "No messages yet");
    if (ch.type === "birthday" && star) preview = `${handle(star)} turns ${turningAge(star.date_of_birth) ?? ""} today`.replace("  ", " ");
    // The birthday room is Celebrations in 2.0, whatever its old name was.
    const name = ch.type === "birthday" ? "Celebrations" : ch.type === "games" ? "Games" : ch.name;
    return {
      key: ch.id, href, name, Icon: ROOM_ICON[ch.type] || MessageSquare,
      preview, time: last ? shortTime(last.created_at) : undefined, unread,
    };
  });

  // Rooms every community has in 2.0, whether or not a channel row exists yet.
  const fixed: Room[] = [
    { key: "tickets", href: "/community/tickets", name: "Tickets", Icon: Ticket, preview: "Raise an issue with your admins" },
  ];
  if (!channels.some(c => c.type === "games")) {
    fixed.unshift({ key: "games", href: "/community/games", name: "Games", Icon: Gamepad2, preview: "WHOT, ludo, chess and more" });
  }
  const unreadRooms = rooms.reduce((s, r) => s + (r.unread || 0), 0);

  // Upcoming birthdays, for the Birthdays row.
  const upcoming = members.map(m => ({ m, d: daysUntilBirthday(m.date_of_birth) }))
    .filter((x): x is { m: typeof members[number]; d: number } => x.d !== null).sort((a, b) => a.d - b.d);
  const next = upcoming.find(x => x.d > 0);
  const birthdaysLine = star
    ? `${handle(star)} turns ${turningAge(star.date_of_birth) ?? ""} today`.replace("  ", " ")
    : next ? `Next: ${handle(next.m)} in ${next.d} day${next.d === 1 ? "" : "s"}` : "Every member\u2019s birthday, celebrated together";
  const nameOf = Object.fromEntries(members.map(m => [m.id, handle(m)]));
  const pickList = members.filter(m => m.id !== me.id).map(m => ({ id: m.id, name: m.full_name, username: m.username, avatar_url: m.avatar_url }));

  // Order: chat rooms first, then the money and service rooms.
  const order = (r: Room) => {
    const n = r.name.toLowerCase();
    if (n.includes("general")) return 0;
    if (r.Icon === Megaphone) return 1;
    if (r.Icon === Gamepad2) return 5;
    if (r.key === "tickets") return 6;
    return 2.5;
  };
  const fixedNames = new Set(fixed.map(f => f.name.toLowerCase()));
  const allRooms = [...rooms.filter(r => !fixedNames.has(r.name.toLowerCase())), ...fixed].sort((a, b) => order(a) - order(b));

  return (
    <main className="c-screen">
      <header className="c-row c-head" style={{ alignItems: "center" }}>
        <span className="c-avatar lg dark square c-shrink-tile">{community.name.split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase()}</span>
        <div className="c-grow">
          <div className="c-row" style={{ gap: 8 }}>
            <h1 className="c-h2" style={{ fontSize: 20 }}>{community.name}</h1>
            <BadgeCheck size={19} color="#fff" fill="var(--c-green)" />
          </div>
          <div className="c-small c-fade-on-scroll" style={{ fontSize: 14 }}>
            {(community.member_count || members.length).toLocaleString()} members
            {community.type ? ` · ${community.type}` : ""}
            {community.isAdmin && <> · You&apos;re an <span className="c-green-text">admin</span></>}
          </div>
        </div>
        <Link href="/community/settings" className="c-icon-btn" aria-label="Community settings">
          <Settings size={19} />
        </Link>
      </header>

      <section className="c-card green" style={{ textAlign: "center", padding: "22px 18px" }}>
        <div className="c-row" style={{ justifyContent: "center", gap: 8, color: "var(--c-on-dark-2)", fontSize: 13 }}>
          <Eye size={18} /> {walletReady ? "Community balance" : "Birthday pool this month"} · visible to all members
        </div>
        <div className="c-money" style={{ fontSize: 34, margin: "12px 0 10px" }}>{naira(walletReady ? communityWallet : poolThisMonth)}</div>
        <div className="c-small" style={{ fontSize: 13 }}>
          {walletReady && openWithdrawals > 0
            ? `${openWithdrawals} withdrawal awaiting votes`
            : birthdaysToday.length > 0 ? `${birthdaysToday.length} birthday${birthdaysToday.length > 1 ? "s" : ""} today`
            : walletReady ? "Dues, levies and projects, in the open" : "Contributions from every member"}
        </div>
        <Link href={walletReady ? "/community/contributions" : "/community?tab=contributions"} className="c-btn light" style={{ marginTop: 16 }}>{walletReady ? "Open wallet" : "Open Contributions"}</Link>
      </section>

      {star && (
        <Link href={`/community/celebrations/${star.id}`} className="c-card cream tight c-row">
          <Avatar name={star.username || star.full_name} src={star.avatar_url} tone="warm" />
          <div className="c-grow">
            <div className="c-strong" style={{ fontSize: 14.5 }}>{handle(star)} turns {turningAge(star.date_of_birth)} today</div>
            <div className="c-small">{starWishes} wish{starWishes === 1 ? "" : "es"} so far · tap to celebrate</div>
          </div>
          <ChevronRight size={18} color="var(--c-brown)" />
        </Link>
      )}

      <RoomTabs style={{ marginTop: 2 }} tabs={[
        { label: unreadRooms ? `Rooms · ${unreadRooms > 99 ? "99+" : unreadRooms}` : "Rooms", href: "/community", active: !showMoney },
        { label: dueCount ? `Contributions · ${dueCount}` : "Contributions", href: "/community?tab=contributions", active: showMoney },
      ]} />

      {showMoney ? (
        <ContributionsTab ready={walletReady} isAdmin={community.isAdmin} meId={me.id} collections={collections} myPaid={myPaid}
          nameOf={nameOf} birthdaysLine={birthdaysLine} ajo={ajoGroups} myAjo={myAjo} wallet={communityWallet}
          openWithdrawals={openWithdrawals} members={pickList} />
      ) : (
        <>
        <nav className="c-list">
          {allRooms.map(r => (
            <Link key={r.key} href={r.href} className="c-item">
              <span className="c-icon-tile"><r.Icon size={19} /></span>
              <div className="c-grow">
                <div className="title">{r.name}</div>
                <div className="sub c-ellipsis">{r.preview}</div>
              </div>
              <div className="meta">
                {r.time && <span>{r.time}</span>}
                {!!r.unread && <span className="c-count">{r.unread > 99 ? "99+" : r.unread}</span>}
              </div>
            </Link>
          ))}
        </nav>
        </>
      )}

      <Link href="/chats" className="c-fab" aria-label="Personal chats">
        <MessageSquareText size={22} />
        {!!dmUnreadRes.count && <span className="c-dot-badge" style={{ top: -2, right: -2 }}>{dmUnreadRes.count}</span>}
      </Link>
    </main>
  );
}
